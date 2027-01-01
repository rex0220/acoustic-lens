// 吹く管の解説の、場面の選び方と、鳴らないとき（UI-10・UI-20、設計書 7.9）。文の中の数は blown-story.test.ts で確かめる。
import { describe, expect, it } from 'vitest';
import { arrivalsOf, type BlownPipeDefinition, type InstrumentDefinition, previousMark, steadyOf, type StepUnit } from '../src/engine';
import { findRemedy, type Remedy, type Scene } from '../src/explain';
import { changesFor } from '../src/explain/remedy';
import { tellRemedy, TEXTS } from '../src/text';
import { book, closed, HIGH, SLOW, ticksOf, UNITS } from './blown-book';
import { blown, instrument, type Json, runOf } from './helpers';

const search = (definition: InstrumentDefinition): Remedy => {
  const found = findRemedy(definition);
  for (;;) {
    const { done, value } = found.next();
    if (done) return value;
  }
};

describe('場面の選び方（UI-10、7.9）', () => {
  /** 設計書 7.9 の表を、上から順に書いたもの */
  const wanted = ({ run, blowEnd, eighth }: ReturnType<typeof book>, isSilent: boolean, tick: number, unit: StepUnit, speed: number | null): Scene['kind'] => {
    const hasArrived = (): boolean => arrivalsOf(run, previousMark(run, tick, 'eighth'), tick).length > 0;
    if (speed === 1) return isSilent ? 'silent' : 'blown';
    if (speed !== null) return 'slow';
    if (tick === 0) return 'blow';
    if (isSilent) return 'silent';
    if (tick === run.end) return 'end';
    if (tick === blowEnd) return 'released';
    if (unit === 'tenth') return tick < blowEnd ? 'growing' : 'tenth';
    if (tick < blowEnd) return Number.isInteger(tick / run.roundTrip) ? 'lap' : hasArrived() ? 'bounced' : 'mouth';
    const first = (Math.floor(blowEnd / eighth) + 1) * eighth;
    if (tick >= first && Number.isInteger((tick - first) / run.roundTrip)) return tick === first ? 'counting' : 'counted';
    if (Number.isInteger(tick / run.roundTrip)) return 'front';
    return hasArrived() ? 'bounced' : 'travelling';
  };
  const ALWAYS = ['blown', 'slow', 'blow', 'end', 'released', 'growing', 'tenth', 'lap', 'bounced', 'mouth', 'counting', 'counted', 'front', 'travelling'];
  it.each([
    ['開管', blown(100), ALWAYS], ['強く吹く開管', blown(500), ALWAYS], ['閉管', closed(100), ALWAYS], ['強く吹く閉管', closed(500), ALWAYS], ['減らない開管', blown(100, { decay: null }), ALWAYS],
    ['育たない開管', blown(40), ['silent', 'slow', 'blow']], ['育つのが遅い開管', blown(57), ['silent', 'slow', 'blow']],
  ])('%s で、表の、上から初めに当てはまったものになる', (_, body, kinds) => {
    const made = book(body);
    const isSilent = steadyOf(made.run)!.sound === null;
    const seen = new Set<string>();
    for (const tick of ticksOf(made)) {
      for (const [unit, speed] of UNITS) {
        const { scene } = made.at(tick, unit, speed);
        expect(scene.kind, `${tick} ${unit} ${speed}`).toBe(wanted(made, isSilent, tick, unit, speed));
        seen.add(scene.kind);
      }
    }
    // 頭がちょうど端にある刻み（turning）は、目盛りのとなりで、たまに出る
    seen.delete('turning');
    expect([...seen].sort()).toEqual([...kinds].sort());
  });
});

describe('どの場面でも、両方の言語の文が出る（UI-10）', () => {
  it.each([['開管', blown()], ['補正を入れて強く吹く開管', blown(500, { endCorrection: true })], ['強く吹く閉管', closed(1200)], ['15 倍音で鳴る閉管', HIGH], ['育ちきらない開管', SLOW], ['減らない閉管', closed(300, { decay: null })], ['育たない閉管', closed(20)], ['育つのが遅い開管', blown(57)]])('%s', (_, body) => {
    const made = book(body);
    const values = (written: string): string[] => (written.match(/−?\+?\d[\d,]*\.\d+/g) ?? []).sort();
    for (const tick of ticksOf(made).filter((_, i) => i % 3 === 0 || i > 260)) {
      for (const [unit, speed] of UNITS) {
        const [ja, en] = [made.tell(tick, unit, speed, 'ja'), made.tell(tick, unit, speed, 'en')];
        const at = `${tick} ${unit} ${speed} ${ja.title}`;
        expect([1, 2], at).toContain(ja.paragraphs.length);
        expect(en.paragraphs.length, at).toBe(ja.paragraphs.length);
        for (const written of [ja.title, en.title, ...ja.paragraphs, ...en.paragraphs]) expect(written, at).not.toMatch(/undefined|null|NaN|Infinity|\[object|=>|^\s|\s$| {2}|。。|\.\.|^$/);
        for (const written of [en.title, ...en.paragraphs]) expect(written, at).not.toMatch(/[ぁ-んァ-ヶ一-龠。、「」（）〜]/);
        for (const paragraph of ja.paragraphs) expect(paragraph, at).toMatch(/。$/);
        for (const paragraph of en.paragraphs) expect(paragraph, at).toMatch(/^["“A-Z].*\.$/);
        expect(values(en.paragraphs.join(' ')), at).toEqual(values(ja.paragraphs.join(' ')));
      }
    }
  });
});

describe('鳴らないとき（UI-20、P58、2B-08）', () => {
  const SILENT = { losing: [blown(40), closed(20, { decay: 0.2 }), blown(20, { length: 0.2, decay: null }), blown(1200, { length: 1.5, decay: 0.2 })], late: [blown(57)] };
  it('高さも、鳴っている倍音も、吹き始める前から鳴り終わりまで、どの速さでも書かない', () => {
    for (const body of [...SILENT.losing, ...SILENT.late]) {
      const made = book(body);
      expect(steadyOf(made.run)!.sound).toBeNull();
      for (const tick of ticksOf(made)) {
        for (const [unit, speed] of UNITS) {
          for (const language of ['ja', 'en'] as const) expect(made.text(tick, unit, speed, language), `${tick} ${unit} ${speed}`).not.toMatch(/Hz|\d 倍音|[Hh]armonics? \d|釣り合|balance/);
        }
      }
    }
  });
  it('40 Pa（育たない）と 57 Pa（育つが、2 秒では足りない）で、わけが違う', () => {
    const [weak, late] = [book(blown(40)), book(blown(57))].map((made) => made.tell(made.when(1)));
    expect(weak!.title).toBe('吹いても、鳴りません');
    expect(weak!.paragraphs[0]).toContain('息が足す分より、失われる分（口の渦と、管の中）のほうが多い');
    expect(late!.title).toBe('育つのが遅くて、鳴りません');
    expect(late!.paragraphs[0]).toMatch(/^息が足す分のほうが多いので.*吹いている 2 秒では、鳴っているとみなす大きさに届きません。まだ小さな音なので、高さも倍音も、出していません。$/);
    expect(weak!.paragraphs[0]).toMatch(/小さな揺れが育ちません。音が無いので、高さも倍音も、まだありません。$/);
    expect(late!.paragraphs.join()).not.toContain('音が無い'); // かすかに聴こえることがある（P61）
    // わけが、計算の値と合う
    for (const body of SILENT.losing) expect(steadyOf(runOf(body))!.isGaining).toBe(false);
    const { isGaining, fed, lost } = steadyOf(runOf(blown(57)))!;
    expect(isGaining).toBe(true);
    expect(fed).toBeGreaterThan(lost.vortex + lost.pipe);
  });
  it('わけは、息が足す分と失われる分の大小のとおり。ゆっくり育つものも、逆には書かない（2D-01）', () => {
    for (const [pressure, isGaining, why] of [[54.4, false, 'losing'], [54.5, true, 'late']] as const) {
      const { run, tell } = book(blown(pressure));
      const { trend, fed, lost, ...rest } = steadyOf(run)!;
      expect([trend, rest.sound, rest.isGaining, fed > lost.vortex + lost.pipe]).toEqual(['steady', null, isGaining, isGaining]); // 0.2 秒前との比では、分けられない
      expect(tell(1000).title).toBe(TEXTS.ja.story.blown.silent.titles[why]);
      for (const language of ['ja', 'en'] as const) expect(tell(1000, 'eighth', null, language).title).toBe(TEXTS[language].story.blown.silent.titles[why]);
    }
  });
  /** 鳴らない組み合わせ。強さ、長さ、減り方の、どれかだけでは鳴らないものも入れる */
  const combinations = [0.2, 1.5].flatMap((length) => [0.2, 0.5].flatMap((decay) => [50, 400, 1200].flatMap((pressure) => ['open', 'closed'].map((left) => blown(pressure, { left, length, decay })))));
  it('案内した変え方で、1 つだけ変えると、書いた倍音で実際に鳴る', () => {
    const keys = new Set<string>();
    let silent = 0;
    for (const body of combinations) {
      if (steadyOf(runOf(body))!.sound !== null) continue;
      silent += 1;
      const remedy = search(instrument([body]) as unknown as InstrumentDefinition);
      const at = JSON.stringify(body);
      if (remedy.change === null) throw new Error(`見つからない: ${at}`);
      const { change: { key, value }, number } = remedy;
      const next = key === 'blow' ? { ...body, blow: { ...(body.blow as object), pressure: value } } : { ...body, [key]: value };
      expect(steadyOf(runOf(next))!.sound?.overtone, at).toBe(number);
      // 強く、短く、長く続く向きにだけ、変える
      const now = body as unknown as BlownPipeDefinition;
      expect(key === 'blow' ? value > now.blow.pressure : key === 'length' ? value < now.length : value > now.decay!, at).toBe(true);
      expect(tellRemedy(remedy, TEXTS.ja)).toContain(`、${number} 倍音で鳴ります。`);
      keys.add(key);
    }
    expect([...keys].sort()).toEqual(['blow', 'decay', 'length']);
    expect(silent).toBeGreaterThan(8); // もっと広い範囲（997 とおり）は、prototypes/phase2/story-sweep.mjs で見た（付録 C.24）
  });
  it('試す順は、強さ、長さ、減り方。いまより強く、短く、長く続くものだけを、近いほうから試す', () => {
    const tried = (pressure: number, changes: Json = {}): string[] => changesFor(blown(pressure, changes) as unknown as BlownPipeDefinition).map(({ key, value }) => `${key} ${value}`);
    expect(tried(40, { length: 1.5, decay: 0.2 })).toEqual(['blow 100', 'blow 300', 'blow 1200', 'length 0.39', 'decay 2', 'decay 10']);
    expect(tried(200, { length: 0.39, decay: 2 })).toEqual(['blow 300', 'blow 1200', 'decay 10']);
    expect(tried(300, { length: 0.2, decay: 10 })).toEqual(['blow 1200']);
    expect(tried(1200, { length: 0.4, decay: null })).toEqual(['length 0.39']);
    expect(tried(1200, { length: 0.2, decay: null })).toEqual([]);
  });
  it('変え方の文。見つからなければ、標準の値に戻すと書く', () => {
    const tell = (remedy: Remedy): string[] => (['ja', 'en'] as const).map((language) => tellRemedy(remedy, TEXTS[language]));
    expect(tell({ change: { key: 'blow', value: 300 }, number: 2 })).toEqual(['吹く強さを 300 Pa にすると、2 倍音で鳴ります。', 'With the blow pressure at 300 Pa, it sounds at harmonic 2.']);
    expect(tell({ change: { key: 'length', value: 0.39 }, number: 1 })[0]).toBe('長さを 0.39 m に縮めると、1 倍音で鳴ります。');
    expect(tell({ change: { key: 'decay', value: 10 }, number: 3 })[0]).toBe('減り方を 10 秒に延ばすと、3 倍音で鳴ります。');
    expect(tell({ change: null })[0]).toBe('標準の値に戻すと、鳴ります。');
  });
  it('1 つ試すごとに止まるので、途中でやめられる', () => {
    const definition = instrument([blown(100, { length: 1.5, decay: 0.2 })]) as unknown as InstrumentDefinition;
    const found = findRemedy(definition);
    expect(found.next()).toEqual({ done: false, value: null });
  });
});
