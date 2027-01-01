// 再生（ui/model/player.ts）と、音の側（audio/output.ts）を、つないだところ（AUD-05・AUD-06、STP-01・STP-03。設計書 5.4・5.5）。
// 片方ずつのテストでは、秒と刻みの換算や、知らせの順の食い違いが見つからない。ブラウザーの部品は、まねたものを使う。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ceilingOf, nextMark, peakOf, previousMark, renderSound, SAMPLE_RATE, tickAt } from '../src/engine';
import { type SampleId, SAMPLES } from '../src/samples';
import { UNITS } from '../src/share/look';
import { createStage, type Trouble } from '../src/ui/hooks/stage';
import type { Player } from '../src/ui/model/player';
import { sourceOf } from '../src/ui/model/source';
import { createBrowser, stubGains } from './audio/browser';
import { range } from './helpers';

const IDS = Object.keys(SAMPLES) as SampleId[];
/** 待っている用意（Promise）を進める */
const wait = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  stubGains();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** 出口の遅れ（秒）と、出口の時計を知らせるブラウザーかどうか */
function open(id: SampleId, { latency = 0.02, hasStamp = true, plan = {} }: { latency?: number; hasStamp?: boolean; plan?: Parameters<typeof createBrowser>[0] } = {}) {
  const browser = createBrowser(plan);
  const troubles: (Trouble | null)[] = [];
  const stage = createStage(sourceOf(SAMPLES[id]), { onChange: () => troubles.push(stage.trouble), devices: browser.devices });
  const { player } = stage;
  const context = () => browser.contexts.at(-1)!;
  /** いま鳴らしている再生に、出す標本の数 */
  const order = () => context().orders.flatMap((each) => (each.type === 'play' ? [each.order] : [])).at(-1)!;
  /** AudioContext の時計を seconds まで進めて、描き替える */
  async function run(seconds: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(Math.max(0, seconds * 1000 - performance.now()));
    Object.assign(context(), { currentTime: seconds, baseLatency: 0, outputLatency: latency, stamp: hasStamp ? { contextTime: seconds - latency, performanceTime: performance.now() } : { contextTime: 0, performanceTime: 0 } });
    player.advance();
  }
  /** 鳴り始めの知らせ。START は、AudioContext の時計 */
  const START = 0.5;
  const begin = (): void => context().tell({ type: 'started', id: order().id, frame: START * 48_000 });
  /** 最後の標本を、出口へ渡した時刻と、その知らせ */
  const handed = () => START + (order().end - order().from) / 48_000;
  const finish = (): void => context().tell({ type: 'ended', id: order().id, frame: handed() * 48_000, played: order().end - order().from, lack: 0 });
  return { ...browser, stage, player, context, troubles, run, begin, handed, finish, START };
}
type Opened = ReturnType<typeof open>;
const ordersOf = ({ contexts }: Opened): string[] => contexts.flatMap(({ orders }) => orders.flatMap((each) => (each.type === 'play' ? [`play ${each.order.id}`] : each.type === 'stop' ? [`stop ${each.id}`] : [])));

describe('鳴り終わり（AUD-05、1C-01）', () => {
  const WAYS = [0.02, 0.2, 0.5].flatMap((latency) => [true, false].map((hasStamp) => [latency, hasStamp] as const));
  /** 「終わり」の知らせが届いたところまで進める */
  async function ended(latency: number, hasStamp: boolean): Promise<Opened> {
    const opened = open('open-pipe-1', { latency, hasStamp });
    opened.player.begin();
    await wait();
    opened.begin();
    await opened.run(opened.handed() - 0.004);
    await opened.run(opened.handed() + 0.003);
    opened.finish();
    return opened;
  }

  it.each(WAYS)('遅れ %s 秒（出口の時計 %s）: 出し終えた知らせの直後に止めても、聴こえている所で止まる', async (latency, hasStamp) => {
    const opened = await ended(latency, hasStamp);
    const { player, handed, START } = opened;
    const { run } = player.source;
    const heard = handed() + 0.003 - latency - START;
    player.advance();
    expect([player.motion, player.isSounding]).toEqual(['move', true]);
    player.pause();
    expect(Math.abs(player.state.seconds - heard)).toBeLessThanOrEqual(run.tickSeconds);
    expect(player.state.tick).toBeLessThan(run.end);
    expect(ordersOf(opened)).toEqual(['play 1', 'stop 1']);
  });
  it.each(WAYS)('遅れ %s 秒（出口の時計 %s）: 時刻は、最後まで飛ばずに進み、聴こえ終わったら止まる', async (latency, hasStamp) => {
    const opened = await ended(latency, hasStamp);
    const { player, handed, START, run } = opened;
    let last = player.state.seconds;
    for (let at = handed() + 0.004; at < handed() + latency; at += 0.004) {
      await run(at);
      expect(player.motion).toBe('move');
      expect(player.state.seconds - last).toBeLessThan(0.0045);
      expect(Math.abs(player.state.seconds - (at - latency - START))).toBeLessThanOrEqual(player.source.run.tickSeconds);
      last = player.state.seconds;
    }
    await run(handed() + latency + 0.001);
    expect([player.motion, player.state.tick]).toEqual(['still', player.source.run.end]);
    expect(ordersOf(opened)).toEqual(['play 1']); // ひとりでに終わったので、止めない
  });
  it('聴こえ終わった後に、描き替えより先に止めても、鳴り終わりで止まる', async () => {
    const { player, context, handed } = await ended(0.2, true);
    await vi.advanceTimersByTimeAsync(300);
    Object.assign(context(), { currentTime: handed() + 0.303, stamp: { contextTime: handed() + 0.103, performanceTime: performance.now() } });
    player.pause();
    expect([player.motion, player.state.tick]).toEqual(['still', player.source.run.end]);
  });
  it('聴こえ終わるのを待つ間に止められたら、そこから、音なしで最後まで動かす。聴こえ終わった後なら、何も知らせない', async () => {
    const early = await ended(0.5, true);
    early.context().state = 'interrupted';
    early.context().onstatechange!();
    expect([early.stage.trouble, early.player.isSounding, early.player.motion]).toEqual(['interrupted', false, 'move']);
    await vi.advanceTimersByTimeAsync(600);
    early.player.advance();
    expect([early.player.motion, early.player.state.tick]).toEqual(['still', early.player.source.run.end]);

    const late = await ended(0.02, true);
    await late.run(late.handed() + 0.1);
    late.context().state = 'interrupted';
    late.context().onstatechange!();
    expect([late.stage.trouble, late.player.motion]).toEqual([null, 'still']);
  });
  it.each([['届いた後', false], ['届く前', true]] as const)('聴こえ終わってから、「終わり」の知らせが%sに止められても、何も知らせない。次に弾くと、また鳴る（1S-04）', async (_, isLate) => {
    const opened = open('open-pipe-1');
    const { stage, player, context, troubles, run, begin, handed, finish, contexts } = opened;
    player.begin();
    await wait();
    begin();
    await run(handed() - 0.004);
    if (!isLate) finish();
    await run(handed() + 0.03);
    expect([player.motion, player.state.tick]).toEqual(['still', player.source.run.end]);
    troubles.length = 0;
    const first = context();
    first.state = 'interrupted';
    first.onstatechange!();
    expect([stage.trouble, troubles, player.motion]).toEqual([null, [], 'still']);
    player.begin();
    await wait();
    expect([contexts.length, player.isSounding, ordersOf(opened)]).toEqual([2, true, ['play 1', 'play 2']]);
  });
  it('聴こえ終わる直前なら、「終わり」の知らせの前でも、止められたと知らせる', async () => {
    const { stage, player, context, run, begin, handed } = open('open-pipe-1');
    player.begin();
    await wait();
    begin();
    await run(handed() + 0.015); // 遅れは 0.02 秒
    context().state = 'interrupted';
    context().onstatechange!();
    expect([stage.trouble, player.motion]).toEqual(['interrupted', 'move']);
  });
  it('出し終えて、聴こえ終わるのを待つ間に、もう一度弾いても、前の終わりに引きずられない', async () => {
    const opened = await ended(0.2, true);
    const { player, run, handed } = opened;
    player.begin();
    await wait();
    await run(handed() + 0.4);
    expect([player.motion, player.state.tick, ordersOf(opened)]).toEqual(['move', 0, ['play 1', 'play 2']]);
  });
});

describe('音の開始を待っている間の操作（STP-01・STP-03、1C-02）', () => {
  /** 止まっている所から操作したときと、同じ刻みになること */
  const OPERATIONS: Readonly<Record<string, readonly [operate: (player: Player) => void, wanted: (player: Player, tick: number) => number]>> = {
    Step: [(p) => p.step(), ({ source, unit }, tick) => nextMark(source.run, tick, unit)],
    'Step Back': [(p) => p.stepBack(), ({ source, unit }, tick) => previousMark(source.run, tick, unit)],
    Pause: [(p) => p.pause(), (_, tick) => tick],
    描き替え: [(p) => p.advance(), (_, tick) => tick],
    '速さを 1/200x に': [(p) => p.setSpeed(200), (_, tick) => tick],
    'もう一度 1x で動かす': [(p) => { p.pause(); p.resume(); }, (_, tick) => tick],
  };
  it.each(IDS.flatMap((id) => Object.keys(OPERATIONS).map((name) => [id, name] as const)))('%s・%s: 標本に丸めたために、1 刻み前へずれることが無い', (id, name) => {
    const { player } = open(id);
    const { roundTrip, end } = player.source.run;
    const [operate, wanted] = OPERATIONS[name]!;
    for (const unit of UNITS) for (const tick of [...range(0, 65).map((k) => (k * roundTrip) / 16), ...range(1, 40).map((k) => Math.floor((k * end) / 41))]) {
      player.setSpeed(1);
      player.setUnit(unit);
      player.seek(tick);
      player.resume();
      expect([player.isSounding, player.state.tick]).toEqual([true, tick]);
      operate(player);
      expect(player.state.tick, `${unit} ${tick}`).toBe(wanted(player, tick));
    }
  });
  it('鳴り始めの知らせが届いてから、聴こえ始めるまでの間も、始めた刻みのまま', async () => {
    const { player, begin, run, START } = open('string-1');
    const ticks = range(0, 65).map((k) => (k * player.source.run.roundTrip) / 16).filter((tick) => tickAt(player.source.run, Math.round(tick * player.source.run.tickSeconds * 48_000) / 48_000) < tick);
    expect(ticks.length).toBeGreaterThan(5); // 丸めると 1 刻み前になる目盛りが、ほんとうにある
    const tick = ticks[0]!;
    player.seek(tick);
    player.resume();
    await wait();
    begin();
    await run(START + 0.01); // 遅れは 0.02 秒
    expect([player.motion, player.state.tick]).toEqual(['move', tick]);
    player.pause();
    expect(player.state.tick).toBe(tick);
  });
});

describe('音の道具を用意している間に止められたとき（AUD-06、1C-03）', () => {
  /** 読み込みを、`load` を呼ぶまで待たせる */
  function slow() {
    let load = (): void => {};
    const opened = open('string-1', { plan: { loading: () => new Promise<void>((resolve) => (load = resolve)) } });
    const interrupt = (): void => {
      opened.context().state = 'interrupted';
      opened.context().onstatechange?.();
    };
    return { ...opened, interrupt, load: async () => { load(); await wait(); } };
  }
  /** もう一度押すと、新しい道具で鳴る */
  async function recovers(opened: ReturnType<typeof slow>): Promise<void> {
    const made = opened.contexts.length;
    opened.player.begin();
    await wait();
    await opened.load();
    expect([opened.contexts.length, opened.contexts.slice(0, -1).map(({ state }) => state)]).toEqual([made + 1, Array(made).fill('closed')]);
    opened.begin();
    expect([opened.player.isSounding, opened.stage.trouble, opened.context().orders.filter(({ type }) => type === 'play')]).toEqual([true, null, [expect.anything()]]);
  }

  it('わけを知らせ、音なしのまま、ふつうの時計で動かす。もう一度押すと、鳴る', async () => {
    const opened = slow();
    const { player, stage, interrupt, load } = opened;
    player.begin();
    await wait();
    interrupt();
    await load();
    expect([stage.trouble, player.motion, player.isSounding]).toEqual(['interrupted', 'move', false]);
    await vi.advanceTimersByTimeAsync(500);
    player.advance();
    expect(player.state.seconds).toBeCloseTo(0.5, 3);
    await recovers(opened);
  });
  it('待っている間に Pause していたら、何も知らせない。もう一度押すと、鳴る', async () => {
    const opened = slow();
    const { player, stage, interrupt, load } = opened;
    player.begin();
    await wait();
    player.pause();
    interrupt();
    await load();
    expect([stage.trouble, opened.troubles, player.motion]).toEqual([null, [], 'still']);
    await recovers(opened);
  });
  it('止められた後に、用意を待ちながら押し直しても、知らせは 1 回だけ。その次に押すと、鳴る', async () => {
    const opened = slow();
    const { player, stage, interrupt, load } = opened;
    player.begin();
    await wait();
    interrupt();
    player.begin();
    await load();
    expect([stage.trouble, opened.troubles, player.isSounding]).toEqual(['interrupted', ['interrupted'], false]);
    await recovers(opened);
  });
  it('用意ができる前に、また動き出していたら、そのまま鳴る', async () => {
    const opened = slow();
    const { player, stage, interrupt, load, context, begin } = opened;
    player.begin();
    await wait();
    interrupt();
    context().state = 'running';
    await load();
    begin();
    expect([stage.trouble, player.isSounding, opened.contexts.length]).toEqual([null, true, 1]);
  });
});

describe('音の倍率の、基準の大きさ（AUD-03・P73、設計書 8.6）', () => {
  it('「減らない」硬い弦だけ、どの時刻でも越えない上限から決める。ほかの弦と管は、いままでどおり、音の頭から', () => {
    for (const id of IDS) for (const decay of [undefined, null]) {
      const { player, stage } = open(id);
      if (decay === null) player.set('decay', null);
      const { run } = player.source;
      const isEndless = decay === null && id.startsWith('stiff-');
      // 「減らない」に替えると、替える前のものが「前」になる。頭の大きいほうで決める
      const before = player.pair.before?.run;
      const own = isEndless ? ceilingOf(run) : peakOf(run);
      const wanted = Math.max(own, before === undefined || before.blowEnd !== run.blowEnd ? 0 : peakOf(before));
      if (run.blowEnd === null) expect([id, decay, stage.gain]).toEqual([id, decay, 0.5 / wanted]);
      expect([id, decay, ceilingOf(run) > peakOf(run) * 1.01]).toEqual([id, decay, isEndless]);
    }
  });
  it('「減らない」硬い弦を、鳴り終わりまで鳴らしても、出口の頭は 0.5 を越えず、小さくなりすぎもしない', () => {
    const { player, stage } = open('stiff-string-1');
    player.set('at', 5);
    player.set('decay', null);
    const { run } = player.source;
    const sound = renderSound(run, 0, Math.ceil(run.end * run.tickSeconds * SAMPLE_RATE));
    const top = (samples: Float64Array): number => samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    expect(top(sound) * stage.gain).toBeLessThanOrEqual(0.5);
    expect(top(sound) * stage.gain).toBeGreaterThan(0.25); // ほかの音より、6 dB まで小さい（8.6）
  });
});
