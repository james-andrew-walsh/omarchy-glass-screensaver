// Draws the glass with WebGL2, as every browser shows it. player.js asks for:
//   texture, free   a picture on the graphics card
//   near            near.frag, into a texture
//   glass           glass.frag, onto the canvas
window.glassSDR = (canvas, lost, nearSource, glassSource, keep) => {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance", preserveDrawingBuffer: keep });
  if (!gl) return null;

  // Qt's dialect into the web's
  function translate(src) {
    return src.replace(/\/\/.*$/gm, "")
      .replace(/#version 440/, "#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;")
      .replace(/layout\(location = \d+\) in /g, "in ").replace(/layout\(binding = \d+\) uniform/g, "uniform")
      .replace(/layout\(std140[^{]*\{([^}]*)\};/, (_, body) => body.split(";").map((s) => s.trim()).filter(Boolean).map((s) => `uniform ${s};`).join("\n"));
  }
  // Drawn to the screen, the picture's top is up; drawn into a texture, its first row comes first.
  const vert = (up) => `#version 300 es\nout vec2 qt_TexCoord0;\nvoid main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0; qt_TexCoord0 = vec2(p.x, ${up ? "-p.y" : "p.y"}) * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
  function build(name, src, up, pictures) {
    const prog = gl.createProgram(), parts = [[gl.VERTEX_SHADER, vert(up)], [gl.FRAGMENT_SHADER, translate(src)]].map(([kind, text]) => { const sh = gl.createShader(kind); gl.shaderSource(sh, text); gl.compileShader(sh); gl.attachShader(prog, sh); return sh; });
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`${name}: ${parts.map((sh) => gl.getShaderInfoLog(sh)).join("\n") || gl.getProgramInfoLog(prog)}`);
    const wants = []; for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) { const u = gl.getActiveUniform(prog, i); wants.push([u.name, gl.getUniformLocation(prog, u.name), u.type]); }
    return { name, prog, wants, pictures };
  }
  function draw({ name, prog, wants, pictures }, values, textures) {
    gl.useProgram(prog); textures.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    for (const [key, where, kind] of wants) {
      const v = kind === gl.SAMPLER_2D ? pictures.indexOf(key) : values[key]; if (v === undefined || (kind === gl.SAMPLER_2D && v < 0)) throw new Error(`${name} wants ${key}, which player.js does not give`);
      if (kind === gl.FLOAT) gl.uniform1f(where, v); else if (kind === gl.FLOAT_VEC4) gl.uniform4fv(where, v); else if (kind === gl.SAMPLER_2D) gl.uniform1i(where, v); else throw new Error(`${key} in ${name} is of a kind sdr.js does not know`);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const near = build("near.frag", nearSource, false, ["tLight"]), glass = build("glass.frag", glassSource, true, ["tLight", "tSpill", "tWide", "tMove"]), into = gl.createFramebuffer();
  canvas.addEventListener("webglcontextlost", lost);

  return {
    canvas, hdr: false, most: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    texture(w, h, picture) {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
      if (picture) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, picture); else gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    },
    free: (t) => gl.deleteTexture(t),
    near(values, textures, to, w, h) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, into); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
      gl.viewport(0, 0, w, h); draw(near, values, textures); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    glass(values, textures) { gl.viewport(0, 0, canvas.width, canvas.height); draw(glass, values, textures); },
    end() { canvas.removeEventListener("webglcontextlost", lost); gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
};
