import QtQuick
import "glass/play.js" as Play
import "glass/effects/film.js" as Film

// Plays the screensaver and logs how well it keeps up: one MEASURE line for each effect, and one at the
// end. It is a screensaver itself, so Omarchy's own host runs it. To install it, make a folder with this
// file and, beside it, a copy of the repo without tools/ and .git, named glass.
Item {
  id: root

  property var colors: ({})
  property int quality: 1     // 0 low, 1 medium, 2 high
  property bool adapt: true   // false holds it at full resolution, to see what that costs
  property string originals: "off" // "on" adds Prism and Sunrise, "only" plays nothing else
  property bool remember: false // true starts it where it settled last time, as people see it
  property real seconds: 0    // how much of each effect to play, or 0 for all of it

  readonly property var film: originals === "off" ? Film : Play.withOriginals(Film, originals === "only")

  property var times: []
  property var everything: []
  property real before: 0
  property int showing: -1
  property real clock: 0
  // Pictures that differ from the one before. A frame that only repeats the last one isn't motion.
  property int fresh: 0
  property int allFresh: 0
  property real drawn: -1
  // How long each picture stayed up, in milliseconds: on a 120 Hz display 8, 17 and 25. One number is smooth.
  property var stays: ({})
  property real swapped: -1
  property real since: 0
  property bool evenly: true // draw on every second refresh when it can't keep up with a fast display

  function say(name, list, fresh) {
    if (!list.length) return
    const sorted = list.slice().sort((a, b) => b - a), sum = list.reduce((a, b) => a + b, 0), worst = sorted.slice(0, Math.max(1, Math.round(list.length / 100)))
    console.log("MEASURE", name, "frames", list.length, "average fps", (1000 * list.length / sum).toFixed(1), "new pictures a second", (1000 * fresh / sum).toFixed(1), "1% low fps", (1000 * worst.length / worst.reduce((a, b) => a + b, 0)).toFixed(1),
      "longest ms", sorted[0], "at frame", list.indexOf(sorted[0]), "over 17.5 ms", list.filter((t) => t > 17.5).length, "over 25 ms", list.filter((t) => t > 25).length, "detail", glass.item.detail, "rays level", glass.item.level - glass.item.fewer, "wait", glass.item.wait.toFixed(1))
  }

  Loader {
    id: glass
    anchors.fill: parent
    Component.onCompleted: setSource("glass/Screensaver.qml", { width: root.width, height: root.height, colors: Qt.binding(() => root.colors), film: root.film, seed: 0, still: true, adapt: root.adapt, remember: root.remember, evenly: root.evenly, level: root.quality })
  }
  FrameAnimation {
    running: glass.status === Loader.Ready
    onTriggered: {
      const it = glass.item
      root.clock += frameTime
      if (it.due && !it.due(Date.now())) return
      // skip the rest of an effect, up to its turnover, once enough of it has played
      if (root.seconds && it.now.at / root.film.FPS > root.seconds && it.now.at < it.effect.turn) root.clock += (it.effect.turn - it.now.at) / root.film.FPS
      it.clock = root.clock
      if (it.pace) it.pace(Date.now())
    }
  }
  // the frames handed to the display
  Connections {
    target: root.Window.window
    function onAfterAnimating() {
      // the glass's own clock: the one here also moves on a refresh that is skipped
      if (glass.status !== Loader.Ready || glass.item.clock === root.drawn) return
      root.drawn = glass.item.clock
      if (root.clock > 1) { root.fresh++; root.allFresh++ }
    }
    function onFrameSwapped() {
      if (glass.status !== Loader.Ready) return
      const now = Date.now(), took = now - root.before, turn = glass.item.turn
      root.before = now
      if (turn !== root.showing) {
        if (root.showing >= 0) root.say(Play.pick(root.film, 0, root.showing).name, root.times, root.fresh)
        if (turn > 0 && turn % root.film.EFFECTS.length === 0) { root.say("ALL", root.everything, root.allFresh); console.log("MEASURE STAYS, to the nearest 4 ms", JSON.stringify(root.stays)); root.stays = {}; root.everything = []; root.allFresh = 0 }
        root.showing = turn; root.times = []; root.fresh = 0
      }
      if (root.drawn !== root.swapped) {
        if (root.clock > 1 && root.since) { const stay = Math.round((now - root.since) / 4) * 4; root.stays[stay] = (root.stays[stay] ?? 0) + 1 }
        root.swapped = root.drawn; root.since = now
      }
      if (root.clock > 1) { root.times.push(took); root.everything.push(took) }
    }
  }
}
