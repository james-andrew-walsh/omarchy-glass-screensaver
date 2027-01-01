import QtCore
import QtQuick
import "effects/film.js" as Film
import "play.js" as Play

// Omarchy's screensaver effects as lit glass tiles. Omarchy sets the size, the time and the theme's
// colors; the recordings in effects/ say how each tile burns, and glass.frag draws the glass.
Rectangle {
  id: root

  // Omarchy's own time ticks 60 times a second at most, and not in step with the display. FrameAnimation
  // does keep step, at whatever rate the display runs, so the glass follows that instead.
  property real clock: 0
  property bool still: false // for tests, which set the clock themselves
  property bool adapt: true
  FrameAnimation {
    running: !root.still
    onTriggered: {
      const now = Date.now()
      if (!root.due(now)) return
      root.clock = elapsedTime; root.pace(now)
    }
  }

  // 60 frames a second is the least it may drop to. When the graphics card can't keep that up, the glass
  // is drawn with fewer pixels and stretched, and only after that with fewer rays.
  property real detail: 1
  property int fewer: 0
  property real began: 0
  property int counted: 0
  property real slowest: 0
  property real before: 0
  property int late: 0      // frames that missed 60 a second in this effect
  onTurnChanged: late = 0
  // What it settled on is kept for the next start, so that it doesn't stutter while it finds out again.
  // Now and then it tries a little more, in case the card was only busy with something else.
  property bool remember: true
  property bool recalled: false
  function place() { return "settled/" + ["low", "medium", "high"][level] + "-" + Math.round(width * Screen.devicePixelRatio) + "x" + Math.round(height * Screen.devicePixelRatio) + (hdr ? "-hdr" : "") }
  // Below this the far tiles shimmer. On a very wide screen they are larger, so it may go further down.
  readonly property real least: width / height > 2.2 ? 0.5 : 0.6
  // A card that can't keep up with a fast display shows some frames for one refresh and some for two, and that
  // looks uneven. So it then draws on every second refresh, or third, as long as that is still 60 a second.
  property bool evenly: true
  property real wait: 0  // milliseconds from one drawing to the next, or 0 for every refresh
  property real beat: 0  // milliseconds from one refresh to the next, as far as can be told
  property int uneven: 0 // stretches of frames in a row that were
  property var gaps: []
  function due(now) { return !wait || now - before > wait * 0.78 }
  function steady() {
    const next = (wait || beat) + beat
    if (!evenly || !beat || 1000 / next < 57) return false
    wait = next; uneven = 0; late = 0; counted = 0
    if (remember) asked.setValue(place() + "-wait", Math.round(wait * 10) / 10)
    return true
  }
  function lower(to) {
    late = 0; counted = 0
    if (detail > least) detail = Math.max(least, Math.round(to * 20) / 20)
    else if (level > fewer) { fewer++; detail = Math.min(1, least + 0.25) } // fewer rays leave room for more pixels
    else return
    if (remember) { asked.setValue(place(), detail); asked.setValue(place() + "-fewer", fewer) }
  }
  function pace(now) {
    if (!recalled && width > 0) {
      recalled = true
      const last = adapt && remember ? Number(asked.value(place(), 1)) : 1
      if (last >= 0.5 && last < 1) detail = Math.max(least, Math.min(1, last + (Math.random() < 0.2 ? 0.05 : 0)))
      if (adapt && remember && evenly && Math.random() >= 0.2) wait = Number(asked.value(place() + "-wait", 0)) || 0
      if (last < 1) fewer = Math.max(0, Math.min(level, Number(asked.value(place() + "-fewer", 0)) || 0))
    }
    const took = now - before
    before = now
    if (!adapt || clock < 1.5 || took > 250) { counted = 0; return } // still loading, or it was asleep
    if (took > (wait ? 28 : 25) && ++late > 2) { if (!steady()) lower(detail - 0.05); return }
    if (!counted++) { began = now; slowest = 0; gaps = []; return }
    gaps.push(took)
    slowest = Math.max(slowest, took)
    if (counted < 42) return
    const each = (now - began - slowest) / 40 // one late frame is not a trend
    counted = 0
    gaps.sort((a, b) => a - b)
    const quick = gaps.filter((t) => t < gaps[4] * 1.5)
    if (!wait) beat = quick.reduce((a, b) => a + b, 0) / quick.length
    uneven = gaps.length - quick.length > 7 ? uneven + 1 : 0 // one in five
    if (uneven > 2 && steady()) return
    if (each > 17.4) lower(Math.min(detail - 0.05, detail * Math.max(0.7, Math.sqrt(16 / each) * 0.96)))
  }

  // Omarchy has no settings for a screensaver, so this one looks for a file of its own, kept outside
  // the folder it is installed in: ~/.config/omarchy-glass.conf, with a line quality=low, medium or high.
  // It is written with the level below the first time, and anything unknown counts as low.
  property int level: Math.max(0, ["low", "medium", "high"].indexOf(String(asked.quality).trim().toLowerCase()))
  Settings {
    id: asked
    location: StandardPaths.writableLocation(StandardPaths.GenericConfigLocation) + "/omarchy-glass.conf"
    property string quality: "medium"
    property string extras: "on"
    property string sound: "off"
  }

  // sound=on in the same file. It plays on one display only, and is not loaded at all while it is off.
  Loader {
    active: String(asked.sound).trim().toLowerCase() === "on" && Screen.name === Application.screens[0].name
    source: "Sound.qml"
    onLoaded: item.picture = root
  }

  property var colors: ({})
  // True on a window that takes HDR, as linear light in which 1.0 is SDR white. The glass then goes up to
  // 8 times brighter than white. Omarchy can't open such a window for a screensaver yet.
  property bool hdr: false
  readonly property real headroom: hdr ? 8 : 0
  property real white: 1 // set with hdr: the value that looks like the desktop's white in that window

  // What there is to play: Omarchy's effects, and Prism and Sunrise, our own. extras=off in the same file leaves
  // those two out. (The setting was originals=off at first, which was written for everyone, so it can't count as a choice.)
  property var film: String(asked.extras).trim().toLowerCase() === "off" ? Film : Play.withOriginals(Film)

  // The order and the camera are new each minute, and the same on every display.
  property real seed: Math.floor(Date.now() / 60000)
  readonly property int whole: Play.whole(root.film)
  // which showing is on, counting from the start, and how many frames into it we are
  readonly property var now: Play.now(root.film, seed, clock, whole)
  readonly property int turn: now.turn
  readonly property int frame: Math.floor(now.at)
  readonly property var effect: Play.pick(root.film, seed, turn)
  readonly property var shot: Play.shot(root.film, seed, turn, now.at, clock)
  property bool zoom: true // false is for tests: no larger tiles on a very wide screen
  readonly property real fit: zoom ? Play.fit(width / height, shot.far) : Math.max(1, 1.6 * height / width)
  readonly property real turning: frame < effect.turn ? -1 : (now.at - effect.turn) / root.film.FPS
  readonly property vector4d cell: Qt.vector4d(frame % root.film.ACROSS, Math.floor(frame / root.film.ACROSS), root.film.ACROSS, Math.ceil(effect.frames / root.film.ACROSS))
  readonly property var standIns: ({ background: "#1a1b26", red: "#f7768e", orange: "#ff9e64", yellow: "#e0af68", green: "#9ece6a", cyan: "#7dcfff", blue: "#7aa2f7", magenta: "#bb9af7" })

  function color(name) { return colors[name] ?? standIns[name] }

  color: "black"

  // Two sets of recordings: the effect that is on, and the next one, read in good time.
  component Pictures: QtObject {
    property int place
    readonly property int turn: root.turn + ((root.turn + place) % 2)
    readonly property var effect: Play.pick(root.film, root.seed, turn)
    function of(kind) { return effect.cue ? "" : "effects/" + effect.name + "-" + kind + ".png" } // our own have none
  }
  component Picture: Image {
    // one pixel of it is on screen, under the glass, so that it is on the graphics card before its effect starts
    width: 1; height: 1
    asynchronous: root.clock > 1
    cache: false
    smooth: true
  }
  Pictures { id: even; place: 0 }
  Pictures { id: odd; place: 1 }
  // The second of a pair waits for the first, so that they don't go to the graphics card in the same frame.
  Picture { id: light0; source: even.of("light") }
  Picture { id: move0; source: light0.status === Image.Ready ? even.of("move") : "" }
  Picture { id: light1; source: odd.of("light") }
  Picture { id: move1; source: light1.status === Image.Ready ? odd.of("move") : "" }

  // What the tiles throw on each other, for this recorded frame and the next. It is drawn again only
  // when the recording moves on, 30 times a second.
  component Thrown: ShaderEffectSource {
    id: thrown
    property real far: 0
    sourceItem: ShaderEffect {
      width: 108 / (thrown.far ? 4 : 1); height: 120 / (thrown.far ? 4 : 1) // the wall, twice
      blending: false
      property vector4d grid: Qt.vector4d(root.cell.z, root.cell.w, root.effect.turn, root.film.FPS)
      property real far: thrown.far
      property real n0: root.frame
      property real n1: Math.min(root.frame + 1, root.effect.frames - 1)
      property variant tLight: root.turn % 2 ? light1 : light0
      fragmentShader: "near.frag.qsb"
    }
    textureSize: Qt.size(sourceItem.width, sourceItem.height)
    live: !root.effect.cue // our own effects have no use for it
    hideSource: true
    smooth: true
    visible: false
  }
  Thrown { id: spill }
  Thrown { id: wide; far: 1 }

  ShaderEffect {
    id: wall
    visible: !root.effect.cue || root.clock < 0.3 // drawn once at the start in any case, so that its shader is ready
    readonly property bool first: root.turn % 2 === 0

    property color ink1: root.color(root.effect.ink[0])
    property color ink2: root.color(root.effect.ink[1])
    property color ink3: root.color(root.effect.ink[2])
    property color back: root.color("background")
    property vector4d eye: Qt.vector4d(...root.shot.eye, 0.249328 * root.fit)
    property vector4d axisX: Qt.vector4d(...root.shot.right, width / height)
    property vector4d axisY: Qt.vector4d(...root.shot.up, root.shot.far)
    property vector4d axisZ: Qt.vector4d(...root.shot.ahead, root.shot.lens)
    property vector4d cell: root.cell
    property vector4d cell2: {
      const next = Math.min(root.frame + 1, root.effect.frames - 1)
      return Qt.vector4d(next % root.film.ACROSS, Math.floor(next / root.film.ACROSS), root.now.at - root.frame, 0)
    }
    property real expo: root.shot.expo
    property real turning: root.turning
    property real tall: Math.round(height * Screen.devicePixelRatio * root.detail)
    property real clock: root.clock % 1000
    property real quality: root.level - root.fewer
    property real headroom: root.headroom
    property real white: root.white
    property variant tLight: first ? light0 : light1
    property variant tSpill: spill
    property variant tWide: wide
    property variant tMove: first ? move0 : move1

    anchors.fill: parent
    blending: false
    layer.enabled: root.detail < 1 || root.wait > 0 // Qt still draws the window on a skipped refresh, and then it only copies this
    layer.smooth: true
    layer.format: root.headroom > 0 ? ShaderEffectSource.RGBA16F : ShaderEffectSource.RGBA8 // the plain one would cut it off at white
    layer.textureSize: Qt.size(Math.round(width * Screen.devicePixelRatio * root.detail), tall)
    fragmentShader: "glass.frag.qsb"
  }

  // Our own effects, on the same wall; not loaded at all while they are off. When they are not showing, one
  // pixel of them is on screen, under the glass, so that their shader is ready before it is needed.
  Loader {
    readonly property bool on: !!root.effect.cue
    z: on ? 1 : -1
    width: on ? parent.width : 1
    height: on ? parent.height : 1
    Component.onCompleted: if (root.film.EFFECTS.some((e) => e.cue)) setSource("Originals.qml", { wall: wall, root: root })
  }
}
