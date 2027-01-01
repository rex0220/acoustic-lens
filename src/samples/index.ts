import beats1 from './beats-1.json';
import blowClosed1 from './blow-closed-1.json';
import blowClosedStrong1 from './blow-closed-strong-1.json';
import blowOpen1 from './blow-open-1.json';
import blowOpenStrong1 from './blow-open-strong-1.json';
import closedPipe1 from './closed-pipe-1.json';
import openPipe1 from './open-pipe-1.json';
import pluckEnd1 from './pluck-end-1.json';
import pluckMiddle1 from './pluck-middle-1.json';
import stiffLong1 from './stiff-long-1.json';
import stiffShort1 from './stiff-short-1.json';
import stiffString1 from './stiff-string-1.json';
import string1 from './string-1.json';
import thickString1 from './thick-string-1.json';

/**
 * 実験に使う定義（設計書 3.8・7.6・8.5）。共有 URL に入るので、公開した後は、ファイルの中身を変えない。
 * 直すときは `string-2` のように足す（SHR-01）。
 */
export const SAMPLES = Object.freeze({
  'string-1': string1,
  'open-pipe-1': openPipe1,
  'closed-pipe-1': closedPipe1,
  'pluck-end-1': pluckEnd1,
  'pluck-middle-1': pluckMiddle1,
  'beats-1': beats1,
  'blow-open-1': blowOpen1,
  'blow-open-strong-1': blowOpenStrong1,
  'blow-closed-1': blowClosed1,
  'blow-closed-strong-1': blowClosedStrong1,
  'thick-string-1': thickString1,
  'stiff-string-1': stiffString1,
  'stiff-long-1': stiffLong1,
  'stiff-short-1': stiffShort1,
});
export type SampleId = keyof typeof SAMPLES;

export interface Experiment {
  readonly id: 'string' | 'open-closed' | 'pluck' | 'beats' | 'blow' | 'overblow-open' | 'overblow-closed' | 'stiff' | 'stiff-length';
  /** 聴き比べる「前」の定義。無ければ `null` */
  readonly before: SampleId | null;
  /** 開いたときに鳴る定義 */
  readonly after: SampleId;
}
/** 9 つの実験（要件 8.1・8.3・8.4）。画面に出す順 */
export const EXPERIMENTS: readonly Experiment[] = Object.freeze([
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
