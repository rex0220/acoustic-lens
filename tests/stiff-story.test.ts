// 硬い弦の解説（UI-10・TST-08、P67・P76、設計書 8.8・8.10）。鳴り始めの文は story.test.ts で確かめる。
import { describe, expect, it } from 'vitest';
import { energyOf, harmonicsOf, shapeOf } from '../src/engine';
import { returnedOf } from '../src/explain/compare';
import { exampleIn } from '../src/explain/stiff';
import { type Language, tellStory, TEXTS } from '../src/text';
import { centsText, letterOf, ratioText } from '../src/text/format';
import { book, UNITS } from './blown-book';
import { combine, type Json, peakOf, range, pipe, stateOf, string, wire } from './helpers';

const LANGUAGES: readonly Language[] = ['ja', 'en'];
const pluck = (at: number): Json => ({ pluck: { at, height: 3 } });
/** 範囲の端の、いちばん曲がりにくい弦と、1 倍音が 20 Hz より低い弦 */
const HARDEST = wire({ diameter: 1.2, length: 0.2, tension: 20, ...pluck(5) });
const LOWEST = wire({ diameter: 1.2, length: 1.5, tension: 20 });

/** n 倍音の高さ（Hz）。PHY-17 の式を、ここに書き直したもの */
function pitchOf(json: Json, n: number): number {
  const [length, tension, diameter] = [json.length as number, json.tension as number, json.diameter as number];
  const bend = json.stiffness === null ? 0 : (Math.PI ** 3 * 207e9 * (diameter / 1000) ** 4) / (64 * tension * length ** 2);
  return (n / (2 * length)) * Math.sqrt(tension / (0.986e-3 * (diameter / 0.4) ** 2)) * Math.sqrt(1 + bend * n * n);
}
const centsOf = (json: Json, n: number): number => 1200 * Math.log2(pitchOf(json, n) / (n * pitchOf(json, 1)));
const ratioOf = (json: Json, n: number): number => pitchOf(json, n) / (n * pitchOf(json, 1));
const totalOf = ({ run }: ReturnType<typeof book>, tick: number): Float64Array => shapeOf(stateOf(run, tick), 0).total;
/** 鳴り始めの形と比べた、大きさをそろえた違いと、振れ幅の割合 */
function changeOf(told: ReturnType<typeof book>, tick: number) {
  const [first, now] = [totalOf(told, 0), totalOf(told, tick)];
  const [one, other] = [peakOf(first), peakOf(now)];
  return { difference: Math.max(...Array.from(first, (value, i) => Math.abs(value / one - now[i]! / other))), share: other / one };
}

describe('硬い弦の場面と、書く値（UI-10、設計書 8.8）', () => {
  it('例に出すのは、聴こえている 2 倍音から上の中で、8 倍音にいちばん近いもの。同じ近さなら小さいほう。無ければ出さない', () => {
    const levels = (...heard: readonly number[]): number[] => range(1, 12).map((n) => (heard.includes(n) ? -49.9 : -50.1));
    expect([[1, 2, 8, 9], [1, 7, 9], [1, 6, 9, 10], [1, 2, 11], [1, 2, 3], [1, 12], [1], []].map((heard) => exampleIn(levels(...heard)))).toEqual([8, 7, 9, 11, 3, 12, null, null]);
  });
  it('弾いた所が節のとき、節に近いとき、減って消えた後。例の倍音は、どれも「鳴っている」に入り、ずれと速さは式と合う（TST-02）', () => {
    const seen = ([
      [wire(), 0, 8], [wire(pluck(50)), 0, 7], [wire(pluck(12.5)), 0, 7], [wire(pluck(12.499)), 0, 7], [wire(), 1, 6], [wire(pluck(50)), 1, 5], [wire({ decay: null }), 3, 8], [HARDEST, 0, 8], [wire({ diameter: 0.4 }), 0, 8],
    ] as const).map(([json, seconds, number]) => {
      const { sceneAt, when } = book(json);
      const { example, overtones: { voices: [voice] } } = sceneAt('playing', when(seconds), 'eighth', 1);
      expect(example).toEqual({ number, cents: expect.closeTo(centsOf(json, number), 6), ratio: expect.closeTo(ratioOf(json, number), 9) });
      expect(voice.sounding).toContain(number);
      // 8 倍音を選ばなかったのは、消えているときだけ
      expect(voice.sounding.includes(8)).toBe(number === 8);
      return voice.weak.find(({ numbers }) => numbers.includes(8))?.reason;
    });
    expect(seen).toEqual([undefined, 'node', 'node', 'near', 'faded', 'node', undefined, undefined, undefined]);
  });
  it('範囲の端のどの硬い弦でも、鳴り始めから鳴り終わりまで、例に出せる倍音が残っている', () => {
    for (const changes of combine({ diameter: [0.4, 1.2], length: [0.2, 1.5], tension: [20, 150], decay: [1, 10] })) for (const at of [5, 23, 100 / 3, 50]) {
      const { run, sceneAt } = book(wire({ ...changes, ...pluck(at) }));
      for (const share of [0, 0.5, 0.999]) expect(sceneAt('playing', Math.round(share * run.end), 'eighth', 1).example, `${JSON.stringify(changes)} ${at} ${share}`).not.toBeNull();
    }
  });
  it('硬くない弦と管には、例を出さない。「硬い弦か」は、どの場面でも同じ', () => {
    for (const [json, isStiff] of [[wire(), true], [wire({ diameter: 0.4 }), true], [wire({ stiffness: null }), false], [string(), false], [pipe(), false]] as const) {
      const { run, at, sceneAt } = book(json);
      for (const [unit, speed] of UNITS) for (const tick of [0, 27, run.roundTrip / 16, run.roundTrip, run.end]) expect(at(tick, unit, speed).isStiff).toBe(isStiff);
      expect(sceneAt('playing', 0, 'eighth', 1).example !== null).toBe(isStiff);
      if (json.type === 'string') expect(sceneAt('triangle', run.roundTrip).example !== null).toBe(isStiff);
    }
  });

  it('往復の節目では、「減らない」でも、形の違いを測る。20% を境に、「似ている」と「だいぶ違う」に分ける', () => {
    const kinds = new Set<string>();
    for (const json of [wire(), wire({ decay: null }), wire({ diameter: 0.4, decay: null }), HARDEST]) {
      const told = book(json);
      for (const trips of [1, 2, 5, 7, 8, 12, 20, 40]) {
        const { returned, isFading } = told.sceneAt('triangle', trips * told.run.roundTrip);
        const { difference, share } = changeOf(told, trips * told.run.roundTrip);
        expect(returned.kind, `${JSON.stringify(json)} ${trips} ${difference}`).toBe(difference <= 0.2 ? 'near' : 'changed');
        expect(returned.share).toBeCloseTo(share, 12);
        expect(isFading).toBe(json.decay !== null);
        kinds.add(`${json.decay} ${returned.kind}`);
      }
    }
    expect([...kinds].sort()).toEqual(['4 changed', '4 near', 'null changed', 'null near']);
    // 太いだけの弦は、いままでどおり、減らなければ「まったく同じ」
    const thick = book(wire({ stiffness: null, decay: null }));
    expect(thick.sceneAt('triangle', 3 * thick.run.roundTrip).returned.kind).toBe('exact');
    expect(changeOf(thick, 3 * thick.run.roundTrip).difference).toBeLessThan(1e-9);
    expect(returnedOf(new Float64Array([0, 1, 0]), new Float64Array([0, 1, 0]), { isExact: false }).kind).toBe('near');
  });
  it('途中では、山と谷の場所と向きだけを持ち、次に着く端と時間を持たない', () => {
    for (const json of [wire(), wire({ decay: null }), HARDEST]) {
      const { run, at } = book(json);
      let count = 0;
      for (const tick of range(1, 80, 37)) {
        const { scene } = at(tick);
        if (scene.kind !== 'travelling') continue;
        count += 1;
        expect(scene.next).toBeNull();
        const shape = shapeOf(stateOf(run, tick), 0);
        for (const { way, value, place } of scene.heads) {
          const wave = way === 'right' ? shape.forward : shape.backward;
          expect(value).toBe(value > 0 ? Math.max(...wave) : Math.min(...wave));
          expect(shape.positions[wave.indexOf(value)]).toBe(place);
        }
      }
      expect(count).toBeGreaterThan(10);
    }
  });
  it('1 倍音が 20 Hz より低いかは、硬さの有る無しによらず、高さで決まる。境目の両側（P76）', () => {
    for (const stiffness of [207, null]) {
      const lows = [1.17, 1.18, 1.19, 1.2].map((length) => {
        const json = wire({ diameter: 1.2, tension: 20, length, stiffness });
        const { isLow } = book(json).sceneAt('playing', 0, 'eighth', 1);
        expect(isLow, `${length}`).toBe(pitchOf(json, 1) < 20);
        return isLow;
      });
      expect(new Set(lows).size).toBe(2);
    }
    for (const json of [string({ length: 1.5, tension: 20 }), pipe({ length: 1.5, left: 'closed', temperature: -10 })]) expect(book(json).sceneAt('playing', 0, 'eighth', 1).isLow).toBe(false);
  });
});

describe('硬い弦の文（UI-10、設計書 8.8）', () => {
  /** 両方の言語の、題と段落を、丸ごと比べる */
  const check = (json: Json, [tick, unit, speed]: readonly [number, ('eighth' | 'tenth')?, (number | null)?], wanted: Record<Language, readonly string[]>): void => {
    const { tell } = book(json);
    for (const language of LANGUAGES) {
      const { title, paragraphs } = tell(tick, unit, speed, language);
      expect([title, ...paragraphs]).toEqual(wanted[language]);
    }
  };
  const ALL = { ja: '1〜12 倍音が、どれも鳴っています。高い倍音ほど早く減るので、音は、だんだん柔らかくなります。', en: 'Harmonics 1–12 are all sounding. Higher harmonics fade faster, so the sound grows softer in color.' };

  it('1x では、1 倍音の波の往復と、整数倍からのずれを書く。時間がたつと、例の倍音が替わる', () => {
    const first = pitchOf(wire(), 1).toFixed(1);
    expect(first).toBe('88.1');
    const [eight, six] = [8, 6].map((n) => centsOf(wire(), n).toFixed(0));
    expect([eight, six]).toEqual(['147', '85']);
    check(wire(), [0, 'eighth', 1], {
      ja: [`${first} Hz、F2 に近い音です`, `1 倍音の波は、1 秒に ${first} 回往復します。これが、音の高さです。細かい波ほど速いので、8 倍音は、ちょうど 8 倍より ${eight} セント高くなります。曲げにくさを入れた弦の計算です。`, ALL.ja],
      en: [`This is ${first} Hz, close to the note F2`, `The wave of harmonic 1 makes ${first} round trips a second. That is the pitch. Finer waves travel faster, so harmonic 8 is ${eight} cents above exactly 8 times the fundamental. This string resists bending.`, ALL.en],
    });
    const { when } = book(wire());
    check(wire(), [when(1), 'eighth', 1], {
      ja: [`${first} Hz、F2 に近い音です`, `1 倍音の波は、1 秒に ${first} 回往復します。これが、音の高さです。細かい波ほど速いので、6 倍音は、ちょうど 6 倍より ${six} セント高くなります。曲げにくさを入れた弦の計算です。`, '鳴っているのは、1〜6 倍音です。7〜12 倍音は、鳴っている間に減って、ほぼ 0 になりました。高い倍音ほど、早く減ります。'],
      en: [`This is ${first} Hz, close to the note F2`, `The wave of harmonic 1 makes ${first} round trips a second. That is the pitch. Finer waves travel faster, so harmonic 6 is ${six} cents above exactly 6 times the fundamental. This string resists bending.`, 'Harmonics sounding now: 1–6. Faded to about 0 by now: 7–12. Higher harmonics fade faster.'],
    });
  });
  it('1 倍音が 20 Hz より低ければ、ほとんど聴こえないことを書き、「これが、音の高さです」とは書かない（P76）', () => {
    const [first, eight] = [pitchOf(LOWEST, 1).toFixed(1), centsOf(LOWEST, 8).toFixed(0)];
    check(LOWEST, [0, 'eighth', 1], {
      ja: [`${first} Hz、B−1 に近い音です`, `1 倍音の波は、1 秒に ${first} 回往復します。細かい波ほど速いので、8 倍音は、ちょうど 8 倍より ${eight} セント高くなります。1 倍音は低すぎて、ほとんど聴こえません。聴こえるのは、主に、上の倍音です。曲げにくさを入れた弦の計算です。`, ALL.ja],
      en: [`This is ${first} Hz, close to the note B−1`, `The wave of harmonic 1 makes ${first} round trips a second. Finer waves travel faster, so harmonic 8 is ${eight} cents above exactly 8 times the fundamental. Harmonic 1 is so low that you can hardly hear it. What you hear is mostly the higher harmonics. This string resists bending.`, ALL.en],
    });
    const thick = { ...LOWEST, stiffness: null };
    const [count, time] = [pitchOf(thick, 1).toFixed(1), (1000 / pitchOf(thick, 1)).toFixed(2)];
    check(thick, [0, 'eighth', 1], {
      ja: [`${count} Hz、B−1 に近い音です`, `波が 1 往復（${time} ミリ秒）するたびに、弦は同じ形に戻ります。だから、1 秒に ${count} 回揺れます。1 倍音は低すぎて、ほとんど聴こえません。聴こえるのは、主に、上の倍音です。曲げにくさの無い、理想の弦の計算です。`, ALL.ja],
      en: [`This is ${count} Hz, close to the note B−1`, `Each time the waves make one round trip (${time} ms), the string is back in the same shape. So it swings ${count} times a second. Harmonic 1 is so low that you can hardly hear it. What you hear is mostly the higher harmonics. This is an ideal string with no stiffness.`, ALL.en],
    });
  });

  it('往復の節目では、1 倍音の波だけが戻ったこと、形が違うこととそのわけ、先へ行った倍音を書く', () => {
    const [first, time, ratio] = [pitchOf(wire(), 1).toFixed(1), (1000 / pitchOf(wire(), 1)).toFixed(2), ratioOf(wire(), 8).toFixed(2)];
    expect([time, ratio]).toEqual(['11.35', '1.09']);
    const pitch = { ja: `1 倍音は、1 往復に ${time} ミリ秒かかるので、1 秒に ${first} 回揺れます。これが、音の高さです。`, en: `Harmonic 1 takes ${time} ms for one round trip, so it swings ${first} times a second. That is the pitch.` };
    for (const [decay, trips, isNear] of [[4, 1, true], [null, 1, true], [4, 12, false], [null, 12, false]] as const) {
      const json = wire({ decay });
      const told = book(json);
      const tick = trips * told.run.roundTrip;
      const { difference, share } = changeOf(told, tick);
      expect(difference <= 0.2).toBe(isNear);
      // この節目に、端に着いた波は、2 つめの段落に書く。文は、いままでの弦と同じ
      const { bounce } = told.sceneAt('triangle', tick);
      const rest = (language: Language): readonly string[] => told.tell(tick, 'eighth', null, language).paragraphs.slice(1);
      expect(rest('ja')).toHaveLength(bounce === null ? 0 : 1);
      const size = `${(share * 100).toFixed(1)}%`;
      check(json, [tick], {
        ja: [`1 倍音の波が、${trips} 往復しました`, `${isNear ? '形は、初めと似ていますが、同じではありません。' : '形は、初めとは、だいぶ違います。'}${decay === null ? '細かい波ほど速く進むからです。' : '細かい波ほど速く進み、早く減るからです。'}8 倍音の波は、${ratio} 倍の速さなので、もう先へ行っています。弦全体の振れ幅は、鳴り始めの ${size} です。${pitch.ja}`, ...rest('ja')],
        en: [`The wave of harmonic 1 has made ${trips} round ${trips === 1 ? 'trip' : 'trips'}`, `${isNear ? 'The shape is like the first one, but not the same.' : 'The shape is quite different from the first one.'} ${decay === null ? 'That is because finer waves travel faster.' : 'That is because finer waves travel faster and fade sooner.'} The wave of harmonic 8 travels ${ratio} times as fast, so it is already further ahead. The height of the whole shape is ${size} of the first. ${pitch.en}`, ...rest('en')],
      });
    }
  });
  it('途中では、山と谷の場所と向き、形が少しずつ変わること。次に着く端も、時間も書かない', () => {
    const { run, sceneAt } = book(wire());
    const tick = Math.round(run.roundTrip * 0.045);
    const { heads } = sceneAt('travelling', tick);
    expect(heads.map(({ way, value }) => [way, value > 0])).toEqual([['right', true], ['left', true]]);
    const [going, returning] = heads.map(({ value, place }) => ({ height: `+${(value * 1000).toFixed(2)} mm`, place: `${place.toFixed(3)} m` }));
    check(wire(), [tick], {
      ja: ['波は、途中を進んでいます', `行きの波の山（${going!.height}）が、左の端から ${going!.place} の所を、右へ進んでいます。帰りの波の山（${returning!.height}）が、左の端から ${returning!.place} の所を、左へ進んでいます。`, '細かい波が先に進むので、山の形は、少しずつ変わります。'],
      en: ['The waves are on their way', `The crest of the going wave (${going!.height}) is moving right, ${going!.place} from the left end. The crest of the returning wave (${returning!.height}) is moving left, ${returning!.place} from the left end.`, 'The finer waves move ahead, so the shape of the crest changes little by little.'],
    });
  });
  it('遅い速さ・0.1 秒・鳴り終わりでは、往復を 1 倍音の波で数えたことを添える。ほかは、いままでの弦と同じ文', () => {
    const [time, first] = [1 / pitchOf(wire(), 1), pitchOf(wire(), 1)];
    const { run, when } = book(wire());
    check(wire(), [5, 'eighth', 200], {
      ja: ['1 往復めです', `波は、1 往復に ${(time * 1000).toFixed(2)} ミリ秒かかります。いまは 1/200x の速さなので、${(time * 200).toFixed(2)} 秒で 1 往復して見えます。往復は、1 倍音の波で数えています。`, TEXTS.ja.story.slow.ends.string],
      en: ['Round trip 1', `A wave takes ${(time * 1000).toFixed(2)} ms for one round trip. At 1/200x you see it take ${(time * 200).toFixed(2)} s. Round trips are counted on the wave of harmonic 1.`, TEXTS.en.story.slow.ends.string],
    });
    const energyAt = (tick: number): number => energyOf(stateOf(run, tick), 0).total;
    const [trips, energy] = [(0.1 * first).toFixed(1), `${((energyAt(when(0.1)) / energyAt(0)) * 100).toFixed(1)}%`];
    const { level } = book(wire()).sceneAt('tenth', when(0.1), 'tenth');
    check(wire(), [when(0.1), 'tenth'], {
      ja: [`${trips} 往復しました`, `鳴り始めから 100.00 ミリ秒で、波は ${trips} 往復しました。往復は、1 倍音の波で数えています。音の大きさは、鳴り始めより ${(-level!).toFixed(0)} dB 小さくなりました。残っているエネルギーは、鳴り始めの ${energy} です。`],
      en: [`Round trips so far: ${trips}`, `It is 100.00 ms since the start. Round trips made by the wave: ${trips}. Round trips are counted on the wave of harmonic 1. The sound is ${(-level!).toFixed(0)} dB quieter than at the start. The energy left is ${energy} of the start.`],
    });
    const all = (run.end * run.tickSeconds * first).toFixed(1);
    check(wire(), [run.end], {
      ja: ['鳴り終わりです', `基音が 60 dB 小さくなりました。大きさは、初めの 1000 分の 1 です。ここまでの 4.00 秒で、波は ${all} 往復しました。往復は、1 倍音の波で数えています。`, '残っているのは、1〜3 倍音です。4〜12 倍音は、鳴っている間に減って、ほぼ 0 になりました。高い倍音ほど、早く減ります。'],
      en: ['The end of the sound', `The fundamental is down by 60 dB. That is a thousandth of its first size. In these 4.00 s the wave made ${all} round trips. Round trips are counted on the wave of harmonic 1.`, 'Harmonics left: 1–3. Faded to about 0 by now: 4–12. Higher harmonics fade faster.'],
    });
  });
  it('「減らない」の 0.1 秒では、波の大きさが変わらないとは書かない。頭の高さは変わり、倍音の大きさとエネルギーは変わらない', () => {
    const json = wire({ decay: null });
    const told = book(json);
    const { run, when, tell } = told;
    expect(tell(when(0.1), 'tenth').paragraphs[0]).toBe(`鳴り始めから 100.00 ミリ秒で、波は ${(0.1 * pitchOf(json, 1)).toFixed(1)} 往復しました。往復は、1 倍音の波で数えています。減らない設定なので、倍音ごとの大きさも、エネルギーも変わりません。形だけが、少しずつ変わっていきます。`);
    expect(tell(when(0.1), 'tenth', null, 'en').paragraphs[0]).toMatch(/Nothing fades with this setting, so each harmonic keeps its size, and the energy stays the same\. Only the shape changes, little by little\.$/);
    const heads = range(0, 12).map((k) => peakOf(shapeOf(stateOf(run, k * run.roundTrip), 0).forward));
    expect(Math.max(...heads) / Math.min(...heads)).toBeGreaterThan(1.05);
    const [one, other] = [0, when(0.1)].map((tick) => ({ levels: [...harmonicsOf(stateOf(run, tick)).bodies[0]!.levels], energy: energyOf(stateOf(run, tick), 0).total }));
    expect(other!.levels).toEqual(one!.levels.map((level) => expect.closeTo(level, 6)));
    expect(other!.energy / one!.energy).toBeCloseTo(1, 9);
    expect(book(wire({ stiffness: null, decay: null })).text(when(0.1), 'tenth')).toContain(TEXTS.ja.story.tenth.steady);
  });

  it('太いだけの弦は、どの場面でも、いままでの弦の文。硬い弦の文は、1 つも混ざらない', () => {
    for (const decay of [4, null]) {
      const json = wire({ stiffness: null, decay });
      const { run, tell, when } = book(json);
      const [first, time] = [pitchOf(json, 1).toFixed(1), (1000 / pitchOf(json, 1)).toFixed(2)];
      for (const language of LANGUAGES) {
        const { story: t, time: units } = TEXTS[language];
        const moment = `${time} ${units.millisecond}`;
        expect(tell(0, 'eighth', 1, language).paragraphs[0]).toBe([t.playing.why.string(moment, first), t.playing.idealString].join(t.gap));
        const back = tell(run.roundTrip, 'eighth', null, language);
        expect(back.title).toBe(t.returned.title('1'));
        expect(back.paragraphs[0]!.endsWith(t.returned.pitch.string(moment, first))).toBe(true);
        expect(tell(Math.round(run.roundTrip * 0.045), 'eighth', null, language).paragraphs[1]).toMatch(language === 'ja' ? /^次に端に着くのは、約 / : /^The next to reach an end/);
        for (const [unit, speed] of UNITS) for (const tick of [0, 5, when(0.1), run.end]) {
          const { title, paragraphs } = tell(tick, unit, speed, language);
          expect([title, ...paragraphs].join('\n')).not.toMatch(/1 倍音の波|1 倍音は、1 往復|細かい波|曲げにくさを入れた|harmonic 1|[Ff]iner waves|resists bending/);
        }
      }
    }
  });
  it('硬い弦では、どの場面でも、元の形に戻るとも、ちょうど整数倍とも、次に着く時間も書かない', () => {
    const NEVER = { ja: /(元の|同じ)形に戻|三角|理想の|ちょうど整数倍|次に端に着く|まったく同じ|大きさも、エネルギーも変わりません。$/, en: /back in (the same|its first) shape|triangle|ideal|exact multiples|next to reach|exactly the same/ };
    const seen = new Set<string>();
    for (const json of [wire(), wire({ decay: null }), HARDEST, LOWEST, wire({ diameter: 0.4, decay: null, ...pluck(50) })]) {
      const { run, at, when } = book(json);
      const ticks = [0, 1, ...range(1, 20).flatMap((k) => [(k * run.roundTrip) / 16, (k * run.roundTrip) / 16 + 9]), 20 * run.roundTrip, when(0.1), when(1), run.end];
      for (const tick of ticks) for (const [unit, speed] of UNITS) {
        const story = at(tick, unit, speed);
        seen.add(story.scene.kind);
        for (const language of LANGUAGES) {
          const { title, paragraphs } = tellStory(story, TEXTS[language]);
          expect([title, ...paragraphs].join('\n'), `${tick} ${unit} ${speed}`).not.toMatch(NEVER[language]);
        }
      }
    }
    expect([...seen].sort()).toEqual(['bounced', 'end', 'playing', 'pulled', 'slow', 'tenth', 'travelling', 'triangle']);
  });

  it('小さいずれと速さの違いを、0 とも 1 倍とも書かない。負のオクターブは「−」で書く', () => {
    expect([0.0197, 0.41, 2.34, 9.94, 9.96, 84.6, 2284.3].map(centsText)).toEqual(['0.02', '0.4', '2.3', '9.9', '10', '85', '2,284']);
    expect([1.0000114, 1.00024, 1.0024, 1.0885, 1.5, 3.741].map(ratioText)).toEqual(['1.00001', '1.0002', '1.002', '1.09', '1.50', '3.74']);
    // 範囲の中で、いちばんずれない弦の、いちばん小さいずれ
    const least = wire({ diameter: 0.4, length: 1.5, tension: 150 });
    expect(centsText(centsOf(least, 2))).toBe('0.02');
    expect(ratioText(ratioOf(least, 2))).toBe('1.00001');
    expect(letterOf({ step: 11, octave: -1, cents: 0 })).toBe('B−1');
  });
});
