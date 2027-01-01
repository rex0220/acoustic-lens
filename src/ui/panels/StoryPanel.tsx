import { useMemo } from 'react';
import { explain } from '../../explain';
import type { Look } from '../../share/look';
import { tellGuide, tellRemedy, tellStory, type Text } from '../../text';
import { unbroken } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { useRemedy } from '../hooks/use-remedy';
import { useTop } from '../hooks/use-top';
import { guideOf } from '../model/guide';
import { Button } from './Button';
import { Panel } from './Panel';

type StoryPanelProps = Pick<PlayerHandle, 'stage' | 'player' | 'act'> & { readonly look: Look; readonly text: Text };

/**
 * 解説（UI-10、5.9）。何を書くかは src/explain/、文は src/text/ が決める。上に、計算できないときの知らせ、下に、消音の設定の案内を出す（5.6）。
 * 吹いても鳴らないときは、何を変えると鳴るかを、求まってから足す。それまでは、行を空けておく（UI-20、7.9）。
 * 実験の定義のまま、鳴り始めにいる間は、「次に押すボタン」の段落の代わりに、見どころを初めに出す（UI-16、6.3）。
 * 読み上げで知らせるのは、この 2 つだけ。解説まで知らせると、動いている間、読み上げが続く
 */
export function StoryPanel({ stage, player, act, look, text }: StoryPanelProps) {
  const { story: t } = text;
  const { source, state, unit } = player;
  const speed = player.motion === 'move' ? player.speed : null;
  const story = useMemo(() => explain({ ...source, state, unit, speed }), [source, state, unit, speed]);
  const { title, paragraphs } = tellStory(story, text);
  const isSilent = story.scene.kind === 'silent';
  const remedy = useRemedy(source.definition, isSilent);
  const guide = guideOf(player, story.scene.kind, look, stage.volume.isMuted);
  const told = guide === null ? paragraphs : [tellGuide(guide, text.controls.speeds[player.speed], text), paragraphs[0]!];
  // 題が同じでも、実験が替われば、見どころを初めから見せる
  const body = useTop(`${title}${guide?.id ?? ''}`);
  return (
    <Panel title={t.title} heading={unbroken(title)} isStrong area="story" scrolls>
      <div ref={body} className="text-[0.8125rem] leading-[1.45]">
        {player.hasFailed ? (
          <p role="alert" className="text-changed">
            {t.failed}
          </p>
        ) : null}
        {told.map((paragraph, i) => (
          <p key={i} className={i === 0 ? '' : 'mt-1'}>
            {unbroken(paragraph)}
          </p>
        ))}
        {isSilent ? <p className="mt-1">{remedy === null ? '\u00a0' : unbroken(tellRemedy(remedy, text))}</p> : null}
        <div role="status">
          {stage.isTipOpen ? (
            <p className="flex flex-wrap items-center gap-x-2 text-changed">
              {t.tip}
              <Button onClick={() => act((_, s) => s.closeTip())}>{t.close}</Button>
            </p>
          ) : null}
        </div>
      </div>
    </Panel>
  );
}
