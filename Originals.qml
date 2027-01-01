import QtQuick
import "play.js" as Play

// Prism and Sunrise. The camera, the size and the detail are the other wall's; what the light does is in play.js.
ShaderEffect {
  id: own

  required property Item wall
  required property Item root
  readonly property var effect: root.effect
  readonly property var light: effect.cue ? Play.light(root.film, effect, root.now.at) : [0, 0, 0, 0, 0]

  property color c0: root.color("red")
  property color c1: root.color("orange")
  property color c2: root.color("yellow")
  property color c3: root.color("green")
  property color c4: root.color("cyan")
  property color c5: root.color("blue")
  property color c6: root.color("magenta")
  property color back: wall.back
  property vector4d eye: wall.eye
  property vector4d axisX: wall.axisX
  property vector4d axisY: wall.axisY
  property vector4d axisZ: wall.axisZ
  property vector4d cue: Qt.vector4d(light[0], light[1], light[2], light[3])
  property real mode: effect.original ?? 0
  property real glow: light[4]
  property real expo: wall.expo
  property real tall: wall.tall
  property real clock: root.clock % 25600 // by then all the noise has come round
  property real quality: wall.quality
  property real headroom: wall.headroom
  property real white: wall.white
  property variant tLogo: Image { source: "originals/logo.png"; visible: false; smooth: true }
  property variant tNoise: Image { source: "originals/noise.png"; visible: false; smooth: true }

  blending: false
  layer.enabled: wall.layer.enabled && !!effect.cue
  layer.smooth: true
  layer.format: wall.layer.format
  layer.textureSize: wall.layer.textureSize
  fragmentShader: "originals.frag.qsb"
}
