import { useState } from 'react';
import { type Experiment, EXPERIMENTS, SAMPLES } from '../samples';
import { FIRST_LOOK, type Look } from '../share/look';
import { TEXTS } from '../text';
import { useLanguage } from './hooks/use-language';
import { usePlayer } from './hooks/use-player';
import { type Source, sourceOf } from './model/player';
import { ControlPanel } from './panels/ControlPanel';
import { FigurePanel, MiniFigures } from './panels/Figures';
import { Header } from './panels/Header';
import { MetersPanel } from './panels/MetersPanel';
import { Panel } from './panels/Panel';
import { StoryPanel } from './panels/StoryPanel';

const FIRST: Experiment['id'] = 'string';
/** 実験を開いたときに見せるもの */
const openingOf = (id: Experiment['id']): Source => sourceOf(SAMPLES[EXPERIMENTS.find((experiment) => experiment.id === id)!.after]);

/** 画面の全体（docs/architecture.md 5.6）。並びは layout.css が決める。 */
export function App() {
  const [language, setLanguage] = useLanguage();
  const text = TEXTS[language];
  const [experiment, setExperiment] = useState(FIRST);
  const [look, setLook] = useState<Look>(FIRST_LOOK);
  const handle = usePlayer(() => openingOf(FIRST));
  const { player } = handle;
  const choose = (next: Experiment['id']): void => {
    setExperiment(next);
    handle.act((p) => p.open(openingOf(next)));
  };
  const see = (changes: Partial<Look>): void => setLook((now) => ({ ...now, ...changes }));
  return (
    <div className="page">
      <Header text={text} language={language} onLanguage={setLanguage} experiment={experiment} onExperiment={choose} />
      <ControlPanel {...handle} text={text} />
      <main className="screen">
        <div className="lead">
          <StoryPanel {...handle} text={text} />
          <FigurePanel handle={handle} look={look} onLook={see} text={text} />
        </div>
        <section aria-label={text.changes.title} className="changes text-[0.8125rem] leading-6 text-muted">
          {text.changes.title}: <span className="text-faint">{text.pending}</span>
        </section>
        <MiniFigures handle={handle} look={look} text={text} />
        <MetersPanel player={player} text={text} />
        <Panel title={text.values.title} area="values" scrolls>
          <p className="text-[0.8125rem] text-faint">{text.pending}</p>
        </Panel>
      </main>
    </div>
  );
}
