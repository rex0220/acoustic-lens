// 共有 URL と再生の間（docs/architecture.md 5.12）。アドレスを読み書きするのは、hooks/use-address.ts。
import { type StepUnit, tickAt } from '../../engine';
import type { Look } from '../../share/look';
import type { Shared, SharedInstrument } from '../../share/url';
import type { Player } from './player';
import type { Side } from './rebuild';
import { type Source, sourceOf } from './source';

/** 開くもの。URL の中身を、計算できる形にしたもの */
export interface Opened {
  readonly after: Source;
  readonly before: Source | null;
  readonly side: Side;
  /** 見ている側の刻み */
  readonly tick: number;
  readonly look: Look;
  readonly unit: StepUnit;
}
const madeOf = ({ definition, base }: SharedInstrument): Source => sourceOf(definition, base);
/** 鳴り終わりを過ぎた時刻は、鳴り終わりにする */
export function openedFrom({ after: own, before: its, side, seconds, look, unit }: Shared): Opened {
  const [after, before] = [madeOf(own), its && madeOf(its)];
  return { after, before, side, tick: tickAt((side === 'before' && before ? before : after).run, seconds), look, unit };
}
/** いつも止めて見せる。見え方は、画面の側が持つ */
export function openIn(player: Player, { after, before, side, tick, unit }: Opened): void {
  player.open(after, before, { side, tick });
  player.setUnit(unit);
}
/**
 * 「URL をコピー」で書くもの。決まっていない組み替えを決め、描き替えを待たずに、いまの時刻まで進めてから写す（5.5）。
 * 動きと音は、そのまま続ける
 */
export function sharedFrom(player: Player, look: Look): Shared {
  player.settle();
  player.advance();
  const { pair: { after, before, side }, state: { seconds }, unit } = player;
  return { after, before, side, seconds, look, unit };
}
