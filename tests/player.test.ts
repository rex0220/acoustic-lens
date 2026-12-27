import { describe, expect, it } from 'vitest';
import { nextMark, previousMark, type Run, stateAt } from '../src/engine';
import { EXPERIMENTS, SAMPLES } from '../src/samples';
import { createPlayer, JUMPS, type Player, type Sounder, type Source, sourceOf, SPEEDS, UNITS } from '../src/ui/model/player';
import { randomFrom } from './audio/helpers';

// 再生（STP-01〜08、UI-02、AUD-04〜06・08。設計書 5.5）。時計と音は、まねたものを渡す。

const STRING = sourceOf(SAMPLES['string-1']);
const CLOSED = sourceOf(SAMPLES['closed-pipe-1']);

/** まねた時計と音。音は、`wait` ミリ秒待ってから鳴り始め、時計どおりに進む */
function studio(first: Source = STRING, { read = stateAt }: { read?: typeof stateAt } = {}) {
  const clock = { now: 1000, wait: 20 };
  const calls: string[] = [];
  let playing: { source: Source; from: number; since: number } | null = null;
  const secondsOf = (run: Run): number => run.end * run.tickSeconds;
  const place = (): number | null => {
    if (playing === null) return null;
    const { source: { run }, from, since } = playing;
    const seconds = from + Math.max(0, clock.now - since - clock.wait) / 1000;
    if (seconds < secondsOf(run) + 0.03) return Math.min(seconds, secondsOf(run));
    playing = null; // 「終わり」の知らせが届いた後
    return null;
  };
  const sounder: Sounder = {
    play(source, tick) {
      calls.push(`play ${tick}`);
      playing = { source, from: tick * source.run.tickSeconds, since: clock.now };
    },
    stop() {
      calls.push('stop');
      const at = place();
      playing = null;
      return at;
    },
    place,
  };
  const player = createPlayer(first, { sounder, now: () => clock.now, read });
  return {
    player, clock, calls,
    isPlaying: () => playing !== null,
    /** 音を出せなくなった */
    breakSound(): void {
      const at = place() ?? 0;
      playing = null;
      player.silence(at);
    },
    /** 描き替えながら進める */
    pass(milliseconds: number, each = 16): void {
      for (let left = milliseconds; left > 0; left -= each) {
        clock.now += Math.min(each, left);
        player.advance();
      }
    },
    /** 呼んだ音の操作を、忘れてから行う */
    after(change: () => void): readonly string[] {
      calls.length = 0;
      change();
      return [...calls];
    },
  };
}
type Studio = ReturnType<typeof studio>;
const snapshot = ({ motion, speed, unit, state, isFast }: Player) => ({ motion, speed, unit, tick: state.tick, isFast });

describe('始まり（AUD-01）', () => {
  it('開いただけでは、止まっていて、音に触れない', () => {
    const { player, calls } = studio();
    expect([snapshot(player), player.shown.tick, calls]).toEqual([{ motion: 'still', speed: 1, unit: 'eighth', tick: 0, isFast: false }, 0, []]);
    player.advance();
    expect(calls).toEqual([]);
  });
  it('4 つの実験の定義は、どれも読める。読めない定義は、わけを付けて断る', () => {
    for (const { before, after } of EXPERIMENTS) for (const id of [before, after]) if (id !== null) expect(sourceOf(SAMPLES[id]).definition).toBe(SAMPLES[id]);
    expect(() => sourceOf({ ...SAMPLES['string-1'], version: 2 })).toThrow(/version/);
  });
});

/** 場面。どの操作も、このすべてで試す。tick は、操作の時の時刻（動いていれば、止めた時の時刻） */
const SCENES: Readonly<Record<string, (studio: Studio) => void>> = {
  '鳴り始めで止まっている': () => undefined,
  '途中で止まっている': ({ player }) => player.seek(1003),
  '鳴り終わりで止まっている': ({ player }) => player.jump('end'),
  '1x で鳴っている': ({ player, pass }) => {
    player.begin();
    pass(500);
  },
  '音の開始を待っている': ({ player, pass }) => {
    player.seek(700);
    player.resume();
    pass(10, 5);
  },
  '音なしの 1x': ({ player, pass, breakSound }) => {
    player.begin();
    pass(300);
    breakSound();
    pass(100);
  },
  '遅い速さで動いている': ({ player, pass }) => {
    player.setSpeed(200);
    player.begin();
    pass(500);
  },
  'Step の途中': ({ player, pass }) => {
    player.seek(1003);
    player.step();
    pass(100);
  },
};
/** 操作と、その後の時刻と動き（設計書 5.5 の表）。before は、操作の前の時刻。`Step` の途中なら、着く先 */
interface Outcome {
  readonly tick: number;
  readonly motion: Player['motion'];
}
const OPERATIONS: Readonly<Record<string, { readonly run: (player: Player) => void; readonly expected: (before: number, was: Player['motion'], run: Run) => Outcome }>> = {
  弾く: { run: (p) => p.begin(), expected: () => ({ tick: 0, motion: 'move' }) },
  Pause: { run: (p) => p.pause(), expected: (tick) => ({ tick, motion: 'still' }) },
  Resume: { run: (p) => p.resume(), expected: (tick, _, { end }) => ({ tick, motion: tick === end ? 'still' : 'move' }) },
  Step: { run: (p) => p.step(), expected: (tick, _, run) => ({ tick: nextMark(run, tick, 'eighth'), motion: tick === run.end ? 'still' : 'step' }) },
  'Step Back': { run: (p) => p.stepBack(), expected: (tick, _, run) => ({ tick: previousMark(run, tick, 'eighth'), motion: 'still' }) },
  鳴り始め: { run: (p) => p.jump('start'), expected: () => ({ tick: 0, motion: 'still' }) },
  '1 往復め': { run: (p) => p.jump('trip'), expected: (_, __, { roundTrip }) => ({ tick: roundTrip, motion: 'still' }) },
  鳴り終わり: { run: (p) => p.jump('end'), expected: (_, __, { end }) => ({ tick: end, motion: 'still' }) },
  時刻のスライダー: { run: (p) => p.seek(4321), expected: () => ({ tick: 4321, motion: 'still' }) },
  別の実験: { run: (p) => p.open(CLOSED), expected: () => ({ tick: 0, motion: 'still' }) },
  ...Object.fromEntries(SPEEDS.map((speed) => [`速さ 1/${speed}`, { run: (p: Player) => p.setSpeed(speed), expected: (tick: number, was: Player['motion'], { end }: Run): Outcome => ({ tick, motion: was === 'move' && tick !== end ? 'move' : 'still' }) }])),
};
/** 変わらない操作。`Step` の途中も続ける */
const UNITS_ONLY = Object.fromEntries(UNITS.map((unit) => [`1 区間 ${unit}`, (p: Player) => p.setUnit(unit)]));

describe('操作の後の時刻と動き、音の始めと止め（5.5 の表、AD-22）', () => {
  for (const [scene, enter] of Object.entries(SCENES)) {
    for (const [name, { run, expected }] of Object.entries(OPERATIONS)) {
      it(`${scene} → ${name}`, () => {
        // 時計だけを止めて、同じ場面を 2 つ作る。1 つは、止めた時刻を知るために使う
        const [stopped, stage] = [studio(), studio()];
        enter(stopped);
        enter(stage);
        const { player } = stage;
        const [was, wasPlaying, before] = [player.motion, stage.isPlaying(), snapshot(player)];
        stopped.player.pause();
        const { tick } = stopped.player.state;

        const calls = stage.after(() => run(player));
        const wanted = expected(tick, was, STRING.run);
        // 同じ速さを選んだだけなら、動いているものは、そのまま。動いている間の Resume は、画面では Pause になっていて、押せない
        const isSame = was === 'move' && (name === `速さ 1/${before.speed}` || name === 'Resume');
        expect(snapshot(player)).toMatchObject(isSame ? before : wanted);

        // 音は、多くても 1 回だけ、始めるか止める。1x で動いているときだけ、鳴っている
        const shouldPlay = isSame ? wasPlaying : player.motion === 'move' && player.speed === 1;
        expect(calls.length).toBeLessThanOrEqual(1);
        expect(stage.isPlaying()).toBe(shouldPlay);
        if (shouldPlay && !isSame) expect(calls).toEqual([`play ${player.state.tick}`]);
        if (wasPlaying && !shouldPlay) expect(calls).toEqual(['stop']);
        if (!wasPlaying && !shouldPlay) expect(calls).toEqual([]);
        // `Step` の途中のほかは、見せる状態と、いまの状態が同じ
        if (player.motion !== 'step') expect(player.shown).toBe(player.state);
      });
    }
    for (const [name, run] of Object.entries(UNITS_ONLY)) {
      it(`${scene} → ${name}: 何も変えない`, () => {
        const { player, after } = (() => {
          const made = studio();
          enter(made);
          return made;
        })();
        const [before, shown] = [snapshot(player), player.shown];
        expect(after(() => run(player))).toEqual([]);
        expect({ ...snapshot(player), unit: before.unit }).toEqual(before);
        expect(player.shown).toBe(shown);
      });
    }
  }

  it('でたらめな順に操作しても、いつも表のとおりで、音は多くても 1 回だけ変わる（200 通り）', () => {
    const operations = Object.values(OPERATIONS).map(({ run }) => run);
    for (let seed = 1; seed <= 200; seed++) {
      const random = randomFrom(seed * 7919);
      const stage = studio(seed % 2 ? STRING : CLOSED);
      for (let i = 0; i < 25; i++) {
        const { player } = stage;
        if (random(3) === 0) stage.pass(random(900), 1 + random(60));
        const operation = random(operations.length + UNITS.length);
        const calls = stage.after(() => (operation < operations.length ? operations[operation]!(player) : player.setUnit(UNITS[operation - operations.length]!)));
        expect(calls.length).toBeLessThanOrEqual(1);
        const { state, shown, motion, speed, source: { run } } = player;
        if (player.isSounding) expect([motion, speed, stage.isPlaying()]).toEqual(['move', 1, true]);
        expect(player.isFast).toBe(motion === 'move' && speed === 1);
        expect(state.tick).toBeGreaterThanOrEqual(0);
        expect(state.tick).toBeLessThanOrEqual(run.end);
        if (motion === 'move') expect(state.tick).toBeLessThan(run.end);
        if (motion !== 'step') expect(shown).toBe(state);
        if (random(20) === 0) stage.breakSound();
      }
    }
  });
});

describe('Step と Step Back（STP-01〜05、5.5）', () => {
  it('1 区間ずつ進み、同じ目盛りを戻る。戻した状態は、初めて着いたときと同じ', () => {
    for (const unit of UNITS) {
      const { player, pass } = studio(CLOSED);
      player.setUnit(unit);
      const seen: number[] = [0];
      for (let i = 0; i < 3; i++) {
        player.step();
        pass(1100);
        expect(player.motion).toBe('still');
        seen.push(player.state.tick);
      }
      const { run } = CLOSED;
      expect(seen).toEqual(unit === 'tenth' ? [1, 2, 3].reduce((all, k) => [...all, Math.round(k / 10 / run.tickSeconds)], [0]) : [0, 1, 2, 3].map((k) => k * (unit === 'eighth' ? run.roundTrip / 16 : run.roundTrip)));
      for (const tick of [...seen].reverse().slice(1)) {
        player.stepBack();
        expect(player.state.tick).toBe(tick);
      }
    }
  });

  it('途中の刻みを、1/8 は 0.3 秒、1 往復は 1 秒で、順に見せる。時刻は、着く先のまま', () => {
    for (const [unit, time] of [['eighth', 300], ['round-trip', 1000]] as const) {
      const { player, clock, pass } = studio();
      player.setUnit(unit);
      player.step();
      const { tick } = player.state;
      const seen = [player.shown.tick];
      for (let at = 10; at < time; at += 10) {
        pass(10);
        expect([player.motion, player.state.tick]).toEqual(['step', tick]);
        expect(player.shown.tick).toBe(Math.round((tick * at) / time));
        expect(player.shown.seconds).toBe(player.shown.tick * STRING.run.tickSeconds);
        seen.push(player.shown.tick);
      }
      expect(seen[0]).toBe(0);
      expect(new Set(seen).size).toBeGreaterThan(20);
      clock.now += 10;
      player.advance();
      expect([player.motion, player.shown]).toEqual(['still', player.state]);
    }
  });
  it('0.1 秒は、途中を見せずに、すぐ着く', () => {
    const { player } = studio();
    player.setUnit('tenth');
    player.step();
    expect([player.motion, player.shown.tick]).toEqual(['still', Math.round(0.1 / STRING.run.tickSeconds)]);
  });
  it('途中でもう一度押すと、着いた先から、次へ進む', () => {
    const { player, pass } = studio();
    player.step();
    pass(100);
    const first = player.state.tick;
    player.step();
    expect([player.shown.tick, player.state.tick]).toEqual([first, 2 * first]);
  });
  it('動いているときに押すと、止めた所から、次の目盛りへ進む', () => {
    const { player, clock, pass, calls } = studio();
    player.begin();
    pass(320);
    clock.now += 7; // 描き替えの前に押す
    player.step();
    const stopped = Math.round(0.307 / STRING.run.tickSeconds);
    expect(player.shown.tick).toBe(stopped);
    expect([player.state.tick, player.motion, calls]).toEqual([nextMark(STRING.run, stopped, 'eighth'), 'step', ['play 0', 'stop']]);
  });
  it('鳴り終わりでは進まず、鳴り始めでは戻らない（STP-03・05）', () => {
    const { player } = studio();
    player.stepBack();
    expect(player.state.tick).toBe(0);
    player.jump('end');
    player.step();
    expect([player.state.tick, player.motion]).toEqual([STRING.run.end, 'still']);
    // 1 つ手前からは、鳴り終わりで止まる
    player.seek(STRING.run.end - 1);
    player.step();
    expect(player.state.tick).toBe(STRING.run.end);
  });
});

describe('動いている間の時刻（AUD-05、5.4・5.5）', () => {
  it('1x では、音の側の時計で動く。鳴り始めるまでは、始めた所で待つ', () => {
    const { player, clock } = studio();
    player.seek(5000);
    player.resume();
    clock.now += 20;
    player.advance();
    expect([player.state.tick, player.isSounding, player.isFast]).toEqual([5000, true, true]);
    clock.now += 400;
    player.advance();
    expect(player.state.tick).toBe(Math.round(5000 + 0.4 / STRING.run.tickSeconds));
  });
  it('遅い速さでは、ふつうの時計で動く。描き替えの間が空いても、時刻は遅れない', () => {
    for (const speed of [200, 1000] as const) {
      const [often, rarely] = [studio(), studio()];
      for (const { player } of [often, rarely]) {
        player.setSpeed(speed);
        player.begin();
        expect([player.isSounding, player.isFast]).toEqual([false, false]);
      }
      often.pass(3000, 7);
      rarely.pass(3000, 1500);
      expect(often.player.state.tick).toBe(rarely.player.state.tick);
      expect(often.player.state.tick).toBe(Math.round(3 / speed / STRING.run.tickSeconds));
      expect(often.calls).toEqual([]);
    }
  });
  it('1/200x では、標準の弦の 1 往復が、0.9 秒になる', () => {
    const { player, pass } = studio();
    player.setSpeed(200);
    player.begin();
    pass(909);
    expect(Math.abs(player.state.tick - STRING.run.roundTrip)).toBeLessThanOrEqual(1);
  });
  it('動いている途中で速さを替えると、その時刻から続く。1x にしたときだけ鳴る', () => {
    const { player, pass, calls } = studio();
    player.setSpeed(1000);
    player.begin();
    pass(2000);
    player.setSpeed(1);
    const { tick } = player.state;
    expect([tick, calls]).toEqual([Math.round(0.002 / STRING.run.tickSeconds), [`play ${tick}`]]);
    pass(500);
    player.setSpeed(200);
    expect([calls.at(-1), Math.round(player.state.seconds * 1000)]).toEqual(['stop', 482]);
    const after = player.state.tick;
    pass(200);
    expect(player.state.tick).toBe(after + Math.round(0.001 / STRING.run.tickSeconds));
  });
  it('鳴り終わりに着いたら止まる。音は、ひとりでに終わるので、止めない（STP-05）', () => {
    for (const speed of [1, 200] as const) {
      const { player, pass, calls } = studio(CLOSED);
      player.setSpeed(speed);
      player.seek(CLOSED.run.end - 200);
      player.resume();
      pass(3000);
      expect([player.state.tick, player.motion, calls.includes('stop')]).toEqual([CLOSED.run.end, 'still', false]);
    }
  });
  it('描き替えの間に鳴り終わって、音の側が「もう無い」と返しても、鳴り終わりで止まる', () => {
    for (const change of [(p: Player) => p.advance(), (p: Player) => p.pause()]) {
      const { player, clock } = studio(CLOSED);
      player.begin();
      clock.now += 5000;
      change(player);
      expect([player.state.tick, player.motion]).toEqual([CLOSED.run.end, 'still']);
    }
  });
  it('Resume は、鳴り始めでは「弾く」と同じ。鳴り終わりでは動かない', () => {
    const [one, other] = [studio(), studio()];
    one.player.resume();
    other.player.begin();
    expect([snapshot(one.player), one.calls]).toEqual([snapshot(other.player), other.calls]);
    one.player.jump('end');
    one.player.resume();
    expect([one.player.motion, one.calls]).toEqual(['still', ['play 0', 'stop']]);
  });
  it('時刻のスライダーで、すべての刻みに移れる（STP-04）', () => {
    const { player } = studio(CLOSED);
    for (let tick = 0; tick <= CLOSED.run.end; tick += tick < 500 ? 1 : 997) {
      player.seek(tick);
      expect(player.state.tick).toBe(tick);
    }
  });
  it('移る先は、時刻 0、1 往復、鳴り終わり（STP-08）', () => {
    const { player } = studio();
    expect(JUMPS.map((to) => {
      player.jump(to);
      return player.state.tick;
    })).toEqual([0, STRING.run.roundTrip, STRING.run.end]);
  });
});

describe('音を出せないとき（AUD-06）', () => {
  it('聴こえていた所から、音なしのまま進み、鳴り終わりで止まる。もう一度「たたく」と、音もやり直す', () => {
    const { player, clock, pass, breakSound, calls } = studio(CLOSED);
    player.begin();
    pass(120);
    breakSound();
    expect([player.motion, player.isSounding, player.isFast]).toEqual(['move', false, true]);
    clock.now += 200;
    player.advance();
    expect(Math.round(player.state.seconds * 1000)).toBe(300);
    pass(300);
    expect([player.state.tick, player.motion]).toEqual([CLOSED.run.end, 'still']);
    player.begin();
    expect([player.isSounding, calls]).toEqual([true, ['play 0', 'play 0']]);
  });
  it('音の側が知らせた所が、見せていた時刻より前でも、戻さない', () => {
    const { player, pass } = studio();
    player.begin();
    pass(520);
    const { tick } = player.state;
    player.silence(0.45);
    pass(30);
    expect(player.state.tick).toBe(tick); // 追いつくまで待つ
    pass(40);
    expect(Math.round(player.state.seconds * 1000)).toBe(520);
  });
  it('止まっているときに知らされても、動き出さない', () => {
    const { player, clock } = studio();
    player.silence(0.3);
    clock.now += 100;
    player.advance();
    expect(snapshot(player)).toMatchObject({ motion: 'still', tick: 0 });
  });
});

describe('「視差効果を減らす」（UI-15）', () => {
  it('Step の途中を見せない。途中で選んだら、すぐ着く', () => {
    const { player, pass } = studio();
    player.step();
    pass(100);
    player.setCalm(true);
    expect([player.motion, player.shown, player.isCalm]).toEqual(['still', player.state, true]);
    player.step();
    expect([player.motion, player.shown]).toEqual(['still', player.state]);
    // 人が選んで動かすものは、残す
    player.setSpeed(200);
    player.resume();
    expect(player.motion).toBe('move');
    player.setCalm(false);
    expect([player.motion, player.isCalm]).toEqual(['move', false]);
  });
});

describe('計算できないとき（ENG-07）', () => {
  /** 時刻 1,000 から先を、計算できないことにする */
  const read: typeof stateAt = (run, tick) => (tick < 1000 ? stateAt(run, tick) : { ok: false, reason: 'not-finite' });
  it('最後に計算できた定義と時刻のまま止めて、知らせる。別の時刻を計算できたら、知らせが消える', () => {
    const { player, calls } = studio(STRING, { read });
    player.seek(900);
    player.seek(2000);
    expect([player.state.tick, player.motion, player.hasFailed]).toEqual([900, 'still', true]);
    player.setSpeed(200); // 時刻も定義も変えない操作では、消えない
    player.setSpeed(1);
    player.pause();
    expect(player.hasFailed).toBe(true);
    player.stepBack();
    expect([player.hasFailed, calls]).toEqual([false, []]);
  });
  it('動いている途中なら、音も止める', () => {
    for (const speed of [1, 200] as const) {
      const { player, pass, calls, isPlaying } = studio(STRING, { read });
      player.setSpeed(speed);
      player.begin();
      pass(4000);
      expect(player.state.tick).toBeLessThan(1000);
      expect([player.motion, player.hasFailed, isPlaying(), calls]).toEqual(['still', true, false, speed === 1 ? ['play 0', 'stop'] : []]);
    }
  });
  it('計算できない定義は、開かない', () => {
    const { player } = studio(STRING, { read: (run, tick) => (run === CLOSED.run ? { ok: false, reason: 'not-finite' } : stateAt(run, tick)) });
    player.seek(77);
    player.open(CLOSED);
    expect([player.source, player.state.tick, player.hasFailed]).toEqual([STRING, 77, true]);
  });
});
