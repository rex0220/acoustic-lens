// 音の大きさの減り方と、2 本の基音のずれ（docs/architecture.md 5.9 の場面 5）。
import { renderSound, type Run, SAMPLE_RATE } from '../engine';
import type { Gap } from './pitch';
import { freeFrom } from './situation';
import type { Beat } from './story';

/** 時刻 seconds の音の大きさの、鳴り始め（管は、たたき終わりか、吹き終わり）からの差（dB）。1 周期ぶんの音で比べる。period は、1 周期の時間（秒） */
export function levelAt(run: Run, seconds: number, period: number): number {
  const count = Math.round(period * SAMPLE_RATE);
  const last = Math.floor(run.end * run.tickSeconds * SAMPLE_RATE) - count;
  const powerFrom = (time: number): number => renderSound(run, Math.max(Math.min(Math.round(time * SAMPLE_RATE), last), 0), count).reduce((sum, value) => sum + value * value, 0);
  return 10 * Math.log10(powerFrom(seconds) / powerFrom(freeFrom(run) * run.tickSeconds));
}

/** 重なっている、または打ち消し合っているとみなす、ずれの幅（回） */
const WIDTH = 1 / 8;
/** 2 本は同じときに放すので、鳴り始めのずれは 0。周波数の差が、1 秒にずれる回数になる */
export function beatAt(gap: Gap, seconds: number): Beat {
  const turn = (gap.hertz * seconds) % 1;
  const offset = Math.min(turn, 1 - turn);
  return { kind: offset <= WIDTH ? 'adding' : offset >= 0.5 - WIDTH ? 'cancelling' : turn < 0.5 ? 'parting' : 'meeting', offset, gap };
}
