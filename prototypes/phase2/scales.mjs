// 吹く管の図の目盛りの基準と、見どころの値を調べる（設計書 7.8・7.9、付録 C.22）。使い方: node --import ../phase1/hooks.mjs scales.mjs
import { harmonicsOf, pressureOf, stateAt, steadyOf } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
import { applied } from '../../src/share/settings.ts';
import { leapOf } from '../../src/ui/model/guide.ts';
import { headOf } from '../../src/ui/model/overtone.ts';
import { basePressureOf, grainTimesOf, pressureReach } from '../../src/ui/model/pipe.ts';
import { sourceOf } from '../../src/ui/model/source.ts';
import { longWidth, peakFor, shortWidth } from '../../src/ui/model/wave.ts';

const rows = [];
for (const left of ['open', 'closed'])
  for (const pressure of [20, 60, 100, 370, 500, 1200]) for (const [length, decay] of [[0.39, 0.5], [0.2, 0.2], [1.2, 0.5], [1.2, 2]]) {
    const source = sourceOf(applied(SAMPLES[`blow-${left}-1`], { blow: pressure, length, decay }));
    const { run, definition } = source;
    const steady = steadyOf(run);
    const [pipe] = definition.bodies;
    let [top, at] = [0, 0];
    for (let tick = 0; tick <= run.blowEnd + 200; tick += 7) {
      const size = pressureOf(stateAt(run, tick).state, 0).total.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
      if (size > top) [top, at] = [size, tick];
    }
    const base = basePressureOf(run, pipe);
    rows.push({ left, pressure, length, decay: String(decay), n: steady.sound?.overtone ?? 0, lasting: +steady.pressure.toFixed(1), top: +top.toFixed(1), atS: +(at * run.tickSeconds).toFixed(2), base, 'top/base': +(top / base).toFixed(2), grain: grainTimesOf(run, pipe), peak: +peakFor(run).toFixed(4), long: longWidth(run), short0: shortWidth(source, 0), short2: shortWidth(source, 2.001), head1: headOf(run, 1).toExponential(1) });
  }
console.table(rows);
for (const left of ['open', 'closed']) {
  const [soft, hard] = [`blow-${left}-1`, `blow-${left}-strong-1`].map((id) => sourceOf(SAMPLES[id]).run);
  console.log(left, leapOf(soft, hard), 'dB', 20 * Math.log10(peakFor(hard) / peakFor(soft)));
  for (const run of [soft, hard]) console.log(steadyOf(run).sound.pitch, harmonicsOf(stateAt(run, 0).state).bodies[0].levels.map((level) => level.toFixed(1)).join(' '));
}
console.log('吹いた頭 / たたいた頭', 20 * Math.log10(peakFor(sourceOf(SAMPLES['blow-open-1']).run) / peakFor(sourceOf(SAMPLES['open-pipe-1']).run)));
