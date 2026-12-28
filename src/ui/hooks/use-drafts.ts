import { useState } from 'react';
import type { NumberKey, Settings } from '../../share/settings';

/** 書きかけの数（5.11）。書き始めたときの値と一緒に覚え、値がほかで替わったら捨てる */
interface Draft {
  readonly written: string;
  readonly now: Settings[NumberKey];
}
export interface DraftsHandle {
  /** 書きかけの文字。無ければ `undefined` */
  readonly draftOf: (key: NumberKey) => string | undefined;
  readonly write: (key: NumberKey, written: string) => void;
  /** 捨てる。名前を省くと、すべて */
  readonly clear: (key?: NumberKey) => void;
}

/** 画面の全体が持つ。値の欄を閉じても、言語を替えても、残すため */
export function useDrafts(settings: Settings): DraftsHandle {
  const [drafts, setDrafts] = useState<Partial<Record<NumberKey, Draft>>>({});
  const entries = Object.entries(drafts) as [NumberKey, Draft][];
  const fresh = entries.filter(([key, { now }]) => now === settings[key]);
  // 描く前に捨てる。後で同じ値に戻っても、古い書きかけは出さない
  if (fresh.length < entries.length) setDrafts(Object.fromEntries(fresh));
  return {
    draftOf: (key) => fresh.find(([name]) => name === key)?.[1].written,
    write: (key, written) => setDrafts((before) => ({ ...before, [key]: { written, now: settings[key] } })),
    clear: (key) => setDrafts((before) => (key === undefined ? {} : Object.fromEntries(Object.entries(before).filter(([name]) => name !== key)))),
  };
}
