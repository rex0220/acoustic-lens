// 口のようす（UI-19、設計書 7.4）。どれも、計算に使った値と同じか。
import { describe, expect, it } from 'vitest';
import { AIR_STIFFNESS, breathOf, breathRangeOf } from '../src/engine';
import { voicesIn } from '../src/engine/run';
import { blown, bodyOf, type Json, peakOf, pipe, range, runOf, stateOf, string } from './helpers';
import { spreadOf } from './naive';

const CLOSED: Json = { left: 'closed' };
const PARTS = 24;

describe('息の図のもと（UI-19）', () => {
  it('速さは √(2P/ρ)、届く時間は 長さ ÷ (0.4 × 速さ)。吹いている間、変わらない（PHY-13）', () => {
    const run = runOf(blown());
    const [first, later] = [0, 90_000].map((tick) => breathOf(stateOf(run, tick))!);
    const density = AIR_STIFFNESS / run.bodies[0]!.waveSpeed ** 2;
    expect(density).toBeCloseTo(1.204, 3);
    expect(first!.speed).toBeCloseTo(Math.sqrt(200 / density), 12);
    expect(first!.delay).toBeCloseTo(0.004 / (0.4 * first!.speed), 15);
    expect([later!.speed, later!.delay, later!.edge]).toEqual([first!.speed, first!.delay, 0.0001]);
    expect(breathOf(stateOf(runOf(blown(400)), 0))!.speed / first!.speed).toBeCloseTo(2, 12);
  });

  it('割合・流れ・足す音圧・エッジでの線の場所は、その刻みの計算に使った値と同じ', () => {
    for (const json of [blown(100), blown(500, CLOSED)]) {
      const run = runOf(json);
      const { flow, added, bend } = voicesIn(run)[0]!.blown!.breathing();
      const { spread } = bodyOf(json).blow!;
      const seen = new Set<boolean>();
      for (const tick of [1, 777, 90_000, 90_040, 90_080, 90_120, run.blowEnd! - 1]) {
        const breath = breathOf(stateOf(run, tick))!;
        expect([breath.flow, breath.added, breath.bend.at(-1)]).toEqual([flow[tick], AIR_STIFFNESS * added[tick]!, bend[tick]]);
        // 線が三角（エッジのずれ）より中へ来たら、半分より多く中へ入る。ちょうど真上なら半分
        expect(breath.inward).toBeCloseTo((1 + Math.tanh((bend[tick]! - breath.edge) / spread)) / 2, 14);
        expect(breath.inward > 0.5).toBe(bend[tick]! > breath.edge);
        seen.add(breath.inward > 0.5);
      }
      expect(seen.size).toBe(2);
    }
  });

  it('線は、出口では動かず、エッジまでなめらかにつながる', () => {
    for (const json of [blown(20), blown(100), blown(1200)]) {
      const run = runOf(json);
      // 鳴り始めの、息がまだエッジに届いていない間は、線の途中までしか曲がっていない
      for (const tick of [3000, 90_000, 90_037, run.blowEnd! - 1]) {
        const { bend } = breathOf(stateOf(run, tick))!;
        expect(bend).toHaveLength(PARTS + 1);
        expect(bend[0]).toBe(0);
        const top = peakOf(bend);
        // 隣どうしの差が、急に変わらない。エッジの値は別に控えたものなので、つながりを見る
        for (const i of range(1, PARTS - 1)) expect(Math.abs(bend[i + 1]! - 2 * bend[i]! + bend[i - 1]!), `${tick} ${i}`).toBeLessThan(0.1 * top + 1e-15);
      }
    }
  });

  it('線の途中は、出口からの長さの分だけ遅れて、その分だけ育った、口の流れ', () => {
    for (const json of [blown(20, CLOSED), blown(500)]) {
      const run = runOf(json);
      const { flow } = voicesIn(run)[0]!.blown!.breathing();
      const { delay, bend, growth } = bodyOf(json).blow!;
      for (const tick of [90_000, 90_055]) {
        const line = breathOf(stateOf(run, tick))!.bend;
        for (const i of [6, 12, 18, 23]) {
          const share = i / PARTS;
          const mean = spreadOf(delay * share).reduce((sum, weight, j) => sum + weight * flow[tick - 1 - j]!, 0);
          expect(line[i]! / (bend * Math.exp(growth * share) * mean * (1 - (1 - share) ** 3)), `${i}`).toBeCloseTo(1, 6);
        }
      }
    }
  });

  it('直近の 1 周期の帯は、いまの線を含み、すべての刻みの線の範囲と合う', () => {
    for (const json of [blown(100), blown(500, CLOSED)]) {
      const run = runOf(json);
      for (const tick of [5, 90_000, run.blowEnd! - 1]) {
        const { low, high } = breathRangeOf(run, tick)!;
        const now = breathOf(stateOf(run, tick))!.bend;
        now.forEach((value, i) => expect(value >= low[i]! - 1e-15 && value <= high[i]! + 1e-15).toBe(true));
        const period = Math.round(1 / (json.left === 'closed' ? 660.97 : 435.19) / run.tickSeconds);
        const edges = range(Math.max(0, tick - period + 1), Math.min(period, tick + 1)).map((time) => breathOf(stateOf(run, time))!.bend.at(-1)!);
        const width = Math.max(...edges) - Math.min(...edges);
        expect(Math.abs(high.at(-1)! - Math.max(...edges))).toBeLessThan(0.02 * width + 1e-15);
        expect(Math.abs(low.at(-1)! - Math.min(...edges))).toBeLessThan(0.02 * width + 1e-15);
      }
    }
  });

  it('吹き終わりから後と、弦・たたく管では null。範囲の外の時刻は例外にする', () => {
    const run = runOf(blown());
    for (const tick of [run.blowEnd!, run.end]) expect([breathOf(stateOf(run, tick)), breathRangeOf(run, tick)]).toEqual([null, null]);
    for (const json of [string(), pipe()]) expect([breathOf(stateOf(runOf(json), 10)), breathRangeOf(runOf(json), 10)]).toEqual([null, null]);
    expect(() => breathRangeOf(run, run.end + 1)).toThrow(RangeError);
  });
});
