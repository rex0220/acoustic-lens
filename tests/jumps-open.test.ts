// 吹く開管は、強く吹くほど、上の倍音へ跳ぶ（PHY-15）。
import { expect, it } from 'vitest';
import { DECAYS, dropsIn, LENGTHS, overtonesAt, stepsIn, strengths } from './jumps';

it('標準の長さの開管を、つまみで選べる強さの 60 段で強くしていくと、1→2→3 倍音の順に鳴り、下がらない', () => {
  const pressures = strengths(60);
  expect(pressures.length).toBeGreaterThan(50);
  const found = overtonesAt(pressures, { left: 'open' });
  expect(stepsIn(found)).toEqual([0, 1, 2, 3]);
});

it.each(LENGTHS)('長さ %d m の開管でも、どの減り方でも、強くして下がらない', (length) => {
  for (const decay of DECAYS) {
    const found = overtonesAt([30, 80, 200, 400, 700, 1200], { left: 'open', length, decay });
    expect(dropsIn(found), `${decay} 秒: ${found.join(' ')}`).toBe(0);
  }
});
