// 吹く実験の見どころが、仮の値を 20% 増減しても変わらないこと（TST-03・TST-07、設計書 7.11）。1 回が 2 秒ぶんの計算なので、開管と閉管で、テストのファイルを分けて同時に動かす。
import { createRun, peakOf, type Run, type SteadySound, steadyOf } from '../src/engine';
import { compileInstrument } from '../src/engine/definition/compile';
import type { InstrumentDefinition } from '../src/engine/definition/types';
import { type SampleId, SAMPLES } from '../src/samples';
import { type Json, range } from './helpers';

/** 増減する仮の値。初めの 5 つは定義に、あとの 3 つは計算の決まりにある */
const VALUES = ['thickness', 'offset', 'ratio', 'decay', 'damping', '流れの幅', '育ち方', '口での損失'] as const;
/** 息の始まりと終わりを、なめらかにする時間。ほかの値と掛け合わせず、1 つだけで増減する。続いている音には、かからないため */
const EDGE = '立ち上がり';
/** 息が届く時間を決める 2 つ。跳ぶ強さそのものを変えるので、届く時間が同じになるように、吹く強さを直す（要件 TST-03） */
const TRAVELS = ['distance', '伝わる速さ'] as const;
type Factors = Partial<Record<(typeof VALUES)[number] | (typeof TRAVELS)[number] | typeof EDGE, number>>;

/** 増減した計算と、息が届く時間（秒） */
function madeWith(id: SampleId, factors: Factors): { readonly run: Run; readonly delay: number } {
  const by = (name: keyof Factors): number => factors[name] ?? 1;
  const [json] = SAMPLES[id].bodies as unknown as [Json & { blow: Record<string, number> }];
  const { blow } = json;
  const reach = by('distance') / by('伝わる速さ');
  const body = {
    ...json, decay: (json['decay'] as number) * by('decay'), damping: (json['damping'] as number) * by('damping'),
    blow: { ...blow, pressure: blow['pressure']! * reach ** 2, distance: blow['distance']! * by('distance'), thickness: blow['thickness']! * by('thickness'), offset: blow['offset']! * by('offset'), ratio: blow['ratio']! * by('ratio') },
  };
  const instrument = compileInstrument({ ...SAMPLES[id], bodies: [body] } as unknown as InstrumentDefinition);
  const [made] = instrument.bodies;
  const own = made!.blow!;
  // 流れの幅は、計算では「息の厚さの 2/5 倍」。厚さとは別の仮の値として増減するので、厚さの分を戻す（付録 F.1 と同じ）
  const wide = by('流れの幅') / by('thickness');
  const changed = { ...own, fadeTicks: own.fadeTicks * by(EDGE), delay: own.delay / by('伝わる速さ'), growth: own.growth * by('育ち方'), spread: own.spread * wide, push: own.push * wide, opening: own.opening * by('口での損失') ** 2 };
  const run = createRun({ ...instrument, bodies: [{ ...made!, blow: changed }] });
  return { run, delay: changed.delay * run.tickSeconds };
}
/** 書いてあるとおりの 1 とおりと、立ち上がりの 2 とおりと、増減した全部の組み合わせ（2 の 8 乗と、2 の 2 乗） */
const LISTS: readonly Factors[] = [{}, { [EDGE]: 0.8 }, { [EDGE]: 1.2 }, ...[VALUES, TRAVELS].flatMap((names) => range(0, 2 ** names.length).map((bits) => Object.fromEntries(names.map((name, i) => [name, (bits >> i) & 1 ? 1.2 : 0.8]))))];

export interface Outcome {
  readonly label: string;
  /** 息が届く時間（秒） */
  readonly delay: number;
  readonly sound: SteadySound | null;
  /** 聴く音の頭（Pa） */
  readonly peak: number;
}
/** 同じ増減をした、弱く吹いた音と、強く吹いた音 */
export function outcomesOf(soft: SampleId, hard: SampleId): readonly (readonly [Outcome, Outcome])[] {
  const outcomeOf = (id: SampleId, factors: Factors): Outcome => {
    const { run, delay } = madeWith(id, factors);
    return { label: `${id} ${JSON.stringify(factors)}`, delay, sound: steadyOf(run)!.sound, peak: peakOf(run) };
  };
  return LISTS.map((factors) => [outcomeOf(soft, factors), outcomeOf(hard, factors)] as const);
}
export const TRAVEL_COUNT = 2 ** TRAVELS.length;
