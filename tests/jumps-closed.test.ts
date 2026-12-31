// 吹く閉管は、強く吹くほど、上の倍音へ跳ぶ（PHY-15）。
import { expect, it } from 'vitest';
import { DECAYS, dropsIn, LENGTHS, overtonesAt, stepsIn, strengths } from './jumps';

it('標準の長さの閉管を、つまみで選べる強さの 60 段で強くしていくと、1→3→5 倍音の順に鳴り、下がらない', () => {
  const pressures = strengths(60);
  expect(pressures.length).toBeGreaterThan(50);
  const found = overtonesAt(pressures, { left: 'closed' });
  expect(stepsIn(found)).toEqual([1, 3, 5]); // いちばん弱い 20 Pa でも鳴る
  expect(found.filter((n) => n > 0 && n % 2 === 0)).toEqual([]); // 偶数倍音は、閉管には無い
});

it.each(LENGTHS)('長さ %d m の閉管でも、どの減り方でも、強くして下がらない', (length) => {
  for (const decay of DECAYS) {
    const found = overtonesAt([30, 80, 200, 400, 700, 1200], { left: 'closed', length, decay });
    expect(dropsIn(found), `${decay} 秒: ${found.join(' ')}`).toBe(0);
    expect(found.filter((n) => n > 0 && n % 2 === 0)).toEqual([]);
  }
});
