// 吹く管だけの場面（UI-19・UI-20、docs/architecture.md 7.9）。
import { breathOf, energyOf, type Run, soundingOf, type Steady, steadyOf } from '../engine';
import { noteOf } from './pitch';
import { bounceOf, hasCorrectionIn, isBlowing, isFadingIn, overtonesOf, type Situation, stateIn } from './situation';
import type { Growth, Reach, Scene } from './story';

/** 鳴っている管の値 */
type Sounding = Steady & { readonly sound: NonNullable<Steady['sound']> };
const isSounding = (steady: Steady): steady is Sounding => steady.sound !== null;

/** 上から順に見て、初めに当てはまった場面。弦と、たたく管と同じ場面を使う所と、吹く管でないときは `null` */
export function blownSceneOf(situation: Situation): Scene | null {
  const { run, state: { tick, seconds }, unit, speed } = situation;
  const steady = steadyOf(run);
  if (steady === null || run.blowEnd === null) return null;
  if (speed === 1) return isSounding(steady) ? playing(situation, steady) : silent(situation, steady);
  if (speed !== null || tick === 0) return null;
  if (!isSounding(steady)) return silent(situation, steady);
  if (tick > run.blowEnd) return null;
  if (tick === run.blowEnd) return released(situation, steady);
  if (unit === 'tenth') return growing(situation, steady);
  const bounce = bounceOf(situation);
  const reach = reachOf(run, steady);
  if (tick % run.roundTrip === 0) return { kind: 'lap', trips: tick / run.roundTrip, time: seconds, reach, bounce };
  if (bounce !== null) return { kind: 'bounced', bounce };
  const { flow, inward } = breathOf(situation.state)!;
  return { kind: 'mouth', flow, inward, reach };
}

/** 息が届く時間は、吹いている間、変わらない */
function reachOf(run: Run, { sound: { pitch, overtone } }: Sounding): Reach {
  const { delay } = breathOf(stateIn(run, 0))!;
  return { delay, number: overtone, share: delay * pitch, first: (delay * pitch) / overtone };
}
const growthAt = (tick: number, { trend, grownTick }: Steady): Growth => (trend === 'growing' ? 'unfinished' : grownTick !== null && tick >= grownTick ? 'lasting' : 'rising');

function playing(situation: Situation, steady: Sounding): Scene {
  const { definition, run, state } = situation;
  const { pitch, overtone } = soundingOf(state)!;
  const isBlown = isBlowing(situation);
  const growth = growthAt(state.tick, steady);
  const overtones = overtonesOf(situation);
  return {
    kind: 'blown', pitch, note: noteOf(pitch), number: overtone, natural: overtone * run.bodies[0]!.fundamental,
    course: isBlown ? growth : isFadingIn(definition) ? 'fading' : 'ringing',
    reach: isBlown ? reachOf(run, steady) : null, hasCorrection: hasCorrectionIn(definition),
    overtones: isBlown && growth === 'lasting' ? { ...overtones, course: 'lasting' } : overtones,
  };
}

/** わけは、足す分と失われる分の大小で決める。0.2 秒前との比では、ゆっくり育つものを、逆に書いてしまう（2D-01） */
function silent({ definition: { bodies: [body] } }: Situation, { isGaining }: Steady): Scene {
  return { kind: 'silent', why: isGaining ? 'late' : 'losing', duration: body.type === 'pipe' && body.blow ? body.blow.duration : 0 };
}

function released({ definition: { bodies: [body] }, state }: Situation, { trend, sound: { pitch } }: Sounding): Scene {
  const { overtone, pitch: natural } = soundingOf(state)!;
  return { kind: 'released', isUnfinished: trend === 'growing', decay: body.decay, number: overtone, pitch, natural };
}

/** 大きさは、管の中のエネルギーの平方根で比べる。エネルギーは、1 周期の間、ほとんど変わらない */
function growing({ definition, run, state }: Situation, steady: Sounding): Scene {
  const { tick, fed, lost } = steady;
  const share = Math.sqrt(energyOf(state, 0).total / energyOf(stateIn(run, tick), 0).total);
  // 測る所の終わりから先は、息を弱めている（2D-02）
  const growth = state.tick > tick ? 'easing' : growthAt(state.tick, steady);
  return { kind: 'growing', time: state.seconds, trips: state.tick / run.roundTrip, growth, fade: (run.blowEnd! - tick) * run.tickSeconds, share, fed, vortex: lost.vortex, pipe: isFadingIn(definition) ? lost.pipe : null };
}
