import type { ReactNode } from 'react';
import type { Look } from '../../share/look';
import type { Text } from '../../text';
import type { PlayerHandle } from '../hooks/use-player';
import type { Size } from '../hooks/use-size';

// 図の外枠と、線の見せ方（docs/architecture.md 5.7）。大きさは、置いた場所のピクセルのまま描く。

export interface FigureProps {
  readonly handle: PlayerHandle;
  readonly size: Size;
  /** 小さい図か。線や棒だけを、文字なしで描く */
  readonly isSmall: boolean;
  readonly look: Look;
  readonly text: Text;
}

/** 文字の幅の見積もり（ピクセル）。漢字とかなは文字の大きさ、数字と英字はその 6 割 */
export const widthOf = (text: string, font: number): number => [...text].reduce((sum, letter) => sum + (letter > '\u2e80' ? font : font * 0.6), 0);
/** 長い順に並べた字のうち、幅に入る、初めのもの。どれも入らなければ、いちばん短いもの */
export const fitting = (choices: readonly [string, ...string[]], font: number, room: number): string => choices.find((each) => widthOf(each, font) <= room) ?? choices.at(-1)!;
/** 文字の大きさ（ピクセル）。ブラウザーの文字の大きさの設定に合わせる */
export const fontFor = ({ rootText }: Size, pixels: number): number => (pixels * rootText) / 16;

interface ChartProps {
  readonly size: Size;
  readonly font: number;
  readonly label: string;
  readonly children: ReactNode;
}
export function Chart({ size: { width, height }, font, label, children }: ChartProps) {
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} fontSize={font} className="block size-full fill-muted">
      {children}
    </svg>
  );
}

/** 3 本の線。行きと帰りは、色のほかに、実線と点線でも分ける */
export type WaveLine = 'forward' | 'backward' | 'total';
export const WAVE_LINES: Readonly<Record<WaveLine, { readonly stroke: string; readonly strokeWidth: number; readonly strokeDasharray?: string }>> = {
  total: { stroke: 'var(--color-ink)', strokeWidth: 3 },
  forward: { stroke: 'var(--color-going)', strokeWidth: 2 },
  backward: { stroke: 'var(--color-coming)', strokeWidth: 2, strokeDasharray: '2 3' },
};
/** 行きと帰りの線は、足し算の線の上に描く。隠れて「片方が無い」と見えないようにするため（5.7）。小さい図では、足し算だけ */
export function WavePaths({ lines, isSmall }: { readonly lines: Readonly<Record<WaveLine, string>>; readonly isSmall: boolean }) {
  return (['total', ...(isSmall ? [] : (['forward', 'backward'] as const))] as const).map((key) => (
    <path key={key} data-line={key} d={lines[key]} fill="none" strokeLinejoin="round" {...WAVE_LINES[key]} {...(isSmall ? { strokeWidth: 2 } : {})} />
  ));
}
/** 動いた範囲を塗る色 */
export const RANGE_FILL = { fill: 'var(--color-ink)', opacity: 0.16 } as const;

/** 波形の、いまの線と、この先の線 */
const TIME_LINES = {
  now: { stroke: 'var(--color-here)', strokeWidth: 2 },
  later: { stroke: 'var(--color-ink)', strokeWidth: 2, opacity: 0.45 },
} as const;
/** 枠線だけの棒（6.5） */
export const OUTLINE = { fill: 'none', stroke: 'var(--color-ink)', strokeWidth: 1.5 } as const;
/** 線と重なっても読めるように、字を地の色で縁取る（6.5・6.7） */
export const HALO = { stroke: 'var(--color-panel)', strokeWidth: 4, strokeLinejoin: 'round', paintOrder: 'stroke' } as const;

/** 吹く息の線 */
const BREATH_LINE = { stroke: 'var(--color-breath)', strokeWidth: 3 } as const;

type KeyProps = ({ readonly line: WaveLine | 'range' | 'breath' | keyof typeof TIME_LINES } | { /** 棒の色。`outline` は、枠線だけの棒 */ readonly color: string | 'outline' }) & { readonly children: ReactNode };
/** 図の下に書く、線や棒の名前 */
export function Key({ children, ...mark }: KeyProps) {
  const sample = () => {
    if ('color' in mark && mark.color === 'outline') return <rect x="1" y="1" width="8" height="8" rx="2" {...OUTLINE} />;
    if ('color' in mark) return <rect width="10" height="10" rx="2" fill={mark.color} />;
    if (mark.line === 'range') return <rect width="18" height="10" {...RANGE_FILL} opacity={0.3} />;
    if (mark.line === 'now') return <path d="M3 0V10" {...TIME_LINES.now} />;
    return <path d="M0 5H18" {...(mark.line === 'later' ? TIME_LINES.later : mark.line === 'breath' ? BREATH_LINE : WAVE_LINES[mark.line])} />;
  };
  return (
    <span className="mr-2.5 inline-block max-w-[calc(100%-0.625rem)]">
      <svg aria-hidden="true" width={'color' in mark ? 10 : mark.line === 'now' ? 6 : 18} height="10" className="mr-1 inline-block align-middle">
        {sample()}
      </svg>
      {children}
    </span>
  );
}

interface StackedProps<T extends string> {
  readonly current: T;
  readonly choices: readonly { readonly key: T; readonly content: ReactNode }[];
}
/** 動いている間に替わる文。重ねて置き、いつも、いちばん長いものの高さを取る。替わるたびに、図の高さと倍率が変わらないようにするため */
export function Stacked<T extends string>({ current, choices }: StackedProps<T>) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      {choices.map(({ key, content }) => (
        <p key={key} aria-hidden={key !== current} className={`col-start-1 row-start-1 ${key === current ? '' : 'invisible'}`}>
          {content}
        </p>
      ))}
    </div>
  );
}
