import { useEffect, useState } from 'react';
import type { InstrumentDefinition } from '../../engine';
import { findRemedy, type Remedy } from '../../explain';

/** つまみを動かしている間は始めないように、定義が落ち着くのを待つ時間（ミリ秒） */
const SETTLED = 150;

/**
 * 吹いても鳴らないときの、何を変えると鳴るか（UI-20、2B-08、docs/architecture.md 7.9）。まだ求めている間と、`wanted` でないときは `null`。
 * 1 つ試すのに、2 秒ぶんの計算が要る。描いた後に 1 つずつ試して、画面を止めない。定義が替わったら、途中でやめる
 */
export function useRemedy(definition: InstrumentDefinition, wanted: boolean): Remedy | null {
  const [found, setFound] = useState<{ readonly definition: InstrumentDefinition; readonly remedy: Remedy } | null>(null);
  const known = found?.definition === definition ? found.remedy : null;
  const isNeeded = wanted && known === null;
  useEffect(() => {
    if (!isNeeded) return undefined;
    const search = findRemedy(definition);
    const next = (): void => {
      const { done, value } = search.next();
      if (done) setFound({ definition, remedy: value });
      else timer = setTimeout(next);
    };
    let timer = setTimeout(next, SETTLED);
    return () => clearTimeout(timer);
  }, [definition, isNeeded]);
  return wanted ? known : null;
}
