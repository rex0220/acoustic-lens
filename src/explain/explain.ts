// いまの場面を選び、解説に書く値を集める（UI-10、docs/architecture.md 5.9・8.8）。
import { energyOf, isStiff, kindOf, nextMark, pressureOf, type Run, shapeOf, soundingOf, type State, steadyOf } from '../engine';
import { blownSceneOf } from './blown';
import { returnedOf } from './compare';
import { headsOf, nextHeadsOf, turningEndOf } from './heads';
import { beatAt, levelAt } from './loudness';
import { gapOf, noteOf } from './pitch';
import { bounceOf, freeFrom, hasCorrectionIn, isBlowing, isFadingIn, overtonesOf, type Situation, stateIn } from './situation';
import { exampleOf } from './stiff';
import type { Scene, Story } from './story';

export const explain = (situation: Situation): Story => ({ kind: kindOf(situation.definition), isStiff: isStiff(situation.definition), scene: sceneOf(situation) });

/** 上から順に見て、初めに当てはまった場面。吹く管では、先に、吹く管だけの場面を見る（7.9）。残るのは、遅い速さ、鳴り始め、吹き終わりの後 */
const sceneOf = (situation: Situation): Scene => blownSceneOf(situation) ?? sharedSceneOf(situation);
function sharedSceneOf(situation: Situation): Scene {
  const { definition, run, state, unit, speed } = situation;
  const { tick } = state;
  const { roundTrip, end } = run;
  const free = freeFrom(run);
  const isPipe = definition.bodies[0].type === 'pipe';
  if (speed === 1) return playing(situation);
  if (speed !== null) return { kind: 'slow', trip: Math.floor(tick / roundTrip) + 1, tripTime: roundTrip * run.tickSeconds, speed, isBlown: isBlowing(situation) };
  if (tick === end) return ended(situation);
  if (tick === 0) return begun(situation);
  if (unit === 'tenth' && tick >= free) return tenth(situation);
  const first = nextMark(run, free, 'eighth');
  if (isPipe && tick >= first && (tick - first) % roundTrip === 0) return counted(situation, first);
  if (tick % roundTrip === 0) return returned(situation);
  const bounce = bounceOf(situation);
  return bounce === null ? travelling(situation) : { kind: 'bounced', bounce };
}

const tripTimeOf = ({ length, waveSpeed }: Run['bodies'][number]): number => (2 * length) / waveSpeed;

/** これより低い音は、ほとんど聴こえない（Hz、P76） */
const LOWEST = 20;
function playing(situation: Situation): Scene {
  const { definition, run, state } = situation;
  const fundamentals = run.bodies.map(({ fundamental }) => fundamental);
  const [one, other] = fundamentals;
  return {
    kind: 'playing', fundamentals, note: noteOf(one!), gap: other === undefined ? null : gapOf(one!, other),
    tripTime: tripTimeOf(run.bodies[0]!), hasCorrection: hasCorrectionIn(definition), overtones: overtonesOf(situation),
    isLow: one! < LOWEST, example: exampleOf(run, state),
  };
}

function ended(situation: Situation): Scene {
  const { definition, run, state } = situation;
  return {
    kind: 'end', time: state.seconds, trips: run.end / run.roundTrip, isFading: isFadingIn(definition), overtones: overtonesOf(situation, true),
    after: run.blowEnd === null ? null : { time: (run.end - run.blowEnd) * run.tickSeconds, number: steadyOf(run)!.sound!.overtone },
  };
}

function begun({ definition }: Situation): Scene {
  const { bodies } = definition;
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
  const { bodies, roundTrip, blowEnd, tickSeconds } = run;
  const ticks = state.tick - (blowEnd ?? 0);
  const energyAt = (at: State): number => bodies.reduce((sum, _, index) => sum + energyOf(at, index).total, 0);
  const [one, other] = bodies;
  const gap = other === undefined ? null : gapOf(one!.fundamental, other.fundamental);
  const isBeating = gap?.kind === 'near' || gap?.kind === 'beat';
  return {
    kind: 'tenth', time: ticks * tickSeconds, trips: ticks / roundTrip, isFading: isFadingIn(definition),
    level: gap === null || isBeating ? levelAt(run, state.seconds, 1 / one!.fundamental) : null,
    energy: energyAt(state) / energyAt(stateIn(run, freeFrom(run))),
    beat: isBeating ? beatAt(gap, state.seconds) : null,
  };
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
  return { kind: 'counted', trips, isFlipped, returned: returnedOf(pressureAt(stateIn(run, first)), pressureAt(state), { isFlipped, isExact: !isFading }), bounce };
}

/** 往復の節目 */
function returned(situation: Situation): Scene {
  const { definition, run, state } = situation;
  const bounce = bounceOf(situation);
  const [one, other] = run.bodies;
  const [trips, tripTime, fundamental] = [state.tick / run.roundTrip, tripTimeOf(one!), one!.fundamental];
  if (definition.bodies[0].type === 'pipe') {
    return { kind: 'front', trips, time: (state.tick - (run.blowEnd ?? 0)) * run.tickSeconds, tripTime, fundamental, number: soundingOf(state)?.overtone ?? 1, bounce };
  }
  const isFading = definition.bodies[0].decay !== null;
  return {
    kind: 'triangle', trips, tripTime, fundamental, bounce, isFading,
    returned: returnedOf(shapeOf(stateIn(run, 0), 0).total, shapeOf(state, 0).total, { isExact: !isFading && !isStiff(definition) }),
    other: other === undefined ? null : { tripTime: tripTimeOf(other), gap: gapOf(fundamental, other.fundamental) },
    example: exampleOf(run, state),
  };
}

function travelling({ definition, run, state }: Situation): Scene {
  const { bodies } = definition;
  const [body] = bodies;
  if (body.type === 'pipe' && body.tap && state.tick < run.tapEnd) return { kind: 'tapping', front: Math.min(run.bodies[0]!.waveSpeed * state.seconds, body.length), until: body.tap.duration / 1000 };
  const [first, ...rest] = run.blowEnd === null ? headsOf(run, state, bodies.map(({ length }) => length)) : nextHeadsOf(run, state, body.length);
  if (first === undefined) return { kind: 'turning', end: turningEndOf(state) };
  const heads = [first, ...rest] as const;
  if (isStiff(definition)) return { kind: 'travelling', heads, next: null };
  const soonest = heads.reduce((best, head) => (head.time < best.time ? head : best));
  // 真ん中を弾いた弦では、両方の端に同時に着く
  const isBoth = heads.some(({ index, way, time }) => index === soonest.index && way !== soonest.way && Math.abs(time - soonest.time) <= run.tickSeconds);
  return { kind: 'travelling', heads, next: { index: soonest.index, time: soonest.time, end: isBoth ? 'both' : soonest.way } };
}
