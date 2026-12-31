import { act, cleanup, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { gainOf } from '../../src/audio/level';
import { energyOf, harmonicShapeOf, harmonicsOf, peakOf, shapeOf, type State, tickAt } from '../../src/engine';
import { SAMPLES } from '../../src/samples';
import { FIRST_LOOK, type Look } from '../../src/share/look';
import { TEXTS } from '../../src/text';
import { millimetres, millimetresPerSecond, percent, significant } from '../../src/text/format';
import { type PlayerHandle, usePlayer } from '../../src/ui/hooks/use-player';
import { sourceOf } from '../../src/ui/model/source';
import { slowState } from '../../src/ui/model/slow';
import { FigurePanel } from '../../src/ui/panels/Figures';
import { ValuesPanel } from '../../src/ui/panels/ValuesPanel';
import { instrument, type Json, pipe, stateOf, string } from '../helpers';
import { choose, figure, hear, isPressed, large, note, parts, pass, press, region, settle, show, slide, tick } from './page';
import { frame, isBooked, setCalm } from './setup';

// 波形、倍音、重ねる倍音、値の欄（設計書 5.7・5.8・5.10）。線の形は、モデルのテストで確かめる。

const { run } = sourceOf(SAMPLES['string-1']);
const CLOSED = sourceOf(SAMPLES['closed-pipe-1']).run;
/** 図の中の文字 */
const words = (name: string): string[] => [...figure(name).querySelectorAll('text')].map(({ textContent }) => textContent);
/** 縦の線の、横の場所 */
const placeOf = (name: string): number => Number(/^M([\d.]+)/.exec(parts(name)[0]!.getAttribute('d')!)![1]);
const pathOf = (name: string): string => parts(name, 'line')[0]!.getAttribute('d')!;
/** `ASSUMED` の幅 480 の、左右 4 ピクセルの内側 */
const xAt = (seconds: number, from: number, to: number): number => 4 + (472 * (seconds - from)) / (to - from);

/** 実験に無い定義で、図と値の欄だけを出す */
let handle: PlayerHandle;
function showAlone(bodies: readonly Json[], look: Partial<Look>): void {
  const Alone = () => {
    handle = usePlayer(() => sourceOf(instrument(bodies)));
    const [now, setNow] = useState<Look>({ ...FIRST_LOOK, ...look });
    return (
      <>
        <FigurePanel handle={handle} look={now} onLook={(changes) => setNow({ ...now, ...changes })} text={TEXTS.ja} />
        <ValuesPanel handle={handle} tab="values" onTab={() => {}} drafts={{ draftOf: () => undefined, write: () => {}, clear: () => {} }} text={TEXTS.ja} />
      </>
    );
  };
  render(<Alone />);
}
const seek = (to: number): void => act(() => handle.act((player) => player.seek(to)));

describe('波形（UI-07）', () => {
  it('3 周期: いまの線と、縦の幅と、横の長さを書く。線より右を薄く描く', () => {
    show();
    press('波形');
    expect(words('3 周期の波形')).toEqual(['±2 N', '3 周期の初め', '+13.64 ミリ秒']);
    expect(note()).toBe('いま1x で鳴らしたときの、この先の音左の端にかかる力の変化です。これが、聴こえる音になります。 1x の間は、図に合わせてゆっくり動かします。');
    const { fundamental } = run.bodies[0]!;
    const half = tickAt(run, 0.5 / fundamental);
    slide('時刻', half);
    expect(placeOf('now')).toBeCloseTo(xAt(half * run.tickSeconds, 0, 3 / fundamental), 0);
    expect([pathOf('wave').length > 100, pathOf('later').length > 100, Number(parts('later', 'line')[0]!.getAttribute('opacity')) < 0.5]).toEqual([true, true, true]);
    // 1 周期進むと、同じ所に戻る
    slide('時刻', half + run.roundTrip);
    expect(placeOf('now')).toBeCloseTo(xAt(half * run.tickSeconds, 0, 3 / fundamental), 0);
    expect(parts('end')).toHaveLength(0);
  });
  it('3 周期: 鳴り終わりの所に線を引き、そう書く。縦の幅は、音に合わせて狭くなる', () => {
    show();
    press('波形');
    press('鳴り終わりへ移る');
    expect(words('3 周期の波形')).toEqual(['±2 mN', '鳴り終わり', '3 周期の初め', '+13.64 ミリ秒']);
    expect(placeOf('end')).toBeCloseTo(placeOf('now'), 0);
  });
  it('1x の 3 周期は、弦の図と同じ時刻で描く。止めると、実際の時刻に戻る（AD-20）', async () => {
    show();
    press('波形');
    press('▶ 弾く');
    await hear();
    pass(50);
    const at = tickAt(run, 0.8);
    const { fundamental } = run.bodies[0]!;
    const shareOf = (seconds: number): number => xAt(((seconds * fundamental) % 1) / fundamental, 0, 3 / fundamental);
    const slow = slowState(run, stateOf(run, at), 0).seconds;
    expect(Math.abs(shareOf(slow) - shareOf(at * run.tickSeconds))).toBeGreaterThan(3);
    expect(placeOf('now')).toBeCloseTo(shareOf(slow), 0);
    press('⏸ Pause');
    expect(placeOf('now')).toBeCloseTo(shareOf(tick() * run.tickSeconds), 0);
  });
  it('1 秒: 1 秒までは 0〜1 秒、過ぎたら流す。そろうまで描き替えを続け、そろったら止める', () => {
    show();
    press('波形');
    press('1 秒');
    expect(isPressed('1 秒')).toBe(true);
    const lengths = [pathOf('later').length];
    for (let count = 0; isBooked(); count += 1) {
      expect(count).toBeLessThan(20);
      frame();
      lengths.push(pathOf('later').length);
    }
    expect(lengths.every((length, i) => i === 0 || length >= lengths[i - 1]!)).toBe(true);
    expect(lengths.at(-1)).toBeGreaterThan(lengths[0]! * 3);
    expect(words('1 秒の波形')).toEqual(['±2 N', '0 秒', '1 秒']);
    slide('時刻', tickAt(run, 0.25));
    settle();
    expect(placeOf('now')).toBeCloseTo(xAt(0.25, 0, 1), 0);
    slide('時刻', tickAt(run, 2.5));
    settle();
    expect(words('1 秒の波形')).toEqual(['±2 N', '1 秒前', 'いま']);
    expect([placeOf('now'), pathOf('later')]).toEqual([476, '']);
    expect(note()).not.toContain('ゆっくり'); // 1 秒のほうは、いつも実際の時刻
  });
  it('1x の 1 秒の線は、実際の時刻で動く', async () => {
    show();
    press('波形');
    press('1 秒');
    press('▶ 弾く');
    await hear();
    pass(33);
    // ゆっくりの時刻は、直近の 1 周期の中なので、違いは 1 周期（2 ピクセルほど）まで。描いた線の所を、実際の時刻と比べる
    const now = tickAt(run, 0.528);
    const slow = slowState(run, stateOf(run, now), 0).seconds;
    expect(Math.abs(xAt(slow, 0, 1) - xAt(0.528, 0, 1))).toBeGreaterThan(0.5);
    expect(placeOf('now')).toBeCloseTo(xAt(0.528, 0, 1), 0);
  });
  it('管は、1 m 離れた所の音圧。弦が 2 本で高さが違えば、形が変わるわけを書く。同じ高さなら書かない', () => {
    show();
    choose('open-closed');
    press('波形');
    expect(words('3 周期の波形')[0]).toBe('±100 mPa');
    expect(note()).toContain('右の開いた端から出る音です。1 m 離れた所の音圧で書いています。');
    choose('beats'); // 1 秒の波形で始まる（UI-17）
    expect(note()).not.toContain('2 本の高さが違う');
    press('3 周期');
    expect(note()).toContain('2 本の高さが違うので、足した形は変わっていきます。');
    press('1 秒');
    expect(note()).not.toContain('2 本の高さが違う');
  });
  it('同じ高さの 2 本では、「形は変わっていきます」と書かない。ほぼ同じ高さなら書く（P20）', () => {
    showAlone([string(), string()], { figure: 'wave' });
    expect(note()).not.toContain('2 本の高さが違う');
    cleanup();
    showAlone([string(), string({ tension: 80.66 })], { figure: 'wave' });
    expect(note()).toContain('2 本の高さが違う');
  });
  it('「視差効果を減らす」の 1x では、3 周期の線を動かさず、薄くもしない（UI-15）', async () => {
    show();
    setCalm(true);
    press('波形');
    expect(note()).not.toContain('ゆっくり');
    press('▶ 弾く');
    await hear();
    pass(20);
    expect([parts('now').length, pathOf('later'), pathOf('wave').length > 100]).toEqual([0, '', true]);
    press('⏸ Pause');
    expect(parts('now')).toHaveLength(1);
  });
});

describe('倍音の棒（UI-08）', () => {
  const bars = (name = '1〜12 倍音の大きさ'): Element[] => [...figure(name).querySelectorAll('[data-bar]')];
  const silent = (): number => parts('silent').length;
  const topOf = (bar: Element): number => Number(/V([\d.]+)q/.exec(bar.getAttribute('d')!)![1]) - 4;
  it('標準の弦は 12 本。番号と周波数、いまの波の成分であること、この先の減り方を書く', () => {
    show();
    press('倍音');
    expect([bars().length, silent()]).toEqual([12, 0]);
    expect([...figure('1〜12 倍音の大きさ').querySelectorAll('[data-harmonic] > text.fill-ink')].map(({ textContent }) => textContent)).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)));
    expect(parts('frequency').map(({ textContent }) => textContent).slice(0, 2)).toEqual(['220', '660']); // 幅 480 では、1 つおき
    expect(note()).toBe('いまの波の成分です。 この先は、高い倍音ほど早く減ります。 棒の無い所は、−50 dB より小さい倍音です。');
    const { levels } = harmonicsOf(stateOf(run, 0)).bodies[0]!;
    expect(large().querySelector('[data-harmonic="3"] title')!.textContent).toBe(`3 倍音: 660.0 Hz、−${Math.abs(levels[2]!).toFixed(1)} dB`);
  });
  it('棒の高さは、エンジンの値のとおり。高い倍音から減る', () => {
    show();
    press('倍音');
    const check = (at: number): void => {
      slide('時刻', at);
      const { levels } = harmonicsOf(stateOf(run, at)).bodies[0]!;
      const loud = levels.filter((level) => level >= -50);
      expect(bars()).toHaveLength(loud.length);
      expect(silent()).toBe(12 - loud.length);
      // 図の高さ 360、文字 12 ピクセル。0 dB は 24、−50 dB は 360 − 39.6
      bars().forEach((bar, i) => { if (loud[i]! > -49) expect(topOf(bar)).toBeCloseTo(24 + (296.4 * loud[i]!) / -50, 0); });
    };
    check(0);
    check(Math.round(run.end / 2));
    expect(bars().length).toBeLessThan(12);
    expect(bars().length).toBeGreaterThan(0);
  });
  it('閉管では、偶数に「ほぼ 0」と書き、奇数の棒は残る。たたき終わるまでは、そう書く（TST-02・PHY-10）', () => {
    show();
    choose('open-closed');
    press('倍音');
    const numbers = (): string[] => bars().map((bar) => bar.parentElement!.getAttribute('data-harmonic')!);
    expect(numbers()).toEqual(['1', '3', '5', '7', '9', '11']);
    expect(parts('silent').map(({ textContent }) => textContent)).toEqual(Array(6).fill('ほぼ 0'));
    expect(large().querySelector('[data-harmonic="2"] title')!.textContent.split('\n')[0]).toBe('2 倍音: 440.0 Hz、ほぼ 0');
    expect(parts('struck')[0]!.textContent).toBe('たたき終わりの値');
    slide('時刻', CLOSED.tapEnd - 1);
    expect(parts('struck')).toHaveLength(1);
    slide('時刻', CLOSED.tapEnd);
    expect([parts('struck').length, numbers().length]).toEqual([0, 6]);
  });
  it('弦が 2 本なら、2 色の棒を並べ、それぞれの周波数を書く', () => {
    show();
    choose('beats');
    press('倍音');
    expect(bars().map((bar) => bar.getAttribute('data-bar')).join('')).toBe('12'.repeat(6));
    expect(new Set(bars().map((bar) => bar.getAttribute('fill')))).toEqual(new Set(['var(--color-first)', 'var(--color-second)']));
    expect(note()).toMatch(/^440\.0 Hz443\.0 Hzいまの波の成分です。/);
    expect(large().querySelector('[data-harmonic="1"] title')!.textContent.split('\n')).toHaveLength(2);
  });
  it('2 本の片方だけが「ほぼ 0」なら、その棒の所にだけ書く', () => {
    showAlone([string({ pluck: { at: 50, height: 3 } }), string()], { figure: 'bars' });
    const second = large().querySelector('[data-harmonic="2"]')!;
    expect([[...second.querySelectorAll('[data-bar]')].map((bar) => bar.getAttribute('data-bar')), second.querySelectorAll('[data-part=silent]').length]).toEqual([['2'], 1]);
    // 棒の高さは、それぞれの弦の値
    const { bodies } = harmonicsOf(stateOf(sourceOf(instrument([string({ pluck: { at: 50, height: 3 } }), string()])).run, 0));
    const third = [...large().querySelectorAll('[data-harmonic="3"] [data-bar]')].map((bar) => topOf(bar));
    expect(Math.abs(bodies[0]!.levels[2]! - bodies[1]!.levels[2]!)).toBeGreaterThan(1);
    third.forEach((top, index) => expect(top).toBeCloseTo(24 + (296.4 * bodies[index]!.levels[2]!) / -50, 0));
    // 値の欄の割合も、それぞれのもの
    const shares = [0, 1].map((index) => percent(energyOf(stateOf(handle.player.source.run, 0), index).shares!.harmonics[0]!));
    expect(shares[0]).not.toBe(shares[1]);
    expect(region('詳しい値').textContent).toContain(`220.0/220.0 Hz${shares.join('/')}%`);
  });
  it('「減らない」では、この先も変わらないと書く（P16）。片方だけなら、減ると書く', () => {
    showAlone([string({ decay: null })], { figure: 'bars' });
    expect(note()).toContain('いまの波の成分です。 減らない設定なので、この先も変わりません。');
    expect(note()).not.toContain('早く減ります');
  });
  it('2 本のうち 1 本だけが「減らない」なら、減ると書く', () => {
    showAlone([string({ decay: null }), string()], { figure: 'bars' });
    expect(note()).toContain('この先は、高い倍音ほど早く減ります。');
  });
  it('小さい図は、棒と番号だけ', () => {
    show();
    const small = figure('1〜12 倍音の大きさ');
    expect(small.closest('.minis')).toBeTruthy();
    expect([small.querySelectorAll('[data-bar]').length, [...small.querySelectorAll('text')].map(({ textContent }) => textContent)]).toEqual([12, Array.from({ length: 12 }, (_, i) => String(i + 1))]);
  });
});

describe('倍音 1 つだけの形（UI-05、P15）', () => {
  const pipeAt = (seconds: number) => {
    const source = sourceOf(SAMPLES['closed-pipe-1']);
    return { source, shown: stateOf(source.run, tickAt(source.run, seconds)) };
  };
  const marks = (): number[] => ['overtone', 'node', 'antinode'].map((kind) => parts(kind).length);
  it('選ぶまでは、節も腹も出さない。選ぶと、破線と、節と腹を重ね、倍率を書く。小さい図には重ねない', () => {
    show();
    expect(marks()).toEqual([0, 0, 0]);
    press('3');
    expect(marks()).toEqual([1, 4, 3]);
    expect(parts('overtone')[0]!.hasAttribute('stroke-dasharray')).toBe(true);
    expect(note()).toMatch(/3 倍音だけの形節腹この倍音だけ [\d,.]+ 倍に大きく描いています。$/);
    expect(parts('node').map((each) => Math.round(Number(each.getAttribute('cx'))))).toEqual([20, 167, 313, 460]);
    press('波形');
    expect(screen.queryByRole('group', { name: '重ねる倍音' })).toBeNull();
    expect(region('弦と管').querySelectorAll('[data-part=node]')).toHaveLength(0);
    press('弦と管');
    expect(marks()).toEqual([1, 4, 3]); // 選んだものは、残る
    press('なし');
    expect(marks()).toEqual([0, 0, 0]);
  });
  it('線は、書いた倍率のとおり、上を正に描く。1x では、図の形と同じ時刻のもの（AD-20）', async () => {
    show();
    press('3');
    /** 描いた線の、場所ごとの高さ（ピクセル）。上が正 */
    const drawn = (middle: number): number[] => parts('overtone')[0]!.getAttribute('d')!.split(/[ML]/).filter(Boolean).map((point) => middle - Number(point.split(' ')[1]));
    const check = (state: State, across: number, middle: number): void => {
      const written = Number(/この倍音だけ ([\d,.]+) 倍/.exec(note())![1]!.replaceAll(',', ''));
      const { shape } = harmonicShapeOf(state, 0, 3)!;
      const heights = drawn(middle);
      expect(heights).toHaveLength(shape.length);
      heights.forEach((height, i) => { if (i % 23 === 0) expect(Math.abs(height - shape[i]! * across * written)).toBeLessThan(0.11); });
      expect(Math.max(...heights.map(Math.abs))).toBeGreaterThan(2);
    };
    // 幅 480・高さ 360 の図。留め具の分を除いた幅が、弦の長さ
    slide('時刻', 1234);
    check(stateOf(run, 1234), 440 / 0.65, 180);
    press('▶ 弾く');
    await hear();
    pass(20);
    const fast = stateOf(run, tickAt(run, 0.32));
    expect(slowState(run, fast, 0).tick).not.toBe(fast.tick);
    check(slowState(run, fast, 0), 440 / 0.65, 180);
    press('⏸ Pause');
    choose('open-closed');
    press('3'); // 実験を選ぶと、重ねる倍音は「なし」に戻る（UI-17）
    press('▶ たたく');
    await hear();
    pass(1); // 文も、線と同じ描き替えで替わる（1S-03）
    const { source, shown } = pipeAt(0.016);
    expect(slowState(source.run, shown, 0).tick).toBeGreaterThan(source.run.tapEnd);
    const wall = parts('wall')[0]!.getAttribute('d')!.match(/M([\d.]+) ([\d.]+)H([\d.]+)/)!.slice(1).map(Number);
    check(slowState(source.run, shown, 0), (wall[2]! - wall[0]!) / source.run.bodies[0]!.length, wall[1]! + Math.min(360 * 0.36, 110) / 2);
  });
  it('真ん中を弾いた弦で 2 倍音を選ぶと、線を引かず、節と腹を出して「鳴っていない」と書く。3 倍音は鳴る（TST-02）', () => {
    show();
    choose('pluck');
    press('弦と管');
    press('2');
    expect(marks()).toEqual([0, 3, 2]);
    expect(note()).toMatch(/節腹2 倍音は、鳴っていません。$/);
    press('3');
    expect(marks()).toEqual([1, 4, 3]);
    expect(note()).not.toContain('鳴っていません');
  });
  it('閉管で偶数を選ぶと、何も重ねず「この管には無い」と書く。たたいている間は、そう書く', () => {
    show();
    choose('open-closed');
    for (const even of ['2', '4']) {
      press(even);
      expect(marks()).toEqual([0, 0, 0]);
      expect(note()).toContain(`この管には、${even} 倍音はありません。`);
    }
    press('3');
    slide('時刻', CLOSED.tapEnd - 1);
    expect(note()).toMatch(/節腹 まだ、たたいている途中です。形の線は、たたき終わってから引きます。$/);
    expect(marks()).toEqual([0, 2, 2]); // 線だけが無い（P19）
    slide('時刻', CLOSED.tapEnd);
    expect(note()).not.toContain('途中');
    expect(marks()).toEqual([1, 2, 2]);
  });
  describe('線と、下の文は、どの描き替えでも合う（1S-03）', () => {
    /** 線の数と、倍率・途中・無音のどれを書いているか */
    const seen = (): string => `${marks()[0]} ${note().endsWith('倍に大きく描いています。') ? '倍率' : note().includes('たたいている途中') ? '途中' : note().includes('鳴っていません') ? '無音' : '？'}`;
    /** 描き替えのたびに見たものを、替わったときだけ並べる */
    function watch(frames: number, milliseconds: number): string[] {
      const all = [seen()];
      for (let count = 0; count < frames; count += 1) {
        frame(milliseconds);
        if (seen() !== all.at(-1)) all.push(seen());
      }
      return all;
    }
    it.each([['1 往復', 0, 70], ['1/8', CLOSED.tapEnd - 1, 25]] as const)('`Step`（%s）で、たたき終わりをまたぐとき', (unit, from, frames) => {
      show();
      choose('open-closed');
      press('3');
      slide('時刻', from);
      press(unit);
      press('Step ▶');
      expect(tick()).toBeGreaterThanOrEqual(CLOSED.tapEnd); // 着く先は、たたき終わった後
      expect(watch(frames, 16)).toEqual(['0 途中', '1 倍率']);
      expect(isBooked()).toBe(false);
    });
    it('1x の鳴り始め。見せる形は、1 周期たつまで、たたいている途中のもの', async () => {
      show();
      choose('open-closed');
      press('3');
      press('▶ たたく');
      await hear();
      expect(watch(200, 0.1)).toEqual(['0 途中', '1 倍率']);
    });
    it('1x で、高い倍音が「ほぼ 0」になるとき', async () => {
      show();
      press('5');
      slide('時刻', tickAt(run, 1.515));
      expect(seen()).toBe('1 倍率');
      press('▶ Resume');
      await hear();
      expect(watch(40, 1)).toEqual(['1 倍率', '0 無音']);
    });
  });
  it('短い開管でも、線は断面からはみ出さない。たたいている途中のどの時刻でも、線を引かない（P19）', () => {
    const bodies = [pipe({ length: 0.21 })];
    const { run: short } = sourceOf(instrument(bodies));
    showAlone(bodies, { overtone: 5 });
    const [top, bottom] = parts('wall').flatMap((each) => [...each.getAttribute('d')!.matchAll(/M[\d.]+ ([\d.]+)H/g)].map((found) => Number(found[1]))) as [number, number];
    expect(bottom - top).toBeGreaterThan(40);
    for (let tick = 0; tick < short.tapEnd; tick += Math.ceil(short.tapEnd / 23)) {
      seek(tick);
      expect(marks()[0]).toBe(0);
    }
    for (const tick of [short.tapEnd, ...Array.from({ length: 40 }, (_, i) => short.tapEnd + Math.round((i * short.roundTrip) / 97))]) {
      seek(tick);
      const heights = parts('overtone')[0]!.getAttribute('d')!.split(/[ML]/).filter(Boolean).map((point) => Number(point.split(' ')[1]));
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(top);
      expect(Math.max(...heights)).toBeLessThanOrEqual(bottom);
    }
  });
  it('弦が 2 本なら、両方に重ねる。1x で「視差効果を減らす」なら、線だけを省く（UI-15）', async () => {
    show();
    choose('beats');
    press('弦と管');
    press('3');
    expect(marks()).toEqual([2, 8, 6]);
    expect(new Set(parts('node').map((each) => each.getAttribute('cy')))).toEqual(new Set(['90', '270']));
    setCalm(true);
    press('▶ 弾く');
    await hear();
    pass(10);
    expect(marks()).toEqual([0, 8, 6]);
    expect(note()).toMatch(/揺れは 20 倍に大きく描いています。 節腹$/);
  });
});

describe('値の欄（UI-11）', () => {
  const valueOf = (name: string): string => within(region('詳しい値')).getByText(name, { selector: 'dt' }).nextElementSibling!.textContent;
  it('1〜8 倍音の周波数と割合、9 倍音から上、音の倍率', () => {
    show();
    slide('時刻', 3000);
    const { harmonics, rest } = energyOf(stateOf(run, 3000), 0).shares!;
    expect(valueOf('1 倍音（基音）')).toBe(`220.0 Hz${percent(harmonics[0]!)}%`);
    for (let n = 2; n <= 8; n++) expect(valueOf(`${n} 倍音`)).toBe(`${(n * 220).toLocaleString('en-US', { minimumFractionDigits: 1 })} Hz${percent(harmonics[n - 1]!)}%`);
    expect(valueOf('9 倍音から上')).toBe(`${percent(rest)}%`);
    expect(valueOf('音の倍率（1 N あたり）')).toBe(significant(gainOf({ type: 'string', isBlown: false, peak: peakOf(run) })));
    expect(within(region('詳しい値')).queryByText('通り抜ける流れ')).toBeNull();
  });
  it('まだ波が無い管では、割合の代わりに、そう書く。閉管には、通り抜ける流れが無い', () => {
    show();
    choose('open-closed');
    press('値');
    expect([valueOf('1 倍音（基音）'), valueOf('9 倍音から上')]).toEqual(['220.0 Hzまだ波が無い', 'まだ波が無い']);
    press('Step ▶');
    settle();
    expect(valueOf('1 倍音（基音）')).toMatch(/^220\.0 Hz[\d.]+%$/);
    expect(within(region('詳しい値')).queryByText('通り抜ける流れ')).toBeNull();
    expect(valueOf('音の倍率（1 Pa あたり）')).toBe(significant(gainOf({ type: 'pipe', isBlown: false, peak: Math.max(peakOf(CLOSED), peakOf(sourceOf(SAMPLES['open-pipe-1']).run)) })));
  });
  it('開管では、通り抜ける流れの割合・距離・速さも出す', () => {
    const bodies = [pipe()];
    showAlone(bodies, {});
    seek(5000);
    const state = stateOf(sourceOf(instrument(bodies)).run, 5000);
    const { distance, speed } = shapeOf(state, 0).through!;
    expect([valueOf('通り抜ける流れ'), valueOf('流れた距離'), valueOf('流れの速さ')]).toEqual([`${percent(energyOf(state, 0).shares!.through)}%`, millimetres(distance), millimetresPerSecond(speed)]);
    expect(distance).toBeGreaterThan(0);
  });
  it('弦が 2 本なら、並べて書き、割合の意味を書く', () => {
    show();
    choose('beats');
    expect(valueOf('1 倍音（基音）')).toMatch(/^440\.0\/443\.0 Hz[\d.]+\/[\d.]+%$/);
    expect(region('詳しい値').textContent).toContain('割合は、それぞれの弦の中での割合です。');
  });
  it('「組み替え」と「前と後」に替えて、「値」に戻せる（UI-11）', () => {
    show();
    press('組み替え');
    expect(screen.getByRole('textbox', { name: '長さ' })).toBeTruthy();
    press('前と後');
    expect(region('詳しい値').textContent).toContain(TEXTS.ja.compare.noBefore);
    press('値');
    expect(valueOf('2 倍音')).toContain('440.0 Hz');
  });
});
