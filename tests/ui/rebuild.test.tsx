import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { gainOf } from '../../src/audio/level';
import { harmonicsOf, peakOf, tickAt } from '../../src/engine';
import { noteOf } from '../../src/explain';
import { type Experiment, type SampleId, SAMPLES } from '../../src/samples';
import type { Settings } from '../../src/share/settings';
import { TEXTS } from '../../src/text';
import { fixed, hertz, moment, signed } from '../../src/text/format';
import { adjusted } from '../../src/ui/model/rebuild';
import { type Source, sourceOf } from '../../src/ui/model/source';
import { stateOf } from '../helpers';
import { button, choose, hear, isOff, isPressed, lines, meter, orders, parts, pass, press, region, settle, show, slide, slider, tick, time, wait } from './page';
import { frame, isBooked, sound } from './setup';

// 組み替えと、前と後（UI-12〜14・AUD-02。設計書 5.11）。並びと、本当の音は、本物のブラウザーで確かめる（付録 C.11）。

const T = TEXTS.ja;
const sample = (id: SampleId, changes: Settings = {}): Source => adjusted(sourceOf(SAMPLES[id], id), changes);
/** 「標準と違う値」に並ぶもの。「長さ 0.6 m」 */
const changes = (): string[] => [...region('標準と違う値').querySelectorAll('[data-change]')].map((each) => each.textContent.replace(/戻す$/, '').trim());
const field = (name: string): HTMLInputElement => screen.getByRole<HTMLInputElement>('textbox', { name });
const write = (name: string, value: string): void => void fireEvent.change(field(name), { target: { value } });
/** 書いて、Enter で決める */
function enter(name: string, value: string): void {
  write(name, value);
  fireEvent.submit(field(name));
}
const apply = (name: string): string => T.rebuild.applyName(name);
/** 欄に添えてあること。初めが、横の範囲か、決められないわけ。太さには、下の説明もある */
const besides = (name: string): string[] => field(name).getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent);
const beside = (name: string): string => besides(name)[0]!;
const experiment = (): string => screen.getByRole<HTMLSelectElement>('combobox').value;
/** 押さえて動かす。離すのは `release` */
function hold(name: string, ...values: number[]): void {
  fireEvent.pointerDown(slider(name));
  for (const value of values) slide(name, value);
}
const release = (name: string): void => void fireEvent.pointerUp(slider(name));
const plays = (): string[] => orders().filter((order) => order.startsWith('play'));

describe('スライダー（UI-12）', () => {
  it('長さと弾く位置を、いつも出す操作の中に置く。範囲ときざみは、要件のとおり', () => {
    show();
    const more = button('ほかの操作');
    for (const [name, min, max, step, value] of [['長さ', '0.2', '1.5', '0.005', '0.650 m'], ['弾く位置', '5', '50', '1', '23%']] as const) {
      const each = slider(name);
      expect([each.min, each.max, each.step, each.getAttribute('aria-valuetext')]).toEqual([min, max, step, value]);
      expect(each.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // 「ほかの操作」の中ではない
    }
    choose('open-closed');
    expect(screen.queryByRole('slider', { name: '弾く位置' })).toBeNull();
    const ends = within(screen.getByRole('group', { name: '左の端' }));
    expect(ends.getAllByRole('button').map((each) => `${each.textContent} ${each.getAttribute('aria-pressed')}`)).toEqual(['開 false', '閉 true']);
  });
  it('押さえて動かす間は、止まったまま、新しい鳴り始めの形・高さ・違う値を見せる。離すと決まり、動いていたなら、そこから鳴る', async () => {
    show();
    press('▶ 弾く');
    await hear();
    pass(30);
    hold('長さ', 0.6, 0.55);
    expect(orders().at(-1)).toBe('stop 1');
    expect([tick(), meter('基音の周波数'), slider('長さ').getAttribute('aria-valuetext'), changes()]).toEqual([0, hertz(sample('string-1', { length: 0.55 }).run.bodies[0]!.fundamental), '0.550 m', ['長さ 0.55 m']]);
    expect(button('⏸ Pause')).toBeTruthy(); // 離せば動くので、止めるボタンを出す
    expect(parts('range')).toHaveLength(0);
    pass(200);
    expect([tick(), plays().length]).toEqual([0, 1]);
    release('長さ');
    await hear();
    expect(plays()).toEqual(['play 1 0', 'play 2 0']);
    pass(40);
    expect(tick()).toBeGreaterThan(0);
  });
  it('止まっていたなら、離しても止まったまま。鳴らさない', async () => {
    show();
    slide('時刻', 5000);
    const before = lines();
    hold('弾く位置', 40);
    release('弾く位置');
    settle();
    await wait();
    expect([tick(), button('▶ Resume').textContent, orders(), changes()]).toEqual([0, '▶ Resume', [], ['弾く位置 40%']]);
    expect(lines()).not.toEqual(before);
  });
  it('キーで動かすと、最後の操作から 0.5 秒で決まる', async () => {
    show();
    press('▶ 弾く');
    await hear();
    pass(10);
    fireEvent.keyDown(slider('長さ'), { key: 'ArrowRight' });
    slide('長さ', 0.655);
    pass(25); // 0.4 秒
    slide('長さ', 0.66);
    pass(31); // 0.496 秒
    expect(plays()).toHaveLength(1);
    pass(2);
    await wait();
    expect(plays()).toEqual(['play 1 0', 'play 2 0']);
  });
  it('止まっているときにキーで動かしても、描き替えは、決まるまでで終わる', () => {
    show();
    fireEvent.keyDown(slider('長さ'), { key: 'ArrowRight' });
    slide('長さ', 0.655);
    expect(isBooked()).toBe(true);
    pass(33);
    expect(isBooked()).toBe(false);
  });
  it('指 2 本で 2 つのスライダーを押さえ、先に動かしたほうを離しても、鳴らし始めない（1C-05）', async () => {
    show();
    press('▶ 弾く');
    await hear();
    pass(10);
    hold('長さ', 0.6);
    hold('弾く位置', 40);
    release('長さ');
    pass(60);
    await wait();
    expect([plays(), changes(), tick()]).toEqual([['play 1 0'], ['長さ 0.6 m', '弾く位置 40%'], 0]);
    release('弾く位置');
    await wait();
    expect(plays()).toEqual(['play 1 0', 'play 2 0']);
  });
  describe('押さえている間に、キーを押したとき（1S-01）', () => {
    const key = (name: string): void => void fireEvent.keyDown(slider('長さ'), { key: name });
    async function begin(): Promise<void> {
      show();
      press('▶ 弾く');
      await hear();
      pass(10);
    }
    it.each([['Shift', 0.6], ['Meta', 0.6], ['ArrowRight', 1.5]] as const)('%s で値が変わらなければ（長さ %s m）、離すまで決まらず、離すと決まる', async (name, value) => {
      await begin();
      hold('長さ', 0.7, value);
      key(name);
      pass(60);
      await wait();
      expect([plays(), tick(), isBooked()]).toEqual([['play 1 0'], 0, false]);
      release('長さ');
      await wait();
      expect(plays()).toEqual(['play 1 0', 'play 2 0']);
    });
    it('キーの後も指を動かせば、離すまで決まらない', async () => {
      await begin();
      hold('長さ', 0.6);
      key('Shift');
      fireEvent.pointerMove(slider('長さ'));
      slide('長さ', 0.7);
      pass(60);
      await wait();
      expect(plays()).toHaveLength(1);
      release('長さ');
      await wait();
      expect([plays().length, changes()]).toEqual([2, ['長さ 0.7 m']]);
    });
    it('キーで値を変えたら、0.5 秒で決まる。すぐ離せば、そのときに決まる。鳴らすのは 1 回', async () => {
      for (const isLong of [true, false]) {
        await begin();
        hold('長さ', 0.6);
        key('ArrowRight');
        slide('長さ', 0.605);
        pass(isLong ? 33 : 5);
        await wait();
        expect(plays()).toHaveLength(isLong ? 2 : 1);
        release('長さ');
        pass(60);
        await wait();
        expect([plays().length, changes()]).toEqual([2, ['長さ 0.605 m']]);
        cleanup();
        sound.contexts.length = 0;
      }
    });
    it('離した後に、読み上げソフトなどが、キーを使わずに値を変えても、0.5 秒で決まる（UI-15）', async () => {
      await begin();
      hold('長さ', 0.6);
      release('長さ');
      await hear();
      slide('長さ', 0.61);
      pass(33);
      await wait();
      expect([plays().length, changes()]).toEqual([3, ['長さ 0.61 m']]);
    });
    it('離した知らせが届かなくても、右のボタンを押した後でも、キーで動かせば、0.5 秒で決まる', async () => {
      for (const button of [0, 2]) {
        await begin();
        fireEvent.pointerDown(slider('長さ'), { button });
        key('ArrowRight');
        slide('長さ', 0.655);
        pass(33);
        await wait();
        expect(plays()).toHaveLength(2);
        cleanup();
        sound.contexts.length = 0;
      }
    });
  });
  it('決まる前に Pause を押すと、時刻 0 で止まり、鳴らし直さない。ページを離れても同じ（AUD-08）', async () => {
    for (const stop of [() => press('⏸ Pause'), () => void fireEvent(window, new Event('pagehide'))]) {
      show();
      press('▶ 弾く');
      await hear();
      pass(10);
      hold('長さ', 0.6);
      const sent = orders().length;
      stop();
      release('長さ');
      pass(60);
      await wait();
      expect([tick(), button('▶ Resume').textContent, orders().length, changes()]).toEqual([0, '▶ Resume', sent, ['長さ 0.6 m']]);
      document.body.innerHTML = '';
    }
  });
});

describe('組み替えの欄（UI-12・UI-13）', () => {
  const open = (id: Experiment['id'] = 'string'): void => {
    show();
    choose(id);
    press('組み替え');
  };
  it('種類ごとに、使う値だけを、いまの値と範囲と一緒に並べる', () => {
    open();
    const fields = () => screen.getAllByRole<HTMLInputElement>('textbox').map((each) => `${each.labels![0]!.textContent} ${each.value} ${beside(each.labels![0]!.textContent)}`);
    expect(fields()).toEqual(['長さ 0.65 0.2〜1.5', '張力 80.65 20〜150', '弾く位置 23 5〜50', '減り方 4 1〜10', '太さ 0.4 0.4〜1.2']);
    expect(within(screen.getByRole('group', { name: '硬さ' })).getByRole('button', { pressed: true }).textContent).toBe('無');
    choose('beats');
    press('組み替え');
    expect(fields()).toEqual(['長さ 0.325 0.2〜1.5', '1 本目の張力 80.65 20〜150', '2 本目の張力 81.753 20〜150', '弾く位置 50 5〜50', '減り方 4 1〜10']);
    const hasNote = (): boolean => screen.queryByText('太くすると、重くなるので、音は低くなります。') !== null;
    expect([screen.queryByRole('group', { name: '硬さ' }), hasNote()]).toEqual([null, false]); // 弦 2 本では、太さも硬さも出さない（P64）
    choose('open-closed');
    press('組み替え');
    expect(fields()).toEqual(['長さ 0.39 0.2〜1.5', '気温 20 −10〜40', '管の半径 10 5〜20', '減り方 0.5 0.2〜10']);
    expect([screen.queryByRole('group', { name: '硬さ' }), hasNote()]).toEqual([null, false]);
    choose('overblow-closed');
    press('組み替え');
    expect(fields()).toEqual(['長さ 0.39 0.2〜1.5', '気温 20 −10〜40', '管の半径 10 5〜20', '減り方 0.5 0.2〜10', '吹く強さ 500 20〜1200']);
    expect(within(screen.getByRole('group', { name: '開口端補正' })).getByRole('button', { pressed: true }).textContent).toBe('無');
  });
  it('長い桁の数を貼り付けても、途中で切れない（1E-02）', () => {
    open();
    const long = '0.65000000000000013';
    for (const each of screen.getAllByRole('textbox')) expect(each.hasAttribute('maxlength')).toBe(false);
    enter('長さ', long);
    expect([field('長さ').value, changes()]).toEqual([String(Number(long)), [`長さ ${Number(long)} m`]]);
  });
  it('長すぎる数は、決めずに、わけを出す。別の値にしない（1S-02）', () => {
    open('open-closed');
    for (const wrong of [`0.${'0'.repeat(30)}1`, `20.${'0'.repeat(30)} 度`]) {
      enter('気温', wrong);
      expect([changes(), field('気温').value, beside('気温'), field('気温').getAttribute('aria-invalid'), button(apply('気温')).title]).toEqual([['左の端 閉'], wrong, '32 文字までの数にしてください', 'true', '数が長すぎます。']);
    }
    enter('気温', `0.${'0'.repeat(29)}1`);
    expect([changes(), beside('気温')]).toEqual([['左の端 閉', `気温 0.${'0'.repeat(29)}1 ℃`], '−10〜40']);
  });
  it('書いている間は、何も変えない。Enter か「この値にする」で決まる', () => {
    open();
    slide('時刻', 5000);
    const before = lines();
    write('張力', '40');
    expect([tick(), lines(), changes(), isOff(apply('張力'))]).toEqual([5000, before, [], false]);
    press(apply('張力'));
    fireEvent.submit(field('張力')); // `click` で送られる
    expect([tick(), changes(), field('張力').value, isOff(apply('張力'))]).toEqual([0, ['張力 40 N'], '40', true]);
    enter('長さ', '０．５１２３');
    expect([changes(), field('長さ').value]).toEqual([['長さ 0.5123 m', '張力 40 N'], '0.5123']);
    expect(meter('基音の周波数')).toBe(hertz(sample('string-1', { tension: 40, length: 0.5123 }).run.bodies[0]!.fundamental));
  });
  it('範囲の外なら決めず、わけを横に出す。同じ値なら、押せない', () => {
    open('open-closed');
    expect([button(apply('気温')).title, isOff(apply('気温'))]).toEqual(['いまと同じ値です。', true]);
    for (const wrong of ['41', '-10.5', 'あ', '']) {
      enter('気温', wrong);
      expect([changes(), beside('気温'), field('気温').getAttribute('aria-invalid'), button(apply('気温')).title]).toEqual([['左の端 閉'], '−10〜40 の数にしてください', 'true', '範囲の中の数を書いてください。']);
    }
    write('気温', '20.0'); // 書き方が違うだけで、同じ値
    expect([isOff(apply('気温')), field('気温').getAttribute('aria-invalid')]).toEqual([true, 'false']);
    enter('気温', 'ー５');
    expect(changes()).toEqual(['左の端 閉', '気温 −5 ℃']);
  });
  it('書きかけは、欄や言語を替えても残る。その値がほかで替わるか、実験を選ぶと、捨てる', () => {
    open();
    write('張力', '4');
    write('長さ', '0.7');
    press('値');
    press('English');
    press('Rebuild');
    press('日本語');
    expect([field('張力').value, field('長さ').value]).toEqual(['4', '0.7']);
    hold('長さ', 0.6);
    release('長さ');
    expect([field('張力').value, field('長さ').value]).toEqual(['4', '0.6']); // 替わったのは、長さだけ
    press('長さを標準（0.65 m）に戻す');
    expect(field('長さ').value).toBe('0.65'); // 初めの値に戻っても、古い書きかけは出さない
    choose('pluck');
    press('組み替え');
    expect(field('張力').value).toBe('80.65');
  });
  it('「減らない」と開口端補正は、押したときに決まる。秒数を書くと、減る設定に戻る', () => {
    open('open-closed');
    press('減らない');
    expect([changes(), field('減り方').value, isPressed('減らない'), beside('減り方'), field('減り方').getAttribute('aria-invalid')]).toEqual([['左の端 閉', '減り方 減らない'], '', true, '0.2〜10', 'false']);
    press('有');
    expect(changes()).toEqual(['左の端 閉', '開口端補正 有', '減り方 減らない']);
    expect(parts('extended')).toHaveLength(1);
    write('減り方', '99');
    press('減らない'); // もう「減らない」なので、書きかけだけを捨てる
    expect(field('減り方').value).toBe('');
    enter('減り方', '0.8');
    expect([changes(), isPressed('減らない')]).toEqual([['左の端 閉', '開口端補正 有', '減り方 0.8 秒'], false]);
  });
  it('太さと硬さ: 太さは数の欄、硬さは押したときに決まる。標準に戻すボタンで、1 つずつ戻る（UI-12、設計書 8.7）', () => {
    open();
    expect(besides('太さ')).toEqual(['0.4〜1.2', '太くすると、重くなるので、音は低くなります。']);
    expect(besides('張力')).toEqual(['20〜150']);
    const pressed = (): string => within(screen.getByRole('group', { name: '硬さ' })).getByRole('button', { pressed: true }).textContent;
    enter('太さ', '1.3');
    expect([changes(), besides('太さ')]).toEqual([[], ['0.4〜1.2 の数にしてください', '太くすると、重くなるので、音は低くなります。']]);
    slide('時刻', 5000);
    enter('太さ', '1');
    expect([tick(), changes(), meter('基音の周波数'), pressed()]).toEqual([0, ['太さ 1 mm'], hertz(sample('thick-string-1').run.bodies[0]!.fundamental), '無']);
    press('有');
    expect([changes(), meter('基音の周波数'), pressed(), experiment()]).toEqual([['太さ 1 mm', '硬さ 有'], hertz(sample('stiff-string-1').run.bodies[0]!.fundamental), '有', 'string']);
    press('太さを標準（0.4 mm）に戻す');
    expect([changes(), field('太さ').value, pressed()]).toEqual([['硬さ 有'], '0.4', '有']);
    press('硬さを標準（無）に戻す');
    expect([changes(), meter('基音の周波数'), pressed()]).toEqual([[], '220.0 Hz', '無']);
    choose('stiff');
    press('組み替え');
    expect([changes(), field('太さ').value, pressed()]).toEqual([['太さ 1 mm', '硬さ 有'], '1', '有']);
  });
  it('種類: 管どうしは値を引き継ぎ、弦と管の間は標準から始める。実験の欄も替わる', () => {
    open('open-closed');
    enter('長さ', '0.5');
    const kinds = within(screen.getByRole('group', { name: '種類' }));
    fireEvent.click(kinds.getByRole('button', { name: '開管' }));
    expect([changes(), isPressed('開'), experiment()]).toEqual([['長さ 0.5 m'], true, 'open-closed']);
    fireEvent.click(kinds.getByRole('button', { name: '弦' }));
    expect([changes(), experiment(), button('▶ 弾く').textContent]).toEqual([[], 'string', '▶ 弾く']);
    fireEvent.click(kinds.getByRole('button', { name: '閉管' }));
    expect([changes(), experiment()]).toEqual([['左の端 閉'], 'open-closed']);
    press('開'); // 操作の欄の「左の端」も、同じもの
    expect([changes(), kinds.getByRole('button', { pressed: true }).textContent]).toEqual([[], '開管']);
  });
  it('吹く管: 左の端を替えても、吹いたままで、強さも残る。弦を選ぶと標準の弦、そこから管を選ぶと「たたく」（設計書 7.6）', () => {
    open('overblow-open');
    const kinds = within(screen.getByRole('group', { name: '種類' }));
    const chosen = (): string => kinds.getByRole('button', { pressed: true }).textContent;
    expect([changes(), chosen(), experiment()]).toEqual([['鳴らし方 吹く', '吹く強さ 500 Pa'], '開管', 'overblow-open']);
    fireEvent.click(kinds.getByRole('button', { name: '閉管' }));
    expect([changes(), chosen(), button('▶ 吹く').textContent]).toEqual([['左の端 閉', '鳴らし方 吹く', '吹く強さ 500 Pa'], '閉管', '▶ 吹く']);
    fireEvent.click(kinds.getByRole('button', { name: '弦' }));
    expect([changes(), experiment()]).toEqual([[], 'string']);
    fireEvent.click(kinds.getByRole('button', { name: '開管' }));
    expect([changes(), button('▶ たたく').textContent]).toEqual([[], '▶ たたく']);
  });
  it('吹く強さは、数で書いて決める。範囲の外は断る', () => {
    open('overblow-open');
    enter('吹く強さ', '20');
    expect(changes()).toEqual(['鳴らし方 吹く', '吹く強さ 20 Pa']);
    enter('吹く強さ', '1200.5');
    expect(changes()).toEqual(['鳴らし方 吹く', '吹く強さ 20 Pa']);
    enter('吹く強さ', '100');
    expect(changes()).toEqual(['鳴らし方 吹く']);
  });
  it('弦が 2 本なら、どの種類も選んでいない。「弦」を選ぶと、1 本目が残る', () => {
    open('beats');
    const kinds = within(screen.getByRole('group', { name: '種類' }));
    expect(kinds.queryByRole('button', { pressed: true })).toBeNull();
    expect(region('詳しい値').textContent).toContain(T.rebuild.pairNote);
    // 同じ高さは、ちょうど同じときだけ（P20）
    enter('2 本目の張力', '80.667');
    expect([meter('基音の周波数'), meter('2 本の高さ')]).toEqual(['440.0/440.0 Hz', 'ほぼ同じ高さ']);
    enter('2 本目の張力', '80.65');
    expect(meter('2 本の高さ')).toBe('同じ高さ');
    enter('2 本目の張力', '90');
    expect(meter('基音の周波数')).toBe(`440.0/${hertz(sample('beats-1', { tension2: 90 }).run.bodies[1]!.fundamental)}`);
    fireEvent.click(kinds.getByRole('button', { name: '弦' }));
    expect([changes(), meter('基音の周波数'), experiment()]).toEqual([['長さ 0.325 m', '弾く位置 50%'], '440.0 Hz', 'string']);
  });
});

describe('値の欄の送り（UI-11）', () => {
  it('別の欄に替えたら、初めから見せる。同じ欄のまま操作しても、送った所は動かない', () => {
    show();
    choose('open-closed');
    press('前と後');
    const pane = region('詳しい値').querySelector('.scroll-pane')!;
    pane.scrollTop = 80;
    press('Step ▶');
    settle();
    expect(pane.scrollTop).toBe(80);
    press('組み替え');
    expect(pane.scrollTop).toBe(0);
  });
});

describe('標準と違う値（UI-12）', () => {
  it('無ければ「なし」。1 つずつ戻せる。戻した後も、キーボードの位置を失わない', () => {
    show();
    expect(region('標準と違う値').textContent).toBe('標準と違う値: なし');
    choose('beats');
    expect(changes()).toEqual(['弦が 2 本', '長さ 0.325 m', '2 本目の張力 81.753 N', '弾く位置 50%']);
    expect(within(region('標準と違う値')).getAllByRole('button').map((each) => `${each.getAttribute('aria-label')} ${each.title}`)).toEqual([
      '長さを標準（0.65 m）に戻す 標準は 0.65 m', '2 本目の張力を標準（80.65 N）に戻す 標準は 80.65 N', '弾く位置を標準（23%）に戻す 標準は 23%',
    ]);
    press('長さを標準（0.65 m）に戻す');
    expect([changes(), document.activeElement]).toEqual([['弦が 2 本', '2 本目の張力 81.753 N', '弾く位置 50%'], region('標準と違う値')]);
    choose('open-closed');
    press('左の端を標準（開）に戻す');
    expect([changes(), experiment()]).toEqual([[], 'open-closed']);
  });
  it.each([
    [['鳴らし方を標準（たたく）に戻す'], [['左の端 閉']]],
    [['左の端を標準（開）に戻す', '鳴らし方を標準（たたく）に戻す'], [['鳴らし方 吹く', '吹く強さ 500 Pa'], []]],
    [['吹く強さを標準（100 Pa）に戻す', '左の端を標準（開）に戻す', '鳴らし方を標準（たたく）に戻す'], [['左の端 閉', '鳴らし方 吹く'], ['鳴らし方 吹く'], []]],
  ])('500 Pa で吹く閉管から、%j の順に戻す', (names, wanted) => {
    show();
    choose('overblow-closed');
    expect(changes()).toEqual(['左の端 閉', '鳴らし方 吹く', '吹く強さ 500 Pa']);
    names.forEach((name, i) => {
      press(name);
      expect([changes(), document.activeElement]).toEqual([wanted[i], region('標準と違う値')]);
    });
  });
  it('見ている側について書く', () => {
    show();
    choose('open-closed');
    press('1/200x');
    press('♪ 前の音');
    expect(changes()).toEqual([]);
    press('♪ 後の音');
    expect(changes()).toEqual(['左の端 閉']);
  });
});

describe('「前の音」「後の音」（UI-14、AUD-02）', () => {
  it('「前」が無ければ出さない。値を変えると出て、見ている側を示す', () => {
    show();
    expect(screen.queryByRole('group', { name: '聴き比べる' })).toBeNull();
    hold('長さ', 0.6);
    release('長さ');
    expect([isPressed('♪ 前の音'), isPressed('♪ 後の音')]).toEqual([false, true]);
    choose('string');
    choose('beats');
    expect(screen.queryByRole('group', { name: '聴き比べる' })).toBeNull();
  });
  it('押すと、見る側を替え、遅い速さでも 1x にして、鳴り始めから鳴らす。2 つに同じ倍率を使う', async () => {
    show();
    choose('open-closed');
    press('1/1000x');
    slide('時刻', 400);
    press('♪ 前の音');
    await hear();
    pass(10);
    expect([isPressed('♪ 前の音'), isPressed('1x'), meter('基音の周波数')]).toEqual([true, true, '440.0 Hz']);
    press('♪ 後の音');
    await wait();
    expect([isPressed('♪ 後の音'), meter('基音の周波数'), tick()]).toEqual([true, '220.0 Hz', 0]);
    const sent = sound.contexts.flatMap((context) => context.orders.flatMap((order) => (order.type === 'play' ? [order.order] : [])));
    const peaks = (['open-pipe-1', 'closed-pipe-1'] as const).map((id) => peakOf(sourceOf(SAMPLES[id]).run));
    const wanted = gainOf({ type: 'pipe', isBlown: false, peak: Math.max(...peaks) });
    expect(sent.map(({ from, gain }) => [from, gain])).toEqual([[0, wanted], [0, wanted]]);
    expect(peaks[0]).not.toBe(peaks[1]);
  });
});

describe('前と後の表（UI-14）', () => {
  const table = (): HTMLElement => screen.getByRole('table', { name: '前と後の値' });
  /** 名前から引いた、前と後 */
  const row = (name: string): string[] => [...within(table()).getByRole('rowheader', { name }).parentElement!.querySelectorAll('td')].map((each) => each.textContent);
  const heads = (): string[] => within(table()).getAllByRole('columnheader').map((each) => each.textContent.trim());
  const names = (): string[] => within(table()).getAllByRole('rowheader').map((each) => each.textContent);

  it('「前」が無ければ、そう書く', () => {
    show();
    press('前と後');
    expect(region('詳しい値').textContent).toContain(T.compare.noBefore);
    expect(screen.queryByRole('table')).toBeNull();
  });
  it('開管と閉管: 同じ秒数の値を並べる。閉管の偶数倍音だけが「ほぼ 0」で、奇数倍音は残る（TST-02）', () => {
    show();
    choose('open-closed');
    press('前と後');
    slide('時刻', 300);
    const [open, closed] = [sourceOf(SAMPLES['open-pipe-1']).run, sourceOf(SAMPLES['closed-pipe-1']).run];
    const { seconds } = stateOf(closed, 300);
    const [before, after] = [stateOf(open, tickAt(open, seconds)), stateOf(closed, 300)].map(harmonicsOf);
    expect(region('詳しい値').textContent).toContain(`どちらも、鳴り始めから ${moment(seconds, T.time)}の値です。`);
    expect(heads()).toEqual(['項目', '前', '後 (見ている側)']);
    expect(names().slice(0, 7)).toEqual(['種類', '基音の周波数', '音名（A4=440 Hz）', '基音の波長', T.compare.louder, 'この時刻の値', 'スペクトルの重心']);
    expect([row('種類'), row('基音の周波数'), row('音名（A4=440 Hz）'), row('基音の波長')]).toEqual([['開管', '閉管'], ['440.0 Hz', '220.0 Hz'], ['A4 ±0 セント', 'A3 ±0 セント'], ['0.780 m', '1.560 m']]);
    expect(row(T.compare.louder)).toEqual(['0 dB', `${signed(20 * Math.log10(peakOf(closed) / peakOf(open)), 1)} dB`]);
    expect([row('この時刻の値'), row('スペクトルの重心')]).toEqual([['', ''], [hertz(before!.centroid!, 0), hertz(after!.centroid!, 0)]]);
    for (let n = 1; n <= 12; n++) {
      const [left, right] = row(n === 1 ? '1 倍音（基音）' : `${n} 倍音`);
      expect(left).toBe(`${fixed(before!.bodies[0]!.levels[n - 1]!, 1)} dB`);
      expect(right).toBe(n % 2 === 0 ? 'ほぼ 0' : `${fixed(after!.bodies[0]!.levels[n - 1]!, 1)} dB`);
    }
    slide('時刻', 0);
    expect(row('この時刻の値')).toEqual(['たたき終わりの値', 'たたき終わりの値']);
    press('1/200x');
    press('♪ 前の音');
    press('⏸ Pause');
    expect(heads()).toEqual(['項目', '前 (見ている側)', '後']);
  });
  it('値を変えると、違う値を初めに並べる。同じ値に戻すと、そう書く', () => {
    show();
    press('前と後');
    hold('長さ', 0.5);
    release('長さ');
    expect([names()[0], row('長さ')]).toEqual(['長さ', ['0.65 m', '0.5 m']]);
    hold('弾く位置', 30);
    release('弾く位置');
    expect([names()[0], row('弾く位置')]).toEqual(['弾く位置', ['23%', '30%']]);
    hold('弾く位置', 23);
    release('弾く位置');
    expect(region('詳しい値').textContent).toContain('前と後は同じ値です。');
    expect(names()[0]).toBe('基音の周波数');
  });
  it('片方が先に鳴り終わっていれば、そう書き、時刻で変わる値を出さない。変わらない値は残す', () => {
    show();
    choose('open-closed');
    press('組み替え');
    press('減らない');
    press('前と後');
    press('鳴り終わりへ移る');
    expect(time()).toBe('10.00000 秒');
    expect([row('この時刻の値'), row('スペクトルの重心')[0], row('3 倍音')[0], row('基音の周波数')]).toEqual([['もう鳴り終わっている', ''], '—', '—', ['220.0 Hz', '220.0 Hz']]);
    expect(row('3 倍音')[1]).toMatch(/dB$/);
  });
  it('弦が 2 本の側は、2 つの値を並べる。重心と頭の大きさは 1 つ', () => {
    show();
    choose('beats');
    press('組み替え');
    fireEvent.click(within(screen.getByRole('group', { name: '種類' })).getByRole('button', { name: '弦' }));
    press('前と後');
    const [low, high] = sourceOf(SAMPLES['beats-1']).run.bodies.map(({ fundamental }) => noteOf(fundamental).cents) as [number, number];
    expect([row('種類'), row('基音の周波数'), row('音名（A4=440 Hz）')]).toEqual([['弦 2 本', '弦'], ['440.0/443.0 Hz', '440.0 Hz'], [`A4 ${signed(low, 0)} セント/A4 ${signed(high, 0)} セント`, 'A4 ±0 セント']]);
    expect(row('2 倍音')).toEqual(['ほぼ 0/ほぼ 0', 'ほぼ 0']);
    expect(row('3 倍音')[0]).toMatch(/^−[\d.]+\/−[\d.]+ dB$/);
    expect(row('スペクトルの重心')[0]).toMatch(/^[\d,]+ Hz$/);
    // 弦が 1 本の側のことも、2 本の側のことも書く（1E-06）
    expect(region('詳しい値').textContent).toContain('倍音は、それぞれの側の、いちばん大きい倍音を 0 dB とした大きさです。弦が 2 本の側では、2 本の中でいちばん大きい倍音を 0 dB とし、');
  });
  it('2 本の片方だけが「ほぼ 0」でも、残ったほうの数に「dB」を付ける。どちらが 1 本目でも同じ（1E-05、TST-02）', () => {
    const seen = new Set<string>();
    for (const [first, second] of [[150, 20], [20, 150]] as const) {
      show();
      choose('beats');
      press('組み替え');
      enter('1 本目の張力', String(first));
      enter('2 本目の張力', String(second));
      enter('弾く位置', '23');
      press('前と後');
      const { run } = sample('beats-1', { tension: first, tension2: second, at: 23 });
      for (const at of [1000, 50_000, 90_000, 130_000]) {
        slide('時刻', at);
        const { bodies } = harmonicsOf(stateOf(run, at));
        for (let n = 1; n <= 12; n++) {
          const levels = bodies.map((body) => body.levels[n - 1]!);
          const [low, high] = levels.map((level) => (level < -50 ? 'ほぼ 0' : fixed(level, 1))) as [string, string];
          const kind = levels.map((level) => (level < -50 ? '無' : '有')).join('');
          expect(row(n === 1 ? '1 倍音（基音）' : `${n} 倍音`)[1]).toBe({ 有有: `${low}/${high} dB`, 有無: `${low} dB/${high}`, 無有: `${low}/${high} dB`, 無無: `${low}/${high}` }[kind]);
          seen.add(kind);
        }
      }
      cleanup();
    }
    expect([...seen].sort()).toEqual(['有有', '有無', '無有', '無無'].sort());
  });
  it('弦と管は、頭の大きさを比べられないと書く', () => {
    show();
    press('組み替え');
    fireEvent.click(within(screen.getByRole('group', { name: '種類' })).getByRole('button', { name: '開管' }));
    press('前と後');
    expect([row('種類'), row('長さ'), row(T.compare.louder)]).toEqual([['弦', '開管'], ['0.65 m', '0.39 m'], ['弦は力、管は音圧なので、比べられません']]);
    expect(names()).not.toContain('張力');
  });
});

describe('英語（UI-10）', () => {
  it('組み替えと、前と後にも、日本語が残らない', () => {
    show();
    choose('beats');
    press('English');
    const texts = (): string => [...document.querySelectorAll('[aria-label], [title], [aria-valuetext]')].filter((each) => each.getAttribute('lang') !== 'ja').flatMap((each) => ['aria-label', 'title', 'aria-valuetext'].map((name) => each.getAttribute(name) ?? '')).join('') + document.body.textContent;
    press('Rebuild');
    enter('Tension 2', '90');
    write('Length', '9');
    expect(screen.getByText('Enter a number from 0.2 to 1.5')).toBeTruthy();
    expect(texts()).not.toMatch(/[ぁ-んァ-ヶ一-龠。、]/);
    press('Before and after');
    expect(screen.getByRole('table')).toBeTruthy();
    expect(texts()).not.toMatch(/[ぁ-んァ-ヶ一-龠。、]/);
    frame();
  });
});
