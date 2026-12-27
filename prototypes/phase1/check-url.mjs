// 共有 URL（5.12、D.7）。時刻は、小数 7 桁までの秒で、同じ刻みに戻るか。長さは、検査を通る値で、いちばん長くなりそうな書き方で測る
import { createRun, parseInstrument, tickAt } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const S = SAMPLES['string-1'].bodies[0], P = SAMPLES['open-pipe-1'].bodies[0]; let bad = 0, odd = 0, count = 0, shortest = 1;
const write = (seconds) => String(Number(seconds.toFixed(7))); // 終わりの 0 を付けない
for (const bodies of [[S], [P], ...[0.2, 0.337, 1.5].flatMap((length) => [[{ ...S, length, decay: 10 }], [{ ...S, length, tension: 150, decay: 10 }], [{ ...P, length, decay: 10 }], [{ ...P, length, left: 'closed', temperature: 40, endCorrection: true, decay: 10 }]])]) { const run = createRun(parseInstrument({ ...SAMPLES['string-1'], bodies }).instrument); shortest = Math.min(shortest, run.tickSeconds); for (let i = 0; i < 40_000; i++) { const tick = i < 200 ? i : Math.floor(run.end * ((i * 0.6180339887) % 1)), text = write(tick * run.tickSeconds); count++; if (tickAt(run, Number(text)) !== tick) bad++; if (String(Number(text)) !== text || !/^\d+(\.\d{1,7})?$/.test(text)) odd++; } }
console.log(`${count} 個の時刻で、違う刻みに戻ったもの ${bad}、書き方が 1 通りにならないもの ${odd}。いちばん短い刻み ${(shortest * 1e6).toFixed(2)} µs`);
/** 範囲の中の、桁の多い数 */
const many = (low) => { let best = ''; for (let i = 1; i < 4000; i++) { const text = String(low + i * Math.PI / 1e4); if (text.length > best.length) best = text; } return best; };
const join = (values) => Object.entries(values).map(([name, value]) => `${name}:${value}`).join(','), pair = { length: many(1.1), tension: many(110), tension2: many(120), at: many(12), decay: many(1) }, pipe = { length: many(1.1), temperature: many(-9), radius: many(11), correction: 1, decay: many(1) };
const base = 'https://rex0220.github.io/acoustic-lens/#v=1', view = '&side=before&fig=wave&only=5&wave=long&tab=compare&len=round-trip';
for (const [name, text] of [['ふつう', `${base}&e=closed-pipe-1&from=open-pipe-1&t=0.0008523&only=3`], ['組み替えたもの', `${base}&e=string-1&set=length:0.5,tension:120,at:12.5,decay:6&from=string-1&fset=length:0.5,at:12.5&t=1.2345678${view}`], ['弦 2 本どうし、桁の多い数', `${base}&e=beats-1&set=${join(pair)}&from=beats-1&fset=${join(pair)}&t=9.9999999${view}`], ['管どうし、桁の多い数', `${base}&e=closed-pipe-1&set=${join(pipe)}&from=closed-pipe-1&fset=${join(pipe)}&t=9.9999999${view}`]]) console.log(name, text.length, '文字');
