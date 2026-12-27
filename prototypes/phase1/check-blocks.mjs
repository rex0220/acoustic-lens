// 音を 128 個ずつ作る時間の山と、遅い機械での途切れ（AUD-08）。使い方: node --import ./hooks.mjs check-blocks.mjs
import { createRun, parseInstrument, renderSound } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const make = (d) => createRun(parseInstrument(d).instrument);
const string = SAMPLES['beats-1'].bodies[0];
const defs = { 標準の弦: SAMPLES['string-1'], うなり: SAMPLES['beats-1'], '弦 2 本のいちばん重いもの': { ...SAMPLES['beats-1'], bodies: [1, 1].map((decay) => ({ ...string, length: 1.5, tension: 80, decay })) }, 'いちばん早く減る開管': { ...SAMPLES['open-pipe-1'], bodies: [{ ...SAMPLES['open-pipe-1'].bodies[0], length: 1.5, temperature: -10, radius: 20, endCorrection: true, decay: 0.2 }] } };
const BLOCK = 128, SECONDS = 3, PERIOD = BLOCK / 48;
for (const [name, d] of Object.entries(defs)) {
  // 初めの 1 回は、機械の準備の分で遅い。音の側では、それも含めて間に合わせる必要があるので、別に出す
  const times = []; const run = make(d);
  for (let k = 0; k * BLOCK < 48000 * SECONDS; k++) { const t = performance.now(); renderSound(run, k * BLOCK, BLOCK); times.push(performance.now() - t); }
  const sorted = times.slice(20).sort((a, b) => a - b), mean = times.reduce((a, b) => a + b) / times.length;
  /** 機械が slow 倍遅く、出口が一度に device 個ずつ求めるとき、途切れるか。ahead は、先に作っておく数（0 なら、その場で作る） */
  const breaks = (slow, device, ahead) => {
    // 1 回の求めで blocks 個。先に作るときは、1 回に最大 2 個ずつ余分に作る
    const blocks = device / BLOCK; let made = 0, bad = 0;
    for (let k = 0; k + blocks <= times.length; k += blocks) { let spent = 0; while (made < k + blocks) spent += times[made++] * slow; let extra = ahead === 0 ? 0 : 2 * blocks; while (extra-- > 0 && made < times.length && made < k + blocks + ahead) spent += times[made++] * slow; if (spent > blocks * PERIOD) bad++; }
    return bad;
  };
  const limit = (device, ahead) => { let s = 1; while (s < 40 && breaks(s + 0.5, device, ahead) === 0) s += 0.5; return s; };
  console.log(`${name}: 平均 ${(mean / PERIOD * 100).toFixed(1)}%、99% ${sorted[Math.floor(sorted.length * 0.99)].toFixed(2)} ms、最大 ${sorted.at(-1).toFixed(2)} ms、初めの 1 個 ${times[0].toFixed(2)} ms（128 個は ${PERIOD.toFixed(2)} ms）。途切れずに済む遅さ: 出口 128 個 ${limit(128, 0)} 倍・512 個 ${limit(512, 0)} 倍・1024 個 ${limit(1024, 0)} 倍`);
}
