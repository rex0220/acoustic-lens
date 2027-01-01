// 吹く管の解説のテストで、両方が使う部品（設計書 7.9）。
import { type InstrumentDefinition, nextMark, type Run, type StepUnit, tickAt } from '../src/engine';
import { explain, type Scene } from '../src/explain';
import { type Language, tellStory, TEXTS } from '../src/text';
import { blown, instrument, type Json, range, runOf, stateOf } from './helpers';

type SceneOf<Name extends Scene['kind']> = Extract<Scene, { kind: Name }>;
export const closed = (pressure: number, changes: Json = {}): Json => blown(pressure, { left: 'closed', ...changes });
/** 長い閉管。15 倍音で鳴る（P56） */
export const HIGH = closed(1200, { length: 1.5, decay: 2 });
/** 鳴るが、2 秒では育ちきらない（P58） */
export const SLOW = blown(80, { length: 1 });

export function book(body: Json) {
  const definition = instrument([body]) as unknown as InstrumentDefinition;
  const run = runOf(body);
  const at = (tick: number, unit: StepUnit = 'eighth', speed: number | null = null) => explain({ definition, run, state: stateOf(run, tick), unit, speed });
  const sceneAt = <Name extends Scene['kind']>(kind: Name, ...rest: Parameters<typeof at>): SceneOf<Name> => {
    const { scene } = at(...rest);
    if (scene.kind !== kind) throw new Error(`刻み ${rest[0]} の場面は ${kind} でなく ${scene.kind}`);
    return scene as SceneOf<Name>;
  };
  const tell = (tick: number, unit: StepUnit = 'eighth', speed: number | null = null, language: Language = 'ja') => tellStory(at(tick, unit, speed), TEXTS[language]);
  const text = (...rest: Parameters<typeof tell>): string => [tell(...rest).title, ...tell(...rest).paragraphs].join('\n');
  return { definition, run, at, sceneAt, tell, text, blowEnd: run.blowEnd!, eighth: run.roundTrip / 16, when: (seconds: number): number => tickAt(run, seconds) };
}
/** 続いている音の、ある往復の節目 */
export const lapOf = ({ roundTrip, tickSeconds }: Run): number => Math.round(1 / tickSeconds / roundTrip) * roundTrip;
export const UNITS = [['eighth', null], ['round-trip', null], ['tenth', null], ['eighth', 1], ['tenth', 200], ['round-trip', 1000]] as const;
/** 吹き始めから鳴り終わりまでの、いろいろな時刻。目盛りと、そのとなり */
export function ticksOf({ run, blowEnd, eighth }: ReturnType<typeof book>): number[] {
  const lap = lapOf(run);
  const near = [0, lap, blowEnd, nextMark(run, blowEnd, 'eighth'), nextMark(run, blowEnd, 'round-trip')].flatMap((from) => range(0, 18).flatMap((k) => [from + k * eighth - 1, from + k * eighth, from + k * eighth + 1]));
  return [...new Set([...near, ...range(1, 24).map((k) => tickAt(run, k / 10)), run.end - 1, run.end])].filter((tick) => tick >= 0 && tick <= run.end);
}
