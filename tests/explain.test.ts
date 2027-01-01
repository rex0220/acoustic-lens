// 解説の場面の選び方と、書く値（UI-10、設計書 5.9）。文は story.test.ts で確かめる。
import { describe, expect, it } from 'vitest';
import { arrivalsOf, energyOf, harmonicsOf, type InstrumentDefinition, nextMark, pressureOf, renderSound, type Run, shapeOf, type StepUnit } from '../src/engine';
import { explain, type Scene, type Voiced } from '../src/explain';
import { beatAt, levelAt } from '../src/explain/loudness';
import { SAMPLES } from '../src/samples';
import { blown, instrument, type Json, peakOf, pipe, range, runOf, stateOf, string, wire } from './helpers';

const RATE = 48_000;
type SceneOf<Name extends Scene['kind']> = Extract<Scene, { kind: Name }>;

/** 定義を鳴らし、時刻（刻み）ごとの場面を引けるようにする */
function scenesOf(...bodies: readonly Json[]) {
  const definition = instrument(bodies) as unknown as InstrumentDefinition;
  const run = runOf(...bodies);
  const at = (tick: number, unit: StepUnit = 'eighth', speed: number | null = null) => explain({ definition, run, state: stateOf(run, tick), unit, speed });
  /** 場面の種類を確かめて、中身を返す */
  const sceneAt = <Name extends Scene['kind']>(kind: Name, tick: number, unit?: StepUnit, speed?: number | null): SceneOf<Name> => {
    const { scene } = at(tick, unit, speed);
    if (scene.kind !== kind) throw new Error(`刻み ${tick} の場面は ${kind} でなく ${scene.kind}`);
    return scene as SceneOf<Name>;
  };
  return { run, at, sceneAt, eighth: run.roundTrip / 16 };
}
const pair = (one: Json = {}, other: Json = {}): readonly [Json, Json] => [string({ length: 0.325, pluck: { at: 50, height: 3 }, ...one }), string({ length: 0.325, tension: 81.753, pluck: { at: 50, height: 3 }, ...other })];

describe('場面の選び方（UI-10）', () => {
  /** 設計書 5.9 の表を、上から順に書いたもの */
  const wanted = (run: Run, isPipe: boolean, tick: number, unit: StepUnit, speed: number | null): Scene['kind'] => {
    const eighth = run.roundTrip / 16;
    if (speed === 1) return 'playing';
    if (speed !== null) return 'slow';
    if (tick === run.end) return 'end';
    if (tick === 0) return isPipe ? 'tap' : 'pulled';
    if (unit === 'tenth' && !(isPipe && tick < run.tapEnd)) return 'tenth';
    const first = (Math.floor(run.tapEnd / eighth) + 1) * eighth;
    if (isPipe && tick >= first && Number.isInteger((tick - first) / run.roundTrip)) return tick === first ? 'counting' : 'counted';
    if (Number.isInteger(tick / run.roundTrip)) return isPipe ? 'front' : 'triangle';
    if (arrivalsOf(run, (Math.ceil(tick / eighth) - 1) * eighth, tick).length > 0) return 'bounced';
    return isPipe && tick < run.tapEnd ? 'tapping' : 'travelling';
  };
  const cases: [string, readonly Json[]][] = [
    ['標準の弦', [string()]], ['端の近くで弾いた弦', [string({ pluck: { at: 5, height: 3 } })]], ['2 本の弦', pair()], ['太いだけの弦', [wire({ stiffness: null })]], ['硬い弦', [wire()]],
    ['開管', [pipe()]], ['閉管', [pipe({ left: 'closed' })]], ['短い管', [pipe({ length: 0.2, endCorrection: true })]], ['長い閉管', [pipe({ length: 1.5, left: 'closed' })]],
  ];
  it.each(cases)('%s で、表の、上から初めに当てはまったものになる', (_, bodies) => {
    const { run, at, eighth } = scenesOf(...bodies);
    const isPipe = bodies[0]!.type === 'pipe';
    const seen = new Set<string>();
    const ticks = new Set([0, 1, run.end - 1, run.end, ...range(1, 40).flatMap((k) => [k * eighth - 1, k * eighth, k * eighth + 1]), run.tapEnd - 1, run.tapEnd, run.tapEnd + 1].filter((tick) => tick >= 0));
    for (const tick of ticks) {
      for (const [unit, speed] of [['eighth', null], ['round-trip', null], ['tenth', null], ['eighth', 1], ['tenth', 200], ['round-trip', 1000]] as const) {
        const { scene } = at(tick, unit, speed);
        expect(scene.kind, `${tick} ${unit} ${speed}`).toBe(wanted(run, isPipe, tick, unit, speed));
        seen.add(scene.kind);
      }
    }
    expect([...seen].sort()).toEqual(['playing', 'slow', 'end', 'tenth', 'bounced', 'travelling', ...(isPipe ? ['tap', 'tapping', 'counting', 'counted', 'front'] : ['pulled', 'triangle'])].sort());
  });

  it('「この間」は、1 区間の長さによらず、1 つ前の 1/8 の目盛りから。6 と 7 の場面にも、端に着いた波を付ける', () => {
    const { run, sceneAt, eighth } = scenesOf(string({ pluck: { at: 5, height: 3 } }));
    for (const unit of ['eighth', 'round-trip'] as const) {
      const { bounce } = sceneAt('triangle', run.roundTrip, unit);
      expect(bounce).toEqual({ isBlown: false, from: 15 * eighth * run.tickSeconds, to: run.roundTrip * run.tickSeconds, arrivals: arrivalsOf(run, 15 * eighth, run.roundTrip) });
      expect(bounce!.arrivals).toHaveLength(1);
    }
    // 目盛りの途中でも、1 つ前の目盛りから
    const { bounce } = sceneAt('bounced', eighth - 3);
    expect([bounce.from, bounce.to]).toEqual([0, (eighth - 3) * run.tickSeconds]);
    expect(scenesOf(string()).sceneAt('triangle', 432).bounce).toBeNull();
    // 長い管では、数え始めから 1 往復した所の手前で、波が左の端に着く
    const long = scenesOf(pipe({ length: 1.5 }));
    expect(long.sceneAt('counted', 17 * long.eighth).bounce!.arrivals.map(({ end }) => end)).toEqual(['left']);
  });
});

describe('戻った形（UI-10、1B-02・1B-10・1R-04）', () => {
  /** 2 つの曲線の向き。同じなら 1、正負が逆なら −1 に近い */
  const likeness = (a: Float64Array, b: Float64Array): number => {
    const dot = (x: Float64Array, y: Float64Array): number => x.reduce((sum, value, i) => sum + value * y[i]!, 0);
    return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));
  };
  it.each(['open', 'closed'])('%s の管は、数え始めから 1 往復ごとに、音圧の曲線で数える', (left) => {
    for (const decay of [0.5, null]) {
      const { run, sceneAt } = scenesOf(pipe({ left, decay }));
      const first = nextMark(run, run.tapEnd, 'eighth');
      expect(first).toBe(4 * (run.roundTrip / 16)); // 4 回めの Step（0.57 ミリ秒）
      const curve = (tick: number): Float64Array => pressureOf(stateOf(run, tick), 0)!.total;
      sceneAt('counting', first);
      for (const trips of [1, 2, 3, 4, 7]) {
        const tick = first + trips * run.roundTrip;
        const { trips: counted, isFlipped, returned } = sceneAt('counted', tick);
        expect([counted, isFlipped]).toEqual([trips, left === 'closed' && trips % 2 === 1]);
        expect(likeness(curve(first), curve(tick)) * (isFlipped ? -1 : 1)).toBeGreaterThan(0.98);
        expect(returned.share).toBeCloseTo(peakOf(curve(tick)) / peakOf(curve(first)), 12);
        expect(returned.kind).toBe(decay === null ? 'exact' : 'near');
        if (decay === null) expect(peakOf(curve(tick).map((value, i) => value - (isFlipped ? -1 : 1) * curve(first)[i]!))).toBeLessThan(1e-9 * peakOf(curve(first)));
      }
    }
  });

  it('形が 20% より違えば、「だいぶ変わった」にする。境目の両側', () => {
    // 大きさをそろえた違いは、標準の管では 8 往復で 18〜19%、16 往復で 31〜32%（設計書の付録 C.10）
    for (const left of ['open', 'closed']) {
      const { run, sceneAt } = scenesOf(pipe({ left }));
      const first = nextMark(run, run.tapEnd, 'eighth');
      const kinds = range(1, 20).map((trips) => sceneAt('counted', first + trips * run.roundTrip).returned.kind);
      const turn = kinds.indexOf('changed');
      expect(kinds.slice(turn)).toEqual(kinds.slice(turn).map(() => 'changed'));
      const curve = (trips: number): Float64Array => pressureOf(stateOf(run, first + trips * run.roundTrip), 0)!.total;
      const difference = (trips: number): number => {
        const [a, b, sign] = [curve(0), curve(trips), left === 'closed' && trips % 2 === 1 ? -1 : 1];
        return peakOf(a.map((value, i) => value / peakOf(a) - (sign * b[i]!) / peakOf(b)));
      };
      expect(difference(turn)).toBeLessThanOrEqual(0.2);
      expect(difference(turn + 1)).toBeGreaterThan(0.2);
    }
    // 早く減る長い管では、1 往復めから変わる
    const long = scenesOf(pipe({ length: 1.5, decay: 0.2 }));
    const { returned } = long.sceneAt('counted', nextMark(long.run, long.run.tapEnd, 'eighth') + long.run.roundTrip);
    expect(returned.kind).toBe('changed');
    expect(returned.share).toBeLessThan(0.25);
  });

  it('弦は、往復の節目で、初めの三角と比べる', () => {
    for (const [decay, kind] of [[4, 'near'], [null, 'exact']] as const) {
      const { run, sceneAt } = scenesOf(string({ decay }));
      const total = (tick: number): Float64Array => shapeOf(stateOf(run, tick), 0).total;
      for (const trips of [1, 3]) {
        const scene = sceneAt('triangle', trips * run.roundTrip);
        expect(scene).toMatchObject({ trips, returned: { kind }, other: null });
        expect(scene.returned.share).toBeCloseTo(peakOf(total(trips * run.roundTrip)) / peakOf(total(0)), 12);
        expect(scene.tripTime * scene.fundamental).toBeCloseTo(1, 12);
      }
    }
    const { run, sceneAt } = scenesOf(...pair());
    expect(sceneAt('triangle', run.roundTrip).other).toEqual({ tripTime: expect.closeTo(1 / 443, 5), gap: { kind: 'beat', hertz: expect.closeTo(3, 1) } });
    expect(scenesOf(...pair({}, { tension: 80.65 })).sceneAt('triangle', run.roundTrip).other).toMatchObject({ gap: { kind: 'same', hertz: 0 } });
  });
});

describe('波の頭（UI-10、GEN-02）', () => {
  /** 0 から length までを往復する点の、いまの場所・向き・折り返した回数 */
  const bouncing = (start: number, way: 1 | -1, moved: number, length: number) => {
    const turned = (way === 1 ? start + moved : 2 * length - start + moved) % (2 * length);
    return { place: turned < length ? turned : 2 * length - turned, way: turned < length ? 'right' : 'left', flips: Math.floor((way === 1 ? start + moved : moved - start + length) / length) } as const;
  };
  it.each([5, 23, 37, 50])('弦では、弾いた所から左右へ分かれた 2 つの頭が、進んだ距離のとおりの所にある（弾く位置 %d%%）', (at) => {
    const { run, at: storyAt } = scenesOf(string({ decay: null, pluck: { at, height: 3 } }));
    const { waveSpeed } = run.bodies[0]!;
    let count = 0;
    for (let tick = 7; tick < 2 * run.roundTrip; tick += 7) {
      const { scene } = storyAt(tick);
      if (scene.kind !== 'travelling') continue;
      count += 1;
      const moved = waveSpeed * tick * run.tickSeconds;
      const want = ([1, -1] as const).map((way) => bouncing(0.65 * (at / 100), way, moved, 0.65));
      const order = (list: readonly { readonly place: number; readonly way: string }[]) => [...list].sort((a, b) => a.way.localeCompare(b.way) || a.place - b.place);
      const [found, expected] = [order(scene.heads), order(want)] as const;
      expect(found.map(({ way }) => way), `${tick}`).toEqual(expected.map(({ way }) => way));
      found.forEach(({ place }, i) => expect(Math.abs(place - expected[i]!.place), `${tick}`).toBeLessThan(0.65 * 0.006));
      // 端で返るたびに、正負が逆になる
      expect(scene.heads.map(({ value }) => Math.sign(value)).sort()).toEqual(want.map(({ flips }) => (flips % 2 === 0 ? 1 : -1)).sort());
      for (const { value } of scene.heads) expect(Math.abs(value)).toBeCloseTo(0.0015, 5);
    }
    expect(count).toBeGreaterThan(60);
  });

  it.each(['open', 'closed'])('%s の管では、頭は 1 つ。次に着く端と時間が、その後に実際に着いたものと合う', (left) => {
    for (const changes of [{ decay: null }, { decay: 0.5, length: 0.8 }, { decay: null, endCorrection: true, length: 0.2, radius: 20 }]) {
      const body = pipe({ left, ...changes });
      const { run, at } = scenesOf(body);
      const arrivals = arrivalsOf(run, 0, 4 * run.roundTrip);
      let count = 0;
      for (let tick = run.tapEnd + 1; tick < 3 * run.roundTrip; tick += 5) {
        const { scene } = at(tick);
        const near = arrivals.find((arrival) => Math.abs(arrival.tick - tick) <= 1);
        // 頭がちょうど端のマスにあれば、その端で返るところ
        if (scene.kind === 'turning') expect(scene.end, `${tick}`).toBe(near!.end);
        if (scene.kind !== 'travelling') continue;
        count += 1;
        const next = arrivals.find((arrival) => arrival.tick > tick)!;
        expect(scene.heads).toHaveLength(1);
        expect(scene.next!.end, `${tick}`).toBe(next.end);
        expect(Math.abs(scene.next!.time / run.tickSeconds - (next.tick - tick)), `${tick}`).toBeLessThanOrEqual(3);
        expect(Math.sign(scene.heads[0]!.value)).toBe(Math.sign(next.incoming));
        // 補正で延ばした所は、近いほうの端として書く
        expect(scene.heads[0]!.place).toBeGreaterThanOrEqual(0);
        expect(scene.heads[0]!.place).toBeLessThanOrEqual(body.length as number);
      }
      expect(count).toBeGreaterThan(40);
    }
  });

  it('頭がちょうど端のマスにある刻みでは、その端で返るところとする', () => {
    for (const [left, ticks] of [['open', [133, 229, 325]], ['closed', [230, 422]]] as const) {
      const { run, sceneAt } = scenesOf(pipe({ left, decay: null, endCorrection: true, length: 0.2, radius: 20 }));
      const arrivals = arrivalsOf(run, 0, 3 * run.roundTrip);
      for (const tick of ticks) expect(sceneAt('turning', tick).end).toBe(arrivals.find((arrival) => Math.abs(arrival.tick - tick) <= 1)!.end);
    }
  });

  it('弦が 2 本なら、頭は 4 つ。先に着くほうの弦の、端と時間を書く', () => {
    const { run, sceneAt } = scenesOf(...pair());
    const { heads, next } = sceneAt('travelling', run.roundTrip / 2);
    expect(heads.map(({ index }) => index)).toEqual([0, 0, 1, 1]);
    // 443 Hz のほうが先に進んでいる。真ん中を弾いたので、両方の端に同時に着く
    expect(next).toMatchObject({ index: 1, end: 'both' });
    expect(scenesOf(string()).sceneAt('travelling', 27).next!.end).toBe('left');
  });

  it('管をたたいている途中は、波の先頭がどこまで進んだか', () => {
    const { run, sceneAt } = scenesOf(pipe({ decay: null }));
    for (const tick of [1, 28, 48]) {
      const { front, until } = sceneAt('tapping', tick);
      const { positions, forward } = pressureOf(stateOf(run, tick), 0)!;
      const reached = positions[forward.reduce((last, value, i) => (value === 0 ? last : i), 0)]!;
      expect(Math.abs(front - reached)).toBeLessThan(0.39 / 110);
      expect(until).toBe(0.0005);
    }
  });
});

describe('0.1 秒ごとの場面（UI-10）', () => {
  it('音の大きさの差は、聴く音から求めたもの。減らなければ 0、1 秒に 15 dB ずつ減る弦では、そのとおりになる', () => {
    const run = runOf(string());
    const period = 1 / run.bodies[0]!.fundamental;
    expect(levelAt(run, 0, period)).toBe(0);
    expect(levelAt(run, 3, period) - levelAt(run, 2, period)).toBeCloseTo(-15.3, 0);
    // 20 周期ぶんの音で測り直す
    const powerAt = (seconds: number): number => renderSound(run, Math.round(seconds * RATE), Math.round(20 * period * RATE)).reduce((sum, value) => sum + value * value, 0);
    expect(levelAt(run, 0.5, period)).toBeCloseTo(10 * Math.log10(powerAt(0.5) / powerAt(0)), 0);
    // 鳴り終わりの手前では、区間が鳴り終わりを越えない
    const last = levelAt(run, (run.end - 1) * run.tickSeconds, period);
    expect(last).toBeGreaterThan(-65);
    expect(last).toBeLessThan(-60);
    for (const [body, periods] of [[string({ decay: null, pluck: { at: 5, height: 3 } }), 1], [pipe({ decay: null, left: 'closed' }), 2]] as const) {
      const steady = runOf(body);
      for (const seconds of [0.01, 0.1, 3.3, 9.99]) expect(Math.abs(levelAt(steady, seconds, periods * steady.roundTrip * steady.tickSeconds))).toBeLessThan(0.4);
    }
  });

  it('残っているエネルギーは、鳴り始めと、管ではたたき終わりと比べる。往復の数は、端数も入る', () => {
    for (const body of [string(), pipe(), pipe({ left: 'closed' })]) {
      const { run, sceneAt } = scenesOf(body);
      const tick = Math.round(0.1 / run.tickSeconds);
      const { energy, trips, level, beat, isFading } = sceneAt('tenth', tick, 'tenth');
      expect(energy).toBeCloseTo(energyOf(stateOf(run, tick), 0).total / energyOf(stateOf(run, run.tapEnd), 0).total, 12);
      expect(trips).toBe(tick / run.roundTrip);
      // 比べる 1 周期は、閉管では 2 往復
      const isClosed = body.type === 'pipe' && body.left === 'closed';
      expect(level).toBeCloseTo(levelAt(run, tick * run.tickSeconds, (isClosed ? 2 : 1) * run.roundTrip * run.tickSeconds), 6);
      expect([Math.round(level!), beat, isFading]).toEqual([{ string: -2, open: -21, closed: -21 }[body.type === 'string' ? 'string' : (body.left as 'open' | 'closed')], null, true].map((value) => (typeof value === 'number' ? expect.closeTo(value, -0.31) : value)));
    }
  });

  it('弦が 2 本なら、残っているエネルギーは、2 本の和で比べる', () => {
    const { run, sceneAt } = scenesOf(...pair({}, { decay: 1 }));
    const tick = Math.round(0.5 / run.tickSeconds);
    const [now, first] = [tick, 0].map((at) => [0, 1].map((index) => energyOf(stateOf(run, at), index).total)) as [number[], number[]];
    const { energy } = sceneAt('tenth', tick, 'tenth');
    expect(energy).toBeCloseTo((now[0]! + now[1]!) / (first[0]! + first[1]!), 12);
    expect(now[1]! / first[1]!).toBeLessThan((now[0]! / first[0]!) / 10);
  });

  it('強め合いは、周波数の差と時刻で決まる。境目の両側', () => {
    const kinds = [0, 0.12, 0.13, 0.37, 0.38, 0.5, 0.62, 0.63, 0.87, 0.88, 1].map((seconds) => beatAt({ kind: 'beat', hertz: 1 }, seconds));
    expect(kinds.map(({ kind }) => kind)).toEqual(['adding', 'adding', 'parting', 'parting', 'cancelling', 'cancelling', 'cancelling', 'meeting', 'meeting', 'adding', 'adding']);
    kinds.forEach(({ offset }, i) => expect(offset).toBeCloseTo([0, 0.12, 0.13, 0.37, 0.38, 0.5, 0.38, 0.37, 0.13, 0.12, 0][i]!, 12));
    const gap = { kind: 'beat', hertz: 3 } as const;
    expect(beatAt(gap, 7.5)).toEqual({ kind: 'cancelling', offset: 0.5, gap });
  });

  it('強め合いと打ち消し合いが、実際の音の大きさと合う（真ん中を弾いた 2 本）', () => {
    const { run, sceneAt } = scenesOf(...pair());
    const seen = new Set<string>();
    for (const tenth of range(1, 20)) {
      const { beat, level, energy } = sceneAt('tenth', Math.round(tenth / 10 / run.tickSeconds), 'tenth');
      // 2 本がばらばらなら、音の大きさの減り方は、エネルギーの減り方と、ほぼ同じになる
      const extra = level! - 10 * Math.log10(energy);
      seen.add(beat!.kind);
      if (beat!.kind === 'adding') expect(extra, `${tenth}`).toBeGreaterThan(-1.5);
      else if (beat!.kind === 'cancelling') expect(extra, `${tenth}`).toBeLessThan(-7);
      else expect(extra, `${tenth}`).toBeLessThan(-1);
    }
    expect([...seen].sort()).toEqual(['adding', 'cancelling', 'meeting', 'parting']);
  });

  it('うなりと呼べない 2 本では、足した音の大きさと、強め合いを書かない（P17）', () => {
    for (const tension of [20, 80.65]) expect(scenesOf(...pair({}, { tension })).sceneAt('tenth', 10_000, 'tenth')).toMatchObject({ level: null, beat: null });
  });
});

describe('倍音の段落（UI-10、TST-02）', () => {
  const voiceOf = (bodies: readonly Json[], seconds = 0): Voiced => {
    const { run, sceneAt } = scenesOf(...bodies);
    const { voices } = sceneAt('playing', Math.round(seconds / run.tickSeconds), 'eighth', 1).overtones;
    expect(voices).toHaveLength(1);
    return voices[0];
  };
  const odd = range(1, 6, 2);
  const even = range(2, 6, 2);
  it('閉管の偶数倍音は、この管に無い。奇数倍音は、どれも鳴っている', () => {
    expect(voiceOf([pipe({ left: 'closed' })])).toMatchObject({ index: null, sounding: odd, weak: [{ reason: 'absent', numbers: even }], at: null });
    expect(voiceOf([pipe()])).toMatchObject({ sounding: range(1, 12), weak: [] });
  });
  it('弾く位置が節に当たる倍音だけが、鳴らない', () => {
    const nodes: [number, readonly number[]][] = [[50, even], [25, [4, 8, 12]], [10, [10]], [12.5, [8]], [20, [5, 10]], [23, []]];
    for (const [at, numbers] of nodes) {
      const { sounding, weak } = voiceOf([string({ pluck: { at, height: 3 } })]);
      expect(weak, `${at}%`).toEqual(numbers.length === 0 ? [] : [{ reason: 'node', numbers }]);
      expect(sounding, `${at}%`).toEqual(range(1, 12).filter((number) => !numbers.includes(number)));
    }
  });
  it('節に近い所を弾いたときと、たたく波に成分が無いときは、初めから弱い', () => {
    const { weak, sounding } = voiceOf([string({ pluck: { at: 49.99, height: 3 } })]);
    expect(weak).toEqual([{ reason: 'near', numbers: even }]);
    expect(sounding).toEqual(odd);
    expect(voiceOf([pipe({ length: 0.2 })])).toMatchObject({ weak: [{ reason: 'untapped', numbers: [7] }], sounding: [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12] });
  });
  it('鳴っている間に減ったものは、分けて書く。減らなければ、いつまでも変わらない', () => {
    const middle = string({ pluck: { at: 50, height: 3 } });
    expect(voiceOf([middle], 3).weak).toEqual([{ reason: 'node', numbers: even }, { reason: 'faded', numbers: [5, 7, 9, 11] }]);
    expect(voiceOf([pipe({ left: 'closed' })], 0.3).weak).toEqual([{ reason: 'absent', numbers: even }, { reason: 'faded', numbers: [9, 11] }]);
    expect(voiceOf([{ ...middle, decay: null }], 9).weak).toEqual([{ reason: 'node', numbers: even }]);
  });
  it('いちばん強い倍音が基音でなければ、番号と差を書く。基音がいちばん強くなれば、書かない', () => {
    const { run, sceneAt } = scenesOf(pipe());
    const levels = Array.from(harmonicsOf(stateOf(run, run.tapEnd)).bodies[0]!.levels);
    const { strongest } = sceneAt('playing', 0, 'eighth', 1).overtones.voices[0];
    expect(levels[strongest!.number - 1]).toBe(Math.max(...levels));
    expect(strongest).toEqual({ number: 4, above: expect.closeTo(7.7, 1) });
    expect(voiceOf([pipe()], 0.4).strongest).toBeNull();
    expect(voiceOf([string()]).strongest).toBeNull();
  });
  it('弦が 2 本で、同じなら 1 つに、違えば 1 本ずつにまとめる。鳴り終わりでは、この先のことを書かない', () => {
    expect(voiceOf(pair())).toMatchObject({ index: null, sounding: odd });
    const { run, sceneAt } = scenesOf(...pair({}, { pluck: { at: 23, height: 3 } }));
    expect(sceneAt('playing', 0, 'eighth', 1).overtones.voices.map(({ index, sounding }) => [index, sounding])).toEqual([[0, odd], [1, range(1, 12)]]);
    expect([sceneAt('playing', 0, 'eighth', 1).overtones.course, sceneAt('end', run.end).overtones.course]).toEqual(['fading', null]);
    expect(scenesOf(string({ decay: null })).sceneAt('playing', 0, 'eighth', 1).overtones.course).toBe('steady');
  });
});

it('1x では、高さと音名と、2 本の違いを書く（UI-09・UI-10）', () => {
  // 吹く管の、動いている間の文は、まだ無い（設計書 7.12 の 4）
  const kinds = Object.entries(SAMPLES).filter(([id]) => !id.startsWith('blow-')).map(([id, { bodies }]) => {
    const { sceneAt } = scenesOf(...(bodies as Json[]));
    const { note, gap, fundamentals } = sceneAt('playing', 0, 'eighth', 1);
    return [id, fundamentals.map((value) => Math.round(value)), `${note.step} ${note.octave}`, gap?.kind ?? null];
  });
  expect(kinds).toEqual([['string-1', [220], '9 3', null], ['open-pipe-1', [440], '9 4', null], ['closed-pipe-1', [220], '9 3', null], ['pluck-end-1', [220], '9 3', null], ['pluck-middle-1', [220], '9 3', null], ['beats-1', [440, 443], '9 4', 'beat'], ['thick-string-1', [88], '5 2', null], ['stiff-string-1', [88], '5 2', null], ['stiff-long-1', [60], '11 1', null], ['stiff-short-1', [60], '11 1', null]]);
});

it('吹く管の鳴り始めは、吹く強さと、吹いている長さ（UI-10、要件 8.3）', () => {
  const start = (pressure: number, changes: Json = {}) => scenesOf(blown(pressure, changes)).at(0);
  expect(start(100)).toEqual({ kind: 'blown-open', isStiff: false, scene: { kind: 'blow', pressure: 100, duration: 2, hasCorrection: false } });
  expect(start(512.5, { left: 'closed', endCorrection: true })).toEqual({ kind: 'blown-closed', isStiff: false, scene: { kind: 'blow', pressure: 512.5, duration: 2, hasCorrection: true } });
});
