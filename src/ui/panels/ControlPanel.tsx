import { useState } from 'react';
import { VOLUME } from '../../audio/level';
import type { Text } from '../../text';
import { decibels, moment } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { JUMPS, SPEEDS, UNITS } from '../model/player';
import { Actions, Button, Segments } from './Button';

/** 文字を大きくして入らなければ、中で折り返す */
const LABEL = 'flex max-w-full flex-wrap items-center gap-1.5 text-[0.8125rem] whitespace-nowrap text-muted';
const VALUE = 'font-mono font-semibold text-ink tabular-nums';

/** 操作（UI-02・AUD-01）。狭い窓では、いつも要るもののほかを畳む（5.6）。 */
export function ControlPanel({ stage, player, act, text }: Pick<PlayerHandle, 'stage' | 'player' | 'act'> & { readonly text: Text }) {
  const [isOpen, setIsOpen] = useState(false);
  const t = text.controls;
  const { state, motion, speed, unit, source } = player;
  const { volume, trouble } = stage;
  const { definition, run } = source;
  const isMoving = motion === 'move';
  const isAtStart = state.tick === 0;
  const isAtEnd = state.tick === run.end;
  const written = moment(state.seconds, text.time);
  const loudness = decibels(volume.decibels);

  return (
    <section aria-label={t.title} className="controls flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-line bg-panel px-2.5 py-1.5">
      <div className="flex flex-wrap gap-1.5">
        <Button tone="run" note={t.beginNote} onClick={() => act((p) => p.begin())}>
          {t.begin[definition.bodies[0].type]}
        </Button>
        {/* 字が替わっても、隣がずれない幅 */}
        <Button className="min-w-24" disabled={!isMoving && isAtEnd} note={isMoving ? undefined : isAtEnd ? t.atEnd : t.resumeNote} onClick={() => act((p) => (isMoving ? p.pause() : p.resume()))}>
          {isMoving ? t.pause : t.resume}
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
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="rounded border border-line px-2 py-1 text-sm font-semibold hover:bg-raised md:hidden">
        {t.more}
      </button>
      <div className={isOpen ? 'contents' : 'contents max-md:hidden'}>
        <Button note={t.resetNote} onClick={() => act((p) => p.jump('start'))}>
          {t.reset}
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
          <Actions label={t.jump} actions={JUMPS.map((key) => ({ key, label: t.jumps[key][0]!, name: t.jumps[key][1]! }))} onPress={(key) => act((p) => p.jump(key))} />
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
