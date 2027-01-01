import { type ReactNode, useEffect, useReducer } from 'react';
import { isStiff } from '../../engine';
import type { Span } from '../../share/look';
import { fixed, widthText } from '../../text/format';
import { useShown } from '../hooks/use-player';
import { drawnState } from '../model/slow';
import { fillSecond, longWidth, periodsAt, secondAt, secondPath, shortWidth, splitPath, type Stretch } from '../model/wave';
import { Chart, fontFor, type FigureProps, Key, widthOf } from './chart';

const LINE = { fill: 'none', stroke: 'var(--color-ink)', strokeLinejoin: 'round' } as const;
/** いまより後の、薄さ */
const LATER = 0.38;

interface FrameProps {
  readonly props: FigureProps;
  readonly span: Span;
  /** 描く区間と、縦の幅 */
  readonly stretch: Stretch;
  readonly width: number;
  /** いまの線を引く時刻。引かなければ `null` */
  readonly now: number | null;
  /** 横の両端に書く字 */
  readonly ends: readonly [string, string];
  readonly children: (x: (seconds: number) => number, y: (value: number) => number, across: number) => ReactNode;
}
/** 2 つの長さで同じもの: 枠、目盛り、いまの線、鳴り終わりの線 */
function Frame({ props: { handle, size, isSmall, text }, span, stretch: { from, to }, width, now, ends, children }: FrameProps) {
  const { run, definition } = handle.player.source;
  const font = fontFor(size, 12);
  const [left, right] = [4, size.width - 4];
  const [top, bottom] = isSmall ? [3, size.height - 3] : [font * 1.6, size.height - font * 1.5];
  const middle = (top + bottom) / 2;
  const across = (right - left) / (to - from);
  const x = (seconds: number): number => left + (seconds - from) * across;
  const y = (value: number): number => middle - (value / width) * ((bottom - top) / 2);
  const end = run.end * run.tickSeconds;
  const scale = widthText(width, definition.bodies[0].type === 'string' ? 'N' : 'Pa');
  const endText = text.wave.end;
  // 「鳴り終わり」は、線の左に書く。縦の幅の字と重なるなら、1 段下げる
  const endRight = Math.max(Math.min(x(end) + widthOf(endText, font) / 2, right), widthOf(endText, font));
  const isLow = endRight - widthOf(endText, font) < left + widthOf(scale, font) + font;
  const period = 1 / run.bodies[0]!.fundamental;
  return (
    <Chart size={size} font={font} label={text.wave.names[span]}>
      <path d={`M${left} ${middle}H${right}`} stroke="var(--color-line)" />
      {isSmall ? null : <path d={`M${left} ${top}H${right}M${left} ${bottom}H${right}`} stroke="var(--color-raised)" />}
      {span === 'short' ? <path data-part="period" d={[1, 2].map((count) => `M${x(from + count * period).toFixed(1)} ${top}V${bottom}`).join('')} stroke="var(--color-line)" /> : null}
      {children(x, y, across)}
      {end >= to ? null : <path data-part="end" d={`M${x(end).toFixed(1)} ${top}V${bottom}`} stroke="var(--color-muted)" strokeWidth={1.5} strokeDasharray="2 3" />}
      {now === null ? null : <path data-part="now" d={`M${x(now).toFixed(1)} ${top}V${bottom}`} stroke="var(--color-here)" strokeWidth={2} />}
      {isSmall ? null : (
        <>
          <text x={left} y={font * 1.1} className="fill-ink">
            {scale}
          </text>
          {end >= to ? null : (
            <text x={endRight} y={font * (isLow ? 2.8 : 1.1)} textAnchor="end">
              {endText}
            </text>
          )}
          {/* 文字を大きくして 2 つが並ばないときは、左を書かない */}
          {widthOf(ends.join(''), font) + font > right - left ? null : (
            <text x={left} y={size.height - font * 0.3}>
              {ends[0]}
            </text>
          )}
          <text x={right} y={size.height - font * 0.3} textAnchor="end">
            {ends[1]}
          </text>
        </>
      )}
    </Chart>
  );
}

function Periods(props: FigureProps) {
  const { handle: { player }, isSmall, text } = props;
  const shown = useShown(props.handle);
  const { source, isFast, isCalm } = player;
  // 1x の間は、弦や管の図と同じ時刻で描く（5.8）。実際の時刻では、いまの線が毎秒 60 回、違う所へ跳ぶ
  const { seconds } = drawnState(source.run, shown, 0, isFast);
  const periods = periodsAt(source.run, seconds);
  const isHidden = isFast && isCalm;
  return (
    <Frame props={props} span="short" stretch={periods} width={shortWidth(source, seconds)} now={isHidden ? null : seconds} ends={[text.wave.from, `+${fixed((periods.to - periods.from) * 1e3, 2)} ${text.time.millisecond}`]}>
      {(x, y) => {
        const { past, future } = splitPath(periods, isHidden ? periods.to : seconds, x, y);
        return (
          <>
            <path data-line="later" d={future} {...LINE} strokeWidth={isSmall ? 1.5 : 2} opacity={LATER} />
            <path data-line="wave" d={past} {...LINE} strokeWidth={isSmall ? 1.5 : 2} />
          </>
        );
      }}
    </Frame>
  );
}

function Second(props: FigureProps) {
  const { handle: { player }, text } = props;
  const { seconds } = useShown(props.handle);
  const { run } = player.source;
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  const stretch = secondAt(seconds);
  const second = fillSecond(run, stretch, seconds);
  // 止まっていても、そろうまで描き替えを続ける
  useEffect(() => {
    if (second.isWhole) return undefined;
    let isOn = true;
    requestAnimationFrame(() => {
      if (isOn) redraw();
    });
    return () => void (isOn = false);
  });
  const [first, last] = stretch.from > 0 ? text.wave.flowing : text.wave.seconds;
  return (
    <Frame props={props} span="long" stretch={stretch} width={longWidth(run)} now={seconds} ends={[first!, last!]}>
      {(x, y, across) => {
        const { past, future, step } = secondPath(run, second, stretch, seconds, across, y);
        const line = { ...LINE, strokeWidth: step + 0.4, transform: `translate(${x(stretch.from)} 0)` };
        return (
          <>
            <path data-line="later" d={future} {...line} opacity={LATER} />
            <path data-line="wave" d={past} {...line} />
          </>
        );
      }}
    </Frame>
  );
}

/** 波形（UI-07、5.8）。描き替えのたびに描き直す */
export const WaveFigure = (props: FigureProps) => (props.look.span === 'short' ? <Periods {...props} /> : <Second {...props} />);

/** 図の下の説明 */
export function WaveNote({ handle: { player }, look: { span }, text: { wave: t } }: Pick<FigureProps, 'handle' | 'look' | 'text'>) {
  const { definition, run } = player.source;
  const [first, second] = run.bodies;
  const notes = [
    t[definition.bodies[0].type],
    ...(span === 'short' && second !== undefined && second.fundamental !== first!.fundamental ? [t.pair] : []),
    ...(span === 'short' && run.blowEnd !== null ? [t.natural] : []),
    ...(span === 'short' && isStiff(definition) ? [t.changing] : []),
    ...(span === 'short' && !player.isCalm ? [t.slow] : []),
  ];
  return (
    <p>
      <Key line="now">{t.now}</Key>
      <Key line="later">{t.later}</Key>
      {notes.join(' ')}
    </p>
  );
}
