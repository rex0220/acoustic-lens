// 共有 URL の長さ。定義は「もとの実験と、違う値だけ」で書く。時刻は、小数 7 桁の秒で、同じ刻みに戻るか
import { createRun, parseInstrument, tickAt } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const S = SAMPLES['string-1'].bodies[0], P = SAMPLES['open-pipe-1'].bodies[0]; let bad = 0, count = 0;
for (const bodies of [[S], [P], ...[0.2, 0.337, 1.5].flatMap((length) => [[{ ...S, length, decay: 10 }], [{ ...S, length, tension: 150, decay: 10 }], [{ ...P, length, decay: 10 }], [{ ...P, length, left: 'closed', temperature: 40, endCorrection: true, decay: 10 }]])]) { const run = createRun(parseInstrument({ ...SAMPLES['string-1'], bodies }).instrument); for (let i = 0; i < 40_000; i++) { const tick = Math.floor(run.end * ((i * 0.6180339887) % 1)); count++; if (tickAt(run, Number((tick * run.tickSeconds).toFixed(7))) !== tick) bad++; } }
console.log(`${count} 個の時刻で、違う刻みに戻ったもの ${bad}`);
const long = (Math.PI / 1e4).toString(), set = ['length', 'tension', 'tension2', 'at', 'decay'].map((k) => `${k}:${'9'.repeat(23)}`).join(','), pipe = ['length', 'left', 'temperature', 'radius', 'correction', 'decay'].map((k) => `${k}:${'9'.repeat(23)}`).join(',');
const view = '&hear=before&fig=body&only=5&wave=long&tab=rebuild&len=round-trip'; const base = 'https://rex0220.github.io/acoustic-lens/#v=1';
console.log('ふつう', `${base}&e=closed-pipe-1&from=open-pipe-1&t=0.0008523&only=3`.length, '組み替えたもの', `${base}&e=string-1&set=length:0.5,tension:120,at:12.5,decay:6&from=string-1&fset=length:0.5,at:12.5&t=1.2345678${view}`.length, '1 つの数が 23 文字のとき', `${base}&e=pluck-middle-1&set=${pipe}&from=pluck-middle-1&fset=${pipe}&t=${'9'.repeat(23)}${view}`.length, long.length);
