// 硬い弦の「輪」の試作（設計書 8 章・付録 G）。いまのエンジンの Run に差し込んで、形・範囲・端に着いた波・解説の読み出しが、そのまま使えるかを見る。
// 動かし方: node --import ../phase1/hooks.mjs <これを読むもの>。製品のコードではない
import { YOUNG, DENSITY, THIN } from './stiff.mjs';
const { createRun, parseInstrument } = await import('../../src/engine/index.ts');
const { voicesIn } = await import('../../src/engine/run.ts');

/** 硬い弦の値。引く力 P は、張った梁の、1 点を引いたつり合いの式から（頂点の高さが height） */
export function valuesOf({ length = 0.65, tension = 80.65, diameter = THIN, decay = 4, damping = 0.06, at = 23, height = 3e-3, young = YOUNG, density = DENSITY * (diameter / THIN) ** 2 } = {}) {
  const ideal = Math.sqrt(tension / density) / (2 * length), B = (Math.PI ** 3 * young * diameter ** 4) / (64 * tension * length ** 2), pitch = (n) => n * ideal * Math.sqrt(1 + B * n * n);
  const crossing = 1 / (2 * pitch(1)), cells = Math.min(512, Math.max(96, 8 * Math.round((crossing * 96_000) / 8)));
  const rate = decay === null ? 0 : Math.log(1000) / decay, smoothing = (4 * rate * damping * crossing * cells ** 2) / Math.PI ** 2, logGain = smoothing * (1 - Math.cos(Math.PI / cells)) - rate * 2 * crossing;
  /** n 倍音が、1 秒に減る割合の対数。いまの弦と同じ式 */
  const loss = (n) => (smoothing * (1 - Math.cos((Math.PI * n) / cells)) - logGain) / (2 * crossing);
  const share = at / 100, reach = Math.PI / Math.sqrt(B), gone = (x) => -Math.expm1(-2 * reach * x);
  const give = share * (1 - share) - (gone(share) * gone(1 - share)) / (2 * gone(1)) / reach; // 引いた所の高さ × 張力 ÷（力 × 長さ）
  /** n 倍音の変位の大きさ（m） */
  const size = (n) => ((2 * height) / (Math.PI ** 2 * give)) * Math.sin(n * Math.PI * share) / (n * n * (1 + B * n * n));
  return { length, tension, density, diameter, decay, damping, at, height, ideal, B, pitch, crossing, cells, rate, smoothing, logGain, loss, size };
}
/** 輪。place 番目は、行きの波の、マスごとの傾きの平均（N から後は、裏返した帰りの波） */
export function ringOf(v) {
  const { cells, length, crossing } = v, size = 2 * cells, dt = crossing / cells, table = Float64Array.from({ length: 2 * size }, (_, j) => Math.cos((Math.PI * j) / size));
  const slopes = Float64Array.from({ length: cells }, (_, n) => (n === 0 ? 0 : (v.size(n) * Math.sin((Math.PI * n) / size) * cells) / length));
  const most = slopes.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  const valuesAt = (tick) => {
    const t = tick * dt, out = new Float64Array(size);
    for (let n = cells - 1; n > 0; n -= 1) {
      const now = slopes[n] * Math.exp(-v.loss(n) * t); if (Math.abs(now) < most * 1e-15) continue;
      const turn = 2 * Math.PI * v.pitch(n) * t, c = now * Math.cos(turn), s = now * Math.sin(turn);
      // cos(θ(i+½) − ωt)。表の番号は n(2i+1)、sin は 4 分の 1 周ずらす
      let j = n; const step = 2 * n, whole = 2 * size, quarter = size / 2;
      for (let i = 0; i < size; i += 1) { out[i] += c * table[j] + s * table[j >= quarter ? j - quarter : j - quarter + whole]; j += step; if (j >= whole) j -= whole; }
    }
    return out;
  };
  return { valuesAt, valueAt: (tick, place) => valuesAt(tick)[place] };
}
/** いまのエンジンの Run に、硬い弦の輪を差し込んだもの */
export function stiffRun(o) {
  const v = valuesOf(o), { cells, crossing, length } = v;
  const definition = { format: 'acoustic-lens-instrument', version: 1, name: '硬い弦', bodies: [{ type: 'string', length, tension: v.tension, density: 0.986, decay: v.decay, damping: 0.06, pluck: { at: v.at, height: 3 } }] };
  const parsed = parseInstrument(definition); if (!parsed.ok) throw new Error(JSON.stringify(parsed));
  const body = { ...parsed.instrument.bodies[0], waveSpeed: length / crossing, fundamental: v.pitch(1), cells, tickSeconds: crossing / cells, smoothing: v.smoothing, logGain: v.logGain, start: new Array(2 * cells).fill(0) };
  const run = createRun({ name: '硬い弦', bodies: [body] }), ring = ringOf(v);
  voicesIn(run)[0] = { body: voicesIn(run)[0].body, ring, blown: null };
  return { run, v, ring, definition };
}
/** 聴く音。256 個の区切りごとに、sin・cos・exp から始め、区切りの中は掛け算で回す。標本の番号だけで決まるので、何個ずつ作っても同じ */
export const BLOCK = 256;
export function heardOf(v, rate = 48_000, limit = 20_000) {
  const tones = []; for (let n = 1; n < v.cells && v.pitch(n) < limit; n += 1) { const w = (2 * Math.PI * v.pitch(n)) / rate, d = v.loss(n) / rate; tones.push({ w, d, force: (v.size(n) * n * Math.PI * v.tension * (1 + v.B * n * n)) / v.length, c: Math.exp(-d) * Math.cos(w), s: Math.exp(-d) * Math.sin(w) }); }
  const loud = Math.max(...tones.map(({ force }) => Math.abs(force)));
  const block = (k) => { const out = new Float64Array(BLOCK), from = k * BLOCK; for (let j = tones.length - 1; j >= 0; j -= 1) { const { w, d, force, c, s } = tones[j], size = force * Math.exp(-d * from); if (Math.abs(size) < loud * 1e-12) continue; let re = size * Math.cos(w * from), im = size * Math.sin(w * from); for (let i = 0; i < BLOCK; i += 1) { out[i] += re; const next = re * c - im * s; im = re * s + im * c; re = next; } } return out; };
  const render = (first, count) => { const out = new Float64Array(count); for (let k = Math.floor(first / BLOCK); k * BLOCK < first + count; k += 1) { const b = block(k); for (let i = Math.max(0, first - k * BLOCK); i < BLOCK && k * BLOCK + i < first + count; i += 1) out[k * BLOCK + i - first] = b[i]; } return out; };
  return { render, tones };
}
