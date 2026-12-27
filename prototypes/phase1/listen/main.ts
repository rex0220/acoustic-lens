// 聴くためだけのページ（設計書 5.15 の 1）。製品の src/audio/ をそのまま使う。?check か ?offline で開くと、自動で確かめる
import { endSampleOf } from '../../../src/audio/clock';
import { VOLUME, volumeOf } from '../../../src/audio/level';
import { createOutput, type Trouble } from '../../../src/audio/output';
import { renderSound } from '../../../src/engine/index';
import { checkAll } from './check';
import { type Name, soundOf } from './sounds';

const at = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const WHY: Record<Trouble, string> = { unsupported: 'このブラウザーでは、音の出口を作れません', blocked: 'ブラウザーが、音を出すのを断りました', failed: '音のプログラムを動かせません', interrupted: '音が、途中で止められました' };
let name = '', lack = 0, timers: number[] = [];
const output = createOutput({ onStart: () => { at('trouble').textContent = ''; }, onEnd: (report) => { lack += report.lack; }, onTrouble: (reason) => { at('trouble').textContent = WHY[reason]; } });
const volume = at<HTMLInputElement>('volume'), muted = at<HTMLInputElement>('muted'); volume.value = String(VOLUME.initial);
let plain: { context: AudioContext; level: GainNode; source: AudioBufferSourceNode | null } | null = null;
const setVolume = () => { const db = Number(volume.value); output.setVolume(db, muted.checked); if (plain) plain.level.gain.value = volumeOf(db, muted.checked); at('decibels').textContent = `${db < 0 ? '−' : ''}${Math.abs(db)} dB`; };
volume.oninput = muted.onchange = setVolume;
const halt = () => { timers.forEach(clearTimeout); timers = []; output.stop(); plain?.source?.stop(); if (plain) plain.source = null; name = ''; };
const play = (label: string, id: Name, other: Name | null = null) => { name = label; output.play(soundOf(id, other)); };
/** 比べるためだけの、出だしを 1 ミリ秒で上げたもの。製品の音の側は通らない */
async function playRising(label: string, id: Name) {
  const { run, gain } = soundOf(id), values = Float32Array.from(renderSound(run, 0, endSampleOf(run)), (value, k) => value * gain * Math.min(1, k / 48));
  if (!plain) { const context = new AudioContext({ sampleRate: 48_000 }), level = new GainNode(context); level.connect(context.destination); plain = { context, level, source: null }; }
  await plain.context.resume(); setVolume(); const buffer = plain.context.createBuffer(1, values.length, 48_000); buffer.copyToChannel(values, 0); const source = new AudioBufferSourceNode(plain.context, { buffer }); source.connect(plain.level); source.start(); source.onended = () => { if (plain?.source === source) { plain.source = null; name = ''; } }; plain.source = source; name = label;
}
const button = (place: string, label: string, press: () => void) => { const made = document.createElement('button'); made.textContent = label; made.onclick = () => { halt(); press(); }; at(place).append(made); };
const every = (seconds: number, count: number, act: (k: number) => void) => { for (let k = 0; k < count; k += 1) timers.push(window.setTimeout(() => act(k), k * seconds * 1000)); };
for (const [label, id, other] of [['標準の弦', 'string', null], ['開管', 'open', 'closed'], ['閉管', 'closed', 'open'], ['弾く位置: 端の近く', 'end', 'middle'], ['弾く位置: 真ん中', 'middle', 'end'], ['うなり', 'beats', null]] as const) button('experiments', label, () => play(label, id, other));
for (const [label, id] of [['標準の弦', 'string'], ['長くゆるい弦、端の近く、早く減る', 'sharp']] as const) { button('starts', `${label}: そのまま`, () => play(`${label}（そのまま）`, id)); button('starts', `${label}: 1 ミリ秒で上げる`, () => { void playRising(`${label}（1 ミリ秒で上げる）`, id); }); at('starts').append(document.createElement('br')); }
button('repeats', '0.3 秒鳴らして止める × 6（標準の弦）', () => every(0.8, 6, () => { play('くり返し', 'string'); timers.push(window.setTimeout(() => output.stop(), 300)); }));
button('repeats', '0.3 秒鳴らして止める × 6（減らない弦）', () => every(0.8, 6, () => { play('くり返し', 'endless'); timers.push(window.setTimeout(() => output.stop(), 300)); }));
button('repeats', '0.25 秒ごとに弾き直す × 8（標準の弦）', () => every(0.25, 8, () => play('弾き直し', 'string')));
button('repeats', '0.4 秒ごとに、開管と閉管を替える × 8', () => every(0.4, 8, (k) => play('替える', k % 2 ? 'closed' : 'open', k % 2 ? 'open' : 'closed')));
button('repeats', '減らない弦の、鳴り終わり（最後の 2 秒）', () => { name = '鳴り終わり'; const sound = soundOf('endless'); output.play({ ...sound, tick: sound.run.end - Math.round(2 / sound.run.tickSeconds) }); });
for (const [label, id] of [['いちばん高い弦', 'high'], ['いちばん低い弦', 'low'], ['いちばん短い開管', 'short'], ['いちばん長い閉管', 'long']] as const) button('edges', label, () => play(label, id));
at('stop').onclick = halt; setVolume();
(function show() { const place = output.place(); at('state').textContent = place ? `${name} ${place.seconds.toFixed(2)} 秒（${place.source === 'output' ? '出口の時計' : '見積もり'}）　足りなかった標本 ${lack}` : plain?.source ? name : `止まっています　足りなかった標本 ${lack}`; requestAnimationFrame(show); })();
const check = async (offlineOnly: boolean) => { halt(); at('found').textContent = '調べています…'; const result = await checkAll(offlineOnly, new URLSearchParams(location.search).get('offline')?.split(',').filter(Boolean).map(Number)).catch((error: Error) => ({ error: String(error.stack) })); at('found').textContent = JSON.stringify(result, null, 1); (window as unknown as { result: unknown }).result = result; await fetch('/result', { method: 'POST', body: JSON.stringify(result) }).catch(() => {}); };
at('check').onclick = () => { void check(false); }; if (/^\?(offline|check)/.test(location.search)) void check(location.search.startsWith('?offline')); // ?check は、自動再生を許したブラウザーだけ。?offline=6,7 で、調べる音を選べる
