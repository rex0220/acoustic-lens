// 耳で比べるための WAV（各 4 秒、同じ組は同じ倍率）。使い方: node wav.mjs <出すフォルダー>
import { mkdirSync, writeFileSync } from 'node:fs';
import { soundOf, stringOf } from './stiff.mjs';
const dir = process.argv[2]; mkdirSync(dir, { recursive: true });
const SETS = [[['A-1-硬さ無し', { diameter: 1e-3, isStiff: false }], ['A-2-硬さ有り', { diameter: 1e-3 }]], [['B-1-長い弦', { diameter: 1e-3, length: 1.3, tension: 150 }], ['B-2-短い弦', { diameter: 1e-3, tension: 37.5 }]]];
for (const set of SETS) { const sounds = set.map(([, o]) => soundOf(stringOf(o), { count: 192_000 })), top = Math.max(...sounds.map((v) => v.reduce((m, x) => Math.max(m, Math.abs(x)), 0)));
  set.forEach(([name], k) => { const n = sounds[k].length, b = Buffer.alloc(44 + 2 * n); b.write('RIFF', 0); b.writeUInt32LE(36 + 2 * n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(2 * n, 40); sounds[k].forEach((v, i) => b.writeInt16LE(Math.round((v / top) * 0.5 * 32767 * Math.min(1, (n - i) / 480)), 44 + 2 * i)); writeFileSync(`${dir}/${name}.wav`, b); console.log(`${dir}/${name}.wav`); }); }
