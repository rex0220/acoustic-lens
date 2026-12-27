import type { ReactNode } from 'react';
import type { Size } from '../hooks/use-size';

// 図の外枠と、線の見せ方（docs/architecture.md 5.7）。大きさは、置いた場所のピクセルのまま描く。

/** 文字の幅の見積もり（ピクセル）。漢字とかなは文字の大きさ、数字と英字はその 6 割 */
export const widthOf = (text: string, font: number): number => [...text].reduce((sum, letter) => sum + (letter > '\u2e80' ? font : font * 0.6), 0);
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

/** 図の下に書く、線の名前 */
export function Key({ line, children }: { readonly line: WaveLine | 'range'; readonly children: ReactNode }) {
  return (
    <span className="mr-2.5 inline-block max-w-full">
      <svg aria-hidden="true" width="18" height="10" className="mr-1 inline-block align-middle">
        {line === 'range' ? <rect width="18" height="10" {...RANGE_FILL} opacity={0.3} /> : <path d="M0 5H18" {...WAVE_LINES[line]} />}
      </svg>
      {children}
    </span>
  );
}
