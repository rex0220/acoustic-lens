import type { ReactNode } from 'react';
import { type BodyHarmonics, harmonicsOf, kindOf, type State } from '../../engine';
import { isSilent, noteOf } from '../../explain';
import { type SettingKey, settingsOf } from '../../share/settings';
import type { Text } from '../../text';
import { fixed, hertz, letterOf, moment, signed } from '../../text/format';
import { settingName, settingText } from '../../text/settings';
import { type Comparison, comparisonOf, type Moment } from '../model/compare';
import type { Player } from '../model/player';
import { SIDES } from '../model/rebuild';
import { joined } from './joined';

type Row = readonly [name: string, before: ReactNode, after: ReactNode];

/** 時刻で変わらない値。弦が 2 本の側は、2 つを並べる */
function steadyRows({ before, after, isOtherKind, changed }: Comparison, text: Text): readonly Row[] {
  const { settings: s, meters: m } = text;
  /** 前と後を、同じ書き方で書く */
  const both = (name: string, write: (side: Moment) => ReactNode): Row => [name, write(before), write(after)];
  const definitionOf = ({ source }: Moment) => source.definition;
  const kind = kindOf(definitionOf(after));
  return [
    ...(isOtherKind ? [both(s.kind, (side) => s.kinds[kindOf(definitionOf(side))])] : []),
    ...changed.map((key: SettingKey) => both(settingName(key, kind, text), (side) => settingText(key, settingsOf(definitionOf(side)), text))),
    both(m.fundamental, ({ source: { run } }) => joined(run.bodies.map(({ fundamental }) => fixed(fundamental, 1)), ' Hz')),
    both(m.note, ({ source: { run } }) =>
      joined(run.bodies.map(({ fundamental }) => {
        const note = noteOf(fundamental);
        return `${letterOf(note)} ${m.cents(signed(note.cents, 0))}`;
      })),
    ),
    both(m.wavelength, ({ source: { run } }) => joined(run.bodies.map(({ waveSpeed, fundamental }) => fixed(waveSpeed / fundamental, 3)), ' m')),
  ];
}
/** その時刻の、重心と、1〜12 倍音 */
function momentRows({ before, after }: Comparison, text: Text): readonly Row[] {
  const { compare: t, meters: m, values, bars } = text;
  const both = (name: string, write: (state: State) => ReactNode): Row => {
    const cell = ({ state }: Moment): ReactNode => (typeof state === 'string' ? t.nothing : write(state));
    return [name, cell(before), cell(after)];
  };
  /** 1 本ずつの大きさ。単位は、数のうち、いちばん後のものに付ける */
  const levels = (bodies: readonly BodyHarmonics[], i: number): readonly string[] => {
    const values = bodies.map((body) => body.levels[i]!);
    const last = values.map(isSilent).lastIndexOf(false);
    return values.map((value, index) => (isSilent(value) ? bars.silent : `${fixed(value, 1)}${index === last ? ' dB' : ''}`));
  };
  const centroid = (state: State): string => {
    const { centroid: value } = harmonicsOf(state);
    return value === null ? t.nothing : hertz(value, 0);
  };
  return [
    both(m.centroid, centroid),
    ...Array.from({ length: 12 }, (_, i) => both(i === 0 ? values.fundamental : values.overtone(String(i + 1)), (state) => joined(levels(harmonicsOf(state).bodies, i)))),
  ];
}
/** その側の値について、書き添えること */
function noteFor({ source: { run }, state }: Moment, { compare: t }: Text): string {
  if (typeof state === 'string') return t[state];
  return state.tick < run.tapEnd ? t.struck : '';
}

const write = ([name, before, after]: Row): ReactNode => (
  <tr key={name}>
    <th scope="row">{name}</th>
    <td>{before}</td>
    <td>{after}</td>
  </tr>
);

/** 前と後（UI-14、5.11）。同じ秒数の値を並べる */
export function ComparePanel({ player, text }: { readonly player: Player; readonly text: Text }) {
  const t = text.compare;
  const comparison = comparisonOf(player);
  if (comparison === null) return <p className="text-muted">{t.noBefore}</p>;
  const { seconds, before, after, isOtherKind, changed, louder } = comparison;
  const notes = [before, after].map((side) => noteFor(side, text));
  return (
    <>
      <p className="text-muted">{t.moment(moment(seconds, text.time))}</p>
      {!isOtherKind && changed.length === 0 ? <p className="text-changed">{t.same}</p> : null}
      <table className="compare w-full" aria-label={t.title}>
        <thead>
          <tr>
            <th scope="col">{t.columns.item}</th>
            {SIDES.map((side) => (
              <th key={side} scope="col">
                <b className="font-semibold text-ink">{t.columns[side]}</b> {player.pair.side === side ? <span className="inline-block">({t.viewed})</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {steadyRows(comparison, text).map(write)}
          {louder === null ? (
            <tr>
              <th scope="row">{t.louder}</th>
              <td colSpan={2}>{t.unlike}</td>
            </tr>
          ) : write([t.louder, '0 dB', `${signed(louder, 1)} dB`])}
        </tbody>
        <tbody>
          <tr>
            <th scope="rowgroup">{t.atMoment}</th>
            {notes.map((note, i) => (
              <td key={i} className="text-changed">
                {note}
              </td>
            ))}
          </tr>
          {momentRows(comparison, text).map(write)}
        </tbody>
      </table>
      <p className="mt-1 text-muted">{[t.note, ...([before, after].some(({ source }) => source.run.bodies.length > 1) ? [t.pairNote] : [])].join(text.story.gap)}</p>
    </>
  );
}
