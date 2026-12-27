// 再生（model/player.ts）と、音の側（src/audio/output.ts）をつなぐ（docs/architecture.md 5.4・5.6）。React は使わない。
import { gainOf, VOLUME } from '../../audio/level';
import { BROWSER, createOutput, type Devices, type Trouble } from '../../audio/output';
import { peakOf } from '../../engine';
import { createPlayer, type Player, type Source } from '../model/player';

export type { Trouble };
export interface Volume {
  readonly decibels: number;
  readonly isMuted: boolean;
}

export interface Stage {
  readonly player: Player;
  /** 音を出せないわけ。次に音が鳴り始めたら `null` */
  readonly trouble: Trouble | null;
  /** 消音の設定の案内を出すか。指で触る機械で、初めて鳴らした間だけ（P13） */
  readonly isTipOpen: boolean;
  closeTip(): void;
  readonly volume: Volume;
  setVolume(changes: Partial<Volume>): void;
}

export interface StageOptions {
  /** 音が鳴り始めたか、出せなくなった。操作の外で起きるので、画面に知らせる */
  readonly onChange: () => void;
  readonly devices?: Devices;
}

export function createStage(first: Source, { onChange, devices = BROWSER }: StageOptions): Stage {
  let trouble: Trouble | null = null;
  let volume: Volume = { decibels: VOLUME.initial, isMuted: false };
  /** 鳴らした回数と、案内を出したときの回数 */
  let plays = 0;
  let tipPlay: number | null = null;
  let isTipClosed = false;

  const output = createOutput(
    {
      onStart() {
        trouble = null;
        if (tipPlay === null && matchMedia('(pointer: coarse)').matches) tipPlay = plays;
        onChange();
      },
      onTrouble(reason, { seconds }) {
        trouble = reason;
        player.silence(seconds);
        onChange();
      },
    },
    devices,
  );
  const player = createPlayer(first, {
    now: () => performance.now(),
    sounder: {
      play(source, tick) {
        plays += 1;
        output.play({ ...source, tick, gain: gainFor(source) });
      },
      stop: () => output.stop()?.seconds ?? null,
      place: () => output.place()?.seconds ?? null,
    },
  });

  return {
    player,
    get trouble() { return trouble; },
    get isTipOpen() { return !isTipClosed && tipPlay === plays && player.isSounding; },
    closeTip: () => void (isTipClosed = true),
    get volume() { return volume; },
    setVolume(changes) {
      volume = { ...volume, ...changes };
      output.setVolume(volume.decibels, volume.isMuted);
    },
  };
}

/** 音の倍率。頭を求めるのに数ミリ秒かかるので、1 回だけ求める */
const gains = new WeakMap<Source, number>();
function gainFor(source: Source): number {
  const gain = gains.get(source) ?? gainOf({ type: source.definition.bodies[0].type, peak: peakOf(source.run) });
  gains.set(source, gain);
  return gain;
}
