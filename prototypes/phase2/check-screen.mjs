// 実装の 2（設計書 7.12）の画面を、画面なしの Chrome で調べる。はみ出し、見どころが欄に収まるか、押してから鳴り始めるまで、足りなかった標本。
// 使い方: node prototypes/phase1/serve.mjs <作ったサイト> 4427 & node prototypes/phase2/check-screen.mjs <写真の置き場所>。音は消してある
import { launch } from '../phase1/chrome.mjs';
const [folder] = process.argv.slice(2), page = await launch(), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.live = { notices: [], pressed: 0 };
  globalThis.AudioWorkletNode = class extends AudioWorkletNode { constructor(...a) { super(...a); this.port.addEventListener('message', ({ data }) => live.notices.push({ ...data, at: performance.now() })); } };` });
const choose = (id) => page.run(`(() => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '${id}'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const language = (id) => page.run(`document.querySelector('button[lang=${id}]').click()`);
const begin = () => page.run(`(() => { const b = document.querySelector('.controls button'); live.pressed = performance.now(); b.click(); return b.textContent; })()`);
await page.size(1280, 800); await page.open('http://localhost:4427/acoustic-lens/');
const ids = await page.run(`[...document.querySelector('select').options].map((o) => o.value).filter(Boolean)`);
// 並び
const SIZES = [[1920, 1080], [1280, 800], [1024, 768], [844, 390], [768, 1024], [390, 844], [360, 640], [320, 568]];
for (const [w, h] of SIZES) for (const lang of ['ja', 'en']) {
  await page.size(w, h); await language(lang); const rows = [];
  for (const id of ids) {
    await choose(id); await sleep(60);
    const found = await page.run(`(() => { const wide = document.documentElement.scrollWidth - innerWidth; const out = [...document.querySelectorAll('header *, .controls *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5) && !e.closest('.sr-only'); }).length;
      const p = [...document.querySelectorAll('section p, [role=region] p')].find((e) => /^(見どころ|Look for)/.test(e.textContent)); let box = p; while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
      const hidden = p && box ? Math.round(p.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom) : null; return [wide, out, hidden, Math.round(document.querySelector('header').getBoundingClientRect().height)]; })()`);
    if (found[0] > 0 || found[1] > 0 || found[2] > 0 || id === 'string') rows.push(`${id} はみ出し ${found[0]}・${found[1]} 見どころの隠れ ${found[2]} 題名の行 ${found[3]}`);
    if (folder && id.includes('blow') && lang === 'ja' && [1280, 390].includes(w)) await page.shot(`${folder}/${id}-${w}.png`);
  }
  console.log(w, h, lang, rows.join(' / '));
}
// 押してから鳴り始めるまで
await page.size(1280, 800); await language('ja');
for (const id of ids) {
  const times = [], lacks = [];
  for (let i = 0; i < 6; i++) {
    await choose(id); await sleep(150); const count = await page.run('live.notices.length'); await begin(); await sleep(700);
    const [started] = await page.run(`live.notices.slice(${count}).filter((n) => n.type === 'started').map((n) => n.at - live.pressed)`); times.push(started);
    await page.run(`[...document.querySelectorAll('button')].find((e) => e.textContent.trim() === '⏸ Pause' && e.getAttribute('aria-disabled') !== 'true')?.click()`); await sleep(120); lacks.push(...await page.run(`live.notices.slice(${count}).filter((n) => n.type === 'ended').map((n) => n.lack)`));
  }
  console.log(id, '押してから', times.map((t) => t?.toFixed(0)).join('・'), 'ms 足りなかった標本', Math.max(...lacks));
}
if (folder) for (const [id, seconds] of [['blow', 1.3], ['overblow-open', 0.9], ['overblow-closed', 0.9]]) { await choose(id); await sleep(100); await begin(); await sleep(seconds * 1000); await page.shot(`${folder}/${id}-playing.png`); await page.run(`document.querySelector('.controls button').click()`); await sleep(50); }
console.log('画面の間違い', page.errors); await page.close();
