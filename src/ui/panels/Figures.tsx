import type { PipeDefinition } from '../../engine';
import { FIGURES, type Figure, type Look } from '../../share/look';
import type { Text } from '../../text';
import { fixed, moment } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { type Size, useSize } from '../hooks/use-size';
import { grainTimesOf } from '../model/pipe';
import { Segments } from './Button';
import { Key } from './chart';
import { Panel } from './Panel';
import { PipeFigure } from './PipeFigure';
import { frameFor, StringFigure } from './StringFigure';

/** 大きさがまだ分からないときの、仮の大きさ（ピクセル） */
const ASSUMED: Size = { width: 480, height: 360, rootText: 16 };

interface FiguresProps {
  readonly handle: PlayerHandle;
  readonly look: Look;
  readonly text: Text;
}

/** 図 1 つ。`size` が 0 なら、狭い窓で隠れている */
function Drawing({ figure, handle, size, isSmall, text }: { readonly figure: Figure; readonly handle: PlayerHandle; readonly size: Size; readonly isSmall: boolean; readonly text: Text }) {
  if (size.width === 0 || size.height === 0) return null;
  if (figure !== 'body') return <p className="text-[0.8125rem] text-faint">{text.pending}</p>;
  const Body = handle.player.source.definition.bodies[0].type === 'string' ? StringFigure : PipeFigure;
  return <Body handle={handle} size={size} isSmall={isSmall} text={text} />;
}

/** 倍率を書く。いらない小数は書かない */
const times = (value: number): string => fixed(value, Number.isInteger(value) ? 0 : 1);

interface BodyNoteProps {
  readonly handle: PlayerHandle;
  readonly size: Size;
  /** 1x で動いているときの文か */
  readonly isFast: boolean;
  readonly text: Text;
}
/** 弦と管の図の下の説明。線の名前と、図だけでは分からないこと（5.7） */
function BodyNote({ handle, size, isFast, text }: BodyNoteProps) {
  const { source, isCalm } = handle.player;
  const { definition, run } = source;
  const t = text.body;
  const pipe = definition.bodies[0].type === 'pipe' ? (definition.bodies[0] as PipeDefinition) : null;
  const isMoving = !(isFast && isCalm);
  const notes = [
    ...(isFast ? [isCalm ? t.calm : t.slow] : []),
    ...(isFast && !isCalm && run.bodies.length > 1 ? [t.slowPair] : []),
    ...(pipe === null ? [t.stringTimes(times(frameFor(handle, size, false).times))] : isMoving ? [t.pipeNote, t.grainTimes(times(grainTimesOf(run, pipe)))] : []),
    ...(pipe?.left === 'open' && isMoving ? [isFast ? t.withoutFlow : t.withFlow] : []),
    ...(pipe?.endCorrection ? [t.extended] : []),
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
      {notes.join(' ')}
    </>
  );
}

/** 大きい図の欄。いまの時刻と、どの図を大きく見るかを選ぶ欄を、上に置く（UI-01・5.6）。 */
export function FigurePanel({ handle, look: { figure }, onLook, text }: FiguresProps & { readonly onLook: (changes: Partial<Look>) => void }) {
  const { figures: t } = text;
  const [measured, measure] = useSize();
  const size = measured ?? ASSUMED;
  return (
    <Panel
      title={t.names[figure]}
      area="figure"
      tools={
        <>
          <span className="mr-auto font-mono text-[0.9375rem] font-semibold whitespace-nowrap text-here tabular-nums">{moment(handle.player.state.seconds, text.time)}</span>
          <Segments label={t.title} current={figure} choices={FIGURES.map((key) => ({ key, label: t.names[key] }))} onChoose={(key) => onLook({ figure: key })} />
        </>
      }
    >
      <div className="flex h-full flex-col">
        <div ref={measure} className="relative min-h-0 flex-1">
          <div className="absolute inset-0">
            <Drawing figure={figure} handle={handle} size={size} isSmall={false} text={text} />
          </div>
        </div>
        {figure === 'body' ? (
          // 1x とほかの文を重ねて置き、いつも長いほうの高さを取る。動き始めるたびに、図の高さと倍率が変わらないようにするため
          <div className="figure-note grid grid-cols-[minmax(0,1fr)] text-xs text-muted">
            {[true, false].map((isFast) => (
              <p key={String(isFast)} aria-hidden={isFast !== handle.player.isFast} className={`col-start-1 row-start-1 ${isFast === handle.player.isFast ? '' : 'invisible'}`}>
                <BodyNote handle={handle} size={size} isFast={isFast} text={text} />
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

function MiniFigure({ figure, handle, text }: { readonly figure: Figure; readonly handle: PlayerHandle; readonly text: Text }) {
  const [measured, measure] = useSize();
  return (
    <Panel title={text.figures.names[figure]}>
      <div ref={measure} className="relative h-full">
        <div className="absolute inset-0">
          <Drawing figure={figure} handle={handle} size={measured ?? ASSUMED} isSmall text={text} />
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
        <MiniFigure key={figure} figure={figure} handle={handle} text={text} />
      ))}
    </div>
  );
}
