import QtQuick
import Quickshell

// What Omarchy's screensaver window shows in the HDR program: the glass, told that it is in HDR and how bright
// white is on its display.
Item {
  id: root

  property var colors: ({})
  property string branding: ""
  readonly property var whites: JSON.parse(Quickshell.env("GLASS_HDR_WHITES") || "{}")

  function fail() {
    console.log("SCREENSAVER_FAILED")
    Qt.quit()
  }

  Loader {
    id: glass

    property bool shown: false

    Component.onCompleted: setSource(Qt.resolvedUrl("glass/Screensaver.qml"), { width: root.width, height: root.height, hdr: true })
    onLoaded: {
      if ("colors" in item) item.colors = Qt.binding(() => root.colors)
      if ("branding" in item) item.branding = Qt.binding(() => root.branding)
      item.white = Qt.binding(() => root.whites[root.Screen.name] ?? 1)
      if ("time" in item) clock.start()
    }
    onStatusChanged: if (status === Loader.Error) root.fail()
  }

  // Tells the screensaver that started this that there is a picture. A display that was connected since, and so
  // has no white, may not be in HDR.
  Connections {
    target: root.Window.window
    enabled: glass.status === Loader.Ready && !glass.shown
    function onFrameSwapped() {
      glass.shown = true
      console.log("GLASS_VALUES " + root.Screen.name + " hdr=" + glass.item.hdr + " headroom=" + glass.item.headroom + " white=" + glass.item.white)
      if (root.Screen.name in root.whites) console.log("SCREENSAVER_SHOWN")
      else root.fail()
    }
  }

  // From Omarchy's screensavers.qml, for a glass that declares a time.
  Timer {
    id: clock

    property real began: 0

    interval: Math.round(1000 / Math.max(1, Math.min(60, glass.item?.fps ?? 30)))
    repeat: true
    onRunningChanged: began = Date.now()
    onTriggered: glass.item.time = (Date.now() - began) / 1000
  }
}
