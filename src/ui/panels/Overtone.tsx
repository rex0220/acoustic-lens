import type { Run } from '../../engine';
import type { Overtone } from '../../share/look';
import type { Text } from '../../text';
import { times } from '../../text/format';
import { type OvertoneState, overtoneTimes, type Single } from '../model/overtone';
import { pathOf, type Scale } from '../model/plot';

// 倍音 1 つだけの形（UI-05、P15、docs/architecture.md 5.7）。図に重ねる線と、図の下の説明。

const LINE = { stroke: 'var(--color-accent)', strokeWidth: 2.5, strokeDasharray: '7 4' } as const;
const NODE = { fill: 'var(--color-accent)', stroke: 'var(--color-panel)', strokeWidth: 2 } as const;
const ANTINODE = { fill: 'var(--color-panel)', stroke: 'var(--color-accent)', strokeWidth: 2 } as const;

/** 線を描ける高さ（真ん中から）と、横の 1 m のピクセル */
export interface Space {
  readonly room: number;
  readonly across: number;
}
/** 1 m の変位を、何ピクセルに描くか */
export const scaleOf = (run: Run, n: Overtone, { room, across }: Space): number => across * overtoneTimes(run, n, room, across);

interface MarksProps {
  readonly single: Single;
  /** 止まっているときの高さ（ピクセル） */
  readonly middle: number;
  readonly scale: number;
  readonly x: Scale;
  /** 「視差効果を減らす」の 1x では、揺れる線を出さない */
  readonly isLineHidden: boolean;
}
/** 破線で形を、塗った丸で節を、白抜きの丸で腹を描く。丸は、止まっているときの高さに置く */
export function OvertoneMarks({ single: { positions, shape, nodes, antinodes }, middle, scale, x, isLineHidden }: MarksProps) {
  const dot = (kind: 'node' | 'antinode') => (position: number) => <circle key={`${kind}${position}`} data-part={kind} cx={x(position)} cy={middle} {...(kind === 'node' ? { r: 5.5, ...NODE } : { r: 4.5, ...ANTINODE })} />;
  return (
    <g>
      {shape === null || isLineHidden ? null : <path data-part="overtone" d={pathOf(positions, shape, x, (value) => middle - value * scale)} fill="none" strokeLinejoin="round" {...LINE} />}
      {nodes.map(dot('node'))}
      {antinodes.map(dot('antinode'))}
    </g>
  );
}

/** 説明の文の、線と印の見本 */
function Sample({ kind, children }: { readonly kind: 'line' | 'node' | 'antinode'; readonly children: string }) {
  return (
    <span className="mr-2.5 inline-block max-w-[calc(100%-0.625rem)]">
      <svg aria-hidden="true" width={kind === 'line' ? 24 : 12} height="12" className="mr-1 inline-block align-middle">
        {kind === 'line' ? <path d="M0 6H24" {...LINE} /> : <circle cx="6" cy="6" {...(kind === 'node' ? { r: 5, fill: NODE.fill } : { r: 4, ...ANTINODE })} />}
      </svg>
      {children}
    </span>
  );
}

interface NoteProps {
  readonly run: Run;
  /** 図の側で使える所 */
  readonly space: Space;
  readonly n: Overtone;
  readonly state: OvertoneState;
  readonly isLineHidden: boolean;
  readonly text: Text;
}
/** 図の下の説明に足す文 */
export function OvertoneNote({ run, space: { room, across }, n, state, isLineHidden, text: { overtone: t } }: NoteProps) {
  if (state === 'absent') return (run.blowEnd === null ? t.absent : t.dull)(String(n));
  const hasLine = state === 'sounding' && !isLineHidden;
  return (
    <>
      {hasLine ? <Sample kind="line">{t.shape(String(n))}</Sample> : null}
      <Sample kind="node">{t.node}</Sample>
      <Sample kind="antinode">{t.antinode}</Sample>
      {state === 'silent' ? t.silent(String(n)) : null}
      {hasLine ? t.times(times(overtoneTimes(run, n, room, across))) : null}
      {state === 'tapping' ? ` ${t.tapping}` : ''}
    </>
  );
}
