import type { InstrumentDefinition, PipeDefinition } from '../../engine';
import { FIGURES, type Figure, type Look, OVERTONES, SPANS } from '../../share/look';
import type { Text } from '../../text';
import { moment, times } from '../../text/format';
import { type PlayerHandle, useReading } from '../hooks/use-player';
import { type Size, useSize } from '../hooks/use-size';
import { overtoneStateOf, overtoneStatesOf } from '../model/overtone';
import { grainTimesOf } from '../model/pipe';
import type { Player } from '../model/player';
import type { Source } from '../model/source';
import { drawnState } from '../model/slow';
import { BarsFigure, BarsNote } from './BarsFigure';
import { Segments } from './Button';
import { type FigureProps, Key, Stacked } from './chart';
import { OvertoneNote } from './Overtone';
import { Panel } from './Panel';
import { boundOf, PipeFigure, spaceInPipe } from './PipeFigure';
import { frameFor, spaceInString, StringFigure } from './StringFigure';
import { WaveFigure, WaveNote } from './WaveFigure';

/** 大きさがまだ分からないときの、仮の大きさ（ピクセル） */
const ASSUMED: Size = { width: 480, height: 360, rootText: 16 };

interface FiguresProps {
  readonly handle: PlayerHandle;
  readonly look: Look;
  readonly text: Text;
}

/** 図 1 つ。`size` が 0 なら、狭い窓で隠れている */
function Drawing({ figure, ...props }: FigureProps & { readonly figure: Figure }) {
  if (props.size.width === 0 || props.size.height === 0) return null;
  const Body = props.handle.player.source.definition.bodies[0].type === 'string' ? StringFigure : PipeFigure;
  const Chosen = { body: Body, wave: WaveFigure, bars: BarsFigure }[figure];
  return <Chosen {...props} />;
}

const pipeIn = ({ bodies: [body] }: InstrumentDefinition): PipeDefinition | null => (body.type === 'pipe' ? body : null);
/** 「前」と「後」がどちらも管で、音圧の目盛りの基準が違うとき、その 2 つ */
function boundsOf({ before, after }: Player['pair']): readonly [before: string, after: string] | null {
  const boundIn = ({ definition, run }: Source): string | null => {
    const pipe = pipeIn(definition);
    return pipe && boundOf(run, pipe);
  };
  const [one, other] = [before && boundIn(before), boundIn(after)];
  return one === null || other === null || one === other ? null : [one, other];
}

interface BodyNoteProps {
  readonly handle: PlayerHandle;
  readonly size: Size;
  /** 1x で動いているときの文か */
  readonly isFast: boolean;
  readonly text: Text;
}
/** 弦と管の図の下の説明。線の名前と、図だけでは分からないこと（5.7） */
function BodyNote({ handle, size, isFast, text }: BodyNoteProps) {
  const { source, pair, isCalm } = handle.player;
  const { definition, run } = source;
  const t = text.body;
  const pipe = pipeIn(definition);
  const bounds = boundsOf(pair);
  const isMoving = !(isFast && isCalm);
  const notes = [
    ...(isFast ? [isCalm ? t.calm : t.slow] : []),
    ...(isFast && !isCalm && run.bodies.length > 1 ? [t.slowPair] : []),
    ...(pipe === null ? [t.stringTimes(times(frameFor(handle, size, false).times))] : isMoving ? [t.pipeNote, t[pipe.left === 'closed' ? 'closedTimes' : 'grainTimes'](times(grainTimesOf(run, pipe)), pipe.blow !== undefined)] : []),
    ...(pipe?.left === 'open' && isMoving ? [isFast ? t.withoutFlow : t.withFlow] : []),
    ...(pipe?.blow && !isMoving ? [t.breathNote] : []),
    ...(pipe?.endCorrection ? [t.extended] : []),
    ...(bounds === null ? [] : [t.scales(...bounds)]),
  ];
  return (
    <>
      {isMoving ? (
        <>
          <Key line="forward">{t.going}</Key>
          <Key line="backward">{t.coming}</Key>
          <Key line="total">{t.sum}</Key>
        </>
      ) : null}
      {isFast ? <Key line="range">{t.range}</Key> : null}
      {pipe?.blow ? <Key line="breath">{t.breath}</Key> : null}
      {notes.join(' ')}
    </>
  );
}

/** 図に描いている状態。共鳴体の順 */
const drawnStates = ({ source: { run }, shown, isFast }: Player) => run.bodies.map((_, index) => drawnState(run, shown, index, isFast));
/** 動いている間に替わる文（1x か、選んだ倍音の様子）を、重ねて置く。倍音の様子は、図の線と同じ時に替える（1S-03） */
function BodyNotes({ handle, size, overtone, text }: Omit<BodyNoteProps, 'isFast'> & Pick<Look, 'overtone'>) {
  const { source, isCalm } = handle.player;
  const { definition, run } = source;
  const speeds = ['1x', 'slow'] as const;
  const speed = useReading(handle, ({ isFast }) => speeds[isFast ? 0 : 1]);
  const now = useReading(handle, (player) => (overtone === null ? null : overtoneStateOf(player.source.run, drawnStates(player), overtone)));
  const noteOf = (key: (typeof speeds)[number]) => <BodyNote handle={handle} size={size} isFast={key === '1x'} text={text} />;
  if (overtone === null || now === null) return <Stacked current={speed} choices={speeds.map((key) => ({ key, content: noteOf(key) }))} />;
  const space = (definition.bodies[0].type === 'string' ? spaceInString : spaceInPipe)(source, size);
  return (
    <Stacked
      current={`${speed} ${now}`}
      choices={speeds.flatMap((key) =>
        overtoneStatesOf(run, now).map((each) => ({
          key: `${key} ${each}` as const,
          content: (
            <>
              {noteOf(key)} <OvertoneNote run={run} space={space} n={overtone} state={each} isLineHidden={key === '1x' && isCalm} text={text} />
            </>
          ),
        })),
      )}
    />
  );
}

/** 大きい図の欄。いまの時刻と、どの図を大きく見るかを選ぶ欄を、上に置く（UI-01・5.6）。 */
export function FigurePanel({ handle, look, onLook, text }: FiguresProps & { readonly onLook: (changes: Partial<Look>) => void }) {
  const { figures: t } = text;
  const { figure, span, overtone } = look;
  const [measured, measure] = useSize();
  const size = measured ?? ASSUMED;
  return (
    <Panel
      title={t.names[figure]}
      area="figure"
      tools={
        <>
          <span className="figure-time mr-auto font-mono font-semibold whitespace-nowrap text-here tabular-nums">{moment(handle.player.state.seconds, text.time)}</span>
          {figure === 'body' ? (
            <span className="flex max-w-full flex-wrap items-center gap-1 text-xs text-muted">
              <span aria-hidden="true" className="overtone-label">{text.overtone.label}</span>
              <Segments label={text.overtone.title} current={overtone ?? 0} choices={[{ key: 0, label: text.overtone.none }, ...OVERTONES.map((key) => ({ key, label: String(key) }))]} onChoose={(key) => onLook({ overtone: OVERTONES.find((n) => n === key) ?? null })} />
            </span>
          ) : null}
          {figure === 'wave' ? <Segments label={text.wave.title} current={span} choices={SPANS.map((key) => ({ key, label: text.wave.spans[key] }))} onChoose={(key) => onLook({ span: key })} /> : null}
          <Segments label={t.title} current={figure} choices={FIGURES.map((key) => ({ key, label: t.names[key] }))} onChoose={(key) => onLook({ figure: key })} />
        </>
      }
    >
      <div className="flex h-full flex-col">
        <div ref={measure} className="relative min-h-0 flex-1">
          <div className="absolute inset-0">
            <Drawing figure={figure} handle={handle} size={size} isSmall={false} look={look} text={text} />
          </div>
        </div>
        <div className="figure-note mt-1 text-xs text-muted">
          {figure === 'body' ? (
            <BodyNotes handle={handle} size={size} overtone={overtone} text={text} />
          ) : figure === 'wave' ? (
            <WaveNote handle={handle} look={look} text={text} />
          ) : (
            <BarsNote handle={handle} text={text} />
          )}
        </div>
      </div>
    </Panel>
  );
}

function MiniFigure({ figure, handle, look, text }: FiguresProps & { readonly figure: Figure }) {
  const [measured, measure] = useSize();
  return (
    <Panel title={text.figures.names[figure]}>
      <div ref={measure} className="relative h-full">
        <div className="absolute inset-0">
          <Drawing figure={figure} handle={handle} size={measured ?? ASSUMED} isSmall look={look} text={text} />
        </div>
      </div>
    </Panel>
  );
}
/** 小さい図の欄。大きく見ていない 2 つを出す */
export function MiniFigures({ handle, look, text }: FiguresProps) {
  return (
    <div className="minis">
      {FIGURES.filter((figure) => figure !== look.figure).map((figure) => (
        <MiniFigure key={figure} figure={figure} handle={handle} look={look} text={text} />
      ))}
    </div>
  );
}
