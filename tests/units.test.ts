import { describe, expect, it } from 'vitest';
import { AIR_GAS_CONSTANT, AIR_HEAT_RATIO, AIR_STIFFNESS, CELL_MULTIPLE, END_CORRECTION, MAX_CELLS, MIN_CELLS, TARGET_RATE } from '../src/engine/constants';
import { fromGramsPerMeter, fromMilliseconds, fromMillimeters, fromPercent, toCents, toDecibels, toKelvin } from '../src/engine/units';

describe('単位の換算（ENG-06）', () => {
  it('定義の単位を SI 単位にする。標準の値は、十進で書いた値とちょうど同じになる', () => {
    expect(fromMillimeters(10)).toBe(0.01);
    expect(fromMillimeters(3)).toBe(0.003);
    expect(fromGramsPerMeter(0.986)).toBe(0.000986);
    expect(fromMilliseconds(0.5)).toBe(0.0005);
    expect(fromPercent(23)).toBe(0.23);
    expect([toKelvin(20), toKelvin(-10), toKelvin(40)]).toEqual([293.15, 263.15, 313.15]);
  });

  it('高さの比をセントに、大きさの比を dB にする', () => {
    expect([toCents(1), toCents(2), toCents(0.5)]).toEqual([0, 1200, -1200]);
    expect(toCents(443 / 440)).toBeCloseTo(11.76381, 5); // 1200 × ln(443/440) / ln 2 を、40 桁で別に計算した値
    expect([toDecibels(1), toDecibels(10), toDecibels(0.1)]).toEqual([0, 20, -20]);
    expect(toDecibels(0.5)).toBeCloseTo(-6.0206, 4);
  });
});

describe('定数（設計書 3.3、付録 A.1）', () => {
  it('管の中の音の速さ。0・15・20 ℃ と、範囲の端', () => {
    const speed = (celsius: number): number => Math.sqrt(AIR_HEAT_RATIO * AIR_GAS_CONSTANT * toKelvin(celsius));
    expect([0, 15, 20].map((celsius) => Number(speed(celsius).toFixed(2)))).toEqual([331.32, 340.29, 343.23]);
    // 要件 A.2「−10〜40 ℃ で 325〜355 m/s」
    expect([-10, 40].map((celsius) => Math.round(speed(celsius)))).toEqual([325, 355]);
  });

  it('空気の硬さと、開口端補正', () => {
    expect(AIR_STIFFNESS).toBeCloseTo(141_855, 6);
    expect(END_CORRECTION).toBe(0.6127);
  });

  it('マスの数の上限と下限は、どちらも 8 の倍数（AD-02）', () => {
    expect([CELL_MULTIPLE, MIN_CELLS, MAX_CELLS, TARGET_RATE]).toEqual([8, 96, 512, 96_000]);
    expect([MIN_CELLS % CELL_MULTIPLE, MAX_CELLS % CELL_MULTIPLE]).toEqual([0, 0]);
  });
});
