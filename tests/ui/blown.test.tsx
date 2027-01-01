import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { breathOf, harmonicsOf, peakOf, pressureOf, soundingOf, stateAt, steadyOf, tickAt } from '../../src/engine';
import { noteOf } from '../../src/explain';
import { SAMPLES } from '../../src/samples';
import { FIRST_LOOK, type Look } from '../../src/share/look';
import { TEXTS } from '../../src/text';
import { fixed, hertz, joulesPerSecond, letterOf, signed, significant } from '../../src/text/format';
import { type PlayerHandle, usePlayer } from '../../src/ui/hooks/use-player';
import { breathValuesOf } from '../../src/ui/model/jet';
import type { Side } from '../../src/ui/model/rebuild';
import { type Source, sourceOf } from '../../src/ui/model/source';
import { BarsFigure } from '../../src/ui/panels/BarsFigure';
import { fitting } from '../../src/ui/panels/chart';
import { ControlPanel } from '../../src/ui/panels/ControlPanel';
import { FigurePanel, MiniFigures } from '../../src/ui/panels/Figures';
import { MetersPanel } from '../../src/ui/panels/MetersPanel';
import { ValuesPanel } from '../../src/ui/panels/ValuesPanel';
import { blown, instrument, type Json, stateOf } from '../helpers';
import { button, choose, figure, hear, isPressed, large, meter, meters, note, orders, parts, pass, press, region, show, slide, slider, tick } from './page';
import { setCalm } from './setup';

// 吹く管の図・計測・値・つまみ（UI-08・09・11〜14・19・20。設計書 7.8）。図の大きさは、測れないときの 480×360。並びと、本当の大きさは、本物のブラウザーで確かめる（付録 C.23）。

const make = (pressure: number, changes: Json = {}): Source => sourceOf(instrument([blown(pressure, changes)]));
const WEAK = sourceOf(SAMPLES['blow-open-1']);
const STRONG = sourceOf(SAMPLES['blow-open-strong-1']);
const TAPPED = sourceOf(SAMPLES['open-pipe-1']);
const SILENT = make(40);
/** 17 倍音で鳴る（P56） */
const HIGH = make(1200, { left: 'closed', length: 1.2, decay: null });
const soundOf = ({ run }: Source) => steadyOf(run)!.sound!;
const at = ({ run }: Source, seconds: number): number => tickAt(run, seconds);

interface Shown {
  readonly before?: Source;
  readonly after: Source;
  readonly side?: Side;
  readonly tick?: number;
  readonly look?: Partial<Look>;
  readonly text?: (typeof TEXTS)['ja'];
}
let handle: PlayerHandle;
/** 2 つの定義を直に渡して、操作・図・計測・値の欄を出す */
function showPair({ before, after, side = 'after', tick: first = 0, look = {}, text = TEXTS.ja }: Shown): void {
  cleanup();
  const Pair = () => {
    handle = usePlayer(() => after, (player) => player.open(after, before ?? null, { side, tick: first }));
    const all = { ...FIRST_LOOK, ...look };
    return (
      <>
        <ControlPanel {...handle} onRestart={() => {}} text={text} />
        <FigurePanel handle={handle} look={all} onLook={() => {}} text={text} />
        <MiniFigures handle={handle} look={all} text={text} />
        <MetersPanel player={handle.player} text={text} />
        <ValuesPanel handle={handle} tab={all.tab} onTab={() => {}} drafts={{ draftOf: () => undefined, write: () => {}, clear: () => {} }} text={text} />
      </>
    );
  };
  render(<Pair />);
}
const seek = (to: number): void => act(() => handle.act((player) => player.seek(to)));
/** 図の中の字 */
const words = (name: string): string[] => parts(name).map(({ textContent }) => textContent);
/** 表か組の、名前から引いた値 */
const rows = (): Map<string, string[]> => new Map([...document.querySelectorAll('.compare tr')].map((row) => [row.querySelector('th')!.textContent, [...row.querySelectorAll('td')].map(({ textContent }) => textContent)]));
const readings = (): Map<string, string> => new Map([...document.querySelectorAll('.readings > div')].map((row) => [row.querySelector('dt')!.textContent, row.querySelector('dd')!.textContent]));
const nameOf = (pitch: number): string => `${letterOf(noteOf(pitch))} ${signed(noteOf(pitch).cents, 0)} セント`;

describe('息の図（UI-19）', () => {
  it('吹く管にだけ描く。「息: 中へ N%」は、その時刻の計算に使った値', () => {
    showPair({ after: TAPPED, tick: 100 });
    expect([parts('breath').length, parts('nozzle').length, parts('edge').length]).toEqual([0, 0, 0]);
    showPair({ after: STRONG, tick: at(STRONG, 1.5) });
    expect([parts('breath').length, parts('breath-body').length, parts('nozzle').length, parts('edge').length]).toEqual([1, 1, 1, 1]);
    // エッジは、息の出口の真ん中から、ずれの 0.1 mm だけ、管の中（左）へ寄る。口の 4 mm が断面の高さなので、その 40 分の 1
    const [nozzle, edge] = ['nozzle', 'edge'].map((name) => parts(name)[0]!.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number)) as [number[], number[]];
    const middle = (nozzle[2]! + nozzle[6]!) / 2;
    const tall = edge[1]! + 1 - nozzle[3]!;
    expect(middle - edge[0]!).toBeCloseTo(tall / 40, 1);
    expect(middle - edge[0]!).toBeGreaterThan(0.5);
    const seen = new Set<string>();
    for (const more of [0, 7, 15, 22, 30, 41]) {
      const now = at(STRONG, 1.5) + more;
      seek(now);
      const { inward } = breathOf(stateOf(STRONG.run, now))!;
      expect(words('inward')).toEqual([`息: 中へ ${fixed(inward * 100, 0)}%`]);
      seen.add(words('inward')[0]!);
    }
    expect(seen.size).toBeGreaterThan(3);
  });
  it('吹き始める前は、曲がっていない点線。吹き終わりの後は、息が無い。管の波は残る', () => {
    showPair({ after: STRONG });
    expect([parts('breath-to-come').length, parts('breath').length, parts('inward').length]).toEqual([1, 0, 0]);
    expect(parts('breath-to-come')[0]!.hasAttribute('stroke-dasharray')).toBe(true);
    expect(new Set(parts('breath-to-come')[0]!.getAttribute('d')!.slice(1).split('L').map((point) => point.split(' ')[0])).size).toBe(1); // まっすぐ
    seek(STRONG.run.blowEnd! - 1);
    expect([parts('breath-to-come').length, parts('breath').length, parts('inward').length]).toEqual([0, 1, 1]);
    expect(parts('breath')[0]!.hasAttribute('stroke-dasharray')).toBe(false);
    seek(STRONG.run.blowEnd!);
    expect([parts('breath').length, parts('breath-body').length, parts('inward').length]).toEqual([0, 0, 0]);
    expect(Math.max(...pressureOf(stateOf(STRONG.run, STRONG.run.blowEnd!), 0)!.total)).toBeGreaterThan(10);
    expect(large().querySelectorAll('[data-line]').length).toBeGreaterThan(0);
  });
  it('1x で動いている間は、数を書かず、動いた範囲を帯で描く。動きを減らす設定では、線も動かさない', async () => {
    show();
    choose('blow');
    press('弦と管');
    press('▶ 吹く');
    await hear();
    pass(40);
    expect([parts('breath-range').length, parts('breath').length, parts('breath-body').length, parts('inward').length]).toEqual([1, 1, 0, 0]);
    expect(note()).toContain('息は管より大きく描いています。');
    act(() => setCalm(true));
    pass(2);
    expect([parts('breath-range').length, parts('breath').length]).toEqual([1, 0]);
    expect(note()).toContain('息は、管より大きく描いています。');
    act(() => setCalm(false));
  });
  it('小さい図では、出口とエッジと数を省き、息だけを描く', () => {
    showPair({ after: STRONG, tick: at(STRONG, 1.5), look: { figure: 'bars' } });
    const mini = figure(TEXTS.ja.body.names.open);
    expect(['breath', 'breath-body', 'nozzle', 'edge', 'inward'].map((name) => mini.querySelectorAll(`[data-part="${name}"]`).length)).toEqual([1, 1, 0, 0, 0]);
  });
  it('音圧の目盛りは、強さに合わせて変わる。2 つの側で違えば、図の下に書く。同じなら書かない', () => {
    showPair({ before: WEAK, after: STRONG, tick: 100 });
    expect(words('bound')).toEqual(['+600 Pa', '−600 Pa']);
    expect(note()).toContain('音圧の目盛りは、前が ±300 Pa、後が ±600 Pa なので、同じ色でも同じ音圧とは限りません。');
    showPair({ before: WEAK, after: STRONG, side: 'before', tick: 100 });
    expect(words('bound')).toEqual(['+300 Pa', '−300 Pa']);
    expect(note()).toContain('前が ±300 Pa、後が ±600 Pa');
    for (const pair of [{ after: STRONG }, { before: TAPPED, after: sourceOf(SAMPLES['closed-pipe-1']) }, { before: sourceOf(SAMPLES['string-1']), after: STRONG }]) {
      showPair({ ...pair, tick: 100 });
      expect(note()).not.toContain('音圧の目盛りは');
    }
  });
});

describe('吹いた音の、倍音の棒（UI-08、P52・P56・UI-20）', () => {
  const look = { figure: 'bars' } as const;
  it('吹いている間は「続いているときの値」。後は「いまの波の成分」。鳴る倍音は残り、無い倍音は「ほぼ 0」（TST-02）', () => {
    showPair({ after: STRONG, tick: 10, look });
    const filled = (): string[] => [...large().querySelectorAll('[data-bar]')].map((bar) => bar.closest('[data-harmonic]')!.getAttribute('data-harmonic')!);
    const [now, silent] = ['いまの波の成分です。', '棒の無い所は、−50 dB より小さい倍音です。'];
    expect([words('tag'), filled().slice(0, 4), words('silent').length, note()]).toEqual([['続いているときの値'], ['2', '4', '6', '8'], 6, `続いているときの値です。 ${silent}`]);
    seek(STRONG.run.blowEnd! + 100);
    expect([words('tag'), filled().slice(0, 2), note()]).toEqual([[], ['2', '4'], `${now} この先は、高い倍音ほど早く減ります。 ${silent}`]);
  });
  it('たたく管との比べ: 片方だけ、または両方が「いま」でなければ、どちらの側の、いつの値かを書く', () => {
    showPair({ before: TAPPED, after: WEAK, tick: 5, look });
    expect(words('tag')).toEqual(['塗った棒: 続いているときの値、枠線: たたき終わりの値']);
    expect(note()).toContain('塗った棒は、続いているときの値です。 枠線は、たたき終わりの波の成分です。');
    seek(at(WEAK, 0.05));
    expect(words('tag')).toEqual(['塗った棒: 続いているときの値']);
    expect(note()).toBe('枠線は、前（基音 440.0 Hz）同じ番号でも、吹いている間は、高さが少し違います。 どちらも、いちばん強い倍音が 0 dB です。音の大きさの差は出ません。 塗った棒は、続いているときの値です。 枠線は、いまの波の成分で、高い倍音ほど早く減ります。 棒や枠線の無い所は、−50 dB より小さい倍音です。');
    showPair({ before: TAPPED, after: WEAK, side: 'before', tick: at(TAPPED, 0.05), look });
    expect(words('tag')).toEqual(['枠線: 続いているときの値']);
    expect(note()).toContain(`枠線は、後（高さ ${hertz(soundOf(WEAK).pitch)}、管の 1 倍音）`);
    showPair({ before: TAPPED, after: WEAK, tick: 5, look, text: TEXTS.en });
    expect([...document.querySelectorAll('[data-part=tag]')].map(({ textContent }) => textContent)).toEqual(['Bars: while the tone lasts, Outlines: as the tap ends']);
    // 狭ければ短く、それでも入らなければ、見ている側だけにする
    const full = '塗った棒: 続いているときの値、枠線: たたき終わりの値', short = '棒: 続く音、枠: たたき終わり';
    expect([420, 220, 90].map((room) => fitting([full, short, '棒: 続く音'], 12, room))).toEqual([full, short, '棒: 続く音']);
  });
  it('吹いた管どうし: 同じ「続いているときの値」なら、1 つだけ書く。枠線の側の高さと倍音の番号を書く', () => {
    showPair({ before: WEAK, after: STRONG, tick: at(WEAK, 1), look });
    expect(words('tag')).toEqual(['続いているときの値']);
    expect(note()).toBe(`枠線は、前（高さ ${hertz(soundOf(WEAK).pitch)}、管の 1 倍音）同じ番号でも、吹いている間は、高さが少し違います。 どちらも、いちばん強い倍音が 0 dB です。音の大きさの差は出ません。 続いているときの値です。 棒や枠線の無い所は、−50 dB より小さい倍音です。`);
    // 2 倍音の棒の周波数は、873.6 と 870.4 Hz。管の基音は同じなので、吹き終わると、同じ高さになる（2D-05）
    const [own, its] = [STRONG, WEAK].map((source) => harmonicsOf(stateOf(source.run, at(source, 1))).bodies[0]!.frequencies[0]!) as [number, number];
    expect([hertz(own), hertz(its)]).toEqual(['436.8 Hz', '435.2 Hz']);
    seek(STRONG.run.blowEnd! + 100);
    expect(note()).not.toContain('同じ番号でも');
    showPair({ before: WEAK, after: make(100, { decay: 0.6 }), tick: at(WEAK, 1), look, text: TEXTS.en });
    expect(hertz(soundOf(make(100, { decay: 0.6 })).pitch)).not.toBe(hertz(soundOf(WEAK).pitch));
    expect(document.querySelector('.figure-note')!.textContent).toContain('While a pipe is blown, the same number is at a slightly different pitch.');
    // 基音が違えば、そのことだけを書く
    showPair({ before: WEAK, after: sourceOf(SAMPLES['blow-closed-1']), tick: at(WEAK, 1), look });
    expect([note().includes('基音が違えば、高さは違います。'), note().includes('少し違います')]).toEqual([true, false]);
  });
  it('文字を大きくした狭い窓では、「dB」に重ならないように、短い字にする（付録 C.25）', () => {
    showPair({ before: WEAK, after: STRONG, tick: at(WEAK, 1), look });
    const tagAt = (width: number, rootText: number, text = TEXTS.ja): string | null => {
      const { container, unmount } = render(<BarsFigure handle={handle} size={{ width, height: 400, rootText }} isSmall={false} look={{ ...FIRST_LOOK, ...look }} text={text} />);
      const tag = container.querySelector('[data-part=tag]')!.textContent;
      unmount();
      return tag;
    };
    expect([tagAt(250, 16), tagAt(250, 32), tagAt(480, 32)]).toEqual(['続いているときの値', '続く音', '続いているときの値']);
    expect([tagAt(250, 16, TEXTS.en), tagAt(250, 32, TEXTS.en)]).toEqual(['while the tone lasts', 'lasting']);
  });
  it('鳴らない側は、そう書く。自分の側なら棒が 1 本も無く、相手の側なら枠線が無い。もう一方の棒は残る', () => {
    const bars = (): number => large().querySelectorAll('[data-bar]').length;
    for (const seconds of [0.5, 2.1]) {
      showPair({ after: SILENT, tick: at(SILENT, seconds), look });
      expect([bars(), words('silent').length, words('tag'), note()]).toEqual([0, 12, [], '鳴っていません。']);
      showPair({ before: SILENT, after: STRONG, tick: at(STRONG, seconds), look });
      expect([bars() > 1, parts('outline').length]).toEqual([true, 0]);
      expect(note()).toContain('前は、鳴っていないので、枠線はありません。');
      expect(words('tag')).toEqual(seconds < 2 ? ['続いているときの値'] : []);
      showPair({ before: SILENT, after: STRONG, side: 'before', tick: at(SILENT, seconds), look });
      expect([bars(), parts('outline').length > 1]).toEqual([0, true]);
      expect(note()).toContain('塗った棒の側は、鳴っていません。');
      expect(words('tag')).toEqual(seconds < 2 ? ['枠線: 続いているときの値'] : []);
    }
    showPair({ before: make(30), after: SILENT, tick: 1000, look });
    expect(note()).toBe('前は、鳴っていないので、枠線はありません。 塗った棒の側は、鳴っていません。');
  });
  it('13 倍音以上で鳴れば、12 本とも「ほぼ 0」で、図の外の倍音の番号と高さを書く。枠線の側でも書く', () => {
    const { overtone, pitch } = soundOf(HIGH);
    expect(overtone).toBe(17);
    showPair({ after: HIGH, tick: at(HIGH, 1), look });
    expect([large().querySelectorAll('[data-bar]').length, words('silent').length]).toEqual([0, 12]);
    expect(note()).toContain(`鳴っている 17 倍音（${hertz(pitch, 0)}）は、図の右の外です。`);
    showPair({ before: HIGH, after: STRONG, tick: at(STRONG, 1), look });
    expect(note()).toContain(`前の、鳴っている 17 倍音（${hertz(pitch, 0)}）は、図の右の外です。`);
    expect(large().querySelectorAll('[data-bar]').length).toBeGreaterThan(1);
    showPair({ after: STRONG, tick: 100, look });
    expect(note()).not.toContain('図の右の外');
  });
  it('替わりうる文を、初めから重ねて置くので、吹き終わりで図の高さが変わらない', () => {
    const all = (): string[] => [...large().querySelectorAll('.figure-note p')].map(({ textContent }) => textContent).sort();
    for (const pair of [{ after: STRONG }, { before: TAPPED, after: STRONG }, { before: HIGH, after: WEAK }]) {
      showPair({ ...pair, tick: 100, look });
      const first = all();
      expect(first.length).toBeGreaterThan(1);
      for (const seconds of [1.99, 2.01, 2.5]) {
        seek(at(pair.after, seconds));
        expect(all()).toEqual(first);
      }
    }
  });
});

describe('吹いた音の、計測と値（UI-09・UI-11・UI-14、P48・P52）', () => {
  it('計測: 基音の代わりに、鳴っている高さと、管の何倍音か。吹き終わると、管の倍音に替わる。エネルギーは、いまの波', () => {
    showPair({ after: STRONG, tick: at(STRONG, 1) });
    const { pitch } = soundOf(STRONG);
    expect([meter('高さ（管の 2 倍音）'), meter('音名（A4=440 Hz）'), meter('音の波長')]).toEqual([hertz(pitch), nameOf(pitch), `${fixed(STRONG.run.bodies[0]!.waveSpeed / pitch, 3)} m`]);
    expect(meters()).toContain('高さ・音名・波長・重心は、音が続いているときの値です。');
    expect(meters()).not.toContain('基音');
    const energy = meter('残りのエネルギー');
    seek(STRONG.run.blowEnd! + 10);
    const after = soundingOf(stateOf(STRONG.run, STRONG.run.blowEnd! + 10))!.pitch;
    expect(Math.abs(after - 2 * STRONG.run.bodies[0]!.fundamental)).toBeLessThan(0.5);
    expect([meter('高さ（管の 2 倍音）'), after === pitch, meter('残りのエネルギー') === energy]).toEqual([hertz(after), false, false]);
    const shown = [...document.querySelectorAll('.meters-panel p')].filter((each) => each.getAttribute('aria-hidden') !== 'true').map(({ textContent }) => textContent);
    expect(shown).toEqual(['高さ・音名・波長は、いちばん強い、管の倍音の値です。']);
  });
  it('計測: 鳴らなければ「—」。波の速さは残る。弦とたたく管は、いままでどおり', () => {
    for (const seconds of [0.5, 2.2]) {
      showPair({ after: SILENT, tick: at(SILENT, seconds) });
      expect(['高さ', '音名（A4=440 Hz）', '音の波長', 'スペクトルの重心', '波の速さ'].map(meter)).toEqual(['—', '—', '—', '—', '343.2 m/s']);
      expect(meters()).toContain('鳴っていないので、高さはありません。');
    }
    showPair({ after: TAPPED, tick: 1000 });
    expect([meter('基音の周波数'), meter('基音の波長'), document.querySelectorAll('.meters-panel p').length]).toEqual(['440.0 Hz', '0.780 m', 0]);
  });
  it('値の欄: 鳴らない管では、倍音ごとの割合を「—」にする。とても小さい揺れから、倍音を出さない（UI-20）。鳴る管では出る', () => {
    const shares = (): (string | undefined)[] => { const now = readings(); return ['1 倍音', '2 倍音', '8 倍音', '9 倍音から上', '通り抜ける流れ'].map((name) => now.get(name)); };
    showPair({ after: SILENT, tick: at(SILENT, 1) });
    for (const seconds of [1, 2.2]) {
      seek(at(SILENT, seconds));
      for (const written of shares()) expect(written).toMatch(/—$/);
      expect(shares().join()).not.toContain('%');
    }
    showPair({ after: WEAK, tick: at(WEAK, 1) });
    expect(shares()[0]).toMatch(/97\.\d\d%$/);
  });
  it('値の欄: 頭が 0.01 Pa に届かない吹いた音の倍率は、0.01 Pa とみなしたもの（AUD-03、P53）。届けば、実際の頭で決める', () => {
    const gain = (): string => within(region('詳しい値')).getByText('音の倍率（1 Pa あたり）', { selector: 'dt' }).nextElementSibling!.textContent;
    expect([peakOf(SILENT.run) < 0.005, peakOf(WEAK.run) > 0.02]).toEqual([true, true]);
    showPair({ after: SILENT, tick: 320 });
    expect(gain()).toBe(significant(0.5 / 0.01));
    showPair({ after: WEAK, tick: 320 });
    expect(gain()).toBe(significant(0.5 / peakOf(WEAK.run)));
  });
  it('値の欄: 息が足す分と、失う分、速さ、届く時間、周期との比。吹き終わると「—」。たたく管には無い', () => {
    const NAMES = ['息が足す分（1 秒に）', '口の渦で失う分（1 秒に）', '管の中で失う分（1 秒に）', '息の速さ', '息が届く時間', '届く時間 ÷ 音の周期'];
    const first = (): (string | undefined)[] => { const now = readings(); return NAMES.map((name) => now.get(name)); };
    showPair({ after: STRONG, tick: at(STRONG, 1) });
    const { fed, vortex, pipe, speed, delay, share } = breathValuesOf(STRONG.run)!;
    expect(first()).toEqual([...[fed, vortex, pipe].map(joulesPerSecond), `${fixed(speed, 1)} m/s`, `${fixed(delay * 1000, 2)} ミリ秒`, fixed(share!, 2)]);
    expect(region('詳しい値').textContent).toContain('周波数と、息の値は、音が続いているときの値です。');
    // 1 倍音の周波数は、管の基音でも、鳴っている高さでもないので、「基音」と書かない
    expect([readings().has('1 倍音'), readings().has('1 倍音（基音）')]).toEqual([true, false]);
    seek(STRONG.run.blowEnd!);
    expect(first()).toEqual(Array(6).fill('—'));
    expect(region('詳しい値').textContent).not.toContain('続いているときの値です');
    showPair({ after: SILENT, tick: at(SILENT, 2.2) });
    expect(first().map((value) => value === '—')).toEqual([false, false, false, false, false, true]);
    showPair({ after: TAPPED, tick: 1000 });
    expect([first(), readings().has('1 倍音（基音）')]).toEqual([Array(6).fill(undefined), true]);
  });
  it('前と後: 高さは、吹いた側では鳴っている高さと倍音の番号。「この時刻の値」の中に入る', () => {
    const look = { tab: 'compare' } as const;
    showPair({ before: TAPPED, after: STRONG, tick: at(STRONG, 0.1), look });
    const { pitch } = soundOf(STRONG);
    const order = [...rows().keys()];
    expect(order.slice(0, 9)).toEqual(['項目', '種類', '音の頭の大きさ（前を 0 dB とする）', 'この時刻の値', '高さ', '音名（A4=440 Hz）', '音の波長', 'スペクトルの重心', '1 倍音']);
    expect([rows().get('この時刻の値'), rows().get('高さ'), rows().get('音名（A4=440 Hz）')]).toEqual([['', '続いているときの値'], ['440.0 Hz', `${fixed(pitch, 1)} Hz (管の 2 倍音)`], [nameOf(TAPPED.run.bodies[0]!.fundamental), nameOf(pitch)]]);
    const levels = harmonicsOf(stateOf(STRONG.run, 10)).bodies[0]!.levels;
    expect([rows().get('1 倍音')![1], rows().get('2 倍音')![1], rows().get('4 倍音')![1]]).toEqual(['ほぼ 0', `${fixed(levels[1]!, 1)} dB`, `${signed(levels[3]!, 1)} dB`]);
    // たたく管が鳴り終わっても、高さは残る
    seek(at(STRONG, 1.5));
    expect([rows().get('この時刻の値'), rows().get('高さ')![0], rows().get('2 倍音')![0]]).toEqual([['もう鳴り終わっている', '続いているときの値'], '440.0 Hz', '—']);
    // 鳴らない側
    showPair({ before: SILENT, after: WEAK, tick: at(WEAK, 1), look });
    expect([rows().get('この時刻の値'), rows().get('高さ'), rows().get('音の波長')![0], rows().get('1 倍音')]).toEqual([['鳴っていない', '続いているときの値'], ['—', `${fixed(soundOf(WEAK).pitch, 1)} Hz (管の 1 倍音)`], '—', ['ほぼ 0', '0.0 dB']]);
  });
  it('先に鳴り終わった、吹いた側の高さは、鳴り終わりのもの', () => {
    const SHORT = make(500, { decay: 0.2 });
    showPair({ before: SHORT, after: make(500, { decay: 5 }), tick: SHORT.run.end, look: { tab: 'compare' } });
    seek(Math.round(handle.player.source.run.end * 0.9));
    const last = stateAt(SHORT.run, SHORT.run.end);
    if (!last.ok) throw new Error(last.reason);
    expect([rows().get('この時刻の値')![0], rows().get('高さ')![0]]).toEqual(['もう鳴り終わっている', `${fixed(soundingOf(last.state)!.pitch, 1)} Hz (管の 2 倍音)`]);
  });
  it('波形の説明に、3 周期が、管の基音で数えた長さだと書く。たたく管には書かない', () => {
    const line = '3 周期は、管の基音で数えた長さです。';
    showPair({ after: STRONG, look: { figure: 'wave' } });
    expect(note()).toContain(line);
    showPair({ after: STRONG, look: { figure: 'wave', span: 'long' } });
    expect(note()).not.toContain(line);
    showPair({ after: TAPPED, look: { figure: 'wave' } });
    expect(note()).not.toContain(line);
  });
});

describe('吹く強さのつまみと、鳴らし方（UI-12・UI-13、P51・P55）', () => {
  const NAME = '吹く強さ';
  const written = (): string => slider(NAME).getAttribute('aria-valuetext')!;
  const key = (name: string, more: object = {}): boolean => fireEvent.keyDown(slider(NAME), { key: name, ...more });
  const choices = (name: string): string[] => within(screen.getByRole('group', { name })).getAllByRole('button').map((each) => `${each.textContent}${each.getAttribute('aria-pressed') === 'true' ? ' *' : ''}`);

  it('吹く管にだけ出す。長さと左の端も残る。範囲は 20〜1200 Pa', () => {
    show();
    for (const [id, has] of [['string', false], ['open-closed', false], ['blow', true], ['overblow-closed', true]] as const) {
      choose(id);
      expect([id, screen.queryByRole('slider', { name: NAME }) !== null]).toEqual([id, has]);
    }
    expect([slider('長さ') !== null, choices('左の端')]).toEqual([true, ['開', '閉 *']]);
    expect([Number(slider(NAME).min), Number(slider(NAME).max), written()].map((each) => (typeof each === 'number' ? Math.round(Math.exp(each)) : each))).toEqual([20, 1200, '500 Pa']);
  });
  it('キー: 選べる値を 1 つずつ。Page は 10 個ぶん、Home と End は端。ブラウザーの動きは止める。修飾キーと一緒なら、何もしない', () => {
    show();
    choose('blow');
    const seen = ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowLeft', 'PageUp', 'End', 'ArrowRight', 'Home'].map((name) => [key(name), written()]);
    expect(seen).toEqual([[false, '110 Pa'], [false, '120 Pa'], [false, '110 Pa'], [false, '100 Pa'], [false, '99 Pa'], [false, '190 Pa'], [false, '1200 Pa'], [false, '1200 Pa'], [false, '20 Pa']]);
    expect([key('ArrowRight', { altKey: true }), key('ArrowRight', { metaKey: true }), key('Tab'), written()]).toEqual([true, true, true, '20 Pa']);
  });
  it('数の欄で書いた 57.1 Pa は、そのまま残り、次のキーで、選べる値に乗る', () => {
    show();
    choose('blow');
    press('組み替え');
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: NAME });
    fireEvent.change(field, { target: { value: '57.1' } });
    fireEvent.submit(field);
    expect([written(), region('標準と違う値').textContent.includes('57.1 Pa')]).toEqual(['57.1 Pa', true]);
    key('ArrowLeft');
    expect(written()).toBe('57 Pa');
  });
  it('押さえて動かす間は、止まったまま、選べる値に寄る。離すと決まり、動いていたなら、そこから鳴る', async () => {
    show();
    choose('blow');
    press('▶ 吹く');
    await hear();
    pass(10);
    const plays = (): number => orders().filter((order) => order.startsWith('play')).length;
    const before = plays();
    fireEvent.pointerDown(slider(NAME));
    slide(NAME, Math.log(504.9));
    expect([written(), tick()]).toEqual(['500 Pa', 0]);
    slide(NAME, Math.log(371));
    pass(60);
    expect([written(), tick(), plays()]).toEqual(['370 Pa', 0, before]);
    fireEvent.pointerUp(slider(NAME));
    await hear();
    expect([written(), plays(), orders().at(-1)!.endsWith(' 0'), button('⏸ Pause') !== null]).toEqual(['370 Pa', before + 1, true, true]);
  });
  it('離した後に、ブラウザーが同じ場所をもう一度知らせても、値は変わらず、待たずに鳴り始める', async () => {
    show();
    choose('blow');
    press('▶ 吹く');
    await hear();
    fireEvent.pointerDown(slider(NAME));
    slide(NAME, Math.log(263));
    fireEvent.pointerUp(slider(NAME));
    const plays = (): string[] => orders().filter((order) => order.startsWith('play'));
    slide(NAME, Math.log(260) + 1e-9);
    await hear(); // 0.5 秒を待たない
    expect([written(), plays().length]).toEqual(['260 Pa', 2]);
    pass(60);
    expect([written(), plays().length]).toEqual(['260 Pa', 2]);
  });
  it('押さえずに、少しだけ値が変わったとき（読み上げの操作）は、となりへ', () => {
    show();
    choose('blow');
    slide(NAME, Math.log(100) + 0.01);
    expect(written()).toBe('110 Pa');
  });
  it('「鳴らし方」は、管にだけ出す。替えると、長さなどは残り、ボタンと説明が替わる（7.6）', () => {
    show();
    press('組み替え');
    expect(screen.queryByRole('group', { name: '鳴らし方' })).toBeNull();
    choose('open-closed');
    press('組み替え');
    expect(choices('鳴らし方')).toEqual(['たたく *', '吹く']);
    slide('長さ', 0.5);
    press('吹く');
    expect([choices('鳴らし方'), choices('左の端'), slider('長さ').getAttribute('aria-valuetext'), written(), button('▶ 吹く') !== null]).toEqual([['たたく', '吹く *'], ['開', '閉 *'], '0.500 m', '100 Pa', true]);
    key('End');
    press('閉'); // 同じものを選んでも、変わらない
    expect(written()).toBe('1200 Pa');
    press('たたく');
    expect([choices('鳴らし方'), slider('長さ').getAttribute('aria-valuetext'), screen.queryByRole('slider', { name: NAME }), button('▶ たたく') !== null, isPressed('閉')]).toEqual([['たたく *', '吹く'], '0.500 m', null, true, true]);
  });
  it('英語でも、つまみと鳴らし方がある（GEN-05）', () => {
    show();
    choose('blow');
    fireEvent.click(screen.getByRole('button', { name: /EN|English/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Rebuild' }));
    fireEvent.keyDown(screen.getByRole('slider', { name: TEXTS.en.settings.names.blow }), { key: 'End' });
    expect(screen.getByRole('slider', { name: TEXTS.en.settings.names.blow }).getAttribute('aria-valuetext')).toBe('1200 Pa');
    expect(within(screen.getByRole('group', { name: TEXTS.en.settings.how })).getAllByRole('button').map(({ textContent }) => textContent)).toEqual([TEXTS.en.settings.hows.tap, TEXTS.en.settings.hows.blow]);
    expect(document.body.textContent.replace(/[\u3000-\u30ff\u4e00-\u9fff]*（?日本語）?/g, '')).not.toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);
  });
});

describe('狭い窓のための高さ（2B-12）', () => {
  it('「前」と「後」のどちらかが吹く管なら、図の欄を高くする。どちらの側を見ていても同じ', () => {
    show();
    const isTall = (): boolean => document.querySelector('.lead')!.classList.contains('has-breath');
    const seen = (['string', 'open-closed', 'blow', 'overblow-open'] as const).map((id) => { choose(id); return isTall(); });
    expect(seen).toEqual([false, false, true, true]);
    choose('blow'); // 「前」は、たたく管
    press('♪ 前の音');
    expect([button('♪ 前の音').getAttribute('aria-pressed'), isTall()]).toEqual(['true', true]);
  });
});
