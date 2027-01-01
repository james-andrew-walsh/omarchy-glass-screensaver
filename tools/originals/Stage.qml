import QtQuick
import "../../play.js" as Play
import "../../effects/film.js" as Film

// The real screensaver, with its clock set from outside. For film.py.
Rectangle {
  id: root
  property real time: 0
  property var colors: ({})
  property int only: -1     // 0 prism, 1 sunrise, 2 prism, sunrise and the first recorded effect in turn
  property real detail: 1
  property int level: 1
  color: "black"
  onTimeChanged: tell()
  function tell() { if (glass.item) glass.item.clock = time + (only === 1 ? 14 : 0) }
  Loader {
    id: glass
    anchors.fill: parent
    onLoaded: root.tell()
    function start() {
      const own = Play.withOriginals(Film, true)
      if (root.only === 2) own.EFFECTS.push(Film.EFFECTS[0])
      if (root.only < 0) return
      setSource("../../Screensaver.qml", { width: root.width, height: root.height, colors: Qt.binding(() => root.colors), film: own, seed: 0, still: true, adapt: false, detail: root.detail, level: root.level })
    }
  }
  onOnlyChanged: glass.start()
}
