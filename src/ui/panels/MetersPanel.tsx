import { energyOf, harmonicsOf, isStiff, soundingOf } from '../../engine';
import { gapOf, noteOf } from '../../explain';
import type { Text } from '../../text';
import { fixed, hertz, joules, letterOf, metres, metresPerSecond, signed } from '../../text/format';
import { toldIn, toldOf } from '../model/other';
import type { Player } from '../model/player';
import { Stacked } from './chart';

/** 計測（UI-09、5.10・7.8）。弦が 2 本なら、音名の代わりに、高さの違いを出す（P17・P20）。硬い弦では、倍音ごとに波の速さが違うので、1 倍音のものと書く（8.7）。波の速さと波長は、1 本目のもの。吹く管では、基音の代わりに、鳴っている高さを出す（P48） */
export function MetersPanel({ player: { source, state }, text: { meters: t, compare: { nothing } } }: { readonly player: Player; readonly text: Text }) {
  const { bodies, tapEnd } = source.run;
  const [first, second] = [bodies[0]!, bodies[1]];
  const { centroid } = harmonicsOf(state);
  const energy = bodies.reduce((sum, _, index) => sum + energyOf(state, index).total, 0);

  const isBlown = source.run.blowEnd !== null;
  const sounding = soundingOf(state);
  /** 高さ（Hz）。吹いても鳴らなければ `null` */
  const heard = isBlown ? (sounding?.pitch ?? null) : first.fundamental;
  const pitch = (): readonly [label: string, value: string] => {
    if (second === undefined) {
      if (heard === null) return [t.note, nothing];
      const note = noteOf(heard);
      return [t.note, `${letterOf(note)} ${t.cents(signed(note.cents, 0))}`];
    }
    const { kind, hertz: gap } = gapOf(first.fundamental, second.fundamental);
    return [t.gaps[kind], kind === 'same' || kind === 'near' ? t[kind] : kind === 'beat' ? t.beats(fixed(gap, 1)) : hertz(gap)];
  };
  const rows: readonly (readonly [label: string, value: string])[] = [
    isBlown ? [sounding === null ? t.pitch : t.pitchOf(String(sounding.overtone)), heard === null ? nothing : hertz(heard)] : [t.fundamental, second === undefined ? hertz(first.fundamental) : `${fixed(first.fundamental, 1)}/${hertz(second.fundamental)}`],
    pitch(),
    [isStiff(source.definition) ? t.speedOfFirst : t.speed, metresPerSecond(first.waveSpeed)],
    [isBlown ? t.soundWavelength : t.wavelength, heard === null ? nothing : metres(first.waveSpeed / heard)],
    [state.tick < tapEnd ? t.centroidStruck : t.centroid, centroid === null ? nothing : hertz(centroid, 0)],
    [t.energy, joules(energy)],
  ];
  return (
    <section aria-label={t.title} className="meters-panel rounded-md border border-line bg-panel px-2.5 py-1.5">
      <dl className="meters">
        {rows.map(([label, value], i) => (
          <div key={i} className="min-w-0">
            {/* 「高さ（管の 17 倍音）」は、わずかに入らないので、字の間を詰める */}
            <dt className={`truncate text-[0.71875rem] leading-4 text-muted ${i === 0 && isBlown ? 'tracking-[-0.03em]' : ''}`}>{label}</dt>
            {/* 2 本の周波数と、英語の「C♯6 +13 cents」は長いので、字を詰める */}
            <dd className="font-mono text-[0.9375rem] leading-5.5 font-semibold whitespace-nowrap tabular-nums max-md:text-[0.84375rem]">{(i === 0 && second !== undefined) || (i === 1 && value.length > 12) ? <span className="text-[0.86em] tracking-tight">{value}</span> : value}</dd>
          </div>
        ))}
      </dl>
      {isBlown ? <div className="text-[0.71875rem] leading-4 text-muted"><Stacked current={toldOf(source, state).basis} choices={toldIn(source, null).map(({ basis }) => ({ key: basis, content: basis === 'struck' ? null : t.bases[basis] }))} /></div> : null}
    </section>
  );
}
