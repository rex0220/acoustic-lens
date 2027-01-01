import { describe, expect, it } from 'vitest';
import { kindOf, nextMark, type Run, shapeOf, stateAt } from '../src/engine';
import { SAMPLES } from '../src/samples';
import { FIRST_LOOK } from '../src/share/look';
import { settingsOf } from '../src/share/settings';
import { openIn, sharedFrom } from '../src/ui/model/opened';
import type { Player } from '../src/ui/model/player';
import { sourceOf } from '../src/ui/model/source';
import { randomFrom } from './audio/helpers';
import { stateOf } from './helpers';
import { CLOSED, SCENES, snapshot, STRING, type Studio, studio } from './studio';

// 組み替えと、再生のつなぎ（UI-12〜14・UI-02、AUD-01・AUD-08、AD-22。設計書 5.5 の表と 5.11）

const OPEN = sourceOf(SAMPLES['open-pipe-1'], 'open-pipe-1');
const settings = ({ source }: Player) => settingsOf(source.definition);
/** 見ているものと、聴き比べる相手まで含めた、いまの様子 */
const whole = (player: Player) => {
  const { pair: { before, after, side, last }, source } = player;
  return { ...snapshot(player), side, last, before: before && settingsOf(before.definition), after: settingsOf(after.definition), kind: kindOf(source.definition), base: source.base, shown: player.shown.tick, isGoing: player.isGoing };
};
const isMoving = (scene: string): boolean => /1x|音の開始|遅い速さ/.test(scene);

/** 決まっていない組み替えを始めるやり方。押さえたままか、キーか */
const HOLDS = { 押さえている: true, キー: false } as const;
/** 組み替えのほかに、決まっていないときの操作のすべて（5.5 の表） */
const OPERATIONS: Readonly<Record<string, (player: Player) => void>> = {
  弾く: (p) => p.begin(),
  Pause: (p) => p.pause(),
  Resume: (p) => p.resume(),
  Step: (p) => p.step(),
  'Step Back': (p) => p.stepBack(),
  鳴り始め: (p) => p.jump('start'),
  '1 往復め': (p) => p.jump('trip'),
  鳴り終わり: (p) => p.jump('end'),
  時刻のスライダー: (p) => p.seek(4321),
  '速さ 1x': (p) => p.setSpeed(1),
  '速さ 1/200x': (p) => p.setSpeed(200),
  前の音: (p) => p.listen('before'),
  後の音: (p) => p.listen('after'),
  管にする: (p) => p.turnInto('open'),
  弦にする: (p) => p.turnInto('string'),
  張力を決める: (p) => p.set('tension', 100),
  同じ値を決める: (p) => p.set('length', 0.6),
  長さを戻す: (p) => p.restore('length'),
  'URL をコピー': (p) => void sharedFrom(p, FIRST_LOOK),
};
/** 待たせる操作。待ち時間も変えない */
const WAITING: Readonly<Record<string, (studio: Studio) => void>> = {
  '1 区間の長さ': ({ player }) => player.setUnit('round-trip'),
  視差効果を減らす: ({ player }) => player.setCalm(true),
};

describe('スライダーを動かしている間（UI-12、5.11）', () => {
  for (const [scene, enter] of Object.entries(SCENES)) for (const [how, isHeld] of Object.entries(HOLDS)) {
    it(`${scene} → ${how}: 音を止め、新しい定義の時刻 0 を見せる。決まったら、動いていたなら動かす`, () => {
      const stage = studio();
      enter(stage);
      const { player, clock, after, isPlaying } = stage;
      const wasPlaying = isPlaying();
      expect(after(() => player.adjust('length', 0.6, isHeld))).toEqual(wasPlaying ? ['stop'] : []);
      for (const length of [0.55, 0.605, 0.6]) {
        clock.now += 100;
        player.advance();
        expect(after(() => player.adjust('length', length, isHeld))).toEqual([]);
        expect([settings(player).length, player.state.tick, player.shown, player.motion, player.isFast, player.isSounding]).toEqual([length, 0, player.state, 'still', false, false]);
        expect(shapeOf(player.state, 0)).toEqual(shapeOf(stateOf(player.source.run, 0), 0));
      }
      expect([player.isGoing, player.isBusy]).toEqual([isMoving(scene), !isHeld]);
      expect([player.pair.before, player.pair.side]).toEqual([STRING, 'after']);

      // 決まるまで
      clock.now += 499;
      expect(after(() => player.advance())).toEqual([]);
      expect(player.isGoing).toBe(isMoving(scene));
      clock.now += 1;
      const decided = after(() => (isHeld ? player.settle('length') : player.advance()));
      const shouldPlay = isMoving(scene) && player.speed === 1;
      expect(decided).toEqual(shouldPlay ? ['play 0'] : []);
      expect([player.motion, player.state.tick, isPlaying(), player.isBusy]).toEqual([isMoving(scene) ? 'move' : 'still', 0, shouldPlay, isMoving(scene)]);
      if (shouldPlay) expect(stage.heard()).toBe(player.source);
      expect([settings(player).length, player.pair.last]).toEqual([0.6, 'length']);
    });
  }
  it('押さえている間は、どれだけ待っても決まらない。キーは、最後の操作から 0.5 秒で決まる', () => {
    const { player, pass, calls } = studio();
    player.begin();
    player.adjust('at', 40, true);
    pass(5000);
    expect([player.motion, player.isGoing, calls]).toEqual(['still', true, ['play 0', 'stop']]);
    player.adjust('at', 41, false); // 離した後に、遅れて届いた値
    pass(490, 10);
    player.adjust('at', 42, false);
    pass(490, 10);
    expect(calls).toHaveLength(2);
    pass(20, 10);
    expect([calls.at(-1), settings(player).at, player.motion]).toEqual(['play 0', 42, 'move']);
  });
  it('鳴り終わりまで見た後でも、動かせば、鳴り始めに戻る', () => {
    const { player } = studio();
    player.jump('end');
    player.adjust('length', 0.5, true);
    expect([player.state.tick, player.isGoing]).toEqual([0, false]);
    player.resume();
    expect([player.motion, player.state.tick]).toEqual(['move', 0]);
  });
  it('初めの値に戻して離せば、「前」も「後」も変わらない。時刻は 0 に戻り、動いていたなら動く', () => {
    const { player, calls } = studio();
    player.begin();
    player.adjust('length', 0.6, true);
    player.adjust('length', 0.65, true);
    player.settle('length');
    expect([player.pair.before, player.pair.after, player.motion, calls]).toEqual([null, STRING, 'move', ['play 0', 'stop', 'play 0']]);
  });
  it('別のスライダーを動かすと、先に前のものを決める。動いていたことは、覚えておく。音は鳴らさない', () => {
    const { player, calls } = studio();
    player.begin();
    player.adjust('length', 0.6, false);
    player.adjust('at', 40, false);
    expect([settingsOf(player.pair.before!.definition).length, settings(player), player.isGoing, calls]).toEqual([0.6, { length: 0.6, tension: 80.65, at: 40, decay: 4, diameter: 0.4, stiff: false }, true, ['play 0', 'stop']]);
    player.settle('at');
    expect(calls).toEqual(['play 0', 'stop', 'play 0']);
  });
  it('指 2 本で 2 つのスライダーを押さえ、先に動かしたほうを離しても、後のほうは決まらない（1C-05）', () => {
    for (const [first, second] of [['length', 'at'], ['at', 'length']] as const) {
      const { player, calls, pass, after } = studio();
      const VALUES = { length: 0.6, at: 40 };
      player.begin();
      player.adjust(first, VALUES[first], true);
      player.adjust(second, VALUES[second], true);
      expect(after(() => player.settle(first))).toEqual([]);
      pass(5000);
      expect([calls, player.motion, player.isGoing, settings(player)]).toEqual([[], 'still', true, { length: 0.6, tension: 80.65, at: 40, decay: 4, diameter: 0.4, stiff: false }]);
      expect(player.pair.last).toBe(second);
      expect(after(() => player.settle(second))).toEqual(['play 0']);
      expect(after(() => player.settle(second))).toEqual([]);
    }
  });
  it('弦が 2 本なら、2 本とも変わる。「前」を見ているときに動かしても、見ていたものが「前」になる', () => {
    const { player } = studio(sourceOf(SAMPLES['beats-1'], 'beats-1'));
    player.adjust('length', 0.5, true);
    player.settle('length');
    expect([player.source.definition.bodies.map(({ length }) => length), player.source.base]).toEqual([[0.5, 0.5], 'beats-1']);
    player.listen('before');
    const { source } = player;
    player.adjust('length', 0.8, true);
    player.settle('length');
    expect([player.pair.before, player.pair.side, settings(player).length]).toEqual([source, 'after', 0.8]);
  });
});

describe('決まっていないときの操作（AD-22、1R-05）', () => {
  for (const [scene, enter] of Object.entries(SCENES)) for (const [how, isHeld] of Object.entries(HOLDS)) {
    const begin = (): Studio => {
      const stage = studio();
      enter(stage);
      stage.player.adjust('length', 0.6, isHeld);
      return stage;
    };
    for (const [name, operate] of Object.entries(OPERATIONS)) {
      it(`${scene}・${how} → ${name}: 待って決まった後に操作したのと同じ。音は、多くても 1 回だけ変わる`, () => {
        const [waited, stage] = [begin(), begin()];
        waited.player.settle('length');
        operate(waited.player);
        const calls = stage.after(() => operate(stage.player));
        // 動いている間の Resume は、画面では Pause になっていて、押せない。待たないときは、鳴り始めから動く。どちらも同じ所
        expect(whole(stage.player)).toEqual(whole(waited.player));
        expect(stage.isPlaying()).toBe(waited.isPlaying());
        expect(stage.heard()?.run.end).toBe(waited.heard()?.run.end);
        expect(calls).toEqual(stage.isPlaying() ? ['play 0'] : []); // 決めたときに止めてあるので、止めることは無い
        // もう決まっている。後から 0.5 秒たっても、離しても、何も起きない
        const now = whole(stage.player);
        expect(stage.after(() => stage.player.settle('length'))).toEqual([]);
        expect(whole(stage.player)).toEqual(now);
      });
    }
    for (const [name, operate] of Object.entries(WAITING)) {
      it(`${scene}・${how} → ${name}: 待たせる。決まる時刻も変わらない`, () => {
        const stage = begin();
        const { player, clock } = stage;
        clock.now += 300;
        player.advance();
        const before = whole(player);
        expect(stage.after(() => operate(stage))).toEqual([]);
        expect({ ...whole(player), unit: before.unit }).toEqual(before);
        expect(player.isBusy).toBe(!isHeld);
        clock.now += 199;
        player.advance();
        expect(whole(player).motion).toBe('still');
        clock.now += 1;
        if (isHeld) player.settle('length');
        else player.advance();
        expect([player.motion, player.isBusy]).toEqual(isMoving(scene) ? ['move', true] : ['still', false]);
      });
    }
    it(`${scene}・${how} → 別の実験: 捨てる。時刻 0 で止まる`, () => {
      const stage = begin();
      expect(stage.after(() => stage.player.open(CLOSED, OPEN))).toEqual([]);
      expect([stage.player.pair, stage.player.motion, stage.player.isGoing, stage.player.state.tick]).toEqual([{ before: OPEN, after: CLOSED, side: 'after', last: null }, 'still', false, 0]);
      stage.pass(1000);
      expect([stage.player.source, stage.player.motion, stage.calls]).toEqual([CLOSED, 'still', []]);
    });
    it(`${scene}・${how} → 共有 URL を開く: 捨てる。URL の時刻で止まる`, () => {
      const stage = begin();
      expect(stage.after(() => openIn(stage.player, { after: CLOSED, before: OPEN, side: 'before', tick: 777, look: FIRST_LOOK, unit: 'tenth' }))).toEqual([]);
      const { player } = stage;
      const opened = [{ before: OPEN, after: CLOSED, side: 'before', last: null }, 'still', false, 777, 'tenth'];
      expect([player.pair, player.motion, player.isGoing, player.state.tick, player.unit]).toEqual(opened);
      stage.pass(1000);
      expect([player.pair, player.motion, player.isGoing, player.state.tick, player.unit, ...stage.calls]).toEqual(opened);
    });
  }
  it('Step は 0 から次の目盛りへ進み、Step Back は動かない', () => {
    const { player } = studio();
    player.seek(5000);
    player.adjust('length', 0.6, true);
    player.step();
    expect(player.state.tick).toBe(nextMark(player.source.run, 0, 'eighth'));
  });
});

describe('種類の変更・数の欄・戻すボタン（UI-12・UI-13）', () => {
  const CHANGES: Readonly<Record<string, readonly [change: (player: Player) => void, check: (player: Player) => void]>> = {
    種類: [(p) => p.turnInto('closed'), (p) => expect([kindOf(p.source.definition), p.source.base]).toEqual(['closed', 'closed-pipe-1'])],
    数の欄: [(p) => p.set('tension', 77.7), (p) => expect(settings(p).tension).toBe(77.7)],
    減らない: [(p) => p.set('decay', null), (p) => expect(settings(p).decay).toBeNull()],
  };
  for (const [scene, enter] of Object.entries(SCENES)) for (const [name, [change, check]] of Object.entries(CHANGES)) {
    it(`${scene} → ${name}: 時刻 0 に戻り、動いていたなら動く。音は、多くても 1 回だけ変わる`, () => {
      const stage = studio();
      enter(stage);
      const { player } = stage;
      const [{ speed, unit }, wasPlaying] = [snapshot(player), stage.isPlaying()];
      const calls = stage.after(() => change(player));
      check(player);
      const isGoing = isMoving(scene);
      expect([snapshot(player), player.shown]).toEqual([{ motion: isGoing ? 'move' : 'still', speed, unit, tick: 0, isFast: isGoing && speed === 1 }, player.state]);
      expect(calls).toEqual(isGoing && speed === 1 ? ['play 0'] : wasPlaying ? ['stop'] : []);
      expect([player.pair.before, player.pair.side]).toEqual([STRING, 'after']);
    });
    it(`${scene} → いまと同じ値: 何も変えない`, () => {
      const stage = studio();
      enter(stage);
      const { player } = stage;
      const [before, shown] = [whole(player), player.shown];
      for (const same of [() => player.turnInto('string'), () => player.set('length', 0.65), () => player.restore('at')]) expect(stage.after(same)).toEqual([]);
      expect([whole(player), player.shown, player.pair.before]).toEqual([before, shown, null]);
    });
  }
  it('戻すと、その値だけが標準になる。直前のものが「前」になる', () => {
    const { player } = studio();
    player.set('length', 0.5);
    player.set('decay', 2);
    player.restore('length');
    expect([settings(player), settingsOf(player.pair.before!.definition).length, player.pair.last]).toEqual([{ length: 0.65, tension: 80.65, at: 23, decay: 2, diameter: 0.4, stiff: false }, 0.5, null]);
  });
});

describe('「前の音」「後の音」（UI-14）', () => {
  for (const [scene, enter] of Object.entries(SCENES)) for (const side of ['before', 'after'] as const) {
    it(`${scene} → ${side}: 見る側を替え、1x で、鳴り始めから鳴らす`, () => {
      const stage = studio(OPEN);
      stage.player.open(CLOSED, OPEN);
      enter(stage);
      const { player } = stage;
      expect(stage.after(() => player.listen(side))).toEqual(['play 0']);
      expect([player.source, stage.heard(), player.speed, player.motion, player.state.tick]).toEqual(side === 'before' ? [OPEN, OPEN, 1, 'move', 0] : [CLOSED, CLOSED, 1, 'move', 0]);
      expect([player.pair.before, player.pair.after]).toEqual([OPEN, CLOSED]);
    });
  }
  it('「前」が無ければ、何もしない', () => {
    const { player, calls } = studio();
    player.seek(100);
    player.listen('before');
    expect([player.state.tick, player.motion, calls]).toEqual([100, 'still', []]);
  });
  it('聴き比べても、続けての変更は終わらない', () => {
    const { player } = studio();
    player.adjust('length', 0.6, true);
    player.settle('length');
    player.listen('before');
    player.listen('after');
    player.adjust('length', 0.5, true);
    player.settle('length');
    expect(player.pair.before).toBe(STRING);
  });
});

describe('組み替えたものを計算できないとき（ENG-07）', () => {
  /** 長さ 0.5 m より短い弦を、計算できないことにする */
  const read: typeof stateAt = (run: Run, tick) => (run.bodies[0]!.length < 0.5 ? { ok: false, reason: 'not-finite' } : stateAt(run, tick));
  it('組み替える前に戻して、止めて、知らせる', () => {
    for (const change of [(p: Player) => p.set('length', 0.4), (p: Player) => p.adjust('length', 0.4, true), (p: Player) => {
      p.adjust('length', 0.6, true);
      p.adjust('length', 0.4, true);
    }]) {
      const { player, pass, isPlaying } = studio(STRING, { read });
      player.begin();
      pass(300);
      const { tick } = player.state;
      change(player);
      expect([player.source, player.pair.before, player.state.tick, player.motion, player.isGoing, player.hasFailed, isPlaying()]).toEqual([STRING, null, tick, 'still', false, true, false]);
      player.set('length', 0.7);
      expect([player.hasFailed, settings(player).length]).toEqual([false, 0.7]);
    }
  });
});

describe('でたらめな順（AD-22）', () => {
  it('どの順でも、音は多くても 1 回だけ変わり、鳴っているのは、いつも見ている側（300 通り）', () => {
    const operations = Object.values(OPERATIONS);
    for (let seed = 1; seed <= 300; seed++) {
      const random = randomFrom(seed * 104_729);
      const stage = studio(seed % 2 ? STRING : OPEN);
      const { player } = stage;
      for (let i = 0; i < 25; i++) {
        if (random(3) === 0) stage.pass(random(900), 1 + random(60));
        const isString = kindOf(player.source.definition) === 'string';
        const each = random(operations.length + 6);
        const calls = stage.after(() => {
          if (each < operations.length) {
            if (isString || each !== Object.keys(OPERATIONS).indexOf('張力を決める')) operations[each]!(player);
          } else if (each < operations.length + 5) {
            const isAt = isString && random(2) === 0;
            player.adjust(isAt ? 'at' : 'length', isAt ? 20 + random(20) : 0.5 + random(20) / 100, random(2) === 0);
          }
          else player.settle(random(2) === 0 ? 'at' : 'length');
        });
        expect(calls.length).toBeLessThanOrEqual(1);
        const { pair, source, state, shown, motion, speed } = player;
        expect(source).toBe(pair.side === 'before' ? pair.before : pair.after);
        expect(shapeOf(state, 0)).toEqual(shapeOf(stateOf(source.run, state.tick), 0));
        if (motion !== 'step') expect(shown).toBe(state);
        if (player.isSounding) expect([stage.heard(), motion, speed]).toEqual([source, 'move', 1]);
        else expect(stage.isPlaying()).toBe(false);
      }
    }
  });
});
