import { type BodyHarmonics, harmonicsOf } from '../../engine';
import { isSilent } from '../../explain';
import { fixed, hertz } from '../../text/format';
import { useReading, useShown } from '../hooks/use-player';
import { barPath, LEVELS, levelScale, placesFor, strideFor } from '../model/bars';
import { isSteady, isStruck, overlayOf } from '../model/other';
import { otherIn } from '../model/rebuild';
import { Chart, fitting, fontFor, type FigureProps, Key, OUTLINE, Stacked, widthOf } from './chart';

const COLORS = ['var(--color-first)', 'var(--color-second)'] as const;
/** 枠線を、塗った棒より左右に広くする幅（ピクセル） */
const WIDER = 2.5;
/** 枠線の下に敷く線。塗った棒の上でも、見分けられるようにする */
const EDGE = { ...OUTLINE, stroke: 'var(--color-panel)', strokeWidth: 4 } as const;
/** 枠線と重なっても読めるように、字を縁取る */
const HALO = { stroke: 'var(--color-panel)', strokeWidth: 4, strokeLinejoin: 'round', paintOrder: 'stroke' } as const;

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

  /** 「たたき終わりの値」。どちらか一方だけなら、どちらのことかも書く。左の「dB」にかからない長さにする */
  const struck = (() => {
    const [own, its] = [isStruck(source, shown), other !== null && isStruck(other.source, other.state)];
    if (other === null || own === its) return own ? t.struck : null;
    return fitting(own ? t.other.struckBars : t.other.struckOutlines, font, right - names);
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
          {struck === null ? null : <text data-part="struck" x={right} y={font * 1.05} textAnchor="end" className="fill-changed">{struck}</text>}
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

/** 図の下の説明。枠線の棒があるときは、どちらの側かと、2 つの側で違うことを書く（6.5） */
export function BarsNote({ handle, text: { bars: t } }: Pick<FigureProps, 'handle' | 'text'>) {
  const { pair, source } = handle.player;
  const { bodies } = source.run;
  const status = useReading(handle, (player) => {
    const overlay = overlayOf(player);
    return overlay === null ? 'alone' : overlay.state === 'over' ? 'over' : 'overlaid';
  });
  const fading = isSteady(source) ? t.steady : t.fading;
  const alone = [t.now, fading, t.silentNote].join(' ');
  if (status === 'alone') {
    return (
      <p>
        {bodies.length > 1 ? bodies.map(({ fundamental }, index) => <Key key={index} color={COLORS[index]!}>{hertz(fundamental)}</Key>) : null}
        {alone}
      </p>
    );
  }
  const other = otherIn(pair)!;
  const side = t.other.sides[pair.side === 'before' ? 'after' : 'before'];
  const [own, its] = [bodies[0]!, other.run.bodies[0]!].map(({ fundamental }) => hertz(fundamental));
  const fadings = isSteady(source) === isSteady(other) ? fading : isSteady(source) ? t.other.steadyBars : t.other.steadyOutlines;
  // 動いている間に、もう一方が鳴り終わっても、図の高さが変わらないように、2 つを重ねて置く
  return (
    <Stacked
      current={status}
      choices={[
        {
          key: 'overlaid',
          content: (
            <>
              <Key color="outline">{t.other.key(side, its!)}</Key>
              {[...(own === its ? [] : [t.other.pitch]), t.other.level, t.now, fadings, t.other.silentNote].join(' ')}
            </>
          ),
        },
        { key: 'over', content: `${t.other.over(side)} ${alone}` },
      ]}
    />
  );
}
