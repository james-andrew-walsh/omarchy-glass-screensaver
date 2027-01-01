import QtQuick
import QtMultimedia
import "sound.mjs" as Glass
import "sound/levels.js" as Made

// The sound of the glass, for those who ask for it. sound.mjs says what is heard and when, as it does on
// the web; here it is played from files, which tools/sound/render.mjs makes from the same voices.
Item {
  id: root
  property var picture: null
  property var hear: Glass.listen()
  property real last: 0
  property real loud: 0

  component Loop: SoundEffect { loops: SoundEffect.Infinite; volume: 0; Component.onCompleted: play() }
  // SoundEffect is only for what starts once and never stops. Starting and stopping it over and over can
  // lock up the whole screensaver (Qt 6.12, PulseAudio: about half of 12 second runs), so these are players.
  component Once: MediaPlayer {
    id: once
    property real volume: 0
    audioOutput: AudioOutput { volume: once.volume }
    function again() { stop(); play() }
  }
  Loop { id: air; source: "sound/air.wav" }
  Loop { id: glass; source: "sound/glass.wav" }
  Once { id: turn; source: "sound/turn.wav"; volume: root.loud * Made.LEVELS.turn }
  Once { id: whole; source: "sound/whole.wav"; volume: root.loud * Made.LEVELS.whole }
  Instantiator {
    id: pops
    model: 5
    Once { required property int index; source: "sound/pop" + index + ".wav" }
  }

  // 30 times a second is plenty for levels, and it goes quiet when the picture stops, as on a display that is off
  Timer {
    interval: 33; repeat: true; running: root.picture !== null
    onTriggered: {
      const p = root.picture, dt = p.clock - root.last
      root.last = p.clock
      root.loud += ((dt > 0 ? 1 : 0) - root.loud) * 0.04
      if (dt > 0) {
        const h = root.hear({ dt: dt, cam: p.shot.cam, turning: p.turning, effect: p.effect.name, frame: p.now.at })
        air.volume = root.loud * Made.LEVELS.air * h.go
        glass.volume = root.loud * Made.LEVELS.glass * (0.23 + 0.77 * h.glow + 0.27 * h.go)
        for (const o of h.once) {
          if (o.kind === "turn") turn.again()
          else if (o.kind === "whole") whole.again()
          else { const one = pops.objectAt(Math.floor(Math.random() * 5)); one.volume = root.loud * Made.LEVELS.pop * (0.33 + 0.67 * o.level); one.again() }
        }
      } else { air.volume *= 0.9; glass.volume *= 0.9 }
    }
  }
}
