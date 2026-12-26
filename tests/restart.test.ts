import { describe, expect, it } from 'vitest';
import { type Json, pipe, readingsOf, runOf, stateOf, string } from './helpers';

describe('鳴らし直しと組み替え（DEF-05、STP-03・06・07、ENG-08）', () => {
  it('途中まで鳴らした後に時刻 0 へ戻すと、初めての時刻 0 と全部の値が同じ。行きつ戻りつしても同じ', () => {
    for (const json of [string(), pipe(), pipe({ left: 'closed' })]) {
      const run = runOf(json);
      const fresh = (tick: number): unknown => readingsOf(stateOf(runOf(json), tick));
      for (const tick of [0, 1, 300, run.end, 40, 12_000, 299, 0]) expect(readingsOf(stateOf(run, tick)), String(tick)).toEqual(fresh(tick));
    }
  });

  it('組み替えると新しい Run になり、前の定義の値が残らない', () => {
    const list: Json[] = [string(), string({ decay: 1 }), pipe(), pipe({ left: 'closed' }), string()];
    const alone = list.map((json) => readingsOf(stateOf(runOf(json), 500)));
    const runs = list.map((json) => runOf(json));
    // 交互に鳴らしても、1 つだけ鳴らしたときと同じ
    for (const tick of [900, 0, 500]) runs.forEach((run) => stateOf(run, tick));
    runs.forEach((run, i) => expect(readingsOf(stateOf(run, 500))).toEqual(alone[i]));
    expect(alone[0]).toEqual(alone[4]);
    expect(alone[0]).not.toEqual(alone[1]);
  });
});
