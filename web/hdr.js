// Draws the glass with WebGPU, the only way a web page can go brighter than white. It does the same for
// player.js as sdr.js, with the same shaders, put into WebGPU's language by tools/web/wgsl.mjs.
// It gives up, and player.js uses sdr.js, unless the browser confirms that the canvas takes HDR.
window.glassHDR = async (canvas, lost) => {
  if (!navigator.gpu) throw new Error("this browser has no WebGPU");
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }); if (!adapter) throw new Error("no graphics card for WebGPU");
  const gpu = await adapter.requestDevice(), context = canvas.getContext("webgpu"), format = "rgba16float";
  let ended = false; gpu.lost.then(() => { if (!ended) lost(); });
  try {
    context.configure({ device: gpu, format, alphaMode: "opaque", colorSpace: "srgb", toneMapping: { mode: "extended" } });
    if (context.getConfiguration?.()?.toneMapping?.mode !== "extended") throw new Error("this browser's canvas stops at white");

    const VERT = "struct Out { @builtin(position) at: vec4f, @location(0) uv: vec2f }\n@vertex fn main(@builtin(vertex_index) i: u32) -> Out { let p = vec2f(f32(i & 1u), f32(i >> 1u)) * 4.0 - 1.0; return Out(vec4f(p, 0.0, 1.0), vec2f(p.x, -p.y) * 0.5 + 0.5); }";
    const reader = gpu.createSampler({ magFilter: "linear", minFilter: "linear" }), vertex = { module: gpu.createShaderModule({ code: VERT }), entryPoint: "main" };
    async function build(name, target) {
      const { code, places, size } = window.GLASS_WGSL[name];
      const pipe = await gpu.createRenderPipelineAsync({ layout: "auto", vertex, fragment: { module: gpu.createShaderModule({ code }), entryPoint: "main", targets: [{ format: target }] }, primitive: { topology: "triangle-list" } });
      return { name, pipe, places: Object.entries(places).filter(([key]) => key !== "qt_Matrix"), data: new Float32Array(size / 4), buffer: gpu.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }) };
    }
    const [near, glass] = await Promise.all([build("near", "rgba8unorm"), build("glass", format)]);
    function draw({ name, pipe, places, data, buffer }, values, textures, view) {
      for (const [key, place] of places) { const v = values[key]; if (v === undefined) throw new Error(`${name}.frag wants ${key}, which player.js does not give`); if (typeof v === "number") data[place] = v; else data.set(v, place); }
      gpu.queue.writeBuffer(buffer, 0, data);
      const jobs = gpu.createCommandEncoder(), pass = jobs.beginRenderPass({ colorAttachments: [{ view, loadOp: "clear", storeOp: "store" }] });
      pass.setPipeline(pipe);
      pass.setBindGroup(0, gpu.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }, ...textures.map((t, i) => ({ binding: i + 1, resource: t.createView() })), { binding: 9, resource: reader }] }));
      pass.draw(3); pass.end(); gpu.queue.submit([jobs.finish()]);
    }
    return {
      canvas, hdr: true, most: gpu.limits.maxTextureDimension2D,
      texture(w, h, picture) {
        const size = picture ? [picture.width, picture.height] : [w, h], t = gpu.createTexture({ size, format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
        if (picture) gpu.queue.copyExternalImageToTexture({ source: picture }, { texture: t }, size);
        return t;
      },
      free: (t) => t.destroy(),
      near: (values, textures, to) => draw(near, values, textures, to.createView()),
      glass: (values, textures) => draw(glass, values, textures, context.getCurrentTexture().createView()),
      end() { ended = true; gpu.destroy(); },
    };
  } catch (why) { ended = true; gpu.destroy(); throw why; }
};
