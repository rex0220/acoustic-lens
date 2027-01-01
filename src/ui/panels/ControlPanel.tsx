import { useRef, useState } from 'react';
import { VOLUME } from '../../audio/level';
import { UNITS } from '../../share/look';
import { chosenIn, limitOf, settingsOf } from '../../share/settings';
import type { Text } from '../../text';
import { decibels, moment } from '../../text/format';
import { sliderText } from '../../text/settings';
import type { PlayerHandle } from '../hooks/use-player';
import { JUMPS, type SliderKey, SPEEDS } from '../model/player';
import { positionOf, strengthAt, strengthFor, strengthMoved } from '../model/strength';
import { Actions, Button, Segments } from './Button';

/** 文字を大きくして入らなければ、中で折り返す */
const LABEL = 'flex max-w-full flex-wrap items-center gap-1.5 text-[0.8125rem] whitespace-nowrap text-muted';
const VALUE = 'font-mono font-semibold text-ink tabular-nums';

type ControlPanelProps = Pick<PlayerHandle, 'stage' | 'player' | 'act'> & { readonly onRestart: () => void; readonly text: Text };

/** スライダーで動くきざみ（5.11）。吹く強さは、割合で並ぶ目盛りなので、選べる値へ寄せるのは、こちらで行う（7.8） */
const STEPS: Readonly<Record<SliderKey, number | 'any'>> = { length: 0.005, at: 1, blow: 'any' };
/** 桁が変わっても、隣がずれない幅 */
const WIDTHS: Readonly<Record<SliderKey, string>> = { length: 'min-w-15', at: 'min-w-9', blow: 'min-w-15' };
/** 値のスライダー（UI-12）。押さえている間は、鳴り始めの形だけを見せ、離したとき（キーなら少し待ってから）に決まる */
function ValueSlider({ name, player, act, text }: Pick<ControlPanelProps, 'player' | 'act' | 'text'> & { readonly name: SliderKey }) {
  /** 指やマウスで押さえているか。`isKeyed` は、最後に動かしたのがキーか（1S-01） */
  const isHeld = useRef(false);
  const isKeyed = useRef(false);
  const { definition } = player.source;
  const value = settingsOf(definition)[name]!;
  const written = sliderText(name, value, text);
  const isBlow = name === 'blow';
  const { min, max } = limitOf(definition, name);
  const release = (): void => {
    isHeld.current = false;
    act((p) => p.settle(name));
  };
  return (
    <label className={LABEL}>
      {text.settings.names[name]}
      <input
        type="range"
        min={isBlow ? positionOf(min) : min}
        max={isBlow ? positionOf(max) : max}
        step={STEPS[name]}
        value={isBlow ? positionOf(value) : value}
        aria-valuetext={written}
        onPointerDown={({ button }) => {
          isHeld.current = button === 0; // 右のボタンでは、つまみは動かない
          isKeyed.current = false;
        }}
        onPointerMove={() => void (isKeyed.current = false)}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(event) => {
          isKeyed.current = true;
          const next = isBlow && !event.altKey && !event.ctrlKey && !event.metaKey ? strengthFor(event.key, value) : null;
          if (next === null) return;
          event.preventDefault(); // ブラウザーのきざみでは、選べる値に乗らない（2B-10）
          if (next !== value) act((p) => p.adjust(name, next, false));
        }}
        onChange={({ target }) => {
          const isDragged = isHeld.current && !isKeyed.current;
          const at = Number(target.value);
          const next = !isBlow ? at : isDragged ? strengthAt(at) : strengthMoved(value, at);
          if (isBlow && !isDragged && next === value) return; // 離した後の知らせ。待たずに、もう決まっている
          act((p) => p.adjust(name, next, isDragged));
        }}
        className="w-20 accent-accent"
      />
      <span aria-hidden="true" className={`${WIDTHS[name]} ${VALUE}`}>
        {written}
      </span>
    </label>
  );
}

/** 操作（UI-02・UI-12・AUD-01）。狭い窓では、いつも要るもののほかを畳む（5.6）。 */
export function ControlPanel({ stage, player, act, onRestart, text }: ControlPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const t = text.controls;
  const { state, isGoing, speed, unit, source } = player;
  const { volume, trouble } = stage;
  const { definition, run } = source;
  const { kind, how } = chosenIn(definition);
  const isAtStart = state.tick === 0;
  const isAtEnd = state.tick === run.end;
  const written = moment(state.seconds, text.time);
  const loudness = decibels(volume.decibels);

  return (
    <section aria-label={t.title} className="controls flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-line bg-panel px-2.5 py-1.5">
      <div className="flex flex-wrap gap-1.5">
        <Button tone="run" note={t.beginNote} onClick={() => act((p) => p.begin())}>
          {t.begin[how === null ? 'string' : how === 'blow' ? 'blown' : 'pipe']}
        </Button>
        {/* 字が替わっても、隣がずれない幅 */}
        <Button className="min-w-24" disabled={!isGoing && isAtEnd} note={isGoing ? undefined : isAtEnd ? t.atEnd : t.resumeNote} onClick={() => act((p) => (isGoing ? p.pause() : p.resume()))}>
          {isGoing ? t.pause : t.resume}
        </Button>
        <Button disabled={isAtStart} note={isAtStart ? t.atStart : undefined} onClick={() => act((p) => p.stepBack())}>
          {t.stepBack}
        </Button>
        <Button disabled={isAtEnd} note={isAtEnd ? t.atEnd : undefined} onClick={() => act((p) => p.step())}>
          {t.step}
        </Button>
      </div>
      <div className={LABEL}>
        <Button isPressed={volume.isMuted} onClick={() => act((_, s) => s.setVolume({ isMuted: !volume.isMuted }))}>
          {t.mute}
        </Button>
        <label className={LABEL}>
          {t.volume}
          <input
            type="range"
            min={VOLUME.min}
            max={VOLUME.max}
            step={1}
            value={volume.decibels}
            aria-valuetext={loudness}
            onChange={({ target }) => act((_, s) => s.setVolume({ decibels: Number(target.value) }))}
            className="w-16 accent-accent"
          />
          <span aria-hidden="true" className={`min-w-14 ${VALUE}`}>
            {loudness}
          </span>
        </label>
      </div>
      {/* 音を出せないわけ。割り込まずに読み上げる（5.6）。場所は、いつも置いておく。後から足した場所は、読まれないことがあるため */}
      <p role="status" className={`min-w-0 text-[0.8125rem] text-changed ${trouble === null ? 'sr-only' : ''}`}>
        {trouble === null ? '' : text.troubles[trouble]}
      </p>
      <ValueSlider name="length" player={player} act={act} text={text} />
      {kind === 'open' || kind === 'closed' ? (
        <div className={LABEL}>
          <span aria-hidden="true">{text.settings.left}</span>
          <Segments label={text.settings.left} current={kind} choices={(['open', 'closed'] as const).map((key) => ({ key, label: text.settings.ends[key] }))} onChoose={(key) => act((p) => p.turnInto(key))} />
        </div>
      ) : (
        <ValueSlider name="at" player={player} act={act} text={text} />
      )}
      {how === 'blow' ? <ValueSlider name="blow" player={player} act={act} text={text} /> : null}
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="rounded border border-line px-2 py-1 text-sm font-semibold hover:bg-raised md:hidden">
        {t.more}
      </button>
      <div className={isOpen ? 'contents' : 'contents max-md:hidden'}>
        <Button note={t.resetNote} onClick={() => act((p) => p.jump('start'))}>
          {t.reset}
        </Button>
        {/* 広い窓では、題名の行にある（P33）。文字を大きくして入らなければ、中で折り返す */}
        <Button className="restart max-w-full text-left whitespace-normal! md:hidden" note={text.restartNote} onClick={onRestart}>
          {text.restart}
        </Button>
        <div className={LABEL} title={t.unitNote}>
          <span aria-hidden="true">{t.unit}</span>
          <Segments label={t.unit} current={unit} choices={UNITS.map((key) => ({ key, label: t.units[key] }))} onChoose={(key) => act((p) => p.setUnit(key))} />
        </div>
        <div className={LABEL}>
          <span aria-hidden="true">{t.speed}</span>
          <Segments label={t.speed} current={speed} choices={SPEEDS.map((key) => ({ key, label: t.speeds[key] }))} onChoose={(key) => act((p) => p.setSpeed(key))} />
          {t.soundOnly}
        </div>
        <div className={LABEL}>
          <span aria-hidden="true">{t.jump}</span>
          <Actions label={t.jump} actions={JUMPS.map((key) => {
            const [label, name] = t.jumps[key === 'trip' && how === 'blow' ? 'blown' : key];
            return { key, label: label!, name: name! };
          })} onPress={(key) => act((p) => p.jump(key))} />
        </div>
        <label className={`${LABEL} flex-auto`}>
          {t.moment}
          {/* 値は刻みそのもの。矢印のキーで 1 刻みずつ動く（STP-04、5.5） */}
          <input type="range" min={0} max={run.end} step={1} value={state.tick} aria-valuetext={written} onChange={({ target }) => act((p) => p.seek(Number(target.value)))} className="w-15 flex-1 accent-accent" />
          {/* 読み上げは、つまみの aria-valuetext に任せる。動いている間に、読み上げを続けない */}
          <span aria-hidden="true" className={`min-w-26 text-right ${VALUE}`}>
            {written}
          </span>
        </label>
      </div>
    </section>
  );
}
