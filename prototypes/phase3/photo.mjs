// 硬さの無い弦と、有る弦の、形・波形・倍音の場所を 1 枚に描く（見て確かめるため）。使い方: node photo.mjs <出す PNG>
import { writeFileSync } from 'node:fs';
import { launch } from '../phase1/chrome.mjs';
import { cents, countTo, forcesOf, soundOf, startOf, stringOf, wavesAt } from './stiff.mjs';
const file = process.argv[2], W = 360, H = 90;
const CASES = [['硬さ無し 1.0 mm 0.65 m', { diameter: 1e-3, isStiff: false }], ['硬さ有り 1.0 mm 0.65 m', { diameter: 1e-3 }], ['1.3 m 150 N', { diameter: 1e-3, length: 1.3, tension: 150 }], ['0.65 m 37.5 N', { diameter: 1e-3, tension: 37.5 }]];
const line = (values, top, color) => `<polyline fill="none" stroke="${color}" stroke-width="1.3" points="${Array.from(values, (v, i) => `${((i / (values.length - 1)) * W).toFixed(1)},${(H / 2 - (v / top) * (H / 2 - 4)).toFixed(1)}`).join(' ')}"/>`;
const box = (title, inner) => `<div><small>${title}</small><svg width="${W}" height="${H}" style="background:#f6f6f6;display:block">${inner}</svg></div>`;
let html = '<meta charset="utf-8"><body style="font:12px sans-serif;margin:8px;display:grid;grid-template-columns:repeat(4,370px);gap:4px">';
const rows = CASES.map(([name, o]) => { const s = stringOf(o), start = startOf(s, countTo(s)), T = 1 / s.frequency(1);
  const at = (turns) => { const going = [], coming = [], sum = []; for (let i = 0; i <= 256; i += 1) { const [p, q] = wavesAt(s, start, turns * T, (i * s.length) / 256); going.push(p); coming.push(q); sum.push(p + q); } return line(going, 3.2e-3, '#d33') + line(coming, 3.2e-3, '#36c') + line(sum, 3.2e-3, '#111'); };
  const wave = (seconds) => { const first = Math.round(seconds * 48000), v = soundOf(s, { first, count: Math.round(3 * T * 48000) }); return line(v, Math.max(...v.map(Math.abs)), '#111'); };
  const f = forcesOf(s, start), strong = Math.max(...f.slice(1, 13).map(Math.abs)); let bars = '';
  for (let n = 1; n <= 12; n += 1) { const level = Math.max(-50, 20 * Math.log10(Math.abs(f[n]) / strong)), x = (s.frequency(n) / s.frequency(1)) * (W / 17.5), h = (1 + level / 50) * (H - 12); bars += `<line x1="${n * (W / 17.5)}" x2="${n * (W / 17.5)}" y1="0" y2="${H}" stroke="#bbb" stroke-dasharray="2 2"/><rect x="${x - 4}" y="${H - h}" width="8" height="${h}" fill="#36c"/>`; }
  return [[`${name} 0 往復`, at(0)], ...[0.125, 0.25, 0.5, 1, 2, 10, 50].map((k) => [`${k} 往復`, at(k)]), ['波形 0 秒から 3 周期', wave(0)], ['波形 0.5 秒から', wave(0.5)], ['倍音の場所（点線が整数倍）', bars]]; });
for (let r = 0; r < rows[0].length; r += 1) for (const c of rows) html += box(...c[r]);
writeFileSync(`${file}.html`, html); const page = await launch(); await page.size(1510, 1240); await page.open(`file://${file}.html`); await page.run('new Promise((ok) => setTimeout(ok, 800))'); await page.shot(file); await page.close();
