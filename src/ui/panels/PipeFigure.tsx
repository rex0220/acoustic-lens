import { breathOf, breathRangeOf, type PipeDefinition, pressureOf, type Run, shapeOf } from '../../engine';
import { fixed } from '../../text/format';
import { useShown } from '../hooks/use-player';
import type { Size } from '../hooks/use-size';
import { overlapOf } from '../model/overlap';
import { singleOf } from '../model/overtone';
import { basePressureOf, grainPath, grainsOf, grainTimesOf, pressureBand, pressureLines, pressureReach, ROWS, tintsOf } from '../model/pipe';
import type { Source } from '../model/source';
import { drawnState, rangesAt } from '../model/slow';
import { Chart, type FigureProps, fontFor, fitting, RANGE_FILL, WavePaths, widthOf } from './chart';
import { EDGE, edgeAt, Jet, NOZZLE } from './Jet';
import { OvertoneMarks, scaleOf, type Space } from './Overtone';

/** 音圧の目盛りの基準 */
export const boundOf = (run: Run, pipe: PipeDefinition): string => `${fixed(basePressureOf(run, pipe), 0)} Pa`;
/** 管の図の枠。左と右の余白（ピクセル）と、断面の高さ */
function frameOf(run: Run, pipe: PipeDefinition, size: Size, isSmall: boolean) {
  const { width, height } = size;
  const left = isSmall ? 8 : 14;
  // 閉管の粒は、動きの頭（長さの 10%）だけ、右の端の外へ出る。音圧の目盛りの字も、ここに書く
  const spare = Math.max((width - left) / 11 + 4, isSmall ? 0 : widthOf(`+${boundOf(run, pipe)}`, fontFor(size, 12.5)) + 8);
  return { left, wide: width - left - spare, tall: isSmall ? height * 0.5 : Math.min(height * 0.36, 110) };
}
/** 倍音 1 つだけの形に使える所。断面の高さの 9 割まで */
export function spaceInPipe({ definition, run }: Source, size: Size): Space {
  const { wide, tall } = frameOf(run, definition.bodies[0] as PipeDefinition, size, false);
  return { room: tall * 0.45, across: wide / run.bodies[0]!.length };
}

/** 管の図（UI-03・UI-04・UI-06）。上に断面（音圧の色と空気の粒）、下に音圧の曲線を、横の位置をそろえて描く。描き替えのたびに描き直す */
export function PipeFigure({ handle, size, isSmall, look: { overtone }, text }: FigureProps) {
  const { player } = handle;
  const shown = useShown(handle);
  const { definition, run } = player.source;
  const { isFast, isCalm } = player;
  const t = text.body;
  const pipe = definition.bodies[0] as PipeDefinition;
  const isClosed = pipe.left === 'closed';
  const state = drawnState(run, shown, 0, isFast);
  const [shape, pressure] = [shapeOf(state, 0), pressureOf(state, 0)!];

  const { height } = size;
  const font = fontFor(size, 12.5);
  const base = basePressureOf(run, pipe);
  const bound = boundOf(run, pipe);
  const { left, wide, tall } = frameOf(run, pipe, size, isSmall);
  const start = shape.positions[0]!; // 補正を入れた開管では、左の端の外
  const stop = shape.positions.at(-1)!;
  const across = wide / (stop - start);
  const x = (position: number): number => left + (position - start) * across;
  /** 閉じた端が、いま動いている分（ピクセル）。粒と同じ倍率で描く（P26、6.6） */
  const push = isClosed ? shape.total[0]! * grainTimesOf(run, pipe) * across : 0;
  const place = (share: number): number => x(start + share * (stop - start));

  const top = isSmall ? height * 0.25 : 6 + (pipe.blow ? NOZZLE : 0); // 吹く管では、上に息の出口を描く
  const bottom = top + tall;
  const mouth = { x: x(pipe.length), top, tall };
  /** 端の名前と、息の向きを書ける、右の端 */
  const edge = pipe.blow ? edgeAt(pipe.blow, mouth) - EDGE - 4 : x(pipe.length);
  /** 息の向きを書くのに、少なくとも要る右の端。文字を大きくした狭い窓では、三角の下を通って、右へはみ出す。その分、曲線を下げる */
  const needed = pipe.blow ? x(0) + widthOf(t.inward('100'), font) : 0;
  const curveTop = bottom + font * (needed > edge ? 2.2 : 1.6);
  const middle = (curveTop + height) / 2;
  const reach = pressureReach(run, pipe);
  const y = (value: number): number => middle - (value / (reach * 1.12)) * ((height - curveTop) / 2);
  const overlap = isSmall || player.motion !== 'still' ? null : overlapOf(pressure, middle - y(1));
  const cells = pressure.total.length;
  const isMoving = !(isFast && isCalm);
  /** 音圧の目盛りの字。低い図では、下の字が図の外へ出ないように上げ、2 つが重なるなら、真ん中に 1 つだけ書く（2B-12） */
  const marks = (() => {
    const [above, below] = [y(base) + font * 0.36, Math.min(y(-base) + font * 0.36, height - font * 0.25)];
    return below - above < font * 1.1 ? [[`±${bound}`, middle + font * 0.36] as const] : [[`+${bound}`, above] as const, [`−${bound}`, below] as const];
  })();
  const breath = breathOf(state);
  const isWaiting = state.tick === 0;
  /** 端の名前と、息の向き。入らなければ、右の端の名前、左の端の名前の順に省く。息の数が替わっても動かないように、いちばん長いときの幅で決める。1x の間は、数が速く替わりすぎるので書かない（7.8） */
  const ends = (() => {
    const left = isClosed ? t.closedEnd : t.openEnd;
    const isIn = (...words: readonly string[]): boolean => widthOf(words.join(''), font) + font * (words.length - 1) <= edge - x(0);
    if (!breath || isWaiting || isFast) return { left, right: edge, name: isIn(left, t.openEnd) ? t.openEnd : null, inward: null }; // 右の端は、いつも開いた端
    const [longest, inward] = [100, breath.inward * 100].map((share) => t.inward(fixed(share, 0))) as [string, string];
    return { left: isIn(left, longest) ? left : null, right: Math.max(edge, needed), name: isIn(left, t.openEnd, longest) ? t.openEnd : null, inward };
  })();
  const single = overtone === null || isSmall ? null : singleOf(run, state, 0, overtone);
  const scale = overtone === null || single === null ? null : scaleOf(run, overtone, spaceInPipe(player.source, size));

  return (
    <Chart size={size} font={font} label={t.names[isClosed ? 'closed' : 'open']}>
      {isMoving ? tintsOf(pressure, (cell) => Math.max(place(cell / cells), x(0) + push), base, top, bottom).map(({ isHigh, shade, strength, path }) => (
        <path key={isHigh ? shade : -shade} data-part={isHigh ? 'high' : 'low'} d={path} fill={`var(--color-${isHigh ? 'high' : 'low'})`} opacity={strength * 0.85} />
      )) : null}
      <path data-part="wall" d={`M${x(0)} ${top}H${x(pipe.length)}M${x(0)} ${bottom}H${x(pipe.length)}`} stroke="var(--color-metal)" strokeWidth={4} />
      {isClosed ? <path data-part="closed-end" d={`M${x(0) + push} ${top - 2}V${bottom + 2}`} stroke="var(--color-metal)" strokeWidth={8} /> : null}
      {pipe.endCorrection ? <path data-part="extended" d={`${isClosed ? '' : `M${x(start)} ${top - 4}V${bottom + 4}`}M${x(stop)} ${top - 4}V${bottom + 4}`} stroke="var(--color-muted)" strokeWidth={1.5} strokeDasharray="2 3" /> : null}
      {isMoving ? <path data-part="grains" d={grainPath(grainsOf(shape, grainTimesOf(run, pipe), !isFast), place, (row) => top + (tall * (row + 0.7)) / (ROWS + 0.4))} stroke="var(--color-ink)" strokeWidth={isSmall ? 2 : 3} strokeLinecap="round" /> : null}
      {pipe.blow ? <Jet blow={pipe.blow} mouth={mouth} breath={breath} isWaiting={isWaiting} sway={isFast ? breathRangeOf(run, shown.tick) : null} isLineHidden={!isMoving} isSmall={isSmall} /> : null}
      {/* 音圧の曲線には重ねない。音圧の節と腹は、逆になる。閉じた端が動いた分は、一緒に寄せる（P32） */}
      {single === null || scale === null ? null : <OvertoneMarks single={single} middle={top + tall / 2} scale={scale} x={(position) => x(position) + push} isLineHidden={!isMoving} />}
      {isSmall ? null : (
        <>
          {ends.left === null ? null : <text x={x(0)} y={bottom + font * 1.3}>{ends.left}</text>}
          {ends.name === null && ends.inward === null ? null : (
            <text x={ends.right} y={bottom + font * 1.3} textAnchor="end">
              {ends.name}
              {ends.inward === null ? null : <tspan data-part="inward" dx={ends.name === null ? 0 : font} className="fill-ink">{ends.inward}</tspan>}
            </text>
          )}
          <path d={`M${x(start)} ${y(base)}H${x(stop)}M${x(start)} ${y(-base)}H${x(stop)}`} stroke="var(--color-raised)" />
          <path d={`M${x(start)} ${middle}H${x(stop)}`} stroke="var(--color-line)" />
          {marks.map(([label, at]) => (
            <text key={label} data-part="bound" x={x(stop) + 5} y={at}>
              {label}
            </text>
          ))}
          {isFast ? <path data-part="range" d={pressureBand(pressure, rangesAt(run, shown.tick, false)[0]!, x, y)} {...RANGE_FILL} /> : null}
          {isMoving ? <WavePaths lines={pressureLines(pressure, x, y)} isSmall={false} /> : null}
          {overlap === null ? null : <text data-part="overlap" x={x(start)} y={middle + font * (overlap === 'above' ? 1.6 : -0.8)}>{fitting(t.overlap, font, x(stop) - x(start))}</text>}
        </>
      )}
    </Chart>
  );
}
