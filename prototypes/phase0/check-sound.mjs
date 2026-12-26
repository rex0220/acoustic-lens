import { STRING, PIPE, compile, raw, dB } from './model.mjs';
import { sound } from './sound.mjs';
const S = o => compile({ ...STRING, ...o }), P = o => compile({ ...PIPE, ...o }), FS = 48000;
// 1) 減らない弦の 48 kHz の音を、倍音の足し算(20 kHz まで)と比べる
for (const [L, T] of [[.65, 80.65], [.2, 150], [1.5, 20]]) {
  const b = S({ length: L, tension: T, decay: null }), a = sound([b], 24000, 24000), A = n => 2 * T * .003 * Math.sin(n * Math.PI * .23) / (n * Math.PI * L * .23 * .77);
  let e = 0, m = 0; const nm = Math.floor(18000 / b.f1); // 18 kHz までの成分だけ、最小二乗でなく直接の相関で比べる
  const spec = (y, f) => { let r = 0, i = 0; for (let k = 0; k < y.length; k++) { const w = 1 - Math.cos(2 * Math.PI * (k + .5) / y.length), p = 2 * Math.PI * f * (24000 + k) / FS; r += w * y[k] * Math.cos(p); i += w * y[k] * Math.sin(p); } return [2 * r / y.length, 2 * i / y.length]; };
  let worst = 0; for (let n = 1; n <= nm; n += Math.max(1, Math.floor(nm / 40))) { const [r, i] = spec(a, n * b.f1), s = Math.sin(Math.PI * n / (2 * b.N)) / (Math.PI * n / (2 * b.N)); worst = Math.max(worst, Math.hypot(r - A(n) * s, i) / Math.abs(A(1))); }
  // 倍音でない所に出た成分(折り返しなど)
  let junk = 0; for (let n = 1; n < nm; n += 3) { const [r, i] = spec(a, (n + .5) * b.f1); junk = Math.max(junk, Math.hypot(r, i) / Math.abs(A(1))); }
  console.log(`L=${L} f1=${b.f1.toFixed(1)} 倍音${nm}までの差の最大(基音=1) ${worst.toExponential(1)} 倍音の間の成分 ${(20 * Math.log10(junk)).toFixed(0)}dB`);
}
// 2) まとめて作っても、128 個ずつ作っても同じか
{ const b = [S({ length: .325 }), S({ length: .325, tension: 81.753 })], a = sound(b, 0, 12800), c = [S({ length: .325 }), S({ length: .325, tension: 81.753 })]; let ok = true; for (let i = 0; i < 100; i++) sound(c, i * 128, 128).forEach((v, k) => { if (v !== a[i * 128 + k]) ok = false; }); console.log('128個ずつでもビットまで同じ', ok); }
// 3) 大きさの範囲(頭の値)
const peak = b => sound(b, 0, 9600).reduce((m, v) => Math.max(m, Math.abs(v)), 0), rms = b => Math.sqrt(sound(b, 0, 9600).reduce((m, v) => m + v * v, 0) / 9600);
for (const [n, b] of [['弦 標準', [S({})]], ['弦 10%', [S({ at: .1 })]], ['弦 50%', [S({ at: .5 })]], ['弦 5% 0.2m 150N', [S({ at: .05, length: .2, tension: 150 })]], ['弦 50% 1.5m 20N', [S({ at: .5, length: 1.5, tension: 20 })]], ['うなり', [S({ length: .325 }), S({ length: .325, tension: 81.753 })]], ['開管', [P({})]], ['閉管', [P({ left: 'closed' })]], ['開管 r=20', [P({ radius: .02 })]], ['開管 r=5', [P({ radius: .005 })]]]) console.log(n.padEnd(16), '頭', peak(b).toPrecision(3), 'RMS(0.2秒)', rms(b).toPrecision(3), b[0].string ? 'N' : 'Pa(1m)');
