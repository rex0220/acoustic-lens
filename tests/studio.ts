// 再生のテストで使う、まねた時計と音と、場面（STP-01〜08、UI-02・UI-12・UI-14）。
import { type Run, stateAt } from '../src/engine';
import { SAMPLES } from '../src/samples';
import { createPlayer, type Player, type Sounder } from '../src/ui/model/player';
import { type Source, sourceOf } from '../src/ui/model/source';

export const STRING = sourceOf(SAMPLES['string-1']);
export const CLOSED = sourceOf(SAMPLES['closed-pipe-1']);

/** まねた時計と音。音は、`wait` ミリ秒待ってから鳴り始め、時計どおりに進む */
export function studio(first: Source = STRING, { read = stateAt }: { read?: typeof stateAt } = {}) {
  const clock = { now: 1000, wait: 20 };
  const calls: string[] = [];
  let playing: { source: Source; from: number; since: number } | null = null;
  const secondsOf = (run: Run): number => run.end * run.tickSeconds;
  const place = (): number | null => {
    if (playing === null) return null;
    const { source: { run }, from, since } = playing;
    const seconds = from + Math.max(0, clock.now - since - clock.wait) / 1000;
    if (seconds < secondsOf(run) + 0.03) return Math.min(seconds, secondsOf(run));
    playing = null; // 「終わり」の知らせが届いた後
    return null;
  };
  const sounder: Sounder = {
    play(source, tick) {
      calls.push(`play ${tick}`);
      playing = { source, from: tick * source.run.tickSeconds, since: clock.now };
    },
    stop() {
      calls.push('stop');
      const at = place();
      playing = null;
      return at;
    },
    place,
  };
  const player = createPlayer(first, { sounder, now: () => clock.now, read });
  return {
    player, clock, calls,
    /** 音が出ているか。鳴り終わっていれば、「終わり」の知らせがまだでも、出ていない */
    isPlaying(): boolean {
      const at = place();
      return playing !== null && at !== null && at < secondsOf(playing.source.run);
    },
    /** いま鳴らしているもの */
    heard: (): Source | null => playing && playing.source,
    /** 音を出せなくなった */
    breakSound(): void {
      const at = place() ?? 0;
      playing = null;
      player.silence(at);
    },
    /** 描き替えながら進める */
    pass(milliseconds: number, each = 16): void {
      for (let left = milliseconds; left > 0; left -= each) {
        clock.now += Math.min(each, left);
        player.advance();
      }
    },
    /** 呼んだ音の操作を、忘れてから行う */
    after(change: () => void): readonly string[] {
      calls.length = 0;
      change();
      return [...calls];
    },
  };
}
export type Studio = ReturnType<typeof studio>;
export const snapshot = ({ motion, speed, unit, state, isFast }: Player) => ({ motion, speed, unit, tick: state.tick, isFast });

/** 場面。どの操作も、このすべてで試す。tick は、操作の時の時刻（動いていれば、止めた時の時刻） */
export const SCENES: Readonly<Record<string, (studio: Studio) => void>> = {
  '鳴り始めで止まっている': () => undefined,
  '途中で止まっている': ({ player }) => player.seek(1003),
  '鳴り終わりで止まっている': ({ player }) => player.jump('end'),
  '1x で鳴っている': ({ player, pass }) => {
    player.begin();
    pass(500);
  },
  '音の開始を待っている': ({ player, pass }) => {
    player.seek(700);
    player.resume();
    pass(10, 5);
  },
  '音なしの 1x': ({ player, pass, breakSound }) => {
    player.begin();
    pass(300);
    breakSound();
    pass(100);
  },
  '遅い速さで動いている': ({ player, pass }) => {
    player.setSpeed(200);
    player.begin();
    pass(500);
  },
  'Step の途中': ({ player, pass }) => {
    player.seek(1003);
    player.step();
    pass(100);
  },
};
