// 2A-07: 2 桁の強さで、tanh の値を 1e-16・1e-12 だけ変えても、鳴る倍音が同じか
import { run, pitch, rms } from './common.mjs';
const left = process.argv[2], two = []; for (let d = 20; d < 100; d++) two.push(d); for (let d = 100; d <= 1200; d += 10) two.push(d);
const own = Math.tanh, state = P => { const r = run({ left }, P), h = pitch(r); return rms(r, 1.98 - 8 * h.n / h.f, 1.98) < .01 ? 0 : h.n; }, bad = []; let was = 0, down = [];
for (const P of two) { Math.tanh = own; const a = state(P); if (a < was) down.push(`${P}: ${was}→${a}`); was = a; for (const e of [2.3e-16, 1e-12, 1e-9]) { Math.tanh = x => own(x) * (1 + e); if (state(P) !== a) bad.push(`${P} Pa ε ${e}`); } }
console.log('2A-07', left, `${two.length} 段、下がった所 ${down.join('、') || '無し'}、わずかな差で変わった所 ${bad.join('、') || '無し'}`);
