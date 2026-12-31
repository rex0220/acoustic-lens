import { energyOf, harmonicsOf } from '../../engine';
import { gapOf, noteOf } from '../../explain';
import type { Text } from '../../text';
import { fixed, hertz, joules, letterOf, metres, metresPerSecond, signed } from '../../text/format';
import type { Player } from '../model/player';

/** 計測（UI-09、5.10）。弦が 2 本なら、音名の代わりに、高さの違いを出す（P17・P20）。波の速さと波長は、1 本目のもの */
export function MetersPanel({ player: { source, state }, text: { meters: t, compare: { nothing } } }: { readonly player: Player; readonly text: Text }) {
  const { bodies, tapEnd } = source.run;
  const [first, second] = [bodies[0]!, bodies[1]];
  const { centroid } = harmonicsOf(state);
  const energy = bodies.reduce((sum, _, index) => sum + energyOf(state, index).total, 0);

  const pitch = (): readonly [label: string, value: string] => {
    if (second === undefined) {
      const note = noteOf(first.fundamental);
      return [t.note, `${letterOf(note)} ${t.cents(signed(note.cents, 0))}`];
    }
    const { kind, hertz: gap } = gapOf(first.fundamental, second.fundamental);
    return [t.gaps[kind], kind === 'same' || kind === 'near' ? t[kind] : kind === 'beat' ? t.beats(fixed(gap, 1)) : hertz(gap)];
  };
  const rows: readonly (readonly [label: string, value: string])[] = [
    [t.fundamental, second === undefined ? hertz(first.fundamental) : `${fixed(first.fundamental, 1)}/${hertz(second.fundamental)}`],
    pitch(),
    [t.speed, metresPerSecond(first.waveSpeed)],
    [t.wavelength, metres(first.waveSpeed / first.fundamental)],
    [state.tick < tapEnd ? t.centroidStruck : t.centroid, centroid === null ? nothing : hertz(centroid, 0)],
    [t.energy, joules(energy)],
  ];
  return (
    <section aria-label={t.title} className="meters-panel rounded-md border border-line bg-panel px-2.5 py-1.5">
      <dl className="meters">
        {rows.map(([label, value], i) => (
          <div key={i} className="min-w-0">
            <dt className="truncate text-[0.71875rem] leading-4 text-muted">{label}</dt>
            {/* 2 本の周波数は長いので、字を詰める */}
            <dd className="font-mono text-[0.9375rem] leading-5.5 font-semibold whitespace-nowrap tabular-nums max-md:text-[0.84375rem]">{i === 0 && second !== undefined ? <span className="text-[0.86em] tracking-tight">{value}</span> : value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
