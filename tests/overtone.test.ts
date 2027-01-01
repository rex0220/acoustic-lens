import { describe, expect, it } from 'vitest';
import { harmonicShapeOf, harmonicsOf, steadyOf } from '../src/engine';
import { isSilent, SILENT } from '../src/explain';
import { OVERTONES } from '../src/share/look';
import { SAMPLES } from '../src/samples';
import { barPath, isCramped, LEVELS, levelScale, levelStrideFor, placesFor, strideFor } from '../src/ui/model/bars';
import { headOf, overtoneStateOf, overtoneTimes, singleOf } from '../src/ui/model/overtone';
import { sourceOf } from '../src/ui/model/source';
import { reachOf } from '../src/ui/model/plot';
import { blown, HARDEST, instrument, type Json, pipe, range, stateOf, string, wire } from './helpers';

// 倍音 1 つだけの形（UI-05、P15。設計書 5.7）と、倍音の棒の形（UI-08。5.8）

const runOf = (...bodies: Json[]) => sourceOf(instrument(bodies)).run;
const STRING = sourceOf(SAMPLES['string-1']).run;
const OPEN = sourceOf(SAMPLES['open-pipe-1']).run;
const CLOSED = sourceOf(SAMPLES['closed-pipe-1']).run;
const MIDDLE = runOf(string({ pluck: { at: 50, height: 3 } }));

describe('「ほぼ 0」の境目（UI-08）', () => {
  it('−50 dB ちょうどは鳴っている。それより小さければ「ほぼ 0」', () => {
    expect(SILENT).toBe(-50);
    expect([0, -49.99, -50, -50.0001, -180].map(isSilent)).toEqual([false, false, false, true, true]);
  });
});

describe('倍音 1 つだけの形の倍率（UI-05、P15）', () => {
  it('たたき終わりから後の、どの時刻の形も、使える高さに収まる。2% より小さくは出ない', () => {
    for (const run of [STRING, OPEN, CLOSED, MIDDLE, runOf(pipe(HARDEST)), runOf(string({ decay: null })), runOf(string(), string({ tension: 90 })), runOf(wire()), runOf(wire({ diameter: 1.2, length: 0.2, tension: 20, decay: null, pluck: { at: 5, height: 3 } }))]) {
      for (const n of OVERTONES) {
        if (harmonicShapeOf(stateOf(run, 0), 0, n) === null) continue;
        const head = headOf(run, n);
        if (head < 1e-12) continue; // 節を弾いた倍音。計算の丸めだけが残っている
        const times = overtoneTimes(run, n, 100, 1000);
        const step = Math.max(1, Math.floor(run.roundTrip / n / 37));
        let top = 0;
        for (const tick of [...range(run.tapEnd, 120, step), ...range(run.tapEnd, 40, Math.floor((run.end - run.tapEnd) / 41))]) {
          run.bodies.forEach((_, index) => (top = Math.max(top, reachOf(harmonicShapeOf(stateOf(run, tick), index, n)!.shape))));
        }
        expect(top * 0.98).toBeLessThanOrEqual(head);
        if (times > 1) expect(top * 1000 * times).toBeLessThanOrEqual(100);
      }
    }
  });
  it('大きさが 0 の倍音でも、止まらずに 1 倍を返す', () => {
    expect(headOf(CLOSED, 2)).toBe(0);
    expect(overtoneTimes(CLOSED, 2, 100, 1000)).toBe(1);
    expect(headOf(MIDDLE, 2)).toBeLessThan(1e-15); // 節を弾いた倍音には、丸めだけが残る
    expect(overtoneTimes(MIDDLE, 2, 100, 1000)).toBeLessThanOrEqual(1e7);
  });
  it('弦が 2 本なら、大きいほうの頭で決める。どちらが 1 本目でも同じ', () => {
    const [loud, soft] = [string(), string({ pluck: { at: 50, height: 3 } })];
    for (const n of [2, 4] as const) {
      expect(headOf(runOf(soft, loud), n)).toBeCloseTo(headOf(runOf(loud), n), 9);
      expect(headOf(runOf(loud, soft), n)).toBeCloseTo(headOf(runOf(loud), n), 9);
    }
  });
  it('管では、まだ波の無い時刻 0 でなく、たたき終わりから調べる（1A-10）', () => {
    for (const run of [OPEN, CLOSED, runOf(pipe(HARDEST))]) for (const n of [1, 3, 5] as const) {
      const heads = range(run.tapEnd, 200, Math.max(1, Math.round(run.roundTrip / n / 90))).map((tick) => reachOf(harmonicShapeOf(stateOf(run, Math.min(tick, run.end)), 0, n)!.shape));
      const top = Math.max(...heads);
      expect(headOf(run, n)).toBeLessThanOrEqual(top * 1.001);
      expect(headOf(run, n)).toBeGreaterThanOrEqual(top * 0.98);
    }
  });
  it('吹く管では、続いている音の 1 周期から決める。続いている間のどの時刻の形も収まり、鳴っている倍音は、小さすぎない（7.8）', () => {
    for (const [json, sounding] of [[blown(100), [1, 3]], [blown(500), [2, 4]], [blown(500, { left: 'closed' }), [3]]] as const) {
      const run = runOf(json);
      const { tick } = steadyOf(run)!;
      for (const n of sounding) {
        const head = headOf(run, n);
        const tops = range(0, 200, Math.max(1, Math.round(run.roundTrip / n / 40))).map((back) => reachOf(harmonicShapeOf(stateOf(run, tick - back), 0, n)!.shape));
        expect(Math.max(...tops) * 0.98).toBeLessThanOrEqual(head);
        expect(Math.max(...tops)).toBeGreaterThan(head * 0.95);
        expect(reachOf(harmonicShapeOf(stateOf(run, 200), 0, n)!.shape)).toBeLessThan(head / 10); // 吹き始めの、まだ小さい形からは決めない
      }
    }
  });
  it('標準の弦では、5 倍音を、基音より 10 倍以上に大きく描く（P15 のわけ）', () => {
    expect(headOf(STRING, 1) / headOf(STRING, 5)).toBeGreaterThan(20);
    expect(overtoneTimes(STRING, 5, 100, 1000) / overtoneTimes(STRING, 1, 100, 1000)).toBeGreaterThan(10);
  });
});

describe('選んだ倍音の、いまの様子（UI-05）', () => {
  const statesOf = (run: typeof STRING, tick: number) => OVERTONES.map((n) => overtoneStateOf(run, run.bodies.map(() => stateOf(run, tick)), n));
  it('標準の弦では、どれも鳴っている。減ると、高い倍音から「鳴っていない」になる', () => {
    expect(statesOf(STRING, 0)).toEqual(OVERTONES.map(() => 'sounding'));
    const last = statesOf(STRING, STRING.end);
    expect([last[0], last[4]]).toEqual(['sounding', 'silent']);
  });
  it('真ん中を弾くと、偶数の倍音は鳴らず、奇数は鳴る。線は引かないが、節と腹は出す（TST-02）', () => {
    expect(statesOf(MIDDLE, 0)).toEqual(['sounding', 'silent', 'sounding', 'silent', 'sounding']);
    const [second, third] = [2, 3].map((n) => singleOf(MIDDLE, stateOf(MIDDLE, 40), 0, n as 2 | 3)!);
    expect([second!.shape, second!.nodes.length, second!.antinodes.length]).toEqual([null, 3, 2]);
    expect([third!.shape === null, third!.nodes.length, third!.antinodes.length]).toEqual([false, 4, 3]);
  });
  it('閉管には、偶数の倍音が無い。奇数はある。開管には、どちらもある', () => {
    expect(statesOf(CLOSED, CLOSED.tapEnd)).toEqual(['sounding', 'absent', 'sounding', 'absent', 'sounding']);
    expect(statesOf(OPEN, OPEN.tapEnd)).toEqual(OVERTONES.map(() => 'sounding'));
    expect([singleOf(CLOSED, stateOf(CLOSED, 300), 0, 2), singleOf(CLOSED, stateOf(CLOSED, 300), 0, 3)?.nodes.length]).toEqual([null, 2]);
  });
  it('たたき終わるまでは、「たたいている途中」。弦には、その時間が無い', () => {
    expect(statesOf(CLOSED, 0)).toEqual(['tapping', 'absent', 'tapping', 'absent', 'tapping']);
    expect([CLOSED.tapEnd - 1, CLOSED.tapEnd].map((tick) => overtoneStateOf(CLOSED, [stateOf(CLOSED, tick)], 1))).toEqual(['tapping', 'sounding']);
  });
  it('たたいている途中は、線を引かず、節と腹だけを出す。たたき終わった刻みから引く（P19）', () => {
    for (const run of [OPEN, CLOSED, runOf(pipe({ length: 0.21 }))]) {
      for (const n of [1, 3, 5] as const) {
        const [during, after] = [run.tapEnd - 1, run.tapEnd].map((tick) => singleOf(run, stateOf(run, tick), 0, n)!);
        expect([during!.shape, after!.shape === null]).toEqual([null, false]);
        expect([during!.nodes, during!.antinodes]).toEqual([after!.nodes, after!.antinodes]);
        expect(during!.nodes.length).toBeGreaterThan(0);
      }
    }
  });
  it('短い開管では、途中の形が、たたき終わった後の形より、ずっと大きいことがある（P19 のわけ）', () => {
    const run = runOf(pipe({ length: 0.21 }));
    const during = Math.max(...range(0, 200, run.tapEnd / 200).map((tick) => reachOf(harmonicShapeOf(stateOf(run, Math.floor(tick)), 0, 5)!.shape)));
    expect(during / headOf(run, 5)).toBeGreaterThan(20);
    // 基音は、途中でも、後より大きくならない
    const first = Math.max(...range(0, 200, run.tapEnd / 200).map((tick) => reachOf(harmonicShapeOf(stateOf(run, Math.floor(tick)), 0, 1)!.shape)));
    expect(first / headOf(run, 1)).toBeLessThan(1.05);
  });
  it('描く形と、節・腹は、エンジンの値のまま', () => {
    const state = stateOf(OPEN, 700);
    expect(700).toBeGreaterThan(OPEN.tapEnd);
    expect(singleOf(OPEN, state, 0, 3)).toEqual(harmonicShapeOf(state, 0, 3));
  });
  it('弦 2 本の片方だけで鳴っているなら、「鳴っている」。鳴っていないほうには、線を引かない', () => {
    const run = runOf(string({ pluck: { at: 50, height: 3 } }), string());
    const state = stateOf(run, 100);
    expect(overtoneStateOf(run, [state, state], 2)).toBe('sounding');
    expect([singleOf(run, state, 0, 2)!.shape === null, singleOf(run, state, 1, 2)!.shape === null]).toEqual([true, false]);
  });
});

describe('倍音の棒（UI-08）', () => {
  it('0 dB が上、−50 dB が下。間は、まっすぐ', () => {
    const y = levelScale(20, 270);
    expect([0, -10, -25, -50].map(y)).toEqual([20, 70, 145, 270]);
    expect(LEVELS).toEqual([0, -10, -20, -30, -40, -50]);
  });
  it('棒は 24 ピクセルまで。2 本なら、2 ピクセル空けて、真ん中にそろえて並べる', () => {
    expect(placesFor(100, 1)).toEqual([{ left: -12, width: 24 }]);
    expect(placesFor(100, 2)).toEqual([{ left: -25, width: 24 }, { left: 1, width: 24 }]);
    const [first, second] = placesFor(20, 2);
    expect([first!.width, second!.left - (first!.left + first!.width), second!.left + second!.width]).toEqual([6, 2, 7]);
    expect(placesFor(1, 2).every(({ width }) => width === 1)).toBe(true);
  });
  it('棒の上の角だけを丸める。低い棒でも、下の線を越えない', () => {
    expect(barPath(10, 24, 50, 200)).toBe('M10.0 200.0V54.0q0 -4.0 4.0 -4.0h16.0q4.0 0 4.0 4.0V200.0Z');
    expect(barPath(10, 24, 199, 200)).toContain('V200.0q0 -1.0 1.0 -1.0');
    expect(barPath(10, 24, 200, 200)).toContain('V200.0q0 0.0 0.0 0.0');
  });
  it('字が入る、いちばん細かい間隔で書く', () => {
    expect([30, 31, 60, 61, 90, 100, 130, 200].map((needed) => strideFor(needed, 30))).toEqual([1, 2, 2, 3, 3, 4, 6, 12]);
  });
  it('大きさの目盛りの数は、上下に重ならないところまで書く。低ければ 1 つおき、もっと低ければ、上と下の端だけ', () => {
    for (let height = 12; height <= 400; height++) for (const font of [12, 24]) {
      const stride = levelStrideFor(20, 20 + height, font);
      const written = LEVELS.filter((_, i) => i % stride === 0);
      expect([height, font, [[...LEVELS], [0, -20, -40], [0, -50]].some((each) => each.join() === written.join())]).toEqual([height, font, true]);
      // 書く字の間は、字の高さの 1.1 倍より広い。端だけにしても入らない高さは、別
      const gap = (height / 5) * stride;
      if (height >= font * 1.1) expect([height, font, gap >= font * 1.1]).toEqual([height, font, true]);
      // 減らしすぎない: もう 1 段細かくすると、入らない
      const finer = stride === 5 ? 2 : stride === 2 ? 1 : null;
      if (finer !== null) expect([height, font, (height / 5) * finer < font * 1.1]).toEqual([height, font, true]);
    }
    expect([67, 65, 34, 32].map((height) => levelStrideFor(0, height, 12))).toEqual([1, 2, 2, 5]);
  });
  it('3 行を書くと、棒が文字 3 つ分より低くなる図では、周波数の行を省く', () => {
    expect([114, 115, 200, 360].map((height) => isCramped(height, 12))).toEqual([true, false, false, false]);
    expect([229, 230].map((height) => isCramped(height, 24))).toEqual([true, false]);
  });
  it('棒の高さのもとは、エンジンの値。いちばん大きい倍音が 0 dB（弦が 2 本なら、2 本の中で）', () => {
    const { bodies } = harmonicsOf(stateOf(runOf(string(), string({ decay: 1 })), 20000));
    expect(Math.max(...bodies[0]!.levels)).toBe(0);
    expect(Math.max(...bodies[1]!.levels)).toBeLessThan(-1);
  });
});
