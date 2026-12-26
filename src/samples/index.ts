import beats1 from './beats-1.json';
import closedPipe1 from './closed-pipe-1.json';
import openPipe1 from './open-pipe-1.json';
import pluckEnd1 from './pluck-end-1.json';
import pluckMiddle1 from './pluck-middle-1.json';
import string1 from './string-1.json';

/**
 * 実験に使う定義（設計書 3.8）。共有 URL に入る予定なので、公開した後は、ファイルの中身を変えない。
 * 直すときは `string-2` のように足す（SHR-01）。
 */
export const SAMPLES = Object.freeze({
  'string-1': string1,
  'open-pipe-1': openPipe1,
  'closed-pipe-1': closedPipe1,
  'pluck-end-1': pluckEnd1,
  'pluck-middle-1': pluckMiddle1,
  'beats-1': beats1,
});
export type SampleId = keyof typeof SAMPLES;

export interface Experiment {
  readonly id: 'string' | 'open-closed' | 'pluck' | 'beats';
  /** 聴き比べる「前」の定義。無ければ `null` */
  readonly before: SampleId | null;
  /** 開いたときに鳴る定義 */
  readonly after: SampleId;
}
/** 4 つの実験（要件 8.1）。画面に出す順 */
export const EXPERIMENTS: readonly Experiment[] = Object.freeze([
  { id: 'string', before: null, after: 'string-1' },
  { id: 'open-closed', before: 'open-pipe-1', after: 'closed-pipe-1' },
  { id: 'pluck', before: 'pluck-end-1', after: 'pluck-middle-1' },
  { id: 'beats', before: null, after: 'beats-1' },
]);
