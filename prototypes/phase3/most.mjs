// 倍音がいちばん多い弦の、1 つの時刻の形と、減らない 10 秒の音の時間
import { countTo, soundOf, startOf, stringOf, wavesAt } from './stiff.mjs';
let top = [0]; for (const length of [0.2, 0.65, 1.5]) for (const tension of [20, 80.65, 150]) for (const diameter of [0.4e-3, 0.6e-3, 0.8e-3, 1e-3, 1.2e-3]) { const o = { length, tension, diameter }, n = countTo(stringOf(o)); if (n > top[0]) top = [n, o]; }
const s = stringOf(top[1]), start = startOf(s, top[0]); let best = Infinity; for (let k = 0; k < 10; k += 1) { const t = performance.now(); for (let i = 0; i <= 512; i += 1) wavesAt(s, start, 3 + k, (i * s.length) / 512); best = Math.min(best, performance.now() - t); }
const t = performance.now(); soundOf(stringOf({ ...top[1], decay: null }), { count: 480_000 }); console.log(top[0], JSON.stringify(top[1]), `形 ${best.toFixed(1)} ms、音 ${(performance.now() - t).toFixed(0)} ms`);
