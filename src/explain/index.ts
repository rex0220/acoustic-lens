// 値から、画面に書く話題と数を選ぶ（docs/architecture.md 5.8〜5.10）。文字は含まない。
export { explain } from './explain';
export type { Situation } from './situation';
export type { Head } from './heads';
export { type Gap, gapOf, type Note, noteOf } from './pitch';
export { isSilent, SILENT, type Voiced, type Weak, type Weakness } from './overtones';
export { type Change, findRemedy, type Remedy } from './remedy';
export type { Beat, Bounce, Example, Growth, Overtones, Reach, Returned, Scene, Story } from './story';
