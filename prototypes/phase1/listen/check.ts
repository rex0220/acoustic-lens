// ブラウザーで、値・途切れ・時計を確かめる（TST-05、AUD-05、AUD-08）。音は消してある。結果は付録 C.7・B.8
import { endSampleOf, sampleOf } from '../../../src/audio/clock';
import { BROWSER, connect, createOutput, loadSpeaker, type Place, type Report } from '../../../src/audio/output';
import type { Notice } from '../../../src/audio/queue';
import { renderSound } from '../../../src/engine/index';
import { type Name, runOf, soundOf } from './sounds';

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const until = async (test: () => boolean, ms: number) => { const limit = performance.now() + ms; while (!test() && performance.now() < limit) await wait(5); return test(); };
const settle = (x: number) => (Math.abs(x) < 2 ** -126 ? 0 : x) + 0; // P11
/** 途中の記録。止まったときに、どこまで進んだかが分かる */
const tell = (text: string) => { void fetch('/step', { method: 'POST', body: `${text}（${document.visibilityState}）` }).catch(() => {}); };
const round = (x: number) => Math.round(x * 100) / 100;

/** 間に入って、届いた数を数える。全部届いたら知らせる。時間で待つと、隠れたタブで、作り終える前に出口を動かしてしまう */
const counted = (maker: Worker, count: number, done: () => void) => ({ postMessage(order: { type: string; port?: MessagePort }, moved: Transferable[]) {
  if (!order.port) { maker.postMessage(order, moved); return; }
  const speaker = order.port, { port1, port2 } = new MessageChannel(); let got = 0; port1.onmessage = ({ data }) => { got += data.values.length; speaker.postMessage(data, [data.values.buffer]); if (got === count) done(); }; speaker.onmessage = ({ data }) => port1.postMessage(data); maker.postMessage({ type: 'connect', port: port2 }, [port2]);
} }) as unknown as Worker;
/** 出口まで通した値を、画面の側と比べる。値・位置・数・外の 0 */
async function compare(name: Name, tick = 0) {
  const { definition, run, gain } = soundOf(name, null, tick), from = sampleOf(run, tick), end = endSampleOf(run), count = end - from; const context = new OfflineAudioContext(1, count + 9_600, 48_000); await loadSpeaker(context);
  const maker = BROWSER.maker(), notices: Notice[] = []; let all = () => {}; const arrived = new Promise<void>((ok) => { all = ok; }), line = connect(context, counted(maker, count, all)); line.node.port.onmessage = ({ data }) => { notices.push(data); }; line.node.connect(context.destination);
  line.play({ id: 1, from, end, gain }, definition, 1e9); await arrived; await wait(20); const heard = (await context.startRendering()).getChannelData(0); maker.terminate();
  const want = Float32Array.from(renderSound(runOf(definition), from, count)), begin = notices[0]?.frame ?? -1; let wrong = 0, outside = 0;
  heard.forEach((value, i) => { const k = i - begin; if (k < 0 || k >= count) { if (value !== 0) outside += 1; return; } const level = Math.min(from ? k : 240, 240, count - 1 - k) / 240; if (!Number.isFinite(value) || !Object.is(settle(Math.fround(want[k]! * gain * level)), settle(value))) wrong += 1; });
  if (notices.length < 2) await wait(100); const last = notices[1]; return { count, wrong, outside, played: last?.type === 'ended' ? last.played : null, lack: last?.type === 'ended' ? last.lack : null, end: (last?.frame ?? NaN) - begin };
}
/** 実時間で鳴らし、画面を 0.2 秒ずつ止めながら、時計と途切れを見る */
async function live() {
  const reports: Report[] = [], troubles: string[] = []; let starts = 0; const output = createOutput({ onStart: () => { starts += 1; }, onEnd: (report) => { reports.push(report); }, onTrouble: (reason) => { troubles.push(reason); } }); output.setVolume(-12, true); const result: Record<string, unknown> = {};
  for (const [label, name, tick] of [['標準の弦', 'string', 0], ['標準の弦、途中から', 'string', 40_000], ['うなり', 'beats', 0], ['重い弦 2 本', 'heavy', 0]] as const) {
    const before = starts, ended = reports.length, pressed = performance.now(); output.play(soundOf(name, null, tick)); await until(() => starts > before, 3_000); const delay = performance.now() - pressed;
    const seen: { now: number; place: Place }[] = []; for (let frames = 0; performance.now() - pressed < 2_500; frames += 1) { await new Promise(requestAnimationFrame); const place = output.place(); if (place) seen.push({ now: performance.now(), place }); if (frames % 40 === 39) { const t = performance.now(); while (performance.now() - t < 200); } }
    const stopped = output.stop(), now = performance.now(); await until(() => reports.length > ended, 1_000); const settled = seen.filter(({ now: t }) => t - pressed > 700), lags = settled.map(({ now: t, place }) => place.seconds * 1000 - t).sort((a, b) => a - b), middle = lags[lags.length >> 1]!;
    result[label] = { 鳴り始めまで: round(delay), 足りなかった標本: reports.at(-1)?.lack, 出口の時計を使った割合: round(seen.filter(({ place }) => place.source === 'output').length / seen.length), 進み方のずれ: [round(lags[0]! - middle), round(lags.at(-1)! - middle)], 戻った回数: seen.filter(({ place }, i) => i && place.seconds < seen[i - 1]!.place.seconds).length, 止めた時刻のずれ: stopped && round(stopped.seconds * 1000 - now - middle), 止めた時計: stopped?.source };
  }
  { const ended = reports.length, before = starts; for (let i = 0; i < 12; i += 1) { output.play(soundOf('string')); await wait(i % 3 ? 3 : 60); } await wait(200); output.stop(); await until(() => reports.length === ended + 12, 1_000); result['12 回の弾き直し'] = { 終わり: reports.length - ended, 鳴り始めた: starts - before, 足りなかった標本: reports.slice(ended).reduce((sum, { lack }) => sum + lack, 0) }; }
  { const ended = reports.length; output.play(soundOf('closed')); await until(() => reports.length > ended, 2_000); result['閉管の鳴り終わりまで'] = reports.at(-1); }
  // 標本を出し終えた知らせから、聴こえ終わるまで。見せる時刻が飛ばず、その間に止めた時刻も飛ばない（1C-01）
  { const ending = async (halt: boolean) => { const ended = reports.length; output.play(soundOf('closed')); let last = { now: 0, seconds: 0 }, jump = 0; const look = () => { const place = output.place(), now = performance.now(); if (place) { if (last.now && last.seconds) jump = Math.max(jump, (place.seconds - last.seconds) * 1000 - (now - last.now)); last = { now, seconds: place.seconds }; } return place; };
      await until(() => { look(); return reports.length > ended; }, 2_000); const told = performance.now(), left = 500 - last.seconds * 1000; if (halt) { const stopped = output.stop(), now = performance.now(); return { 残り: round(left), 止めた時刻の飛び: stopped && round((stopped.seconds - last.seconds) * 1000 - (now - last.now)) }; }
      while (look() && performance.now() - told < 1_000) await wait(2); return { 残り: round(left), 聴こえ終わるまで: round(performance.now() - told), いちばん大きい飛び: round(jump), 終わりに見せた時刻: round(last.seconds * 1000) }; };
    result['出し終えた後、最後まで'] = await ending(false); await wait(100); const halts: unknown[] = []; for (let i = 0; i < 4; i += 1) { halts.push(await ending(true)); await wait(60); } result['出し終えた後に、止める（4 回）'] = halts; }
  { const list: number[] = []; for (let i = 0; i < 10; i += 1) { const before = starts; output.play(soundOf('string')); await until(() => starts > before, 1_000); await wait(150 + 37 * i); const place = output.place()!, stopped = output.stop()!; list.push(round((stopped.seconds - place.seconds) * 1000)); await wait(40); } result['見せていた時刻と、止めた時刻の差（10 回）'] = list; }
  return { ...result, 断られた: troubles };
}
/** only は、値の比べだけにするときの、調べる音の番号（空なら全部） */
export async function checkAll(offlineOnly: boolean, only: readonly number[] = []) {
  const result: Record<string, unknown> = { ブラウザー: navigator.userAgent };
  if (!offlineOnly) result['実時間'] = await live();
  for (const [name, tick] of ([['string', 0], ['open', 0], ['closed', 0], ['end', 0], ['middle', 0], ['beats', 0], ['heavy', 0], ['string', 200_003]] as const).filter((_, i) => only.length === 0 || only.includes(i))) result[`一致 ${name}${tick ? '（途中から）' : ''}`] = await compare(name, tick).then((found) => { tell(JSON.stringify(found)); return found; });
  return result;
}
