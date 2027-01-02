import type { BodyHarmonics } from '../../engine';
import { isSilent } from '../../explain';
import type { Text } from '../../text';
import { fixed, hertz, shiftText } from '../../text/format';
import { barPath, levelScale, outlineFor, placesFor } from '../model/bars';
import type { Side } from '../model/rebuild';
import type { Source } from '../model/source';
import { type Label, type Placed, placedIn, strideOf, zonesOf } from '../model/spread';
import { type BarArea, OutlineBar, SilentText } from './bar';
import { widthOf } from './chart';

/** 図の側 1 つ */
export interface BarSide {
  readonly source: Source;
  readonly harmonics: BodyHarmonics;
}
interface SpreadProps {
  readonly own: BarSide;
  /** 枠線で重ねる側。重ねなければ `null` */
  readonly other: (BarSide & { readonly side: Side }) | null;
  readonly area: BarArea;
  /** 横の幅（基音の何倍まで入れるか） */
  readonly slots: number;
  /** 周波数の行を書くか。低い図では省く */
  readonly hasFrequency: boolean;
  /** 図の全体の大きさ（ピクセル） */
  readonly size: { readonly width: number; readonly height: number };
  readonly isSmall: boolean;
  readonly text: Text;
}

/** 硬い弦があるときの棒（UI-08、AD-34、8.7）。横は「基音の何倍か」で、棒を本当の高さの所に置く。ちょうど整数倍の所の点線から離れる分が、ずれになる */
export function SpreadBars({ own, other, area, slots, hasFrequency, size, isSmall, text: { bars: t } }: SpreadProps) {
  const { left, right, top, bottom, font } = area;
  const each = (right - left) / slots;
  const x = (multiple: number): number => left + each * (multiple - 0.5);
  const y = levelScale(top, bottom);
  const bar = placesFor(each, 1)[0]!;
  const bars = placedIn(own.source, own.harmonics, slots);
  const outlines = other === null ? [] : placedIn(other.source, other.harmonics, slots);
  const middles = bars.map(({ multiple }) => x(multiple));
  /** 棒の無い所に書く字に使える幅。となりの棒と、図の端までの、近いほう */
  const roomAt = (i: number): number => Math.min(middles[i]! - (middles[i - 1] ?? 2 * left - middles[i]!), (middles[i + 1] ?? 2 * right - middles[i]!) - middles[i]!);

  const numbers = bars.map(({ n }, i): Label => ({ x: middles[i]!, width: widthOf(String(n), font) }));
  const written = bars.map(({ frequency, shift }) => ({ frequency: fixed(frequency, 0), shift: shift === null ? '—' : shiftText(shift) }));
  const details = written.map((each, i): Label => ({ x: middles[i]!, width: Math.max(hasFrequency ? widthOf(each.frequency, font) : 0, widthOf(each.shift, font)) }));
  /** 重ならず、右の端にもかからない字か */
  const isWritten = (labels: readonly Label[], stride: number, i: number): boolean => i % stride === 0 && labels[i]!.x + labels[i]!.width / 2 <= size.width;
  const [numberStride, detailStride] = [strideOf(numbers, 3), strideOf(details, 5)];

  /** 「ほぼ 0」を、いくつおきに書くか。「0」の 1 文字も入らないほど狭い所があれば、番号と同じように間引く */
  const silentStride = bars.every((_, i) => roomAt(i) >= widthOf('0', font)) ? 1 : numberStride;

  const detail = ({ n, frequency, level, shift }: Placed): string => {
    const words = t.detail(String(n), hertz(frequency), isSilent(level) ? t.silent : `${fixed(level, 1)} dB`);
    return shift === null ? words : t.withShift(words, shiftText(shift));
  };
  return (
    <>
      <path data-part="multiples" d={Array.from({ length: Math.floor(slots) }, (_, i) => `M${x(i + 1).toFixed(1)} ${top}V${bottom + (isSmall ? 0 : 4)}`).join('')} stroke="var(--color-muted)" strokeDasharray="1 3" />
      {bars.map(({ n, level }, i) => (isSilent(level) ? null : <path key={n} data-harmonic={n} data-bar={1} d={barPath(middles[i]! + bar.left, bar.width, y(level), bottom)} fill="var(--color-first)" />))}
      {/* 枠線は、となりの番号の棒にも重なるので、棒を全部描いた後に描く */}
      {outlines.map(({ n, multiple, level }) => (isSilent(level) ? null : <g key={n} data-harmonic={n}><OutlineBar area={area} middle={x(multiple)} each={each} level={level} /></g>))}
      {bars.map(({ n, level }, i) => (
        <g key={n} data-harmonic={n}>
          {!isSmall && isSilent(level) && i % silentStride === 0 ? <SilentText area={area} x={middles[i]!} room={roomAt(i)} written={t.silent} hasHalo={other !== null} /> : null}
          {isWritten(numbers, numberStride, i) ? <text data-part="number" x={middles[i]} y={bottom + font * (isSmall ? 1.2 : 1.75)} textAnchor="middle" className="fill-ink">{n}</text> : null}
          {isSmall || !isWritten(details, detailStride, i) ? null : (
            <>
              {hasFrequency ? <text data-part="frequency" x={middles[i]} y={bottom + font * 3} textAnchor="middle">{written[i]!.frequency}</text> : null}
              <text data-part="shift" x={middles[i]} y={bottom + font * (hasFrequency ? 4.25 : 3)} textAnchor="middle" className="fill-changed">{written[i]!.shift}</text>
            </>
          )}
        </g>
      ))}
      {/* 硬い弦の 9 倍音と、硬さの無い弦の 10 倍音が、ほぼ同じ所に来る。説明は、指した所にあるものを全部並べる */}
      {zonesOf(bars, outlines, slots, outlineFor(each).width / 2 / each).map(({ own: bar, others, from, to }) => (
        <g key={bar.n} data-zone={bar.n}>
          <title>{[detail(bar), ...others.map((each) => t.other.detail(t.other.sides[other!.side], detail(each)))].join('\n')}</title>
          <rect x={x(from)} y={top} width={x(to) - x(from)} height={size.height - top} fill="transparent" />
        </g>
      ))}
    </>
  );
}
