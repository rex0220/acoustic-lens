import { describe, expect, it } from 'vitest';
import { ceilingOf, peakOf, type Run } from '../src/engine';
import { reachOf } from '../src/ui/model/plot';
import { type Source, sourceOf } from '../src/ui/model/source';
import { longWidth, periodsAt, shortWidth, widthFor } from '../src/ui/model/wave';
import { combine, instrument, type Json, range, wire } from './helpers';

// 太さを書いた弦の波形（UI-07。設計書 8.7）。形が周期ごとに変わるので、いままでの弦（`waveform.test.ts`）と、幅の決め方が違う。

const make = (json: Json): Source => sourceOf(instrument([json]));

describe('太さを書いた弦の縦の幅（UI-07、設計書 8.7）', () => {
  const headAt = (run: Run, seconds: number): number => reachOf(periodsAt(run, seconds).values);
  const ENDS = combine({ length: [0.2, 0.65, 1.5], tension: [20, 150], diameter: [0.4, 1.2], stiffness: [207, null], decay: [1], pluck: [{ at: 5, height: 3 }, { at: 23, height: 3 }] }).map(wire);
  it('3 周期は、どの区間の、どの時刻でも、幅に入る。幅は、区間の中では変わらず、着いた道によらない', () => {
    for (const json of [wire(), wire({ stiffness: null }), ...ENDS]) {
      const source = make(json);
      const { decay } = json as { decay: number };
      const name = JSON.stringify(json);
      const widths = range(0, 64).map((stage) => {
        const seconds = [0.001, 0.37, 0.74, 0.999].map((share) => ((stage + share) * decay) / 64);
        const width = shortWidth(source, seconds[0]!);
        for (const each of seconds) {
          expect(shortWidth(source, each), name).toBe(width);
          expect(headAt(source.run, each), name).toBeLessThan(width);
        }
        return width;
      });
      expect(widths.at(-1)!, name).toBeLessThan(widths[0]! / 20);
      const again = make(json);
      expect(range(0, 64).reverse().map((stage) => shortWidth(again, ((stage + 0.5) * decay) / 64)).reverse(), name).toEqual(widths);
    }
  });
  it('硬い弦では、区間の初めの 3 周期より後の山のほうが、高いことがある。それも入れて決める', () => {
    let later = 0;
    for (const json of ENDS.filter(({ stiffness }) => stiffness !== null)) {
      const source = make(json);
      for (const stage of range(0, 64)) {
        const heads = range(0, 12).map((i) => headAt(source.run, (stage + i / 12) / 64));
        later = Math.max(later, Math.max(...heads) / heads[0]!);
      }
    }
    expect(later).toBeGreaterThan(1.06);
  });
  it('「減らない」硬い弦は、どの時刻でも越えない上限から決め、動かさない。1 秒の幅とも同じ', () => {
    for (const json of [wire({ decay: null }), ...ENDS.filter(({ stiffness }) => stiffness !== null).map((each) => ({ ...each, decay: null }))]) {
      const source = make(json);
      const { run } = source;
      expect(longWidth(run)).toBe(widthFor(ceilingOf(run)));
      for (const seconds of range(0, 30).map((i) => i * 0.137)) {
        expect(shortWidth(source, seconds)).toBe(longWidth(run));
        expect(headAt(run, seconds)).toBeLessThan(longWidth(run));
      }
    }
  });
  it('減る硬い弦と、太いだけの弦の、1 秒の幅は、いままでどおり頭から決める', () => {
    for (const json of [wire(), wire({ stiffness: null }), wire({ stiffness: null, decay: null })]) expect(longWidth(make(json).run)).toBe(widthFor(peakOf(make(json).run)));
  });
});
