import type { Gap } from '../explain';
import type { Experiment } from '../samples';
import type { Figure } from '../share/look';

// 画面の文（docs/architecture.md 5.2）。en.ts は、これと同じ形にする。
// 数は、書き方をそろえるため、文字にしてから渡す。

export const ja = {
  title: 'Acoustic Lens',
  language: '言語',
  time: { millisecond: 'ミリ秒', second: '秒' },
  sample: '実験',
  samples: {
    string: '標準の弦',
    'open-closed': '開管と閉管',
    pluck: '弾く位置',
    beats: 'うなり',
  } satisfies Record<Experiment['id'], string>,
  /** まだ作っていない欄 */
  pending: 'この欄は、まだ作っていません。',
  controls: {
    title: '操作',
    /** 鳴り始めから動かす。弦と管で呼び方が違う */
    begin: { string: '▶ 弾く', pipe: '▶ たたく' },
    beginNote: '鳴り始めから動かします。速さが 1x なら、音が出ます。',
    pause: '⏸ Pause',
    resume: '▶ Resume',
    resumeNote: 'いまの時刻から、続きを動かします。',
    stepBack: '◀ Step Back',
    step: 'Step ▶',
    volume: '音量',
    mute: '消音',
    more: 'ほかの操作',
    reset: 'Reset',
    resetNote: '鳴り始めに戻して、止めます。',
    unit: '1 区間',
    unitNote: 'Step と Step Back で動く長さ。1/8 は、波が端から端まで進む時間の 8 分の 1',
    units: { eighth: '1/8', 'round-trip': '1 往復', tenth: '0.1 秒' },
    speed: '速さ',
    speeds: { 1: '1x', 200: '1/200x', 1000: '1/1000x' },
    /** 遅い速さと、止まっているときと、Step では、音を出さない（AUD-04） */
    soundOnly: '音は 1x だけ',
    jump: '移る',
    /** 左は、ボタンの字。右は、読み上げの名前 */
    jumps: { start: ['鳴り始め', '鳴り始めへ移る'], trip: ['1 往復め', '1 往復めへ移る'], end: ['鳴り終わり', '鳴り終わりへ移る'] },
    moment: '時刻',
    /** 押せないわけ */
    atStart: 'いま、鳴り始めにいます。',
    atEnd: 'いま、鳴り終わりにいます。',
  },
  /** 音を出せないわけ（5.4・5.6）。どれも、「弾く」「たたく」を押すと、音もやり直す */
  troubles: {
    unsupported: '音を出せません。このブラウザーか機械では、音の出口を作れませんでした。音なしで動かします。',
    blocked: '音を出せません。ブラウザーが、音を止めています。もう一度押すと、出ることがあります。音なしで動かします。',
    failed: '音を出せません。音を作るプログラムが動きませんでした。もう一度押すと、やり直します。音なしで動かします。',
    interrupted: '音が、途中で止められました。もう一度押すと、やり直します。音なしで続けます。',
  },
  story: {
    title: '解説',
    /** 計算できなかったとき（ENG-07） */
    failed: 'この値では計算できないので、最後に計算できた所で止めています。別の時刻か、別の実験を選んでください。',
    /** 消音の設定の案内（P13） */
    tip: '音が聴こえないときは、消音の設定と音量を確かめてください。',
    close: '閉じる',
  },
  changes: { title: '標準と違う値' },
  values: { title: '詳しい値' },
  figures: {
    title: '大きく見る図',
    names: { body: '弦と管', wave: '波形', bars: '倍音' } satisfies Record<Figure, string>,
  },
  body: {
    /** 図の読み上げの名前 */
    names: { string: '弦の形', strings: '2 本の弦の形', open: '開管の断面と音圧', closed: '閉管の断面と音圧' },
    going: '行きの波 →',
    coming: '← 帰りの波',
    sum: '足し算',
    range: '直近の 1 周期で動いた範囲',
    openEnd: '開いた端',
    closedEnd: '閉じた端',
    /** 弦の揺れの倍率 */
    stringTimes: (times: string) => `揺れは ${times} 倍に大きく描いています。`,
    pipeNote: '断面の赤は音圧が高い所、青は低い所。下の線は音圧。',
    grainTimes: (times: string) => `粒の動きは ${times} 倍に大きく描いています。`,
    withFlow: '管を通り抜ける流れも入れて描いています。',
    withoutFlow: '管を通り抜ける流れは、除いて描いています。',
    extended: '縦の点線は、開口端補正を入れた長さの端です。',
    slow: 'ゆっくり動かして見せています。実際の速さではありません。',
    slowPair: '2 本は、別々の周期で見せています。ずれは波形に出ます。',
    calm: '動きを減らす設定なので、動いた範囲だけを描いています。',
  },
  meters: {
    title: '計測',
    fundamental: '基音の周波数',
    note: '音名（A4=440 Hz）',
    cents: (cents: string) => `${cents} セント`,
    /** 弦が 2 本のとき、音名の代わりに出すもの（P17） */
    gaps: { same: '2 本の高さ', beat: '1 秒のうなり', apart: '周波数の差' } satisfies Record<Gap['kind'], string>,
    same: '同じ高さ',
    beats: (count: string) => `${count} 回`,
    speed: '波の速さ',
    wavelength: '基音の波長',
    centroid: 'スペクトルの重心',
    /** たたいている間は、たたき終わりの波から求めた値を出す（PHY-10） */
    centroidStruck: '重心（たたいた後）',
    energy: '残りのエネルギー',
  },
};
