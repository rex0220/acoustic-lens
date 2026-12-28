import { useEffect, useRef, useState } from 'react';
import { SAMPLES } from '../../samples';
import { FIRST_LOOK, FIRST_UNIT, type Look } from '../../share/look';
import { decodeShare, encodeShare, type ShareProblem } from '../../share/url';
import { type Opened, openedFrom, openIn, sharedFrom } from '../model/opened';
import type { Pair } from '../model/rebuild';
import { sourceOf } from '../model/source';
import { addressText, addressWith, clearAddress, useAddressChange } from './use-address';
import type { PlayerHandle } from './use-player';

// 共有 URL を開く・コピーする（SHR-01〜05、docs/architecture.md 5.12）。

/** 題名の下に出す知らせ。言語を替えられるように、文ではなく種類で持つ */
export type Notice =
  /** 開けなかった。`isStart` は、代わりに標準の弦を出したか。偽なら、画面はそのまま */
  | { readonly kind: 'problem'; readonly problem: ShareProblem; readonly isStart: boolean }
  /** 自動でコピーできなかった */
  | { readonly kind: 'manual'; readonly address: string };

/** 何も書かれていない URL で開くもの。標準の弦の鳴り始め */
const openStart = (): Opened => ({ after: sourceOf(SAMPLES['string-1'], 'string-1'), before: null, side: 'after', tick: 0, look: FIRST_LOOK, unit: FIRST_UNIT });
/** `#` の後ろの文字を開く。だめなら、そのわけ */
function openText(text: string): Opened | ShareProblem {
  if (text === '') return openStart();
  const result = decodeShare(text);
  return result.ok ? openedFrom(result.shared) : result.problem;
}
/** ページを開いたときの画面 */
export function openPage(): { readonly opened: Opened; readonly notice: Notice | null } {
  const opened = openText(addressText());
  return typeof opened === 'string' ? { opened: openStart(), notice: { kind: 'problem', problem: opened, isStart: true } } : { opened, notice: null };
}

/** 聴き比べる 2 つ。どちらかが別のものに替わったら、実験を選んだか、組み替えたか、URL を開いた */
type Two = Pick<Pair, 'before' | 'after'>;
const isSameTwo = (one: Two, other: Two): boolean => one.before === other.before && one.after === other.after;

export interface ShareHandle {
  readonly notice: Notice | null;
  readonly closeNotice: () => void;
  /**
   * いま見ているものの URL をコピーし、できたかを `tell` で知らせる。できなければ、知らせを出す。
   * 待つ間に、もう一度コピーするか、別のものを開くか、組み替えたら、何も出さず、`tell` も呼ばない
   */
  readonly copy: (tell: (isCopied: boolean) => void) => void;
}
interface ShareOptions {
  readonly handle: PlayerHandle;
  readonly look: Look;
  /** ページを開いたときの知らせ */
  readonly first: Notice | null;
  /** 開いた後に、アドレスが変わって、別のものを開いた */
  readonly onOpen: (look: Look) => void;
}

export function useShare({ handle: { player, act }, look, first, onOpen }: ShareOptions): ShareHandle {
  const { before, after } = player.pair;
  /** 知らせと、それを出したときの 2 つ */
  const [told, setTold] = useState<Two & { readonly notice: Notice | null }>({ notice: first, before, after });
  const tell = (notice: Notice | null): void => setTold({ notice, before: player.pair.before, after: player.pair.after });
  // 別のものに替わったら、描く前に消す
  if (told.notice !== null && !isSameTwo(told, player.pair)) tell(null);

  /** アドレスに書いてあるもの。替わったら、アドレスから消す */
  const written = useRef<Two>({ before, after });
  useEffect(() => {
    if (isSameTwo(written.current, { before, after })) return;
    written.current = { before, after };
    clearAddress();
  }, [before, after]);

  /** コピーの番号。替わっていたら、前のコピーの結果は出さない */
  const turn = useRef(0);
  useAddressChange((text) => {
    turn.current += 1;
    const opened = openText(text);
    if (typeof opened === 'string') {
      tell({ kind: 'problem', problem: opened, isStart: false });
      return;
    }
    act((p) => openIn(p, opened));
    written.current = player.pair;
    tell(null);
    onOpen(opened.look);
  });

  const copy: ShareHandle['copy'] = (done) => {
    const mine = (turn.current += 1);
    let address = '';
    act((p) => (address = addressWith(encodeShare(sharedFrom(p, look)))));
    const { pair } = player;
    const send = async (): Promise<void> => {
      let isCopied = true;
      try {
        await navigator.clipboard.writeText(address);
      } catch {
        isCopied = false; // 許されていないか、https でない
      }
      if (mine !== turn.current || !isSameTwo(pair, player.pair)) return;
      tell(isCopied ? null : { kind: 'manual', address });
      done(isCopied);
    };
    void send();
  };
  return { notice: told.notice, closeNotice: () => tell(null), copy };
}
