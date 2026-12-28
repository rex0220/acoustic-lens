import type { ReactNode, Ref } from 'react';

const TONES = {
  usual: 'border-line text-ink not-aria-disabled:hover:bg-raised',
  run: 'border-ok text-ok not-aria-disabled:hover:bg-ok/15',
} as const;

interface ButtonProps {
  readonly onClick?: () => void;
  /** 欄に書いた値を決めるボタンか。働きは、欄の側に書く */
  readonly isSubmit?: boolean;
  /** 行の中に置く、小さいボタンか */
  readonly isSmall?: boolean;
  /** 読み上げの名前。見えている字だけでは、何のボタンか分からないときに付ける */
  readonly name?: string;
  /** 押せないか。`disabled` にすると、押したばかりのボタンからキーボードの位置が外れ、押せないわけも読めないので、`aria-disabled` にする */
  readonly disabled?: boolean;
  /** 入り切りするボタンの、いまの向き */
  readonly isPressed?: boolean;
  /** 目立たせる操作（弾く・たたく） */
  readonly tone?: keyof typeof TONES;
  /** 重ねると出す説明。名前だけでは働きが分かりにくいときと、押せないわけを書くときに付ける */
  readonly note?: string | undefined;
  readonly className?: string;
  readonly ref?: Ref<HTMLButtonElement>;
  readonly children: ReactNode;
}

/** 操作のボタン。形は Engine Lens にそろえる（UI-15）。 */
export function Button({ onClick, isSubmit = false, isSmall = false, name, disabled = false, isPressed, tone = 'usual', note, className = '', ref, children }: ButtonProps) {
  return (
    <button
      ref={ref}
      type={isSubmit ? 'submit' : 'button'}
      aria-label={name}
      onClick={disabled ? undefined : onClick}
      aria-disabled={disabled || undefined}
      aria-pressed={isPressed}
      title={note}
      className={`rounded border ${isSmall ? 'px-1.5 leading-5' : 'px-2 py-1 text-sm'} font-semibold whitespace-nowrap aria-disabled:cursor-not-allowed aria-disabled:border-line aria-disabled:text-faint aria-pressed:bg-here/20 aria-pressed:text-here aria-pressed:underline aria-pressed:underline-offset-4 ${TONES[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

interface Choice<T> {
  readonly key: T;
  readonly label: string;
  /** 重ねると出す説明 */
  readonly note?: string;
  /** 読み上げの名前。省くと `label` */
  readonly name?: string;
  /** 読み上げの名前の言語 */
  readonly lang?: string;
}
interface SegmentsProps<T> {
  readonly label: string;
  readonly choices: readonly Choice<T>[];
  /** いま選んであるもの。どれでもなければ `null` */
  readonly current: T | null;
  readonly onChoose: (key: T) => void;
}

const GROUP = 'flex max-w-full flex-wrap overflow-hidden rounded border border-line';
const PIECE = 'border-line px-1.5 text-[0.8125rem] leading-5.5 font-semibold whitespace-nowrap not-first:border-l focus-visible:-outline-offset-2';

interface ActionsProps<T extends string> {
  readonly label: string;
  /** name は、読み上げの名前 */
  readonly actions: readonly { readonly key: T; readonly label: string; readonly name: string }[];
  readonly onPress: (key: T) => void;
}
/** 区切り線でつないだ、1 列のボタン。押すと働く。形は `Segments` と同じ */
export function Actions<T extends string>({ label, actions, onPress }: ActionsProps<T>) {
  return (
    <div role="group" aria-label={label} className={GROUP}>
      {actions.map(({ key, label: text, name }) => (
        <button key={key} type="button" aria-label={name} onClick={() => onPress(key)} className={`${PIECE} text-ink hover:bg-raised`}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** 区切り線でつないだ、1 列のボタン。1 つを選ぶ */
export function Segments<T extends string | number>({ label, choices, current, onChoose }: SegmentsProps<T>) {
  return (
    <div role="group" aria-label={label} className={GROUP}>
      {choices.map(({ key, label: text, note, name, lang }) => (
        <button
          key={key}
          type="button"
          title={note}
          aria-label={name}
          lang={lang}
          aria-pressed={key === current}
          onClick={() => onChoose(key)}
          className={`${PIECE} ${key === current ? 'bg-here/20 text-here underline underline-offset-4' : 'text-ink hover:bg-raised'}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
