// 録音から「標準の弦」の基音の高さを求める（AUD-07、設計書 6.10）。動かし方: node --import ./prototypes/phase1/hooks.mjs prototypes/phase1/pitch/recording.mjs に、下を付ける
//   録音.m4a …              1 本ずつ、計算の高さと比べる
//   --pair 48.m4a 44.m4a [時計]  同じ録音機・同じブラウザーの 2 本を比べる。録音機の時計のずれは、どちらにも同じだけ入るので、差には出ない（1bB-01）。時計は、48 kHz のときに main.ts が読んだずれ（セント。書かなければ 0）
//   --self 空のフォルダー      道具そのものの確かめ（計算で作った音を、部屋の響きと雑音と別の時計を混ぜて m4a にし、同じ道で読む）
// 鳴り始めの 0.2 秒から 2.5 秒までを短い窓で分け、位相の進み方に直線を当てる。3 回とも、計算の高さとの差が 1 セント以内なら合格。読めなければ「決められない」で終わる
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { createRun, parseInstrument, renderSound } from '../../../src/engine/index.ts';
import { SAMPLES } from '../../../src/samples/index.ts';
import { centsOf, fitLine } from './line.ts';
const run = createRun(parseInstrument(SAMPLES['string-1']).instrument), F0 = run.bodies[0].fundamental, RATE = 48_000, FROM = 0.2, TO = 2.5, WINDOW = 0.2, HOP = 0.05, LIMIT = 1, TIMES = 3;

/** どの形の録音も、1 チャンネル・48 kHz の値にする。録った機械の時計のずれは、そのまま残る */
function read(file) {
  const dir = mkdtempSync(join(tmpdir(), 'al-pitch-')), out = join(dir, 'x.f32');
  try { execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', out]); const b = readFileSync(out); return new Float32Array(b.buffer, b.byteOffset, b.length >> 2); } finally { rmSync(dir, { recursive: true, force: true }); }
}
/** 時刻 t からの窓の、f Hz の成分 */
function tone(x, t, f, length) {
  const a = Math.round(t * RATE), n = Math.round(length * RATE); let re = 0, im = 0, w = 0;
  for (let i = 0; i < n; i += 1) { const k = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n), p = (2 * Math.PI * f * (a + i)) / RATE; re += k * x[a + i] * Math.cos(p); im -= k * x[a + i] * Math.sin(p); w += k; }
  return [(2 * re) / w, (2 * im) / w];
}
/** 鳴り始め。220 Hz のあたりの大きさが、直前の 0.2 秒は小さく、いま急に大きくなった所 */
function startsOf(x) {
  const step = 0.01, level = []; for (let t = 0; t + 0.05 < x.length / RATE; t += step) level.push(Math.hypot(...tone(x, t, 215, 0.05)));
  const top = [...level].sort((a, b) => b - a)[20] ?? 0, starts = [];
  for (let i = 20; i < level.length; i += 1) if (level[i] > top * 0.4 && Math.max(...level.slice(i - 20, i - 8)) < top * 0.15 && (!starts.length || i * step - starts.at(-1) > 2)) starts.push(i * step + 0.02);
  return starts;
}
function pitchOf(x, start) {
  let best = [0, 0]; for (let f = F0 * 0.88; f < F0 * 1.12; f += 0.2) { const size = Math.hypot(...tone(x, start + FROM, f, 1)); if (size > best[0]) best = [size, f]; } const near = best[1];
  const points = []; let last = 0;
  for (let t = FROM; t + WINDOW <= TO + 1e-9; t += HOP) { const [re, im] = tone(x, start + t, near, WINDOW); let phase = Math.atan2(im, re); if (points.length) phase += Math.round((last - phase) / (2 * Math.PI)) * 2 * Math.PI; last = phase; points.push([t, phase, re * re + im * im]); }
  const line = fitLine(points), cents = centsOf((near + line.slope / (2 * Math.PI)) / F0), total = points.reduce((s, p) => s + p[2], 0);
  const half = (late) => centsOf((near + fitLine(points.filter((_, i) => i >= points.length / 2 === late)).slope / (2 * Math.PI)) / F0);
  return { hertz: near + line.slope / (2 * Math.PI), cents, halves: [half(false), half(true)], wobble: Math.sqrt(points.reduce((s, [t, p, w]) => s + w * (p - line.at(t)) ** 2, 0) / total), fall: 10 * Math.log10(points.at(-1)[2] / points[0][2]) };
}
const signed = (v, d = 3) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(d)}`;
function judge(file, quiet = false) {
  const x = read(file), starts = startsOf(x), lines = [`${basename(file)}: ${(x.length / RATE).toFixed(1)} 秒、いちばん大きい値 ${x.reduce((m, v) => Math.max(m, Math.abs(v)), 0).toFixed(3)}、鳴り始め ${starts.map((t) => t.toFixed(2)).join('、')} 秒`];
  const found = starts.filter((t) => (t + TO) * RATE < x.length).map((t) => pitchOf(x, t)); let verdict;
  for (const [k, p] of found.entries()) lines.push(`  ${k + 1} 回目: ${p.hertz.toFixed(3)} Hz、差 ${signed(p.cents)} セント（前半 ${signed(p.halves[0], 2)}、後半 ${signed(p.halves[1], 2)}）、位相のばらつき ${p.wobble.toFixed(3)} ラジアン、窓の間に ${p.fall.toFixed(1)} dB`);
  if (found.length !== TIMES) verdict = `決められない（鳴り始めが ${TIMES} 回でない）`; else if (found.some((p) => p.wobble > 0.5)) verdict = '決められない（位相が乱れている。録り直す）'; else verdict = found.every((p) => Math.abs(p.cents) <= LIMIT) ? '1 セント以内' : '1 セントを超えた';
  lines.push(`  → ${verdict}`); if (!quiet) console.log(lines.join('\n')); return { found, verdict };
}

const meanOf = (found) => found.reduce((s, p) => s + p.cents, 0) / found.length;
/** 録った値 = 出口のずれ − 録音機の時計のずれ。録音機の分は、48 kHz の録音と、そのときの出口の時計から求めて引く */
function judgePair(low, high, clock = 0, quiet = false) {
  const [a, b] = [low, high].map((file) => judge(file, quiet)); if ([a, b].some((r) => r.verdict.startsWith('決められない'))) return '決められない';
  const change = meanOf(b.found) - meanOf(a.found), spread = Math.max(...[a, b].map(({ found }) => Math.max(...found.map((p) => Math.abs(p.cents - meanOf(found)))))), exit = clock + change;
  const verdict = a.verdict !== '1 セント以内' ? '決められない（48 kHz の録音が、1 セント以内でない）' : b.verdict === '1 セント以内' && Math.abs(exit) + spread <= LIMIT ? '1 セント以内' : '1 セントを超えた';
  if (!quiet) console.log(`出口を替えた差 ${signed(change)} セント（3 回のばらつき ${spread.toFixed(3)}）。録音機の時計のずれ ${signed(clock - meanOf(a.found))}、除いた後の 44.1 kHz の高さ ${signed(exit)} セント → ${verdict}`); return verdict;
}

function self(dir) {
  let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const one = renderSound(run, 0, Math.floor(run.end * run.tickSeconds * RATE)), size = Math.sqrt(one.subarray(0, RATE).reduce((a, v) => a + v * v, 0) / RATE);
  const clean = new Float64Array(Math.round(17.5 * RATE)); for (const t of [1.5, 6.3, 11.1]) for (let i = 0; i < one.length; i += 1) clean[Math.round(t * RATE) + i] += one[i];
  /** 響き: 直に届く音の後に、0.4 秒で 60 dB 下がる、でたらめな反射を 400 本 */
  const taps = Array.from({ length: 400 }, () => { const t = 0.002 + rnd() * 0.4; return [Math.round(t * RATE), gauss() * 0.12 * 10 ** ((-3 * t) / 0.4)]; });
  const room = Float64Array.from(clean); for (const [d, g] of taps) for (let i = d; i < room.length; i += 1) room[i] += g * clean[i - d];
  const wanted = [['響きだけ', room, 1, 0.001, 0], ['響きと、音の 1/3 の雑音', room, 1, 0.33, 0], ['響きと、音と同じ大きさの雑音', room, 1, 1, 0], ['別の時計（+50 ppm）', room, 1 + 50e-6, 0.03, centsOf(1 + 50e-6)], ['1 セント半高い', room, 2 ** (1.5 / 1200), 0.03, 1.5], ['1 セント半低い', room, 2 ** (-1.5 / 1200), 0.03, -1.5], ['録音機が 0.6 セント速い 48 kHz', room, 2 ** (-0.6 / 1200), 0.03, -0.6], ['録音機が 0.6 セント速く、出口が 1.2 セント高い', room, 2 ** (0.6 / 1200), 0.03, 0.6], ['直さずに 44.1 kHz で流した', room, 44_100 / 48_000, 0.03, centsOf(44_100 / 48_000)]]; let bad = 0;
  for (const [k, [name, from, ratio, noise, cents]] of wanted.entries()) {
    const n = Math.floor((from.length - 2) / ratio), x = Float32Array.from({ length: n }, (_, i) => { const p = i * ratio, j = Math.floor(p); return from[j] + (p - j) * (from[j + 1] - from[j]) + gauss() * size * noise; }), top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const raw = join(dir, `${k}.f32`), file = join(dir, `${k}.m4a`); writeFileSync(raw, Buffer.from(x.map((v) => (v / top) * 0.5).buffer)); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', raw, '-c:a', 'aac', '-b:a', '64k', file]);
    const { found, verdict } = judge(file, true), off = found.map((p) => p.cents - cents), ok = found.length === TIMES && off.every((v) => Math.abs(v) < 0.3) && verdict === (Math.abs(cents) <= LIMIT ? '1 セント以内' : '1 セントを超えた'); if (!ok) bad += 1;
    console.log(ok ? '○' : '✗', name, `→ ${verdict}。入れた値 ${signed(cents)} との違い ${off.map((v) => signed(v)).join('、')} セント。ばらつき ${found.map((p) => p.wobble.toFixed(3)).join('、')}`);
  }
  // 1 本ずつなら、どちらも 1 セント以内に見える組（1bB-01 の反例）と、録音機だけがずれた組
  for (const [name, a, b, want] of [['録音機のずれに隠れた、1.2 セント', 6, 7, '1 セントを超えた'], ['録音機だけがずれた', 6, 6, '1 セント以内'], ['44.1 kHz で流した', 0, 8, '1 セントを超えた']]) { const verdict = judgePair(join(dir, `${a}.m4a`), join(dir, `${b}.m4a`), 0, true), ok = verdict === want; if (!ok) bad += 1; console.log(ok ? '○' : '✗', '2 本の差:', name, '→', verdict); }
  // 弦が鳴っていない録音は、決めない
  const file = join(dir, 'quiet.m4a'), raw = join(dir, 'quiet.f32'); writeFileSync(raw, Buffer.from(Float32Array.from({ length: RATE * 10 }, () => gauss() * 0.05).buffer)); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', raw, '-c:a', 'aac', file]);
  const { verdict } = judge(file, true), ok = verdict.startsWith('決められない'); if (!ok) bad += 1; console.log(ok ? '○' : '✗', '雑音だけ →', verdict); console.log(`だめだったもの: ${bad}`); return bad;
}
const files = process.argv.slice(2);
if (files[0] === '--self') process.exitCode = self(files[1]) ? 1 : 0;
else if (files[0] === '--pair') process.exitCode = judgePair(files[1], files[2], Number(files[3] ?? 0)) === '1 セント以内' ? 0 : 1;
else { console.log(`計算の高さ ${F0.toFixed(3)} Hz`); process.exitCode = files.map((file) => judge(file).verdict).every((v) => v === '1 セント以内') ? 0 : 1; }
