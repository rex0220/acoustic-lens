// 吹く管の解説の、文の中の数と、計算の値（UI-10・UI-19、設計書 7.9）。場面の選び方と、鳴らないときは blown-scenes.test.ts で確かめる。
import { describe, expect, it } from 'vitest';
import { arrivalsOf, breathOf, energyOf, harmonicsOf, nextMark, pressureOf, soundingOf, steadyOf } from '../src/engine';
import { book, closed, HIGH, lapOf, SLOW, ticksOf, UNITS } from './blown-book';
import { blown, type Json, peakOf, range, stateOf } from './helpers';

describe('息が届く時間と、跳ぶわけ（UI-19、PHY-15、2B-07）', () => {
  it('吹いている間は、届く時間が、この音の 1 周期の何倍かを書く。計算に使った値から求める', () => {
    for (const body of [blown(100), closed(100), blown(200)]) {
      const { run, sceneAt, text } = book(body);
      const lap = lapOf(run);
      const { delay } = breathOf(stateOf(run, lap))!;
      const { pitch } = steadyOf(run)!.sound!;
      expect(sceneAt('lap', lap).reach).toEqual({ delay, number: 1, share: delay * pitch, first: delay * pitch });
      const written = `${(delay * 1000).toFixed(2)} ミリ秒`;
      expect(text(lap)).toContain(`息が届く時間は ${written}で、この音の 1 周期の ${(delay * pitch).toFixed(2)} 倍です。`);
      expect(text(lap, 'eighth', 1)).toContain(`この音の 1 周期の ${(delay * pitch).toFixed(2)} 倍です。`);
      expect(text(lap + run.roundTrip / 8 + 1)).toMatch(/口の空気は|右の端|左の端/);
    }
  });
  it('跳んでいれば、1 倍音の周期との比と、鳴っている倍音の周期との比を、並べて書く。閉管では、2 倍音で響かないことも書く', () => {
    const open = book(blown(500));
    expect(open.text(lapOf(open.run))).toContain('息が届く時間は 0.35 ミリ秒で、1 倍音の周期の 0.15 倍、2 倍音の 0.30 倍です。息は、周期の 0.3 倍くらいで着くときに、いちばん強く波を押します。それで、1 倍音より 2 倍音のほうが、強く育ちます。');
    const three = book(closed(500));
    expect(three.text(lapOf(three.run))).toContain('閉じた管は、2 倍音では響かないので、次の 3 倍音が、1 倍音より強く育ちます。');
    const five = book(closed(1200));
    expect(five.text(lapOf(five.run))).toContain('閉じた管は、偶数倍では響かないので、奇数倍の中の 5 倍音が、1 倍音より強く育ちます。');
    for (const { run, text } of [open, three, five]) expect(text(lapOf(run))).not.toContain('短すぎ');
  });
  it('跳んだ音のどれでも、小さな揺れを息が押す強さは、1 倍音より、鳴っている倍音のほうが大きい', () => {
    const sinc = (x: number): number => Math.sin(Math.PI * x) / (Math.PI * x);
    const push = (x: number): number => x * Math.sin(2 * Math.PI * x) * sinc(x) * sinc((2 * x) / 3) * sinc(x / 3);
    const numbers = new Set<number>();
    for (const left of ['open', 'closed']) for (const length of [0.2, 0.39, 0.8, 1.5]) for (const decay of [0.5, null]) for (const pressure of [200, 400, 700, 1200]) {
      const body = blown(pressure, { left, length, decay });
      const { run, sceneAt } = book(body);
      if ((steadyOf(run)!.sound?.overtone ?? 1) === 1) continue;
      const { share, first, number } = sceneAt('lap', lapOf(run)).reach;
      expect(push(share), JSON.stringify(body)).toBeGreaterThan(push(first));
      numbers.add(number);
    }
    expect(numbers.size).toBeGreaterThan(5);
  });
});

describe('吹いている間の場面（UI-19、PHY-14）', () => {
  it('0.1 秒の目盛りで、大きさの割合が、音圧の大きさの割合と合う', () => {
    for (const body of [blown(100), closed(100), blown(300)]) {
      const { run, when, sceneAt } = book(body);
      /** 1 周期の間の、いちばん大きい音圧 */
      const height = (from: number): number => Math.max(...range(0, 32).map((k) => peakOf(pressureOf(stateOf(run, from + Math.round((k * run.roundTrip) / 16)), 0)!.total)));
      const last = height(steadyOf(run)!.tick - 2 * run.roundTrip);
      for (const seconds of [0.3, 0.5, 1.5]) {
        const { share } = sceneAt('growing', when(seconds), 'tenth');
        expect(share / (height(when(seconds)) / last), `${seconds}`).toBeCloseTo(1, 0);
        expect(Math.abs(share - height(when(seconds)) / last)).toBeLessThan(0.1);
      }
    }
  });
  it('9 割に育った後は、足す分と失われる分が釣り合うと、値で書く。その前は書かない', () => {
    const { run, when, sceneAt, text } = book(blown(100));
    const { fed, lost, grownTick } = steadyOf(run)!;
    expect(sceneAt('growing', when(0.2), 'tenth').growth).toBe('rising');
    expect(when(0.2)).toBeLessThan(grownTick!);
    expect(text(when(0.2), 'tenth')).toMatch(/^音が、育つ途中です\n.*続いているときの \d+(\.\d)?% です。/);
    expect(text(when(0.2), 'tenth')).not.toContain('釣り合');
    expect(sceneAt('growing', when(1), 'tenth')).toMatchObject({ growth: 'lasting', fed, vortex: lost.vortex, pipe: lost.pipe });
    expect(text(when(1), 'tenth')).toContain('息が足す分（1 秒に 781 µJ）と、失われる分（口の渦で 561 µJ、管の中で 220 µJ）が、釣り合います');
    expect(fed * 1e6).toBeCloseTo(781, 0);
    // 減らない設定では、失われるのは口の渦だけ
    const forever = book(blown(100, { decay: null }));
    expect(forever.text(forever.when(1), 'tenth')).toMatch(/息が足す分（1 秒に 1\.14 mJ）が、そのまま、口の渦で失われます。.*管の中では失われません。/);
  });
  it('鳴るが、育ち続けている開管（1 m・80 Pa）では、どの場面でも「釣り合っている」と書かない（P58）', () => {
    const made = book(SLOW);
    expect(steadyOf(made.run)).toMatchObject({ trend: 'growing', sound: { overtone: 2 } });
    for (const tick of ticksOf(made).filter((_, i) => i % 5 === 0)) for (const [unit, speed] of UNITS) for (const language of ['ja', 'en'] as const) expect(made.text(tick, unit, speed, language)).not.toMatch(/釣り合|balance/);
    expect(made.text(made.when(1), 'tenth')).toContain('吹いている間には、育ちきりません。');
    expect(made.text(made.when(1), 'eighth', 1)).toContain('音は、まだ育つ途中で、吹き終わるまでには、育ちきりません。');
    expect(made.text(made.blowEnd)).toContain('まだ育っている途中ですが、息を止めました。');
  });
  it('息を弱めている間は、「同じ大きさで続いています」と書かず、弱め始めたときの何 % かを書く（2D-02）', () => {
    for (const body of [blown(100), blown(500), closed(100), SLOW, blown(100, { decay: null })]) {
      const made = book(body);
      const { run, blowEnd, sceneAt, text, tell } = made;
      const { tick } = steadyOf(run)!;
      const held = (at: number): number => energyOf(stateOf(run, at), 0).total;
      // 弱め始める直前までは、いままでのとおり
      expect(sceneAt('growing', tick, 'tenth')).toMatchObject({ growth: body === SLOW ? 'unfinished' : 'lasting', share: 1 });
      for (const at of [tick + 1, Math.round((tick + blowEnd) / 2), blowEnd - 1]) {
        const { growth, share, fade } = sceneAt('growing', at, 'tenth');
        expect([growth, share, fade]).toEqual(['easing', Math.sqrt(held(at) / held(tick)), expect.closeTo(0.02, 4)]);
        const written = Math.abs(share - 1) < 0.03 ? 'いまの大きさは、息を弱め始めたときと、ほぼ同じです。' : `いまの大きさは、息を弱め始めたときの ${Math.round(share * 100)}% です。`;
        expect(tell(at, 'tenth').title).toBe('息を、弱めています');
        expect(text(at, 'tenth')).toContain(written);
        expect(text(at, 'tenth')).toContain('吹き終わりの前の 20 ミリ秒で、息を、だんだん弱めます。');
        expect(text(at, 'tenth')).not.toMatch(/続いて|釣り合|育/);
        expect(text(at, 'tenth', null, 'en')).toMatch(/^The breath is easing off\n.*In the last 20 ms, the breath eases off/s);
      }
      expect(tell(blowEnd, 'tenth').title).toBe('吹き終わりです');
    }
    const strong = book(blown(500));
    expect(strong.sceneAt('growing', strong.blowEnd - 1, 'tenth').share).toBeLessThan(0.9); // 小さくなるものが、確かにある
  });
  it('右の端では、正負が逆になる分と、息が足した分を分けて書く。左の端は、たたく管と同じ', () => {
    const pascals = (value: number): string => `${value < 0 ? '−' : '+'}${Math.abs(value).toPrecision(3)} Pa`;
    for (const [body, left] of [[blown(100), '開いた左の端に着き、正負が逆'], [closed(500), '閉じた左の端に着き、同じ正負']] as const) {
      const { run, sceneAt, at, text, eighth } = book(body);
      const sides = new Set<string>();
      for (const k of range(1, 15)) {
        const tick = lapOf(run) + k * eighth;
        if (at(tick).scene.kind !== 'bounced') continue;
        const { bounce } = sceneAt('bounced', tick);
        expect(bounce.isBlown).toBe(true);
        for (const { end, incoming, outgoing } of bounce.arrivals) {
          sides.add(end);
          if (end === 'left') expect(text(tick)).toContain(left);
          else expect(text(tick)).toContain(`（${pascals(incoming)}）が開いた右の端に着き、正負が逆（${pascals(-incoming)}）になり、息が足した ${pascals(outgoing + incoming)} と合わせて、${pascals(outgoing)} になって返りました`);
        }
      }
      expect([...sides].sort()).toEqual(['left', 'right']);
    }
  });
  it('ほかの所では、口の空気が動く向きと速さ、遅れて着いた息が中へ向いている割合を書く', () => {
    const { run, at, text, eighth, tell } = book(blown(100));
    const ways = new Set<number>();
    for (const k of range(1, 15)) {
      const tick = lapOf(run) + k * eighth;
      if (at(tick).scene.kind !== 'mouth') continue;
      const { flow, inward } = breathOf(stateOf(run, tick))!;
      ways.add(Math.sign(flow));
      expect(tell(tick).title).toBe(flow > 0 ? '口の空気は、中へ動いています' : '口の空気は、外へ動いています');
      expect(text(tick)).toContain(`管の${flow > 0 ? '中' : '外'}へ動いています。いま着いている息は、${Math.round(inward * 100)}% が管の中へ、残りが外へ向いています。`);
      if (Math.abs(flow) >= 0.1) expect(text(tick)).toContain(`${Math.abs(flow).toPrecision(3)} m/s`);
    }
    expect([...ways].sort()).toEqual([-1, 1]);
  });
  it('1x では、鳴っている高さと、管の何倍音か。育つ途中、続いている間、吹き終わりの後で、文が替わる', () => {
    const { run, when, tell } = book(blown(500));
    const { pitch } = steadyOf(run)!.sound!;
    const told = [0.05, 1, 2.1].map((seconds) => tell(when(seconds), 'eighth', 1));
    expect(told.map(({ title }) => title)).toEqual([`${pitch.toFixed(1)} Hz、A5 に近い音です`, `${pitch.toFixed(1)} Hz、A5 に近い音です`, '880.1 Hz、A5 の音です']);
    expect(told.map(({ paragraphs }) => paragraphs[0]!.split('。')[0])).toEqual(['音は、まだ育つ途中です', '息が足す分と、失われる分が釣り合って、同じ大きさで続いています', '吹き終わって、息が足す分は、もうありません']);
    expect(told[1]!.paragraphs[0]).toContain('管の 2 倍音（880.1 Hz）に近い高さです。');
    expect(told.map(({ paragraphs }) => paragraphs[1]!.includes('続いているときの値'))).toEqual([true, false, false]);
  });
});

describe('吹き終わりと、その後（UI-10）', () => {
  it('ちょうどの所では、高さが、管の倍音に戻ると書く。減らない設定では、小さくならない', () => {
    const { run, blowEnd, text } = book(blown(100));
    const [before, after] = [steadyOf(run)!.sound!.pitch, soundingOf(stateOf(run, blowEnd))!.pitch];
    expect(text(blowEnd)).toBe(`吹き終わりです\n息を止めました。息が足す分が無くなったので、ここからは、減り方のとおりに小さくなります。基音なら、0.50 秒で 60 dB です。\n高さは、吹いている間の ${before.toFixed(1)} Hz から、管の 1 倍音の ${after.toFixed(1)} Hz に戻ります。`);
    expect(after).toBe(run.bodies[0]!.fundamental);
    const forever = book(blown(100, { decay: null }));
    expect(forever.text(forever.blowEnd)).toContain('ここからも、同じ大きさで続きます。');
  });
  it('0.1 秒の目盛りでは、吹き終わりから数えて、吹き終わりと比べる', () => {
    const { run, blowEnd, when, sceneAt, text } = book(blown(100));
    const tick = when(2.1);
    const scene = sceneAt('tenth', tick, 'tenth');
    expect(scene.time).toBeCloseTo((tick - blowEnd) * run.tickSeconds, 9);
    expect(scene.trips).toBeCloseTo((tick - blowEnd) / run.roundTrip, 9);
    expect(scene.energy).toBeCloseTo(energyOf(stateOf(run, tick), 0).total / energyOf(stateOf(run, blowEnd), 0).total, 12);
    expect(text(tick, 'tenth')).toMatch(/吹き終わりから 100\.\d\d ミリ秒で、波は 44\.0 往復しました。音の大きさは、吹き終わりより 12 dB 小さくなりました。残っているエネルギーは、吹き終わりの 6\.\d% です。/);
  });
  it('上の倍音で鳴った管では、1 往復に何回くり返すかで、高さのわけを書く', () => {
    const open = book(blown(500));
    const mark = nextMark(open.run, open.blowEnd, 'round-trip');
    expect(open.text(mark)).toContain('1 往復（2.27 ミリ秒）の間に、同じ形を 2 回くり返すので、1 秒に 880.1 回です。');
    const three = book(closed(500));
    expect(three.text(nextMark(three.run, three.blowEnd, 'round-trip'))).toContain('2 往復（4.55 ミリ秒）の間に、同じ形を 3 回くり返し、1 秒に 660.1 回です。');
    expect(open.text(open.run.end)).toContain('鳴っていた 2 倍音は、それより早く減りました。');
    const one = book(blown(100));
    expect(one.text(one.run.end)).toContain('吹き終わりから 0.50 秒で、基音が 60 dB 小さくなりました。');
  });
  it('途中では、向きごとに、先に着く頭だけを書き、次に着く端と時間が、実際と合う', () => {
    for (const body of [blown(100), blown(500), closed(500), closed(1200), HIGH]) {
      const { run, blowEnd, at, sceneAt } = book(body);
      let seen = 0;
      for (const k of range(1, 40)) {
        const tick = blowEnd + 7 * k;
        if (at(tick).scene.kind !== 'travelling') continue;
        seen += 1;
        const { heads, next: coming } = sceneAt('travelling', tick);
        const next = coming!;
        expect(new Set(heads.map(({ way }) => way)).size).toBe(heads.length);
        const [first] = arrivalsOf(run, tick, tick + 2 * run.roundTrip);
        expect(Math.abs(first!.tick - tick - next.time / run.tickSeconds), `${JSON.stringify(body)} ${k}`).toBeLessThan(3);
        if (next.end !== 'both' && heads.every(({ time }) => time === next.time || time - next.time > 3 * run.tickSeconds)) expect(next.end).toBe(first!.end);
      }
      expect(seen).toBeGreaterThan(5);
    }
  });
});

describe('吹いた音の倍音の段落（UI-10、TST-02）', () => {
  const voiceAt = (body: Json, seconds: number) => {
    const { run, when, sceneAt } = book(body);
    const { overtones: { voices: [voice] } } = sceneAt('blown', when(seconds), 'eighth', 1);
    return { voice, levels: Array.from(harmonicsOf(stateOf(run, when(seconds))).bodies[0]!.levels), weak: Object.fromEntries(voice.weak.map(({ reason, numbers }) => [reason, numbers])) };
  };
  it('強く吹いた開管は、2 倍音の整数倍が残り、ほかが無くなる', () => {
    const { voice, weak } = voiceAt(blown(500), 1);
    expect(voice).toMatchObject({ sounding: [2, 4, 6, 8, 10, 12], driven: [], strongest: null, blown: 2 });
    expect(weak).toEqual({ skipped: [1, 3, 5, 7, 9, 11] });
    // 吹いている間は鳴っていた 12 倍音を、後の文で「吹いている間も、ほぼ 0」と書かない
    const after = voiceAt(blown(500), 2.2);
    expect(after.weak.unblown).toBeUndefined();
    expect(after.weak.faded).toContain(12);
    expect(after.voice.sounding).toContain(2);
  });
  it('吹く閉管の偶数倍は、「無い」と書かず、響かないと書く。息がじかに起こす分が −50 dB より大きければ、分けて書く', () => {
    const strong = voiceAt(closed(500), 1);
    expect(strong.voice).toMatchObject({ sounding: [3, 9], driven: [12] });
    expect(strong.levels[11]).toBeGreaterThan(-50);
    expect(strong.weak).toEqual({ uneven: [1, 2, 4, 5, 6, 7, 8, 10, 11] });
    const { text, when } = book(closed(500));
    expect(text(when(1), 'eighth', 1)).toContain('鳴っているのは、3・9 倍音です。12 倍音は、管では響かず、息が口の空気をじかに揺らす、わずかな音です。1・2・4〜8・10・11 倍音は、ほぼ 0 です。3 倍音の高さでくり返すので、その整数倍だけになり、片方の端が閉じた管は、その中の奇数倍だけで響きます。');
    expect(text(when(1), 'eighth', 1)).not.toContain('この管にはありません');
    // 吹き終わりの後は、管に残った波だけなので、偶数倍は無くなる。3 倍音は残る
    const after = voiceAt(closed(500), 2.1);
    expect(after.voice).toMatchObject({ driven: [] });
    expect(after.voice.sounding).toContain(3);
    const weak = voiceAt(closed(100), 1);
    expect(weak.voice.sounding.slice(0, 4)).toEqual([1, 3, 5, 7]);
    expect(weak.weak.dull).toEqual([2, 4, 6, 8, 10, 12]);
  });
  it('棒に出す 12 本より上で鳴るときも、鳴っている倍音の番号を書く（P56）', () => {
    const { voice } = voiceAt(HIGH, 1);
    expect(voice.sounding).toEqual([15]);
    const { text, when } = book(HIGH);
    expect(text(when(1), 'eighth', 1)).toContain('鳴っているのは、15 倍音です。');
  });
  it('並べた番号は、どれも、棒の値と合う', () => {
    for (const body of [blown(100), blown(300), closed(300), closed(1200, { length: 0.2, decay: 10 }), HIGH]) for (const seconds of [0.1, 1, 2.05]) {
      const { voice, levels } = voiceAt(body, seconds);
      const loud = levels.flatMap((level, i) => (level >= -50 ? [i + 1] : []));
      expect([...voice.sounding, ...voice.driven].filter((number) => number <= 12).sort((a, b) => a - b)).toEqual(loud);
      expect(voice.weak.flatMap(({ numbers }) => numbers).sort((a, b) => a - b)).toEqual(range(1, 12).filter((number) => !loud.includes(number)));
    }
  });
});
