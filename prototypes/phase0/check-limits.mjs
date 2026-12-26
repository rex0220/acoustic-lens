// 知っておく限界: 減り方を短くしたときの、中央で弾いた弦の偶数倍音。うなりの 2 本の刻み。12 個の下限
import { STRING, compile, spectrum, dB, displacement } from './model.mjs';
for (const decay of [1, 2, 4, 10]) { const b = compile({ ...STRING, at: .5, decay }), a = dB(spectrum([b])); let e = 0; for (let t = 0; t < 2 * b.N; t += 2) { const s = displacement(b, t); e = Math.max(e, Math.abs(s.plus[b.N] + s.minus[b.N]) / b.d.height); } console.log(`減り方 ${decay}秒 偶数倍音の最大 ${Math.max(a[1], a[3], a[5]).toFixed(0)}dB 右の端の動き ${(100 * e).toFixed(1)}%`); }
for (const tension of [80.65, 81.753]) { const b = compile({ ...STRING, length: .325, at: .5, tension }); console.log(tension, 'N', b.f1.toFixed(4), 'Hz N=' + b.N, (b.dt * 1e6).toFixed(4) + 'µs V=' + b.V.toFixed(2), 'M=' + b.M); }
const b = compile(STRING); console.log('標準の弦', b.f1.toFixed(4), 'Hz 波', b.c.toFixed(3), 'm/s 端から端', (b.tau * 1e3).toFixed(4), 'ms 1/8 =', b.N / 8, '刻み 鳴り終わり', b.last, '刻み');
