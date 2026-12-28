import { useEffect, useMemo, useRef } from 'react';
import { explain } from '../../explain';
import { tellStory, type Text } from '../../text';
import { unbroken } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { Button } from './Button';
import { Panel } from './Panel';

type StoryPanelProps = Pick<PlayerHandle, 'stage' | 'player' | 'act'> & { readonly text: Text };

/**
 * 解説（UI-10、5.9）。何を書くかは src/explain/、文は src/text/ が決める。上に、計算できないときの知らせ、下に、消音の設定の案内を出す（5.6）。
 * 読み上げで知らせるのは、この 2 つだけ。解説まで知らせると、動いている間、読み上げが続く
 */
export function StoryPanel({ stage, player, act, text }: StoryPanelProps) {
  const { story: t } = text;
  const { source, state, unit } = player;
  const speed = player.motion === 'move' ? player.speed : null;
  const story = useMemo(() => explain({ ...source, state, unit, speed }), [source, state, unit, speed]);
  const { title, paragraphs } = tellStory(story, text);
  // 欄の中を送ったまま、別の場面に替わったら、初めから見せる
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pane = body.current?.parentElement;
    if (pane) pane.scrollTop = 0;
  }, [title]);
  return (
    <Panel title={t.title} heading={unbroken(title)} isStrong area="story" scrolls>
      <div ref={body} className="text-[0.8125rem] leading-[1.45]">
        {player.hasFailed ? (
          <p role="alert" className="text-changed">
            {t.failed}
          </p>
        ) : null}
        {paragraphs.map((paragraph, i) => (
          <p key={i} className={i === 0 ? '' : 'mt-1'}>
            {unbroken(paragraph)}
          </p>
        ))}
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
