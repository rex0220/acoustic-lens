import type { ReactNode } from 'react';
import { type Energy, energyOf, harmonicsOf, type Run, shapeOf, stretchOf } from '../../engine';
import { type Tab, TABS } from '../../share/look';
import type { Text } from '../../text';
import { fixed, joulesPerSecond, metresPerSecond, millimetres, millimetresPerSecond, percent, shiftText, significant } from '../../text/format';
import type { DraftsHandle } from '../hooks/use-drafts';
import type { PlayerHandle } from '../hooks/use-player';
import { useTop } from '../hooks/use-top';
import { breathValuesOf } from '../model/jet';
import { type Basis, basisOf } from '../model/other';
import { Segments } from './Button';
import { ComparePanel } from './ComparePanel';
import { joined } from './joined';
import { Panel } from './Panel';
import { RebuildPanel } from './RebuildPanel';

/** `below` は、次の行に書くもの */
type Row = readonly [name: string, value: ReactNode, more?: ReactNode, below?: ReactNode];
type Shares = NonNullable<Energy['shares']>;

/** 息の値（PHY-14、7.8）。吹き終わりの後は、息が止まっているので出さない。鳴らない管では、足す分と失う分は、測った値を出し続け、周期との比は無い */
function breathRows(run: Run, basis: Basis, { values: { breath: t }, compare: { nothing }, time }: Text): readonly Row[] {
  const values = breathValuesOf(run);
  if (values === null) return [];
  const { fed, vortex, pipe, speed, delay, share } = values;
  const isOver = basis === 'now';
  const row = (name: string, value: string | null): Row => [name, isOver || value === null ? nothing : value];
  return [
    row(t.fed, joulesPerSecond(fed)),
    row(t.vortex, joulesPerSecond(vortex)),
    row(t.pipe, joulesPerSecond(pipe)),
    row(t.speed, metresPerSecond(speed)),
    row(t.delay, `${fixed(delay * 1000, 2)} ${time.millisecond}`),
    row(t.share, share === null ? null : fixed(share, 2)),
  ];
}

/** 倍音ごとの周波数とエネルギーの割合、通り抜ける流れ、音の倍率（UI-11、5.10）。弦が 2 本なら、並べて書く。硬い弦では、倍音の行に、整数倍からのずれと、波の速さを足す（8.7） */
function Values({ handle: { player, stage }, text }: { readonly handle: PlayerHandle; readonly text: Text }) {
  const { values: t } = text;
  const { source, state } = player;
  const { definition, run } = source;
  const basis = basisOf(source, state);
  const [body] = definition.bodies;
  const { bodies } = harmonicsOf(state);
  const energies = run.bodies.map((_, index) => energyOf(state, index).shares);
  // 吹いても鳴らない管では、とても小さい揺れの割合を、倍音として出さない（UI-20）
  const share = (of: (shares: Shares) => number): ReactNode => (basis === 'silent' ? text.compare.nothing : energies.some((shares) => shares === null) ? t.noWave : joined(energies.map((shares) => percent(of(shares!))), '%'));
  const stretch = stretchOf(run);
  const { through } = shapeOf(state, 0);
  // 吹いた音の 1 倍音は、管の基音とも、鳴っている高さとも違うので、「基音」とは書かない（P48、7.8）
  const nameOf = (i: number): string => (i === 0 && run.blowEnd === null ? t.fundamental : t.overtone(String(i + 1)));
  const rows: readonly Row[] = [
    ...breathRows(run, basis, text),
    ...Array.from({ length: 8 }, (_, i): Row => [nameOf(i), joined(bodies.map(({ frequencies }) => fixed(frequencies[i]!, 1)), ' Hz'), share(({ harmonics }) => harmonics[i]!), stretch === null ? undefined : <><span>{t.shiftOf(shiftText(stretch.cents[i]!))}</span><span className="min-w-16 text-right">{metresPerSecond(stretch.speeds[i]!)}</span></>]),
    [t.above, share(({ rest }) => rest)],
    ...(through === null ? [] : [[t.through, share((shares) => shares.through)], [t.distance, millimetres(through.distance)], [t.flow, millimetresPerSecond(through.speed)]] as const),
    [t.gain[body.type], significant(stage.gain)],
  ];
  return (
    <>
      <dl className="readings">
        {rows.map(([name, value, more, below]) => (
          <div key={name} className={`flex flex-wrap justify-between gap-x-2 border-b border-raised ${below === undefined ? '' : 'content-start'}`}>
            <dt className="text-muted">{name}</dt>
            <dd className="ml-auto flex flex-wrap justify-end gap-x-3 text-right font-mono tabular-nums">
              <span>{value}</span>
              {more === undefined ? null : <span className="min-w-16 text-right">{more}</span>}
            </dd>
            {below === undefined ? null : <dd data-part="stretch" className="flex basis-full flex-wrap justify-end gap-x-3 text-right font-mono text-muted tabular-nums">{below}</dd>}
          </div>
        ))}
      </dl>
      <p className="mt-1 text-muted">{[run.bodies.length > 1 ? t.pairNote : t.note, ...(basis === 'lasting' ? [t.lastingNote] : []), ...(stretch === null ? [] : [t.shiftNote])].join(text.story.gap)}</p>
    </>
  );
}

interface ValuesProps {
  readonly handle: PlayerHandle;
  readonly tab: Tab;
  readonly onTab: (tab: Tab) => void;
  readonly drafts: DraftsHandle;
  readonly text: Text;
}
/** 詳しい値の欄（UI-11） */
export function ValuesPanel({ handle, tab, onTab, drafts, text }: ValuesProps) {
  const { values: t } = text;
  const body = useTop(tab);
  const contents = {
    values: () => <Values handle={handle} text={text} />,
    rebuild: () => <RebuildPanel {...handle} drafts={drafts} text={text} />,
    compare: () => <ComparePanel player={handle.player} text={text} />,
  } satisfies Record<Tab, () => ReactNode>;
  return (
    <Panel title={t.title} area="values" scrolls tools={<Segments label={t.title} current={tab} choices={TABS.map((key) => ({ key, label: t.tabs[key] }))} onChoose={onTab} />}>
      <div ref={body} className="text-[0.8125rem] leading-5">{contents[tab]()}</div>
    </Panel>
  );
}
