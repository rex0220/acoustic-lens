import { act, render, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { harmonicsOf, stretchOf, tickAt } from '../../src/engine';
import { isSilent } from '../../src/explain';
import { SAMPLES } from '../../src/samples';
import { FIRST_LOOK, type Look } from '../../src/share/look';
import { TEXTS } from '../../src/text';
import { fixed, hertz, metresPerSecond, shiftText } from '../../src/text/format';
import { type PlayerHandle, usePlayer } from '../../src/ui/hooks/use-player';
import type { Side } from '../../src/ui/model/rebuild';
import { type Source, sourceOf } from '../../src/ui/model/source';
import { multiplesOf, shiftsOf } from '../../src/ui/model/spread';
import { widthOf } from '../../src/ui/panels/chart';
import { FigurePanel, MiniFigures } from '../../src/ui/panels/Figures';
import { MetersPanel } from '../../src/ui/panels/MetersPanel';
import { ValuesPanel } from '../../src/ui/panels/ValuesPanel';
import { blown, instrument, type Json, pipe, range, stateOf, string, wire } from '../helpers';
import { choose, hear, large, lines, meter, note, parts, pass, press, region, show } from './page';

// 硬い弦の図と値（UI-06〜09・11・14、AD-34。設計書 8.7）。図の大きさは、測れないときの 480×360。

const make = (...bodies: Json[]): Source => sourceOf(instrument(bodies));
const [THICK, STIFF, LONG, SHORT] = (['thick-string-1', 'stiff-string-1', 'stiff-long-1', 'stiff-short-1'] as const).map((id) => sourceOf(SAMPLES[id], id)) as [Source, Source, Source, Source];
const STRING = sourceOf(SAMPLES['string-1']);
const WILD = make(wire({ diameter: 1.2, length: 0.2, tension: 20 }));
const NUMBERS = range(1, 12);

interface Shown {
  readonly before?: Source;
  readonly after: Source;
  readonly side?: Side;
  readonly tick?: number;
  readonly figure?: Look['figure'];
  readonly tab?: 'values' | 'compare';
  readonly text?: (typeof TEXTS)['ja'];
}
let handle: PlayerHandle;
function showPair({ before, after, side = 'after', tick: at = 0, figure = 'bars', tab = 'compare', text = TEXTS.ja }: Shown): void {
  const Pair = () => {
    handle = usePlayer(() => after, (player) => player.open(after, before ?? null, { side, tick: at }));
    const all = { ...FIRST_LOOK, figure };
    return (
      <>
        <FigurePanel handle={handle} look={all} onLook={() => {}} text={text} />
        <MiniFigures handle={handle} look={all} text={text} />
        <MetersPanel player={handle.player} text={text} />
        <ValuesPanel handle={handle} tab={tab} onTab={() => {}} drafts={{ draftOf: () => undefined, write: () => {}, clear: () => {} }} text={text} />
      </>
    );
  };
  document.body.innerHTML = '';
  render(<Pair />);
}
const seek = (to: number): void => act(() => handle.act((player) => player.seek(to)));

/** 大きい図の、横の目盛り。`names` は左の字の幅で、いちばん長い「−50」か「倍音」か「ずれ」 */
const [WIDTH, HEIGHT, FONT] = [480, 360, 12];
function rulerFor(slots: number, names = 32): (x: number) => number {
  const each = (WIDTH - 2 - names) / slots;
  return (x) => (x - names) / each + 0.5;
}
/** 棒や枠線の、横の左の端・真ん中・右の端と、上の端（ピクセル） */
function boxOf(bar: Element): { readonly left: number; readonly middle: number; readonly right: number; readonly top: number } {
  const [, from, top, round, wide] = /^M([\d.]+) [\d.]+V([\d.]+)q0 \S+ ([\d.]+) \S+h([\d.]+)/.exec(bar.getAttribute('d')!)!.map(Number) as [number, number, number, number, number];
  return { left: from, middle: from + round + wide / 2, right: from + 2 * round + wide, top: top - round };
}
const numberOf = (element: Element): number => Number(element.closest('[data-harmonic]')!.getAttribute('data-harmonic'));
const svg = (): Element => large('倍音').querySelector('svg[role=img]')!;
const filled = (): Element[] => [...svg().querySelectorAll('[data-bar]')];
const levelsOf = (source: Source, at: number) => harmonicsOf(stateOf(source.run, at)).bodies[0]!.levels;
const sounding = (source: Source, at: number): number[] => NUMBERS.filter((n) => !isSilent(levelsOf(source, at)[n - 1]!));
const textsOf = (part: string): [number, string][] => parts(part).map((each) => [numberOf(each), each.textContent]);
const titles = (): string[] => [...svg().querySelectorAll('[data-zone] title')].map(({ textContent }) => textContent);

describe('倍音の図: 棒を、本当の高さの所に置く（UI-08、P72、AD-34）', () => {
  it.each([['「硬い弦」の後', THICK, STIFF, 'after'], ['「硬い弦」の前', THICK, STIFF, 'before'], ['「長い弦と短い弦」の後', LONG, SHORT, 'after'], ['「長い弦と短い弦」の前', LONG, SHORT, 'before']] as const)('%s: 塗った棒も枠線も、基音の何倍かの所。鳴っている倍音が全部あり、点線は整数倍の所', (_, before, after, side) => {
    showPair({ before, after, side });
    const [own, its] = side === 'after' ? [after, before] : [before, after];
    const slots = Math.max(...[own, its].map(({ run }) => multiplesOf(run)[11]!), 12);
    const multipleAt = rulerFor(slots);
    for (const at of [0, 300]) {
      seek(at);
      const other = tickAt(its.run, handle.player.shown.seconds);
      expect(filled().map(numberOf)).toEqual(sounding(own, at));
      expect(parts('outline').map(numberOf)).toEqual(sounding(its, other));
      for (const [bars, source, tick] of [[filled(), own, at], [parts('outline'), its, other]] as const) for (const bar of bars) {
        const { middle, top } = boxOf(bar);
        expect(multipleAt(middle)).toBeCloseTo(multiplesOf(source.run)[numberOf(bar) - 1]!, 1);
        const level = levelsOf(source, tick)[numberOf(bar) - 1]!;
        if (level > -49) expect(((top - 24) / (HEIGHT - FONT * 4.55 - 24)) * -50).toBeCloseTo(level, 1);
      }
    }
    const marks = [...parts('multiples')[0]!.getAttribute('d')!.matchAll(/M([\d.]+) /g)].map(([, x]) => multipleAt(Number(x)));
    expect(marks.map((mark) => Math.round(mark))).toEqual(range(1, Math.floor(slots)));
    for (const mark of marks) expect(mark).toBeCloseTo(Math.round(mark), 1);
  });
  it('「硬い弦」では、12 倍音が、点線から 2 倍ぶんより大きく離れ、硬さの無い枠線は、点線の上', () => {
    showPair({ before: THICK, after: STIFF });
    const multipleAt = rulerFor(multiplesOf(STIFF.run)[11]!);
    const last = filled().at(-1)!;
    expect([numberOf(last), multipleAt(boxOf(last).middle) > 14]).toEqual([12, true]);
    for (const bar of parts('outline')) expect(multipleAt(boxOf(bar).middle)).toBeCloseTo(numberOf(bar), 1);
  });
  it('棒の下に、番号・周波数・ずれを書く。字は、どれも重ならず、図からはみ出さない', () => {
    for (const [before, after, side] of [[THICK, STIFF, 'after'], [THICK, STIFF, 'before'], [LONG, SHORT, 'after'], [THICK, WILD, 'after'], [THICK, WILD, 'before'], [undefined, make(wire({ diameter: 0.4 })), 'after']] as const) {
      showPair({ ...(before ? { before } : {}), after, side });
      const own = side === 'after' ? after : before!;
      const { frequencies } = harmonicsOf(stateOf(own.run, 0)).bodies[0]!;
      const shifts = shiftsOf(own)!;
      expect(textsOf('number').map(([n, written]) => written === String(n))).not.toContain(false);
      for (const [n, written] of textsOf('frequency')) expect(written).toBe(fixed(frequencies[n - 1]!, 0));
      for (const [n, written] of textsOf('shift')) expect(written).toBe(shiftText(shifts[n - 1]!));
      expect(textsOf('shift').map(([n]) => n)).toEqual(textsOf('frequency').map(([n]) => n)); // 2 つの行は、そろえて間引く
      expect(textsOf('shift').length).toBeGreaterThan(3);
      for (const part of ['number', 'frequency', 'shift']) {
        let end = -Infinity;
        for (const each of parts(part)) {
          const [x, half] = [Number(each.getAttribute('x')), widthOf(each.textContent, FONT) / 2];
          expect(x - half).toBeGreaterThan(end);
          end = x + half;
          expect(end).toBeLessThanOrEqual(WIDTH);
        }
      }
      expect(svg().textContent).toContain('Hzずれ');
    }
  });
  it('24 倍より高い倍音は、図に無く、図の下に書く。2 つの側があれば、どちらの側かも', () => {
    const inside = NUMBERS.filter((n) => multiplesOf(WILD.run)[n - 1]! <= 24);
    showPair({ after: WILD });
    expect(filled().map(numberOf)).toEqual(inside);
    expect(inside).toEqual(range(1, 7));
    expect(note()).toContain('横は、基音の何倍かです。点線が、ちょうど整数倍の所です。ずれの単位は、セントです。 8〜12 倍音は、図の右の外です。');
    // 図の右の外の倍音は、小さくないので、「棒の無い所は小さい」と、そのままは書かない（3D-03）
    expect(range(8, 5).filter((n) => !isSilent(levelsOf(WILD, 0)[n - 1]!))).toHaveLength(5);
    expect(note()).toContain(' 図の中で棒の無い所は、−50 dB より小さい倍音です。');
    showPair({ before: THICK, after: WILD });
    expect(note()).toContain('「後」の 8〜12 倍音は、図の右の外です。');
    expect(note()).not.toContain('「前」の');
    expect(note()).toContain(' 図の中で棒や枠線の無い所は、−50 dB より小さい倍音です。');
    expect(parts('outline').map(numberOf)).toEqual(NUMBERS); // 硬さの無い側は、全部入る
    showPair({ before: WILD, after: THICK });
    expect([filled().map(numberOf), parts('outline').map(numberOf)]).toEqual([NUMBERS, inside]);
    expect([note().includes('「前」の 8〜12 倍音は、図の右の外です。'), note().includes('「後」の')]).toEqual([true, false]);
    expect(note()).toContain(' 図の中で棒や枠線の無い所は、'); // 外に出るのが、重ねた側だけでも
    showPair({ before: WILD, after: SHORT });
    expect([note().includes('「前」の 8〜12 倍音は'), note().includes('「後」の')]).toEqual([true, false]);
    showPair({ before: THICK, after: STIFF });
    expect(note()).not.toContain('図の右の外');
    expect(note()).toContain(' 棒や枠線の無い所は、−50 dB より小さい倍音です。');
    const written = (): string => document.querySelector('.figure-note')!.textContent;
    showPair({ before: THICK, after: WILD, text: TEXTS.en });
    expect(written()).toContain('Off the right edge in “after”: no. 8–12.');
    expect(written()).toContain(' No bar or outline in the figure: below −50 dB.');
    showPair({ after: WILD, text: TEXTS.en });
    expect(written()).toContain(' Where there is no bar in the figure, the harmonic is below −50 dB.');
    showPair({ after: STIFF, text: TEXTS.en });
    expect(written()).toContain(' Where there is no bar, the harmonic is below −50 dB.');
  });
  it('横が番号でなくなるので、「同じ番号でも」とは書かない。ほかの説明は、いままでどおり', () => {
    showPair({ before: LONG, after: SHORT });
    expect(note()).toBe(`枠線は、前（基音 ${hertz(LONG.run.bodies[0]!.fundamental)}）横は、基音の何倍かです。点線が、ちょうど整数倍の所です。ずれの単位は、セントです。 どちらも、いちばん強い倍音が 0 dB です。音の大きさの差は出ません。 いまの波の成分です。 この先は、高い倍音ほど早く減ります。 棒や枠線の無い所は、−50 dB より小さい倍音です。`);
    expect(LONG.run.bodies[0]!.fundamental).not.toBe(SHORT.run.bodies[0]!.fundamental);
  });
  it('棒に重ねると出る説明は、指した所のもの。番号の違う枠線も、そこにあれば並べる（3B-03）', () => {
    showPair({ before: THICK, after: STIFF });
    const told = (source: Source, n: number): string => `${n} 倍音: ${hertz(harmonicsOf(stateOf(source.run, 0)).bodies[0]!.frequencies[n - 1]!)}、${fixed(levelsOf(source, 0)[n - 1]!, 1)} dB、ずれ ${shiftText(shiftsOf(source)![n - 1]!)} セント`;
    expect(titles()).toHaveLength(12);
    expect(titles()[0]).toBe(`${told(STIFF, 1)}\n前の ${told(THICK, 1)}`);
    expect(titles()[8]).toBe([told(STIFF, 9), ...range(9, 3).map((n) => `前の ${told(THICK, n)}`)].join('\n'));
    expect(titles()[9]).toBe([told(STIFF, 10), ...range(11, 2).map((n) => `前の ${told(THICK, n)}`)].join('\n'));
    expect(titles()[10]).toBe(`${told(STIFF, 11)}\n前の ${told(THICK, 12)}`);
    expect(titles()[11]).toBe(told(STIFF, 12)); // そばに枠線が無い
    // 範囲は、図の左の端から右の端まで、すき間なく続く。どの棒も、自分の範囲の中にある
    const zones = [...svg().querySelectorAll('[data-zone]')].map((zone) => [Number(zone.getAttribute('data-zone')), ...['x', 'width'].map((name) => Number(zone.querySelector('rect')!.getAttribute(name)))] as [number, number, number]);
    zones.slice(1).forEach(([, x], i) => expect(x).toBeCloseTo(zones[i]![1] + zones[i]![2], 6));
    expect([zones[0]![1], zones.at(-1)![1] + zones.at(-1)![2]].map(Math.round)).toEqual([32, WIDTH - 2]);
    for (const bar of filled()) {
      const [, x, width] = zones.find(([n]) => n === numberOf(bar))!;
      expect(boxOf(bar).middle > x && boxOf(bar).middle < x + width).toBe(true);
    }
    // 枠線の、左の端・真ん中・右の端の、どこを指しても、その枠線の説明が出る（3D-01）。離れた所では出ない
    for (const [before, after, side] of [[THICK, STIFF, 'after'], [THICK, STIFF, 'before'], [LONG, SHORT, 'after'], [LONG, SHORT, 'before']] as const) {
      showPair({ before, after, side });
      const shown = [...svg().querySelectorAll('[data-zone]')].map((zone) => ({ title: zone.querySelector('title')!.textContent, from: Number(zone.querySelector('rect')!.getAttribute('x')), width: Number(zone.querySelector('rect')!.getAttribute('width')) }));
      const word = side === 'after' ? '前' : '後';
      for (const outline of parts('outline')) {
        const { left, right } = boxOf(outline);
        const named = shown.filter(({ title }) => title.includes(`\n${word}の ${numberOf(outline)} 倍音: `));
        // 図の字は 0.1 ピクセルに丸めてあるので、その分は、どちらでもよい
        for (const { from, width } of named) expect(right + 0.2 > from && left - 0.2 < from + width).toBe(true);
        for (const x of [left + 0.2, (left + right) / 2, right - 0.2]) expect(named.some(({ from, width }) => from <= x && x <= from + width), `${word}の ${numberOf(outline)} 倍音の ${x}`).toBe(true);
      }
      expect(Math.max(...shown.map(({ title }) => title.split('\n').length))).toBeLessThanOrEqual(4); // 塗った棒と、枠線 3 本まで
    }
    // 範囲は、いちばん上にある
    expect(svg().lastElementChild!.hasAttribute('data-zone')).toBe(true);
  });
  it('「ほぼ 0」の倍音は、本当の場所に書き、塗った棒は無い。ほかの倍音は残る（TST-02）', () => {
    const middle = make(wire({ pluck: { at: 50, height: 3 } }));
    showPair({ after: middle });
    const EVEN = range(2, 6, 2);
    expect([filled().map(numberOf), textsOf('silent').map(([n]) => n)]).toEqual([range(1, 6, 2), EVEN]);
    const multipleAt = rulerFor(multiplesOf(middle.run)[11]!);
    for (const text of parts('silent')) {
      expect(multipleAt(Number(text.getAttribute('x')))).toBeCloseTo(multiplesOf(middle.run)[numberOf(text) - 1]!, 6);
      expect(['ほぼ 0', '0']).toContain(text.textContent);
    }
    expect(titles()[1]).toMatch(/^2 倍音: .*、ほぼ 0、ずれ \+/);
  });
  it('小さい図にも、同じ所に棒と枠線を置く。字は番号だけ', () => {
    showPair({ before: THICK, after: STIFF, figure: 'body' });
    const small = [...document.querySelectorAll('.minis svg')].at(-1)!;
    const slots = multiplesOf(STIFF.run)[11]!;
    const multipleAt = rulerFor(slots, 2);
    for (const [selector, source] of [['[data-bar]', STIFF], ['[data-part=outline]', THICK]] as const) {
      const found = [...small.querySelectorAll(selector)];
      expect(found.map(numberOf)).toEqual(NUMBERS);
      for (const bar of found) expect(multipleAt(boxOf(bar).middle)).toBeCloseTo(multiplesOf(source.run)[numberOf(bar) - 1]!, 1);
    }
    expect(small.querySelectorAll('[data-part=multiples]')).toHaveLength(1);
    expect([...small.querySelectorAll('text')].map(({ textContent }) => textContent)).toEqual(NUMBERS.map(String));
  });
});

/** 図の大きさを測れる機械のふり。ブラウザーと同じく、置いた後に 1 回知らせる */
function measureAs(width: number, height: number): void {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly tell: () => void) {}
    observe(): void { this.tell(); }
    disconnect(): void {}
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, height));
}
describe('低い図（8.7）', () => {
  /** 左に書く、行の名前 */
  const names = (): string[] => [...svg().querySelectorAll('text')].filter((text) => !text.closest('[data-harmonic]')).map(({ textContent }) => textContent);
  const rows = (): number[] => ['number', 'frequency', 'shift'].map((part) => parts(part).length);
  const placeOf = (part: string): number => Number(parts(part)[0]!.getAttribute('y'));
  it('硬い弦があり、3 行を書くと棒が低くなりすぎる図では、周波数の行だけを省き、番号とずれは残す', () => {
    measureAs(400, 120);
    showPair({ before: THICK, after: STIFF });
    const tall = rows();
    expect(tall.every((count) => count > 3)).toBe(true);
    expect([svg().getAttribute('viewBox'), names().slice(-3)]).toEqual(['0 0 400 120', ['倍音', 'Hz', 'ずれ']]);
    const spared = placeOf('frequency');
    measureAs(400, 110);
    showPair({ before: THICK, after: STIFF });
    const low = rows();
    expect([low[0]! > 3, low[1], low[2]! > 3, names().slice(-2)]).toEqual([true, 0, true, ['倍音', 'ずれ']]);
    // ずれは、空いた行に上がり、左の名前と並ぶ
    const shift = [...svg().querySelectorAll('text')].find(({ textContent }) => textContent === 'ずれ')!;
    expect(Number(shift.getAttribute('y'))).toBe(placeOf('shift'));
    expect(120 - spared).toBeCloseTo(110 - placeOf('shift') + FONT * 1.25, 6);
    expect(110 - placeOf('shift')).toBeGreaterThan(0);
    for (const text of parts('shift')) expect(text.textContent).toBe(shiftText(shiftsOf(STIFF)![numberOf(text) - 1]!));
    expect(filled().map(numberOf)).toEqual(NUMBERS); // 棒は、全部残る
    expect(titles()[7]).toContain(`${hertz(harmonicsOf(stateOf(STIFF.run, 0)).bodies[0]!.frequencies[7]!)}、`); // 周波数は、棒に重ねれば読める
  });
  it('狭い図で、「0」の 1 文字も入らなければ、「ほぼ 0」を番号と同じように間引く。入る幅なら、消えた倍音のすべてに書く', () => {
    for (const [width, isThinned] of [[400, false], [130, true]] as const) {
      measureAs(width, 300);
      showPair({ before: THICK, after: STIFF, tick: STIFF.run.end });
      const gone = NUMBERS.filter((n) => !sounding(STIFF, STIFF.run.end).includes(n));
      const [written, numbers] = [textsOf('silent').map(([n]) => n), textsOf('number').map(([n]) => n)];
      expect([gone.length > 8, written.length === gone.length]).toEqual([true, !isThinned]);
      if (isThinned) expect(written).toEqual(gone.filter((n) => numbers.includes(n)));
      const places = parts('silent').map((each) => Number(each.getAttribute('x')));
      places.slice(1).forEach((x, i) => expect(x - places[i]!).toBeGreaterThan(widthOf('0', FONT)));
      expect(written.length).toBeGreaterThan(2);
    }
  });
  it('硬い弦が無ければ、低い図でも、いままでどおり、番号と周波数を書く', () => {
    measureAs(400, 110);
    showPair({ before: STRING, after: THICK });
    expect([names().slice(-2), svg().querySelectorAll('text').length > 12]).toEqual([['倍音', 'Hz'], true]);
  });
});

describe('硬い弦と、ほかのもの（UI-08）', () => {
  it('管の棒は、番号の所に置き、ずれは「—」。2 倍音で鳴っている吹く管も', () => {
    for (const json of [pipe({ left: 'closed' }), blown(500)]) {
      const after = make(json);
      showPair({ before: STIFF, after, tick: 3000 });
      const multipleAt = rulerFor(multiplesOf(STIFF.run)[11]!);
      expect(filled().length).toBeGreaterThan(2);
      for (const bar of filled()) expect(multipleAt(boxOf(bar).middle)).toBeCloseTo(numberOf(bar), 1);
      expect(new Set(textsOf('shift').map(([, written]) => written))).toEqual(new Set(['—']));
      expect(titles()[0]!.split('\n').map((line) => line.includes('ずれ'))).toEqual([false, true]); // 管の側には、ずれを書かない
      for (const bar of parts('outline')) expect(multipleAt(boxOf(bar).middle)).toBeCloseTo(multiplesOf(STIFF.run)[numberOf(bar) - 1]!, 1);
      expect(parts('outline').length).toBeGreaterThan(2);
    }
  });
  it('13 倍音以上で鳴っている管は、「図の右の外」でなく「描いていません」と書く。横が 12 倍より広いので', () => {
    const high = make(blown(500, { length: 1.5, left: 'closed', decay: 4 }));
    showPair({ before: STIFF, after: high });
    const told = document.querySelector('.figure-note')!.textContent;
    expect(told).toMatch(/鳴っている 1\d 倍音（[\d,]+ Hz）は、描いていません。/);
    expect(told).not.toContain('図の右の外');
    showPair({ before: make(string()), after: high });
    expect(document.querySelector('.figure-note')!.textContent).toMatch(/鳴っている 1\d 倍音（[\d,]+ Hz）は、図の右の外です。/);
  });
  it('重ねる相手が鳴り終わっても、横の目盛りは変えない', () => {
    const before = make(wire({ decay: 1 }));
    const after = make(wire({ stiffness: null, decay: 10 }));
    showPair({ before, after });
    const places = (): string[] => [...svg().querySelectorAll('[data-zone] rect, [data-part=multiples]')].map((each) => `${each.getAttribute('x') ?? each.getAttribute('d')}`);
    seek(tickAt(after.run, before.run.end * before.run.tickSeconds * 0.5));
    const [first, many] = [places(), parts('outline').length];
    seek(tickAt(after.run, before.run.end * before.run.tickSeconds + 0.1));
    expect([many > 0, parts('outline').length]).toEqual([true, 0]);
    expect(places()).toEqual(first);
    expect(note()).toContain('前は、もう鳴り終わっているので、重ねていません。 横は、基音の何倍かです。');
    expect(filled().length).toBeGreaterThan(0);
  });
  it('弦 2 本の側を見ているときは、いままでの図。硬い弦の側を見ているときは、重ねずに、新しい図', () => {
    const pair = make(string(), string({ tension: 90 }));
    showPair({ before: STIFF, after: pair });
    expect([parts('multiples').length, parts('shift').length, filled().length, note().includes('何倍か')]).toEqual([0, 0, 24, false]);
    showPair({ before: pair, after: STIFF });
    expect([parts('multiples').length, parts('outline').length, filled().length, note().startsWith('横は、基音の何倍かです。')]).toEqual([1, 0, 12, true]);
  });
  it('硬い弦が無ければ、点線も、ずれも出さない', () => {
    for (const [before, after] of [[STRING, THICK], [STRING, make(pipe())]] as const) {
      showPair({ before, after });
      expect([parts('multiples').length, parts('shift').length, svg().querySelectorAll('[data-zone]').length, note().includes('何倍か')]).toEqual([0, 0, 0, false]);
      expect(region('詳しい値').textContent).not.toContain('ずれ（');
    }
  });
});

describe('計測・値・前と後（UI-09・11・14）', () => {
  it('波の速さは、硬い弦のときだけ、1 倍音のものと書く', () => {
    showPair({ before: THICK, after: STIFF });
    expect(meter('波の速さ（1 倍音）')).toBe(metresPerSecond(stretchOf(STIFF.run)!.speeds[0]!));
    showPair({ before: THICK, after: STIFF, side: 'before' });
    expect(meter('波の速さ')).toBe(metresPerSecond(THICK.run.bodies[0]!.waveSpeed));
    expect(stretchOf(STIFF.run)!.speeds[0]!).toBeGreaterThan(THICK.run.bodies[0]!.waveSpeed);
  });
  it('値の欄の、倍音の行に、ずれと波の速さを足す。高い倍音ほど速い', () => {
    showPair({ after: STIFF, tab: 'values' });
    const rows = [...region('詳しい値').querySelectorAll('[data-part=stretch]')].map(({ parentElement, textContent }) => `${parentElement!.querySelector('dt')!.textContent} ${textContent}`);
    const { cents, speeds } = stretchOf(STIFF.run)!;
    expect(rows).toEqual(range(0, 8).map((i) => `${i === 0 ? '1 倍音（基音）' : `${i + 1} 倍音`} ずれ ${shiftText(cents[i]!)} セント${metresPerSecond(speeds[i]!)}`));
    expect(speeds.every((speed, i) => i === 0 || speed > speeds[i - 1]!)).toBe(true);
    expect(region('詳しい値').textContent).toContain('ずれは、基音の整数倍からの高さの違いです。その右は、その倍音の波の速さです。');
    showPair({ before: STIFF, after: THICK, tab: 'values' });
    expect([region('詳しい値').querySelectorAll('[data-part=stretch]').length, region('詳しい値').textContent.includes('ずれ')]).toEqual([0, false]);
  });
  const shiftsIn = (): string[][] => [...region('詳しい値').querySelectorAll('[data-part=shifts] tr')].slice(1).map((row) => [...row.children].map(({ textContent }) => textContent));
  it('前と後の表に、1〜12 倍音のずれを足す。硬さの無い弦の側は 0、管の側は「—」', () => {
    const wanted = (source: Source) => shiftsOf(source)!.map(shiftText);
    for (const [before, after, old, now] of [[THICK, STIFF, NUMBERS.map(() => '0'), wanted(STIFF)], [LONG, SHORT, wanted(LONG), wanted(SHORT)], [STIFF, make(pipe()), wanted(STIFF), NUMBERS.map(() => '—')], [make(string(), string({ tension: 90 })), STIFF, NUMBERS.map(() => '0'), wanted(STIFF)]] as const) {
      showPair({ before, after });
      expect(shiftsIn()).toEqual(NUMBERS.map((n, i) => [`${n} 倍音`, old[i], now[i]]));
      expect(within(region('詳しい値')).getByText('整数倍からのずれ（セント）')).toBeTruthy();
      // 大きさの行も、残っている
      expect(within(region('詳しい値')).getAllByRole('rowheader', { name: '12 倍音' })).toHaveLength(2);
    }
    expect(wanted(SHORT)[7]).toBe('+289'); // 見どころに書いた値
    showPair({ before: STRING, after: THICK });
    expect(shiftsIn()).toEqual([]);
  });
});

describe('波形と、1x の弦（UI-06・UI-07）', () => {
  const CHANGING = '倍音が整数倍からずれているので、形は、周期ごとに少しずつ変わります。';
  it('3 周期の波形の下に、形が少しずつ変わることを書く。1 秒と、硬くない側では書かない', () => {
    show();
    choose('stiff');
    press('波形');
    expect(note()).toContain(CHANGING);
    press('1 秒');
    expect(note()).not.toContain(CHANGING);
    press('3 周期');
    press('♪ 前の音');
    expect(note()).not.toContain(CHANGING);
  });
  it('1x の間、塗った幅は描き替えのたびに変わり、描く線は、いつもその中にある', async () => {
    show();
    choose('stiff');
    press('弦と管');
    press('♪ 後の音');
    await hear();
    const bands = new Set<string>();
    for (let count = 0; count < 12; count++) {
      pass(1);
      const band = parts('range')[0]!.getAttribute('d')!;
      bands.add(band);
      const pointsOf = (path: string): number[][] => path.replace(/Z$/, '').split(/[ML]/).filter(Boolean).map((point) => point.split(' ').map(Number));
      const [edge, line] = [pointsOf(band), pointsOf(lines().find((each) => each.startsWith('total '))!.slice('total '.length))];
      expect(edge).toHaveLength(2 * line.length);
      line.forEach(([x, y], i) => {
        const [high, low] = [edge[i]!, edge[2 * line.length - 1 - i]!];
        expect([high[0], low[0]]).toEqual([x, x]);
        expect(high[1]! <= y! && y! <= low[1]!).toBe(true);
      });
    }
    expect(bands.size).toBe(12);
  });
});
