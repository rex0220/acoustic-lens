// 太くて硬さの無い弦の Run。floor は、1 秒の刻みの数の下限。ほかの try-*.mjs が読む
const { compileInstrument } = await import('../../src/engine/definition/compile.ts');
const { createRun } = await import('../../src/engine/index.ts');
export function thickRun({ length, tension, diameter, decay = 4, damping = 0.06, at = 23, floor = 0 }) {
  const density = 0.986 * (diameter / 0.4) ** 2, body = compileInstrument({ name: 'x', bodies: [{ type: 'string', length, tension, density, decay, damping, pluck: { at, height: 3 } }] }).bodies[0];
  const crossing = length / body.waveSpeed, cells = Math.max(body.cells, floor ? 8 * Math.ceil((crossing * floor) / 8) : 0); if (cells === body.cells) return { run: createRun({ name: 'x', bodies: [body] }), body };
  const rate = decay === null ? 0 : Math.log(1000) / decay, smoothing = (4 * rate * damping * crossing * cells ** 2) / Math.PI ** 2, logGain = smoothing * (1 - Math.cos(Math.PI / cells)) - rate * 2 * crossing;
  const before = 3e-3 / (length * at / 100), after = -3e-3 / (length * (1 - at / 100)), forward = Array.from({ length: cells }, (_, i) => { const s = Math.min(1, Math.max(0, (at / 100) * cells - i)); return (s * before + (1 - s) * after) / 2; });
  const next = { ...body, cells, tickSeconds: crossing / cells, smoothing, logGain, start: [...forward, ...[...forward].reverse()] }; return { run: createRun({ name: 'x', bodies: [next] }), body: next };
}
