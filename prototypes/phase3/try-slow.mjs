// 1x の「ゆっくり動いて見える形」（slowTick）を、硬い弦でそのまま使ったときの、コマごとのちらつき。ちらつきは、前後のコマの真ん中から、どれだけ外れるか（頭に対する割合）。硬さの無い弦と比べる
// 動かし方: node --import ../phase1/hooks.mjs try-slow.mjs
import { stiffRun } from './voice.mjs';
import { thickRun } from './try-thick-run.mjs';
const { stateAt, shapeOf, tickAt } = await import('../../src/engine/index.ts');
const { slowTick } = await import('../../src/ui/model/slow.ts');
const top = (x) => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0), shape = (run, tick) => shapeOf(stateAt(run, tick).state, 0).total;
/** 案: 直近の往復でなく、`hold` 秒ごとに 1 つの往復を決め、その中を進む */
const held = (hold) => (run, tick) => { const P = run.roundTrip, t = tick * run.tickSeconds, from = tickAt(run, Math.floor(t / hold + 1e-9) * hold), chosen = Math.max(0, Math.floor(from / P) - 1) * P + Math.round((t % 1) * P); return Math.min(chosen, tick); };
const shake = (run, pick, from, to) => { const at = (k) => { const t = k / 60; return shape(run, pick(run, tickAt(run, t), 0)); }; const big = top(shape(run, 0)), list = []; let [a, b] = [at(from * 60 - 1), at(from * 60)]; for (let k = from * 60 + 1; k < to * 60; k += 1) { const c = at(k), scale = big * 10 ** ((-60 * (k / 60)) / 4 / 20); let most = 0; for (let i = 0; i < c.length; i += 4) most = Math.max(most, Math.abs(b[i] - (a[i] + c[i]) / 2)); list.push(most / scale); [a, b] = [b, c]; } list.sort((x, y) => x - y); return `ふつう ${(list[list.length >> 1] * 100).toFixed(1)}%、多いとき（10 回に 1 回） ${(list[Math.floor(list.length * 0.9)] * 100).toFixed(1)}%`; };
for (const [name, o] of [['実験 A', { length: 0.65, tension: 80.65, diameter: 1 }], ['長い弦', { length: 1.3, tension: 150, diameter: 1 }], ['短い弦', { length: 0.65, tension: 37.5, diameter: 1 }], ['0.4 mm', { length: 0.65, tension: 80.65, diameter: 0.4 }]]) { const plain = thickRun(o).run, { run } = stiffRun({ ...o, diameter: o.diameter * 1e-3 }); for (const [from, to] of [[0.2, 1], [1, 2]]) console.log(`${name} ${from}〜${to} 秒 硬さ無し: ${shake(plain, slowTick, from, to)} ／ 硬さ有り: ${shake(run, slowTick, from, to)} ／ 有り、0.25 秒ごと: ${shake(run, held(0.25), from, to)}`); }
