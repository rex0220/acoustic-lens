// 図の倍率に使う「揺れの頭」。決めた数の時刻だけを見て求めたものが、細かく探したもの（減らない弦、10 秒、2 万の時刻）に、どれだけ足りないか。時間も
// 動かし方: node --import ../phase1/hooks.mjs try-top.mjs
import { valuesOf } from './voice.mjs';
const PLACES = 64, SINE = Float64Array.from({ length: 2 * PLACES }, (_, i) => Math.sin((Math.PI * i) / PLACES));
export function topOf(v, seconds, count, floor = 1e-3) {
  const parts = []; for (let n = 1; n < v.cells; n += 1) { const a = v.size(n); if (Math.abs(a) > v.height * floor) parts.push({ n, a, w: 2 * Math.PI * v.pitch(n), loss: v.loss(n) }); }
  let top = 0; const line = new Float64Array(PLACES); for (let k = 0; k <= count; k += 1) { const t = (seconds * k) / count; line.fill(0); for (const { n, a, w, loss } of parts) { const now = a * Math.exp(-loss * t) * Math.cos(w * t); for (let i = 1, j = n % (2 * PLACES); i < PLACES; i += 1) { line[i] += now * SINE[j]; j += n; while (j >= 2 * PLACES) j -= 2 * PLACES; } } for (const y of line) top = Math.max(top, Math.abs(y)); } return top;
}
const list = []; for (const length of [0.2, 0.65, 1.5]) for (const tension of [20, 80.65, 150]) for (const diameter of [0.4e-3, 1e-3, 1.2e-3]) for (const at of [5, 10, 23, 50]) list.push({ length, tension, diameter, at, decay: null });
const truth = list.map((o) => topOf(valuesOf(o), 10, 20_000)); const first = list.map((o) => topOf(valuesOf(o), 0, 1) );
for (const [seconds, count] of [[1, 256], [1, 512], [3, 512], [1, 1024], [3, 1024]]) { let short = 0, slow = 0, name = ''; list.forEach((o, i) => { const v = valuesOf(o), t = performance.now(), top = topOf(v, seconds, count); slow = Math.max(slow, performance.now() - t); const miss = 1 - top / truth[i]; if (miss > short) { short = miss; name = JSON.stringify(o); } }); console.log(`${seconds} 秒を ${count} 回: 足りない分 最大 ${(short * 100).toFixed(1)}% ${name}、時間 最大 ${slow.toFixed(1)} ms`); }
for (const at of [5, 10, 23, 50]) { const r = list.map((o, i) => (o.at === at ? truth[i] / first[i] : 0)).filter(Boolean); console.log(`${at}%: 本当の頭 ÷ 離す前の頂点 ${Math.min(...r).toFixed(3)}〜${Math.max(...r).toFixed(3)}`); }
