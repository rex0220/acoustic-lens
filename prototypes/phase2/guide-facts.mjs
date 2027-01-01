// 案内と README に書く、吹く音の数を求める（設計書 7.10、付録 C.25）。使い方: cd prototypes/phase1; node --import ./hooks.mjs ../phase2/guide-facts.mjs
import { breathOf, createRun, nextMark, parseInstrument, peakOf, soundingOf, stateAt, steadyOf, tickAt } from '../../src/engine/index.ts';
import { compileInstrument } from '../../src/engine/definition/compile.ts';
import { SAMPLES } from '../../src/samples/index.ts';
import { noteOf } from '../../src/explain/index.ts';
const IDS = ['blow-open-1', 'blow-open-strong-1', 'blow-closed-1', 'blow-closed-strong-1'];
for (const id of IDS) {
  const run = createRun(parseInstrument(SAMPLES[id]).instrument), steady = steadyOf(run), breath = breathOf(stateAt(run, tickAt(run, 1)).state);
  console.log(id, '倍音', steady.sound.overtone, '高さ', steady.sound.pitch.toFixed(1), JSON.stringify(noteOf(steady.sound.pitch)), '9 割', (steady.grownTick * run.tickSeconds).toFixed(2), '終わり', (run.end * run.tickSeconds).toFixed(3), '吹き終わり', (run.blowEnd * run.tickSeconds).toFixed(4), '息', breath.speed.toFixed(2), 'm/s', (breath.delay * 1000).toFixed(3), 'ms', '頭', peakOf(run).toFixed(3));
}
// 1/8 の Step で、息の向きがどう変わるか
for (const id of IDS) {
  const run = createRun(parseInstrument(SAMPLES[id]).instrument); let tick = tickAt(run, 1); const list = [];
  for (let i = 0; i < 33; i += 1) { tick = nextMark(run, tick, 'eighth'); list.push(Math.round(breathOf(stateAt(run, tick).state).inward * 100)); }
  console.log(id, '中へ %', list.join(' '));
}
// 立ち上がりと止める時間（BREATH_FADE）を 20% 増減
for (const factor of [0.8, 1, 1.2]) console.log('立ち上がり ×', factor, IDS.map((id) => { const made = compileInstrument(SAMPLES[id]), [body] = made.bodies; const run = createRun({ ...made, bodies: [{ ...body, blow: { ...body.blow, fadeTicks: body.blow.fadeTicks * factor } }] }); const { sound } = steadyOf(run); return `${sound?.overtone} 倍音 ${sound?.pitch.toFixed(1)} Hz ${peakOf(run).toFixed(4)} Pa`; }).join('、'));
