import { useRef, useState } from 'react';
import { type ExperimentId, experimentWith, openingOf } from '../share/experiments';
import type { Look } from '../share/look';
import { settingsOf } from '../share/settings';
import { TEXTS } from '../text';
import { useDrafts } from './hooks/use-drafts';
import { useLanguage } from './hooks/use-language';
import { usePlayer } from './hooks/use-player';
import { openPage, useShare } from './hooks/use-share';
import { openedFrom, openIn } from './model/opened';
import { ChangesPanel } from './panels/ChangesPanel';
import { ControlPanel } from './panels/ControlPanel';
import { CopyButton } from './panels/CopyButton';
import { FigurePanel, MiniFigures } from './panels/Figures';
import { Header } from './panels/Header';
import { MetersPanel } from './panels/MetersPanel';
import { NoticeBar } from './panels/NoticeBar';
import { StoryPanel } from './panels/StoryPanel';
import { ValuesPanel } from './panels/ValuesPanel';

/** 画面の全体（docs/architecture.md 5.6）。並びは layout.css が決める。 */
export function App() {
  const [language, setLanguage] = useLanguage();
  const text = TEXTS[language];
  const [{ opened, notice }] = useState(openPage);
  const [look, setLook] = useState<Look>(opened.look);
  const handle = usePlayer(() => opened.after, (first) => openIn(first, opened));
  const { player } = handle;
  /** 「前」と「後」のどちらかが、吹く管か。狭い窓で、図の欄を高くする（7.8） */
  const hasBreath = [player.pair.before, player.pair.after].some((side) => side !== null && side.run.blowEnd !== null);
  const drafts = useDrafts(settingsOf(player.source.definition));
  /** 実験を選ぶ。共有 URL を開くのと、同じ道を通る（AD-23） */
  const choose = (next: ExperimentId): void => {
    const opening = openedFrom(openingOf(next));
    drafts.clear();
    setLook(opening.look);
    handle.act((p) => openIn(p, opening));
  };
  const experiment = experimentWith(player.pair.after.base).id;
  const restart = (): void => choose(experiment);
  const see = (changes: Partial<Look>): void => setLook((now) => ({ ...now, ...changes }));
  const share = useShare({
    handle,
    look,
    first: notice,
    onOpen: (next) => {
      drafts.clear();
      setLook(next);
    },
  });
  const copyButton = useRef<HTMLButtonElement>(null);
  const closeNotice = (): void => {
    share.closeNotice();
    copyButton.current?.focus(); // 押したボタンは消えるので
  };
  return (
    <div className="page">
      <Header text={text} language={language} onLanguage={setLanguage} experiment={experiment} onExperiment={choose} onRestart={restart}>
        <CopyButton copy={share.copy} text={text} ref={copyButton} />
      </Header>
      <NoticeBar notice={share.notice} onClose={closeNotice} text={text} />
      <ControlPanel {...handle} onRestart={restart} text={text} />
      <main className="screen">
        <div data-figure={look.figure} className={hasBreath ? 'lead has-breath' : 'lead'}>
          <StoryPanel {...handle} look={look} text={text} />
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
