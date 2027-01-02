import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { isOff, meter, press, region, settle, show, slider, tick, time } from './page';
import { sound } from './setup';

// 公開した URL を、文字のまま持っておき、画面で開く（SHR-01、docs/architecture.md 5.15）。
// v1.0.0・v1.2.0・v1.3.0 で作られる URL。公開した後は、URL も、期待する値も書き直さない。
// 高さは、URL の中の値から、製品を通さずに求めたもの:
//   弦は √(張力 ÷ 0.000986) ÷ (2 × 長さ)、開管は 音の速さ ÷ (2 × 長さ)、閉管は 音の速さ ÷ (4 × 長さ)。
//   音の速さは √(1.4 × 287.053 × (273.15 + 気温))。開口端補正は、開いた端 1 つにつき、長さに 半径 × 0.6127 を足す。
//   吹く管は、吹き終わりの後なら、同じ式（1 倍音）。吹いている間の高さは、製品とは別に書いた試作で求めたもの（付録 F.1 の表）。
//   太さを書いた弦は、線密度を 0.000986 × (太さ ÷ 0.4)² とし、硬さが有れば √(1 + B) を掛ける。B = π³ × 207 × 10⁹ × 太さ⁴ ÷ (64 × 張力 × 長さ²)。

const HOST = 'https://rex0220.github.io/acoustic-lens/';
interface Published {
  readonly url: string;
  /** 実験の欄で選ばれているもの */
  readonly sample: string;
  readonly at: string;
  /** 基音の周波数。弦が 2 本なら、2 つ。吹く管は、鳴っている高さ */
  readonly pitch: string;
  /** 吹く管で、鳴っている倍音の番号 */
  readonly overtone?: number;
  /** 押してあるボタン: 1 区間の長さ、大きく見る図、詳しい値、聴く側（比べていなければ無し）、弦と管の図に重ねる倍音 */
  readonly chosen: readonly string[];
  /** 見ている側で、標準と違う値。画面に並ぶ順 */
  readonly changes: readonly string[];
}
const PUBLISHED: Readonly<Record<string, Published>> = {
  '記事に書ける、短い URL': {
    url: `${HOST}#v=1&e=beats-1`,
    sample: 'beats', at: '0.00 ミリ秒', pitch: '440.0/443.0 Hz', chosen: ['1/8', '弦と管', '値', 'なし'], changes: ['弦が 2 本', '長さ 0.325 m', '2 本目の張力 81.753 N', '弾く位置 50%'],
  },
  '弦を半分の長さにして、前の弦を見ているところ': {
    url: `${HOST}#v=1&e=string-1&set=length:0.325&from=string-1&t=1.4999974&side=before&fig=bars&only=2&tab=compare&len=round-trip`,
    sample: 'string', at: '1.50000 秒', pitch: '220.0 Hz', chosen: ['1 往復', '倍音', '前と後', '♪ 前の音', '2'], changes: [],
  },
  '開口端補正の付いた、冷たい閉管': {
    url: `${HOST}#v=1&e=closed-pipe-1&set=length:0.5,temperature:0,radius:20,correction:1&from=open-pipe-1&fset=length:0.5&t=0.0122977&only=3&tab=compare&len=tenth`,
    sample: 'open-closed', at: '12.30 ミリ秒', pitch: '161.7 Hz', chosen: ['0.1 秒', '弦と管', '前と後', '♪ 後の音', '3'], changes: ['左の端 閉', '長さ 0.5 m', '気温 0 ℃', '管の半径 20 mm', '開口端補正 有'],
  },
  '弦と比べている、暖かい開管の、鳴り終わり': {
    url: `${HOST}#v=1&e=pluck-middle-1&set=length:0.5,tension:100,at:12.5,decay:none&from=open-pipe-1&fset=length:0.25,temperature:40,radius:5,correction:1&t=0.4999965&side=before&fig=wave&tab=rebuild`,
    sample: 'pluck', at: '500.00 ミリ秒', pitch: '692.5 Hz', chosen: ['1/8', '波形', '組み替え', '♪ 前の音', 'なし'], changes: ['長さ 0.25 m', '気温 40 ℃', '管の半径 5 mm', '開口端補正 有'],
  },
  '短く、強く張った 2 本の弦の、1 秒の波形': {
    url: `${HOST}#v=1&e=beats-1&set=length:0.4,tension:90,tension2:95&t=4.0000046&fig=wave&wave=long&len=tenth`,
    sample: 'beats', at: '4.00000 秒', pitch: '377.7/388.0 Hz', chosen: ['0.1 秒', '波形', '値', 'なし'], changes: ['弦が 2 本', '長さ 0.4 m', '1 本目の張力 90 N', '2 本目の張力 95 N', '弾く位置 50%'],
  },
  // ここから v1.2.0
  '強く吹いて、3 倍音に跳ぶ閉管の、短い URL': {
    url: `${HOST}#v=1&e=blow-closed-strong-1&from=blow-closed-1`,
    sample: 'overblow-closed', at: '0.00 ミリ秒', pitch: '661.0 Hz', overtone: 3, chosen: ['1/8', '弦と管', '値', '♪ 後の音', 'なし'], changes: ['左の端 閉', '鳴らし方 吹く', '吹く強さ 500 Pa'],
  },
  '長さと気温と吹く強さを変えた開管の、吹き終わりの後': {
    url: `${HOST}#v=1&e=blow-open-1&set=length:0.5,temperature:0,blow:150&from=open-pipe-1&t=2.0999971&fig=bars&only=2&tab=compare&len=tenth`,
    sample: 'blow', at: '2.10000 秒', pitch: '331.3 Hz', overtone: 1, chosen: ['0.1 秒', '倍音', '前と後', '♪ 後の音', '2'], changes: ['鳴らし方 吹く', '長さ 0.5 m', '気温 0 ℃', '吹く強さ 150 Pa'],
  },
  // ここから v1.3.0
  '「硬い弦」の、短い URL': {
    url: `${HOST}#v=1&e=stiff-string-1&from=thick-string-1`,
    sample: 'stiff', at: '0.00 ミリ秒', pitch: '88.1 Hz', chosen: ['1/8', '弦と管', '値', '♪ 後の音', 'なし'], changes: ['太さ 1 mm', '硬さ 有'],
  },
  '標準の弦を、短く、太く、硬くしたもの': {
    url: `${HOST}#v=1&e=string-1&set=length:0.3,tension:100,at:12.5,diameter:0.8,stiff:1&from=string-1&t=0.249997&fig=bars&only=2&tab=compare&len=round-trip`,
    sample: 'string', at: '250.00 ミリ秒', pitch: '266.0 Hz', chosen: ['1 往復', '倍音', '前と後', '♪ 後の音', '2'], changes: ['長さ 0.3 m', '張力 100 N', '弾く位置 12.5%', '太さ 0.8 mm', '硬さ 有'],
  },
  '硬さを外した、減らない弦を見ているところ': {
    url: `${HOST}#v=1&e=stiff-short-1&from=stiff-string-1&fset=length:0.5,tension:60,decay:none,diameter:0.6,stiff:0&t=0.1000044&side=before&fig=wave&len=tenth`,
    sample: 'stiff-length', at: '100.00 ミリ秒', pitch: '164.5 Hz', chosen: ['0.1 秒', '波形', '値', '♪ 前の音', 'なし'], changes: ['長さ 0.5 m', '張力 60 N', '減り方 減らない', '太さ 0.6 mm'],
  },
};

describe('公開した URL を、文字のまま開く（SHR-01・SHR-03・SHR-04、AUD-01）', () => {
  it.each(Object.entries(PUBLISHED))('%s', (_, { url, sample, at, pitch, overtone, chosen, changes }) => {
    history.replaceState(null, '', url.slice(HOST.length - 1));
    show();
    settle(); // 1 秒の図は、描けるまで描き足す
    const pressed = (group: string): string[] => {
      const found = screen.queryByRole('group', { name: group });
      return found === null ? [] : within(found).getAllByRole('button', { pressed: true }).map(({ textContent }) => textContent);
    };
    expect([screen.queryByRole('alert'), screen.getByRole<HTMLSelectElement>('combobox', { name: /^実験/ }).value, time(), meter(overtone === undefined ? '基音の周波数' : `高さ（管の ${overtone} 倍音）`)]).toEqual([null, sample, at, pitch]);
    const buttons = ['1 区間', '大きく見る図', '詳しい値', '聴き比べる'].flatMap(pressed);
    press('弦と管'); // 重ねる倍音を選ぶ所は、この図にだけある
    expect([...buttons, ...pressed('重ねる倍音')]).toEqual(chosen);
    expect(region('標準と違う値').textContent.replace(/戻す|♪.*$/g, '')).toBe(`標準と違う値: ${changes.join('') || 'なし'}`);
    expect(sound.contexts).toEqual([]); // 開いただけでは、音の出口を作らない
    // 鳴り終わりでなければ、進めて、戻せる
    const opened = tick();
    if (opened === Number(slider('時刻').max)) return expect(isOff('Step ▶')).toBe(true);
    press('Step ▶');
    settle();
    expect(tick()).toBeGreaterThan(opened);
    press('◀ Step Back');
    settle();
    expect(tick()).toBeLessThanOrEqual(opened);
  });
});
