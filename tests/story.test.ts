// 解説の文（UI-10、設計書 5.9）。場面と値の選び方は explain.test.ts で確かめる。
import { describe, expect, it } from 'vitest';
import { arrivalsOf, energyOf, harmonicsOf, type InstrumentDefinition, nextMark, pressureOf, renderSound, type Run, shapeOf, type StepUnit } from '../src/engine';
import { explain, type Scene } from '../src/explain';
import { type Language, tellStory, TEXTS } from '../src/text';
import { createPlayer, type Player, type Speed } from '../src/ui/model/player';
import { blown, instrument, type Json, peakOf, pipe, range, runOf, stateOf, string, wire } from './helpers';

const pluck = (at: number): Json => ({ pluck: { at, height: 3 } });
const beats = (tension = 81.753, at = 50): readonly Json[] => [string({ length: 0.325, ...pluck(at) }), string({ length: 0.325, tension, ...pluck(at) })];

function book(...bodies: readonly Json[]) {
  const definition = instrument(bodies) as unknown as InstrumentDefinition;
  const run = runOf(...bodies);
  const tell = (tick: number, language: Language = 'ja', unit: StepUnit = 'eighth', speed: number | null = null) => {
    const story = explain({ definition, run, state: stateOf(run, tick), unit, speed });
    return { scene: story.scene.kind, ...tellStory(story, TEXTS[language]) };
  };
  const tickAt = (seconds: number): number => Math.round(seconds / run.tickSeconds);
  return { run, tell, tickAt, eighth: run.roundTrip / 16, text: (...rest: Parameters<typeof tell>): string => tell(...rest).paragraphs.join('\n') };
}

describe('すべての場面の文（UI-10）', () => {
  const books: [string, readonly Json[]][] = [
    ['標準の弦', [string()]], ['端の近くで弾いた弦', [string(pluck(5))]], ['減らない弦', [string({ decay: null, ...pluck(49.99) })]],
    ['うなり', beats()], ['同じ高さの 2 本', beats(80.65, 23)], ['ほぼ同じ高さの 2 本', beats(80.667, 23)], ['もっと近い 2 本', beats(80.6501)], ['離れた 2 本', beats(20, 23)], ['弾く位置の違う 2 本', [string(), string(pluck(50))]],
    ['開管', [pipe()]], ['閉管', [pipe({ left: 'closed' })]], ['補正を入れた、早く減る長い管', [pipe({ length: 1.5, decay: 0.2, endCorrection: true })]], ['減らない短い閉管', [pipe({ length: 0.2, left: 'closed', decay: null })]],
    ['太いだけの弦', [wire({ stiffness: null })]], ['硬い弦', [wire()]], ['端の近くで弾いた、いちばん曲がりにくい弦', [wire({ diameter: 1.2, length: 0.2, tension: 20, ...pluck(5) })]], ['減らない硬い弦', [wire({ decay: null })]],
    ['吹く開管', [blown()]], ['補正を入れて強く吹く閉管', [blown(500, { left: 'closed', endCorrection: true })]],
  ];
  it.each(books)('%s で、どの場面でも、両方の言語の題と、1 つか 2 つの段落が出る', (_, bodies) => {
    const { run, tell, eighth, tickAt } = book(...bodies);
    const ticks = [0, 1, ...range(1, 37).map((k) => k * eighth), 12 * run.roundTrip, tickAt(0.1), run.end - 1, run.end];
    for (const tick of ticks) {
      for (const [unit, speed] of [['eighth', null], ['tenth', null], ['eighth', 1], ['eighth', 200], ['eighth', 1000]] as const) {
        const [ja, en] = [tell(tick, 'ja', unit, speed), tell(tick, 'en', unit, speed)];
        const at = `${tick} ${unit} ${speed} ${ja.scene}`;
        expect(ja.paragraphs.length, at).toBe(en.paragraphs.length);
        for (const { title, paragraphs } of [ja, en]) {
          expect(paragraphs.length, at).toBeGreaterThan(0);
          expect(paragraphs.length, at).toBeLessThanOrEqual(2);
          for (const written of [title, ...paragraphs]) {
            expect(written, at).not.toMatch(/undefined|null|NaN|Infinity|\[object|=>|^\s|\s$| {2}|。。|\.\./);
            expect(written, at).not.toBe('');
          }
        }
        for (const written of [en.title, ...en.paragraphs]) {
          expect(written, at).not.toMatch(/[ぁ-んァ-ヶ一-龠。、「」（）〜]/);
          expect(written, at).toMatch(/^["“A-Z]/);
        }
        // 段落は「。」か「.」で終わる
        for (const paragraph of ja.paragraphs) expect(paragraph, at).toMatch(/。$/);
        for (const paragraph of en.paragraphs) expect(paragraph, at).toMatch(/\.$/);
        // 同じ数が、両方の言語に、同じだけ出る（往復や回数を、言葉で書いている所を除く）
        const values = (written: string): string[] => (written.match(/−?\+?\d[\d,]*\.\d+/g) ?? []).sort();
        expect(values(en.paragraphs.join(' ')), at).toEqual(values(ja.paragraphs.join(' ')));
      }
    }
  });
});

describe('文の中の数と、計算の値（UI-10）', () => {
  const mm = (metres: number): string => `${metres < 0 ? '−' : '+'}${Math.abs(metres * 1000).toFixed(2)} mm`;
  it('弦の端で返ったとき、着いた波と返った波の値を、着いた順に書く', () => {
    const { run, tell, eighth } = book(string());
    const [first] = arrivalsOf(run, 0, 2 * eighth);
    const { title, paragraphs } = tell(2 * eighth);
    const { backward } = shapeOf(stateOf(run, first!.tick), 0);
    expect(title).toBe('左の端で返りました');
    expect(paragraphs[0]).toBe(`0.28 ミリ秒から 0.57 ミリ秒の間に、帰りの波の山（${mm(backward[0]!)}）が左の端に着き、谷（${mm(-backward[0]!)}）になって返りました。`);
    expect(paragraphs[1]).toContain('固定された端');
    const both = book(string(pluck(50))).tell(4 * eighth);
    expect(both.title).toBe('両方の端で返りました');
    expect(both.paragraphs[0]!.match(/返りました/g)).toHaveLength(2);
  });

  it('管の端では、開いた端で正負が逆、閉じた端で同じと書き、わけを添える（PHY-02）', () => {
    const pascals = (value: number): string => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(1)} Pa`;
    const at = (left: string, k: number) => {
      const { run, tell, eighth } = book(pipe({ left }));
      const [arrival] = arrivalsOf(run, (k - 1) * eighth, k * eighth);
      return { ...tell(k * eighth), arrival: arrival! };
    };
    for (const left of ['open', 'closed']) {
      const right = at(left, 10);
      expect(right.title).toBe('右の端で返りました');
      expect(right.paragraphs[0]).toContain(`音圧が高い、行きの波（${pascals(right.arrival.incoming)}）が開いた右の端に着き、正負が逆（${pascals(-right.arrival.incoming)}）になって返りました。`);
      expect(right.paragraphs[1]).toMatch(/^開いた端は/);
    }
    const [open, closed] = [at('open', 18), at('closed', 18)];
    expect(open.paragraphs[0]).toContain(`音圧が低い、帰りの波（${pascals(open.arrival.incoming)}）が開いた左の端に着き、正負が逆（${pascals(-open.arrival.incoming)}）`);
    expect(open.paragraphs[1]).toMatch(/^開いた端は/);
    expect(closed.paragraphs[0]).toContain(`音圧が低い、帰りの波（${pascals(closed.arrival.incoming)}）が閉じた左の端に着き、同じ正負（${pascals(closed.arrival.incoming)}）のまま返りました`);
    expect(closed.paragraphs[1]).toMatch(/^閉じた端は/);
    expect(at('closed', 18).title).toBe('左の端で返りました');
  });

  it('管の「戻った」は、開管では 1 往復で 1 回、閉管では 2 往復で 1 回。その間は、正負が逆', () => {
    const titles = (left: string, changes: Json = {}): string[] => {
      const { run, tell } = book(pipe({ left, ...changes }));
      const first = nextMark(run, run.tapEnd, 'eighth');
      return range(0, 5).map((trips) => tell(first + trips * run.roundTrip).title);
    };
    expect(titles('open')).toEqual(['ここから数えます', ...range(1, 4).map((n) => `元の形に戻りました（${n} 回め）`)]);
    expect(titles('closed')).toEqual(['ここから数えます', '正負が逆の形になりました', '元の形に戻りました（1 回め）', '正負が逆の形になりました', '元の形に戻りました（2 回め）']);
    expect(titles('closed', { length: 1.5, decay: 0.2 }).slice(1, 3)).toEqual(['正負が逆の向きになりました', '同じ所に戻りました（1 回め）']);
    const { run, text } = book(pipe({ left: 'closed' }));
    const first = nextMark(run, run.tapEnd, 'eighth');
    const height = (tick: number): number => peakOf(pressureOf(stateOf(run, tick), 0)!.total);
    const percent = (trips: number): string => `${((height(first + trips * run.roundTrip) / height(first)) * 100).toFixed(1)}%`;
    expect(text(first + run.roundTrip)).toMatch(new RegExp(`^数え始めから 1 往復して、.*正負が逆の形になりました。減ったぶん、小さく、少し丸くなっています。振れ幅は、数え始めの ${percent(1)} です。.*もう 1 往復かかります。$`));
    expect(text(first + 2 * run.roundTrip)).toMatch(new RegExp(`元の形に戻りました。減ったぶん、.*${percent(2)} です。$`));
    expect(text(first + 16 * run.roundTrip)).not.toContain('元の形');
    expect(text(first)).toContain('（1/8 の Step で 16 回）で正負が逆の形になり、2 往復（32 回）ごとに');
    const steady = book(pipe({ left: 'closed', decay: null }));
    expect([1, 2].map((trips) => steady.text(first + trips * steady.run.roundTrip)).join('')).toMatch(/正負だけが逆の形.*まったく同じ形/);
    expect(steady.text(first)).not.toContain('小さく');
  });

  it('弦の往復の節目で、戻った形と、高さのわけを書く。長く鳴らした後は「元の形」と書かない', () => {
    const { run, tell } = book(string());
    const top = (tick: number): number => peakOf(shapeOf(stateOf(run, tick), 0).total);
    const { title, paragraphs } = tell(3 * run.roundTrip);
    expect(title).toBe('元の形に戻りました（3 回め）');
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]).toContain(`振れ幅は、鳴り始めの ${((top(3 * run.roundTrip) / top(0)) * 100).toFixed(1)}% です。1 往復に 4.55 ミリ秒かかるので、弦は、1 秒に 220.0 回揺れます。`);
    const end = book(string(pluck(5)));
    expect(end.tell(end.run.roundTrip).title).toBe('元の形に戻りました（1 回め）');
    expect(end.tell(20 * end.run.roundTrip)).toMatchObject({ title: '同じ所に戻りました（20 回め）', paragraphs: [expect.stringContaining('だいぶ丸く'), expect.stringContaining('左の端に着き')] });
    expect(book(string({ decay: null })).text(5 * run.roundTrip)).toContain('まったく同じ形に戻りました。減らない設定なので');
    // 管の往復の節目は、たたいた波の先頭
    const closed = book(pipe({ left: 'closed' }));
    expect(closed.tell(closed.run.roundTrip)).toMatchObject({ title: '波の先頭が、左の端に戻りました', paragraphs: [expect.stringMatching(/2\.27 ミリ秒です。.*2 往復（4\.55 ミリ秒）ごとで、1 秒に 220\.0 回/)] });
    expect(closed.tell(3 * closed.run.roundTrip).title).toBe('3 往復しました');
    expect(book(pipe()).text(closed.run.roundTrip)).toContain('1 往復（2.27 ミリ秒）ごとに同じ形をくり返すので、1 秒に 440.0 回');
  });

  it('行きの波は右へ、帰りの波は左へ進むと、両方の言語で書く', () => {
    const { text } = book(string());
    expect(text(27, 'ja')).toMatch(/行きの波の.（[^）]*）が、左の端から 0\.\d{3} m の所を、右へ進んでいます。.*帰りの波の.（[^）]*）が、左の端から 0\.\d{3} m の所を、左へ進んでいます。/);
    expect(text(27, 'en')).toMatch(/going wave[^.]*\([^)]*\) is moving right, 0\.\d{3} m from the left end\..*returning wave[^.]*\([^)]*\) is moving left, 0\.\d{3} m from the left end\./i);
    expect(book(pipe()).text(4 * 14, 'ja')).not.toContain('左へ進んでいます');
  });

  it('0.1 秒ごとの場面で、往復の数・音の大きさ・エネルギーを書く', () => {
    const { run, tell, tickAt } = book(string());
    const tick = tickAt(0.3);
    const energy = energyOf(stateOf(run, tick), 0).total / energyOf(stateOf(run, 0), 0).total;
    expect(tell(tick, 'ja', 'tenth')).toEqual({ scene: 'tenth', title: '66.0 往復しました', paragraphs: [`鳴り始めから 300.00 ミリ秒で、波は 66.0 往復しました。音の大きさは、鳴り始めより 5 dB 小さくなりました。残っているエネルギーは、鳴り始めの ${(energy * 100).toFixed(1)}% です。`] });
    expect(tell(30, 'ja', 'tenth')).toMatchObject({ title: 'まだ、1 往復していません', paragraphs: [expect.stringContaining('まだ、ほとんど変わっていません')] });
    expect(book(pipe()).text(tickAt(0.1), 'ja', 'tenth')).toMatch(/たたき終わりより \d+ dB .*たたき終わりの \d/);
    const steady = book(string({ decay: null })).text(tick, 'ja', 'tenth');
    expect(steady).toContain('減らない設定なので');
    expect(steady).not.toMatch(/dB|音の大きさ/);
  });

  it('うなりでは、足した音の大きさと、強め合いか打ち消し合いかを書く。うなりと呼べない 2 本では書かない（P17）', () => {
    const { tell, tickAt } = book(...beats());
    const at = (seconds: number) => tell(tickAt(seconds), 'ja', 'tenth');
    expect([0.1, 0.5, 0.6, 1].map((seconds) => at(seconds).title)).toEqual(['打ち消し合うほうへ、移っています', '2 本の基音が、打ち消し合っています', '強め合うほうへ、移っています', '2 本の基音が、強め合っています']);
    expect(at(0.1).paragraphs[1]).toContain('2 本の基音のずれは、1 周期の 30% です。');
    expect(at(0.1).paragraphs[1]).toContain('1 秒に 3.0 回');
    expect(at(0.5).paragraphs[0]).toMatch(/2 本を足した音は、鳴り始めより [34]\d dB 小さくなっています。残っているエネルギーは、鳴り始めの 15\.\d% です。/);
    for (const tension of [80.65, 20]) expect(book(...beats(tension)).text(tickAt(0.5), 'ja', 'tenth')).not.toMatch(/dB|うなり|強め合|打ち消し/);
  });

  it('ほぼ同じ高さの 2 本では、うなりが起きないとは書かず、差と、ゆっくりずれていくことを書く（P20、1D-02）', () => {
    const [low, high] = beats(80.667) as [Json, Json];
    const { run, tell, text, tickAt, eighth } = book({ ...low, decay: null }, { ...high, decay: null });
    const [one, other] = run.bodies.map(({ fundamental }) => fundamental) as [number, number];
    const gap = `${(other - one).toFixed(3)} Hz`;
    expect(gap).toBe('0.046 Hz');
    const playing = tell(0, 'ja', 'eighth', 1);
    expect(playing.title).toBe('2 本とも、ほぼ 440.0 Hz の音です');
    expect(playing.paragraphs[0]).toContain(`2 本の高さの差は ${gap} です。`);
    expect(tell(0, 'en', 'eighth', 1).paragraphs[0]).toContain(gap);
    expect(text(16 * eighth)).toContain('2 本目の弦も、ほぼ同じ速さで往復しています。');
    // 減らない設定でも、足した音は、10 秒の間に、ほんとうに小さくなる
    const late = tell(tickAt(9.9), 'ja', 'tenth');
    expect(late.title).toBe('2 本の基音が、打ち消し合っています');
    expect(late.paragraphs[1]).toContain(`2 本の基音のずれは、1 周期の ${Math.round((other - one) * 990)}% です。`);
    expect(late.paragraphs[1]).toContain(`2 本の高さの差は ${gap} なので、ずれは、とてもゆっくり進みます。`);
    const [first, last] = [0, 9.9].map((seconds) => Math.hypot(...renderSound(run, Math.round(seconds * 48_000), 436))) as [number, number];
    expect(late.paragraphs[0]).toContain(`${Math.round(20 * Math.log10(first / last))} dB 小さくなっています`);
    expect(first / last).toBeGreaterThan(3);
    for (const seconds of [0.1, 1, 5, 9.9]) for (const written of [tell(tickAt(seconds), 'ja', 'tenth'), tell(tickAt(seconds), 'ja', 'eighth', 1)]) expect([written.title, ...written.paragraphs].join('')).not.toMatch(/うなりは起きません|1 秒に 0\.0 回|2 本の高さが同じ/);
  });
  it('同じ高さは、ちょうど同じときだけ。0.001 Hz より小さい差は、数で書かない（P20）', () => {
    const now = (tension: number) => book(...beats(tension)).tell(0, 'ja', 'eighth', 1);
    expect([now(80.65).title, now(80.6501).title]).toEqual(['2 本とも 440.0 Hz の音です', '2 本とも、ほぼ 440.0 Hz の音です']);
    expect(now(80.65).paragraphs[0]).toContain('2 本の高さが同じなので、うなりは起きません。');
    expect(now(80.6501).paragraphs[0]).toContain('2 本の高さの差は 0.001 Hz 未満 です。');
    const { text, eighth } = book(...beats(80.65));
    expect(text(16 * eighth)).toContain('2 本目の弦も、同じ速さで往復しています。');
  });

  it('1x では、高さと音名と、そのわけを書く。理想の計算であることも書く（UI-09）', () => {
    const now = (...bodies: readonly Json[]) => book(...bodies).tell(0, 'ja', 'eighth', 1);
    expect(now(string()).title).toBe('220.0 Hz、A3 の音です');
    expect(now(string({ tension: 82 })).title).toMatch(/^221\.\d Hz、A3 に近い音です$/);
    expect(now(...beats()).title).toBe('1 秒に 3.0 回、うなる音です');
    expect(now(...beats(80.65)).title).toBe('2 本とも 440.0 Hz の音です');
    expect(now(...beats(20)).title).toBe('440.0 Hz と 219.1 Hz の、2 つの音です');
    expect(now(...beats(20)).paragraphs[0]).toMatch(/220\.9 Hz.*うなりではなく/);
    expect(now(string()).paragraphs[0]).toMatch(/1 往復（4\.55 ミリ秒）.*1 秒に 220\.0 回.*理想の弦/);
    expect(now(pipe()).paragraphs[0]).toMatch(/1 往復（2\.27 ミリ秒）.*1 秒に 440\.0 回.*理想の管.*少し低く/);
    expect(now(pipe({ left: 'closed' })).paragraphs[0]).toMatch(/2 往復（4\.55 ミリ秒）.*1 秒に 220\.0 回.*ちょうど 1 オクターブ低い/);
    // 補正を入れると、ちょうど 1 オクターブにはならず、「少し低くなる」も、もう入っている（PHY-11）
    const corrected = now(pipe({ left: 'closed', endCorrection: true })).paragraphs[0]!;
    expect(corrected).toContain('開口端補正');
    expect(corrected).not.toMatch(/オクターブ|少し低く/);
  });

  it('弱い倍音のわけ 4 つと、鳴っている倍音を、一緒に書く（TST-02）', () => {
    const overtones = (body: Json, seconds = 0): string => { const { tell, tickAt } = book(body); return tell(tickAt(seconds), 'ja', 'eighth', 1).paragraphs[1]!; };
    expect(overtones(string())).toBe('1〜12 倍音が、どれも鳴っています。高い倍音ほど早く減るので、音は、だんだん柔らかくなります。');
    expect(overtones(pipe({ left: 'closed' }))).toMatch(/^鳴っているのは、1・3・5・7・9・11 倍音です。.*2・4・6・8・10・12 倍音は、この管にはありません。/);
    expect(overtones(string(pluck(50)))).toMatch(/^鳴っているのは、1・3・5・7・9・11 倍音です。2・4・6・8・10・12 倍音は、鳴りません。弾いた 50% の所が、その倍音の節/);
    expect(overtones(string(pluck(49.99)))).toMatch(/2・4・6・8・10・12 倍音は、初めから、ほぼ 0 です。弾いた 49\.99% の所が、その倍音の節（動かない所）に近い/);
    expect(overtones(pipe({ length: 0.2 }))).toMatch(/^鳴っているのは、1〜6・8〜12 倍音です。.*7 倍音は、初めから、ほぼ 0 です。たたいた波に/);
    const later = overtones(string(), 2);
    expect(later).toMatch(/^鳴っているのは、1〜4 倍音です。5〜12 倍音は、鳴っている間に減って、ほぼ 0 になりました。高い倍音ほど、早く減ります。$/);
    expect(overtones(string({ decay: null }))).toContain('減らない設定なので');
    const { run } = book(pipe());
    const levels = harmonicsOf(stateOf(run, run.tapEnd)).bodies[0]!.levels;
    expect(overtones(pipe())).toContain(`いま、いちばん強いのは 4 倍音で、基音は、それより ${(levels[3]! - levels[0]!).toFixed(0)} dB 小さい音です。`);
  });

  it('鳴り始めは、三角と 2 つの波。管では、まだ波が無いこと。鳴り終わりは、止めたわけ', () => {
    const { run, tell } = book(string());
    const { forward, total } = shapeOf(stateOf(run, 0), 0);
    expect([peakOf(total) * 1000, peakOf(forward) * 1000]).toEqual([expect.closeTo(3, 1), expect.closeTo(1.5, 1)]);
    expect(tell(0)).toMatchObject({ title: '弦を、三角に引っぱった所です', paragraphs: [expect.stringMatching(/左の端から 23% の所を、3 mm .*高さ 1\.5 mm の、行きの波と帰りの波の足し算.*理想の弦/), expect.stringContaining('「▶ 弾く」')] });
    expect(book(...beats()).tell(0)).toMatchObject({ title: '2 本の弦を、三角に引っぱった所です', paragraphs: [expect.stringMatching(/^どちらも、左の端から 50% /), expect.anything()] });
    expect(book(string(), string(pluck(50))).text(0)).toMatch(/^1 本目の弦では、左の端から 23% .*2 本目の弦では、左の端から 50% /);
    expect(book(pipe()).tell(0)).toMatchObject({ paragraphs: [expect.stringMatching(/^左の開いた端から、頭が 100 Pa の圧力の波を、0\.50 ミリ秒かけて.*まだ波がありません/), expect.stringContaining('「▶ たたく」')] });
    expect(book(pipe({ left: 'closed' })).text(0)).toMatch(/^左の閉じた端から/);
    expect(tell(run.end)).toMatchObject({ title: '鳴り終わりです', paragraphs: [expect.stringMatching(/60 dB 小さく.*4\.00 秒で、波は 880\.0 往復/), expect.stringMatching(/^残っているのは、1〜3 倍音です。.*ほぼ 0 になりました/)] });
    const steady = book(string({ decay: null }));
    expect(steady.text(steady.run.end)).toMatch(/減らない設定で.*10\.00 秒で.*\n1〜12 倍音が、どれも残っています。$/);
  });

  it('硬い弦の鳴り始めは、三角と書かず、丸いわけと、曲げにくさを入れた計算であることを書く。太いだけの弦は、いままでの文（設計書 8.8）', () => {
    const NEXT = ['「Step ▶」で、波の進みを少しずつ追えます。「▶ 弾く」で動き続け、速さが 1x なら、音が出ます。', '“Step ▶” follows the waves bit by bit. “▶ Pluck” keeps them moving, and you hear the sound at 1x.'];
    const stiff = book(wire());
    expect(stiff.tell(0)).toEqual({ scene: 'pulled', title: '弦を引っぱった所です', paragraphs: ['左の端から 23% の所を、3 mm 引っぱりました。曲げにくい弦なので、引っぱった所は、とがらずに、丸くなります。この形は、高さが半分の、行きの波と帰りの波の足し算です。放すと、行きの波は右へ、帰りの波は左へ進みます。曲げにくさを入れた弦の計算です。', NEXT[0]] });
    expect(stiff.tell(0, 'en')).toEqual({ scene: 'pulled', title: 'The string is pulled', paragraphs: ['The string is pulled by 3 mm at a point 23% from the left end. It resists bending, so it is round where it is pulled, not pointed. This shape is the sum of a going wave and a returning wave, each half as high. When you let go, the going wave moves right and the returning wave moves left. This string resists bending.', NEXT[1]] });
    // 丸い: 引っぱった所の、両側の傾きの変わり方が、1 マスに集まらない。半分の高さの、同じ形の 2 つの波
    const bendOf = (...bodies: readonly Json[]): number => {
      const { total, forward, backward } = shapeOf(stateOf(runOf(...bodies), 0), 0);
      forward.forEach((value, i) => expect([value / 0.003, backward[i]! / 0.003]).toEqual([expect.closeTo(total[i]! / 0.006, 9), expect.closeTo(total[i]! / 0.006, 9)]));
      const turns = [...total].slice(1, -1).map((value, i) => total[i]! - 2 * value + total[i + 2]!);
      return Math.max(...turns.map(Math.abs)) / turns.reduce((sum, turn) => sum + Math.abs(turn), 0);
    };
    expect(bendOf(wire())).toBeLessThan(bendOf(wire({ stiffness: null })) / 5);
    for (const language of ['ja', 'en'] as const) {
      const thick = book(wire({ stiffness: null })).tell(0, language);
      expect(thick).toEqual(book(string()).tell(0, language));
      expect(thick.paragraphs[0]).toContain(TEXTS[language].story.playing.idealString);
      // どこを弾いた硬い弦でも、三角とも、高さの数とも書かない。端の近くでは、いちばん高い所が 3 mm を越えるため
      const far = book(wire({ diameter: 1.2, length: 0.2, tension: 20, ...pluck(5) })).tell(0, language);
      expect(`${far.title} ${far.paragraphs[0]}`).not.toMatch(/三角|triangle|1\.5 mm|理想|ideal/);
    }
    expect(peakOf(shapeOf(stateOf(runOf(wire({ diameter: 1.2, length: 0.2, tension: 20, ...pluck(5) })), 0), 0).total)).toBeGreaterThan(0.007);
  });
  it('吹く管の鳴り始めは、吹く強さと長さ、管の計算の理想。強さは、書いたとおりの数で、丸めない（要件 8.3、設計書 7.9）', () => {
    const at = (pressure: number, changes: Json = {}, language: Language = 'ja') => book(blown(pressure, changes)).tell(0, language);
    const { title, paragraphs } = at(100);
    expect(title).toBe('管の右の端を、吹き始める所です');
    expect(paragraphs[0]).toContain('100 Pa');
    expect(paragraphs[0]).toContain('2 秒');
    expect(paragraphs[1]).toMatch(/「Step ▶」.*「▶ 吹く」/);
    expect(at(512.3456, { left: 'closed' }).paragraphs[0]).toContain('512.3456 Pa');
    expect(at(1200, {}, 'en').paragraphs.join(' ')).toMatch(/1200 Pa.*2 s.*“▶ Blow”/);
    // 補正を入れると、理想の文だけが替わる
    const [plain, corrected] = [at(100).paragraphs[0]!, at(100, { endCorrection: true }).paragraphs[0]!];
    const tapped = [{}, { endCorrection: true }].map((changes) => book(pipe(changes)).tell(0).paragraphs[0]!);
    expect(plain).not.toBe(corrected);
    const tail = (one: string, other: string): string => [...one].reverse().join('').slice(0, [...one].reverse().findIndex((letter, i) => letter !== [...other].reverse()[i]));
    expect([plain, corrected].map((text, i) => tail(text, tapped[i]!).length > 20)).toEqual([true, true]);
  });

  it('遅い速さでは、何往復めかと、端での返り方。文は、往復の節目を越えたときだけ変わる', () => {
    for (const [body, ends] of [[string(), '両端は固定'], [pipe(), '両端が開いている'], [pipe({ left: 'closed' }), '閉じた左の端では、同じ正負']] as const) {
      const { run, tell } = book(body);
      const slow = (tick: number): string => JSON.stringify(tell(tick, 'ja', 'eighth', 200));
      expect(tell(5, 'ja', 'eighth', 200).paragraphs[1]).toContain(ends);
      for (const trips of [0, 1, 2]) {
        const first = slow(trips * run.roundTrip);
        for (const tick of range(1, 9, Math.floor(run.roundTrip / 10))) expect(slow(trips * run.roundTrip + tick)).toBe(first);
        expect(slow((trips + 1) * run.roundTrip - 1)).toBe(first);
        expect(first).toContain(`"${trips + 1} 往復めです"`);
      }
    }
    expect(book(string()).text(0, 'ja', 'eighth', 200)).toContain('1 往復に 4.55 ミリ秒かかります。いまは 1/200x の速さなので、0.91 秒で 1 往復して見えます。');
    expect(book(string()).text(0, 'en', 'eighth', 1000)).toContain('At 1/1000x you see it take 4.55 s.');
  });

  it('弦が 2 本なら、何本目のことかを、変わったときだけ書く。1 本なら書かない', () => {
    const { tell, run } = book(...beats());
    const [travelling, triangle] = [tell(run.roundTrip / 2), tell(run.roundTrip)];
    for (const order of ['1 本目の弦では', '2 本目の弦では']) expect(travelling.paragraphs[0]!.split(order)).toHaveLength(2);
    expect(travelling.paragraphs[1]).toContain('2 本目の弦の両方の端');
    expect(triangle.title).toBe('1 本目の弦が、元の形に戻りました（1 回め）');
    expect(triangle.paragraphs[0]).toMatch(/2 本目の弦は、1 往復に 2\.26 ミリ秒かかる/);
    const single = book(string());
    for (const tick of range(0, 40, 27)) expect(single.text(tick)).not.toContain('本目');
  });
});

describe('いつ見ても同じ文（UI-10）', () => {
  /** 時計を手で進める再生 */
  function playerOf(definition: InstrumentDefinition, run: Run) {
    let clock = 0;
    let since = 0;
    let from = 0;
    const now = (): number => (clock - since) / 1000 + from;
    const player = createPlayer({ definition, run, base: 'string-1' }, { now: () => clock, sounder: { play: (_, tick) => { since = clock; from = tick * run.tickSeconds; }, stop: now, place: now } });
    const pass = (milliseconds: number): void => { clock += milliseconds; player.advance(); };
    return { player, pass };
  }
  const tell = ({ source, state, unit, motion, speed }: Player): string => JSON.stringify(tellStory(explain({ ...source, state, unit, speed: motion === 'move' ? speed : null }), TEXTS.ja));
  it.each([['弦', [string()]], ['閉管', [pipe({ left: 'closed' })]], ['うなり', beats()]] as const)('%s で、Step・Step Back・スライダー・遅い動きのどれで着いても、同じ文になる', (_, bodies) => {
    const definition = instrument(bodies) as unknown as InstrumentDefinition;
    const run = runOf(...bodies);
    const eighth = run.roundTrip / 16;
    for (const k of [1, 2, 4, 9, 16, 18, 20]) {
      const tick = k * eighth;
      const { player, pass } = playerOf(definition, run);
      player.seek(tick);
      const direct = tell(player);
      player.jump('start');
      for (let i = 0; i < k; i += 1) player.step();
      expect(player.motion).toBe('step');
      expect([player.state.tick, tell(player)]).toEqual([tick, direct]); // 途中を見せている間も、着く先の文
      pass(400);
      expect([player.motion, tell(player)]).toEqual(['still', direct]);
      player.step();
      player.stepBack();
      expect(tell(player)).toBe(direct);
      player.jump('start');
      player.setSpeed(1000 satisfies Speed);
      player.resume();
      pass(tick * run.tickSeconds * 1e6);
      expect(tell(player)).not.toBe(direct);
      player.pause();
      expect([player.state.tick, tell(player)]).toEqual([tick, direct]);
    }
  });
});

it('場面の種類は、すべて、どれかのテストで文にしている', () => {
  const kinds: Record<Scene['kind'], true> = { playing: true, slow: true, end: true, pulled: true, tap: true, blow: true, blown: true, silent: true, released: true, growing: true, lap: true, mouth: true, tenth: true, counting: true, counted: true, triangle: true, front: true, bounced: true, travelling: true, turning: true, tapping: true };
  const seen = new Set<string>();
  for (const bodies of [[string()], [pipe({ left: 'closed' })], [pipe({ decay: null, endCorrection: true, length: 0.2, radius: 20 })], [blown()], [blown(40)]]) {
    const { tell, run, eighth } = book(...bodies);
    for (const tick of [0, 5, ...(run.blowEnd === null ? [] : [run.blowEnd]), ...range(1, 24).map((k) => k * eighth), 133, run.end]) for (const [unit, speed] of [['eighth', null], ['tenth', null], ['eighth', 1], ['eighth', 200]] as const) seen.add(tell(tick, 'ja', unit, speed).scene);
  }
  expect([...seen].sort()).toEqual(Object.keys(kinds).sort());
  const turning = book(pipe({ decay: null, endCorrection: true, length: 0.2, radius: 20 }));
  expect(turning.tell(133)).toMatchObject({ title: '右の端で、返るところです', paragraphs: [expect.stringMatching(/^開いた端は/)] });
});
