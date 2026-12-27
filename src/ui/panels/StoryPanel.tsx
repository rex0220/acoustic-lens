import type { Text } from '../../text';
import type { PlayerHandle } from '../hooks/use-player';
import { Button } from './Button';
import { Panel } from './Panel';

type StoryPanelProps = Pick<PlayerHandle, 'stage' | 'player' | 'act'> & { readonly text: Text };

/** 解説（UI-10）。上に、計算できないときの知らせ、下に、消音の設定の案内を出す（5.6）。文は、実装の 4 で書く */
export function StoryPanel({ stage, player, act, text }: StoryPanelProps) {
  const { story: t } = text;
  return (
    <Panel title={t.title} area="story" scrolls>
      <div className="text-[0.8125rem] leading-[1.45]">
        {player.hasFailed ? (
          <p role="alert" className="text-changed">
            {t.failed}
          </p>
        ) : null}
        <p className="text-faint">{text.pending}</p>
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
