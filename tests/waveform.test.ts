import { describe, expect, it } from 'vitest';
import { peakOf, renderSound, type Run, SAMPLE_RATE, steadyOf } from '../src/engine';
import { SAMPLES } from '../src/samples';
import { type Source, sourceOf } from '../src/ui/model/source';
import { reachOf } from '../src/ui/model/plot';
import { BIN, CHUNK, fillSecond, longWidth, periodAt, periodsAt, secondAt, secondPath, type Second, shortWidth, splitPath, widthFor } from '../src/ui/model/wave';
import { blown, CORNERS, HARDEST, instrument, type Json, pipe, range, string } from './helpers';

// 波形（UI-07。設計書 5.8）。描く値を、鳴り始めから続けて作った音と比べる。

const make = (...bodies: Json[]): Source => sourceOf(instrument(bodies));
const STRING = sourceOf(SAMPLES['string-1']);
const OPEN = sourceOf(SAMPLES['open-pipe-1']);
const CLOSED = sourceOf(SAMPLES['closed-pipe-1']);
const BEATS = sourceOf(SAMPLES['beats-1']);
const middle = (changes: Json = {}): Json => string({ pluck: { at: 50, height: 3 }, ...changes });
const LOWEST = make(string({ length: 1.5, tension: 20 }));
const endOf = ({ end, tickSeconds }: Run): number => end * tickSeconds;
/** 時刻 0 から終わりまでを、`count` に分けた時刻。両方の端も含む */
const timesIn = ({ run }: Source, count: number): number[] => range(0, count + 1).map((i) => (endOf(run) * i) / count);

const pointsOf = (path: string): number[][] => path.split(/[ML]/).filter(Boolean).map((point) => point.split(' ').map(Number));

describe('3 周期（UI-07、1A-09・1R-03）', () => {
  const ALL = { STRING, OPEN, CLOSED, BEATS, LOWEST, hardest: make(pipe(HARDEST)), short: make(pipe({ length: 0.2, temperature: 40, decay: 0.2 })) };
  it.each(Object.entries(ALL))('%s: いまの時刻が、いつも区間の中にある。周期の境目で切り、音が 2 周期ぶん以上ある', (_, source) => {
    const { run } = source;
    const { fundamental } = run.bodies[0]!;
    for (const seconds of [...timesIn(source, 997), endOf(run) - 0.5 / fundamental, endOf(run) - 2.5 / fundamental]) {
      const { from, to, first, values } = periodsAt(run, seconds);
      const period = from * fundamental;
      expect(Math.abs(period - Math.round(period))).toBeLessThan(1e-6);
      expect((to - from) * fundamental).toBeCloseTo(3, 9);
      expect(first).toBe(Math.round((Math.round(period) * SAMPLE_RATE) / fundamental));
      expect(seconds).toBeGreaterThanOrEqual(from - 1e-9);
      expect(seconds).toBeLessThanOrEqual(to + 1e-9);
      expect((Math.min(to, endOf(run)) - from) * fundamental).toBeGreaterThan(2);
      // 両方の端の標本まで入っているので、線が区間の端に届く
      expect(Math.abs(first / SAMPLE_RATE - from)).toBeLessThanOrEqual(0.5001 / SAMPLE_RATE);
      expect(Math.abs((first + values.length - 1) / SAMPLE_RATE - to)).toBeLessThanOrEqual(0.5001 / SAMPLE_RATE);
    }
  });
  it('鳴り終わりの近くでなければ、いまを含む周期から始まる。終わりの近くでは、鳴り終わりを含む 3 周期で止まる', () => {
    const { run } = STRING;
    const { fundamental } = run.bodies[0]!;
    expect([0, 0.9, 1, 1.5, 7, 100.25].map((periods) => periodAt(run, periods / fundamental))).toEqual([0, 0, 1, 1, 7, 100]);
    const last = Math.ceil(endOf(run) * fundamental - 1e-9) - 3;
    expect([last - 1, last, last + 1.5, last + 2.9].map((periods) => periodAt(run, periods / fundamental))).toEqual([last - 1, last, last, last]);
    expect(periodAt(run, endOf(run))).toBe(last);
  });
  it('描く値は、鳴り始めから続けて作った音の、その所と同じ。1 本目の形は、周期ごとに同じ所から始まる', () => {
    for (const { run } of [STRING, CLOSED, BEATS]) {
      const whole = renderSound(run, 0, SAMPLE_RATE / 2);
      for (const seconds of [0, 0.0031, 0.1, 0.27, 0.48]) {
        const { first, values } = periodsAt(run, seconds);
        const wanted = whole.subarray(first, first + values.length);
        values.slice(0, wanted.length).forEach((value, i) => expect(value).toBeCloseTo(wanted[i]!, 12));
      }
    }
  });
});

describe('縦の幅（UI-07、5.8）', () => {
  it('頭に 6% を足したものが入る、いちばん小さい 1・2・5 × 10ⁿ', () => {
    const table = [[1.778, 2], [1.88, 2], [1.89, 5], [0.0872, 0.1], [0.0944, 0.2], [4.6, 5], [4.8, 10], [9.4e-4, 1e-3], [9.5e-4, 2e-3], [3e-6, 5e-6]] as const;
    for (const [head, width] of table) expect(widthFor(head), String(head)).toBeCloseTo(width, 12);
    expect([widthFor(0), widthFor(Number.NaN)]).toEqual([1, 1]);
  });
  const PAIRS: readonly (readonly [Json, Json])[] = [[string({ tension: 80.65 }), string({ tension: 82 })], [middle({ tension: 80.65 }), middle({ tension: 80.9 })], [middle({ tension: 20, decay: 1 }), string({ tension: 150, decay: 3, pluck: { at: 5, height: 3 } })]];
  /** 標準の値と、いちばん早く減る管、真ん中を弾いた弦、端の値、弦 2 本 */
  const ALL: readonly (readonly Json[])[] = [[string()], [middle()], [middle({ decay: null })], [pipe()], [pipe({ left: 'closed' })], [pipe(HARDEST)], ...CORNERS.filter((_, i) => i % 7 === 0).map((corner) => [corner]), ...PAIRS];
  it('3 周期の頭が、いつも収まる。時刻が進んでも広がらず、着いた道によらない。広すぎない', () => {
    for (const bodies of ALL) {
      const source = make(...bodies);
      const times = timesIn(source, 60);
      const widths = times.map((seconds) => shortWidth(source, seconds));
      const heads = times.map((seconds) => reachOf(periodsAt(source.run, seconds).values));
      const name = JSON.stringify(bodies);
      widths.forEach((width, i) => {
        expect(width, name).toBeGreaterThan(heads[i]!);
        if (i > 0) expect(width, name).toBeLessThanOrEqual(widths[i - 1]!);
      });
      expect(widths[0]!, name).toBeLessThanOrEqual(heads[0]! * 1.06 * 2.5001); // 1・2・5 の間は、広くて 2.5 倍
      // 逆の順に求めても同じ
      const again = make(...bodies);
      expect([...times].reverse().map((seconds) => shortWidth(again, seconds)).reverse(), name).toEqual(widths);
    }
  });
  it('幅は、減り方の秒数の 64 分の 1 ごとの時刻だけで決まる。その間は変わらない', () => {
    for (const bodies of [[string({ decay: 1 })], [pipe()], [string({ decay: 1 }), string({ decay: 10, tension: 82 })]] as const) {
      const source = make(...bodies);
      const decay = (bodies[0] as { decay: number }).decay; // どれも、短いほうが 1 本目
      for (const stage of [1, 5, 20, 40]) {
        const [first, ...rest] = [0.001, 0.3, 0.6, 0.999].map((share) => {
          const seconds = ((stage + share) * decay) / 64;
          return shortWidth(make(...bodies), seconds); // 控えの無い、新しい計算で
        });
        for (const width of rest) expect(width).toBe(first);
        expect(shortWidth(source, (stage * decay) / 64)).toBe(first);
      }
      expect(shortWidth(source, (62 * decay) / 64)).toBeLessThan(shortWidth(source, 0) / (bodies.length === 1 ? 20 : 1.5));
    }
  });
  it('弦が 2 本なら、早く減るほうの段で、1 本ずつの頭を足して決める', () => {
    const bodies = [string({ decay: 10 }), string({ decay: 1, tension: 82 })] as const;
    const pair = make(...bodies);
    const alone = bodies.map((body) => make(body));
    for (const seconds of range(0, 60).map((i) => i * 0.0163)) {
      const start = Math.floor(seconds * 64) / 64;
      expect(shortWidth(pair, seconds)).toBe(widthFor(alone.reduce((sum, { run }) => sum + reachOf(periodsAt(run, start).values), 0)));
    }
  });
  it('段の間の頭を、時刻ごとに求め直すと、幅が行ったり来たりしうる。段の頭なら、起きない（5.8）', () => {
    const source = make(string({ decay: 1 }));
    const seconds = range(0, 400).map((i) => i * 0.0023);
    const steps = new Set(seconds.map((each) => Math.floor(each * 64)));
    const changes = seconds.filter((each, i) => i > 0 && shortWidth(source, each) !== shortWidth(source, seconds[i - 1]!));
    expect(changes.length).toBeLessThan(steps.size);
    // 変わるのは、段の境目だけ
    for (const each of changes) expect(Math.floor(each * 64)).toBeGreaterThan(Math.floor((each - 0.0023) * 64));
  });
  it('「減らない」では、いつも同じ。弦が 2 本なら、うなりで形が 5 分の 1 より小さくなっても、幅は変わらない', () => {
    const steady = make(string({ decay: null, tension: 80.65 }), string({ decay: null, tension: 82 }));
    const times = range(0, 80).map((i) => i * 0.0131);
    expect(new Set(times.map((seconds) => shortWidth(steady, seconds))).size).toBe(1);
    const heads = times.map((seconds) => reachOf(periodsAt(steady.run, seconds).values));
    expect(Math.min(...heads)).toBeLessThan(Math.max(...heads) * 0.6);
    const beats = times.map((seconds) => [shortWidth(BEATS, seconds), reachOf(periodsAt(BEATS.run, seconds).values)] as const);
    expect(beats.every(([width, head]) => width > head)).toBe(true);
  });
  it('1 秒は、鳴り始めから終わりまでの頭で決まる', () => {
    for (const { run } of [STRING, OPEN, CLOSED, BEATS]) {
      const width = longWidth(run);
      const head = reachOf(renderSound(run, 0, Math.min(SAMPLE_RATE, Math.ceil(endOf(run) * SAMPLE_RATE))));
      expect(width).toBeGreaterThan(head);
      expect(width).toBeLessThanOrEqual(head * 1.06 * 1.07 * 2.5001);
    }
  });
});

describe('吹く管の縦の幅（UI-07、P53、設計書 7.8）', () => {
  const headAt = (run: Run, seconds: number): number => reachOf(periodsAt(run, seconds).values);
  const blowEndOf = ({ blowEnd, tickSeconds }: Run): number => blowEnd! * tickSeconds;
  it.each<[string, Json]>([['開管 100 Pa', blown(100)], ['開管 500 Pa', blown(500)], ['閉管 100 Pa', blown(100, { left: 'closed' })], ['減らない開管', blown(100, { decay: null })]])('%s: 吹いている間は、1 秒の幅と同じで動かさない。吹き終わりの後は、減り方に合わせて狭くなり、いつも収まる', (_, json) => {
    const source = make(json);
    const { run } = source;
    const [blowEnd, end] = [blowEndOf(run), endOf(run)];
    const before = range(0, 40).map((i) => (blowEnd * i) / 40);
    const after = range(0, 41).map((i) => blowEnd + ((end - blowEnd) * i) / 40);
    const width = longWidth(run);
    for (const seconds of before) expect(shortWidth(source, seconds)).toBe(width);
    // 初めは平らで、育つと、幅の 4 割より大きくなる
    expect(headAt(run, 0)).toBeLessThan(width / 100);
    expect(headAt(run, 1.8)).toBeGreaterThan(width * 0.35);
    const widths = after.map((seconds) => shortWidth(source, seconds));
    widths.forEach((each, i) => {
      expect(each).toBeGreaterThan(headAt(run, after[i]!));
      expect(each).toBeLessThanOrEqual(i === 0 ? width : widths[i - 1]!);
    });
    if ((json as { decay: unknown }).decay === null) expect(new Set(widths).size).toBe(1);
    else expect(widths.at(-1)!).toBeLessThan(width / 100);
    // 着いた道によらない
    const again = make(json);
    expect([...before, ...after].reverse().map((seconds) => shortWidth(again, seconds)).reverse()).toEqual([...before.map(() => width), ...widths]);
  });
  it('頭が 0.01 Pa に届かないものは、0.01 Pa で決めた幅のまま。鳴らない管のかすかな音は、大きくは描かない', () => {
    for (const json of [blown(40), blown(57, { radius: 20 }), blown(400, { length: 1.5 })]) {
      const source = make(json);
      const { run } = source;
      expect(steadyOf(run)!.sound).toBeNull();
      expect(peakOf(run)).toBeLessThan(0.01);
      expect(longWidth(run)).toBe(widthFor(0.01));
      for (const seconds of [0, 0.02, 1, 1.99, 2.01, endOf(run)]) {
        expect(shortWidth(source, seconds)).toBe(widthFor(0.01));
        expect(headAt(run, seconds)).toBeLessThan(widthFor(0.01) / 4);
      }
    }
  });
});

describe('いまの線で分ける（1A-11）', () => {
  const wave = { from: 0, to: 4 / SAMPLE_RATE, first: 0, values: Float64Array.of(0, 2, 4, 0, -4) };
  const x = (seconds: number): number => seconds * SAMPLE_RATE * 10;
  const y = (value: number): number => value * 10;
  it('標本の間なら、線の上の点を両方に入れて、つなぐ', () => {
    const { past, future } = splitPath(wave, 1.5 / SAMPLE_RATE, x, y);
    expect(pointsOf(past)).toEqual([[0, 0], [10, 20], [15, 30]]);
    expect(pointsOf(future)).toEqual([[15, 30], [20, 40], [30, 0], [40, -40]]);
  });
  it('初めなら、点 1 つと残り。終わりなら、全部', () => {
    const start = splitPath(wave, 0, x, y);
    expect([pointsOf(start.past)[0], pointsOf(start.future).length]).toEqual([[0, 0], 5]);
    const end = splitPath(wave, 4 / SAMPLE_RATE, x, y);
    expect([pointsOf(end.past).length, end.future]).toEqual([5, '']);
  });
  it('始めの標本の番号のとおりの所に描く', () => {
    const { past, future } = splitPath({ ...wave, first: 7 }, 100, x, y);
    expect([pointsOf(past).map(([at]) => at), future]).toEqual([[70, 80, 90, 100, 110], '']);
  });
});

describe('1 秒ぶん（UI-07）', () => {
  it('1 秒までは 0〜1 秒。過ぎたら、いまを右の端にする', () => {
    expect([0, 0.5, 1, 1.25, 4].map(secondAt)).toEqual([{ from: 0, to: 1 }, { from: 0, to: 1 }, { from: 0, to: 1 }, { from: 0.25, to: 1.25 }, { from: 3, to: 4 }]);
  });
  const fillAll = (run: Run, seconds: number): Second => {
    for (let count = 0; count < 30; count++) {
      const second = fillSecond(run, secondAt(seconds), seconds);
      if (second.isWhole) return second;
    }
    throw new Error('そろいません');
  };
  it('呼ぶたびに 0.1 秒ずつ作る。いまの時刻を含む所が先で、作ってあれば、もう作らない', () => {
    const { run } = make(string());
    const orders: number[] = [];
    for (let count = 0; count < 20; count++) {
      const { envelopes, isWhole } = fillSecond(run, secondAt(0.35), 0.35);
      orders.push([...envelopes.keys()].at(-1)!);
      expect(envelopes.size).toBe(count + 1);
      if (isWhole) break;
    }
    // 右の端（ちょうど 1 秒）が、次の 0.1 秒の初めに当たるので、11 個になる
    expect(orders).toEqual([3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10]);
    expect(fillSecond(run, secondAt(0.35), 0.35).envelopes.size).toBe(11);
    expect(fillSecond(run, secondAt(1.15), 1.15).envelopes.has(11)).toBe(true); // 流し始めたら、次の所だけ
  });
  it('控えは、続けて作った音の、1 ミリ秒ごとの最小と最大。次の 1 ミリ秒の初めの標本も入る', () => {
    for (const { run } of [STRING, CLOSED, BEATS]) {
      const whole = renderSound(run, 0, SAMPLE_RATE + BIN * CHUNK + 1);
      const { envelopes } = fillAll(run, 0.2);
      for (const [chunk, { low, high }] of envelopes) for (const bin of range(0, 12, 9)) {
        const from = (chunk * CHUNK + bin) * BIN;
        const part = whole.subarray(from, from + BIN + 1);
        expect(low[bin]).toBeCloseTo(Math.min(...part), 12);
        expect(high[bin]).toBeCloseTo(Math.max(...part), 12);
      }
    }
  });
  it('1 秒より早く鳴り終わる音は、鳴り終わりまでしか作らない', () => {
    const { run } = make(pipe({ decay: 0.2 }));
    expect(endOf(run)).toBeLessThan(0.25);
    expect(Math.max(...fillAll(run, 0.05).envelopes.keys())).toBe(Math.floor(endOf(run) * 10));
  });
  /** 1 秒を 1,000 ピクセルとしたときの、縦の線（横の場所、上、下） */
  const linesIn = (path: string): number[][] => path.split('M').filter(Boolean).map((line) => line.split(/[ V]/).map(Number));
  const y = (value: number): number => 100 - value * 50;
  it('流れても、線の区切りは、時刻 0 から数えた同じ所にある', () => {
    const { run } = STRING;
    for (const across of [310, 640, 1500]) {
      const { step } = secondPath(run, fillAll(run, 1.5), secondAt(1.5), 1.5, across, y);
      const seconds = step / across;
      expect(seconds * 1000).toBeCloseTo(Math.max(1, Math.ceil(1000 / across)), 9); // 1 ミリ秒の整数倍で、1 ピクセルより狭くない
      for (const now of [1.5, 1.5013, 1.777]) {
        const { past, future } = secondPath(run, fillAll(run, now), secondAt(now), now, across, y);
        expect(future).toBe('');
        for (const [at] of linesIn(past)) {
          const line = (at! / across + now - 1) / seconds - 0.5;
          expect(Math.abs(line - Math.round(line))).toBeLessThan(0.1 / step + 1e-6);
        }
      }
    }
  });
  it('揺れを見分けられる広さなら、1 ミリ秒ごとの最小と最大のまま。いまの線で分ける', () => {
    const { run } = LOWEST;
    const second = fillAll(run, 0.4);
    const { past, future } = secondPath(run, second, secondAt(0.4), 0.4, 1000, y);
    const lines = linesIn(past + future);
    expect([linesIn(past).length, lines.length]).toEqual([400, 1000]);
    const { low, high } = second.envelopes.get(2)!;
    for (const bin of range(0, 14, 7)) {
      const [at, top, bottom] = lines[200 + bin]!;
      expect(at).toBeCloseTo(200.5 + bin, 6);
      expect(top).toBeCloseTo(y(high[bin]!) - 0.6, 0);
      expect(bottom).toBeCloseTo(y(low[bin]!) + 0.6, 0);
    }
  });
  it('1 周期が狭いときは、どの線も 1 周期ぶんの頭を拾い、切れ込みができない', () => {
    const { run } = BEATS;
    const whole = renderSound(run, 0, SAMPLE_RATE + 4800);
    const across = 674;
    const { past, future, step } = secondPath(run, fillAll(run, 0.2), secondAt(0.2), 0.2, across, y);
    const lines = linesIn(past + future);
    expect(lines).toHaveLength(500);
    const half = SAMPLE_RATE / run.bodies[0]!.fundamental / 2;
    lines.slice(5, -5).forEach(([at, top, bottom]) => {
      const center = (at! / across) * SAMPLE_RATE;
      const period = whole.subarray(Math.round(center - half + 3), Math.round(center + half - 3));
      // 座標は 0.1 ピクセルに丸めてある
      expect(top).toBeLessThanOrEqual(y(Math.max(...period)) + 0.11);
      expect(bottom).toBeGreaterThanOrEqual(y(Math.min(...period)) - 0.11);
    });
    expect(step).toBeCloseTo(1.348, 6);
  });
  it('同じ時刻なら、先にどの時刻を見ていても、同じ線になる（1D-04、AD-20）', () => {
    let count = 0;
    for (const id of ['string-1', 'beats-1', 'open-pipe-1', 'closed-pipe-1'] as const) {
      const [fresh, used] = [sourceOf(SAMPLES[id]).run, sourceOf(SAMPLES[id]).run];
      const times = [0.05, 1.05, 1.1, 1.1000058, 1.2, 2.01].filter((seconds) => seconds < endOf(fresh));
      for (const seconds of range(0, 12).map((i) => i / 3)) if (seconds < endOf(used)) fillAll(used, seconds);
      for (const now of times) {
        // 初めて見る定義で、この時刻だけを作る
        const { run } = sourceOf(SAMPLES[id]);
        for (const across of [300, 600, 1000]) {
          const [first, second] = [run, used].map((each) => secondPath(each, fillAll(each, now), secondAt(now), now, across, y));
          expect(first).toEqual(second);
          count += 1;
        }
      }
    }
    expect(count).toBeGreaterThan(30);
  });
  it('うなりで大きくなっていく所では、右の端も、先に見ていた時刻で変わらない（1D-04）', () => {
    const pair = (): Run => make(string({ length: 0.5, tension: 80.65, decay: null }), string({ length: 0.5, tension: 90, decay: null })).run;
    const used = pair();
    for (const seconds of [1.05, 1.65, 2.05]) fillAll(used, seconds);
    // 0.1 秒の区切りのすぐ手前。端の線が見る 1 周期ぶんが、区切りを越える
    for (const now of [1.2996, 1.5996, 1.6996, 1.7996, 1.8996]) {
      const [first, second] = [pair(), used].map((each) => secondPath(each, fillAll(each, now), secondAt(now), now, 1000, y));
      expect(first).toEqual(second);
    }
  });
  it('音の無い所も、細い線として残る。まだ作っていない所は、空ける', () => {
    const { run } = make(pipe({ decay: 0.2 }));
    const { past } = secondPath(run, fillAll(run, 0.2), secondAt(0.2), 1, 1000, y);
    expect(linesIn(past).every(([, top, bottom]) => bottom! - top! >= 1)).toBe(true);
    const fresh = make(string());
    const one = secondPath(fresh.run, fillSecond(fresh.run, secondAt(0.35), 0.35), secondAt(0.35), 0.35, 1000, y);
    const places = linesIn(one.past + one.future).map(([at]) => at!);
    expect([Math.min(...places) > 294, Math.max(...places) < 406]).toEqual([true, true]);
  });
});
