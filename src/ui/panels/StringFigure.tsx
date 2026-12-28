import { shapeOf } from '../../engine';
import { hertz } from '../../text/format';
import { type PlayerHandle, useShown } from '../hooks/use-player';
import type { Size } from '../hooks/use-size';
import { singleOf } from '../model/overtone';
import type { Source } from '../model/source';
import { rangesAt, slowState } from '../model/slow';
import { type Lane, linesOf, rangeBand, stringFrame } from '../model/string';
import { Chart, type FigureProps, fontFor, RANGE_FILL, WavePaths } from './chart';
import { OvertoneMarks, scaleOf, type Space } from './Overtone';

/** 留め具のぶんの、横の余白と、線の太さのぶんの、段の上下の余白 */
const [SIDE, SPARE] = [20, 4];
/** 弦の図の枠。文の側でも、倍率を書くために使う */
export function frameFor({ player }: Pick<PlayerHandle, 'player'>, { width, height }: Size, isSmall: boolean) {
  const side = isSmall ? 12 : SIDE;
  return stringFrame(player.source.run, { left: side, right: width - side, top: 0, bottom: height }, isSmall ? 3 : SPARE);
}
/** 倍音 1 つだけの形に使える所 */
export const spaceInString = ({ run }: Source, { width, height }: Size): Space => ({ room: height / run.bodies.length / 2 - SPARE, across: (width - 2 * SIDE) / run.bodies[0]!.length });

/** 弦の留め具。固定された端が分かる形にする */
function Holder({ x, middle, side }: { readonly x: number; readonly middle: number; readonly side: -1 | 1 }) {
  const marks = [-13, -4, 5].map((dy) => `M${x} ${middle + dy}l${side * 6} 5`).join('');
  return <path data-part="holder" d={`M${x} ${middle - 13}v26${marks}`} fill="none" stroke="var(--color-metal)" strokeWidth={3} />;
}

/** 弦の図（UI-03・UI-04・UI-06）。2 本なら、上下の 2 段。描き替えのたびに描き直す */
export function StringFigure({ handle, size, isSmall, look: { overtone }, text }: FigureProps) {
  const { player } = handle;
  const shown = useShown(handle);
  const { run } = player.source;
  const { isFast, isCalm } = player;
  const { x, lanes } = frameFor(handle, size, isSmall);
  const ranges = isFast ? rangesAt(run, shown.tick, true) : null;
  const font = fontFor(size, 12.5);
  const right = x(run.bodies[0]!.length);
  const scale = overtone === null || isSmall ? null : scaleOf(run, overtone, spaceInString(player.source, size));

  const draw = (lane: Lane, index: number) => {
    const { fundamental, length } = run.bodies[index]!;
    const state = isFast ? slowState(run, shown, index) : shown;
    const single = overtone === null ? null : singleOf(run, state, index, overtone);
    return (
      <g key={index} data-part="string">
        <path d={`M${x(0)} ${lane.middle}H${right}`} stroke="var(--color-line)" />
        {ranges === null ? null : <path data-part="range" d={rangeBand(ranges[index]!, length, x, lane)} {...RANGE_FILL} />}
        {isFast && isCalm ? null : <WavePaths lines={linesOf(shapeOf(state, index), x, lane)} isSmall={isSmall} />}
        <Holder x={x(0)} middle={lane.middle} side={-1} />
        <Holder x={right} middle={lane.middle} side={1} />
        {single === null || scale === null ? null : <OvertoneMarks single={single} middle={lane.middle} scale={scale} x={x} isLineHidden={isFast && isCalm} />}
        {isSmall || lanes.length === 1 ? null : (
          <text x={right} y={lane.top + font} textAnchor="end" className="fill-ink">
            {hertz(fundamental)}
          </text>
        )}
      </g>
    );
  };
  return (
    <Chart size={size} font={font} label={lanes.length > 1 ? text.body.names.strings : text.body.names.string}>
      {lanes.map(draw)}
    </Chart>
  );
}
