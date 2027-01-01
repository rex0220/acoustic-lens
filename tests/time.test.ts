// 計算の時間を測って書き出す（STP-04、設計書 付録 A.7・C.5）。遅い機械もあるので、時間では落とさない。
// 数字を見るときは、これだけを動かす: npx vitest run tests/time.test.ts --reporter=default
import { expect, it } from 'vitest';
import { breathRangeOf, ceilingOf, energyOf, harmonicsOf, peakOf, pressureOf, rangeOf, renderSound, type Run, shapeOf, steadyOf, swingOf } from '../src/engine';
import { SAMPLES } from '../src/samples';
import { blown, HARDEST, type Json, pipe, runOf, stateOf, string, wire } from './helpers';

const milliseconds = (work: () => void): number => {
  const start = performance.now();
  work();
  return performance.now() - start;
};
/** 画面に出す値を全部求める */
function readAll(run: Run, tick: number): void {
  const state = stateOf(run, tick);
  run.bodies.forEach((_, index) => [shapeOf, pressureOf, energyOf].forEach((read) => read(state, index)));
  harmonicsOf(state);
}

/** 付録 A.7 の弦 2 本の、長さと張力・減り方。全部の組み合わせで 96 通り */
const FORMS = [[1.5, 20], [1.5, 80], [0.65, 80.65], [0.2, 150]] as const;
const DECAYS = [[1, 1], [10, 10], [1, 10], [10, 1], [1, null], [null, 1]] as const;
const pairs = FORMS.flatMap(([length, tension]) => FORMS.flatMap(([length2, tension2]) => DECAYS.map(([decay, decay2]): [string, Json[]] => [
  `弦 2 本 ${length} m ${tension} N ${decay} 秒 + ${length2} m ${tension2} N ${decay2} 秒`,
  [string({ length, tension, decay }), string({ length: length2, tension: tension2, decay: decay2 })],
])));
const singles: [string, Json[]][] = [
  ['標準の弦', [string()]],
  ['うなり', SAMPLES['beats-1'].bodies],
  ['いちばん早く減る開管', [pipe(HARDEST)]],
];

it('鳴り終わりへ初めて移る時間と、音を作る時間を書き出す（STP-04）', () => {
  const measured = [...singles, ...pairs].map(([name, bodies]) => {
    let run!: Run;
    // 何も用意していない所から。定義の検査と準備も入れる
    const first = milliseconds(() => {
      run = runOf(...bodies);
      readAll(run, run.end);
    });
    const again = milliseconds(() => readAll(run, Math.round(run.end * 0.77)));
    return { name, run, first, again };
  });
  const lines = [...measured].sort((a, b) => b.first - a.first).slice(0, 5).map(({ name, first, again }) => `鳴り終わりへ初めて ${first.toFixed(1)} ms、次からは ${again.toFixed(1)} ms  ${name}`);

  // 音は、1 秒ぶんを作ると長いので、いちばん重いものだけにする（96 通りの全部は、付録 C.5 で測った）
  for (const { name, run } of measured.filter(({ name: label }) => singles.some(([single]) => single === label) || label === '弦 2 本 1.5 m 80 N 1 秒 + 1.5 m 80 N 1 秒')) {
    const seconds = Math.min(1, run.end * run.tickSeconds);
    const sound = milliseconds(() => renderSound(run, 0, Math.round(48_000 * seconds))) / seconds;
    const block = Math.max(...Array.from({ length: 40 }, (_, i) => milliseconds(() => renderSound(run, 128 * i, 128))));
    lines.push(`音 1 秒ぶん ${sound.toFixed(1)} ms、128 個（2.67 ms ぶん）は最大 ${block.toFixed(2)} ms  ${name}`);
  }
  console.log(lines.join('\n'));
  expect(measured).toHaveLength(99);
  expect(lines).toHaveLength(9);
});

it('吹く管の、2 秒ぶんを計算する時間と、1 枚の絵に要る値を読む時間を書き出す（STP-04、設計書 7.3）', () => {
  const cases: Json[] = [{}, { length: 0.2 }, { length: 0.65 }, { length: 1 }, { length: 1.5, decay: 0.2 }, { length: 1.5, decay: null }, { length: 1.5, decay: 0.2, left: 'closed', temperature: -10, radius: 20, endCorrection: true }];
  const lines = cases.map((changes) => {
    let run!: Run;
    const first = milliseconds(() => {
      run = runOf(blown(300, changes));
      steadyOf(run);
      peakOf(run);
      readAll(run, Math.round(run.blowEnd! / 2));
    });
    const frame = Math.max(...Array.from({ length: 5 }, (_, i) => milliseconds(() => {
      const tick = Math.round(run.blowEnd! * (0.3 + 0.1 * i));
      readAll(run, tick);
      rangeOf(run, tick, 0);
      breathRangeOf(run, tick);
    })));
    return `吹く管: 初めて ${first.toFixed(0)} ms、1x の 1 枚は最大 ${frame.toFixed(1)} ms  ${JSON.stringify(changes)}`;
  });
  console.log(lines.join('\n'));
  expect(lines).toHaveLength(cases.length);
});

it('太さを書いた弦の、初めて鳴らすまでの時間と、1 枚の絵に要る値を読む時間と、音を作る時間を書き出す（STP-04、設計書 8.3・8.6）', () => {
  const cases: Json[] = [{}, { stiffness: null }, { length: 1.5, tension: 20, diameter: 1.2, decay: 10 }, { length: 1.5, tension: 20, diameter: 1.2, decay: null }, { length: 1.5, tension: 20, diameter: 1.2, decay: null, stiffness: null }];
  const lines = cases.map((changes) => {
    let run!: Run;
    const first = milliseconds(() => {
      run = runOf(wire(changes));
      ceilingOf(run);
      swingOf(run);
      readAll(run, run.end);
    });
    const frame = Math.max(...Array.from({ length: 10 }, (_, i) => milliseconds(() => {
      const tick = Math.round(run.end * (0.05 + 0.09 * i));
      readAll(run, tick);
      rangeOf(run, tick, 0);
    })));
    const sound = milliseconds(() => renderSound(run, 0, 48_000));
    const block = Math.max(...Array.from({ length: 40 }, (_, i) => milliseconds(() => renderSound(run, 128 * i, 128))));
    return `太さを書いた弦: 初めて ${first.toFixed(0)} ms、1x の 1 枚は最大 ${frame.toFixed(1)} ms、音 1 秒ぶん ${sound.toFixed(1)} ms、128 個は最大 ${block.toFixed(2)} ms  ${JSON.stringify(changes)}`;
  });
  console.log(lines.join('\n'));
  expect(lines).toHaveLength(cases.length);
});
