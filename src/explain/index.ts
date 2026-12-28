// 値から、画面に書く話題と数を選ぶ（docs/architecture.md 5.8〜5.10）。文字は含まない。
export { explain, type Situation } from './explain';
export type { Head } from './heads';
export { type Gap, gapOf, type Note, noteOf } from './pitch';
export { isSilent, SILENT, type Voiced, type Weak, type Weakness } from './overtones';
export type { Beat, Bounce, Kind, Overtones, Returned, Scene, Story } from './story';
