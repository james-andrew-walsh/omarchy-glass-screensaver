// ttfx, the text effects engine, running as WebAssembly (crt/ttfx-web builds it).
// The engine expects a small slice of a system: a clock, randomness, an environment. This page
// drives it on a virtual clock with a fixed seed, so these can all be plain answers.
let module;

// Compile once; each caller then takes an engine of its own, since one engine runs one effect.
export async function loadEffects(bytes) {
  module = await WebAssembly.compile(bytes);
}
export const ready = () => !!module;

export function newEngine() {
  if (!module) return null;
  let mem;
  const view = () => new DataView(mem.buffer);
  const wasi = {
    clock_time_get(_id, _precision, out) { view().setBigUint64(out, BigInt(Math.round(performance.now() * 1e6)), true); return 0; },
    environ_sizes_get(count, size) { view().setUint32(count, 0, true); view().setUint32(size, 0, true); return 0; },
    environ_get: () => 0,
    random_get(ptr, len) { crypto.getRandomValues(new Uint8Array(mem.buffer, ptr, len)); return 0; },
    fd_write(_fd, iovs, n, out) {
      let total = 0;
      for (let i = 0; i < n; i++) total += view().getUint32(iovs + i * 8 + 4, true);
      view().setUint32(out, total, true);
      return 0;
    },
    poll_oneoff: () => 52,
    proc_exit() { throw new Error("ttfx stopped"); },
  };
  const { exports } = new WebAssembly.Instance(module, { wasi_snapshot_preview1: wasi });
  mem = exports.memory;
  return exports;
}

// Start `command` (an effect name and its options) over `lines`, on a cols by rows canvas.
// Returns step(): the cells after one more tick, or null once the effect has settled.
export function effect(engine, command, lines, cols, rows, seed = 1, fps = 60) {
  if (!engine) return null;
  const bytes = new TextEncoder().encode(`${command}\n${lines.join("\n")}`);
  const at = engine.input(bytes.length);
  new Uint8Array(engine.memory.buffer, at, bytes.length).set(bytes);
  if (engine.start(seed, fps, cols, rows)) return null;
  return () => {
    const n = engine.step();
    if (n < 0) return null;
    const p = engine.cells();
    const u = new Uint32Array(engine.memory.buffer, p, n * 8), f = new Float32Array(engine.memory.buffer, p, n * 8), s = new Int32Array(engine.memory.buffer, p, n * 8);
    const cells = new Array(n);
    for (let i = 0, o = 0; i < n; i++, o += 8) {
      cells[i] = { x: u[o], y: u[o + 1], dx: f[o + 2], dy: f[o + 3], ch: u[o + 4], rgb: u[o + 5], layer: s[o + 6], id: u[o + 7] };
    }
    return cells;
  };
}
