import type { Guide } from '../share/experiments';
import { fixed, numbersText } from './format';
import type { Text } from './index';
import { writeNumber } from './settings';

// 実験の見どころ（src/ui/model/guide.ts）を、文にする（UI-16、docs/architecture.md 6.3・7.9・8.8）。

/** 画面の名前の中で、行を折らせない。「♪」と「前の音」が、2 行に分かれないように */
const keptNames = (sentence: string): string => sentence.replace(/「[^」]*」|“[^”]*”/g, (name) => name.replaceAll(' ', '\u00a0'));

/** `speed` は、いまの速さの字 */
export function tellGuide({ id, plucks, gap, pressures, leap, shift, lacks }: Guide, speed: string, { guide: t, story }: Text): string {
  const [end = '', middle = ''] = plucks.map((at) => `${at}%`);
  const [soft = '', hard = ''] = pressures.map((pressure) => `${writeNumber(pressure)} Pa`);
  const list = (numbers: readonly number[]): string => numbersText(numbers, story.numbers);
  const jumped = leap === null ? null : ([t.intervals[leap.interval], String(leap.overtone)] as const);
  const texts: Readonly<Record<Guide['id'], () => string>> = {
    string: () => t.string,
    'open-closed': () => t.pipes,
    pluck: () => t.pluck(end, middle),
    beats: () => t.beats(fixed(gap, 0)),
    blow: () => t.blow,
    'overblow-open': () => [...(jumped === null ? [] : [t.overblowOpen(...jumped, list(leap!.gone), list(leap!.left))]), t.strengths(soft, hard)].join(story.gap),
    'overblow-closed': () => [...(jumped === null ? [] : [t.overblowClosed(...jumped)]), t.strengths(soft, hard)].join(story.gap),
    stiff: () => (shift === null ? '' : t.stiff(String(shift.steps), String(shift.number), fixed(shift.cents[1], 0))),
    'stiff-length': () => (shift === null ? '' : t.stiffLength(String(shift.number), fixed(shift.cents[0], 0), fixed(shift.cents[1], 0), fixed(-shift.louder, 0))),
  };
  return keptNames([`${t.head}${texts[id]()}`, ...lacks.map((lack) => t.lacks[lack](speed))].join(story.gap));
}
