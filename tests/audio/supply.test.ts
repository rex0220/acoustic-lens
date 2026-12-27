// どこまで先に作るか（AUD-08、設計書 5.4）。
import { expect, it } from 'vitest';
import { CHUNK, createSupply } from '../../src/audio/supply';

const all = (supply: ReturnType<typeof createSupply>): string[] => {
  const found: string[] = [];
  for (let chunk = supply.take(); chunk; chunk = supply.take()) found.push(`${chunk.id}: ${chunk.first}+${chunk.count}`);
  return found;
};

it('0.1 秒ずつ、先まで作り、出口が進んだぶんだけ、続きを作る。同じ分を 2 度作らない', () => {
  const supply = createSupply();
  expect(supply.take()).toBeNull();
  supply.start({ id: 1, from: 100, end: 30_000, ahead: 2 * CHUNK });
  expect(all(supply)).toEqual(['1: 100+4800', '1: 4900+4800']);
  supply.advance(1, 2_500);
  expect(all(supply)).toEqual(['1: 9700+4800']);
  supply.advance(1, 2_600);
  expect(all(supply)).toEqual([]);
});

it('終わりの標本までで止める', () => {
  const supply = createSupply();
  supply.start({ id: 1, from: 0, end: 5_000, ahead: 1e9 });
  expect(all(supply)).toEqual(['1: 0+4800', '1: 4800+200']);
  supply.start({ id: 2, from: 5_000, end: 5_000, ahead: 1e9 });
  expect(all(supply)).toEqual([]);
});

it('新しい再生か、止める知らせが来たら、前の分は作らない。古い番号の知らせは、効かない', () => {
  const supply = createSupply();
  supply.start({ id: 1, from: 0, end: 90_000, ahead: CHUNK });
  supply.start({ id: 2, from: 0, end: 90_000, ahead: CHUNK });
  expect(all(supply)).toEqual(['2: 0+4800']);
  supply.advance(1, 50_000);
  supply.cancel(1);
  expect(all(supply)).toEqual([]);
  supply.advance(2, 100);
  expect(all(supply)).toEqual(['2: 4800+4800']);
  supply.cancel(2);
  supply.advance(2, 50_000);
  expect(all(supply)).toEqual([]);
});
