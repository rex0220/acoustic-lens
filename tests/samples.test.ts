import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createRun, type Instrument, parseInstrument, type Run } from '../src/engine';
import { EXPERIMENTS, type SampleId, SAMPLES } from '../src/samples';
import { blown, instrument, pipe, string, wire } from './helpers';

const IDS = Object.keys(SAMPLES) as SampleId[];
function parsed(id: SampleId): Instrument {
  const result = parseInstrument(SAMPLES[id]);
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.instrument;
}
const runOfSample = (id: SampleId): Run => createRun(parsed(id));
const half = { pluck: { at: 50, height: 3 }, length: 0.325 };

describe('9 つの実験の定義（要件 8.1・8.3・8.4、設計書 3.8・7.6・8.5）', () => {
  it('どのファイルも一覧にあり、検査に通り、どれかの実験で使う', () => {
    const files = readdirSync(fileURLToPath(new URL('../src/samples', import.meta.url))).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5));
    expect([...IDS].sort()).toEqual(files.sort());
    expect(new Set(EXPERIMENTS.flatMap(({ before, after }) => (before ? [before, after] : [after])))).toEqual(new Set(IDS));
  });

  it('並びと、「前」と「後」の組', () => {
    expect(EXPERIMENTS).toEqual([
      { id: 'string', before: null, after: 'string-1' },
      { id: 'open-closed', before: 'open-pipe-1', after: 'closed-pipe-1' },
      { id: 'pluck', before: 'pluck-end-1', after: 'pluck-middle-1' },
      { id: 'beats', before: null, after: 'beats-1' },
      { id: 'blow', before: 'open-pipe-1', after: 'blow-open-1' },
      { id: 'overblow-open', before: 'blow-open-1', after: 'blow-open-strong-1' },
      { id: 'overblow-closed', before: 'blow-closed-1', after: 'blow-closed-strong-1' },
      { id: 'stiff', before: 'thick-string-1', after: 'stiff-string-1' },
      { id: 'stiff-length', before: 'stiff-long-1', after: 'stiff-short-1' },
    ]);
  });

  it('中身は標準の値で、実験ごとに決めた所だけが違う。公開した後に書き換えると、ここで落ちる（SHR-01）', () => {
    const wanted: Record<SampleId, [string, ...unknown[]]> = {
      'string-1': ['標準の弦', string()],
      'open-pipe-1': ['開管', pipe()],
      'closed-pipe-1': ['閉管', pipe({ left: 'closed' })],
      'pluck-end-1': ['端の近くで弾いた弦', string({ pluck: { at: 10, height: 3 } })],
      'pluck-middle-1': ['中央で弾いた弦', string({ pluck: { at: 50, height: 3 } })],
      'beats-1': ['うなり', string(half), string({ ...half, tension: 81.753 })],
      'blow-open-1': ['開管を吹く', blown(100)],
      'blow-open-strong-1': ['開管を強く吹く', blown(500)],
      'blow-closed-1': ['閉管を吹く', blown(100, { left: 'closed' })],
      'blow-closed-strong-1': ['閉管を強く吹く', blown(500, { left: 'closed' })],
      'thick-string-1': ['太い弦', wire({ stiffness: null })],
      'stiff-string-1': ['硬い弦', wire()],
      'stiff-long-1': ['長い硬い弦', wire({ length: 1.3, tension: 150 })],
      'stiff-short-1': ['短い硬い弦', wire({ tension: 37.5 })],
    };
    for (const id of IDS) {
      const [name, ...bodies] = wanted[id];
      expect(SAMPLES[id], id).toEqual(instrument(bodies, { name }));
      expect(parsed(id).name).toBe(name);
    }
  });

  it('基音と、長さの分け方と、1 刻みの時間', () => {
    const wanted: Record<SampleId, [number[], number]> = {
      'string-1': [[220], 216], 'pluck-end-1': [[220], 216], 'pluck-middle-1': [[220], 216],
      'open-pipe-1': [[440.04], 112], 'closed-pipe-1': [[220.02], 112], 'beats-1': [[440, 443], 112],
      'blow-open-1': [[440.04], 80], 'blow-open-strong-1': [[440.04], 80], 'blow-closed-1': [[220.02], 80], 'blow-closed-strong-1': [[220.02], 80],
      'thick-string-1': [[88], 512], 'stiff-string-1': [[88.13], 512], 'stiff-long-1': [[60.02], 512], 'stiff-short-1': [[60.2], 512],
    };
    for (const id of IDS) {
      const [pitches, cells] = wanted[id];
      const run = runOfSample(id);
      run.bodies.forEach(({ fundamental }, i) => expect(fundamental, id).toBeCloseTo(pitches[i]!, 2));
      expect([run.bodies.length, run.roundTrip], id).toEqual([pitches.length, 2 * cells]);
    }
    expect(runOfSample('string-1').tickSeconds * 1e6).toBeCloseTo(10.52, 2);
  });
});
