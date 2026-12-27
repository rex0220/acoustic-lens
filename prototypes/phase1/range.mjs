// 直近の 1 周期で動いた範囲（5.3 の rangeOf の案）。たたき終わりより前は全部の刻み、後は 1 周期を 32 に分け、それぞれの真ん中の時刻の実際の波を、損失を入れずに前後へずらして、最小と最大を取る
import { pressureOf, shapeOf, stateAt } from '../../src/engine/index.ts';
import { displacementOf } from '../../src/engine/shape.ts';
import { AIR_STIFFNESS } from '../../src/engine/constants.ts';
import { voicesIn } from '../../src/engine/run.ts';
const own = (run, tick, index) => (index === 0 ? tick : Math.round(tick * run.tickSeconds / voicesIn(run)[index].body.tickSeconds)); // その共鳴体の刻み
export const periodOf = ({ cells, turnSign }) => 2 * cells * (turnSign === -1 ? 2 : 1);
/** その共鳴体の刻み t の、足し算の値。弦は変位、管は音圧 */
const totalAt = (run, t, index) => { const { body, ring } = voicesIn(run)[index]; if (body.type === 'pipe') return pressureOf(stateAt(run, t).state, 0).total; const { forward, backward } = displacementOf(body, t, ring.valuesAt(t)); return forward.map((v, i) => v + backward[i]); };
export function rangeOf(run, tick, index = 0, parts = 32) {
  const { body, ring } = voicesIn(run)[index], n = body.cells, size = 2 * n, period = periodOf(body), pipe = body.type === 'pipe', m = pipe ? n : n + 1, last = own(run, tick, index), start = Math.max(0, last - period + 1), step = Math.ceil(period / parts);
  const low = new Float64Array(m).fill(Infinity), high = new Float64Array(m).fill(-Infinity);
  for (let t = last; t >= start;) {
    if (t < body.tap.length) { const v = totalAt(run, t, index); for (let i = 0; i < m; i++) { low[i] = Math.min(low[i], v[i]); high[i] = Math.max(high[i], v[i]); } t -= 1; continue; } // たたき終わりより前は、左の端の近くに段ができるので、全部の刻みを使う
    const back = Math.min(step, t - Math.max(start, body.tap.length) + 1), mid = t - (back >> 1), ahead = t - mid, u = ring.valuesAt(mid); let w;
    if (pipe) w = u.map((v) => v * AIR_STIFFNESS); else { const path = new Float64Array(size); for (let i = 1; i < size; i++) path[i] = path[i - 1] + u[i - 1] * body.length / n; const off = path.reduce((a, c) => a + c, 0) / size; w = path.map((v) => v - off); }
    const wide = new Float64Array(3 * size); for (let i = 0; i < size; i++) { wide[i] = wide[i + 2 * size] = body.turnSign * w[i]; wide[i + size] = w[i]; } // 前後に 1 周ぶんずつ足した列
    for (let i = 0; i < m; i++) { const f = size + i, b = size + (pipe ? size - 1 - i : size - i); let lo = low[i], hi = high[i]; for (let j = -ahead; j < back - ahead; j++) { const v = wide[f + j] - wide[b + j]; if (v < lo) lo = v; if (v > hi) hi = v; } low[i] = lo; high[i] = hi; }
    t -= back;
  }
  return { low, high };
}
/** 全部の刻みを使ったもの。答え合わせ用 */
export function exactOf(run, tick, index = 0) { const { body } = voicesIn(run)[index], last = own(run, tick, index); let low, high; for (let t = Math.max(0, last - periodOf(body) + 1); t <= last; t++) { const v = totalAt(run, t, index); if (!low) { low = v.slice(); high = v.slice(); } else for (let i = 0; i < v.length; i++) { if (v[i] < low[i]) low[i] = v[i]; if (v[i] > high[i]) high[i] = v[i]; } } return { low, high }; }
/** 差の最大（範囲の、いちばん広い所の幅に対する %）。どこも動いていなければ、差が無いときに 0 */
export const missOf = (exact, found) => { let miss = 0, wide = 0, top = 0; exact.high.forEach((v, i) => { wide = Math.max(wide, v - exact.low[i]); top = Math.max(top, Math.abs(v), Math.abs(exact.low[i])); miss = Math.max(miss, Math.abs(v - found.high[i]), Math.abs(found.low[i] - exact.low[i])); }); return miss <= 1e-12 * top ? 0 : miss / wide * 100; };
