import type { ReactNode } from 'react';
import { type Experiment, EXPERIMENTS } from '../../samples';
import { type Language, LANGUAGES, type Text } from '../../text';
import { Segments } from './Button';
import { HelpButton } from './HelpButton';

const LANGUAGE_CHOICES = (Object.keys(LANGUAGES) as Language[]).map((key) => ({ key, label: key.toUpperCase(), name: LANGUAGES[key], note: LANGUAGES[key], lang: key }));

interface HeaderProps {
  readonly text: Text;
  readonly language: Language;
  readonly onLanguage: (language: Language) => void;
  readonly experiment: Experiment['id'];
  readonly onExperiment: (experiment: Experiment['id']) => void;
  readonly onRestart: () => void;
  /** 言語の前に置くもの（「URL をコピー」） */
  readonly children: ReactNode;
}

/** 題名、実験と言語を選ぶ欄、使い方の案内 */
export function Header({ text, language, onLanguage, experiment, onExperiment, onRestart, children }: HeaderProps) {
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-1 max-[32rem]:gap-x-1">
      <h1 className="text-lg leading-7 font-bold whitespace-nowrap max-md:text-base max-[32rem]:text-sm max-[25rem]:text-[0.8125rem]">{text.title}</h1>
      {/* 名前が入らなければ、次の行に送る。名前を切らないため。いちばん狭い窓では、欄の幅を、選んでいる名前に合わせる。長い名前のために、どの実験でも 2 行になるのを防ぐ */}
      <label className="flex min-w-0 items-center gap-1.5 text-sm text-muted">
        {/* 狭い窓では、題名と言語と 1 行に収めるため、読み上げだけに残す */}
        <span className="max-md:sr-only">{text.sample}</span>
        <select value={experiment} onChange={({ target }) => onExperiment(target.value as Experiment['id'])} className="min-w-0 rounded border border-line bg-raised px-1.5 py-0.5 text-sm font-semibold text-ink max-[32rem]:px-1 max-[32rem]:text-[0.8125rem] max-[25rem]:field-sizing-content max-[25rem]:px-0.5 max-[25rem]:text-xs">
          {EXPERIMENTS.map(({ id }) => (
            <option key={id} value={id}>
              {text.samples[id]}
            </option>
          ))}
        </select>
      </label>
      {/* 狭い窓では、題名の行が 2 段になるので、「ほかの操作」の中に置く（P33） */}
      <button type="button" title={text.restartNote} onClick={onRestart} className="restart shrink-0 rounded border border-line px-1.5 py-0.5 text-[0.8125rem] leading-5 font-semibold whitespace-nowrap text-ink hover:bg-raised max-md:hidden">
        {text.restart}
      </button>
      <div className="ml-auto flex shrink-0 items-center gap-2 max-[32rem]:gap-1">
        {children}
        <Segments label={text.language} current={language} choices={LANGUAGE_CHOICES} onChoose={onLanguage} />
        <HelpButton language={language} />
      </div>
    </header>
  );
}
