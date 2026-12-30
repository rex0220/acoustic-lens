import type { Guide } from '../share/experiments';
import { fixed } from './format';
import type { Text } from './index';

// 実験の見どころ（src/ui/model/guide.ts）を、文にする（UI-16、docs/architecture.md 6.3）。

/** 画面の名前の中で、行を折らせない。「♪」と「前の音」が、2 行に分かれないように */
const keptNames = (sentence: string): string => sentence.replace(/「[^」]*」|“[^”]*”/g, (name) => name.replaceAll(' ', '\u00a0'));

/** `speed` は、いまの速さの字 */
export function tellGuide({ id, plucks, gap, lacks }: Guide, speed: string, { guide: t, story }: Text): string {
  const [end = '', middle = ''] = plucks.map((at) => `${at}%`);
  const texts: Readonly<Record<Guide['id'], () => string>> = {
    string: () => t.string,
    'open-closed': () => t.pipes,
    pluck: () => t.pluck(end, middle),
    beats: () => t.beats(fixed(gap, 0)),
  };
  return keptNames([`${t.head}${texts[id]()}`, ...lacks.map((lack) => t.lacks[lack](speed))].join(story.gap));
}
