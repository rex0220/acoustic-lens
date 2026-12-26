import { describe, expect, it } from 'vitest';
import { harmonicsOf } from '../src/engine';
import { type Json, pipe, range, runOf, stateOf, string } from './helpers';
import { heardSizes, levelsOf } from './listen';

const EVEN = [2, 4, 6, 8, 10, 12];
const pluckedAt = (at: number, changes: Json = {}): Json => string({ pluck: { at, height: 3 }, ...changes });
const loudest = (levels: readonly number[], harmonics: readonly number[]): number => Math.max(...harmonics.map((n) => levels[n - 1]!));
const quietest = (levels: readonly number[], harmonics: readonly number[]): number => Math.min(...harmonics.map((n) => levels[n - 1]!));
/** 画面に出す値と、鳴り始めの 16 往復の聴く音から測った値 */
const bothOf = (json: Json): number[][] => {
  const run = runOf(json);
  return [[...harmonicsOf(stateOf(run, run.tapEnd)).bodies[0]!.levels], levelsOf(heardSizes(run, json.decay === null ? (run.tapEnd + run.roundTrip) * run.tickSeconds : 0))];
};

/** 仕様書 5 章の作り（損失 0）。行きと帰りの波を、同じ番号の並びで進めるので、2 つとも同じ向きへ流れる（要件 A.2） */
function flawedLevels(at: number): number[] {
  const cells = 216;
  const corner = Math.floor(at * cells);
  const shape = range(0, cells).map((x) => (x <= corner ? x / corner : (cells - x) / (cells - corner)) / 2);
  const right = [...shape];
  const left = [...shape];
  const heard = range(0, 2 * cells).map((tick) => {
    const pointer = tick % cells;
    [right[pointer], left[pointer]] = [-left[pointer]!, -right[pointer]!];
    const place = (pointer + 1 + Math.floor(cells * 0.72)) % cells;
    return right[place]! + left[place]!;
  });
  return levelsOf(range(1, 12).map((n) => {
    const part = (wave: (angle: number) => number): number => heard.reduce((sum, value, i) => sum + value * wave((Math.PI * n * i) / cells), 0);
    return Math.hypot(part(Math.cos), part(Math.sin));
  }));
}

describe('消えるはずの倍音が消え、消えないはずの倍音が残る（PHY-03・04・10、TST-02）', () => {
  it('「減らない」とき、消えるはずの倍音は −60 dB 以下', () => {
    for (const levels of [...bothOf(pipe({ left: 'closed', decay: null })), ...bothOf(pluckedAt(50, { decay: null }))]) {
      expect(loudest(levels, EVEN)).toBeLessThan(-60);
      expect(quietest(levels, [1, 3, 5, 7, 9, 11])).toBeGreaterThan(-40);
    }
  });

  it('標準の減り方でも、消えるはずの倍音は −50 dB 以下で、奇数倍音は残る', () => {
    for (const json of [pipe({ left: 'closed' }), pluckedAt(50)]) {
      for (const levels of bothOf(json)) {
        expect(loudest(levels, EVEN)).toBeLessThan(-50);
        expect(quietest(levels, [1, 3, 5, 7, 9, 11])).toBeGreaterThan(-40);
        expect(levels[2]).toBeGreaterThan(-20);
      }
    }
  });

  it('開管の 2 倍音と、23% で弾いた弦の 1〜12 倍音は残る', () => {
    for (const decay of ['standard', null]) {
      for (const levels of bothOf(pipe(decay === null ? { decay } : {}))) expect(quietest(levels, [2])).toBeGreaterThan(-20);
      for (const levels of bothOf(pluckedAt(23, decay === null ? { decay } : {}))) expect(quietest(levels, range(1, 12))).toBeGreaterThan(-40);
    }
  });

  it('弾く位置が節に当たる倍音だけが消える（10% では 10 倍音、20% では 5 と 10、25% では 4・8・12）', () => {
    for (const [at, missing] of [[10, [10]], [20, [5, 10]], [25, [4, 8, 12]]] as const) {
      for (const levels of bothOf(pluckedAt(at))) {
        expect(loudest(levels, missing), `${at}%`).toBeLessThan(-50);
        expect(quietest(levels, range(1, 12).filter((n) => !(missing as readonly number[]).includes(n))), `${at}%`).toBeGreaterThan(-40);
      }
    }
  });

  it('仕様書の誤り（2 つの波が同じ向きに流れる）は、「消える」だけなら通ってしまい、「残る」で見つかる', () => {
    expect(loudest(flawedLevels(0.5), EVEN)).toBeLessThan(-60); // 中央で弾くと偶数倍音が消える、には合格する
    expect(quietest(flawedLevels(0.23), range(1, 12))).toBeLessThan(-60); // 23% でも消えているので、上のテストに落ちる
    expect(flawedLevels(0.23)[0]).toBe(0);
  });
});
