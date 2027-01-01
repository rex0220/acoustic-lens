import type { ReactNode } from 'react';
import { type BodyHarmonics, harmonicsOf, isStiff, kindOf, soundingOf, type State, stateAt } from '../../engine';
import { isSilent, noteOf } from '../../explain';
import { type SettingKey, settingsOf } from '../../share/settings';
import type { Text } from '../../text';
import { fixed, hertz, letterOf, moment, shiftText, signed } from '../../text/format';
import { settingName, settingText } from '../../text/settings';
import { type Comparison, comparisonOf, type Moment } from '../model/compare';
import { basisOf } from '../model/other';
import type { Player } from '../model/player';
import { SIDES } from '../model/rebuild';
import { shiftsOf } from '../model/spread';
import { joined } from './joined';

type Row = readonly [name: string, before: ReactNode, after: ReactNode];

/** 種類と、組み替えた値 */
function settingRows({ before, after, isOtherKind, changed }: Comparison, text: Text): readonly Row[] {
  const { settings: s } = text;
  const both = (name: string, write: (side: Moment) => ReactNode): Row => [name, write(before), write(after)];
  const definitionOf = ({ source }: Moment) => source.definition;
  const kind = kindOf(definitionOf(after));
  return [
    ...(isOtherKind ? [both(s.kind, (side) => s.kinds[kindOf(definitionOf(side))])] : []),
    ...changed.map((key: SettingKey) => both(settingName(key, kind, text), (side) => settingText(key, settingsOf(definitionOf(side)), text))),
  ];
}
const isBlown = ({ source: { run } }: Moment): boolean => run.blowEnd !== null;
/** その側の、高さ（Hz）と、管の何倍音か。弦が 2 本の側は、2 つ。吹いても鳴らなければ `null`。鳴り終わった後は、鳴り終わりのもの */
function pitchesOf({ source: { run }, state }: Moment): { readonly pitches: readonly number[]; readonly overtone: number | null } | null {
  if (run.blowEnd === null) return { pitches: run.bodies.map(({ fundamental }) => fundamental), overtone: null };
  const last = state === 'over' ? stateAt(run, run.end) : null;
  const now = typeof state !== 'string' ? state : last?.ok ? last.state : null;
  const sounding = now && soundingOf(now);
  return sounding && { pitches: [sounding.pitch], overtone: sounding.overtone };
}
/** 高さと、音名と、波長。吹く管があれば、基音ではなく、鳴っている高さとして書く（P48） */
function pitchRows({ before, after }: Comparison, text: Text): readonly Row[] {
  const { meters: m, compare: { nothing } } = text;
  const hasBlown = [before, after].some(isBlown);
  const both = (name: string, write: (pitches: readonly number[], overtone: number | null, side: Moment) => ReactNode): Row => {
    const cell = (side: Moment): ReactNode => {
      const found = pitchesOf(side);
      return found === null ? nothing : write(found.pitches, found.overtone, side);
    };
    return [name, cell(before), cell(after)];
  };
  return [
    both(hasBlown ? m.pitch : m.fundamental, (pitches, overtone) => (
      <>
        {joined(pitches.map((pitch) => fixed(pitch, 1)), ' Hz')}
        {overtone === null ? null : <> <span className="inline-block text-muted">({m.overtoneOf(String(overtone))})</span></>}
      </>
    )),
    both(m.note, (pitches) =>
      joined(pitches.map((pitch) => {
        const note = noteOf(pitch);
        return `${letterOf(note)} ${m.cents(signed(note.cents, 0))}`;
      })),
    ),
    both(hasBlown ? m.soundWavelength : m.wavelength, (pitches, _, { source: { run } }) => joined(pitches.map((pitch, i) => fixed(run.bodies[i]!.waveSpeed / pitch, 3)), ' m')),
  ];
}
/** 1〜12 倍音の、整数倍からのずれ。時刻によらない。どちらかが硬い弦のときだけ（8.7） */
function shiftRows({ before, after }: Comparison, { compare: { nothing }, values }: Text): readonly Row[] {
  const sides = [before, after].map(({ source }) => source);
  if (!sides.some(({ definition }) => isStiff(definition))) return [];
  const [old, now] = sides.map(shiftsOf) as [ReturnType<typeof shiftsOf>, ReturnType<typeof shiftsOf>];
  const cell = (shifts: readonly number[] | null, i: number): string => (shifts === null ? nothing : shiftText(shifts[i]!));
  return Array.from({ length: 12 }, (_, i): Row => [values.overtone(String(i + 1)), cell(old, i), cell(now, i)]);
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
    ...Array.from({ length: 12 }, (_, i) => both(i === 0 && ![before, after].some(isBlown) ? values.fundamental : values.overtone(String(i + 1)), (state) => joined(levels(harmonicsOf(state).bodies, i)))),
  ];
}
/** その側の値について、書き添えること */
function noteFor({ source, state }: Moment, { compare: t }: Text): string {
  if (typeof state === 'string') return t[state];
  const basis = basisOf(source, state);
  return basis === 'now' ? '' : t[basis];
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
  // 吹いた音の高さは、吹き終わりで変わるので、「この時刻の値」に入れる（7.8）
  const hasBlown = [before, after].some(isBlown);
  const shifts = shiftRows(comparison, text);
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
          {[...settingRows(comparison, text), ...(hasBlown ? [] : pitchRows(comparison, text))].map(write)}
          {louder === null ? (
            <tr>
              <th scope="row">{t.louder}</th>
              <td colSpan={2}>{t.unlike}</td>
            </tr>
          ) : write([t.louder, '0 dB', `${signed(louder, 1)} dB`])}
        </tbody>
        {shifts.length === 0 ? null : (
          <tbody data-part="shifts">
            <tr>
              <th scope="rowgroup" colSpan={3}>{t.shifts}</th>
            </tr>
            {shifts.map(write)}
          </tbody>
        )}
        <tbody>
          <tr>
            <th scope="rowgroup">{t.atMoment}</th>
            {notes.map((note, i) => (
              <td key={i} className="text-changed">
                {note}
              </td>
            ))}
          </tr>
          {[...(hasBlown ? pitchRows(comparison, text) : []), ...momentRows(comparison, text)].map(write)}
        </tbody>
      </table>
      <p className="mt-1 text-muted">{[t.note, ...([before, after].some(({ source }) => source.run.bodies.length > 1) ? [t.pairNote] : [])].join(text.story.gap)}</p>
    </>
  );
}
