import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { gainOf } from '../../src/audio/level';
import { energyOf, nextMark, peakOf, shapeOf, tickAt } from '../../src/engine';
import { type SampleId, SAMPLES } from '../../src/samples';
import { FIRST_LOOK } from '../../src/share/look';
import { TEXTS } from '../../src/text';
import { joules, moment } from '../../src/text/format';
import { createStage } from '../../src/ui/hooks/stage';
import { type PlayerHandle, usePlayer } from '../../src/ui/hooks/use-player';
import type { Player } from '../../src/ui/model/player';
import { openPair } from '../../src/ui/model/rebuild';
import { slowState } from '../../src/ui/model/slow';
import { sourceOf } from '../../src/ui/model/source';
import { linesOf } from '../../src/ui/model/string';
import { FigurePanel } from '../../src/ui/panels/Figures';
import { StoryPanel } from '../../src/ui/panels/StoryPanel';
import { frameFor } from '../../src/ui/panels/StringFigure';
import { instrument, pipe, stateOf } from '../helpers';
import { button, choose, figure, hear, isOff, isPressed, large, lines, meter, meters, note, orders, parts, pass, press, region, settle, show, slide, slider, tick, time, trouble, wait } from './page';
import { frame, isBooked, setCalm, setCoarse, sound } from './setup';

// 画面の全体（設計書 5.5・5.6・5.7・5.10）。並び・見た目・本当の音は、本物のブラウザーで確かめる（付録 C.8）。

const STRING = sourceOf(SAMPLES['string-1']);
const { run } = STRING;
/** 弦の 1/8（刻みの数） */
const EIGHTH = nextMark(run, 0, 'eighth');
const at = (tick: number, language: 'ja' | 'en' = 'ja'): string => moment(tick * run.tickSeconds, TEXTS[language].time);

describe('開いたとき（UI-01・UI-02）', () => {
  it('標準の弦が、時刻 0 で止まっている。欄と操作がそろい、鳴り始めでは戻れない', () => {
    show();
    expect(['操作', '解説', '弦と管', '標準と違う値', '波形', '倍音', '計測', '詳しい値'].map((name) => region(name).tagName)).toEqual(Array(8).fill('SECTION'));
    expect([screen.getByRole<HTMLSelectElement>('combobox').value, time(), tick(), isBooked()]).toEqual(['string', '0.00 ミリ秒', 0, false]);
    expect(['▶ 弾く', '▶ Resume', '◀ Step Back', 'Step ▶', 'Reset', '消音'].map((name) => isOff(name))).toEqual([false, false, true, false, false, false]);
    expect(button('◀ Step Back').title).toBe('いま、鳴り始めにいます。');
    expect(within(screen.getByRole('group', { name: '速さ' })).getAllByRole('button').map((each) => `${each.textContent} ${each.getAttribute('aria-pressed')}`)).toEqual(['1x true', '1/200x false', '1/1000x false']);
    expect(within(screen.getByRole('group', { name: '1 区間' })).getAllByRole('button').map((each) => `${each.textContent} ${each.getAttribute('aria-pressed')}`)).toEqual(['1/8 true', '1 往復 false', '0.1 秒 false']);
    expect([slider('時刻').min, slider('時刻').max, slider('時刻').step]).toEqual(['0', String(run.end), '1']);
    expect(document.documentElement.lang).toBe('ja');
  });
  it('実験を選ぶと、その定義が、時刻 0 で止まって出る。管では「たたく」になる（8.1）', () => {
    show();
    press('Step ▶');
    choose('open-closed');
    expect([time(), isBooked(), screen.queryByRole('button', { name: '▶ 弾く' })]).toEqual(['0.00 ミリ秒', true, null]); // 前の動きの描画が 1 回残るだけ
    settle();
    expect(tick()).toBe(0);
    expect(button('▶ たたく')).toBeTruthy();
    choose('pluck');
    expect(button('▶ 弾く')).toBeTruthy();
    // 吹く管では「吹く」になり、移る先の 2 つ目が「吹き終わり」になる
    const jumps = (): (string | null)[] => within(screen.getByRole('group', { name: '移る' })).getAllByRole('button').map((each) => each.textContent);
    expect(jumps()).toEqual(['鳴り始め', '1 往復め', '鳴り終わり']);
    choose('blow');
    expect([button('▶ 吹く').textContent, jumps()]).toEqual(['▶ 吹く', ['鳴り始め', '吹き終わり', '鳴り終わり']]);
    press('吹き終わりへ移る');
    expect(time()).toBe('2.00000 秒');
    press('♪ 前の音'); // たたいた管を見ている間は、たたく管のもの
    expect([button('▶ たたく').textContent, jumps()]).toEqual(['▶ たたく', ['鳴り始め', '1 往復め', '鳴り終わり']]);
  });
});

describe('音を出すとき（AUD-01・AUD-04）', () => {
  it('「弾く」を押すまで、AudioContext も Worker も作らない。ほかの操作では作らない', async () => {
    show();
    press('Step ▶');
    settle();
    slide('時刻', 500);
    slide('音量', -20);
    press('消音');
    press('1 往復めへ移る');
    choose('open-closed');
    press('1/200x');
    press('▶ たたく');
    pass(5);
    await wait();
    expect([sound.contexts.length, sound.makers.length]).toEqual([0, 0]);
    press('Reset');
    press('1x');
    press('▶ たたく');
    expect(sound.contexts.map(({ state }) => state)).toEqual(['running']); // 押したその場で動かす
    await wait();
    expect([sound.contexts.length, sound.makers.length]).toEqual([1, 1]);
  });
  it('1x で弾くと 1 回だけ鳴らし、音の時計で進む。止めると、聴こえていた所で止まり、そこから続けられる（STP-06、AUD-05）', async () => {
    show();
    press('▶ 弾く');
    await wait();
    expect(orders()).toEqual(['connect', 'play 1 0']);
    pass(30);
    expect([tick(), button('⏸ Pause').textContent]).toEqual([0, '⏸ Pause']); // 鳴り始めの知らせが来るまで、待つ
    await hear();
    pass(63);
    const { tickSeconds } = run;
    press('⏸ Pause');
    expect(Math.abs(tick() - (63 * 0.016) / tickSeconds)).toBeLessThanOrEqual(1);
    expect(orders().at(-1)).toBe('stop 1');
    const stopped = tick();
    settle();
    pass(10);
    expect(tick()).toBe(stopped);
    press('▶ Resume');
    await wait();
    expect(orders().at(-1)).toBe(`play 2 ${Math.round(stopped * tickSeconds * 48_000)}`);
  });
  it('音の倍率は、弦か管かと、計算した頭から決める（AUD-03）', async () => {
    show();
    const gainsOf = (): number[] => sound.contexts.flatMap(({ orders: sent }) => sent.flatMap((order) => (order.type === 'play' ? [order.order.gain] : [])));
    const wanted: number[] = [];
    const loudnessOf = (sample: SampleId) => {
      const { definition, run: each } = sourceOf(SAMPLES[sample]);
      return { type: definition.bodies[0].type, isBlown: each.blowEnd !== null, peak: peakOf(each) };
    };
    // 「前」があり、同じ種類なら、2 つのうち大きいほうの頭で決める
    for (const [experiment, sample, before, begin] of [['string', 'string-1', null, '▶ 弾く'], ['open-closed', 'closed-pipe-1', 'open-pipe-1', '▶ たたく'], ['beats', 'beats-1', null, '▶ 弾く'], ['overblow-open', 'blow-open-strong-1', 'blow-open-1', '▶ 吹く']] as const) {
      choose(experiment);
      press(begin);
      await wait();
      wanted.push(gainOf(loudnessOf(sample), before && loudnessOf(before)));
    }
    expect(gainsOf()).toEqual(wanted);
    expect(new Set(wanted).size).toBe(4);
  });
  it('遅い速さと `Step` では、鳴らさない。鳴っている間に遅くすると、音を止めて、そこから遅く動く（AUD-04）', async () => {
    show();
    press('▶ 弾く');
    await hear();
    pass(20);
    press('1/200x');
    const slowed = tick();
    expect(orders().at(-1)).toBe('stop 1');
    pass(50); // 0.8 秒で、実際の 4 ミリ秒
    expect(Math.abs((tick() - slowed) * run.tickSeconds - 0.004)).toBeLessThan(2 * run.tickSeconds + 0.001); // 文字は、毎秒 5 回まで
    press('Step ▶');
    settle();
    expect(orders().filter((order) => order.startsWith('play'))).toHaveLength(1);
    press('1x');
    press('▶ Resume');
    await wait();
    expect(orders().filter((order) => order.startsWith('play'))).toHaveLength(2);
  });
  it('鳴り終わると、ひとりでに止まり、続きは押せない（STP-07）', async () => {
    show();
    choose('open-closed');
    press('▶ たたく');
    await hear();
    const { end } = sourceOf(SAMPLES['closed-pipe-1']).run;
    pass(40);
    expect([tick(), time(), isBooked()]).toEqual([end, '500.00 ミリ秒', false]);
    expect([isOff('▶ Resume'), isOff('Step ▶'), isOff('◀ Step Back'), isOff('▶ たたく')]).toEqual([true, true, false, false]);
    expect(button('▶ Resume').title).toBe('いま、鳴り終わりにいます。');
    fireEvent.click(button('▶ Resume')); // 押しても、何も起きない
    await wait();
    expect([tick(), orders().filter((order) => order.startsWith('play')).length]).toEqual([end, 1]);
  });
  it('音量と消音は、鳴っている音にすぐ効く。範囲は 5.4 のとおり（AUD-03）', async () => {
    show();
    press('▶ 弾く');
    await wait();
    const { gain } = sound.gains[0]!;
    slide('音量', -6);
    expect(slider('音量').getAttribute('aria-valuetext')).toBe('−6 dB');
    press('消音');
    expect(isPressed('消音')).toBe(true);
    expect(gain.setTargetAtTime.mock.calls.map(([value]) => Number((value as number).toFixed(3)))).toEqual([0.501, 0]);
    press('消音');
    expect([isPressed('消音'), slider('音量').value]).toEqual([false, '-6']);
  });
});

describe('進めて、戻す（STP-01〜05・STP-08）', () => {
  it('`Step` は、途中を見せてから着く。文字は、押したときに着く先を出す。`Step Back` で、画面が同じに戻る', () => {
    show();
    const before = [time(), meters(), lines()];
    press('Step ▶');
    expect([tick(), time()]).toEqual([EIGHTH, at(EIGHTH)]);
    const seen = new Set<string>();
    while (isBooked()) {
      seen.add(lines()[0]!);
      frame();
    }
    expect(seen.size).toBeGreaterThan(5); // 0.3 秒の間、動いて見える
    expect(seen.has(before[2]![0]!)).toBe(true);
    expect(lines()).not.toEqual(before[2]);
    press('◀ Step Back');
    expect([time(), meters(), lines(), isBooked()]).toEqual([...before, false]); // 戻るときは、途中を見せない
  });
  it('続けて押すと、途中を待たずに、着く先から 1 区間ずつ進む。1 往復と 0.1 秒も選べる', () => {
    show();
    for (let i = 0; i < 3; i++) press('Step ▶');
    expect(tick()).toBe(3 * EIGHTH);
    press('1 往復');
    press('Step ▶');
    expect(tick()).toBe(run.roundTrip);
    press('0.1 秒');
    press('Step ▶');
    expect([tick(), time()]).toEqual([nextMark(run, run.roundTrip, 'tenth'), '100.00 ミリ秒']);
    press('◀ Step Back');
    expect(tick()).toBe(0);
  });
  it('スライダーと「移る」で、どの時刻へもすぐに行ける。1 秒からは秒で書く', () => {
    show();
    slide('時刻', 12_345);
    expect([tick(), time(), large().textContent.includes(at(12_345))]).toEqual([12_345, at(12_345), true]);
    press('鳴り終わりへ移る');
    expect([tick(), time()]).toEqual([run.end, at(run.end)]);
    expect(time()).toMatch(/^4\.0000\d 秒$/);
    press('1 往復めへ移る');
    expect(tick()).toBe(run.roundTrip);
    press('鳴り始めへ移る');
    expect(tick()).toBe(0);
  });
  it('動いている間、図は描き替えのたびに、文字と数字は毎秒 5 回まで替わる（5.9）', () => {
    show();
    press('1/200x');
    press('▶ 弾く');
    const [times, shapes] = [[time()], [lines()[0]!]];
    for (let i = 0; i < 125; i++) { // 2 秒
      frame();
      if (time() !== times.at(-1)) times.push(time());
      if (lines()[0] !== shapes.at(-1)) shapes.push(lines()[0]!);
    }
    expect(times.length).toBeGreaterThanOrEqual(9);
    expect(times.length).toBeLessThanOrEqual(11);
    expect(shapes.length).toBeGreaterThan(110);
  });
});

describe('弦と管の図（UI-03・UI-04・UI-06）', () => {
  it('弦は、足し算の上に、行きと帰りを、実線と点線で描き、両端を固定した形にする。倍率と、線の名前を書く', () => {
    show();
    slide('時刻', 157);
    expect(figure('弦の形')).toBeTruthy();
    expect(lines().map((line) => line.split(' ')[0])).toEqual(['total', 'forward', 'backward']);
    expect(['forward', 'backward'].map((line) => parts(line, 'line')[0]!.hasAttribute('stroke-dasharray'))).toEqual([false, true]);
    expect([parts('holder').length, parts('range').length]).toEqual([2, 0]);
    expect(note()).toMatch(/^行きの波 →← 帰りの波足し算揺れは [\d,.]+ 倍に大きく描いています。$/);
  });
  it('1x の間だけ、動いた範囲と、ゆっくり動かした形にし、そう書く', async () => {
    show();
    press('▶ 弾く');
    await hear();
    pass(60);
    expect(parts('range')).toHaveLength(1);
    expect(note()).toContain('直近の 1 周期で動いた範囲ゆっくり動かして見せています。実際の速さではありません。');
    // 描いているのは、いまの形でなく、直近の 1 周期の中の、ゆっくり進む所の形（AD-20）
    const now = stateOf(run, tickAt(run, 0.96));
    const { x, lanes } = frameFor({ player: { source: STRING, pair: openPair(STRING, null) } as Player }, { width: 480, height: 360, rootText: 16 }, false);
    const [slow, real] = [slowState(run, now, 0), now].map((state) => linesOf(shapeOf(state, 0), x, lanes[0]!).total);
    expect(slow).not.toBe(real);
    expect(lines()[0]).toBe(`total ${slow}`);
    press('⏸ Pause');
    expect(lines()[0]).toBe(`total ${real}`);
    expect([parts('range').length, note().includes('ゆっくり')]).toEqual([0, false]);
  });
  it('閉管は、左の端に壁がある。粒と、音圧の色と、曲線を描く', () => {
    show();
    choose('open-closed');
    slide('時刻', 200);
    expect(figure('閉管の断面と音圧')).toBeTruthy();
    expect([parts('closed-end').length, parts('grains').length, parts('wall').length]).toEqual([1, 1, 1]);
    expect(parts('high').length + parts('low').length).toBeGreaterThan(3);
    expect([...figure('閉管の断面と音圧').querySelectorAll('text')].map((each) => each.textContent)).toEqual(['閉じた端', '開いた端', '+100 Pa', '−100 Pa']);
    expect(note()).toContain('断面の赤は音圧が高い所、青は低い所。下の線は音圧。 粒と、閉じた端の動きは 300 倍に大きく描いています。');
    expect(note()).not.toContain('流れ'); // 閉管には、通り抜ける流れが無い
  });
  it('開管は、両端が開く。粒に、通り抜ける流れを入れ、1x では除き、そう書く（P10）。開口端補正を入れると、計算する長さの端も示す', async () => {
    let handle: PlayerHandle | undefined;
    const Alone = ({ endCorrection }: { readonly endCorrection: boolean }) => {
      handle = usePlayer(() => sourceOf(instrument([pipe({ endCorrection })])));
      return <FigurePanel handle={handle} look={FIRST_LOOK} onLook={() => {}} text={TEXTS.ja} />;
    };
    const { unmount } = render(<Alone endCorrection={false} />);
    act(() => handle!.act((player) => player.seek(3000)));
    expect([parts('closed-end').length, parts('extended').length, parts('wall').length]).toEqual([0, 0, 1]);
    expect([...figure('開管の断面と音圧').querySelectorAll('text')].map((each) => each.textContent)).toEqual(['開いた端', '開いた端', '+100 Pa', '−100 Pa']);
    expect(note()).toContain('管を通り抜ける流れも入れて描いています。');
    act(() => handle!.act((player) => player.begin()));
    expect(note()).toContain('管を通り抜ける流れは、除いて描いています。');
    await hear();
    pass(20);
    // 流れを入れると、端から出た粒が、反対の端から入る。だから、横の並びの順が替わる
    const isInOrder = (): boolean => {
      const places = [...parts('grains')[0]!.getAttribute('d')!.matchAll(/M([\d.-]+) /g)].map((match) => Number(match[1])).slice(0, 60);
      return places.every((place, i) => i === 0 || place > places[i - 1]!);
    };
    expect(isInOrder()).toBe(true);
    act(() => handle!.act((player) => player.pause()));
    expect(isInOrder()).toBe(false);
    unmount();
    render(<Alone endCorrection />);
    expect(parts('extended')).toHaveLength(1);
    expect(note()).toContain('縦の点線は、開口端補正を入れた長さの端です。');
  });
  it('弦が 2 本なら、上下に並べ、それぞれの周波数を書く。1x では、別々の周期で見せていると書く', async () => {
    show();
    choose('beats');
    press('弦と管');
    expect([parts('string').length, parts('holder').length]).toEqual([2, 4]);
    expect([...figure('2 本の弦の形').querySelectorAll('text')].map((each) => each.textContent)).toEqual(['2 つの波が、重なっています', '440.0 Hz', '2 つの波が、重なっています', '443.0 Hz']); // 鳴り始めは、どちらも重なる（6.7）
    press('▶ 弾く');
    await hear();
    pass(10);
    expect(parts('range')).toHaveLength(2);
    expect(note()).toContain('2 本は、別々の周期で見せています。');
  });
  it('大きく見る図を替えると、残りの 2 つが小さい図になる。小さい図は、足し算だけで、文字が無い', () => {
    show();
    press('波形');
    expect([isPressed('波形'), isPressed('弦と管')]).toEqual([true, false]);
    const small = figure('弦の形');
    expect(small.closest('.minis')).toBeTruthy();
    expect([small.querySelectorAll('[data-line]').length, small.querySelectorAll('text').length]).toEqual([1, 0]);
    expect(region('倍音').closest('.minis')).toBeTruthy();
    expect(large('波形').closest('.minis')).toBeNull();
    press('弦と管');
    expect(figure('弦の形').closest('.minis')).toBeNull();
  });
  it('「視差効果を減らす」では、`Step` の途中を見せず、1x では範囲だけを描いて、そう書く（UI-15）', async () => {
    show();
    setCalm(true);
    settle();
    press('Step ▶');
    expect(isBooked()).toBe(false);
    press('▶ 弾く');
    await hear();
    pass(30);
    expect([parts('range').length, lines().length]).toEqual([1, 0]);
    expect(note()).toMatch(/^直近の 1 周期で動いた範囲動きを減らす設定なので、動いた範囲だけを描いています。/);
    choose('open-closed');
    press('▶ たたく');
    await hear();
    pass(10);
    expect([parts('grains').length, parts('high').length, parts('low').length, lines().length, parts('range').length]).toEqual([0, 0, 0, 0, 1]);
    setCalm(false);
    frame();
    expect(parts('grains')).toHaveLength(1); // 設定を戻せば、すぐに戻る
  });
});

describe('計測（UI-09、P17）', () => {
  const NAMES = ['基音の周波数', '音名（A4=440 Hz）', '波の速さ', '基音の波長', 'スペクトルの重心', '残りのエネルギー'];
  it('標準の弦の 6 つ', () => {
    show();
    expect(NAMES.map(meter).slice(0, 4)).toEqual(['220.0 Hz', 'A3 ±0 セント', '286.0 m/s', '1.300 m']);
    expect([meter(NAMES[4]!), meter(NAMES[5]!)].map((value) => value.replace(/[\d,.]+/, 'n'))).toEqual(['n Hz', 'n mJ']);
    const before = meter(NAMES[5]!);
    slide('時刻', 20_000);
    expect(Number.parseFloat(meter(NAMES[5]!))).toBeLessThan(Number.parseFloat(before)); // 減っていく（PHY-07）
  });
  it('管は、たたき終わるまで、重心の名前を替える。閉管は、同じ長さの開管より 1 オクターブ低い', () => {
    show();
    choose('open-closed');
    expect([meter('基音の周波数'), meter('音名（A4=440 Hz）'), meter('基音の波長'), meter('残りのエネルギー')]).toEqual(['220.0 Hz', 'A3 ±0 セント', '1.560 m', '0.000 µJ']);
    const { tapEnd } = sourceOf(SAMPLES['closed-pipe-1']).run;
    const struck = meter('重心（たたいた後）');
    slide('時刻', tapEnd);
    expect(meter('スペクトルの重心')).toBe(struck);
  });
  it('弦が 2 本なら、2 つの周波数と、1 秒のうなりの回数', () => {
    show();
    choose('beats');
    expect([meter('基音の周波数'), meter('1 秒のうなり')]).toEqual(['440.0/443.0 Hz', '3.0 回']);
    expect(screen.queryByText('音名（A4=440 Hz）')).toBeNull();
    const beats = sourceOf(SAMPLES['beats-1']).run; // エネルギーは、2 本の合計
    expect(meter('残りのエネルギー')).toBe(joules(energyOf(stateOf(beats, 0), 0).total + energyOf(stateOf(beats, 0), 1).total));
  });
});

describe('言語（UI-10）', () => {
  it('切り替えても、状態と音は変わらない。選んだ言語を覚える。英語の画面に、日本語が残らない', async () => {
    show();
    press('▶ 弾く');
    await hear();
    pass(40);
    press('⏸ Pause');
    const [stopped, sent, drawn] = [tick(), orders(), lines()];
    press('English');
    expect(Number((screen.getByRole<HTMLInputElement>('slider', { name: 'Time' })).value)).toBe(stopped);
    expect([orders(), document.documentElement.lang, localStorage.getItem('acoustic-lens-language')]).toEqual([sent, 'en', 'en']);
    expect([...document.querySelectorAll('svg[role=img] [data-line]')].map((line) => `${line.getAttribute('data-line')} ${line.getAttribute('d')}`)).toEqual(expect.arrayContaining(drawn));
    const attributes = [...document.querySelectorAll('[aria-label], [title], [aria-valuetext]')].filter((each) => each.getAttribute('lang') !== 'ja').flatMap((each) => ['aria-label', 'title', 'aria-valuetext'].map((name) => each.getAttribute(name) ?? ''));
    expect(`${document.body.textContent}${attributes.join('')}`).not.toMatch(/[ぁ-んァ-ヶ一-龠。、]/);
    press('日本語');
    expect([tick(), document.documentElement.lang]).toEqual([stopped, 'ja']);
  });
  it('覚えた言語で開く。覚えられないブラウザーでも動く', () => {
    localStorage.setItem('acoustic-lens-language', 'en');
    show();
    expect(document.documentElement.lang).toBe('en');
  });
});

describe('音を出せないとき（AUD-06）', () => {
  it.each([
    ['音の出口を作れない', { throws: true }, 'unsupported'],
    ['48,000 Hz にできない', { sampleRate: 44_100 }, 'unsupported'],
    ['音を作るプログラムを読めない', { unloadable: true }, 'failed'],
  ] as const)('%s: わけを書いて、音なしのまま、実際の速さで動く。次に鳴れば、消える', async (_, plan, reason) => {
    show();
    expect(trouble()).toBe('');
    Object.assign(sound.plan, plan);
    press('▶ 弾く');
    await wait();
    expect(trouble()).toBe(TEXTS.ja.troubles[reason]);
    pass(50); // 0.8 秒
    press('⏸ Pause');
    expect(Math.abs(tick() * run.tickSeconds - 0.8)).toBeLessThan(0.02);
    expect(trouble()).toBe(TEXTS.ja.troubles[reason]); // 止めても、残す
    settle();
    Object.assign(sound.plan, { throws: false, sampleRate: undefined, unloadable: false });
    press('▶ 弾く');
    await hear();
    expect(trouble()).toBe('');
  });
  it('途中で止められたら、聴こえていた所から、音なしで続ける', async () => {
    show();
    press('▶ 弾く');
    await hear();
    pass(30);
    const context = sound.contexts[0]!;
    act(() => {
      context.state = 'interrupted';
      context.onstatechange!();
    });
    expect(trouble()).toBe(TEXTS.ja.troubles.interrupted);
    pass(30);
    press('⏸ Pause');
    expect(Math.abs(tick() * run.tickSeconds - 0.96)).toBeLessThan(0.02);
  });
});

describe('消音の設定の案内（P13）', () => {
  const tip = (): HTMLElement | null => screen.queryByText(TEXTS.ja.story.tip);
  it('指で触る機械で、初めて鳴らした間だけ出す。閉じたら、もう出さない', async () => {
    setCoarse(true);
    show();
    expect(tip()).toBeNull();
    press('▶ 弾く');
    await wait();
    expect(tip()).toBeNull(); // 鳴り始めるまでは出さない
    await hear();
    expect(tip()).toBeTruthy();
    press('閉じる');
    expect(tip()).toBeNull();
    press('▶ 弾く');
    await hear();
    expect(tip()).toBeNull();
  });
  it('止めれば消え、2 回目からは出さない', async () => {
    setCoarse(true);
    show();
    press('▶ 弾く');
    await hear();
    press('⏸ Pause');
    expect(tip()).toBeNull();
    press('▶ 弾く');
    await hear();
    expect(tip()).toBeNull();
  });
  it('マウスの機械では、出さない', async () => {
    show();
    press('▶ 弾く');
    await hear();
    expect(tip()).toBeNull();
  });
});

describe('ページを離れたとき（AUD-08）', () => {
  it.each([
    ['ほかのタブに替えた', () => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
    }],
    ['ページを去った', () => void dispatchEvent(new Event('pagehide'))],
  ])('%s: 音と動きを止める。戻っても、自動では動かさない', async (_, leave) => {
    show();
    press('▶ 弾く');
    await hear();
    pass(20);
    act(leave);
    const stopped = tick();
    expect([orders().at(-1), button('▶ Resume').textContent]).toEqual(['stop 1', '▶ Resume']);
    settle();
    pass(20);
    await wait();
    expect([tick(), orders().filter((order) => order.startsWith('play')).length]).toEqual([stopped, 1]);
  });
});

describe('計算できないとき（ENG-07）', () => {
  it('わけを知らせる。見どころと一緒に出るときは、その上に出す（6.3）。見ている時刻が替わらないことは、player.test.ts で確かめる', () => {
    const stage = createStage(STRING, { onChange: () => {} });
    const panel = (hasFailed: boolean) => <StoryPanel stage={stage} player={{ ...stage.player, hasFailed }} act={() => {}} look={FIRST_LOOK} text={TEXTS.ja} />;
    const { rerender } = render(panel(false));
    expect(screen.queryByRole('alert')).toBeNull();
    rerender(panel(true));
    expect(screen.getByRole('alert').textContent).toBe(TEXTS.ja.story.failed);
    const [first, second] = [...region('解説').querySelectorAll('p')];
    expect([first, second!.textContent.startsWith('見どころ: ')]).toEqual([screen.getByRole('alert'), true]);
  });
});
