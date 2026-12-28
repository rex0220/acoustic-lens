import { describe, expect, it } from 'vitest';
import { createRun, peakOf, type State, tickAt } from '../src/engine';
import { type SampleId, SAMPLES } from '../src/samples';
import type { Settings } from '../src/share/settings';
import { comparisonOf } from '../src/ui/model/compare';
import { adjusted, openPair } from '../src/ui/model/rebuild';
import { type Source, sourceOf } from '../src/ui/model/source';
import { bodyOf, stateOf, string } from './helpers';

// 「前」と「後」の、同じ秒数の値（UI-14。設計書 5.11）

const sample = (id: SampleId, changes: Settings = {}): Source => adjusted(sourceOf(SAMPLES[id], id), changes);
/** `before` と `after` を並べ、`side` の側を、時刻 tick で見る */
function compare(before: Source, after: Source, side: 'before' | 'after', tick: number) {
  const source = side === 'before' ? before : after;
  return comparisonOf({ pair: { ...openPair(after, before), side }, source, state: stateOf(source.run, tick) })!;
}
const tickOf = (state: State | string): number | string => (typeof state === 'string' ? state : state.tick);
const endOf = ({ run }: Source): number => run.end * run.tickSeconds;

describe('同じ秒数の値を並べる', () => {
  const [long, short] = [sample('string-1'), sample('string-1', { length: 0.4 })];
  it('「前」が無ければ、比べない', () => {
    expect(comparisonOf({ pair: openPair(long, null), source: long, state: stateOf(long.run, 0) })).toBeNull();
  });
  it('どちらの側を見ていても、見ている側の秒数で、もう一方のいちばん近い刻みを選ぶ', () => {
    for (const side of ['before', 'after'] as const) for (const tick of [0, 1, 1234, 98_765]) {
      const made = compare(long, short, side, tick);
      const [own, its] = side === 'before' ? [made.before, made.after] : [made.after, made.before];
      const seconds = tick * own.source.run.tickSeconds;
      expect([made.seconds, tickOf(own.state)]).toEqual([seconds, tick]);
      expect(tickOf(its.state)).toBe(tickAt(its.source.run, seconds));
      expect(Math.abs((its.state as State).seconds - seconds)).toBeLessThanOrEqual(its.source.run.tickSeconds / 2 + 1e-12);
      expect([made.before.source, made.after.source]).toEqual([long, short]);
    }
  });
  it('もう一方が先に鳴り終わっていれば、値を出さない。鳴り終わりのちょうどまでは出す', () => {
    const [open, quick] = [sample('open-pipe-1'), sample('open-pipe-1', { decay: 0.3 })];
    const at = (seconds: number) => tickOf(compare(open, quick, 'before', tickAt(open.run, seconds)).after.state);
    const { tickSeconds } = open.run;
    expect([at(endOf(quick) - tickSeconds), at(endOf(quick))]).toEqual([quick.run.end - 1, quick.run.end]);
    expect([at(endOf(quick) + 2 * tickSeconds), at(0.5)]).toEqual(['over', 'over']);
    // 長いほうは、短いほうを最後まで見ても、まだ鳴っている
    expect(tickOf(compare(open, quick, 'after', quick.run.end).before.state)).toBe(tickAt(open.run, endOf(quick)));
  });
  it('減り方の秒数が同じなら、鳴り終わりで比べても、片方だけが終わったことにしない', () => {
    let rounded = 0;
    for (let i = 0; i <= 26; i++) for (const base of ['string-1', 'open-pipe-1'] as const) {
      const [one, other] = [sample(base), sample(base, { length: 0.2 + i * 0.05 })];
      for (const side of ['before', 'after'] as const) {
        const { before, after } = compare(one, other, side, (side === 'before' ? one : other).run.end);
        // 丸めで、1 つ手前の刻みになることはある
        for (const [{ state }, { run }] of [[before, one], [after, other]] as const) expect([run.end - 1, run.end]).toContain(tickOf(state));
        if ((side === 'before' ? endOf(one) - endOf(other) : endOf(other) - endOf(one)) > 0) rounded += 1;
      }
    }
    expect(rounded).toBeGreaterThan(20); // 丸めで、もう一方の鳴り終わりを過ぎている場合が、ほんとうにある
  });
  it('計算できないなら、そう知らせる（ENG-07）', () => {
    const broken: Source = { ...short, run: createRun({ name: 'x', bodies: [{ ...bodyOf(string({ length: 0.4 })), logGain: Number.NaN }] }) };
    expect(tickOf(compare(long, broken, 'before', 100).after.state)).toBe('failed');
  });
});

describe('違うものと、頭の大きさ', () => {
  it('違う値だけを、決まった順に並べる。種類が違えば、両方にある値だけ', () => {
    const changedIn = (before: Source, after: Source) => {
      const { isOtherKind, changed } = compare(before, after, 'after', 0);
      return [isOtherKind, changed];
    };
    expect(changedIn(sample('pluck-end-1'), sample('pluck-middle-1', { decay: 3 }))).toEqual([false, ['at', 'decay']]);
    expect(changedIn(sample('open-pipe-1'), sample('closed-pipe-1'))).toEqual([true, []]);
    expect(changedIn(sample('string-1'), sample('open-pipe-1'))).toEqual([true, ['length', 'decay']]);
    expect(changedIn(sample('beats-1'), sample('string-1'))).toEqual([true, ['length', 'at']]);
    expect(changedIn(sample('string-1'), sample('string-1'))).toEqual([false, []]);
  });
  it('頭の大きさは、「前」から「後」への差。どちらを見ていても同じ。弦と管は比べない', () => {
    const [soft, loud] = [sample('string-1', { tension: 40 }), sample('string-1', { tension: 80 })];
    const wanted = 20 * Math.log10(peakOf(loud.run) / peakOf(soft.run));
    expect(wanted).toBeGreaterThan(5);
    for (const side of ['before', 'after'] as const) {
      expect(compare(soft, loud, side, 0).louder).toBeCloseTo(wanted, 12);
      expect(compare(loud, soft, side, 0).louder).toBeCloseTo(-wanted, 12);
      expect(compare(soft, sample('open-pipe-1'), side, 0).louder).toBeNull();
    }
    expect(compare(sample('open-pipe-1'), sample('closed-pipe-1'), 'after', 0).louder).not.toBeNull();
    expect(compare(sample('string-1'), sample('beats-1'), 'after', 0).louder).toBeGreaterThan(0);
  });
});
