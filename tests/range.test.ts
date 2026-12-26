import { describe, expect, it } from 'vitest';
import { energyOf, harmonicsOf, harmonicShapeOf, pressureOf, renderSound, type Run, SAMPLE_RATE, shapeOf } from '../src/engine';
import { CORNERS, type Json, peakOf, range, runOf, stateOf } from './helpers';

const isFinite = (values: Iterable<number>): boolean => [...values].every(Number.isFinite);
const nameOf = (json: Json): string => JSON.stringify(json);
const runs = CORNERS.map((json) => ({ label: nameOf(json), json, run: runOf(json) }));
/** たたき終わりから鳴り終わりまでの時刻。初めの 3 往復は細かく、後は等しい間隔で */
const ticksOf = ({ tapEnd, roundTrip, end }: Run): number[] => {
  const early = range(tapEnd, 40, Math.max(1, Math.floor((3 * roundTrip) / 40)));
  return [...early, ...range(1, 40).map((i) => Math.round(early.at(-1)! + ((end - early.at(-1)!) * i) / 40))];
};

describe('範囲の端どうしの全部の組み合わせ（DEF-07、120 通り）', () => {
  it('どの読み出しも、音も、有限の値になる（ENG-07）', () => {
    for (const { label, json, run } of runs) {
      for (const tick of [0, 1, run.tapEnd, run.tapEnd + 1, run.roundTrip, Math.round(run.end / 2), run.end]) {
        const state = stateOf(run, tick);
        const { through, ...waves } = shapeOf(state, 0);
        const { shares, total } = energyOf(state, 0);
        const { bodies, centroid } = harmonicsOf(state);
        const single = harmonicShapeOf(state, 0, 1)!;
        const values = [
          ...Object.values(waves).flatMap((list) => [...list]), ...Object.values(pressureOf(state, 0) ?? {}).flatMap((list) => [...list]),
          through?.distance ?? 0, through?.speed ?? 0, total, ...(shares ? [...shares.harmonics, shares.through, shares.rest] : []),
          ...bodies[0]!.levels, ...bodies[0]!.frequencies, centroid, ...single.shape, ...single.nodes, ...single.antinodes,
        ];
        expect(isFinite(values), `${label} ${tick}`).toBe(true);
        expect(shares === null, `${label} ${tick}`).toBe(json.type === 'pipe' && tick === 0);
      }
      const last = Math.floor(run.end * run.tickSeconds * SAMPLE_RATE);
      // 右の端に波が着くのは、いちばん長い管で約 9 ミリ秒おき。その間は、音がちょうど 0 になることがある
      for (const first of [0, last - 600]) {
        const samples = renderSound(run, first, 700);
        expect(isFinite(samples), label).toBe(true);
        expect(peakOf(samples), label).toBeGreaterThan(0);
      }
    }
  });

  it('たたき終わりより後は、エネルギーが増えない。鳴り終わりでは、基音の分が 100 万分の 1 になり、基音がいちばん強く残る（PHY-06・07、STP-05）', () => {
    for (const { label, json, run } of runs) {
      const totals = ticksOf(run).map((tick) => energyOf(stateOf(run, tick), 0).total);
      expect(totals[0], label).toBeGreaterThan(0);
      totals.slice(1).forEach((total, i) => expect((total - totals[i]!) / totals[0]!, `${label} ${i}`).toBeLessThan(1e-12)); // 丸め誤差
      if (json.decay === null) {
        expect(Math.abs(totals.at(-1)! / totals[0]! - 1), label).toBeLessThan(1e-11);
        continue;
      }
      /** 基音の分と、通り抜ける流れの分（J） */
      const [[first, flow], [last, flowLast]] = [run.tapEnd, run.end].map((tick) => {
        const { total, shares } = energyOf(stateOf(run, tick), 0);
        return [total * shares!.harmonics[0]!, total * shares!.through];
      }) as [[number, number], [number, number]];
      const passed = (run.end - run.tapEnd) / run.end; // 減る時間は、鳴り始めから数えるので、たたいている間の分だけ短い
      expect(last / first / 1e-6 ** passed, label).toBeCloseTo(1, 2);
      // 一定の流れは、基音の 1 − r 倍の速さで減る（設計書 3.3 の式で、周波数 0）
      if (json.left === 'open') expect(flowLast / flow / 1e-6 ** (0.9 * passed), label).toBeCloseTo(1, 1);
      expect(harmonicsOf(stateOf(run, run.end)).bodies[0]!.levels[0], label).toBe(0);
    }
  });

  it('弦の両端は、いつも動かない（PHY-02）', () => {
    const strings = runs.filter(({ json }) => json.type === 'string');
    expect(strings).toHaveLength(24);
    for (const { label, run } of strings) {
      let top = 0;
      for (const tick of [...range(0, 60, 11), ...ticksOf(run)]) {
        const { total } = shapeOf(stateOf(run, tick), 0);
        for (const end of [total[0]!, total.at(-1)!]) expect(Math.abs(end) / 0.003, `${label} ${tick}`).toBeLessThan(1e-12);
        top = Math.max(top, peakOf(total));
      }
      expect(top / 0.003, label).toBeGreaterThan(0.9); // 端のほかは、大きく動いている
    }
  });
});
