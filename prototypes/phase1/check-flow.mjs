// 開管の粒の見せ方: 通り抜ける流れを除いたまま（A）と、入れて、右から出た粒を左から入れ直す（B）を比べる
import { writeFileSync } from 'node:fs';
import { createRun, parseInstrument, shapeOf, stateAt } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const parts = [];
for (const id of ['open-pipe-1', 'closed-pipe-1']) {
  const run = createRun(parseInstrument(SAMPLES[id]).instrument); const trip = run.roundTrip; const length = 0.39; let still = 0, low = 0, high = 0;
  const a = [], b = []; const scale = 300; const places = Array.from({ length: 13 }, (_, i) => i / 13 + 1 / 26);
  for (let t = 0; t <= 4 * trip; t += 2) {
    const { state } = stateAt(run, t); const { total, through } = shapeOf(state, 0); const n = total.length - 1; const flow = through?.distance ?? 0;
    for (let i = t + 2; i <= n; i++) still = Math.max(still, Math.abs(total[i] + flow)); // 波がまだ着いていない所
    total.forEach((v) => { low = Math.min(low, v); high = Math.max(high, v); });
    places.forEach((p, k) => { const v = total[Math.round(p * n)]; (a[k] ??= []).push(p + (v * scale) / length); (b[k] ??= []).push(p + ((v + flow) * scale) / length); });
  }
  const { state } = stateAt(run, run.end); const all = shapeOf(state, 0).through?.distance ?? 0;
  console.log(id, `動き ${(low * 1e6).toFixed(0)}〜${(high * 1e6).toFixed(0)} µm、流れを足した、波が着く前の粒の動き ${(still * 1e6).toFixed(4)} µm 以下、鳴り終わりまでに通り抜ける ${(all * 1e3).toFixed(2)} mm（300 倍で管 ${(all * 300 / length).toFixed(1)} 本ぶん）`);
  for (const [name, set] of [['A 除いたまま', a], ['B 入れて、入れ直す', b]]) parts.push(`<figure><figcaption>${id} ${name}（横: 管の左→右、縦: 下へ 4 往復）</figcaption><svg viewBox="0 0 400 300" width="400" height="300"><rect width="400" height="300" fill="#fff" stroke="#999"/>${set.map((line) => { let d = '', last = null; line.forEach((x, i) => { const w = name[0] === 'B' ? ((x % 1) + 1) % 1 : x; d += `${last === null || Math.abs(w - last) > 0.5 ? 'M' : 'L'}${(w * 400).toFixed(1)} ${(i / (line.length - 1) * 300).toFixed(1)}`; last = w; }); return `<path d="${d}" fill="none" stroke="#2a78d6"/>`; }).join('')}</svg></figure>`);
}
writeFileSync(process.argv[2], `<!doctype html><meta charset="utf-8"><style>body{display:grid;grid-template-columns:1fr 1fr;margin:8px;font:13px sans-serif}figure{margin:4px}</style>${parts.join('')}`);
