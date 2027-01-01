import { describe, expect, it } from 'vitest';
import { kindOf } from '../src/engine';
import { type SampleId, SAMPLES } from '../src/samples';
import { isSameInstrument, settingsOf } from '../src/share/settings';
import { adjusted, openPair, otherIn, type Pair, rebuilt, turnedInto, viewedIn } from '../src/ui/model/rebuild';
import { type Source, sourceOf } from '../src/ui/model/source';

// 「前」の決め方（UI-14。設計書 5.11 の表）

const sample = (id: SampleId): Source => sourceOf(SAMPLES[id], id);
const lengthOf = (source: Source | null): number | undefined => source?.definition.bodies[0].length;
const slide = (pair: Pair, length: number): Pair => rebuilt(pair, adjusted(viewedIn(pair), { length }), 'length');
const pluck = (pair: Pair, at: number): Pair => rebuilt(pair, adjusted(viewedIn(pair), { at }), 'at');
const restore = (pair: Pair): Pair => rebuilt(pair, adjusted(viewedIn(pair), { length: 0.65 }), null);
const view = (pair: Pair, side: Pair['side']): Pair => ({ ...pair, side });
const lengths = ({ before, after, side }: Pair) => [lengthOf(before), lengthOf(after), side];

describe('「前」の決め方の表', () => {
  const start = openPair(sample('string-1'), null);
  it('1: 実験を選ぶと、その「前」と「後」になり、「後」を見る', () => {
    expect(start).toMatchObject({ before: null, side: 'after', last: null });
    const pair = openPair(sample('closed-pipe-1'), sample('open-pipe-1'));
    expect([viewedIn(pair).base, otherIn(pair)?.base]).toEqual(['closed-pipe-1', 'open-pipe-1']);
    expect(otherIn(start)).toBeNull();
  });
  it('3: 見ているものと同じ値なら、何も変えない', () => {
    for (const pair of [start, slide(start, 0.6), view(slide(start, 0.6), 'before')]) {
      expect(slide(pair, lengthOf(viewedIn(pair))!)).toBe(pair);
      expect(rebuilt(pair, turnedInto(viewedIn(pair), 'string'), null)).toBe(pair);
    }
  });
  it('5: 同じ値を続けて変えると、「前」は、変え始める前のまま（設計書の例）', () => {
    const twice = slide(slide(start, 0.6), 0.55);
    expect(lengths(twice)).toEqual([0.65, 0.55, 'after']);
    expect(lengths(restore(twice))).toEqual([0.55, 0.65, 'after']); // 標準に戻すボタン
    expect(lengths(slide(twice, 0.65))).toEqual([0.65, 0.65, 'after']); // スライダーで戻した。2 つが同じでも、消さない
  });
  it('6: ほかの値を変えると、変える直前のものが「前」になる', () => {
    const pair = pluck(slide(start, 0.6), 40);
    expect([settingsOf(pair.before!.definition), settingsOf(pair.after.definition)]).toEqual([{ length: 0.6, tension: 80.65, at: 23, decay: 4, diameter: 0.4, stiff: false }, { length: 0.6, tension: 80.65, at: 40, decay: 4, diameter: 0.4, stiff: false }]);
    expect(lengths(slide(pair, 0.7))).toEqual([0.6, 0.7, 'after']);
  });
  it('4: 種類の変更と、戻すボタンの後は、同じ値でも、続けての変更にしない', () => {
    const turned = rebuilt(slide(start, 0.6), turnedInto(slide(start, 0.6).after, 'open'), null);
    expect([kindOf(turned.before!.definition), kindOf(turned.after.definition), turned.after.base]).toEqual(['string', 'open', 'open-pipe-1']);
    const again = slide(restore(slide(start, 0.6)), 0.5);
    expect(lengths(again)).toEqual([0.65, 0.5, 'after']);
  });
  it('聴き比べても、続けての変更は終わらない。「前」を見ているときに変えたら、見ていた「前」が残る', () => {
    const pair = slide(start, 0.6);
    expect(lengths(slide(view(view(pair, 'before'), 'after'), 0.5))).toEqual([0.65, 0.5, 'after']);
    expect(lengths(slide(view(pair, 'before'), 0.7))).toEqual([0.65, 0.7, 'after']);
    expect(pluck(view(pair, 'before'), 40).before).toBe(pair.before);
  });
  it('値を替えても、もとにした定義の名前は変わらない。種類を替えたら、替わる', () => {
    const beats = sample('beats-1');
    expect([adjusted(beats, { length: 0.5 }).base, turnedInto(beats, 'string').base, turnedInto(beats, 'closed').base, adjusted(sample('pluck-middle-1'), { at: 10 }).base]).toEqual(['beats-1', 'string-1', 'closed-pipe-1', 'pluck-middle-1']);
  });

  it('鳴らし方を替えると、もとにした定義の名前も替わる。左の端だけを替えたら、吹いたまま（設計書 7.6）', () => {
    const [open, strong] = [sample('open-pipe-1'), sample('blow-open-strong-1')];
    expect([turnedInto(open, 'blow').base, turnedInto(turnedInto(open, 'blow'), 'closed').base, turnedInto(strong, 'closed').base, turnedInto(strong, 'tap').base, turnedInto(strong, 'string').base]).toEqual(['blow-open-1', 'blow-closed-1', 'blow-closed-1', 'open-pipe-1', 'string-1']);
    expect(settingsOf(turnedInto(strong, 'closed').definition).blow).toBe(500);
    // 押す前と同じなら、何も変えない。続けての変更にもしない
    const pair = openPair(strong, null);
    for (const choice of ['open', 'blow'] as const) expect(rebuilt(pair, turnedInto(viewedIn(pair), choice), null)).toBe(pair);
    const tapped = rebuilt(pair, turnedInto(strong, 'tap'), null);
    expect([tapped.before!.base, tapped.after.base, tapped.last]).toEqual(['blow-open-strong-1', 'open-pipe-1', null]);
  });
  it('長さ 5 までの、すべての順で、表のとおりになる（9,330 通り）', () => {
    const OPERATIONS: readonly (readonly [string, (pair: Pair) => Pair])[] = [
      ['長さ', (pair) => slide(pair, 0.6)],
      ['長さ', (pair) => slide(pair, 0.55)],
      ['位置', (pair) => pluck(pair, 40)],
      ['戻す', restore],
      ['前', (pair) => (pair.before ? view(pair, 'before') : pair)],
      ['後', (pair) => view(pair, 'after')],
    ];
    let count = 0;
    const walk = (pair: Pair, last: string | null, depth: number): void => {
      if (depth === 0) return;
      for (const [name, operate] of OPERATIONS) {
        count += 1;
        const viewed = viewedIn(pair);
        const next = operate(pair);
        if (name === '前' || name === '後') {
          expect([next.before, next.after]).toEqual([pair.before, pair.after]);
          walk(next, last, depth - 1);
        } else if (isSameInstrument(viewedIn(next).definition, viewed.definition)) {
          expect(next).toBe(pair);
          walk(next, last, depth - 1);
        } else {
          expect(next.side).toBe('after');
          expect(next.before).toBe(name !== '戻す' && name === last ? pair.before : viewed);
          walk(next, name, depth - 1);
        }
      }
    };
    walk(start, null, 5);
    expect(count).toBe(6 + 36 + 216 + 1296 + 7776);
  });
});
