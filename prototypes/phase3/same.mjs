// 硬さを入れない計算が、いまのエンジンと合うか。動かし方: cd prototypes/phase1; node --import ./hooks.mjs ../phase3/same.mjs
import { countTo, soundOf, startOf, stringOf, wavesAt } from './stiff.mjs';
const { createRun, parseInstrument, stateAt, shapeOf, renderSound } = await import('../../src/engine/index.ts');
for (const [length, tension, at, decay] of [[0.65, 80.65, 23, null], [0.65, 80.65, 23, 4], [1.3, 150, 50, null], [0.325, 20, 10, 4]]) {
  const parsed = parseInstrument({ format: 'acoustic-lens-instrument', version: 1, name: '比べる', bodies: [{ type: 'string', length, tension, density: 0.986, decay, damping: 0.06, pluck: { at, height: 3 } }] });
  if (!parsed.ok) { console.log(JSON.stringify(parsed)); continue; }
  const run = createRun(parsed.instrument), s = stringOf({ length, tension, isStiff: false, decay, at: at / 100 });
  const start = startOf(s, 400); let worst = 0;
  for (const turns of [0, 0.125, 0.4, 1, 3.3, 10]) {
    const tick = Math.round(turns * run.roundTrip), { state } = stateAt(run, tick), { positions, forward, backward } = shapeOf(state, 0);
    positions.forEach((x, i) => { const [going, coming] = wavesAt(s, start, tick * run.tickSeconds, x); worst = Math.max(worst, Math.abs(going - forward[i]), Math.abs(coming - backward[i])); });
  }
  const count = 9600, a = renderSound(run, 0, count), b = soundOf(s, { count, limit: 20_000 });
  const level = (sound, f) => { let re = 0, im = 0; sound.forEach((v, i) => { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / count); re += v * w * Math.cos((2 * Math.PI * f * i) / 48000); im += v * w * Math.sin((2 * Math.PI * f * i) / 48000); }); return 20 * Math.log10(Math.hypot(re, im)); };
  console.log(`${length} m ${tension} N ${at}% 減り方 ${decay}｜形の差 最大 ${(worst * 1e6).toFixed(1)} µm（3 mm 引っぱり）｜音の差 dB（1〜12 倍音） ${Array.from({ length: 12 }, (_, k) => (level(b, (k + 1) * s.ideal) - level(a, (k + 1) * s.ideal)).toFixed(2)).join(' ')}`);
}
