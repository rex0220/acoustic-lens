import { useState } from 'react';
import { type Experiment, EXPERIMENTS, type SampleId, SAMPLES } from '../samples';
import { FIRST_LOOK, type Look } from '../share/look';
import { settingsOf } from '../share/settings';
import { TEXTS } from '../text';
import { useDrafts } from './hooks/use-drafts';
import { useLanguage } from './hooks/use-language';
import { usePlayer } from './hooks/use-player';
import { type Source, sourceOf } from './model/source';
import { ChangesPanel } from './panels/ChangesPanel';
import { ControlPanel } from './panels/ControlPanel';
import { FigurePanel, MiniFigures } from './panels/Figures';
import { Header } from './panels/Header';
import { MetersPanel } from './panels/MetersPanel';
import { StoryPanel } from './panels/StoryPanel';
import { ValuesPanel } from './panels/ValuesPanel';

const experimentOf = (id: Experiment['id']): Experiment => EXPERIMENTS.find((experiment) => experiment.id === id)!;
/** その名前の定義を使う実験 */
const experimentWith = (sample: SampleId): Experiment => EXPERIMENTS.find(({ before, after }) => before === sample || after === sample)!;
const sampleOf = (id: SampleId): Source => sourceOf(SAMPLES[id], id);

/** 画面の全体（docs/architecture.md 5.6）。並びは layout.css が決める。 */
export function App() {
  const [language, setLanguage] = useLanguage();
  const text = TEXTS[language];
  const [look, setLook] = useState<Look>(FIRST_LOOK);
  const handle = usePlayer(() => sampleOf('string-1'));
  const { player } = handle;
  const drafts = useDrafts(settingsOf(player.source.definition));
  const choose = (next: Experiment['id']): void => {
    const { before, after } = experimentOf(next);
    drafts.clear();
    handle.act((p) => p.open(sampleOf(after), before && sampleOf(before)));
  };
  const see = (changes: Partial<Look>): void => setLook((now) => ({ ...now, ...changes }));
  return (
    <div className="page">
      <Header text={text} language={language} onLanguage={setLanguage} experiment={experimentWith(player.pair.after.base).id} onExperiment={choose} />
      <ControlPanel {...handle} text={text} />
      <main className="screen">
        <div className="lead">
          <StoryPanel {...handle} text={text} />
          <FigurePanel handle={handle} look={look} onLook={see} text={text} />
        </div>
        <ChangesPanel {...handle} text={text} />
        <MiniFigures handle={handle} look={look} text={text} />
        <MetersPanel player={player} text={text} />
        <ValuesPanel handle={handle} tab={look.tab} onTab={(tab) => see({ tab })} drafts={drafts} text={text} />
      </main>
    </div>
  );
}
