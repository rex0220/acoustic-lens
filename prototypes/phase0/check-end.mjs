// 開口端補正の係数を、Levine と Schwinger (1948) の積分 (1/π)∫ ln(1/(2 I1(x) K1(x))) dx/x² から求め直す
function I1K1(x) { // I1(x)e^-x と K1(x)e^x を、積分の表し方から求める
  let a = 0, b = 0; const n = 2000; for (let i = 0; i <= n; i++) { const t = Math.PI * i / n, w = i === 0 || i === n ? .5 : 1; a += w * Math.exp(x * (Math.cos(t) - 1)) * Math.cos(t); } a /= n;
  const T = Math.acosh(1 + 40 / x), m = 2000; for (let i = 0; i <= m; i++) { const t = T * i / m, w = i === 0 || i === m ? .5 : 1; b += w * Math.exp(-x * (Math.cosh(t) - 1)) * Math.cosh(t); } b *= T / m; return a * b;
}
// x = e^s と置いて足す。小さい x では被積分関数が -ln(x) くらいで、端は無視できる
let s = 0; const h = .02; for (let u = -14; u <= 12; u += h) { const x = Math.exp(u); if (x > 300) { s += h * Math.log(x / (1 - 3 / (8 * x * x))) / x; continue; } s += h * -Math.log(2 * I1K1(x)) / x; }
console.log('係数', (s / Math.PI).toFixed(5));
const nu = 1.51e-5, Pr = .71, al = (f, a) => Math.sqrt(2 * Math.PI * f * nu / 2) * (1 + .4 / Math.sqrt(Pr)) / (a * 343.2);
console.log('管の壁の損失だけのときの 60dB の時間(半径10mm)', [220, 440].map(f => `${f}Hz ${(Math.log(1000) / al(f, .01) / 343.2).toFixed(2)}秒`).join(' '));
for (const t of [-10, 0, 15, 20, 40]) console.log(t + '℃', Math.sqrt(1.4 * 287.053 * (273.15 + t)).toFixed(2), 'm/s');
