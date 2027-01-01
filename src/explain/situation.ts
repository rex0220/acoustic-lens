// 解説するものと、どの場面でも使う値（docs/architecture.md 5.9・7.9）。
import { arrivalsOf, harmonicsOf, type InstrumentDefinition, previousMark, type Run, soundingOf, type State, stateAt, type StepUnit } from '../engine';
import { voicedOf } from './overtones';
import type { Bounce, Overtones } from './story';

/** 解説するもの。同じ値からは、いつも同じ解説になる */
export interface Situation {
  readonly definition: InstrumentDefinition;
  readonly run: Run;
  readonly state: State;
  readonly unit: StepUnit;
  /** 動いているときの、実際の何分の 1 の速さか。止まっていれば `null` */
  readonly speed: number | null;
}

/** 鳴り始め、たたき終わり、吹き終わりの状態は、いつも計算できる */
export function stateIn(run: Run, tick: number): State {
  const result = stateAt(run, tick);
  if (!result.ok) throw new Error('鳴り始めを計算できません');
  return result.state;
}
/** ここから後は、何も足されない。弦は鳴り始め、管はたたき終わりか、吹き終わり */
export const freeFrom = ({ blowEnd, tapEnd }: Run): number => blowEnd ?? tapEnd;
export const isBlowing = ({ run, state }: Situation): boolean => run.blowEnd !== null && state.tick < run.blowEnd;
export const isFadingIn = ({ bodies }: InstrumentDefinition): boolean => bodies.some(({ decay }) => decay !== null);
export const hasCorrectionIn = ({ bodies: [body] }: InstrumentDefinition): boolean => body.type === 'pipe' && body.endCorrection;

export function overtonesOf(situation: Situation, isOver = false): Overtones {
  const { definition, run, state } = situation;
  const now = harmonicsOf(state).bodies;
  const blowing = isBlowing(situation);
  // 息が弱まる間にも、高い倍音は減るので、吹き終わりではなく、その前の、続いているときの値と比べる
  const first = blowing ? now : harmonicsOf(stateIn(run, run.blowEnd === null ? run.tapEnd : run.blowEnd - 1)).bodies;
  const voices = voicedOf(definition, now, first, soundingOf(state)?.overtone ?? null);
  return { voices, course: isOver ? null : blowing ? 'blown' : isFadingIn(definition) ? 'fading' : 'steady' };
}

/** 「この間」（1 つ前の 1/8 の目盛りから、いままで）に、端に着いた波。無ければ `null` */
export function bounceOf(situation: Situation): Bounce | null {
  const { run, state } = situation;
  const from = previousMark(run, state.tick, 'eighth');
  const arrivals = arrivalsOf(run, from, state.tick);
  return arrivals.length === 0 ? null : { from: from * run.tickSeconds, to: state.seconds, arrivals, isBlown: isBlowing(situation) };
}
