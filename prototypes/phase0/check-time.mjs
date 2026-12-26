import { STRING, PIPE, compile, extend, spectrum, displacement, energy, at } from './model.mjs';
import { sound } from './sound.mjs';
const S = o => compile({ ...STRING, ...o }), P = o => compile({ ...PIPE, ...o }), time = f => { const t = performance.now(); f(); return (performance.now() - t).toFixed(1); };
for (let r = 0; r < 2; r++) for (const [n, mk] of [['標準の弦 4秒', () => [S({})]], ['うなり 4秒', () => [S({ length: .325 }), S({ length: .325, tension: 81.753 })]], ['弦2本 47Hz 10秒', () => [S({ length: 1.5, tension: 20, decay: 10 }), S({ length: 1.5, tension: 21, decay: 10 })]], ['弦2本 95Hz 10秒', () => [S({ length: 1.5, tension: 80, decay: 10 }), S({ length: 1.5, tension: 81, decay: 10 })]], ['弦2本 975Hz 10秒', () => [S({ length: .2, tension: 150, decay: 10 }), S({ length: .2, tension: 149, decay: 10 })]], ['開管1.5m 10秒', () => [P({ length: 1.5, decay: 10 })]]]) {
  let b; const c = time(() => { b = mk(); }), e = time(() => b.forEach(q => extend(q, q.last + 2 * q.N))), T = b[0].last * b[0].dt;
  if (r) console.log(n.padEnd(18), `準備 ${c} 鳴り終わりまで ${e} 倍音 ${time(() => spectrum(b, T))} 形 ${time(() => displacement(b[0], b[0].last))} エネルギー ${time(() => energy(b[0], b[0].last))} 1秒の音 ${time(() => sound(b, 0, 48000))} ms / 列の大きさ ${(b.reduce((s, q) => s + q.x.length * 8, 0) / 1e6).toFixed(1)}MB M=${b[0].M}`);
}
{ const a = S({}), c = S({}); extend(a, a.last + 2 * a.N); for (let q = 0; q < c.last + 2 * c.N; q += 27) extend(c, q); extend(c, c.last + 2 * c.N); console.log('27刻みずつ進めてもビットまで同じ', a.x.every((v, i) => v === c.x[i])); }
