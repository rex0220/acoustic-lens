// いまの場面を選び、解説に書く値を集める（UI-10、docs/architecture.md 5.9）。
import { arrivalsOf, energyOf, harmonicsOf, type InstrumentDefinition, kindOf, nextMark, previousMark, pressureOf, type Run, shapeOf, type State, stateAt, type StepUnit } from '../engine';
import { returnedOf } from './compare';
import { headsOf, turningEndOf } from './heads';
import { beatAt, levelAt } from './loudness';
import { voicedOf } from './overtones';
import { gapOf, noteOf } from './pitch';
import type { Bounce, Overtones, Scene, Story } from './story';

/** 解説するもの。同じ値からは、いつも同じ解説になる */
export interface Situation {
  readonly definition: InstrumentDefinition;
  readonly run: Run;
  readonly state: State;
  readonly unit: StepUnit;
  /** 動いているときの、実際の何分の 1 の速さか。止まっていれば `null` */
  readonly speed: number | null;
}

/** 鳴り始めと、たたき終わりの状態は、いつも計算できる */
function stateIn(run: Run, tick: number): State {
  const result = stateAt(run, tick);
  if (!result.ok) throw new Error('鳴り始めを計算できません');
  return result.state;
}

export const explain = (situation: Situation): Story => ({ kind: kindOf(situation.definition), scene: sceneOf(situation) });

/** 上から順に見て、初めに当てはまった場面 */
function sceneOf(situation: Situation): Scene {
  const { definition, run, state, unit, speed } = situation;
  const { tick } = state;
  const { roundTrip, tapEnd, end } = run;
  const isPipe = definition.bodies[0].type === 'pipe';
  if (run.blowEnd !== null) return tick === 0 && speed === null ? begun(situation) : { kind: 'unwritten' };
  if (speed === 1) return playing(situation);
  if (speed !== null) return { kind: 'slow', trip: Math.floor(tick / roundTrip) + 1, tripTime: roundTrip * run.tickSeconds, speed };
  if (tick === end) return ended(situation);
  if (tick === 0) return begun(situation);
  if (unit === 'tenth' && tick >= tapEnd) return tenth(situation);
  const first = nextMark(run, tapEnd, 'eighth');
  if (isPipe && tick >= first && (tick - first) % roundTrip === 0) return counted(situation, first);
  if (tick % roundTrip === 0) return returned(situation);
  const bounce = bounceOf(situation);
  return bounce === null ? travelling(situation) : { kind: 'bounced', bounce };
}

const isFadingIn = ({ bodies }: InstrumentDefinition): boolean => bodies.some(({ decay }) => decay !== null);
const hasCorrectionIn = ({ bodies: [body] }: InstrumentDefinition): boolean => body.type === 'pipe' && body.endCorrection;
const tripTimeOf = ({ length, waveSpeed }: Run['bodies'][number]): number => (2 * length) / waveSpeed;

function overtonesOf({ definition, run, state }: Situation, isOver = false): Overtones {
  const voices = voicedOf(definition, harmonicsOf(state).bodies, harmonicsOf(stateIn(run, run.tapEnd)).bodies);
  return { voices, course: isOver ? null : isFadingIn(definition) ? 'fading' : 'steady' };
}

function playing(situation: Situation): Scene {
  const { definition, run } = situation;
  const fundamentals = run.bodies.map(({ fundamental }) => fundamental);
  const [one, other] = fundamentals;
  return {
    kind: 'playing', fundamentals, note: noteOf(one!), gap: other === undefined ? null : gapOf(one!, other),
    tripTime: tripTimeOf(run.bodies[0]!), hasCorrection: hasCorrectionIn(definition), overtones: overtonesOf(situation),
  };
}

function ended(situation: Situation): Scene {
  const { definition, run, state } = situation;
  return { kind: 'end', time: state.seconds, trips: run.end / run.roundTrip, isFading: isFadingIn(definition), overtones: overtonesOf(situation, true) };
}

function begun({ definition: { bodies } }: Situation): Scene {
  const [body] = bodies;
  if (body.type === 'pipe') {
    const hasCorrection = body.endCorrection;
    return body.blow ? { kind: 'blow', pressure: body.blow.pressure, duration: body.blow.duration, hasCorrection } : { kind: 'tap', pressure: body.tap.pressure, duration: body.tap.duration / 1000, hasCorrection };
  }
  const plucks = bodies.flatMap((each) => (each.type === 'string' ? [{ at: each.pluck.at, height: each.pluck.height / 1000 }] : []));
  const [one, other] = plucks;
  return { kind: 'pulled', plucks: other !== undefined && one!.at === other.at && one!.height === other.height ? [one!] : plucks };
}

function tenth({ definition, run, state }: Situation): Scene {
  const { bodies, roundTrip, tapEnd } = run;
  const energyAt = (at: State): number => bodies.reduce((sum, _, index) => sum + energyOf(at, index).total, 0);
  const [one, other] = bodies;
  const gap = other === undefined ? null : gapOf(one!.fundamental, other.fundamental);
  const isBeating = gap?.kind === 'near' || gap?.kind === 'beat';
  return {
    kind: 'tenth', time: state.seconds, trips: state.tick / roundTrip, isFading: isFadingIn(definition),
    level: gap === null || isBeating ? levelAt(run, state.seconds, 1 / one!.fundamental) : null,
    energy: energyAt(state) / energyAt(stateIn(run, tapEnd)),
    beat: isBeating ? beatAt(gap, state.seconds) : null,
  };
}

/** 「この間」（1 つ前の 1/8 の目盛りから、いままで）に、端に着いた波。無ければ `null` */
function bounceOf({ run, state }: Situation): Bounce | null {
  const from = previousMark(run, state.tick, 'eighth');
  const arrivals = arrivalsOf(run, from, state.tick);
  return arrivals.length === 0 ? null : { from: from * run.tickSeconds, to: state.seconds, arrivals };
}

/** 管の、数え始めか、そこから 1 往復ずつの所。音圧の曲線で比べる */
function counted(situation: Situation, first: number): Scene {
  const { definition, run, state } = situation;
  const bounce = bounceOf(situation);
  const isFading = isFadingIn(definition);
  const trips = (state.tick - first) / run.roundTrip;
  if (trips === 0) return { kind: 'counting', isFading, bounce };
  const isFlipped = kindOf(definition) === 'closed' && trips % 2 === 1;
  const pressureAt = (at: State): Float64Array => pressureOf(at, 0)!.total;
  return { kind: 'counted', trips, isFlipped, returned: returnedOf(pressureAt(stateIn(run, first)), pressureAt(state), { isFlipped, isFading }), bounce };
}

/** 往復の節目 */
function returned(situation: Situation): Scene {
  const { definition, run, state } = situation;
  const bounce = bounceOf(situation);
  const [one, other] = run.bodies;
  const [trips, tripTime, fundamental] = [state.tick / run.roundTrip, tripTimeOf(one!), one!.fundamental];
  if (definition.bodies[0].type === 'pipe') return { kind: 'front', trips, time: state.seconds, tripTime, fundamental, bounce };
  return {
    kind: 'triangle', trips, tripTime, fundamental, bounce,
    returned: returnedOf(shapeOf(stateIn(run, 0), 0).total, shapeOf(state, 0).total, { isFading: definition.bodies[0].decay !== null }),
    other: other === undefined ? null : { tripTime: tripTimeOf(other), gap: gapOf(fundamental, other.fundamental) },
  };
}

function travelling({ definition: { bodies }, run, state }: Situation): Scene {
  const [body] = bodies;
  if (body.type === 'pipe' && body.tap && state.tick < run.tapEnd) return { kind: 'tapping', front: Math.min(run.bodies[0]!.waveSpeed * state.seconds, body.length), until: body.tap.duration / 1000 };
  const [first, ...rest] = headsOf(run, state, bodies.map(({ length }) => length));
  if (first === undefined) return { kind: 'turning', end: turningEndOf(state) };
  const heads = [first, ...rest] as const;
  const soonest = heads.reduce((best, head) => (head.time < best.time ? head : best));
  // 真ん中を弾いた弦では、両方の端に同時に着く
  const isBoth = heads.some(({ index, way, time }) => index === soonest.index && way !== soonest.way && Math.abs(time - soonest.time) <= run.tickSeconds);
  return { kind: 'travelling', heads, next: { index: soonest.index, time: soonest.time, end: isBoth ? 'both' : soonest.way } };
}
