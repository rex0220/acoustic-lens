// 耳で聴くための見本(WAV、48 kHz)。引数は書き出す場所。倍率はどれも同じにして、大きさの違いを残す
import { writeFileSync } from 'node:fs';
import { compile, PIPE, raw } from '../phase0/model.mjs';
import { blow, sound } from './blow.mjs';
const dir = process.argv[2], RATE = 48000, HALF = 16, SCALE = 1.6; // 1 Pa を 1.6 とする(いちばん大きい 500 Pa の開管で 0.4 ほど)
function to48(x, dt) { const r = 1 / dt / RATE, n = Math.floor(x.length / r), out = new Float64Array(n), w = HALF * r; for (let i = 0; i < n; i++) { const c = i * r; let s = 0; for (let k = Math.max(0, Math.ceil(c - w)); k <= Math.min(x.length - 1, c + w); k++) { const u = (k - c) / r, a = Math.PI * u * .9; s += x[k] * (u ? Math.sin(a) / a : 1) * (.5 + .5 * Math.cos(Math.PI * u / HALF)); } out[i] = s / r * .9; } return out; }
function wav(name, parts) { const gap = new Float64Array(RATE * .4), x = parts.flatMap(p => [...p, ...gap]), b = Buffer.alloc(44 + 2 * x.length); let top = 0;
  b.write('RIFF', 0); b.writeUInt32LE(36 + 2 * x.length, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(2 * RATE, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(2 * x.length, 40);
  x.forEach((v, i) => { const s = v * SCALE; top = Math.max(top, Math.abs(s)); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + 2 * i); }); writeFileSync(`${dir}/${name}.wav`, b); console.log(name, '頭', top.toFixed(2), '長さ', (x.length / RATE).toFixed(1), '秒'); }
const blown = (left, P) => { const r = blow({ left }, P); return to48(sound(r), r.dt); }, tapped = left => { const b = compile({ ...PIPE, left }); return to48(Float64Array.from({ length: Math.round(.6 / b.dt) }, (_, t) => raw(b, t)), b.dt); };
wav('1-tap-then-blow-open', [tapped('open'), blown('open', 100)]);
wav('2-overblow-open-100-500', [blown('open', 100), blown('open', 500)]);
wav('3-overblow-closed-100-500', [blown('closed', 100), blown('closed', 500)]);
wav('4-same-breath-open-closed-100', [blown('open', 100), blown('closed', 100)]);
