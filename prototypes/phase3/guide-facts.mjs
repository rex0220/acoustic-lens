// 案内と README に書く、硬い弦の数を求める（設計書 8.9、付録 C.32）。使い方: cd prototypes/phase1; node --import ./hooks.mjs ../phase3/guide-facts.mjs
import { ceilingOf, harmonicsOf, nextMark, peakOf, stateAt, stretchOf } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
import { adjusted } from '../../src/ui/model/rebuild.ts';
import { sourceOf } from '../../src/ui/model/source.ts';
const of = (id, changes = {}) => adjusted(sourceOf(SAMPLES[id], id), changes), dB = (x) => (20 * Math.log10(x)).toFixed(1);
const tell = (name, { run, definition }) => {
  const stretch = stretchOf(run), { frequencies, levels } = harmonicsOf(stateAt(run, 0).state).bodies[0]; let steps = 0;
  for (let tick = 0; tick < run.roundTrip; steps += 1) tick = nextMark(run, tick, 'eighth');
  console.log(name, JSON.stringify(definition.bodies[0]), `\n   基音 ${frequencies[0].toFixed(2)} Hz、B ${stretch?.b.toPrecision(4)}、1 往復まで 1/8 で ${steps} 回、ずれ（4・8・12）${[3, 7, 11].map((i) => stretch?.cents[i].toFixed(1)).join('・')}、速さの比（8・12）${[7, 11].map((i) => (stretch ? stretch.speeds[i] / stretch.speeds[0] : 1).toFixed(3)).join('・')}、終わり ${(run.end * run.tickSeconds).toFixed(3)} 秒、いちばん弱い ${Math.min(...levels).toFixed(1)} dB、上限は頭の ${dB(ceilingOf(run) / peakOf(run))} dB 上`);
};
for (const id of ['thick-string-1', 'stiff-string-1', 'stiff-long-1', 'stiff-short-1']) tell(id, of(id));
tell('標準の弦を硬く', of('string-1', { stiff: true }));
for (const [name, changes] of [['太さ 2 分の 1', { diameter: 0.5 }], ['長さ 2 倍', { length: 1.3 }], ['張力 2 分の 1', { tension: 40.325 }], ['減らない', { decay: null }]]) tell(`硬い弦、${name}`, of('stiff-string-1', changes));
// 「減らない」の硬い弦の、音の頭と上限（8.6）。範囲の端どうし
const gaps = []; for (const length of [0.2, 0.65, 1.5]) for (const tension of [20, 80, 150]) for (const diameter of [0.4, 1, 1.2]) for (const at of [5, 23, 50]) { const { run } = of('string-1', { length, tension, diameter, at, stiff: true, decay: null }); gaps.push(20 * Math.log10(ceilingOf(run) / peakOf(run))); }
console.log('「減らない」の硬い弦', gaps.length, '通りで、上限は頭より', Math.min(...gaps).toFixed(1), '〜', Math.max(...gaps).toFixed(1), 'dB 上');
