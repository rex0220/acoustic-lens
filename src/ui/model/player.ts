// 再生: 見ている側と時刻と、動き（STP-01〜08、UI-02・UI-12・UI-14、docs/architecture.md 5.5・5.11）。状態は、そのつど `stateAt` で求め、履歴は持たない。
// React と DOM は使わない。時計と音は、外から受け取る。
import { nextMark, previousMark, type State, stateAt, type StepUnit, tickAt } from '../../engine';
import { FIRST_UNIT } from '../../share/look';
import { type Choice, type SettingKey, standardOf, type Values } from '../../share/settings';
import { adjusted, openPair, type Pair, rebuilt, type Side, turnedInto, viewedIn } from './rebuild';
import type { Source } from './source';

/** 実際の何分の 1 の速さで動かすか。1 だけ、音が出る（AUD-04） */
export const SPEEDS = [1, 200, 1000] as const;
export type Speed = (typeof SPEEDS)[number];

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
/** 移る先: 鳴り始め、1 往復め（吹く管では、吹き終わり。P50）、鳴り終わり（STP-08） */
export const JUMPS = ['start', 'trip', 'end'] as const;
export type Jump = (typeof JUMPS)[number];

/** スライダーで変える値 */
export type SliderKey = 'length' | 'at' | 'blow';

export interface Player {
  /** 聴き比べる 2 つと、見ている側。決まっていない組み替えがあれば、決めた後のもの */
  readonly pair: Pair;
  /** 見ている側 */
  readonly source: Source;
  /** いまの時刻の状態。`Step` の途中では、着く先。時刻・計測・解説は、これで書く */
  readonly state: State;
  /** 図に見せる状態。`Step` の途中だけ、`state` と違う */
  readonly shown: State;
  readonly motion: Motion;
  /** 動いているか、いまの組み替えが決まったら動き出すか */
  readonly isGoing: boolean;
  /** 描き替えのたびに `advance` を呼ぶ要があるか */
  readonly isBusy: boolean;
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

  /** 「弾く」「たたく」「吹く」。いつも時刻 0 から（STP-06） */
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
  /** 別のものを、止めて見せる。`before` は、聴き比べる「前」。`at` は、見る側と時刻。省くと、「後」の時刻 0 */
  open(after: Source, before?: Source | null, at?: { readonly side: Side; readonly tick: number }): void;
  /** 「前の音」「後の音」。見る側を替えて、1x で時刻 0 から鳴らす */
  listen(side: Side): void;
  /** スライダーを動かした。`isHeld` は、指やマウスで押さえている間。離すか、押さえていなければ 0.5 秒たつまで、決めない（5.11） */
  adjust(key: SliderKey, value: number, isHeld: boolean): void;
  /** スライダーを離した。決まっていない組み替えが、そのスライダーのものなら、決める（1C-05）。名前を省くと、どのスライダーのものでも決める */
  settle(key?: SliderKey): void;
  /** 値を 1 つ決める。範囲の中の値だけを渡す */
  set<Key extends SettingKey>(key: Key, value: Values[Key]): void;
  /** 値を 1 つ、標準に戻す */
  restore(key: SettingKey): void;
  /** 種類か、鳴らし方を替える */
  turnInto(choice: Choice): void;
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

/** キーで動かしたスライダーを、最後の操作から何ミリ秒で決めるか */
const SETTLE_TIME = 500;
/** 決まっていない組み替え（5.11） */
interface Draft {
  readonly key: SliderKey;
  /** 始める前の、2 つと状態 */
  readonly origin: Pair;
  readonly state: State;
  /** 始める前に、動いていたか */
  readonly wasMoving: boolean;
  /** 決める時刻（ミリ秒）。押さえている間は `null` */
  readonly until: number | null;
}

export function createPlayer(first: Source, { sounder, now, read = stateAt }: PlayerOptions): Player {
  let pair = openPair(first, null);
  let source = first;
  let draft: Draft | null = null;
  let state = begun(read(first.run, 0));
  let shown = state;
  let speed: Speed = 1;
  let unit = FIRST_UNIT;
  let move: Move | null = null;
  let isCalm = false;
  let hasFailed = false;

  /** 時刻 tick の状態にする。計算できなければ、見せていたもののままにして `false`（ENG-07） */
  function land(tick: number, next = pair): boolean {
    const result = read(viewedIn(next).run, tick);
    hasFailed = !result.ok;
    if (result.ok) show(next, result.state);
    return result.ok;
  }
  function show(next: Pair, now: State): void {
    pair = next;
    source = viewedIn(next);
    state = shown = now;
  }

  // 1 つの操作で、音を始めるか止めるのは、多くても 1 回にする（AD-22）。
  // 時刻が要る操作は `halt`、要らない操作は `cut` で止める。鳴らし直すときは、止めずに `go` で始める。前の音は、音の側が止める
  /** 動きをやめて、いまの刻みを返す。動いていれば、止めた所。`Step` の途中なら、着く先 */
  function halt(): number {
    const was = move;
    rest();
    if (was?.kind === 'sound') return tickOf(sounder.stop());
    return was?.kind === 'clock' ? tickOf(secondsOn(was)) : state.tick;
  }
  function cut(): void {
    if (move?.kind === 'sound') sounder.stop();
    rest();
  }
  /** 止まっている間は、図と時刻が、いつも同じ状態を見せる（1C-04） */
  function rest(): void {
    move = null;
    shown = state;
  }
  /** 音の側が `null` を返すのは、もう鳴り終わったとき */
  const tickOf = (seconds: number | null): number => (seconds === null ? source.run.end : tickAt(source.run, seconds));
  const secondsOn = ({ from, since }: Extract<Move, { kind: 'clock' }>): number => from + (now() - since) / 1000 / speed;

  /** tick から動かす。いま鳴っていれば、その音は、音の側が止める */
  function go(tick: number, next = pair): void {
    if (!land(tick, next) || tick === source.run.end) {
      cut();
    } else if (speed === 1) {
      move = { kind: 'sound' };
      sounder.play(source, tick);
    } else {
      // 遅い速さに替えるときは、先に `halt` で止めてあるので、ここで鳴っていることは無い
      move = { kind: 'clock', from: state.seconds, since: now() };
    }
  }
  function stay(tick: number, next = pair): void {
    cut();
    land(tick, next);
  }
  const isMoving = (): boolean => move !== null && move.kind !== 'step';

  /** 決まっていない組み替えを、決める。時刻は 0 で、止まったまま。返すのは、始める前に動いていたか。動かすのは、呼んだ側 */
  function conclude(): boolean {
    const wasMoving = draft?.wasMoving === true;
    draft = null;
    return wasMoving;
  }
  function settle(): void {
    if (conclude()) go(0);
  }
  /** 見ているものを、組み替える。動いていたなら、時刻 0 から動かす */
  function change(make: (viewed: Source) => Source, key: SettingKey | null): void {
    const wasUndecided = draft !== null;
    const wasMoving = conclude() || isMoving();
    const next = rebuilt(pair, make(source), key);
    if (next === pair && !wasUndecided) return; // 同じ値なら、鳴っている音も、そのまま
    if (wasMoving) go(0, next);
    else stay(0, next);
  }

  return {
    get pair() { return pair; },
    get source() { return source; },
    get state() { return state; },
    get shown() { return shown; },
    get motion() { return move === null ? 'still' : move.kind === 'step' ? 'step' : 'move'; },
    get isGoing() { return isMoving() || draft?.wasMoving === true; },
    get isBusy() { return move !== null || (draft !== null && draft.until !== null); },
    get speed() { return speed; },
    get unit() { return unit; },
    get isFast() { return speed === 1 && move !== null && move.kind !== 'step'; },
    get isSounding() { return move?.kind === 'sound'; },
    get isCalm() { return isCalm; },
    get hasFailed() { return hasFailed; },

    begin() {
      conclude();
      go(0);
    },
    pause() {
      conclude();
      if (move?.kind === 'step') rest();
      else if (move !== null) stay(halt());
    },
    resume() {
      conclude();
      if (move === null || move.kind === 'step') go(halt());
    },
    step() {
      conclude();
      const from = halt();
      const middle = read(source.run, from);
      if (!land(nextMark(source.run, from, unit)) || isCalm || STEP_TIMES[unit] === 0 || state.tick === from || !middle.ok) return;
      shown = middle.state;
      move = { kind: 'step', from, since: now(), time: STEP_TIMES[unit] };
    },
    stepBack() {
      conclude();
      stay(previousMark(source.run, halt(), unit));
    },
    jump(to) {
      conclude();
      const { roundTrip, blowEnd, end } = source.run;
      stay({ start: 0, trip: blowEnd ?? roundTrip, end }[to]);
    },
    seek(tick) {
      conclude();
      stay(tick);
    },
    setSpeed(next) {
      if (conclude()) {
        speed = next;
        go(0);
      } else if (move === null || move.kind === 'step') {
        rest();
        speed = next;
      } else if (next !== speed) {
        const tick = halt();
        speed = next;
        go(tick);
      }
    },
    setUnit: (next) => void (unit = next),
    open(after, before = null, { side, tick } = { side: 'after', tick: 0 }) {
      if (draft !== null) show(draft.origin, draft.state); // 捨てる
      draft = null;
      stay(tick, { ...openPair(after, before), side });
    },
    listen(side) {
      conclude();
      if (side === 'before' && pair.before === null) return;
      speed = 1;
      go(0, { ...pair, side });
    },
    adjust(key, value, isHeld) {
      if (draft?.key !== key) {
        const wasMoving = conclude() || isMoving();
        cut();
        draft = { key, origin: pair, state, wasMoving, until: null };
      }
      const { origin } = draft;
      if (land(0, rebuilt(origin, adjusted(viewedIn(origin), { [key]: value }), key))) {
        draft = { ...draft, until: isHeld ? null : now() + SETTLE_TIME };
      } else {
        show(origin, draft.state); // 組み替える前に戻して、止める
        draft = null;
      }
    },
    settle(key) {
      if (key === undefined || draft?.key === key) settle();
    },
    set: (key, value) => change((viewed) => adjusted(viewed, { [key]: value }), key),
    restore: (key) => change((viewed) => adjusted(viewed, { [key]: standardOf(viewed.definition)[key] }), null),
    turnInto: (choice) => change((viewed) => turnedInto(viewed, choice), null),
    setCalm(next) {
      isCalm = next;
      if (isCalm && move?.kind === 'step') rest();
    },
    silence(seconds) {
      if (move?.kind === 'sound') move = { kind: 'clock', from: seconds, since: now() };
    },
    advance() {
      if (draft !== null && draft.until !== null && now() >= draft.until) return settle();
      if (move === null) return;
      if (move.kind === 'step') {
        const share = (now() - move.since) / move.time;
        if (share >= 1) return rest();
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
