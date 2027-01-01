import { type FormEvent, type ReactNode, useId } from 'react';
import { kindOf } from '../../engine';
import { chosenIn, HOWS, isSwitch, KINDS, limitOf, type NumberKey, SETTING_KEYS, settingsOf } from '../../share/settings';
import type { Text } from '../../text';
import { LONGEST, readNumber, settingName, writeNumber } from '../../text/settings';
import type { DraftsHandle } from '../hooks/use-drafts';
import type { PlayerHandle } from '../hooks/use-player';
import { Button, Segments } from './Button';

type RebuildPanelProps = Pick<PlayerHandle, 'player' | 'act'> & { readonly drafts: DraftsHandle; readonly text: Text };
const ROW = 'flex flex-wrap items-center gap-x-1.5 gap-y-0.5';
const NAME = 'min-w-22 text-muted';

/** 数を書く欄 1 つ。範囲をいつも添え、外れたら、そのわけに替える。`noteId` は、ほかの所に書いた説明。Enter かボタンを押すまでは、何も変わらない */
function NumberField({ name, player, act, drafts, text, noteId, children }: RebuildPanelProps & { readonly name: NumberKey; readonly noteId?: string | undefined; readonly children?: ReactNode }) {
  const id = useId();
  const t = text.rebuild;
  const { definition } = player.source;
  const now = settingsOf(definition)[name]!;
  const written = now === null ? '' : writeNumber(now);
  const draft = drafts.draftOf(name);
  const limit = limitOf(definition, name);
  const value = draft === undefined ? now : readNumber(draft, limit);
  const wrong = typeof value === 'string' ? value : null;
  const range = [writeNumber(limit.min), writeNumber(limit.max)] as const;
  const beside = { long: t.long(LONGEST), outside: t.wrong(...range) };
  /** 押せないわけ。押せるなら無い */
  const reason = wrong ? t.reasons[wrong] : value === now ? t.reasons.same : undefined;

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (typeof value !== 'string' && value !== now) act((p) => p.set(name, value));
  };
  return (
    <form onSubmit={submit} className={ROW} data-field={name}>
      <label htmlFor={id} className={NAME}>
        {settingName(name, kindOf(definition), text)}
      </label>
      <input
        id={id}
        type="text"
        inputMode={limit.min < 0 ? 'text' : 'decimal'} // 数字だけの字盤には、負の符号が無いことがある
        autoComplete="off"
        value={draft ?? written}
        aria-invalid={wrong !== null}
        aria-describedby={noteId === undefined ? `${id}-range` : `${id}-range ${noteId}`}
        onChange={({ target }) => drafts.write(name, target.value)}
        className={`w-16 rounded border bg-raised px-1 text-right font-mono leading-5 tabular-nums ${wrong ? 'border-changed' : 'border-line'}`}
      />
      <span className="min-w-5 text-muted">{text.settings.units[name]}</span>
      <Button isSubmit isSmall disabled={reason !== undefined} note={reason} name={t.applyName(settingName(name, kindOf(definition), text))}>
        {t.apply}
      </Button>
      {children}
      <span id={`${id}-range`} className={wrong ? 'font-semibold text-changed' : 'text-faint'}>
        {wrong ? beside[wrong] : t.range(...range)}
      </span>
    </form>
  );
}

/** 組み替え（UI-12、5.11・8.7）。種類、開口端補正、硬さ、「減らない」は、押したときに決まる */
export function RebuildPanel(props: RebuildPanelProps) {
  const { player, act, drafts, text } = props;
  const { settings: t, rebuild } = text;
  const { definition } = player.source;
  const { kind, how } = chosenIn(definition);
  const settings = settingsOf(definition);
  const thickerId = useId();
  return (
    <>
      <div className={`mb-1 ${ROW}`}>
        <span aria-hidden="true" className={NAME}>
          {t.kind}
        </span>
        <Segments label={t.kind} current={kind} choices={KINDS.map((key) => ({ key, label: t.kinds[key] }))} onChoose={(key) => act((p) => p.turnInto(key))} />
        {kind === null ? <span className="text-muted">{rebuild.pairNote}</span> : null}
      </div>
      {how === null ? null : (
        <div className={`mb-1 ${ROW}`}>
          <span aria-hidden="true" className={NAME}>
            {t.how}
          </span>
          <Segments label={t.how} current={how} choices={HOWS.map((key) => ({ key, label: t.hows[key] }))} onChoose={(key) => act((p) => p.turnInto(key))} />
        </div>
      )}
      <div className="fields">
        {SETTING_KEYS.filter((key) => settings[key] !== undefined).map((key) =>
          isSwitch(key) ? (
            <div key={key} className={ROW}>
              <span aria-hidden="true" className={NAME}>
                {t.names[key]}
              </span>
              <Segments label={t.names[key]} current={settings[key] ? 'on' : 'off'} choices={(['off', 'on'] as const).map((each) => ({ key: each, label: t.corrections[each] }))} onChoose={(each) => act((p) => p.set(key, each === 'on'))} />
            </div>
          ) : (
            <NumberField key={key} name={key} noteId={key === 'diameter' ? thickerId : undefined} {...props}>
              {key === 'decay' ? (
                <Button
                  isSmall
                  isPressed={settings[key] === null}
                  onClick={() => {
                    drafts.clear(key);
                    act((p) => p.set(key, null));
                  }}
                >
                  {t.noDecay}
                </Button>
              ) : null}
            </NumberField>
          ),
        )}
      </div>
      <p className="mt-1 text-muted">
        {rebuild.note}
        {settings.diameter === undefined ? null : (
          <>
            {text.story.gap}
            <span id={thickerId}>{rebuild.thicker}</span>
          </>
        )}
      </p>
    </>
  );
}
