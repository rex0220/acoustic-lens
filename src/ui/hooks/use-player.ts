import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import type { State } from '../../engine';
import type { Player } from '../model/player';
import type { Source } from '../model/source';
import { createStage, type Stage } from './stage';

// ブラウザーの描き替えと、再生をつなぐ（docs/architecture.md 5.5）。
// 図は描き替えのたびに、文字と数字は毎秒 5 回まで描き直す。

/** 動いている間に、文字と数字を描き直す間隔（ミリ秒）（5.9） */
const REFRESH_INTERVAL = 200;

export interface PlayerHandle {
  readonly stage: Stage;
  readonly player: Player;
  /** 操作する。動きが始まれば、描き替えのたびに進める。音を出す操作は、押した仕事の中で呼ぶ */
  readonly act: (change: (player: Player, stage: Stage) => void) => void;
  /** 図に見せる状態が変わりうるときに、呼んでもらう */
  readonly watch: (tell: () => void) => () => void;
}

/** `prepare` は、初めて描く前の用意。音は鳴らさない */
export function usePlayer(first: () => Source, prepare?: (player: Player) => void): PlayerHandle {
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const watchers = useRef(new Set<() => void>());
  /** 操作の外で変わったときに呼ぶもの。中身は、下で入れる */
  const changed = useRef(() => undefined as void);
  const [stage] = useState(() => {
    const made = createStage(first(), { onChange: () => changed.current() });
    prepare?.(made.player);
    return made;
  });
  const { player } = stage;
  /** 予約した描き替えの番号。替わっていたら、前の描き替えは何もしない */
  const turn = useRef(0);
  const isBooked = useRef(false);

  const start = useCallback((): void => {
    if (isBooked.current || !player.isBusy) return;
    isBooked.current = true;
    const mine = (turn.current += 1);
    let written = performance.now();
    const draw = (): void => {
      if (mine !== turn.current) return;
      player.advance();
      for (const tell of watchers.current) tell();
      isBooked.current = player.isBusy;
      const now = performance.now();
      if (!isBooked.current || now - written >= REFRESH_INTERVAL) {
        written = now;
        refresh();
      }
      if (isBooked.current) requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }, [player]);

  const show = useCallback((): void => {
    for (const tell of watchers.current) tell();
    refresh();
    start();
  }, [start]);
  useEffect(() => {
    changed.current = show;
  }, [show]);

  const act = useCallback<PlayerHandle['act']>(
    (change) => {
      change(player, stage);
      show();
    },
    [player, stage, show],
  );
  const watch = useCallback((tell: () => void) => {
    watchers.current.add(tell);
    return () => void watchers.current.delete(tell);
  }, []);

  // 画面が消えたときは、描き替えの予約を捨てる
  useEffect(
    () => () => {
      turn.current += 1;
      isBooked.current = false;
    },
    [],
  );

  // ページを離れたら止める。戻っても、自動では動かさない（AUD-08）
  useEffect(() => {
    const leave = (): void => {
      if (document.visibilityState === 'hidden') act((target) => target.pause());
    };
    const hide = (): void => act((target) => target.pause());
    document.addEventListener('visibilitychange', leave);
    addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', leave);
      removeEventListener('pagehide', hide);
    };
  }, [act]);

  // OS で「視差効果を減らす」を選んでいる人には、揺れる形と、`Step` の途中を見せない（UI-15）
  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const apply = (): void => act((target) => target.setCalm(calm.matches));
    apply();
    calm.addEventListener('change', apply);
    return () => calm.removeEventListener('change', apply);
  }, [act]);

  return { stage, player, act, watch };
}

type Watched = Pick<PlayerHandle, 'player' | 'watch'>;
/** 描き替えのたびに読む値。変わったときに、呼んだ部品だけを描き直す。いつも同じものが返るように、作った配列などは返さない */
export const useReading = <T,>({ player, watch }: Watched, read: (player: Player) => T): T => useSyncExternalStore(watch, () => read(player));
/** 図に見せる状態 */
export const useShown = (handle: Watched): State => useReading(handle, ({ shown }) => shown);
