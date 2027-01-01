import QtQuick

// For a very wide display: the same twelve seconds, drawn in different ways, one after the other, to see where
// the tiles shimmer. Each is labeled. Installed as tools/measure is: this file, with the repo beside it as glass.
Item {
  id: root

  property var colors: ({})
  property real hold: 12
  property real start: 3
  readonly property var ways: [
    { name: "1 of 5   Full width, old framing, full resolution", half: false, zoom: false, detail: 1 },
    { name: "2 of 5   Half the screen, old framing, full resolution", half: true, zoom: false, detail: 1 },
    { name: "3 of 5   Full width, new framing, full resolution", half: false, zoom: true, detail: 1 },
    { name: "4 of 5   Full width, old framing, half resolution (as in the HDR trial)", half: false, zoom: false, detail: 0.5 },
    { name: "5 of 5   Full width, new framing, half resolution", half: false, zoom: true, detail: 0.5 }
  ]
  property real clock: 0
  readonly property int step: Math.floor(clock / hold) % ways.length
  readonly property var way: ways[step]
  onStepChanged: console.log("SHIMMER", way.name)

  Rectangle { anchors.fill: parent; color: "black" }
  Loader {
    id: glass
    height: root.height
    width: root.way.half ? root.width / 2 : root.width
    Component.onCompleted: setSource("glass/Screensaver.qml", { colors: Qt.binding(() => root.colors), seed: 0, still: true, adapt: false, level: 1 })
  }
  FrameAnimation {
    running: glass.status === Loader.Ready
    onTriggered: {
      root.clock += Math.min(frameTime, 0.1)
      glass.item.zoom = root.way.zoom
      glass.item.detail = root.way.detail
      glass.item.clock = root.start + root.clock % root.hold
    }
  }
  Rectangle {
    anchors { left: parent.left; bottom: parent.bottom; margins: 32 }
    width: label.width + 32; height: label.height + 20; radius: 8; color: "#c0000000"
    Text { id: label; anchors.centerIn: parent; text: root.way.name; color: "white"; font.pixelSize: 26 }
  }
}
