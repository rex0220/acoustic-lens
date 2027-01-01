import type { ReactNode } from 'react';
import { type BodyHarmonics, harmonicsOf } from '../../engine';
import { isSilent } from '../../explain';
import { fixed, hertz } from '../../text/format';
import { useReading, useShown } from '../hooks/use-player';
import { barPath, LEVELS, levelScale, placesFor, strideFor } from '../model/bars';
import { type Basis, basisOf, isSteady, overlayOf, spacingOf, type Told, toldIn, toldOf } from '../model/other';
import type { Player } from '../model/player';
import { otherIn } from '../model/rebuild';
import type { Source } from '../model/source';
import { Chart, fitting, fontFor, type FigureProps, HALO, Key, OUTLINE, Stacked, widthOf } from './chart';

/** 棒の数 */
const HARMONICS = 12;
const COLORS = ['var(--color-first)', 'var(--color-second)'] as const;
/** 枠線を、塗った棒より左右に広くする幅（ピクセル） */
const WIDER = 2.5;
/** 枠線の下に敷く線。塗った棒の上でも、見分けられるようにする */
const EDGE = { ...OUTLINE, stroke: 'var(--color-panel)', strokeWidth: 4 } as const;

/** 倍音の棒（UI-08、5.8）。弦が 2 本なら、1 本ずつの棒を並べる。見ていない側は、枠線だけの棒で重ねる（6.5）。描き替えのたびに描き直す */
export function BarsFigure({ handle, size, isSmall, text: { bars: t } }: FigureProps) {
  const shown = useShown(handle);
  const { source } = handle.player;
  const { bodies } = harmonicsOf(shown);
  const overlay = overlayOf(handle.player);
  const other = overlay === null || overlay.state === 'over' ? null : { ...overlay, state: overlay.state, harmonics: harmonicsOf(overlay.state).bodies[0]! };
  const font = fontFor(size, 12);
  const right = size.width - 2;
  const count = bodies[0]!.levels.length;
  const frequencies = bodies[0]!.frequencies.map((frequency) => fixed(frequency, 0));
  const names = Math.max(widthOf('−50', font), widthOf(t.order, font), widthOf('Hz', font)) + 8;
  // 文字を大きくすると、1 倍音の周波数が、左の「Hz」にかかる。かかる分だけ、棒を右へ寄せる
  const over = Math.max(0, (widthOf(frequencies[0]!, font) - (right - names) / count) / 2);
  const left = isSmall ? 2 : names + over;
  const top = isSmall ? 4 : font * 2;
  const bottom = size.height - font * (isSmall ? 1.4 : 3.3);
  const y = levelScale(top, bottom);
  const each = (right - left) / count;
  const places = placesFor(each, bodies.length);

  /** いまの波の値でないときは、いつの値か。2 つの側で違えば、どちらのことかも書く。左の「dB」にかからない長さにする */
  const tag = (() => {
    const tagOf = (basis: Basis) => (basis === 'struck' || basis === 'lasting' ? t.tags[basis] : null);
    const [own, its] = [basisOf(source, shown), other === null ? null : basisOf(other.source, other.state)];
    const mine = tagOf(own);
    if (its === null || its === own || its === 'silent') return mine && fitting(mine, font, right - names);
    const theirs = tagOf(its);
    const [full, short] = ([0, 1] as const).map((i) => [...(mine ? [t.other.tag(t.other.bars[i], mine[i])] : []), ...(theirs ? [t.other.tag(t.other.outlines[i], theirs[i])] : [])]) as [string[], string[]];
    return full.length === 0 ? null : fitting([full.join(t.other.tagGap), short.join(t.other.tagGap), short[0]!], font, right - names);
  })();
  const halo = other === null ? {} : HALO;
  /** 棒の無い所に書く字。横、縦、「0」の順に、入るものを選ぶ */
  const silentText = (x: number, room: number, key: number) => {
    if (widthOf(t.silent, font) + 4 <= room) return <text key={key} data-part="silent" {...halo} x={x} y={bottom - 5} textAnchor="middle">{t.silent}</text>;
    if (font * 1.2 <= room && widthOf(t.silent, font) + 10 <= bottom - top) return <text key={key} data-part="silent" {...halo} x={x} y={bottom - 5} dy={font * 0.36} transform={`rotate(-90 ${x} ${bottom - 5})`}>{t.silent}</text>;
    return <text key={key} data-part="silent" {...halo} x={x} y={bottom - 5} textAnchor="middle">0</text>;
  };
  /** 棒に重ねると出す説明の、1 行 */
  const detail = ({ frequencies: each, levels }: BodyHarmonics, i: number): string => t.detail(String(i + 1), hertz(each[i]!), isSilent(levels[i]!) ? t.silent : `${fixed(levels[i]!, 1)} dB`);
  const outline = (middle: number, level: number) => {
    const { left: from, width } = places[0]!;
    const path = barPath(middle + from - WIDER, width + 2 * WIDER, y(level), bottom);
    return (
      <>
        <path d={path} {...EDGE} />
        <path data-part="outline" d={path} {...OUTLINE} />
      </>
    );
  };
  const numberStride = strideFor(widthOf('12', font) + 3, each);
  const frequencyStride = strideFor(Math.max(...frequencies.map((written) => widthOf(written, font))) + 5, each);

  return (
    <Chart size={size} font={font} label={t.name}>
      {isSmall ? <path d={`M${left} ${bottom}H${right}`} stroke="var(--color-line)" /> : LEVELS.map((level, i) => (
        <g key={level}>
          <path d={`M${names} ${y(level)}H${right}`} stroke={`var(--color-${level === LEVELS.at(-1) ? 'line' : 'raised'})`} />
          {/* 低い図では、目盛りの数を 1 つおきにする */}
          {i % 2 === 1 && y(-10) - y(0) < font * 1.1 ? null : <text x={names - 6} y={y(level) + font * 0.36} textAnchor="end">{fixed(level, 0)}</text>}
        </g>
      ))}
      {isSmall ? null : (
        <>
          <text x={names - 6} y={font * 1.05} textAnchor="end">dB</text>
          <text x={names - 6} y={bottom + font * 1.75} textAnchor="end">{t.order}</text>
          <text x={names - 6} y={bottom + font * 3} textAnchor="end">Hz</text>
          {tag === null ? null : <text data-part="tag" x={right} y={font * 1.05} textAnchor="end" className="fill-changed">{tag}</text>}
        </>
      )}
      {Array.from({ length: count }, (_, i) => {
        const middle = left + each * (i + 0.5);
        const levels = bodies.map((body) => body.levels[i]!);
        const isAllSilent = levels.every(isSilent);
        return (
          <g key={i} data-harmonic={i + 1}>
            <title>{[...bodies.map((body) => detail(body, i)), ...(other === null ? [] : [t.other.detail(t.other.sides[other.side], detail(other.harmonics, i))])].join('\n')}</title>
            <rect x={left + each * i} y={top} width={each} height={size.height - top} fill="transparent" />
            {levels.map((level, index) => (isSilent(level) ? null : <path key={index} data-bar={index + 1} d={barPath(middle + places[index]!.left, places[index]!.width, y(level), bottom)} fill={COLORS[index]} />))}
            {other === null || isSilent(other.harmonics.levels[i]!) ? null : outline(middle, other.harmonics.levels[i]!)}
            {isSmall ? null : isAllSilent ? silentText(middle, each, 0) : levels.map((level, index) => (isSilent(level) ? silentText(middle + places[index]!.left + places[index]!.width / 2, places[index]!.width, index) : null))}
            {i % numberStride === 0 ? <text x={middle} y={bottom + font * (isSmall ? 1.2 : 1.75)} textAnchor="middle" className="fill-ink">{i + 1}</text> : null}
            {isSmall || i % frequencyStride !== 0 ? null : <text data-part="frequency" x={middle} y={bottom + font * 3} textAnchor="middle">{frequencies[i]}</text>}
          </g>
        );
      })}
    </Chart>
  );
}

type Other = Told | 'over' | null;
/** いま、図の下に書くことを決めるもの。見ている側と、枠線の側（重ねなければ `null`） */
function toldBy(player: Player): readonly [own: Told, its: Other] {
  const overlay = overlayOf(player);
  return [toldOf(player.source, player.shown), overlay === null ? null : overlay.state === 'over' ? 'over' : toldOf(overlay.source, overlay.state)];
}
/** 同じ文になるものは、同じ字にする。高さは、倍音の番号が同じなら変わらない */
const keyOf = (own: Told, its: Other): string => [own, its].map((told) => (told === null || told === 'over' ? told : `${told.basis} ${told.sounding?.overtone ?? 0}`)).join(' / ');

/** 図の下の説明。枠線の棒があるときは、どちらの側かと、2 つの側で違うことを書く（6.5・7.8） */
export function BarsNote({ handle, text: { bars: t } }: Pick<FigureProps, 'handle' | 'text'>) {
  const { pair, source } = handle.player;
  const current = useReading(handle, (player) => keyOf(...toldBy(player)));
  const [ownNow, itsNow] = toldBy(handle.player);
  const { bodies } = source.run;
  const other = otherIn(pair);
  const side = t.other.sides[pair.side === 'before' ? 'after' : 'before'];

  const about = ({ basis }: Told, of: Source): readonly string[] => (basis === 'silent' ? [t.mute] : basis === 'lasting' ? [t.lasting] : [t[basis], isSteady(of) ? t.steady : t.fading]);
  const beyond = ({ sounding }: Told, write: (n: string, frequency: string) => string): readonly string[] => (sounding !== null && sounding.overtone > HARMONICS ? [write(String(sounding.overtone), hertz(sounding.pitch, 0))] : []);
  const alone = (own: Told): readonly string[] => [...about(own, source), ...beyond(own, t.beyond), ...(own.basis === 'silent' ? [] : [t.silentNote])];
  /** 2 つの側の値の意味。同じなら 1 つに、違えば分けて書く */
  const both = (own: Told, its: Told, of: Source): readonly string[] => {
    const isWave = own.basis === 'now' || own.basis === 'struck';
    if (own.basis === its.basis && (!isWave || isSteady(source) === isSteady(of))) return about(own, source);
    if (own.basis === its.basis && isWave) return [t[own.basis], isSteady(source) ? t.other.steadyBars : t.other.steadyOutlines];
    const tell = ({ basis }: Told, each: Source, [mark]: readonly [string, string]): string => t.other.about[basis === 'now' ? (isSteady(each) ? 'steady' : 'fading') : basis](mark);
    return [tell(own, source, t.other.bars), tell(its, of, t.other.outlines)];
  };
  const overlaid = (own: Told, its: Told, of: Source): ReactNode => {
    if (its.basis === 'silent') return [t.other.muteKey(side), ...(own.basis === 'silent' ? [t.other.about.silent(t.other.bars[0])] : alone(own))].join(' ');
    const [fundamental, itsFundamental] = [source, of].map(({ run }) => hertz(run.bodies[0]!.fundamental)) as [string, string];
    const key = its.sounding === null ? t.other.key(side, itsFundamental) : t.other.soundingKey(side, hertz(its.sounding.pitch), String(its.sounding.overtone));
    return (
      <>
        <Key color="outline">{key}</Key>
        {[
          ...(fundamental !== itsFundamental ? [t.other.pitch] : hertz(spacingOf(source, own)) !== hertz(spacingOf(of, its)) ? [t.other.shifted] : []),
          ...(own.basis === 'silent' ? [] : [t.other.level]),
          ...both(own, its, of),
          ...beyond(own, t.beyond),
          ...beyond(its, (...words) => t.other.beyond(side, ...words)),
          t.other.silentNote,
        ].join(' ')}
      </>
    );
  };
  /** たたいている途中の側があるとき、もう一方は、弦か、吹いている間か、同じ「途中」。ほかは、同時にはまず出ないので、場所を取らない */
  const isApart = (own: Told, its: Other): boolean => {
    const pair = [[own, source], [its, other]] as const;
    return pair.some(([one]) => one !== null && one !== 'over' && one.basis === 'struck') && pair.some(([one, of]) => one === 'over' || (one !== null && one.basis === 'now' && of!.definition.bodies[0].type === 'pipe'));
  };
  // 動いている間に文が替わっても、図の高さが変わらないように、替わりうるものを全部、重ねて置く
  const choices = toldIn(source, ownNow).flatMap((own) =>
    (itsNow === null ? [null] : [...toldIn(other!, itsNow === 'over' ? null : itsNow), 'over' as const]).map((its) => ({
      key: keyOf(own, its),
      isRare: isApart(own, its),
      content:
        its === null ? (
          <>
            {bodies.length > 1 ? bodies.map(({ fundamental }, index) => <Key key={index} color={COLORS[index]!}>{hertz(fundamental)}</Key>) : null}
            {alone(own).join(' ')}
          </>
        ) : its === 'over' ? [t.other.over(side), ...alone(own)].join(' ') : overlaid(own, its, other!),
    })),
  );
  return <Stacked current={current} choices={choices.filter(({ key, isRare }) => !isRare || key === current)} />;
}
