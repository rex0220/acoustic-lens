// 音を鳴らす・止める・断られたとき（AUD-01・AUD-05・AUD-06、設計書 5.4）。ここだけが、画面の側から AudioContext に触れる。
import { type InstrumentDefinition, type Run, SAMPLE_RATE } from '../engine';
import { catchUp, type ClockSource, createPlayClock, endSampleOf, type Heard, heardNow, type PlayClock, type Reading, sampleOf } from './clock';
import { VOLUME, volumeOf } from './level';
import type { MakerOrder } from './maker';
import type { Notice, PlayOrder } from './queue';
import type { SpeakerOrder } from './speaker';
import speakerUrl from './speaker.ts?worker&url';

/** 音を出せないわけ。`unsupported` は作れない、`blocked` は動き出さない、`failed` は音のプログラムが読み込めないか止まった、`interrupted` は途中で止められた */
export type Trouble = 'unsupported' | 'blocked' | 'failed' | 'interrupted';

export interface Sound {
  readonly definition: InstrumentDefinition;
  /** 同じ定義の計算。長さと時刻の換算に使う */
  readonly run: Run;
  /** 始める時刻（刻み） */
  readonly tick: number;
  /** level.ts の `gainOf` の値 */
  readonly gain: number;
}
/** 音の時刻（鳴り始めからの秒）と、どの時計で求めたか */
export interface Place {
  readonly seconds: number;
  readonly source: ClockSource;
}
/** 出し終えた再生。聴こえ終わるのは、出口の遅れの分だけ後。`isWhole` は、止められずに、鳴り終わりまで出したこと。lack は、足りなかった標本の数 */
export interface Report {
  readonly isWhole: boolean;
  readonly played: number;
  readonly lack: number;
}
export interface Listeners {
  onStart?(): void;
  onEnd?(report: Report): void;
  /** 鳴らそうとしたか、鳴っている途中で、音を出せなくなった。place は、最後に聴こえていた所。play の中からは呼ばない */
  onTrouble(reason: Trouble, place: Place): void;
}
export interface Output {
  /** 鳴らす。人の操作の中から呼ぶ。前の音は、短く下げてから替わる。前に断られていたら、初めからやり直す */
  play(sound: Sound): void;
  /** 止めて、聴こえていた所を返す。鳴らしていないか、聴こえ終わっていれば `null` */
  stop(): Place | null;
  /** 動いている間に見せる時刻。戻らない。鳴らしていないか、聴こえ終わっていれば `null` */
  place(): Place | null;
  setVolume(decibels: number, muted: boolean): void;
}

/** 先に作っておく標本の数（0.5 秒） */
const AHEAD = 24_000;
/** 動き出すのを待つ時間（ミリ秒） */
const PATIENCE = 1_000;
/** 音量を替えるときの、値の移り方の時定数（秒）。10 ミリ秒で 95% 移る */
const GLIDE = 0.01 / 3;

/** ブラウザーの部品の作り方。テストでは、まねたものを渡す */
export interface Devices {
  context(): AudioContext;
  speaker(context: BaseAudioContext): AudioWorkletNode;
  maker(): Worker;
}
export const BROWSER: Devices = {
  context: () => new AudioContext({ sampleRate: SAMPLE_RATE }),
  speaker: (context) => new AudioWorkletNode(context, 'speaker', { numberOfInputs: 0, outputChannelCount: [1] }),
  maker: () => new Worker(new URL('./maker.ts', import.meta.url), { type: 'module' }),
};

/** 音を作る側と出口を、画面を通さずにつないだもの */
export interface Line {
  readonly node: AudioWorkletNode;
  play(order: PlayOrder, definition: InstrumentDefinition, ahead?: number): void;
  stop(id: number): void;
}
/** context には、先に speaker.ts を読み込んでおく（`loadSpeaker`） */
export function connect(context: BaseAudioContext, maker: Worker, devices: Devices = BROWSER): Line {
  const node = devices.speaker(context);
  const tellSpeaker = (order: SpeakerOrder, moved: Transferable[] = []): void => node.port.postMessage(order, moved);
  const tellMaker = (order: MakerOrder, moved: Transferable[] = []): void => maker.postMessage(order, moved);
  const { port1, port2 } = new MessageChannel();
  tellSpeaker({ type: 'connect', port: port1 }, [port1]);
  tellMaker({ type: 'connect', port: port2 }, [port2]);
  return {
    node,
    play(order, definition, ahead = AHEAD) {
      const { id, from, end } = order;
      tellSpeaker({ type: 'play', order });
      tellMaker({ type: 'play', definition, order: { id, from, end, ahead } });
    },
    stop(id) {
      tellSpeaker({ type: 'stop', id });
      tellMaker({ type: 'stop', id });
    },
  };
}
export const loadSpeaker = (context: BaseAudioContext): Promise<void> => context.audioWorklet.addModule(speakerUrl);

/** 断られたわけを運ぶ */
class Refusal extends Error {
  readonly reason: Trouble;
  constructor(reason: Trouble, cause?: unknown) {
    super(reason, { cause });
    this.reason = reason;
  }
}

/** 使える形になった、音の道具ひとそろい */
interface Rig {
  readonly context: AudioContext;
  readonly line: Line;
  readonly volume: GainNode;
  close(): void;
}

export function createOutput(listeners: Listeners, devices: Devices = BROWSER): Output {
  let level = volumeOf(VOLUME.initial, false);
  let lastId = 0;
  /** 用意しているところか、できたもの。断られたら捨てて、次に鳴らすときに作り直す */
  let preparing: Promise<Rig> | null = null;
  let rig: Rig | null = null;
  /** いま鳴らしている（始まるのを待っているか、出し終えて、聴こえ終わるのを待っている）再生。end は、鳴り終わりの時刻（秒） */
  let current: { readonly id: number; readonly clock: PlayClock; readonly end: number; stage: 'waiting' | 'sounding' | 'spent'; last: Reading | null } | null = null;

  const readClock = (): Reading => {
    const now = performance.now();
    if (!rig) return { heard: { seconds: 0, source: 'estimate' }, now };
    const { context } = rig;
    return { heard: heardNow({ currentTime: context.currentTime, baseLatency: context.baseLatency, outputLatency: context.outputLatency, stamp: context.getOutputTimestamp?.(), now }), now };
  };
  /**
   * 再生の中の時刻にする。もう聴こえ終わっていれば `null`。「終わり」の知らせは、出口の遅れの分だけ、ふつうは先に届く（1C-01）。
   * まだなら、片付けずに待つ。鳴り終わりまで出したことを、知らせで確かめるため（1S-04）
   */
  function locate(playing: NonNullable<typeof current>, how: 'show' | 'read', { seconds: heard, source }: Heard): Place | null {
    const seconds = playing.clock[how](heard);
    if (seconds < playing.end) return { seconds, source };
    if (playing.stage === 'spent') current = null;
    return null;
  }
  /** いま聴こえている所。鳴らしていなければ `null` */
  const whereHeard = (): Place | null => current && locate(current, 'read', catchUp(readClock(), current.last));

  /** 初めの `await` までは、人の操作の中で動く。AudioContext を作って動かすのは、そこで済ませる */
  async function prepare(): Promise<Rig> {
    let context: AudioContext;
    try {
      context = devices.context();
    } catch (error) {
      throw new Refusal('unsupported', error);
    }
    let maker: Worker | null = null;
    const close = (): void => {
      context.onstatechange = null;
      maker?.terminate();
      void context.close().catch(() => {});
    };
    try {
      if (context.sampleRate !== SAMPLE_RATE || !context.audioWorklet) throw new Refusal('unsupported');
      const started = waitForRunning(context);
      const loaded = loadSpeaker(context).catch((error: unknown) => {
        throw new Refusal('failed', error);
      });
      await Promise.all([started, loaded]);
      if (context.state !== 'running') throw new Refusal('interrupted'); // 用意している間に止められた（1C-03）
      try {
        maker = devices.maker();
      } catch (error) {
        throw new Refusal('failed', error);
      }
      const line = connect(context, maker, devices);
      const volume = new GainNode(context, { gain: level });
      line.node.connect(volume).connect(context.destination);
      const made: Rig = { context, line, volume, close };
      const giveUp = (reason: Trouble) => (): void => {
        if (rig === made) fail(reason);
      };
      maker.onerror = giveUp('failed');
      line.node.onprocessorerror = giveUp('failed');
      line.node.port.onmessage = ({ data }: MessageEvent<Notice>) => hear(data);
      context.onstatechange = () => {
        if (context.state !== 'running') giveUp('interrupted')();
      };
      return made;
    } catch (error) {
      close();
      throw error;
    }
  }

  function hear(notice: Notice): void {
    const isCurrent = notice.id === current?.id;
    if (notice.type === 'started') {
      if (!isCurrent) return;
      current!.clock.begin(notice.frame / SAMPLE_RATE);
      current!.stage = 'sounding';
      listeners.onStart?.();
      return;
    }
    // 止めた再生は、もう current でない。出すものが無かったら、鳴り始めずに終わる
    if (isCurrent && current!.stage === 'sounding') current!.stage = 'spent';
    else if (isCurrent) current = null;
    listeners.onEnd?.({ isWhole: isCurrent, played: notice.played, lack: notice.lack });
  }

  function fail(reason: Trouble): void {
    const place = whereHeard();
    current = null;
    rig?.close();
    rig = null;
    preparing = null;
    if (place) listeners.onTrouble(reason, place); // 鳴らしていないときに止められたら、次に鳴らすときに作り直せばよい
  }

  return {
    play({ definition, run, tick, gain }) {
      const id = ++lastId;
      const from = sampleOf(run, tick);
      const end = endSampleOf(run);
      current = { id, clock: createPlayClock(from / SAMPLE_RATE, end / SAMPLE_RATE, tick * run.tickSeconds), end: end / SAMPLE_RATE, stage: 'waiting', last: null };
      preparing ??= prepare();
      const mine = preparing;
      mine.then(
        (made) => {
          if (preparing !== mine) return;
          rig = made;
          if (current?.id === id) made.line.play({ id, from, end, gain }, definition); // 待っている間に、止められたか、次が来たら、鳴らさない
        },
        (error: unknown) => {
          if (preparing === mine) fail(error instanceof Refusal ? error.reason : 'failed');
        },
      );
    },
    stop() {
      const place = whereHeard();
      if (current) rig?.line.stop(current.id);
      current = null;
      return place;
    },
    place() {
      if (!current) return null;
      current.last = readClock();
      return locate(current, 'show', current.last.heard);
    },
    setVolume(decibels, muted) {
      level = volumeOf(decibels, muted);
      rig?.volume.gain.setTargetAtTime(level, rig.context.currentTime, GLIDE);
    },
  };
}

/** 動き出すのを待つ。操作の中で呼ばないと、断るブラウザーがある */
function waitForRunning(context: AudioContext): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Refusal('blocked')), PATIENCE);
    context.resume().then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(new Refusal('blocked', error));
      },
    );
  });
}
