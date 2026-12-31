import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { kindOf } from '../src/engine';
import { explain } from '../src/explain';
import { FIGURES, FIRST_LOOK, FIRST_UNIT, OVERTONES, SPANS, TABS, UNITS } from '../src/share/look';
import { decodeShare, encodeShare, type Shared } from '../src/share/url';
import { TEXTS, tellStory } from '../src/text';
import { comparisonOf } from '../src/ui/model/compare';
import { openedFrom, openIn, sharedFrom } from '../src/ui/model/opened';
import type { Player } from '../src/ui/model/player';
import { type Readings, readingsIn } from './readings';
import { studio } from './studio';

// 公開した共有 URL を、どの CPU でも、後の版でも開く（TST-04、SHR-01・SHR-04。docs/architecture.md 5.15）。
// 一覧は scripts/write-urls.mjs が作る。公開した後は書き直さない。ここが通らなくなったら、公開した URL も開けなくなっている。

/** 1 行: `#` の後ろの文字と、作った CPU で計算した値 */
interface Line extends Readings {
  readonly text: string;
}
interface List {
  readonly cpu: string;
  readonly head: string;
  readonly lines: readonly Line[];
}
function listOf(version: string, cpu: string): List {
  const [head = '', ...lines] = readFileSync(fileURLToPath(new URL(`urls/${version}-${cpu}.txt`, import.meta.url)), 'utf8').trimEnd().split('\n');
  const lineOf = (line: string): Line => {
    const [text = '', tick, values = '', levels = ''] = line.split('\t');
    return { text, tick: Number(tick), values: values.split(',').map(Number), levels: levels.split(',').map((level) => (level === '' ? null : Number(level))) };
  };
  return { cpu, head, lines: lines.map(lineOf) };
}
const [arm64, x64] = [listOf('v1.0.0', 'arm64'), listOf('v1.0.0', 'x64')];

const read = (text: string): Shared => {
  const result = decodeShare(text);
  if (!result.ok) throw new Error(`${result.problem}: ${text}`);
  return result.shared;
};
const open = (text: string): Player => {
  const { player } = studio();
  openIn(player, openedFrom(read(text)));
  return player;
};
/** 割合の差。同じなら 0 */
const apart = (one: number, other: number): number => (one === other ? 0 : Math.abs(one - other) / Math.max(Math.abs(one), Math.abs(other)));
/** 2 つの値の並びの、いちばん大きい差。値は割合、倍音は dB。並びが違えば無限大 */
function gapBetween(one: Readings, other: Readings): number {
  if (one.tick !== other.tick || one.values.length !== other.values.length || one.levels.length !== other.levels.length) return Infinity;
  const levels = one.levels.map((level, i) => {
    const its = other.levels[i]!;
    return level === null || its === null ? (level === its ? 0 : Infinity) : Math.abs(level - its);
  });
  return Math.max(...one.values.map((value, i) => apart(value, other.values[i]!)), ...levels);
}

describe('公開した共有 URL（SHR-01・SHR-04、TST-04）', () => {
  it.each([arm64, x64])('$cpu で作ったものを、すべて開ける。同じ時刻の、同じ値になり、書き直しても同じ文字になる', ({ cpu, head, lines }) => {
    expect(head).toMatch(new RegExp(`^# ${cpu}（`));
    expect(lines.length).toBeGreaterThan(200);
    for (const line of lines) {
      const player = open(line.text);
      const { look, unit, side } = read(line.text);
      expect(gapBetween(readingsIn(player), line), line.text).toBeLessThan(1e-9);
      expect(encodeShare(sharedFrom(player, look))).toBe(line.text);
      expect([player.unit, player.pair.side, player.isGoing]).toEqual([unit, side, false]);
      // 解説と「前と後」も出る
      const { source: { definition, run }, state } = player;
      const story = explain({ definition, run, state, unit, speed: null });
      for (const words of Object.values(TEXTS)) expect(JSON.stringify(tellStory(story, words)), line.text).not.toMatch(/NaN|undefined|Infinity/);
      expect(comparisonOf(player) !== null, line.text).toBe(line.text.includes('&from='));
    }
  });

  it('v1.1.0 までの 6 つの定義、4 つの種類、組み替えられる値、見え方が、ひととおり入っている', () => {
    // 一覧は書き直さないので、後で足した定義や値とは比べず、ここに書く。v1.2.0 の分は、新しい一覧に入れる（設計書 7.12 の 7）
    const samples = ['string-1', 'open-pipe-1', 'closed-pipe-1', 'pluck-end-1', 'pluck-middle-1', 'beats-1'];
    const keys = ['length', 'tension', 'tension2', 'at', 'temperature', 'radius', 'correction', 'decay'];
    for (const { lines } of [arm64, x64]) {
      const all = lines.map(({ text }) => ({ text, shared: read(text), player: open(text) }));
      const seen = <T>(pick: (each: (typeof all)[number]) => T): Set<T> => new Set(all.map(pick));
      expect(new Set(all.flatMap(({ shared: { after, before } }) => [after.base, before?.base]))).toEqual(new Set([...samples, undefined]));
      expect(seen(({ player }) => kindOf(player.source.definition))).toEqual(new Set(['string', 'strings', 'open', 'closed']));
      for (const key of keys) expect([key, all.some(({ text }) => new RegExp(`[=,]${key}:`).test(text))]).toEqual([key, true]);
      for (const written of ['decay:none', 'e-7', '0.30000000000000004', 'correction:1']) expect([written, all.some(({ text }) => text.includes(written))]).toEqual([written, true]);
      expect([seen(({ shared }) => shared.side), seen(({ shared }) => shared.unit)]).toEqual([new Set(['after', 'before']), new Set(UNITS)]);
      expect([FIRST_LOOK.figure, FIRST_UNIT]).toEqual([FIGURES[0], UNITS[0]]);
      const looks = { figure: FIGURES, overtone: [null, ...OVERTONES], span: SPANS, tab: TABS } as const;
      for (const [key, choices] of Object.entries(looks)) expect(seen(({ shared }) => shared.look[key as keyof typeof looks])).toEqual(new Set<unknown>(choices));
      // 鳴り始め、途中、鳴り終わり
      expect(seen(({ player }) => (player.state.tick === 0 ? 'start' : player.state.tick === player.source.run.end ? 'end' : 'middle'))).toEqual(new Set(['start', 'middle', 'end']));
    }
  });

  it('2 つの一覧は、本当に別の CPU で作ったもの。URL の文字と刻みは同じで、値が違う行があり、差はごく小さい（ENG-02）', () => {
    expect(x64.lines.map(({ text, tick }) => [text, tick])).toEqual(arm64.lines.map(({ text, tick }) => [text, tick]));
    const gaps = arm64.lines.map((line, i) => gapBetween(line, x64.lines[i]!));
    expect(gaps.filter((gap) => gap > 0).length).toBeGreaterThan(0);
    expect(Math.max(...gaps)).toBeLessThan(1e-11);
  });
});
