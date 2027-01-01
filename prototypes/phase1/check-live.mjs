// 置いたサイトの音の側を、手を加えずに、画面なしの Chrome で調べる（5.14 の「タグを付ける前に、機械で確かめること」。AUD-05・AUD-08）。
// 使い方: SITE=https://rex0220.github.io/acoustic-lens/ node prototypes/phase1/check-live.mjs。音は消してある。人の耳での確かめの代わりにはならない。
// サイトのスクリプトより先に、AudioContext と AudioWorkletNode を包み、音の出口からの知らせ（鳴り始めた標本、足りなかった標本）を控える。
import { launch } from './chrome.mjs';
const SITE = process.env.SITE ?? 'http://localhost:4427/acoustic-lens/';
const page = await launch(); let bad = 0;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (ok, ...text) => { if (!ok) bad += 1; console.log(ok ? '○' : '✗', ...text); };
await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.live = { notices: [], context: null };
  globalThis.AudioContext = class extends AudioContext { constructor(...a) { super(...a); live.context = this; } };
  globalThis.AudioWorkletNode = class extends AudioWorkletNode { constructor(...a) { super(...a); this.port.addEventListener('message', ({ data }) => live.notices.push(data)); } };` });
const click = (name) => page.run(`(() => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === ${JSON.stringify(name)} && e.getBoundingClientRect().width > 0); if (!b) throw new Error('押すものが無い: ' + ${JSON.stringify(name)}); b.click(); })()`);
const choose = (id) => page.run(`(() => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '${id}'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const clock = () => page.run(`[...document.querySelectorAll('.controls input')].at(-1).getAttribute('aria-valuetext')`);
const start = () => page.run(`[...document.querySelectorAll('.controls button')][0].textContent`);
/** 押すと共鳴体が替わり、音が止まるもの（設計どおり）。途切れの確かめでは押さない */
const PIPES = ['弦', '開管', '閉管', 'たたく', '吹く', 'String', 'Open pipe', 'Closed pipe', 'Tapping', 'Blowing'];
const ended = () => page.run(`live.notices.filter((n) => n.type === 'ended')`);
await page.size(1280, 800); await page.open(SITE); await click('JA'); await sleep(200);
console.log(SITE, await page.run(`JSON.stringify({ 安全な接続: isSecureContext, 特別なヘッダー: crossOriginIsolated, Chrome: navigator.userAgent.match(/Chrome\\/\\S+/)?.[0] })`));

// 途切れ: 鳴らしながら、図・言語・案内・窓の大きさを替える
const ids = await page.run(`[...document.querySelector('select').options].map((o) => o.value).filter(Boolean)`);
for (const id of ids) {
  await choose(id); await sleep(150); const before = (await ended()).length, button = await start(); await click(button); await sleep(400);
  const from = performance.now(); let turns = 0;
  while (performance.now() - from < 3_000 && (await ended()).length === before) {
    await page.size(...[[1280, 800], [390, 844], [844, 390], [1920, 1080]][turns % 4]);
    await page.run(`(async () => { const PIPES = ${JSON.stringify(PIPES)}; const wait = () => new Promise((ok) => setTimeout(ok, 30)); const seen = (e) => e.getBoundingClientRect().width > 0;
      const tabs = [...document.querySelectorAll('button[aria-pressed=false]')].filter((b) => seen(b) && !b.closest('.controls') && !b.hasAttribute('lang') && !PIPES.includes(b.textContent.trim())); const tab = tabs[${turns} % tabs.length]; tab?.click(); (live.pressed ??= []).push(tab?.textContent.trim()); await wait();
      document.querySelector('button[lang=' + (${turns} % 2 ? 'ja' : 'en') + ']').click(); await wait();
      if (${turns} % 3 === 0) { document.querySelector('header button[aria-haspopup=dialog]').click(); await wait(); [...document.querySelectorAll('dialog button')].at(-1).click(); } })()`);
    turns += 1;
  }
  await page.size(1280, 800); await page.run(`document.querySelector('button[lang=ja]').click()`); await sleep(100);
  if ((await ended()).length === before) { await click('⏸ Pause'); await sleep(300); }
  const now = (await ended()).slice(before);
  const pressed = await page.run(`live.pressed.splice(0)`); if (process.env.NAMES) console.log(pressed.join('、'));
  say(now.length === 1 && now[0].lack === 0 && now[0].played > 0, `${id}: ${turns} 回替えた。出した標本 ${now[0]?.played}、足りなかった標本 ${now[0]?.lack}`);
}

// 止めた時刻: 出口の時計が指す所と、画面の時刻の差。1 秒を超えると、画面の単位が「秒」に替わるので、その前に止める
await choose(ids[0]); await sleep(100); const diffs = []; let estimate = 0;
for (let i = 0; i < 10; i += 1) {
  await click('Reset'); await click(await start()); await sleep(500 + i * 37);
  const heard = await page.run(`(() => { const s = live.context.getOutputTimestamp(), now = performance.now(), begun = live.notices.filter((n) => n.type === 'started').at(-1).frame / live.context.sampleRate; [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === '⏸ Pause').click(); const at = s.contextTime + (now - s.performanceTime) / 1000; return s.contextTime > 0 && at <= live.context.currentTime ? (at - begun) * 1000 : null; })()`);
  await sleep(120); const text = await clock(), shown = Number(text.replace(/[^\d.]/g, '')); if (heard === null) estimate += 1; else diffs.push(shown - heard);
}
say(diffs.length > 0 && diffs.every((d) => Math.abs(d) <= 10), `止めた時刻 − 出口の時計: ${diffs.map((d) => d.toFixed(2)).join('、')} ミリ秒。出口の時計が使えなかった回数 ${estimate}`);

// ページを離れる: 別のタブを前に出す
await click('Reset'); await click(await start()); await sleep(600); const count = (await ended()).length;
const { targetId } = await page.send('Target.createTarget', { url: 'about:blank' }); await page.send('Target.activateTarget', { targetId }); await sleep(500);
const state = await page.run('document.visibilityState'), left = (await ended()).length, at = await clock();
await page.send('Page.bringToFront'); await sleep(700);
if (state !== 'hidden') console.log('－ この Chrome では、別のタブを出しても、隠れた扱いにならない:', state);
else say(left === count + 1 && (await clock()) === at && (await page.run(`live.notices.at(-1).type`)) === 'ended', `離れると止まり、戻っても鳴らない: ${at} → ${await clock()}`);
say(page.errors.length === 0, '画面の間違い', page.errors); console.log(`だめだったもの: ${bad}`); await page.close();
