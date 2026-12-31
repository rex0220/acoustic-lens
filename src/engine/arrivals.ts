// 端に着いて返った波の頭（UI-10、設計書 5.3）。解説で、どちらの端に何が起きたかを書くために使う。
import { AIR_STIFFNESS } from './constants';
import { checkTick, type Run, type Voice, voicesIn } from './run';
import { wavesOf } from './shape';

export interface Arrival {
  /** 頭が着いた時刻（`Run` の刻み） */
  readonly tick: number;
  /** 共鳴体の番号 */
  readonly index: number;
  readonly end: 'left' | 'right';
  /** 着いた波と、返った波の値。弦では変位（m）、管では音圧（Pa） */
  readonly incoming: number;
  readonly outgoing: number;
}

/** 輪のいちばん大きい値の、この割合に届かない頭は数えない */
const LOUD = 0.3;

/**
 * from より後、to までに、端に着いて返った波の頭。刻みの順で、同じ刻みなら、共鳴体の番号の順、左・右の順。
 * 頭かどうかを決めるときは、区間の外の刻みも見る。区間をどう分けても、並びは変わらない。管の左の端から送り込む波は、着いた波ではないので数えない。
 */
export function arrivalsOf(run: Run, from: number, to: number): Arrival[] {
  checkTick(run, from);
  checkTick(run, to);
  if (from > to) throw new RangeError(`区間の順が逆です: ${from}, ${to}`);
  return voicesIn(run)
    .flatMap((voice, index) => arrivalsIn(run, voice, index, from, to))
    .sort((a, b) => a.tick - b.tick || a.index - b.index);
}

function arrivalsIn(run: Run, { body, ring, blown }: Voice, index: number, from: number, to: number): Arrival[] {
  const { cells, turnSign, type, tickSeconds } = body;
  const near = Math.floor(cells / 16);
  /** 自分の刻みにいちばん近い、`Run` の刻み */
  const sharedTickOf = (own: number): number => Math.round((own * tickSeconds) / run.tickSeconds);

  /** 端に着く波の値と、波のいちばん大きい値 */
  const kept = new Map<number, { readonly left: number; readonly right: number; readonly top: number }>();
  const endsAt = (own: number) => {
    let ends = kept.get(own);
    if (!ends) {
      const { forward, backward } = wavesOf(body, own, ring.valuesAt(own));
      const topOf = (values: Float64Array): number => values.reduce((top, value) => Math.max(top, Math.abs(value)), 0);
      ends = { left: backward[0]!, right: forward.at(-1)!, top: Math.max(topOf(forward), topOf(backward)) };
      kept.set(own, ends);
    }
    return ends;
  };
  /** 前後の `near` 刻みに、同じ符号で、もっと大きい値が無い。同じ大きさが並ぶときは、後のもの */
  const isCrest = (own: number, end: 'left' | 'right', value: number): boolean => {
    for (let k = 1; k <= near; k++) {
      if (own - k >= 1 && endsAt(own - k)[end] * Math.sign(value) > Math.abs(value)) return false;
      if (endsAt(own + k)[end] * Math.sign(value) >= Math.abs(value)) return false;
    }
    return true;
  };

  const found: Arrival[] = [];
  const ratio = run.tickSeconds / tickSeconds;
  for (let own = Math.max(1, Math.floor(from * ratio) - 1); own <= Math.ceil(to * ratio) + 1; own++) {
    const tick = sharedTickOf(own);
    if (tick <= from || tick > to) continue;
    for (const end of ['left', 'right'] as const) {
      const incoming = endsAt(own)[end];
      if (incoming === 0 || Math.abs(incoming) < LOUD * endsAt(own).top || !isCrest(own, end, incoming)) continue;
      // 閉じた端だけ、そのままの符号で返る。同じ値から求めるので、半刻みのずれが違いに見えない
      const keeps = type === 'pipe' && end === 'left' && turnSign === -1;
      // 吹いている間の右の端では、息が作った音圧の差の分を足して返る
      const added = blown && end === 'right' && own < blown.blow.ticks ? AIR_STIFFNESS * blown.breathing().added[own]! : 0;
      found.push({ tick, index, end, incoming, outgoing: (keeps ? incoming : -incoming) + added });
    }
  }
  return found;
}
