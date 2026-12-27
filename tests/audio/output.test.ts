// 鳴らす・止める・断られたとき（AUD-01・AUD-05・AUD-06、設計書 5.4）。AudioContext と Worker は、まねたものを使う。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MakerOrder } from '../../src/audio/maker';
import { createOutput, type Devices, type Place, type Report, type Sound, type Trouble } from '../../src/audio/output';
import type { Notice } from '../../src/audio/queue';
import type { SpeakerOrder } from '../../src/audio/speaker';
import type { InstrumentDefinition } from '../../src/engine';
import { SAMPLES } from '../../src/samples';
import { type Json, runOf } from '../helpers';

const definition = SAMPLES['string-1'] as unknown as InstrumentDefinition;
const run = runOf(...(definition.bodies as unknown as Json[]));
const sound: Sound = { definition, run, tick: 0, gain: 0.25 };

/** まねたブラウザー。`plan` で、断り方を決める */
function createBrowser(plan: { sampleRate?: number; throws?: boolean; stuck?: boolean; unloadable?: boolean } = {}) {
  const contexts: FakeContext[] = [];
  const makers: FakeMaker[] = [];
  class FakeContext {
    readonly sampleRate = plan.sampleRate ?? 48_000;
    state = 'suspended';
    currentTime = 0;
    baseLatency = 0.005;
    outputLatency = 0.015;
    stamp = { contextTime: 0, performanceTime: 0 };
    onstatechange: (() => void) | null = null;
    readonly destination = {};
    readonly orders: SpeakerOrder[] = [];
    readonly node = { port: { postMessage: (order: SpeakerOrder) => this.orders.push(order), onmessage: null as ((event: { data: Notice }) => void) | null }, connect: (next: unknown) => next, onprocessorerror: null as (() => void) | null };
    readonly audioWorklet = { addModule: async () => (plan.unloadable ? Promise.reject(new Error('404')) : undefined) };
    getOutputTimestamp = () => this.stamp;
    resume(): Promise<void> {
      if (plan.stuck) return new Promise(() => {});
      this.state = 'running';
      return Promise.resolve();
    }
    close(): Promise<void> {
      this.state = 'closed';
      return Promise.resolve();
    }
    tell(notice: Notice): void {
      this.node.port.onmessage!({ data: notice });
    }
  }
  class FakeMaker {
    readonly orders: MakerOrder[] = [];
    isRunning = true;
    onerror: (() => void) | null = null;
    postMessage(order: MakerOrder): void {
      this.orders.push(order);
    }
    terminate(): void {
      this.isRunning = false;
    }
  }
  const devices = {
    context: () => {
      if (plan.throws) throw new Error('音の出口が無い');
      const context = new FakeContext();
      contexts.push(context);
      return context;
    },
    speaker: (context: FakeContext) => context.node,
    maker: () => {
      const maker = new FakeMaker();
      makers.push(maker);
      return maker;
    },
  } as unknown as Devices;
  return { contexts, makers, devices, plan };
}
/** 出口の道具で、鳴らした記録も取る */
function createSubject(plan: Parameters<typeof createBrowser>[0] = {}) {
  const browser = createBrowser(plan);
  const troubles: [Trouble, Place][] = [];
  const reports: Report[] = [];
  let starts = 0;
  const output = createOutput({ onStart: () => starts++, onEnd: (report) => reports.push(report), onTrouble: (reason, place) => troubles.push([reason, place]) }, browser.devices);
  return { ...browser, output, troubles, reports, starts: () => starts };
}
const settle = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0);
const ordersTo = (orders: readonly (SpeakerOrder | MakerOrder)[]): string[] => orders.map((order) => (order.type === 'play' ? `play ${order.order.id} ${order.order.from}` : order.type === 'stop' ? `stop ${order.id}` : order.type));

const gains: { gain: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> } }[] = [];
beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
  gains.length = 0;
  vi.stubGlobal('GainNode', class {
    readonly gain: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> };
    constructor(_: unknown, { gain }: { gain: number }) {
      this.gain = { value: gain, setTargetAtTime: vi.fn() };
      gains.push(this);
    }
    connect(next: unknown): unknown {
      return next;
    }
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('鳴らす（AUD-01）', () => {
  it('作っただけ、音量を替えただけでは、AudioContext も Worker も作らない', async () => {
    const { output, contexts, makers } = createSubject();
    output.setVolume(-6, false);
    expect([output.place(), output.stop()]).toEqual([null, null]);
    await settle();
    expect([contexts.length, makers.length]).toEqual([0, 0]);
  });

  it('呼んだその場で AudioContext を作って動かし、用意ができたら、作る側と出口の両方に、同じ番号で知らせる', async () => {
    const { output, contexts, makers, starts } = createSubject();
    output.play({ ...sound, tick: 1_000 });
    expect(contexts[0]!.state).toBe('running'); // 人の操作の中で済ませる
    await settle();
    const from = Math.round(1_000 * run.tickSeconds * 48_000);
    expect(ordersTo(contexts[0]!.orders)).toEqual(['connect', `play 1 ${from}`]);
    expect(ordersTo(makers[0]!.orders)).toEqual(['connect', `play 1 ${from}`]);
    expect(contexts[0]!.orders[1]).toMatchObject({ order: { gain: 0.25, end: 192_001 } });
    expect(makers[0]!.orders[1]).toMatchObject({ definition, order: { end: 192_001, ahead: 24_000 } });
    contexts[0]!.tell({ type: 'started', id: 1, frame: 480 });
    expect(starts()).toBe(1);
  });

  it('弾き直しても、道具は作り直さない。用意を待つ間に押したものは、最後の 1 つだけ鳴らす', async () => {
    const { output, contexts, makers } = createSubject();
    output.play(sound);
    output.play(sound);
    await settle();
    output.play(sound);
    await settle();
    expect(ordersTo(contexts[0]!.orders)).toEqual(['connect', 'play 2 0', 'play 3 0']);
    expect([contexts.length, makers.length]).toEqual([1, 1]);
  });

  it('用意を待つ間に止めたら、鳴らさない（1A-03）', async () => {
    const { output, contexts, troubles } = createSubject();
    output.play({ ...sound, tick: 500 });
    expect(output.stop()!.seconds).toBeCloseTo(500 * run.tickSeconds, 4);
    await settle();
    expect(ordersTo(contexts[0]!.orders)).toEqual(['connect']);
    expect(troubles).toEqual([]);
  });

  it('音量は、10 ミリ秒ほどで移る。消音しても、時計は替わらない（AUD-05）', async () => {
    const { output, contexts } = createSubject();
    output.setVolume(-20, false);
    output.play(sound);
    await settle();
    expect(gains[0]!.gain.value).toBeCloseTo(0.1, 12);
    output.setVolume(-20, true);
    expect(gains[0]!.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.01 / 3);
    contexts[0]!.tell({ type: 'started', id: 1, frame: 0 });
    await vi.advanceTimersByTimeAsync(1_000);
    Object.assign(contexts[0]!, { currentTime: 1, stamp: { contextTime: 0.97, performanceTime: performance.now() - 10 } });
    expect(output.place()).toEqual({ seconds: expect.closeTo(0.98, 9), source: 'output' });
  });
});

describe('時刻と、終わり（AUD-05）', () => {
  async function playing() {
    const subject = createSubject();
    subject.output.play(sound);
    await settle();
    const context = subject.contexts[0]!;
    return { ...subject, context };
  }

  it('鳴り始めの知らせが届くまでは、始めの時刻。届いたら、聴こえている所', async () => {
    const { output, context } = await playing();
    context.currentTime = 5;
    expect(output.place()!.seconds).toBe(0);
    context.tell({ type: 'started', id: 1, frame: 4.5 * 48_000 });
    expect(output.place()).toEqual({ seconds: expect.closeTo(0.48, 9), source: 'estimate' });
  });

  it('止めた時刻は、出口の時計が指す所。止めた後は、何も鳴らしていない', async () => {
    const { output, context } = await playing();
    context.tell({ type: 'started', id: 1, frame: 48_000 });
    await vi.advanceTimersByTimeAsync(3_000);
    Object.assign(context, { currentTime: 3, stamp: { contextTime: 2.96, performanceTime: performance.now() - 20 } });
    expect(output.stop()).toEqual({ seconds: expect.closeTo(1.98, 9), source: 'output' });
    expect(ordersTo(context.orders).at(-1)).toBe('stop 1');
    expect([output.stop(), output.place()]).toEqual([null, null]);
  });

  it('画面がふさがる間、時計が進まないブラウザーでも、止めた時刻は遅れない', async () => {
    const { output, context } = await playing();
    context.tell({ type: 'started', id: 1, frame: 48_000 });
    await vi.advanceTimersByTimeAsync(2_000);
    Object.assign(context, { currentTime: 2, stamp: { contextTime: 1.98, performanceTime: performance.now() } });
    expect(output.place()!.seconds).toBeCloseTo(0.98, 9);
    await vi.advanceTimersByTimeAsync(200);
    context.stamp.performanceTime = performance.now(); // Firefox は、進んでいない値に、いまの時刻を付けて返す
    expect(output.stop()!.seconds).toBeCloseTo(1.18, 9);
  });

  it('鳴り終わりまで出したか、止められたかを、足りなかった数と一緒に知らせる', async () => {
    const { output, context, reports } = await playing();
    context.tell({ type: 'started', id: 1, frame: 0 });
    output.play(sound);
    await settle();
    context.tell({ type: 'ended', id: 1, frame: 900, played: 900, lack: 3 });
    expect(output.place()).not.toBeNull(); // 前の音の終わりは、いまの音に効かない
    context.tell({ type: 'started', id: 2, frame: 900 });
    context.tell({ type: 'ended', id: 2, frame: 192_901, played: 192_001, lack: 0 });
    expect(reports).toEqual([{ isWhole: false, played: 900, lack: 3 }, { isWhole: true, played: 192_001, lack: 0 }]);
    expect(output.place()).toBeNull();
  });

  it('止めた後に届いた「始まり」は、数えない', async () => {
    const { output, context, starts } = await playing();
    output.stop();
    context.tell({ type: 'started', id: 1, frame: 0 });
    expect(starts()).toBe(0);
  });
});

describe('断られたとき（AUD-06）', () => {
  it.each([
    ['AudioContext を作れない', { throws: true }, 'unsupported'],
    ['48 kHz で作れない', { sampleRate: 44_100 }, 'unsupported'],
    ['1 秒待っても動き出さない', { stuck: true }, 'blocked'],
    ['音のプログラムを読み込めない', { unloadable: true }, 'failed'],
  ] as const)('%s とき、わけと、始めの時刻を知らせる。後で直れば、もう一度押すと鳴る', async (_, plan, reason) => {
    const { output, troubles, contexts, makers, plan: now } = createSubject({ ...plan });
    output.play({ ...sound, tick: 2_000 });
    expect(troubles).toEqual([]); // play の中からは呼ばない
    await vi.advanceTimersByTimeAsync(999);
    if (reason === 'blocked') expect(troubles).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(troubles).toEqual([[reason, { seconds: expect.closeTo(2_000 * run.tickSeconds, 4), source: 'estimate' }]]);
    expect(output.place()).toBeNull();
    expect(contexts.every(({ state }) => state === 'closed')).toBe(true);

    Object.assign(now, { throws: false, stuck: false, unloadable: false, sampleRate: 48_000 });
    output.play(sound);
    await settle();
    expect(ordersTo(contexts.at(-1)!.orders)).toEqual(['connect', 'play 2 0']);
    expect(makers.filter(({ isRunning }) => isRunning)).toHaveLength(1);
    expect(troubles).toHaveLength(1);
  });

  it.each([
    ['電話などで止められた', 'interrupted', (subject: ReturnType<typeof createSubject>) => {
      const context = subject.contexts[0]!;
      context.state = 'interrupted';
      context.onstatechange?.(); // 片付けた後は、外してある
    }],
    ['音を作る側が止まった', 'failed', (subject: ReturnType<typeof createSubject>) => subject.makers[0]!.onerror!()],
    ['出口が止まった', 'failed', (subject: ReturnType<typeof createSubject>) => subject.contexts[0]!.node.onprocessorerror!()],
  ] as const)('鳴っている途中で、%s とき、最後に聴こえていた所を知らせ、道具を片付ける', async (_, reason, happen) => {
    const subject = createSubject();
    const { output, contexts, makers, troubles } = subject;
    output.play(sound);
    await settle();
    contexts[0]!.tell({ type: 'started', id: 1, frame: 0 });
    contexts[0]!.currentTime = 1.02;
    happen(subject);
    expect(troubles).toEqual([[reason, { seconds: expect.closeTo(1, 9), source: 'estimate' }]]);
    expect([contexts[0]!.state, makers[0]!.isRunning, output.place()]).toEqual(['closed', false, null]);
    happen(subject);
    expect(troubles).toHaveLength(1); // 片付けた後の知らせは、効かない
  });

  it('鳴らしていないときに止められたら、何も知らせず、次に作り直す', async () => {
    const { output, contexts, troubles } = createSubject();
    output.play(sound);
    await settle();
    output.stop();
    contexts[0]!.state = 'suspended';
    contexts[0]!.onstatechange!();
    expect(troubles).toEqual([]);
    output.play(sound);
    await settle();
    expect(contexts).toHaveLength(2);
    expect(ordersTo(contexts[1]!.orders)).toEqual(['connect', 'play 2 0']);
  });
});
