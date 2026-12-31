// 息の図の見本。管の図の右の端に、息の流れを、計算した値の形で描く。高さ 4 mm の口を、管の断面の高さに合わせて大きく描く(縦も横も同じ倍率)
import { writeFileSync } from 'node:fs';
import { launch } from '../phase1/chrome.mjs';
import { blow, ringAt, pitch } from './breath.mjs';
const out = process.argv[2], J = r => { const { j, dt, rho, P, S1, S2: _ } = r; const U = Math.sqrt(2 * P / rho), T = j.window / (j.slow * U) / dt; const S2 = new Float64Array(r.n + 1); for (let t = 0; t < r.n; t++) S2[t + 1] = S2[t] + S1[t + 1];
  const at = d => { if (d <= 0) return 0; const f = Math.floor(d), g = d - f; return S2[f] + g * S1[f] + g * (g + 1) / 2 * r.v[f]; };
  // 息の中心の線の、口からの距離 s(0〜1)での横のずれ(m)。エッジ(s = 1)では、計算に使った値そのもの
  return { U, T, bend: (t, s) => { if (s <= 0) return 0; const D = T * s; return j.height * j.ratio / U * Math.exp(j.grow * j.window * s / j.height) * (at(t) - 2 * at(t - D) + at(t - 2 * D)) / (D * D); } }; };
const grain = (r, t) => { const { b } = r, lap = Math.floor(t / b.L), k = t % b.L, w = ringAt(r, lap); return Array.from({ length: b.N }, (_, i) => { const g = p => { const x = ((p - k) % b.L + b.L) % b.L; return (p - k < 0 ? b.R : 1) * w[x]; }; return (g(i) - g(b.L - 1 - i)) * 1.402 * 101325; }); };
function figure(r, t, W, H, label) {
  const { bend, U } = J(r), wide = W - 14 - Math.max((W - 14) / 11 + 4, 58), tall = Math.min(H * .36, 110), top = 22, bot = top + tall, end = 14 + wide, k = tall / 4, p = grain(r, t), reach = 2 * Math.max(...p.map(Math.abs), 60); let s = '';
  p.forEach((v, i) => { s += `<rect x="${14 + wide * i / p.length}" y="${top}" width="${wide / p.length + .5}" height="${tall}" fill="${v > 0 ? '#e0604a' : '#4a90e2'}" opacity="${Math.min(1, Math.abs(v) / reach * 2) * .85}"/>`; });
  const mid = [], L = [], R = []; for (let i = 0; i <= 24; i++) { const q = i / 24, y = top + tall * q, d = Math.max(-1.9, Math.min(1.9, bend(t, q) * (1 - (1 - q) ** 3) * 1000)), half = .5 + .1 * q; /* 符号: 口の流れ v は管の中へが正。管の中は左 */ L.push(`${end - (d + half) * k} ${y}`); R.push(`${end - (d - half) * k} ${y}`); mid.push(`${end - d * k} ${y}`); }
  s += `<path d="M14 ${top}H${end}M14 ${bot}H${end}" stroke="#5b607a" stroke-width="4"/>`;
  s += `<path d="M${L.join('L')}L${R.reverse().join('L')}Z" fill="#f1fa8c" opacity=".35"/><path d="M${mid.join('L')}" stroke="#f1fa8c" stroke-width="2" fill="none"/>`;
  s += `<path d="M${end - .5 * k - 9} ${top - 14}H${end - .5 * k}V${top}M${end + .5 * k + 9} ${top - 14}H${end + .5 * k}V${top}" stroke="#a4afd6" stroke-width="2" fill="none"/><path d="M${end} ${bot - 1}l5 12h-10z" fill="#f8f8f2"/>`;
  const edge = bend(t, 1) - r.j.offset, share = Math.round(50 + 50 * Math.tanh(edge / r.j.half)), low = bot + 22; s += `<text x="14" y="${bot + 18}">開いた端</text><text x="${end - 8}" y="${bot + 18}" text-anchor="end">息: 中へ ${share}%</text>`;
  const cm = (low + H) / 2, sy = (H - low) / 2 / (reach * .56); s += `<path d="M14 ${cm}H${end}" stroke="#44475a"/><path d="M${p.map((v, i) => `${14 + wide * (i + .5) / p.length} ${cm - v * sy}`).join('L')}" stroke="#f8f8f2" stroke-width="2.5" fill="none"/><text x="${W - 4}" y="${H - 6}" text-anchor="end">${label}</text>`;
  return `<svg width="${W}" height="${H}" style="background:#282a36;font:12.5px sans-serif;fill:#a4afd6;margin:4px">${s.replaceAll('<text', '<text fill="#a4afd6"')}</svg>`;
}
let html = '<body style="margin:0;background:#1e1f29">';
for (const [P, sizes] of [[100, [[342, 200]]]]) { const r = blow({ left: 'open', length: .39, decay: .5 }, P), { f } = pitch(r), t0 = Math.round(1.9 / r.dt), one = 1 / f / r.dt;
  let head = 0; const { bend } = J(r); for (let i = 0; i < 40; i++) head = Math.max(head, Math.abs(bend(Math.round(t0 + one * i / 40), 1))); console.log(P, 'エッジでの横のずれの頭', (head * 1000).toFixed(2), 'mm');
  for (const [W, H] of sizes) { html += '<div>'; for (let i = 0; i < (W > 500 ? 2 : 4); i++) html += figure(r, Math.round(t0 + one * i / (W > 500 ? 2 : 4)), W, H, `${P} Pa ${i}/${W > 500 ? 2 : 4} 周期`); html += '</div>'; } }
writeFileSync(`${out}/jet.html`, html); const c = await launch(); try { await c.size(704, 420); await c.open(`file://${out}/jet.html`); await c.shot(`${out}/jet.png`); } finally { await c.close(); }
