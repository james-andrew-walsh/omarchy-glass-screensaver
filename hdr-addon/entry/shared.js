.pragma library

// What the displays' copies of Screensaver.qml share, so that only one of them starts the HDR glass.
var items = []
var owner = null
var normal = false // the normal glass is ready and is what every display shows

function add(item) {
  items.push(item)
  if (normal) item.showNormal()
  else if (owner === null) { owner = item; item.start() }
}

// A display that goes, or changes size, takes its copy with it, and what that one had started.
function remove(item) {
  items = items.filter(other => other !== item)
  if (owner !== item) return
  owner = items.length > 0 ? items[0] : null
  if (owner !== null && !normal) owner.takeOver()
}

function showNormal() {
  normal = true
  items.forEach(item => item.showNormal())
}
