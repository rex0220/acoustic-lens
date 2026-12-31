import { useRef } from 'react';
import { kindOf } from '../../engine';
import { type Difference, differencesOf, settingsOf, standardOf } from '../../share/settings';
import type { Text } from '../../text';
import { settingName, settingText } from '../../text/settings';
import type { PlayerHandle } from '../hooks/use-player';
import { SIDES } from '../model/rebuild';
import { Button } from './Button';

type ChangesPanelProps = Pick<PlayerHandle, 'player' | 'act'> & { readonly text: Text };

/** 標準と違う値と、1 つずつ戻すボタン（UI-12）、「前の音」「後の音」（UI-14）。違う値が無くても、場所を取っておく */
export function ChangesPanel({ player, act, text }: ChangesPanelProps) {
  const row = useRef<HTMLElement>(null);
  const { changes: t, settings: s } = text;
  const { definition } = player.source;
  const [own, standard, kind] = [settingsOf(definition), standardOf(definition), kindOf(definition)];
  const changes = differencesOf(definition);

  /** 名前、いまの値、標準の値。弦が 2 本なのは、名前だけ */
  const wordsFor = (change: Difference): readonly [name: string, value?: string, standard?: string] => {
    if (change === 'pair') return [t.pair];
    if (change === 'left') return [s.left, s.ends.closed, s.ends.open];
    if (change === 'how') return [s.how, s.hows.blow, s.hows.tap];
    return [settingName(change, kind, text), settingText(change, own, text), settingText(change, standard, text)];
  };
  const restore = (change: Exclude<Difference, 'pair'>): void => {
    act((p) => (change === 'left' ? p.turnInto('open') : change === 'how' ? p.turnInto('tap') : p.restore(change)));
    row.current?.focus(); // 押したボタンは消えるので、行にフォーカスを残す
  };
  return (
    <section ref={row} tabIndex={-1} aria-label={t.title} className="changes scroll-pane flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.8125rem] leading-6 text-muted">
      <h2>
        {t.title}: {changes.length === 0 ? <span className="text-faint">{t.none}</span> : null}
      </h2>
      {changes.map((change) => {
        const [name, value, normal] = wordsFor(change);
        return (
          <span key={change} data-change={change} className="inline-flex flex-wrap items-center gap-x-1">
            {change === 'pair' ? <b className="font-semibold text-changed">{name}</b> : (
              <>
                {name} <b className="font-semibold whitespace-nowrap text-changed">{value}</b>
                <Button isSmall name={t.restoreName(name, normal!)} note={t.standard(normal!)} onClick={() => restore(change)}>
                  {t.restore}
                </Button>
              </>
            )}
          </span>
        );
      })}
      {player.pair.before === null ? null : (
        <span role="group" aria-label={t.listen} className="ml-auto inline-flex gap-1.5">
          {SIDES.map((side) => (
            <Button key={side} isSmall isPressed={player.pair.side === side} note={t.listenNotes[side]} onClick={() => act((p) => p.listen(side))}>
              {t.listens[side]}
            </Button>
          ))}
        </span>
      )}
    </section>
  );
}
