import { act, render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { harmonicShapeOf, harmonicsOf, nextMark, type PipeDefinition, pressureOf, type Run, shapeOf, tickAt } from '../../src/engine';
import { isSilent } from '../../src/explain';
import { SAMPLES } from '../../src/samples';
import { FIRST_LOOK, type Look } from '../../src/share/look';
import { TEXTS } from '../../src/text';
import { type PlayerHandle, usePlayer } from '../../src/ui/hooks/use-player';
import { overlapOf } from '../../src/ui/model/overlap';
import { grainsOf, grainTimesOf, pressureReach } from '../../src/ui/model/pipe';
import type { Side } from '../../src/ui/model/rebuild';
import { type Source, sourceOf } from '../../src/ui/model/source';
import { FigurePanel, MiniFigures } from '../../src/ui/panels/Figures';
import { fitting } from '../../src/ui/panels/chart';
import { ValuesPanel } from '../../src/ui/panels/ValuesPanel';
import { CORNERS, instrument, type Json, peakOf, pipe, range, stateOf, string } from '../helpers';
import { choose, figure, hear, large, note, parts, pass, press, region, settle, show, slide, tick } from './page';
import { frame } from './setup';

// 枠線の棒、閉じた端の壁、重なりの字（UI-03・UI-04・UI-08。設計書 6.5〜6.7）。図の大きさは、測れないときの 480×360。

const make = (...bodies: Json[]): Source => sourceOf(instrument(bodies));
const CLOSED = sourceOf(SAMPLES['closed-pipe-1']);
const OPEN = sourceOf(SAMPLES['open-pipe-1']);
const STRING = sourceOf(SAMPLES['string-1']);

interface Shown {
  readonly before?: Source;
  readonly after: Source;
  readonly side?: Side;
  readonly tick?: number;
  readonly look?: Partial<Look>;
  readonly text?: (typeof TEXTS)['ja'];
}
/** 2 つの定義を直に渡して、図と「前と後」の表を出す */
let handle: PlayerHandle;
function showPair({ before, after, side = 'after', tick: at = 0, look = { figure: 'bars' }, text = TEXTS.ja }: Shown): void {
  const Pair = () => {
    handle = usePlayer(() => after, (player) => player.open(after, before ?? null, { side, tick: at }));
    const all = { ...FIRST_LOOK, ...look };
    return (
      <>
        <FigurePanel handle={handle} look={all} onLook={() => {}} text={text} />
        <MiniFigures handle={handle} look={all} text={text} />
        <ValuesPanel handle={handle} tab="compare" onTab={() => {}} drafts={{ draftOf: () => undefined, write: () => {}, clear: () => {} }} text={text} />
      </>
    );
  };
  render(<Pair />);
}
const seek = (to: number): void => act(() => handle.act((player) => player.seek(to)));

const BARS = '1〜12 倍音の大きさ';
/** 棒の上の端から読んだ大きさ（dB）。大きい図では、0 dB が 24、−50 dB が 360 − 39.6 ピクセル */
const levelOf = (bar: Element): number => ((Number(/V([\d.]+)q/.exec(bar.getAttribute('d')!)![1]) - 4 - 24) / 296.4) * -50;
/** 倍音の番号ごとの、枠線の大きさ */
const outlined = (): Map<number, number> => new Map(parts('outline').map((bar) => [Number(bar.closest('[data-harmonic]')!.getAttribute('data-harmonic')), levelOf(bar)]));
const levelsAt = ({ run }: Source, at: number): readonly number[] => Array.from(harmonicsOf(stateOf(run, at)).bodies[0]!.levels);
/** 枠線が、その大きさのとおりか。「ほぼ 0」には、枠線が無い。いちばん下の角の丸みの分（1 dB 足らず）は、高さを読まない */
function expectOutlines(levels: readonly number[]): void {
  const found = outlined();
  expect([...found.keys()]).toEqual(levels.flatMap((level, i) => (isSilent(level) ? [] : [i + 1])));
  for (const [n, level] of found) if (levels[n - 1]! > -49) expect(Math.abs(level - levels[n - 1]!)).toBeLessThan(0.02);
}
const EVEN = range(2, 6, 2);
const ODD = range(1, 6, 2);

describe('見ていない側の倍音を、枠線の棒で重ねる（UI-08、P25）', () => {
  it('閉管を見ていると、偶数の番号にも、開管の枠線がある。奇数にもある。開管を見ていると、偶数に枠線が無い（TST-02）', () => {
    show();
    choose('open-closed');
    press('倍音');
    slide('時刻', 1000);
    const filled = (): string[] => [...figure(BARS).querySelectorAll('[data-bar]')].map((bar) => bar.closest('[data-harmonic]')!.getAttribute('data-harmonic')!);
    for (const n of [2, 4, 6, 1, 3, 5]) expect([...outlined().keys()]).toContain(n);
    expect(filled().map(Number).filter((n) => EVEN.includes(n))).toEqual([]);
    press('♪ 前の音');
    press('⏸ Pause');
    expect([...outlined().keys()].filter((n) => EVEN.includes(n))).toEqual([]);
    expect([...outlined().keys()]).toEqual(ODD.filter((n) => outlined().has(n)));
    expect(outlined().size).toBeGreaterThan(2);
    expect(filled().map(Number)).toEqual(expect.arrayContaining([1, 2, 3, 4]));
  });
  it('止まっているとき、枠線の大きさは、「前と後」の表の値と同じ。どちらの側を見ていても', () => {
    const cells = (n: number): string[] => [...within(region('詳しい値')).getByRole('rowheader', { name: n === 1 ? '1 倍音（基音）' : `${n} 倍音` }).parentElement!.querySelectorAll('td')].map(({ textContent }) => textContent);
    let compared = 0;
    for (const side of ['before', 'after'] as const) {
      showPair({ before: OPEN, after: CLOSED, side });
      const other = side === 'before' ? 1 : 0;
      for (const at of [0, 400, 4000, 12_000]) {
        seek(at);
        const found = outlined();
        for (let n = 1; n <= 12; n++) {
          const told = cells(n)[other]!;
          expect(found.has(n)).toBe(told !== 'ほぼ 0');
          if (!found.has(n)) continue;
          const written = Number(told.replace('−', '-').replace(' dB', ''));
          if (written < -49) continue;
          expect(Math.abs(found.get(n)! - written)).toBeLessThan(0.07); // 表は小数 1 桁、図は 0.1 ピクセル
          compared += 1;
        }
      }
      document.body.innerHTML = '';
    }
    expect(compared).toBeGreaterThan(40);
  });
  it('`Step` の途中は、図に出ている時刻の値。着くと、表と同じ時刻になる（AD-25）', () => {
    const before = make(pipe({ decay: 0.2 }));
    showPair({ before, after: make(pipe({ length: 1.5, decay: null })) }); // 1 往復が長いと、途中と着く先の違いが見える
    seek(3000);
    act(() => handle.act((player) => { player.setUnit('round-trip'); player.step(); }));
    let isMiddleSeen = false;
    const otherAt = (seconds: number) => levelsAt(before, tickAt(before.run, seconds));
    for (let count = 0; count < 40; count++) {
      frame(20);
      const { shown, state } = handle.player;
      expectOutlines(otherAt(shown.seconds));
      if (shown.tick !== state.tick && otherAt(shown.seconds).some((level, i) => level > -40 && level - otherAt(state.seconds)[i]! > 0.05)) isMiddleSeen = true;
    }
    expect(isMiddleSeen).toBe(true); // 着く先の値では、違いが見える所を通った
    settle();
    expect(handle.player.shown.tick).toBe(handle.player.state.tick);
    expectOutlines(otherAt(handle.player.state.seconds));
  });
  it('1x の間も、聴こえている時刻の値', async () => {
    const before = make(pipe({ decay: 0.3 }));
    showPair({ before, after: CLOSED });
    act(() => handle.act((player) => player.begin()));
    await hear();
    pass(12);
    const { shown, isFast } = handle.player;
    expect([isFast, shown.tick > 1000]).toEqual([true, true]);
    expectOutlines(levelsAt(before, tickAt(before.run, shown.seconds)));
  });
  it('もう一方が鳴り終わる所をまたぐと、棒と説明が、同じ描き替えで替わる。2 つの説明は、重ねて置き、高さを変えない', () => {
    const before = make(pipe({ decay: 0.2 }));
    const after = make(pipe({ decay: 10 }));
    showPair({ before, after });
    const over = tickAt(after.run, before.run.end * before.run.tickSeconds);
    seek(Math.floor(over / after.run.roundTrip) * after.run.roundTrip);
    act(() => handle.act((player) => { player.setUnit('round-trip'); player.step(); }));
    const seen = (): string => `${parts('outline').length > 0 ? '枠線' : 'なし'} ${note().startsWith('枠線は、前') ? '枠線' : note().startsWith('前は、もう鳴り終わっているので、重ねていません。') ? '終わり' : '？'}`;
    const all = [seen()];
    for (let count = 0; count < 70; count++) {
      frame(16);
      if (seen() !== all.at(-1)) all.push(seen());
    }
    expect(all).toEqual(['枠線 枠線', 'なし 終わり']);
    expect(note()).toBe('前は、もう鳴り終わっているので、重ねていません。 いまの波の成分です。 この先は、高い倍音ほど早く減ります。 棒の無い所は、−50 dB より小さい倍音です。');
    expect(large().querySelectorAll('.figure-note p')).toHaveLength(3); // たたき終わりまで、その後、もう一方の鳴り終わりの後
    expect(large().querySelector('[data-harmonic="1"] title')!.textContent).not.toContain('前の');
  });
  it('一方だけがたたき終わった 1 刻みでも、それぞれの側の、いつの値かを書く（2D-03）。まれな組なので、ほかのときは場所を取らない', () => {
    // たたく長さは、どの管も 0.5 ミリ秒を、それぞれの刻みに丸めたもの。この 2 本では、前が、1 刻み足らずだけ早く終わる
    const [before, after] = [make(pipe({ length: 0.925 })), make(pipe({ length: 0.215 }))];
    showPair({ before, after });
    const paragraphs = (): number => large().querySelectorAll('.figure-note p').length;
    seek(after.run.tapEnd - 2);
    const plain = paragraphs();
    expect(note()).toContain('たたき終わりの波の成分です。');
    seek(after.run.tapEnd - 1);
    expect(note()).toContain('塗った棒は、たたき終わりの波の成分です。 枠線は、いまの波の成分で、');
    expect(paragraphs()).toBe(plain + 1);
    seek(after.run.tapEnd);
    expect([note().includes('たたき終わり'), paragraphs()]).toEqual([false, plain]);
  });
  it('「前」が無い、弦が 2 本、同じ定義のときは、重ねない。説明も、いままでのまま', () => {
    const rest = ' この先は、高い倍音ほど早く減ります。 棒の無い所は、−50 dB より小さい倍音です。';
    const two = make(string(), string({ tension: 82 }));
    for (const [shown, isPair] of [[{ after: CLOSED }, false], [{ before: STRING, after: two }, true], [{ before: two, after: STRING }, false], [{ before: two, after: STRING, side: 'before' }, true], [{ before: make(pipe()), after: make(pipe()) }, false]] as const) {
      showPair(shown);
      const plain = `${'side' in shown || shown.after === two || shown.after === STRING ? 'いまの波の成分です。' : 'たたき終わりの波の成分です。'}${rest}`;
      expect([parts('outline').length, note().endsWith(plain), isPair || note() === plain]).toEqual([0, true, true]);
      document.body.innerHTML = '';
    }
  });
  it('凡例に、どちらの側かと、その基音を書く。基音が違うときだけ、高さが違うことも書く（1bA-07）', () => {
    const [key, pitch] = [/^枠線は、前（基音 440\.0 Hz）/, '同じ番号でも、基音が違えば、高さは違います。'];
    showPair({ before: OPEN, after: CLOSED });
    expect(note()).toBe('枠線は、前（基音 440.0 Hz）同じ番号でも、基音が違えば、高さは違います。 どちらも、いちばん強い倍音が 0 dB です。音の大きさの差は出ません。 たたき終わりの波の成分です。 この先は、高い倍音ほど早く減ります。 棒や枠線の無い所は、−50 dB より小さい倍音です。');
    seek(CLOSED.run.tapEnd);
    expect(note()).toContain('音の大きさの差は出ません。 いまの波の成分です。 この先は、高い倍音ほど早く減ります。');
    document.body.innerHTML = '';
    showPair({ before: OPEN, after: CLOSED, side: 'before' });
    expect(note()).toMatch(/^枠線は、後（基音 220\.0 Hz）同じ番号でも/);
    document.body.innerHTML = '';
    showPair({ before: make(string({ pluck: { at: 10, height: 3 } })), after: make(string({ pluck: { at: 50, height: 3 } })) });
    expect([key.test(note()), note().includes(pitch), note().startsWith('枠線は、前（基音 220.0 Hz）どちらも、')]).toEqual([false, false, true]);
  });
  it('減り方が片方だけ「減らない」なら、どちらの側のことかを書く。両方が同じ種類なら、いままでの文（1bA-07）', () => {
    const [steady, fading] = [make(pipe({ decay: null })), make(pipe({ decay: 0.5, left: 'closed' }))];
    const told = (shown: Shown): string => {
      showPair(shown);
      const found = /たたき終わりの波の成分です。 (.*) 棒や枠線の無い所/.exec(note())![1]!;
      // たたき終わりの後は、初めの文だけが替わる
      const first = note();
      seek(Math.max(shown.before!.run.tapEnd, shown.after.run.tapEnd) + 1);
      expect(note()).toBe(first.replace('たたき終わりの波の', 'いまの波の'));
      document.body.innerHTML = '';
      return found;
    };
    expect(told({ before: fading, after: steady })).toBe('塗った棒は、減らない設定なので、変わりません。枠線は、高い倍音ほど早く減ります。');
    expect(told({ before: fading, after: steady, side: 'before' })).toBe('この先、塗った棒は、高い倍音ほど早く減ります。枠線は、減らない設定なので、変わりません。');
    expect(told({ before: make(pipe({ decay: null, left: 'closed' })), after: steady })).toBe('減らない設定なので、この先も変わりません。');
    expect(told({ before: fading, after: OPEN })).toBe('この先は、高い倍音ほど早く減ります。');
  });
  it('片方だけがたたいている途中なら、どちらの値が「たたき終わりの値」かを書く。両方なら、いままでの字（1bA-07）', () => {
    const struck = (): string[] => parts('tag').map(({ textContent }) => textContent);
    showPair({ before: STRING, after: CLOSED });
    expect(struck()).toEqual(['塗った棒: たたき終わりの値']);
    // 図の下の説明も、同じことを書く（2D-03）
    expect(note()).toContain('塗った棒は、たたき終わりの波の成分です。 枠線は、いまの波の成分で、高い倍音ほど早く減ります。');
    seek(CLOSED.run.tapEnd - 1);
    expect([struck(), note().includes('塗った棒は、たたき終わりの波の成分です。')]).toEqual([['塗った棒: たたき終わりの値'], true]);
    seek(CLOSED.run.tapEnd);
    expect([struck(), note().includes('たたき終わり'), note().includes('いまの波の成分です。')]).toEqual([[], false, true]);
    document.body.innerHTML = '';
    showPair({ before: STRING, after: CLOSED, side: 'before' });
    expect(struck()).toEqual(['枠線: たたき終わりの値']);
    expect(note()).toContain('塗った棒は、いまの波の成分で、高い倍音ほど早く減ります。 枠線は、たたき終わりの波の成分です。');
    seek(tickAt(STRING.run, 0.0006));
    expect(struck()).toEqual([]);
    document.body.innerHTML = '';
    showPair({ before: OPEN, after: CLOSED });
    expect(struck()).toEqual(['たたき終わりの値']);
    // 文字を大きくした狭い窓では、「dB」の字にかかるので、短いほうを書く
    for (const { bars: { tags: { struck: tags }, other } } of [TEXTS.ja, TEXTS.en]) for (const marks of [other.bars, other.outlines]) {
      const [full, short] = ([0, 1] as const).map((i) => other.tag(marks[i], tags[i])) as [string, string];
      expect([fitting([full, short], 12, 280), fitting([full, short], 24, 226)]).toEqual([full, short]);
    }
  });
  it('英語でも、同じことを書く（GEN-05）', () => {
    const large = (): string => [...document.querySelectorAll('.figure-note p')].filter((each) => each.getAttribute('aria-hidden') !== 'true').map(({ textContent }) => textContent).join(' ');
    showPair({ before: make(pipe({ decay: null })), after: CLOSED, text: TEXTS.en });
    expect(large()).toBe('Outlines: before (fundamental 440.0 Hz)The same number is a different pitch when the fundamentals differ. The strongest of each is 0 dB, so loudness is not compared. These are the parts of the wave as the tap ends. In the bars, higher harmonics fade faster. The outlines are set not to fade, so they stay. No bar or outline: below −50 dB.');
    document.body.innerHTML = '';
    showPair({ before: CLOSED, after: make(pipe({ decay: null })), text: TEXTS.en });
    expect(large()).toContain('The bars are set not to fade, so they stay. In the outlines, higher harmonics fade faster.');
  });
  it('棒に重ねると出る説明に、もう一方の周波数と大きさを、側の名前を付けて足す。「ほぼ 0」も書く', () => {
    showPair({ before: OPEN, after: CLOSED, tick: 1000 });
    const told = (n: number): string[] => large().querySelector(`[data-harmonic="${n}"] title`)!.textContent.split('\n');
    const { levels, frequencies } = harmonicsOf(stateOf(OPEN.run, tickAt(OPEN.run, handle.player.state.seconds))).bodies[0]!;
    expect(told(2)).toEqual(['2 倍音: 440.0 Hz、ほぼ 0', `前の 2 倍音: ${frequencies[1]!.toFixed(1)} Hz、${levels[1]!.toFixed(1).replace('-', '−')} dB`]);
    document.body.innerHTML = '';
    showPair({ before: OPEN, after: CLOSED, tick: 1000, side: 'before' });
    expect(told(2)[1]).toBe('後の 2 倍音: 440.0 Hz、ほぼ 0');
  });
  it('枠線は、塗った棒より左右に 2.5 ピクセル広く、その上に描く。下に地の色の線を敷き、「ほぼ 0」の字は、枠線の上で縁取る', () => {
    showPair({ before: OPEN, after: CLOSED, tick: 1000 });
    const spanOf = (bar: Element): number[] => { const [, from, wide] = /^M([\d.]+) [\d.]+V[\d.]+q0 -4\.0 4\.0 -4\.0h([\d.]+)q/.exec(bar.getAttribute('d')!)!.map(Number); return [from!, from! + wide! + 8]; };
    const first = large().querySelector('[data-harmonic="1"]')!;
    const [bar, edge, outline] = [...first.querySelectorAll('path')];
    expect([bar!.hasAttribute('data-bar'), outline!.getAttribute('data-part'), edge!.getAttribute('d') === outline!.getAttribute('d')]).toEqual([true, 'outline', true]);
    expect([edge!.getAttribute('stroke'), edge!.getAttribute('stroke-width'), outline!.getAttribute('stroke'), outline!.getAttribute('stroke-width'), outline!.getAttribute('fill')]).toEqual(['var(--color-panel)', '4', 'var(--color-ink)', '1.5', 'none']);
    expect(spanOf(bar!)[0]! - spanOf(outline!)[0]!).toBeCloseTo(2.5, 0);
    expect(spanOf(outline!)[1]! - spanOf(bar!)[1]!).toBeCloseTo(2.5, 0);
    const second = large().querySelector('[data-harmonic="2"]')!;
    expect([...second.querySelectorAll('[data-part=outline], [data-part=silent]')].map((each) => each.getAttribute('data-part'))).toEqual(['outline', 'silent']);
    expect([second.querySelector('[data-part=silent]')!.getAttribute('paint-order'), second.querySelector('[data-part=silent]')!.getAttribute('stroke')]).toEqual(['stroke', 'var(--color-panel)']);
    document.body.innerHTML = '';
    showPair({ after: CLOSED, tick: 1000 });
    expect(large().querySelector('[data-part=silent]')!.hasAttribute('stroke')).toBe(false);
  });
  it('小さい図にも、同じ番号に重ねる', () => {
    showPair({ before: OPEN, after: CLOSED, tick: 1000, look: { figure: 'body' } });
    const small = figure(BARS);
    expect(small.closest('.minis')).toBeTruthy();
    const levels = levelsAt(OPEN, tickAt(OPEN.run, handle.player.state.seconds));
    expect([...small.querySelectorAll('[data-part=outline]')].map((bar) => Number(bar.closest('[data-harmonic]')!.getAttribute('data-harmonic')))).toEqual(levels.flatMap((level, i) => (isSilent(level) ? [] : [i + 1])));
    expect([...small.querySelectorAll('text')].map(({ textContent }) => textContent)).toEqual(range(1, 12).map(String));
  });
});

/** 480×360 の、管の図の枠。上下の壁の左右の端 */
const pipeSpan = (): readonly [left: number, right: number] => {
  const [, left, right] = /^M([\d.]+) [\d.]+H([\d.]+)/.exec(parts('wall')[0]!.getAttribute('d')!)!.map(Number);
  return [left!, right!];
};
const wallAt = (): number => Number(/^M([\d.]+)/.exec(parts('closed-end')[0]!.getAttribute('d')!)![1]);
/** 図の下に書いた、粒の倍率 */
const timesTold = (): number => Number(/動きは ([\d,]+) 倍に/.exec(note())![1]!.replaceAll(',', ''));
const pipeOf = ({ definition }: Source): PipeDefinition => definition.bodies[0] as PipeDefinition;

describe('閉じた端の壁（UI-03、P26）', () => {
  it('壁は、左の端の粒の変位 × 書いてある倍率だけ、右へ寄る。範囲の端の管でも、たたいている途中でも', () => {
    const corners = CORNERS.filter(({ type, left }) => type === 'pipe' && left === 'closed');
    expect(corners).toHaveLength(48);
    for (const source of [CLOSED, ...corners.filter((_, i) => i % 5 === 0).map((json) => make(json))]) {
      const { run } = source;
      showPair({ after: source, look: {} });
      const [left, right] = pipeSpan();
      const { length } = pipeOf(source);
      expect(wallAt()).toBeCloseTo(left, 6); // たたく前は、管の左の端
      for (const at of [1, Math.round(run.tapEnd / 2), run.tapEnd, run.tapEnd + 1, run.roundTrip * 3 + 7, run.end]) {
        seek(at);
        const { total } = shapeOf(stateOf(run, at), 0);
        const moved = (total[0]! * timesTold() * (right - left)) / length;
        expect(Math.abs(wallAt() - left - moved)).toBeLessThan(0.02);
        if (at >= run.tapEnd) expect((wallAt() - left) / (right - left)).toBeGreaterThan(0.014);
        expect((wallAt() - left) / (right - left)).toBeLessThan(0.052);
      }
      document.body.innerHTML = '';
    }
  });
  it('たたき終わった後は、止まったまま。標準で、管の長さの 4.6%', () => {
    showPair({ after: CLOSED, look: {} });
    const [left, right] = pipeSpan();
    seek(CLOSED.run.tapEnd);
    const at = wallAt();
    expect((at - left) / (right - left)).toBeCloseTo(0.046, 3);
    for (const later of [CLOSED.run.tapEnd + 33, 2000, 20_000, CLOSED.run.end]) {
      seek(later);
      expect(wallAt()).toBeCloseTo(at, 1);
    }
  });
  it('いちばん左の粒は、いつも壁の右にある。壁との間は、空気の縮みと伸びで変わり、鳴り終わりには、たたく前に戻る', () => {
    const { run } = CLOSED;
    const times = grainTimesOf(run, pipeOf(CLOSED));
    const gapAt = (at: number): number => {
      const shape = shapeOf(stateOf(run, at), 0);
      return grainsOf(shape, times, true)[0]! - (shape.total[0]! * times) / pipeOf(CLOSED).length;
    };
    const gaps = range(0, 3 * run.roundTrip).map(gapAt);
    expect([Math.min(...gaps).toFixed(4), Math.max(...gaps).toFixed(4)]).toEqual(['0.0026', '0.0058']); // 止まっているときは 0.0042
    expect(Math.abs(gapAt(run.end) - gapAt(0))).toBeLessThan(1e-5);
    // 図の粒も、その場所にある
    showPair({ after: CLOSED, look: {}, tick: 500 });
    const [left, right] = pipeSpan();
    const drawn = Number(/^M([\d.]+)/.exec(parts('grains')[0]!.getAttribute('d')!)![1]);
    expect(Math.abs(drawn - wallAt() - gapAt(500) * (right - left))).toBeLessThan(0.1);
  });
  it('音圧の色は、壁の左には塗らない。壁の右には塗る', () => {
    showPair({ after: CLOSED, look: {} });
    let painted = 0;
    for (const at of [10, 20, CLOSED.run.tapEnd, CLOSED.run.roundTrip, CLOSED.run.roundTrip + 12, 2 * CLOSED.run.roundTrip + 5]) {
      seek(at);
      const edges = [...parts('high'), ...parts('low')].flatMap((each) => [...each.getAttribute('d')!.matchAll(/[MH]([\d.]+)/g)].map((found) => Number(found[1])));
      expect(Math.min(...edges)).toBeGreaterThanOrEqual(wallAt() - 0.051);
      if (Math.min(...edges) < wallAt() + 1) painted += 1;
    }
    expect(painted).toBeGreaterThan(2); // 波が閉じた端にいるときは、壁のすぐ右から塗る
  });
  it('重ねた倍音の形・節・腹は、壁と同じだけ右へ寄る。閉じた端の節は、壁の場所（P32）', () => {
    showPair({ after: CLOSED, look: { overtone: 3 }, tick: 2 * CLOSED.run.roundTrip + 9 });
    const [left, right] = pipeSpan();
    const across = (right - left) / pipeOf(CLOSED).length;
    const { nodes, antinodes, positions, shape } = harmonicShapeOf(handle.player.state, 0, 3)!;
    const push = wallAt() - left;
    expect(push).toBeGreaterThan(10);
    const placed = (kind: string): number[] => parts(kind).map((each) => Number(each.getAttribute('cx')));
    for (const [kind, places] of [['node', nodes], ['antinode', antinodes]] as const) {
      expect(placed(kind)).toHaveLength(places.length);
      placed(kind).forEach((cx, i) => expect(cx).toBeCloseTo(left + places[i]! * across + push, 1));
    }
    expect(placed('node')[0]).toBeCloseTo(wallAt(), 6);
    expect(placed('antinode').at(-1)! - right).toBeCloseTo(push, 1); // 開いた端の腹は、管の端より外
    const line = parts('overtone')[0]!.getAttribute('d')!.split(/[ML]/).filter(Boolean).map((point) => Number(point.split(' ')[0]));
    expect([line[0]! - left, line.at(-1)! - right].map((gap) => Math.abs(gap - push) < 0.1)).toEqual([true, true]);
    // その倍音だけの変位は、節で 0。全部を足した粒は、そこでも動く
    const at = (values: ArrayLike<number>, place: number): number => values[positions.findIndex((position) => position >= place - 1e-9)]!;
    for (const node of nodes) expect(Math.abs(at(shape, node))).toBeLessThan(peakOf(shape) * 0.02);
    const inner = range(CLOSED.run.tapEnd, 2 * CLOSED.run.roundTrip).map((each) => at(shapeOf(stateOf(CLOSED.run, each), 0).total, nodes[1]!));
    expect(Math.max(...inner) - Math.min(...inner)).toBeGreaterThan(80e-6);
  });
  it('開管では、壁も無く、印も寄せない', () => {
    showPair({ after: OPEN, look: { overtone: 2 }, tick: 2 * OPEN.run.roundTrip + 9 });
    const [left, right] = pipeSpan();
    const { nodes, antinodes } = harmonicShapeOf(handle.player.state, 0, 2)!;
    expect(parts('closed-end')).toHaveLength(0);
    for (const [kind, places] of [['node', nodes], ['antinode', antinodes]] as const) parts(kind).forEach((each, i) => expect(Number(each.getAttribute('cx'))).toBeCloseTo(left + (places[i]! * (right - left)) / pipeOf(OPEN).length, 1));
    expect(note()).toContain('粒の動きは 600 倍に大きく描いています。');
    expect(note()).not.toContain('閉じた端');
  });
  it('小さい図でも動く。倍率の文は、閉管だけが「閉じた端」も書く', () => {
    showPair({ after: CLOSED, tick: 1000, look: { figure: 'wave' } });
    const small = figure('閉管の断面と音圧');
    const [, left] = /^M([\d.]+)/.exec(small.querySelector('[data-part=wall]')!.getAttribute('d')!)!.map(Number);
    const [, wall] = /^M([\d.]+)/.exec(small.querySelector('[data-part=closed-end]')!.getAttribute('d')!)!.map(Number);
    expect(wall! - left!).toBeGreaterThan(10);
  });
});

describe('重なりの字（UI-04、P28・P35）', () => {
  const WORDS = '2 つの波が、重なっています';
  const told = (): string[] => parts('overlap').map(({ textContent }) => textContent);
  /** 字の箱（ピクセル）に、線の点が入っていないか */
  function expectClear(): void {
    for (const label of parts('overlap')) {
      const [x, y] = [Number(label.getAttribute('x')), Number(label.getAttribute('y'))];
      const owner = label.closest('[data-part=string]') ?? label.closest('svg')!;
      const points = [...owner.querySelectorAll('[data-line]')].flatMap((line) => line.getAttribute('d')!.split(/[ML]/).filter(Boolean).map((point) => point.split(' ').map(Number)));
      expect(points.length).toBeGreaterThan(100);
      expect(points.filter(([px, py]) => px! >= x && px! <= x + 13 * 12.5 && py! > y - 12.5 && py! < y + 3)).toEqual([]);
    }
  }
  const stepsTo = (run: Run, count: number): number => range(0, count).reduce((at) => nextMark(run, at, 'eighth'), 0);

  it('標準の弦では、鳴り始めと、1/8 の `Step` の 8 回めに書く。ほかの回では書かない。字は、形の無い側', () => {
    show();
    expect(told()).toEqual([WORDS]);
    expectClear();
    for (let step = 1; step <= 16; step++) {
      press('Step ▶');
      expect(told()).toEqual([]); // 途中を見せている間は、書かない（P35）。押した直後は、まだ前の形なので、9 回めは重なったまま
      settle();
      expect(told()).toEqual(step % 8 === 0 ? [WORDS] : []);
      expectClear();
    }
    expect(note()).not.toContain('重なって'); // 図の下の説明には、足さない
  });
  it('選んだ倍音の破線は、字の所にも来る。字は、地の色で縁取り、破線より後に描くので、読める（1bB-02）', () => {
    show();
    const crossed = ['1', '2', '3', '4', '5'].filter((n) => {
      press(n);
      const [[label], [line]] = [parts('overlap'), parts('overtone')];
      expect([label!.textContent, label!.getAttribute('stroke'), label!.getAttribute('stroke-width'), label!.getAttribute('paint-order')]).toEqual([WORDS, 'var(--color-panel)', '4', 'stroke']);
      expect(line!.compareDocumentPosition(label!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      const [x, y] = [Number(label!.getAttribute('x')), Number(label!.getAttribute('y'))];
      const points = line!.getAttribute('d')!.split(/[ML]/).filter(Boolean).map((point) => point.split(' ').map(Number));
      return points.some(([px, py]) => px! >= x && px! <= x + 13 * 12.5 && py! > y - 12.5 && py! < y + 3);
    });
    expect(crossed.length).toBeGreaterThan(0); // 重ならない場所に書いているのではない
  });
  it('動いている間は書かない。止めた所で重なっていれば書く。倍音や波形を大きく見ると出ない', async () => {
    show();
    press('▶ 弾く');
    expect(told()).toEqual([]); // 鳴り始めの、重なった形のまま
    await hear();
    for (let count = 0; count < 30; count++) {
      frame(16);
      expect(told()).toEqual([]);
    }
    press('⏸ Pause');
    slide('時刻', 5 * STRING.run.roundTrip);
    expect([tick(), told()]).toEqual([5 * STRING.run.roundTrip, [WORDS]]);
    press('倍音');
    expect(document.querySelectorAll('[data-part=overlap]')).toHaveLength(0); // 小さい図は、足し算の線だけ
  });
  it('閉管では、負の波が閉じた端に来て、曲線が下へ出るときは上に、正の波なら下に書く。線とは重ならない', () => {
    const source = make(pipe({ length: 0.34, temperature: 9, decay: null, left: 'closed' }));
    const middles: number[] = [];
    for (const [step, side] of [[18, 'below'], [34, 'above']] as const) {
      showPair({ after: source, look: {}, tick: stepsTo(source.run, step) });
      expect(overlapOf(pressureOf(handle.player.state, 0)!, 1)).toBe(side);
      expect(told()).toEqual([WORDS]);
      expectClear();
      middles.push(Number(parts('overlap')[0]!.getAttribute('y')));
      act(() => handle.act((player) => player.step()));
      expect([handle.player.motion, handle.player.shown.tick, told()]).toEqual(['step', stepsTo(source.run, step), []]); // 途中は、重なった形でも書かない（P35）
      document.body.innerHTML = '';
    }
    expect(middles[1]! - middles[0]!).toBeGreaterThan(20);
  });
  it('標準の閉管の、たたく前と、初めの 40 回では書かない。書く・書かないは、図の高さで決まる', () => {
    showPair({ after: CLOSED, look: {} });
    expect(told()).toEqual([]);
    for (let at = 0, step = 1; step <= 40; step++) {
      seek((at = nextMark(CLOSED.run, at, 'eighth')));
      expect(told()).toEqual([]);
    }
    // 480×360 では、曲線の高さが 1280×720 と違う。図の高さから求めた答えと、同じ
    const pixels = (360 - (116 + 12.5 * 1.6)) / 2 / (pressureReach(CLOSED.run, pipeOf(CLOSED)) * 1.12);
    const found = range(780, 30, 1).map((step) => {
      const at = stepsTo(CLOSED.run, step);
      seek(at);
      expect(told().length > 0).toBe(overlapOf(pressureOf(stateOf(CLOSED.run, at), 0)!, pixels) !== null);
      return told().length;
    });
    expect(new Set(found)).toEqual(new Set([0, 1]));
  });
  it('開管では書かない', () => {
    showPair({ after: OPEN, look: {} });
    for (const at of range(0, 60, 7)) {
      seek(at);
      expect(told()).toEqual([]);
    }
  });
  it('弦が 2 本なら、重なっている段にだけ書く。0.4 秒では、440 Hz の側だけ', () => {
    const beats = sourceOf(SAMPLES['beats-1']);
    showPair({ after: beats, look: {} });
    expect(told()).toEqual([WORDS, WORDS]);
    expectClear();
    seek(Math.round(0.4 / beats.run.tickSeconds));
    expect(parts('string').map((each) => each.querySelectorAll('[data-part=overlap]').length)).toEqual([1, 0]);
    expectClear();
  });
});
