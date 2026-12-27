// 再生: 見ている時刻と、動き（STP-01〜08、UI-02、docs/architecture.md 5.5）。状態は、そのつど `stateAt` で求め、履歴は持たない。
// React と DOM は使わない。時計と音は、外から受け取る。
import { createRun, type InstrumentDefinition, nextMark, parseInstrument, previousMark, type Run, type State, stateAt, type StepUnit, tickAt } from '../../engine';

/** 実際の何分の 1 の速さで動かすか。1 だけ、音が出る（AUD-04） */
export const SPEEDS = [1, 200, 1000] as const;
export type Speed = (typeof SPEEDS)[number];
/** 1 区間の長さ。画面で選ぶ順 */
export const UNITS: readonly StepUnit[] = ['eighth', 'round-trip', 'tenth'];

/** 鳴らすもの。定義と、同じ定義の計算 */
export interface Source {
  readonly definition: InstrumentDefinition;
  readonly run: Run;
}
/** 検査の済んだ定義から作る。実験の定義は、どれも通ることを、テストで確かめてある */
export function sourceOf(definition: unknown): Source {
  const result = parseInstrument(definition);
  if (!result.ok) throw new Error(`定義を読めません: ${result.diagnostics.map(({ where, message }) => `${where} ${message}`).join('、')}`);
  return { definition: definition as InstrumentDefinition, run: createRun(result.instrument) };
}

/** 音を出す側（hooks/stage.ts が、src/audio/output.ts につなぐ）。時刻は、鳴り始めからの秒 */
export interface Sounder {
  /** 鳴らす。前の音は、音の側が止める */
  play(source: Source, tick: number): void;
  /** 止めて、聴こえていた所を返す。もう鳴り終わっていれば `null` */
  stop(): number | null;
  /** いま聴こえている所。もう鳴り終わっていれば `null` */
  place(): number | null;
}

export interface PlayerOptions {
  readonly sounder: Sounder;
  /** いまの時刻（ミリ秒）。ブラウザーでは `performance.now()` */
  readonly now: () => number;
  /** 状態の求め方。テストで、計算できない場合を作るときだけ替える */
  readonly read?: typeof stateAt;
}

/** `still` は止まっている、`move` は動いている、`step` は `Step` の途中を見せている */
export type Motion = 'still' | 'move' | 'step';
/** 移る先: 鳴り始め、1 往復め、鳴り終わり（STP-08） */
export const JUMPS = ['start', 'trip', 'end'] as const;
export type Jump = (typeof JUMPS)[number];

export interface Player {
  readonly source: Source;
  /** いまの時刻の状態。`Step` の途中では、着く先。時刻・計測・解説は、これで書く */
  readonly state: State;
  /** 図に見せる状態。`Step` の途中だけ、`state` と違う */
  readonly shown: State;
  readonly motion: Motion;
  readonly speed: Speed;
  readonly unit: StepUnit;
  /** 1x で動いているか。図は、いまの形の代わりに、動いた範囲と、ゆっくり動かした形を見せる（UI-06） */
  readonly isFast: boolean;
  /** 音の時計で動いているか */
  readonly isSounding: boolean;
  /** OS で「視差効果を減らす」を選んでいるか（UI-15） */
  readonly isCalm: boolean;
  /** 最後に移ろうとした時刻か定義を、計算できなかったか（ENG-07） */
  readonly hasFailed: boolean;

  /** 「弾く」「たたく」。いつも時刻 0 から（STP-06） */
  begin(): void;
  pause(): void;
  /** いまの時刻から動かす。鳴り終わりでは、何もしない */
  resume(): void;
  step(): void;
  stepBack(): void;
  jump(to: Jump): void;
  seek(tick: number): void;
  setSpeed(speed: Speed): void;
  setUnit(unit: StepUnit): void;
  /** 別のものを、時刻 0 で止めて見せる */
  open(source: Source): void;
  setCalm(isCalm: boolean): void;
  /** 音を出せなくなった。最後に聴こえていた所（秒）から、音なしのまま、ふつうの時計で動かす（AUD-06） */
  silence(seconds: number): void;
  /** 描き替えのたびに呼ぶ。いまの時刻まで進める */
  advance(): void;
}

/** `Step` の途中を見せる時間（ミリ秒）。0.1 秒は、数十往復もするので、見せない */
const STEP_TIMES: Readonly<Record<StepUnit, number>> = { eighth: 300, 'round-trip': 1000, tenth: 0 };

/** いまの動き。since は、始めたときの時計（ミリ秒） */
type Move =
  | { readonly kind: 'sound' }
  | { readonly kind: 'clock'; readonly from: number; readonly since: number }
  | { readonly kind: 'step'; readonly from: number; readonly since: number; readonly time: number };

export function createPlayer(first: Source, { sounder, now, read = stateAt }: PlayerOptions): Player {
  let source = first;
  let state = begun(read(first.run, 0));
  let shown = state;
  let speed: Speed = 1;
  let unit: StepUnit = 'eighth';
  let move: Move | null = null;
  let isCalm = false;
  let hasFailed = false;

  /** 時刻 tick の状態にする。計算できなければ、見せていたもののままにして `false`（ENG-07） */
  function land(tick: number, next = source): boolean {
    const result = read(next.run, tick);
    hasFailed = !result.ok;
    if (result.ok) {
      source = next;
      state = shown = result.state;
    }
    return result.ok;
  }

  // 1 つの操作で、音を始めるか止めるのは、多くても 1 回にする（AD-22）。
  // 時刻が要る操作は `halt`、要らない操作は `cut` で止める。鳴らし直すときは、止めずに `go` で始める。前の音は、音の側が止める
  /** 動きをやめて、いまの刻みを返す。動いていれば、止めた所。`Step` の途中なら、着く先 */
  function halt(): number {
    const was = move;
    move = null;
    if (was?.kind === 'sound') return tickOf(sounder.stop());
    return was?.kind === 'clock' ? tickOf(secondsOn(was)) : state.tick;
  }
  function cut(): void {
    if (move?.kind === 'sound') sounder.stop();
    move = null;
  }
  /** 音の側が `null` を返すのは、もう鳴り終わったとき */
  const tickOf = (seconds: number | null): number => (seconds === null ? source.run.end : tickAt(source.run, seconds));
  const secondsOn = ({ from, since }: Extract<Move, { kind: 'clock' }>): number => from + (now() - since) / 1000 / speed;

  /** tick から動かす。いま鳴っていれば、その音は、音の側が止める */
  function go(tick: number): void {
    if (!land(tick) || tick === source.run.end) {
      cut();
    } else if (speed === 1) {
      move = { kind: 'sound' };
      sounder.play(source, tick);
    } else {
      // 遅い速さに替えるときは、先に `halt` で止めてあるので、ここで鳴っていることは無い
      move = { kind: 'clock', from: state.seconds, since: now() };
    }
  }
  function stay(tick: number): void {
    cut();
    land(tick);
  }
  /** `Step` の途中を見せるのを、やめる */
  function arrive(): void {
    move = null;
    shown = state;
  }

  return {
    get source() { return source; },
    get state() { return state; },
    get shown() { return shown; },
    get motion() { return move === null ? 'still' : move.kind === 'step' ? 'step' : 'move'; },
    get speed() { return speed; },
    get unit() { return unit; },
    get isFast() { return speed === 1 && move !== null && move.kind !== 'step'; },
    get isSounding() { return move?.kind === 'sound'; },
    get isCalm() { return isCalm; },
    get hasFailed() { return hasFailed; },

    begin: () => go(0),
    pause() {
      if (move?.kind === 'step') arrive();
      else if (move !== null) stay(halt());
    },
    resume() {
      if (move === null || move.kind === 'step') go(halt());
    },
    step() {
      const from = halt();
      const middle = read(source.run, from);
      if (!land(nextMark(source.run, from, unit)) || isCalm || STEP_TIMES[unit] === 0 || state.tick === from || !middle.ok) return;
      shown = middle.state;
      move = { kind: 'step', from, since: now(), time: STEP_TIMES[unit] };
    },
    stepBack: () => stay(previousMark(source.run, halt(), unit)),
    jump(to) {
      const { roundTrip, end } = source.run;
      stay({ start: 0, trip: roundTrip, end }[to]);
    },
    seek: stay,
    setSpeed(next) {
      if (move === null || move.kind === 'step') {
        arrive();
        speed = next;
      } else if (next !== speed) {
        const tick = halt();
        speed = next;
        go(tick);
      }
    },
    setUnit: (next) => void (unit = next),
    open(next) {
      cut();
      land(0, next);
    },
    setCalm(next) {
      isCalm = next;
      if (isCalm && move?.kind === 'step') arrive();
    },
    silence(seconds) {
      if (move?.kind === 'sound') move = { kind: 'clock', from: seconds, since: now() };
    },
    advance() {
      if (move === null) return;
      if (move.kind === 'step') {
        const share = (now() - move.since) / move.time;
        if (share >= 1) return arrive();
        const middle = read(source.run, Math.round(move.from + (state.tick - move.from) * Math.max(share, 0)));
        if (middle.ok && middle.state.tick !== shown.tick) shown = middle.state;
        return;
      }
      // 音の時計から、ふつうの時計に替わっても、前に見せた時刻より前には戻さない
      const tick = Math.max(tickOf(move.kind === 'sound' ? sounder.place() : secondsOn(move)), state.tick);
      if (tick !== state.tick && !land(tick)) cut();
      else if (tick === source.run.end) move = null; // 音は、ひとりでに終わる
    },
  };
}

/** 初めに見せる状態。実験の定義の時刻 0 なので、計算できないことは無い */
function begun(result: ReturnType<typeof stateAt>): State {
  if (!result.ok) throw new Error('鳴り始めを計算できません');
  return result.state;
}
