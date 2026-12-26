// 聴く音(48 kHz)。倍音の足し算との比べ、128 個ずつ、鳴り終わり、大きさ
import { STRING, PIPE, compile, loop, raw, cell } from './model.mjs';
import { sound, FS, endSeconds } from './sound.mjs';
const S = o => compile({ ...STRING, ...o }), P = o => compile({ ...PIPE, ...o });
for (const [L, T] of [[.65, 80.65], [.2, 150], [1.5, 20]]) {
  const b = S({ length: L, tension: T, decay: null }), a = sound([b], 24000, 24000), A = n => 2 * T * .003 * Math.sin(n * Math.PI * .23) / (n * Math.PI * L * .23 * .77), nm = Math.floor(18000 / b.f1);
  const spec = f => { let r = 0, i = 0; for (let k = 0; k < a.length; k++) { const w = 1 - Math.cos(2 * Math.PI * (k + .5) / a.length), p = 2 * Math.PI * f * (24000 + k) / FS; r += w * a[k] * Math.cos(p); i += w * a[k] * Math.sin(p); } return [2 * r / a.length, 2 * i / a.length]; };
  let worst = 0, junk = 0; for (let n = 1; n <= nm; n += Math.max(1, Math.floor(nm / 40))) { const [r, i] = spec(n * b.f1), s = Math.sin(Math.PI * n / b.L) / (Math.PI * n / b.L); worst = Math.max(worst, Math.hypot(r - A(n) * s, i) / Math.abs(A(1))); }
  for (let n = 1; n < nm; n += 3) { const [r, i] = spec((n + .5) * b.f1); junk = Math.max(junk, Math.hypot(r, i) / Math.abs(A(1))); }
  console.log(`L=${L} f1=${b.f1.toFixed(1)} 倍音${nm}までの差の最大(基音=1) ${worst.toExponential(1)} 倍音の間の成分 ${(20 * Math.log10(junk)).toFixed(0)}dB`);
}
const pairs = { うなり: () => [S({ length: .325, at: .5 }), S({ length: .325, at: .5, tension: 81.753 })], '1秒と10秒': () => [S({ decay: 1 }), S({ decay: 10, tension: 90 })], 開管: () => [P({})], 閉管: () => [P({ left: 'closed' })] };
for (const [n, mk] of Object.entries(pairs)) {
  const a = mk(), c = mk(), stop = Math.floor(endSeconds(a) * FS), bits = (x, y) => x.every((v, i) => Object.is(v, y[i])), parts = (m, k) => Float64Array.from(Array.from({ length: k }, (_, i) => [...sound(c, m + i * 128, 128)]).flat());
  const z = sound(a, stop - 500, 1024); console.log(n.padEnd(8), '128個ずつでも同じ(Float64、Object.is): 初め', bits(sound(a, 0, 12800), parts(0, 100)), ' 鳴り終わりをまたぐ所', bits(z, parts(stop - 500, 8)), ' 終わりの後は全部 0', z.slice(501).every(v => v === 0), ' 手前は 0 でない', z.slice(0, 500).some(v => v !== 0));
}
{ const [a, c] = pairs['1秒と10秒'](), T = 9.5; console.log('減り方 1 秒の弦の、9.5 秒での大きさ/初め', (Math.max(...loop(a, Math.round(T / a.dt)).map(Math.abs)) / Math.max(...loop(a, 0).map(Math.abs))).toExponential(1), '有限', loop(a, Math.round(T / a.dt)).every(Number.isFinite)); }
{ const b = S({}); let ok = true; for (let t = 0; t < 3000; t += 7) ok &&= Object.is(raw(b, t), 2 * b.stiff * loop(b, t)[b.L - 1]); const c = S({}); loop(c, c.last); loop(c, 5); let same = true; for (const t of [9999, 3, 200000, 431, 432]) same &&= loop(c, t).every((v, i) => Object.is(v, cell(b, t, i))); console.log('図の波と音の波が同じ', ok, ' 行ったり来たりしても同じ', same); }
const peak = b => sound(b, 0, 9600).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
console.log('頭の値', [['弦 標準', [S({})]], ['10%', [S({ at: .1 })]], ['50%', [S({ at: .5 })]], ['いちばん大きい(5% 0.2m 150N)', [S({ at: .05, length: .2, tension: 150 })]], ['いちばん小さい(50% 1.5m 20N 1秒)', [S({ at: .5, length: 1.5, tension: 20, decay: 1 })]], ['うなり', pairs.うなり()], ['開管', [P({})]], ['閉管', [P({ left: 'closed' })]], ['開管 r=20', [P({ radius: .02 })]], ['開管 r=5', [P({ radius: .005 })]]].map(([n, b]) => `${n} ${peak(b).toPrecision(3)}${b[0].string ? 'N' : 'Pa'}`).join('、'));
// 鳴り終わりの時計。期待する時刻は、sound.mjs を使わずに、ここで決める
for (const [n, o] of [['0.22m 1秒 + 0.65m 減らない', [{ length: .22, decay: 1 }, { decay: null }]], ['順を逆', [{ decay: null }, { length: .22, decay: 1 }]]]) { const b = o.map(S), dt = b[0].dt, stop = Math.round(10 / dt) * dt, first = Math.floor(stop * FS) + 1, y = sound(b, first - 3, 12); console.log(n, '鳴り終わり', stop.toFixed(9), '秒 過ぎた標本が全部 0', y.slice(3).every(v => v === 0), ' 手前の 3 つ', [...y.slice(0, 3)].map(v => v.toFixed(3)).join(' ')); }
