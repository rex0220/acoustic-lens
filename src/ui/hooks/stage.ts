// 再生（model/player.ts）と、音の側（src/audio/output.ts）をつなぐ（docs/architecture.md 5.4・5.6）。React は使わない。
import { gainOf, type Loudness, VOLUME } from '../../audio/level';
import { BROWSER, createOutput, type Devices, type Trouble } from '../../audio/output';
import { createPlayer, type Player } from '../model/player';
import { otherIn, type Pair, viewedIn } from '../model/rebuild';
import type { Source } from '../model/source';
import { ceilingFor } from '../model/wave';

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
  /** いまの音の倍率。1 N か 1 Pa の音を、いくつにして出すか（5.4） */
  readonly gain: number;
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
        const { definition, run } = source;
        output.play({ definition, run, tick, gain: gainFor(player.pair) });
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
    get gain() { return gainFor(player.pair); },
  };
}

const loudnessOf = ({ definition, run }: Source): Loudness => ({ type: definition.bodies[0].type, isBlown: run.blowEnd !== null, peak: ceilingFor(run) });
/** 「前」と「後」が同じ種類なら、2 つに同じ倍率を使う。大きさの差も、聴き比べられるように（P9） */
function gainFor(pair: Pair): number {
  const other = otherIn(pair);
  return gainOf(loudnessOf(viewedIn(pair)), other && loudnessOf(other));
}
