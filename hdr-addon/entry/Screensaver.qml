import QtQuick
import Quickshell
import Quickshell.Io
import "shared.js" as Shared

// The glass tiles in HDR. A screensaver can't ask Omarchy's window for HDR, so this starts a second Quickshell
// that can, which covers this black picture with the glass. When either ends, so does the other.
// If HDR can't be had for any reason, the normal installed glass is shown here instead.
Rectangle {
  id: root

  property var colors: ({})
  property string branding: ""
  readonly property string folder: Quickshell.shellDir // Omarchy's run folder, which goes when this ends

  color: "black"

  // One of these is made for each display, but only the first starts anything.
  Component.onCompleted: Shared.add(root)
  Component.onDestruction: Shared.remove(root)

  // Later, and so never while everything is being closed.
  function takeOver() { Qt.callLater(() => { if (Shared.owner === root) root.start() }) }
  function start() { hdr.running = true }

  function fail() {
    console.log("SCREENSAVER_FAILED") // Omarchy then shows Terminal Effects
    Qt.quit()
  }

  Process {
    id: hdr

    property bool labeled: false
    property bool shown: false
    property bool dismissed: false
    property string wrong: ""

    // The death signal stays with the program that show.sh turns into, so it can't outlive this one.
    command: ["setpriv", "--pdeathsig", "TERM", "/bin/bash", Quickshell.env("HOME") + "/.local/share/glass-hdr/show.sh",
      String(Quickshell.processId), root.folder]
    stdout: SplitParser {
      onRead: line => {
        const at = line.indexOf("GLASS_")
        if (at >= 0) console.log(line.slice(at)) // kept in this one's log
        if (line.startsWith("GLASS_NORMAL ")) hdr.wrong = line.slice(13)
        else if (line.includes("GLASS_UNLABELED")) hdr.wrong = "the window did not get its HDR label"
        else if (line.includes("GLASS_LABELED")) hdr.labeled = true
        else if (line.includes("SCREENSAVER_FAILED")) hdr.wrong = "the glass could not be shown in HDR on every display"
        else if (line.includes("SCREENSAVER_SHOWN")) {
          hdr.shown = true
          if (!hdr.labeled) hdr.giveUp("the HDR label could not be checked")
        }
      }
    }
    onExited: (code, status) => dismissed = code === 0 && status === 0
    // Also comes, without onExited, when the program could not be started at all.
    onRunningChanged: {
      if (running) return
      if (wrong === "" && (shown || dismissed)) Qt.quit()
      else normal.running = true
    }

    function giveUp(reason) { wrong = reason; signal(9) }
  }

  // It normally takes a second or two, and some more when label.cpp has to be compiled again after an update.
  Timer {
    interval: 20000
    running: hdr.running && !hdr.shown
    onTriggered: hdr.giveUp("there was no HDR picture after 20 seconds")
  }

  // The normal glass, copied and compiled beside this file, as Omarchy does for a screensaver it starts.
  Process {
    id: normal

    property bool ready: false

    command: ["setpriv", "--pdeathsig", "TERM", "/bin/bash", root.folder + "/scene/normal-glass.sh", root.folder + "/scene/normal",
      hdr.wrong || "the HDR program could not start"]
    onExited: (code, status) => ready = code === 0 && status === 0
    onRunningChanged: {
      if (running) return
      if (ready) Shared.showNormal()
      else root.fail()
    }
  }

  function showNormal() {
    glass.setSource(Qt.resolvedUrl("normal/Screensaver.qml"), { width: root.width, height: root.height })
  }

  Loader {
    id: glass

    onLoaded: {
      if ("colors" in item) item.colors = Qt.binding(() => root.colors)
      if ("branding" in item) item.branding = Qt.binding(() => root.branding)
      if ("time" in item) clock.start()
    }
    onStatusChanged: if (status === Loader.Error) root.fail()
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
