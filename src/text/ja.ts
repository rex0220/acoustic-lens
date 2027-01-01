import type { Kind } from '../engine';
import type { Beat, Gap, Returned, Weakness } from '../explain';
import type { Experiment } from '../samples';
import type { Lack, Leap } from '../share/experiments';
import type { Figure, Span, Tab } from '../share/look';
import type { How, NumberKey, SettingKey } from '../share/settings';
import type { ShareProblem } from '../share/url';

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
    blow: '吹き続ける',
    'overblow-open': '強く吹く（開管）',
    'overblow-closed': '強く吹く（閉管）',
    stiff: '硬い弦',
    'stiff-length': '長い弦と短い弦',
  } satisfies Record<Experiment['id'], string>,
  /** 選んでいる実験を、初めからやり直す（UI-18） */
  restart: '実験を初めから',
  restartNote: '選んでいる実験を、選び直したときと同じにします。',
  /** 実験の見どころ（UI-16、6.3） */
  guide: {
    head: '見どころ: ',
    string: '「Step ▶」で、三角の形が、行きの波と帰りの波に分かれ、1 往復で、また三角に戻ります。「▶ 弾く」で聴きます。',
    pipes: '長さは同じなのに、左の端を閉じると 1 オクターブ低くなり、偶数倍音が無くなります。「♪ 前の音」が開管、「♪ 後の音」が閉管です。',
    pluck: (end: string, middle: string) => `真ん中を弾くと、偶数倍音が無くなり、柔らかい音になります。「♪ 前の音」が端の近く（${end}）、「♪ 後の音」が真ん中（${middle}）です。`,
    beats: (gap: string) => `高さが ${gap} Hz 違う 2 本の弦です。「▶ 弾く」で、1 秒に ${gap} 回、大きくなったり小さくなったりします。波形のくびれが、静かな所です。`,
    blow: '「♪ 前の音」は、管をたたいた音で、すぐに消えます。「♪ 後の音」は、同じ管を吹いた音で、吹いている間は続きます。波が失う分を、息が足すからです。',
    /** 跳んだ先の高さと、その倍音の番号、無くなる倍音と残る倍音 */
    overblowOpen: (interval: string, overtone: string, gone: string, left: string) => `管は同じでも、強く吹くと、${interval}の音（${overtone} 倍音）に跳びます。${gone} 倍音は無くなり、${left} 倍音が残ります。`,
    overblowClosed: (interval: string, overtone: string) => `左の端を閉じた管は、2 倍音には跳べません。強く吹くと、${interval}の音（${overtone} 倍音）に跳びます。`,
    /** 「前」と「後」の、吹く強さ */
    strengths: (before: string, after: string) => `「♪ 前の音」が ${before}、「♪ 後の音」が ${after} です。前の音は小さく聴こえます。`,
    intervals: { octave: 'ほぼ 1 オクターブ上', twelfth: 'ほぼ 1 オクターブと 5 度上' } satisfies Record<Leap['interval'], string>,
    /** 1 往復までに押す回数、例に出す倍音の番号と、そのずれ */
    stiff: (steps: string, number: string, cents: string) =>
      `「Step ▶」を ${steps} 回押すと、1 倍音の波が 1 往復します。細かい波ほど速く進むので、形は、ちょうどは戻りません。高い倍音ほど、整数倍より高くなります（${number} 倍音で ${cents} セント）。「♪ 前の音」が硬さ無し、「♪ 後の音」が硬さ有りです。`,
    /** 例に出す倍音の番号、長い弦と短い弦のずれ、後の音が小さい分（dB） */
    stiffLength: (number: string, long: string, short: string, quieter: string) =>
      `太さが同じで、高さもほぼ同じ 2 本の弦です。「倍音」で、棒が点線から離れる分を比べます。${number} 倍音のずれは、前の長い弦が ${long} セント、後の短い弦が ${short} セントです。「♪ 後の音」は、約 ${quieter} dB 小さく聴こえます。`,
    /** いまの設定では足りないもの。渡すのは、いまの速さ */
    lacks: {
      unit: () => '1 区間は「1/8」にします。',
      body: () => '「弦と管」で見えます。',
      wave: () => '「波形」の「1 秒」で見えます。',
      bars: () => '「倍音」で見えます。',
      slow: (speed: string) => `${speed} では、音は出ません。「1x」で聴けます。`,
      muted: () => '消音中です。聴くときは、「消音」を外します。',
      silent: () => 'いまは、音は出ません。「1x」を選び、「消音」を外します。',
    } satisfies Record<Lack, (speed: string) => string>,
  },
  /** 共有 URL（5.12） */
  share: {
    copy: 'URL をコピー',
    copyNote: 'いまの弦や管と時刻を、「前」と図の見え方ごと開ける URL をコピーします。',
    copied: 'コピーしました',
    manual: '自動でコピーできませんでした。この URL を、選んでコピーしてください。',
    address: 'コピーする URL',
    problems: {
      unreadable: '共有 URL を読めませんでした。途中で切れているか、書き換わっています。',
      newer: 'この共有 URL は、新しい版の Acoustic Lens で作られています。ページを読み直すと、開けることがあります。',
      'unknown-sample': 'この共有 URL の実験は、この版の Acoustic Lens にはありません。',
      'out-of-range': 'この共有 URL は、組み替えの値が範囲の外なので、開けません。',
    } satisfies Record<ShareProblem, string>,
    /** 開けなかったときに、代わりに出しているもの */
    instead: { start: '標準の弦を出しています。', same: '画面は、そのままです。' },
    close: '閉じる',
  },
  controls: {
    title: '操作',
    /** 鳴り始めから動かす。弦、たたく管、吹く管で、呼び方が違う */
    begin: { string: '▶ 弾く', pipe: '▶ たたく', blown: '▶ 吹く' },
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
    jumps: { start: ['鳴り始め', '鳴り始めへ移る'], trip: ['1 往復め', '1 往復めへ移る'], blown: ['吹き終わり', '吹き終わりへ移る'], end: ['鳴り終わり', '鳴り終わりへ移る'] },
    moment: '時刻',
    /** 押せないわけ */
    atStart: 'いま、鳴り始めにいます。',
    atEnd: 'いま、鳴り終わりにいます。',
  },
  /** 音を出せないわけ（5.4・5.6）。どれも、「弾く」「たたく」「吹く」を押すと、音もやり直す */
  troubles: {
    unsupported: '音を出せません。このブラウザーか機械では、音の出口を作れませんでした。音なしで動かします。',
    blocked: '音を出せません。ブラウザーが、音を止めています。もう一度押すと、出ることがあります。音なしで動かします。',
    failed: '音を出せません。音を作るプログラムが動きませんでした。もう一度押すと、やり直します。音なしで動かします。',
    interrupted: '音が、途中で止められました。もう一度押すと、やり直します。音なしで続けます。',
  },
  story: {
    title: '解説',
    /** 計算できなかったとき（ENG-07） */
    failed: 'この値では計算できないので、最後に計算できた所で止めています。別の時刻か、値か、実験を選んでください。',
    /** 消音の設定の案内（P13） */
    tip: '音が聴こえないときは、消音の設定と音量を確かめてください。',
    close: '閉じる',
    /** 文と文の間 */
    gap: '',
    numbers: { to: '〜', separator: '・' },
    /** 書く桁で 0 になる小さい割合 */
    tiny: '0.1% 未満',
    tinyGap: '0.001 Hz 未満',
    /** 弦が 2 本のとき、何本目のことかを付ける。`of` は、文を並べる前。`on` は、文の中。`endOf` は、端の名前 */
    of: (order: string, told: string) => `${order} 本目の弦では、${told}`,
    on: (order: string, told: string) => `${order} 本目の弦では、${told}`,
    endOf: (order: string, end: string) => `${order} 本目の弦の${end}`,
    byFirst: '往復は、1 本目の弦で数えています。',
    /** 硬い弦（8.8）。倍音ごとに速さが違うので、何で数えたかを書く */
    byFundamental: '往復は、1 倍音の波で数えています。',
    playing: {
      title: (frequency: string, note: string) => `${frequency}、${note} の音です`,
      nearTitle: (frequency: string, note: string) => `${frequency}、${note} に近い音です`,
      sameTitle: (frequency: string) => `2 本とも ${frequency} の音です`,
      almostTitle: (frequency: string) => `2 本とも、ほぼ ${frequency} の音です`,
      beatTitle: (count: string) => `1 秒に ${count} 回、うなる音です`,
      apartTitle: (one: string, other: string) => `${one} と ${other} の、2 つの音です`,
      /** 高さのわけ。左は、同じ形に戻るまでの時間。右は、1 秒の回数 */
      why: {
        string: (time: string, count: string) => `波が 1 往復（${time}）するたびに、弦は同じ形に戻ります。だから、1 秒に ${count} 回揺れます。`,
        open: (time: string, count: string) => `波が 1 往復（${time}）するたびに、同じ形に戻ります。だから、1 秒に ${count} 回くり返します。`,
        closed: (time: string, count: string) => `左の端が閉じているので、波が 2 往復（${time}）しないと、同じ形に戻りません。だから、くり返すのは 1 秒に ${count} 回です。`,
      },
      /** 硬い弦の、高さのわけと、整数倍からのずれ（8.8） */
      stiff: {
        why: (count: string) => `1 倍音の波は、1 秒に ${count} 回往復します。`,
        pitch: 'これが、音の高さです。',
        example: (number: string, cents: string) => `細かい波ほど速いので、${number} 倍音は、ちょうど ${number} 倍より ${cents} セント高くなります。`,
      },
      /** 1 倍音が 20 Hz より低いとき（P76） */
      low: '1 倍音は低すぎて、ほとんど聴こえません。聴こえるのは、主に、上の倍音です。',
      octave: '同じ長さの開管より、ちょうど 1 オクターブ低い音です。',
      idealString: '曲げにくさの無い、理想の弦の計算です。',
      stiffString: '曲げにくさを入れた弦の計算です。',
      idealPipe: '理想の管の計算です。実物の管では、開いた端の外の空気も一緒に揺れるので、少し低くなります。',
      corrected: '開いた端の外の空気が一緒に揺れるぶん（開口端補正）も、入れた高さです。',
      beat: (one: string, other: string, count: string) => `${one} と ${other} の弦を、一緒に鳴らしています。山と山が重なると強め合い、山と谷が重なると打ち消し合うので、音は 1 秒に ${count} 回、大きくなったり小さくなったりします。`,
      each: '1 本ずつの倍音の大きさは、うなりに合わせては変わりません。',
      same: '2 本の高さが同じなので、うなりは起きません。',
      almost: (gap: string) => `2 本の高さの差は ${gap} です。1 回のうなりに 20 秒より長くかかるので、鳴っている間には 1 回も終わりません。それでも、少しずつずれて、足した音の大きさは変わっていきます。`,
      apart: (gap: string) => `周波数の差は ${gap} です。半音より離れているので、うなりではなく、2 つの高さの音とみなします。`,
    },
    overtones: {
      all: '1〜12 倍音が、どれも鳴っています。',
      sounding: (numbers: string) => `鳴っているのは、${numbers} 倍音です。`,
      /** 鳴り終わりでの書き方 */
      allLeft: '1〜12 倍音が、どれも残っています。',
      left: (numbers: string) => `残っているのは、${numbers} 倍音です。`,
      strongest: (number: string, gap: string) => `いま、いちばん強いのは ${number} 倍音で、基音は、それより ${gap} 小さい音です。`,
      fading: '高い倍音ほど早く減るので、音は、だんだん柔らかくなります。',
      steady: '減らない設定なので、この音色のまま続きます。',
      blown: '倍音の大きさは、音が続いているときの値です。',
      /** 吹く閉管の偶数倍で、聴こえるもの */
      driven: (numbers: string) => `${numbers} 倍音は、管では響かず、息が口の空気をじかに揺らす、わずかな音です。`,
      /** 弱い倍音のわけ（5.9）。右は、弾く位置か、吹いて鳴っている倍音の番号 */
      weak: {
        absent: (numbers: string, _at: string) => `${numbers} 倍音は、この管にはありません。片方の端が閉じていると、1 往復で正負が逆になるので、奇数倍だけになります。`,
        node: (numbers: string, at: string) => `${numbers} 倍音は、鳴りません。弾いた ${at} の所が、その倍音の節（動かない所）に当たるからです。`,
        near: (numbers: string, at: string) => `${numbers} 倍音は、初めから、ほぼ 0 です。弾いた ${at} の所が、その倍音の節（動かない所）に近いからです。`,
        untapped: (numbers: string, _at: string) => `${numbers} 倍音は、初めから、ほぼ 0 です。たたいた波に、その高さの成分が、ほとんどありません。`,
        dull: (numbers: string, _number: string) => `${numbers} 倍音は、ほぼ 0 です。片方の端が閉じていると、1 往復で正負が逆になるので、管は、奇数倍の高さでしか響きません。`,
        skipped: (numbers: string, number: string) => `${numbers} 倍音は、ほぼ 0 です。${number} 倍音の高さでくり返す音なので、その整数倍だけになるからです。`,
        uneven: (numbers: string, number: string) => `${numbers} 倍音は、ほぼ 0 です。${number} 倍音の高さでくり返すので、その整数倍だけになり、片方の端が閉じた管は、その中の奇数倍だけで響きます。`,
        unblown: (numbers: string, _at: string) => `${numbers} 倍音は、吹いている間も、ほぼ 0 です。息が起こす揺れに、その高さの成分が、ほとんどありません。`,
        faded: (numbers: string, _at: string) => `${numbers} 倍音は、鳴っている間に減って、ほぼ 0 になりました。高い倍音ほど、早く減ります。`,
      } satisfies Record<Weakness, unknown>,
    },
    slow: {
      title: (trip: string) => `${trip} 往復めです`,
      pace: (time: string, speed: string, seen: string) => `波は、1 往復に ${time}かかります。いまは ${speed} の速さなので、${seen}で 1 往復して見えます。`,
      ends: {
        string: '両端は固定されていて、動けません。だから、波は、端に着くたびに、正負が逆になって返ります。1 往復で 2 回逆になるので、元の向きに戻ります。',
        open: '両端が開いているので、波は、端に着くたびに、音圧の正負が逆になって返ります。1 往復で 2 回逆になるので、元の向きに戻ります。',
        closed: '開いた右の端では、音圧の正負が逆になって返り、閉じた左の端では、同じ正負のまま返ります。1 往復しても逆のままなので、元に戻るには、2 往復かかります。',
      },
      breath: '吹いている間は、右の端で返る波に、息が足した分も加わります。',
    },
    /** 吹く管だけの場面（7.9）。1 秒あたりの量は、右の `each` で書く */
    blown: {
      /** 1x で動いている間。題は、`playing` と同じ */
      courses: {
        rising: '音は、まだ育つ途中です。',
        unfinished: '音は、まだ育つ途中で、吹き終わるまでには、育ちきりません。',
        lasting: '息が足す分と、失われる分が釣り合って、同じ大きさで続いています。',
        fading: '吹き終わって、息が足す分は、もうありません。音は、だんだん小さくなっています。',
        ringing: '吹き終わって、息が足す分は、もうありません。減らない設定なので、音は、同じ大きさで続いています。',
      },
      near: (number: string, natural: string) => `管の ${number} 倍音（${natural}）に近い高さです。`,
      back: (number: string) => `管の ${number} 倍音の高さです。`,
      /** 届く時間と、周期の比（UI-19、2B-07） */
      reach: (delay: string, share: string) => `息が届く時間は ${delay}で、この音の 1 周期の ${share} 倍です。`,
      best: '息は、周期の 0.3 倍くらいで着くときに、いちばん強く波を押します。',
      leap: (delay: string, first: string, number: string, share: string) => `息が届く時間は ${delay}で、1 倍音の周期の ${first} 倍、${number} 倍音の ${share} 倍です。`,
      leapt: {
        open: (number: string) => `それで、1 倍音より ${number} 倍音のほうが、強く育ちます。`,
        /** 2 倍音のすぐ次。もっと上では、`higher` */
        closed: '閉じた管は、2 倍音では響かないので、次の 3 倍音が、1 倍音より強く育ちます。',
        higher: (number: string) => `閉じた管は、偶数倍では響かないので、奇数倍の中の ${number} 倍音が、1 倍音より強く育ちます。`,
      },
      silent: {
        titles: { losing: '吹いても、鳴りません', late: '育つのが遅くて、鳴りません' },
        losing: '息が足す分より、失われる分（口の渦と、管の中）のほうが多いので、小さな揺れが育ちません。',
        late: (duration: string) => `息が足す分のほうが多いので、小さな揺れは、少しずつ育ちます。でも、育つのが遅いので、吹いている ${duration}では、鳴っているとみなす大きさに届きません。`,
        none: '音が無いので、高さも倍音も、まだありません。',
        /** 2 秒では足りないとき。かすかに聴こえることがあるので、音が無いとは書かない（P61） */
        faint: 'まだ小さな音なので、高さも倍音も、出していません。',
      },
      /** 何を変えると鳴るか（2B-08）。右は、鳴る倍音の番号 */
      remedies: {
        blow: (value: string, number: string) => `吹く強さを ${value} にすると、${number} 倍音で鳴ります。`,
        length: (value: string, number: string) => `長さを ${value} に縮めると、${number} 倍音で鳴ります。`,
        decay: (value: string, number: string) => `減り方を ${value}に延ばすと、${number} 倍音で鳴ります。`,
        none: '標準の値に戻すと、鳴ります。',
      },
      released: {
        title: '吹き終わりです',
        unfinished: 'まだ育っている途中ですが、息を止めました。',
        stopped: '息を止めました。',
        fading: (time: string) => `息が足す分が無くなったので、ここからは、減り方のとおりに小さくなります。基音なら、${time}で 60 dB です。`,
        ringing: '息が足す分は無くなりましたが、減らない設定なので、ここからも、同じ大きさで続きます。',
        back: (pitch: string, number: string, natural: string) => `高さは、吹いている間の ${pitch} から、管の ${number} 倍音の ${natural} に戻ります。`,
        same: (number: string, natural: string) => `高さは、管の ${number} 倍音の ${natural} のままです。`,
      },
      growing: {
        titles: { rising: '音が、育つ途中です', unfinished: '音が、育ちきりません', lasting: '同じ大きさで、続いています', easing: '息を、弱めています' },
        passed: (time: string, trips: string) => `吹き始めから ${time}で、波は ${trips} 往復しました。`,
        why: '管の中の波が、息をわずかに揺らし、遅れて着いたその揺れが、波を押して、大きくします。',
        share: (share: string) => `いまの大きさは、続いているときの ${share} です。`,
        same: 'いまの大きさは、続いているときと、ほぼ同じです。',
        last: (share: string) => `いまの大きさは、吹き終わる直前の ${share} です。吹いている間には、育ちきりません。`,
        balance: (fed: string, vortex: string, pipe: string) => `続いているときは、息が足す分（1 秒に ${fed}）と、失われる分（口の渦で ${vortex}、管の中で ${pipe}）が、釣り合います。だから、それより大きくも、小さくもなりません。`,
        /** 吹き終わりの前の、息を弱めている間 */
        eased: (share: string) => `いまの大きさは、息を弱め始めたときの ${share} です。`,
        easedSame: 'いまの大きさは、息を弱め始めたときと、ほぼ同じです。',
        easing: (time: string) => `吹き終わりの前の ${time}で、息を、だんだん弱めます。息が足す分も、無くなっていきます。`,
        /** 減らない設定では、失われるのは口の渦だけ */
        alone: (fed: string) => `続いているときは、息が足す分（1 秒に ${fed}）が、そのまま、口の渦で失われます。だから、それより大きくも、小さくもなりません。減らない設定なので、管の中では失われません。`,
      },
      lap: (time: string) => `吹き始めから ${time}です。`,
      mouth: {
        titles: { inward: '口の空気は、中へ動いています', outward: '口の空気は、外へ動いています', still: '口の空気は、まだ動いていません' },
        inward: (speed: string) => `口の空気は、いま、${speed} で、管の中へ動いています。`,
        outward: (speed: string) => `口の空気は、いま、${speed} で、管の外へ動いています。`,
        still: '管の中に、まだ波が無いので、口の空気は動いていません。',
        late: (delay: string, share: string) => `息は、口を横切るのに ${delay}（この音の 1 周期の ${share} 倍）かかるので、空気の動きに遅れて着きます。この遅れが、ちょうどよいときに、音が育ちます。`,
        share: (inward: string) => `いま着いている息は、${inward} が管の中へ、残りが外へ向いています。`,
      },
      /** 右の端で返った波に、息が足した分 */
      fed: (head: string, end: string, flipped: string, added: string, after: string) => `${head}が${end}に着き、正負が逆（${flipped}）になり、息が足した ${added} と合わせて、${after} になって返りました`,
      end: {
        faded: (time: string) => `吹き終わりから ${time}で、基音が 60 dB 小さくなりました。大きさは、吹き終わりの 1000 分の 1 です。`,
        higher: (time: string, number: string) => `吹き終わりから ${time}たちました。基音なら、60 dB 小さくなる時間です。鳴っていた ${number} 倍音は、それより早く減りました。`,
      },
      after: {
        passed: (time: string, trips: string) => `吹き終わりから ${time}で、波は ${trips} 往復しました。`,
        quieter: (level: string) => `音の大きさは、吹き終わりより ${level} 小さくなりました。`,
        energy: (share: string) => `残っているエネルギーは、吹き終わりの ${share} です。`,
        counting: '吹き終わって、息が足す分は、もうありません。図の下の、音圧の曲線の形を、覚えておいてください。',
        trips: (trips: string, time: string) => `吹き始めから ${trips} 往復しました。吹き終わりから ${time}です。`,
        /** 上の倍音で鳴っているときの、高さのわけ */
        pitch: {
          open: (time: string, number: string, count: string) => `1 往復（${time}）の間に、同じ形を ${number} 回くり返すので、1 秒に ${count} 回です。これが、音の高さです。`,
          closed: (time: string, number: string, count: string) => `左の端が閉じているので、2 往復（${time}）の間に、同じ形を ${number} 回くり返し、1 秒に ${count} 回です。これが、音の高さです。`,
        },
      },
    },
    end: {
      title: '鳴り終わりです',
      faded: '基音が 60 dB 小さくなりました。大きさは、初めの 1000 分の 1 です。',
      stopped: '減らない設定で、いつまでも鳴り続けるので、ここで止めました。',
      trips: (time: string, trips: string) => `ここまでの ${time}で、波は ${trips} 往復しました。`,
    },
    start: {
      titles: { string: '弦を、三角に引っぱった所です', stiff: '弦を引っぱった所です', strings: '2 本の弦を、三角に引っぱった所です', tap: '管の左の端を、たたき始める所です', blow: '管の右の端を、吹き始める所です' },
      pulled: (at: string, height: string) => `左の端から ${at} の所を、${height} 引っぱりました。`,
      bothPulled: (at: string, height: string) => `どちらも、左の端から ${at} の所を、${height} 引っぱりました。`,
      split: (half: string) => `この三角は、高さ ${half} の、行きの波と帰りの波の足し算です。放すと、行きの波は右へ、帰りの波は左へ進みます。`,
      /** 硬い弦（8.8）。端の近くを引っぱると、いちばん高い所は、引っぱった所とは別になるので、高さの数は書かない */
      rounded: '曲げにくい弦なので、引っぱった所は、とがらずに、丸くなります。',
      splitStiff: 'この形は、高さが半分の、行きの波と帰りの波の足し算です。放すと、行きの波は右へ、帰りの波は左へ進みます。',
      tap: {
        open: (pressure: string, time: string) => `左の開いた端から、頭が ${pressure} の圧力の波を、${time}かけて送り込みます。管の中には、まだ波がありません。`,
        closed: (pressure: string, time: string) => `左の閉じた端から、頭が ${pressure} の圧力の波を、${time}かけて送り込みます。管の中には、まだ波がありません。`,
      },
      blow: (pressure: string, time: string) => `右の開いた端に、横から ${pressure} の強さの息を当て、${time}の間、吹き続けます。管の中には、まだ波がありません。`,
      idealPipe: '開いた端の外の空気は動かない、理想の管の計算です。',
      corrected: '理想の管に、開口端補正を入れた計算です。',
      guide: (step: string, begin: string) => `「${step}」で、波の進みを少しずつ追えます。「${begin}」で動き続け、速さが 1x なら、音が出ます。`,
    },
    tenth: {
      title: (trips: string) => `${trips} 往復しました`,
      earlyTitle: 'まだ、1 往復していません',
      beatTitles: { adding: '2 本の基音が、強め合っています', parting: '打ち消し合うほうへ、移っています', cancelling: '2 本の基音が、打ち消し合っています', meeting: '強め合うほうへ、移っています' } satisfies Record<Beat['kind'], string>,
      passed: (time: string, trips: string) => `鳴り始めから ${time}で、波は ${trips} 往復しました。`,
      quieter: {
        string: (level: string) => `音の大きさは、鳴り始めより ${level} 小さくなりました。`,
        strings: (level: string) => `2 本を足した音は、鳴り始めより ${level} 小さくなっています。`,
        pipe: (level: string) => `音の大きさは、たたき終わりより ${level} 小さくなりました。`,
      },
      same: '音の大きさは、まだ、ほとんど変わっていません。',
      steady: '減らない設定なので、1 往復ごとの波の大きさも、エネルギーも変わりません。',
      steadyStiff: '減らない設定なので、倍音ごとの大きさも、エネルギーも変わりません。形だけが、少しずつ変わっていきます。',
      energy: { string: (share: string) => `残っているエネルギーは、鳴り始めの ${share} です。`, pipe: (share: string) => `残っているエネルギーは、たたき終わりの ${share} です。` },
      beats: {
        adding: (offset: string) => `2 本の基音のずれは、1 周期の ${offset} です。山と山が、ほぼ重なっています。`,
        parting: (offset: string) => `2 本の基音のずれは、1 周期の ${offset} です。山と山が重なる所から、山と谷が重なる所へ、移っている途中です。`,
        cancelling: (offset: string) => `2 本の基音のずれは、1 周期の ${offset} です。山と谷が、ほぼ重なっています。1 本ずつの弦は揺れていて、足した音だけが小さくなります。`,
        meeting: (offset: string) => `2 本の基音のずれは、1 周期の ${offset} です。山と谷が重なる所から、山と山が重なる所へ、移っている途中です。`,
      } satisfies Record<Beat['kind'], unknown>,
      beatRate: (count: string) => `うなりは、1 秒に ${count} 回です。`,
      slowBeat: (gap: string) => `2 本の高さの差は ${gap} なので、ずれは、とてもゆっくり進みます。`,
    },
    /** 元の形と比べる（5.9） */
    returned: {
      countingTitle: 'ここから数えます',
      title: (time: string) => `元の形に戻りました（${time} 回め）`,
      placeTitle: (time: string) => `同じ所に戻りました（${time} 回め）`,
      /** 弦が 2 本のとき */
      firstTitle: (time: string) => `1 本目の弦が、元の形に戻りました（${time} 回め）`,
      firstPlaceTitle: (time: string) => `1 本目の弦が、同じ所に戻りました（${time} 回め）`,
      flippedTitle: '正負が逆の形になりました',
      flippedPlaceTitle: '正負が逆の向きになりました',
      frontTitle: '波の先頭が、左の端に戻りました',
      counting: 'たたき終わった所です。図の下の、音圧の曲線の形を、覚えておいてください。',
      /** 1/8 の `Step` の回数 */
      count: {
        open: (steps: string, _twice: string) => `1 往復（1/8 の Step で ${steps} 回）ごとに、この形をくり返します。`,
        closed: (steps: string, twice: string) => `左の端が閉じているので、1 往復（1/8 の Step で ${steps} 回）で正負が逆の形になり、2 往復（${twice} 回）ごとに、この形をくり返します。`,
      },
      shrinking: 'くり返すたびに、少しずつ小さく、丸くなります。',
      /** 左は、数え始めからの往復の数。右は、振れ幅の割合 */
      pressure: {
        exact: (trips: string, _share: string) => `数え始めから ${trips} 往復して、音圧の曲線が、まったく同じ形に戻りました。減らない設定なので、大きさも同じです。`,
        near: (trips: string, share: string) => `数え始めから ${trips} 往復して、音圧の曲線が、元の形に戻りました。減ったぶん、小さく、少し丸くなっています。振れ幅は、数え始めの ${share} です。`,
        changed: (trips: string, share: string) => `数え始めから ${trips} 往復して、波が、同じ所へ、同じ向きで戻りました。高い倍音が先に減ったので、形は、だいぶ丸くなっています。振れ幅は、数え始めの ${share} です。`,
      } satisfies Record<Returned['kind'], unknown>,
      flipped: {
        exact: (trips: string, _share: string) => `数え始めから ${trips} 往復して、音圧の曲線が、正負だけが逆の形になりました。減らない設定なので、大きさは同じです。`,
        near: (trips: string, share: string) => `数え始めから ${trips} 往復して、音圧の曲線が、正負が逆の形になりました。減ったぶん、小さく、少し丸くなっています。振れ幅は、数え始めの ${share} です。`,
        changed: (trips: string, share: string) => `数え始めから ${trips} 往復して、波が、同じ所へ、正負が逆の向きで戻りました。高い倍音が先に減ったので、形は、だいぶ丸くなっています。振れ幅は、数え始めの ${share} です。`,
      } satisfies Record<Returned['kind'], unknown>,
      again: '左の端が閉じているので、元の向きに戻るには、もう 1 往復かかります。',
      triangle: {
        exact: (trips: string, _share: string) => `行きの波と帰りの波が、${trips} 往復して、また同じ所で重なり、初めの三角と、まったく同じ形に戻りました。減らない設定なので、大きさも同じです。`,
        near: (trips: string, share: string) => `行きの波と帰りの波が、${trips} 往復して、また同じ所で重なり、初めの三角に戻りました。減ったぶん、小さく、少し丸くなっています。振れ幅は、鳴り始めの ${share} です。`,
        changed: (trips: string, share: string) => `行きの波と帰りの波が、${trips} 往復して、また同じ所で重なりました。高い倍音が先に減ったので、三角は、だいぶ丸くなっています。振れ幅は、鳴り始めの ${share} です。`,
      } satisfies Record<Returned['kind'], unknown>,
      /** 硬い弦（8.8）。初めの形には戻らない */
      stiff: {
        title: (trips: string) => `1 倍音の波が、${trips} 往復しました`,
        near: '形は、初めと似ていますが、同じではありません。',
        changed: '形は、初めとは、だいぶ違います。',
        steady: '細かい波ほど速く進むからです。',
        fading: '細かい波ほど速く進み、早く減るからです。',
        example: (number: string, ratio: string) => `${number} 倍音の波は、${ratio} 倍の速さなので、もう先へ行っています。`,
        share: (share: string) => `振れ幅は、鳴り始めの ${share} です。`,
        pitch: (time: string, count: string) => `1 倍音は、1 往復に ${time}かかるので、1 秒に ${count} 回揺れます。これが、音の高さです。`,
      },
      front: (time: string) => `たたいた波の先頭が、1 往復して、左の端に戻りました。鳴り始めから ${time}です。`,
      trips: (trips: string, time: string) => `たたき始めから ${trips} 往復しました。鳴り始めから ${time}です。`,
      /** 往復の時間から、高さが決まる */
      pitch: {
        string: (time: string, count: string) => `1 往復に ${time}かかるので、弦は、1 秒に ${count} 回揺れます。これが、音の高さです。`,
        open: (time: string, count: string) => `1 往復（${time}）ごとに同じ形をくり返すので、1 秒に ${count} 回です。これが、音の高さです。`,
        closed: (time: string, count: string) => `左の端が閉じているので、同じ形をくり返すのは 2 往復（${time}）ごとで、1 秒に ${count} 回です。これが、音の高さです。`,
      },
      drifting: (time: string) => `2 本目の弦は、1 往復に ${time}かかるので、1 本目とずれていきます。`,
      together: '2 本目の弦も、同じ速さで往復しています。',
      almostTogether: '2 本目の弦も、ほぼ同じ速さで往復しています。ずれは、とてもゆっくり広がります。',
    },
    bounced: {
      titles: { left: '左の端で返りました', right: '右の端で返りました', both: '両方の端で返りました' },
      /** 波の頭が、ちょうど端にあるとき */
      turningTitles: { left: '左の端で、返るところです', right: '右の端で、返るところです' },
      between: (from: string, to: string, told: string) => `${from}から ${to}の間に、${told}。`,
      joint: '。',
      ends: { left: '左の端', right: '右の端' },
      openEnds: { left: '開いた左の端', right: '開いた右の端' },
      closedEnd: '閉じた左の端',
      crest: (height: string) => `山（${height}）`,
      trough: (height: string) => `谷（${height}）`,
      string: (head: string, end: string, after: string) => `${head}が${end}に着き、${after}になって返りました`,
      flips: (head: string, end: string, after: string) => `${head}が${end}に着き、正負が逆（${after}）になって返りました`,
      keeps: (head: string, end: string, after: string) => `${head}が${end}に着き、同じ正負（${after}）のまま返りました`,
      why: {
        string: '固定された端では、弦は動けません。行きと帰りを足すと、いつも 0 になるように、波は、正負が逆になって返ります。',
        open: '開いた端は、外の空気につながっているので、音圧が、いつも、ほぼ 0 です。行きと帰りを足すと 0 になるように、波は、正負が逆になって返ります。',
        closed: '閉じた端は行き止まりで、空気が動けません。押した空気が、同じ強さで押し返されるので、音圧は、同じ正負のまま返ります。',
      },
    },
    travelling: {
      title: '波は、途中を進んでいます',
      heads: {
        string: { right: { crest: (height: string) => `行きの波の山（${height}）`, trough: (height: string) => `行きの波の谷（${height}）` }, left: { crest: (height: string) => `帰りの波の山（${height}）`, trough: (height: string) => `帰りの波の谷（${height}）` } },
        pipe: { right: { crest: (pressure: string) => `音圧が高い、行きの波（${pressure}）`, trough: (pressure: string) => `音圧が低い、行きの波（${pressure}）` }, left: { crest: (pressure: string) => `音圧が高い、帰りの波（${pressure}）`, trough: (pressure: string) => `音圧が低い、帰りの波（${pressure}）` } },
      },
      moving: {
        right: (head: string, place: string) => `${head}が、左の端から ${place} の所を、右へ進んでいます。`,
        left: (head: string, place: string) => `${head}が、左の端から ${place} の所を、左へ進んでいます。`,
      },
      next: (time: string, end: string) => `次に端に着くのは、約 ${time}後、${end}です。`,
      /** 硬い弦では、次に着く端と時間の代わりに書く（8.8） */
      changing: '細かい波が先に進むので、山の形は、少しずつ変わります。',
      bothEnds: '両方の端',
      tappingTitle: 'まだ、たたいている途中です',
      tapping: (place: string, until: string) => `左の端から、圧力の波を送り込んでいます。波の先頭は、左の端から ${place} の所まで進みました。たたくのは、${until}までです。`,
    },
  },
  /** 組み替えられる値（5.11） */
  settings: {
    names: { length: '長さ', tension: '張力', tension2: '2 本目の張力', at: '弾く位置', temperature: '気温', radius: '管の半径', correction: '開口端補正', decay: '減り方', blow: '吹く強さ', diameter: '太さ', stiff: '硬さ' } satisfies Record<SettingKey, string>,
    /** 弦が 2 本のときの `tension` */
    firstTension: '1 本目の張力',
    units: { length: 'm', tension: 'N', tension2: 'N', at: '%', temperature: '℃', radius: 'mm', decay: '秒', blow: 'Pa', diameter: 'mm' } satisfies Record<NumberKey, string>,
    kind: '種類',
    kinds: { string: '弦', strings: '弦 2 本', open: '開管', closed: '閉管', 'blown-open': '開管（吹く）', 'blown-closed': '閉管（吹く）' } satisfies Record<Kind, string>,
    /** 管の鳴らし方 */
    how: '鳴らし方',
    hows: { tap: 'たたく', blow: '吹く' } satisfies Record<How, string>,
    left: '左の端',
    ends: { open: '開', closed: '閉' },
    corrections: { on: '有', off: '無' },
    noDecay: '減らない',
  },
  changes: {
    title: '標準と違う値',
    none: 'なし',
    pair: '弦が 2 本',
    restore: '戻す',
    restoreName: (name: string, standard: string) => `${name}を標準（${standard}）に戻す`,
    standard: (standard: string) => `標準は ${standard}`,
    listen: '聴き比べる',
    listens: { before: '♪ 前の音', after: '♪ 後の音' },
    listenNotes: { before: '「前」を、鳴り始めから 1x で鳴らします。', after: '「後」を、鳴り始めから 1x で鳴らします。' },
  },
  rebuild: {
    pairNote: 'いまは、弦が 2 本です。「弦」を選ぶと、1 本目だけを残します。',
    apply: 'この値にする',
    applyName: (name: string) => `${name}: この値にする`,
    range: (min: string, max: string) => `${min}〜${max}`,
    wrong: (min: string, max: string) => `${min}〜${max} の数にしてください`,
    long: (most: number) => `${most} 文字までの数にしてください`,
    /** 押せないわけ */
    reasons: { same: 'いまと同じ値です。', outside: '範囲の中の数を書いてください。', long: '数が長すぎます。' },
    thicker: '太くすると、重くなるので、音は低くなります。',
    note: '値を変えると、鳴り始めに戻ります。減り方は、基音が 60 dB 小さくなるまでの時間です。',
  },
  compare: {
    noBefore: '比べる「前」が、まだありません。値を変えると、変える前のものが「前」になります。',
    title: '前と後の値',
    moment: (time: string) => `どちらも、鳴り始めから ${time}の値です。`,
    same: '前と後は同じ値です。',
    columns: { item: '項目', before: '前', after: '後' },
    viewed: '見ている側',
    louder: '音の頭の大きさ（前を 0 dB とする）',
    unlike: '弦は力、管は音圧なので、比べられません',
    /** どちらかが硬い弦のとき */
    shifts: '整数倍からのずれ（セント）',
    atMoment: 'この時刻の値',
    struck: 'たたき終わりの値',
    /** 吹く管の側（P52・UI-20） */
    lasting: '続いているときの値',
    silent: '鳴っていない',
    over: 'もう鳴り終わっている',
    failed: '計算できない',
    nothing: '—',
    note: '倍音は、それぞれの側の、いちばん大きい倍音を 0 dB とした大きさです。',
    /** どちらかの側の弦が 2 本なら、上の文に続ける */
    pairNote: '弦が 2 本の側では、2 本の中でいちばん大きい倍音を 0 dB とし、値を「1 本目/2 本目」と並べます。重心と頭の大きさは、2 本を合わせた値です。',
  },
  values: {
    title: '詳しい値',
    tabs: { values: '値', rebuild: '組み替え', compare: '前と後' } satisfies Record<Tab, string>,
    fundamental: '1 倍音（基音）',
    overtone: (n: string) => `${n} 倍音`,
    above: '9 倍音から上',
    /** 開管だけ */
    through: '通り抜ける流れ',
    distance: '流れた距離',
    flow: '流れの速さ',
    noWave: 'まだ波が無い',
    gain: { string: '音の倍率（1 N あたり）', pipe: '音の倍率（1 Pa あたり）' },
    /** 吹く管だけ（PHY-14、7.8）。足す分と失う分は、1 秒あたり */
    breath: { fed: '息が足す分（1 秒に）', vortex: '口の渦で失う分（1 秒に）', pipe: '管の中で失う分（1 秒に）', speed: '息の速さ', delay: '息が届く時間', share: '届く時間 ÷ 音の周期' },
    note: '% は、残っているエネルギーの中の割合です。',
    /** 吹いている間、上の文に続ける */
    lastingNote: '周波数と、息の値は、音が続いているときの値です。',
    /** 硬い弦だけ。倍音の行に、もう 1 行足す */
    shiftOf: (cents: string) => `ずれ ${cents} セント`,
    shiftNote: 'ずれは、基音の整数倍からの高さの違いです。その右は、その倍音の波の速さです。',
    pairNote: '% は、残っているエネルギーの中の割合です。2 本の値は、「1 本目/2 本目」と並べ、割合は、それぞれの弦の中での割合です。',
  },
  figures: {
    title: '大きく見る図',
    names: { body: '弦と管', wave: '波形', bars: '倍音' } satisfies Record<Figure, string>,
  },
  overtone: {
    title: '重ねる倍音',
    /** 選ぶ欄の前に書く字。`title` は、読み上げの名前 */
    label: '重ねる倍音',
    none: 'なし',
    shape: (n: string) => `${n} 倍音だけの形`,
    node: '節',
    antinode: '腹',
    times: (times: string) => `この倍音だけ ${times} 倍に大きく描いています。`,
    tapping: 'まだ、たたいている途中です。形の線は、たたき終わってから引きます。',
    silent: (n: string) => `${n} 倍音は、鳴っていません。`,
    absent: (n: string) => `この管には、${n} 倍音はありません。`,
    /** 吹く閉管の偶数倍。響かないが、わずかに鳴ることはある */
    dull: (n: string) => `この管は、${n} 倍音の高さでは響きません。`,
  },
  wave: {
    title: '波形の長さ',
    spans: { short: '3 周期', long: '1 秒' } satisfies Record<Span, string>,
    /** 図の読み上げの名前 */
    names: { short: '3 周期の波形', long: '1 秒の波形' } satisfies Record<Span, string>,
    from: '3 周期の初め',
    seconds: ['0 秒', '1 秒'],
    /** 1 秒を過ぎて、流しているとき */
    flowing: ['1 秒前', 'いま'],
    end: '鳴り終わり',
    now: 'いま',
    later: '1x で鳴らしたときの、この先の音',
    string: '左の端にかかる力の変化です。これが、聴こえる音になります。',
    pipe: '右の開いた端から出る音です。1 m 離れた所の音圧で書いています。',
    pair: '2 本の高さが違うので、足した形は変わっていきます。',
    slow: '1x の間は、図に合わせてゆっくり動かします。',
    /** 吹く管の 3 周期。鳴っている高さには合わせない（2B-05） */
    natural: '3 周期は、管の基音で数えた長さです。上の倍音へ跳ぶと、この中の山が増えます。',
    /** 硬い弦（P67） */
    changing: '倍音が整数倍からずれているので、形は、周期ごとに少しずつ変わります。',
  },
  bars: {
    name: '1〜12 倍音の大きさ',
    order: '倍音',
    silent: 'ほぼ 0',
    now: 'いまの波の成分です。',
    fading: 'この先は、高い倍音ほど早く減ります。',
    steady: '減らない設定なので、この先も変わりません。',
    /** 吹いている間（P52）と、吹いても鳴らないとき（UI-20） */
    lasting: '続いているときの値です。',
    /** たたいている途中（PHY-10、2D-03） */
    struck: 'たたき終わりの波の成分です。',
    mute: '鳴っていません。',
    /** 13 倍音以上で鳴っているとき（P56） */
    beyond: (n: string, frequency: string) => `鳴っている ${n} 倍音（${frequency}）は、図の右の外です。`,
    /** 硬い弦があるとき（8.7）。横が「基音の何倍か」になり、ずれ（セント）の行が増える */
    spread: '横は、基音の何倍かです。点線が、ちょうど整数倍の所です。ずれの単位は、セントです。',
    shift: 'ずれ',
    outside: (numbers: string) => `${numbers} 倍音は、図の右の外です。`,
    /** 上の `beyond` の代わり。横が 12 倍より広いと、図の外とは限らない */
    undrawn: (n: string, frequency: string) => `鳴っている ${n} 倍音（${frequency}）は、描いていません。`,
    withShift: (detail: string, cents: string) => `${detail}、ずれ ${cents} セント`,
    silentNote: '棒の無い所は、−50 dB より小さい倍音です。',
    /** 値が、いつのものか。図の右上に、幅に入るほうを書く */
    tags: { struck: ['たたき終わりの値', 'たたき終わり'], lasting: ['続いているときの値', '続く音'] } as Readonly<Record<'struck' | 'lasting', readonly [full: string, short: string]>>,
    /** 棒に重ねると出す説明 */
    detail: (n: string, frequency: string, level: string) => `${n} 倍音: ${frequency}、${level}`,
    /** 枠線の棒で重ねる、見ていない側（6.5） */
    other: {
      sides: { before: '前', after: '後' },
      key: (side: string, frequency: string) => `枠線は、${side}（基音 ${frequency}）`,
      /** 吹いた音の側。何倍音かも書く（P48） */
      soundingKey: (side: string, pitch: string, n: string) => `枠線は、${side}（高さ ${pitch}、管の ${n} 倍音）`,
      muteKey: (side: string) => `${side}は、鳴っていないので、枠線はありません。`,
      pitch: '同じ番号でも、基音が違えば、高さは違います。',
      /** 管の基音は同じでも、吹いている間の棒の周波数が違うとき（2D-05） */
      shifted: '同じ番号でも、吹いている間は、高さが少し違います。',
      over: (side: string) => `${side}は、もう鳴り終わっているので、重ねていません。`,
      level: 'どちらも、いちばん強い倍音が 0 dB です。音の大きさの差は出ません。',
      /** 減り方が、片方だけ「減らない」とき。名前は、減らないほう */
      steadyBars: '塗った棒は、減らない設定なので、変わりません。枠線は、高い倍音ほど早く減ります。',
      steadyOutlines: 'この先、塗った棒は、高い倍音ほど早く減ります。枠線は、減らない設定なので、変わりません。',
      silentNote: '棒や枠線の無い所は、−50 dB より小さい倍音です。',
      /** 値の意味が、2 つの側で違うとき。棒と枠線の、呼び名と、続ける文 */
      bars: ['塗った棒', '棒'] as readonly [full: string, short: string],
      outlines: ['枠線', '枠'] as readonly [full: string, short: string],
      tag: (mark: string, tag: string) => `${mark}: ${tag}`,
      tagGap: '、',
      about: {
        lasting: (mark: string) => `${mark}は、続いているときの値です。`,
        struck: (mark: string) => `${mark}は、たたき終わりの波の成分です。`,
        fading: (mark: string) => `${mark}は、いまの波の成分で、高い倍音ほど早く減ります。`,
        steady: (mark: string) => `${mark}は、いまの波の成分で、減らない設定なので、変わりません。`,
        silent: (mark: string) => `${mark}の側は、鳴っていません。`,
      },
      beyond: (side: string, n: string, frequency: string) => `${side}の、鳴っている ${n} 倍音（${frequency}）は、図の右の外です。`,
      undrawn: (side: string, n: string, frequency: string) => `${side}の、鳴っている ${n} 倍音（${frequency}）は、描いていません。`,
      outside: (side: string, numbers: string) => `「${side}」の ${numbers} 倍音は、図の右の外です。`,
      detail: (side: string, detail: string) => `${side}の ${detail}`,
    },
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
    /** 吹く管では、息のことも、同じ文に入れる。狭い窓で、図を高く取るため */
    grainTimes: (times: string, hasBreath: boolean) => `粒の動きは ${times} 倍に${hasBreath ? '、息は管より' : ''}大きく描いています。`,
    /** 閉管では、閉じた端も動く（6.6） */
    closedTimes: (times: string, hasBreath: boolean) => `粒と、閉じた端の動きは ${times} 倍に${hasBreath ? '、息は管より' : ''}大きく描いています。`,
    /** 行きと帰りの線が、1 本に見えるとき（6.7）。幅に入るほうを書く */
    overlap: ['2 つの波が、重なっています', '重なっています'] as readonly [full: string, short: string],
    withFlow: '管を通り抜ける流れも入れて描いています。',
    withoutFlow: '管を通り抜ける流れは、除いて描いています。',
    extended: '縦の点線は、開口端補正を入れた長さの端です。',
    /** 吹く管の、息の図（UI-19、7.8） */
    breath: '息',
    /** 粒を描かないときに書く */
    breathNote: '息は、管より大きく描いています。',
    inward: (share: string) => `息: 中へ ${share}%`,
    /** 「前」と「後」で、音圧の目盛りの基準が違うとき */
    scales: (before: string, after: string) => `音圧の目盛りは、前が ±${before}、後が ±${after} なので、同じ色でも同じ音圧とは限りません。`,
    slow: 'ゆっくり動かして見せています。実際の速さではありません。',
    slowPair: '2 本は、別々の周期で見せています。ずれは波形に出ます。',
    calm: '動きを減らす設定なので、動いた範囲だけを描いています。',
  },
  meters: {
    title: '計測',
    fundamental: '基音の周波数',
    /** 吹く管。基音ではなく、鳴っている高さ（P48） */
    pitch: '高さ',
    pitchOf: (n: string) => `高さ（管の ${n} 倍音）`,
    overtoneOf: (n: string) => `管の ${n} 倍音`,
    note: '音名（A4=440 Hz）',
    cents: (cents: string) => `${cents} セント`,
    /** 弦が 2 本のとき、音名の代わりに出すもの（P17） */
    gaps: { same: '2 本の高さ', near: '2 本の高さ', beat: '1 秒のうなり', apart: '周波数の差' } satisfies Record<Gap['kind'], string>,
    same: '同じ高さ',
    near: 'ほぼ同じ高さ',
    beats: (count: string) => `${count} 回`,
    speed: '波の速さ',
    /** 硬い弦。細かい波ほど速い */
    speedOfFirst: '波の速さ（1 倍音）',
    wavelength: '基音の波長',
    soundWavelength: '音の波長',
    centroid: 'スペクトルの重心',
    /** たたいている間は、たたき終わりの波から求めた値を出す（PHY-10） */
    centroidStruck: '重心（たたいた後）',
    energy: '残りのエネルギー',
    /** 吹く管の、高さ・音名・波長・重心が、いつの値か（P52） */
    bases: { lasting: '高さ・音名・波長・重心は、音が続いているときの値です。', now: '高さ・音名・波長は、いちばん強い、管の倍音の値です。', silent: '鳴っていないので、高さはありません。' },
  },
};
