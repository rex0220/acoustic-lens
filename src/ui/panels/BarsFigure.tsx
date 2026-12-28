import { harmonicsOf } from '../../engine';
import { isSilent } from '../../explain';
import { fixed, hertz } from '../../text/format';
import { useShown } from '../hooks/use-player';
import { barPath, LEVELS, levelScale, placesFor, strideFor } from '../model/bars';
import { Chart, fontFor, type FigureProps, Key, widthOf } from './chart';

const COLORS = ['var(--color-first)', 'var(--color-second)'] as const;

/** 倍音の棒（UI-08、5.8）。弦が 2 本なら、1 本ずつの棒を並べる。描き替えのたびに描き直す */
export function BarsFigure({ handle, size, isSmall, text: { bars: t } }: FigureProps) {
  const shown = useShown(handle);
  const { run } = handle.player.source;
  const { bodies } = harmonicsOf(shown);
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

  /** 棒の無い所に書く字。横、縦、「0」の順に、入るものを選ぶ */
  const silentText = (x: number, room: number, key: number) => {
    if (widthOf(t.silent, font) + 4 <= room) return <text key={key} data-part="silent" x={x} y={bottom - 5} textAnchor="middle">{t.silent}</text>;
    if (font * 1.2 <= room && widthOf(t.silent, font) + 10 <= bottom - top) return <text key={key} data-part="silent" x={x} y={bottom - 5} dy={font * 0.36} transform={`rotate(-90 ${x} ${bottom - 5})`}>{t.silent}</text>;
    return <text key={key} data-part="silent" x={x} y={bottom - 5} textAnchor="middle">0</text>;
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
          {shown.tick < run.tapEnd ? <text data-part="struck" x={right} y={font * 1.05} textAnchor="end" className="fill-changed">{t.struck}</text> : null}
        </>
      )}
      {Array.from({ length: count }, (_, i) => {
        const middle = left + each * (i + 0.5);
        const levels = bodies.map((body) => body.levels[i]!);
        const isAllSilent = levels.every(isSilent);
        return (
          <g key={i} data-harmonic={i + 1}>
            <title>{bodies.map((body) => t.detail(String(i + 1), hertz(body.frequencies[i]!), isSilent(body.levels[i]!) ? t.silent : `${fixed(body.levels[i]!, 1)} dB`)).join('\n')}</title>
            <rect x={left + each * i} y={top} width={each} height={size.height - top} fill="transparent" />
            {levels.map((level, index) => (isSilent(level) ? null : <path key={index} data-bar={index + 1} d={barPath(middle + places[index]!.left, places[index]!.width, y(level), bottom)} fill={COLORS[index]} />))}
            {isSmall ? null : isAllSilent ? silentText(middle, each, 0) : levels.map((level, index) => (isSilent(level) ? silentText(middle + places[index]!.left + places[index]!.width / 2, places[index]!.width, index) : null))}
            {i % numberStride === 0 ? <text x={middle} y={bottom + font * (isSmall ? 1.2 : 1.75)} textAnchor="middle" className="fill-ink">{i + 1}</text> : null}
            {isSmall || i % frequencyStride !== 0 ? null : <text data-part="frequency" x={middle} y={bottom + font * 3} textAnchor="middle">{frequencies[i]}</text>}
          </g>
        );
      })}
    </Chart>
  );
}

/** 図の下の説明 */
export function BarsNote({ handle: { player }, text: { bars: t } }: Pick<FigureProps, 'handle' | 'text'>) {
  const { definition, run } = player.source;
  const isSteady = definition.bodies.every(({ decay }) => decay === null);
  return (
    <p>
      {run.bodies.length > 1 ? run.bodies.map(({ fundamental }, index) => <Key key={index} color={COLORS[index]!}>{hertz(fundamental)}</Key>) : null}
      {[t.now, isSteady ? t.steady : t.fading, t.silentNote].join(' ')}
    </p>
  );
}
