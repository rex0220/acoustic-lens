import { Fragment, type ReactNode } from 'react';
import { type Energy, energyOf, harmonicsOf, shapeOf } from '../../engine';
import { type Tab, TABS } from '../../share/look';
import type { Text } from '../../text';
import { fixed, millimetres, millimetresPerSecond, percent, significant } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { Segments } from './Button';
import { Panel } from './Panel';

type Row = readonly [name: string, value: ReactNode, more?: ReactNode];
type Shares = NonNullable<Energy['shares']>;

/** 値を「/」でつなぐ。2 本の値は長いので、狭ければ「/」の後で折り返す */
const joined = (values: readonly string[], unit = '') => values.map((value, i) => (
  <Fragment key={i}>
    <span className="whitespace-nowrap">{i < values.length - 1 ? `${value}/` : `${value}${unit}`}</span>
    <wbr />
  </Fragment>
));

/** 倍音ごとの周波数とエネルギーの割合、通り抜ける流れ、音の倍率（UI-11、5.10）。弦が 2 本なら、並べて書く */
function Values({ handle: { player, stage }, text: { values: t } }: { readonly handle: PlayerHandle; readonly text: Text }) {
  const { source: { definition, run }, state } = player;
  const [body] = definition.bodies;
  const { bodies } = harmonicsOf(state);
  const energies = run.bodies.map((_, index) => energyOf(state, index).shares);
  const share = (of: (shares: Shares) => number): ReactNode => (energies.some((shares) => shares === null) ? t.noWave : joined(energies.map((shares) => percent(of(shares!))), '%'));
  const { through } = shapeOf(state, 0);
  const rows: readonly Row[] = [
    ...Array.from({ length: 8 }, (_, i): Row => [i === 0 ? t.fundamental : t.overtone(String(i + 1)), joined(bodies.map(({ frequencies }) => fixed(frequencies[i]!, 1)), ' Hz'), share(({ harmonics }) => harmonics[i]!)]),
    [t.above, share(({ rest }) => rest)],
    ...(through === null ? [] : [[t.through, share((shares) => shares.through)], [t.distance, millimetres(through.distance)], [t.flow, millimetresPerSecond(through.speed)]] as const),
    [t.gain[body.type], significant(stage.gain)],
  ];
  return (
    <>
      <dl className="readings">
        {rows.map(([name, value, more]) => (
          <div key={name} className="flex flex-wrap justify-between gap-x-2 border-b border-raised">
            <dt className="text-muted">{name}</dt>
            <dd className="ml-auto flex flex-wrap justify-end gap-x-3 text-right font-mono tabular-nums">
              <span>{value}</span>
              {more === undefined ? null : <span className="min-w-16 text-right">{more}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-1 text-muted">{run.bodies.length > 1 ? t.pairNote : t.note}</p>
    </>
  );
}

interface ValuesProps {
  readonly handle: PlayerHandle;
  readonly tab: Tab;
  readonly onTab: (tab: Tab) => void;
  readonly text: Text;
}
/** 詳しい値の欄（UI-11）。「組み替え」と「前と後」は、この後の段で作る（5.15 の 5） */
export function ValuesPanel({ handle, tab, onTab, text }: ValuesProps) {
  const { values: t } = text;
  return (
    <Panel title={t.title} area="values" scrolls tools={<Segments label={t.title} current={tab} choices={TABS.map((key) => ({ key, label: t.tabs[key] }))} onChoose={onTab} />}>
      <div className="text-[0.8125rem] leading-5">{tab === 'values' ? <Values handle={handle} text={text} /> : <p className="text-faint">{text.pending}</p>}</div>
    </Panel>
  );
}
