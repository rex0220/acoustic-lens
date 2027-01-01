// 実装の 2（設計書 8.11）の画面を、画面なしの Chrome で調べる。はみ出し、見どころが欄に収まるか、押してから鳴り始めるまで、出口へ渡す音の頭、足りなかった標本。
// 使い方: node prototypes/phase1/serve.mjs <作ったサイト> 4427 & node prototypes/phase3/check-screen.mjs layout|sound [写真の置き場所]。音は消してある
import { launch } from '../phase1/chrome.mjs';
const [part, folder] = process.argv.slice(2), page = await launch(), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), SITE = 'http://localhost:4427/acoustic-lens/';
await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.live = { notices: [], pressed: 0, top: 0 };
  globalThis.AudioWorkletNode = class extends AudioWorkletNode { constructor(...a) { super(...a); this.port.addEventListener('message', ({ data }) => live.notices.push({ ...data, at: performance.now() }));
    const tap = a[0].createAnalyser(); tap.fftSize = 8192; this.connect(tap); const values = new Float32Array(8192); setInterval(() => { tap.getFloatTimeDomainData(values); for (const v of values) live.top = Math.max(live.top, Math.abs(v)); }, 40); } };` });
const choose = (id) => page.run(`(() => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '${id}'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const press = (name) => page.run(`(() => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === '${name}' && e.getBoundingClientRect().width > 0); if (!b) throw new Error('無い: ${name}'); live.pressed = performance.now(); b.click(); })()`);
const IDS = ['stiff', 'stiff-length'];
await page.size(1280, 800); await page.open(SITE);
if (part === 'layout') {
  for (const [w, h] of [[1920, 1080], [1366, 768], [1280, 800], [1280, 600], [1024, 768], [844, 390], [768, 1024], [390, 844], [360, 640], [320, 568]]) for (const lang of ['ja', 'en']) {
    await page.size(w, h); await page.run(`document.querySelector('button[lang=${lang}]').click()`); const rows = [];
    for (const id of process.env.ALL ? await page.run(`[...document.querySelector('select').options].map((o) => o.value).filter(Boolean)`) : ['string', ...IDS]) for (const tab of ['compare', 'rebuild']) {
      await choose(id); if (tab === 'rebuild') await press(lang === 'ja' ? '組み替え' : 'Rebuild'); await sleep(60);
      const [wide, out, hidden] = await page.run(`(() => { const wide = document.documentElement.scrollWidth - innerWidth; const out = [...document.querySelectorAll('header *, .controls *, .fields *, .compare *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5) && !e.closest('.sr-only'); }).length;
        const p = [...document.querySelectorAll('p')].find((e) => /^(見どころ|Look for)/.test(e.textContent)); let box = p; while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
        return [wide, out, p && box ? Math.round(p.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom) : null]; })()`);
      if (wide > 0 || out > 0 || hidden > 0) rows.push(`${id} ${tab} はみ出し ${wide}・${out} 見どころの隠れ ${hidden}`);
      if (folder && lang === 'ja' && [1280, 390].includes(w) && h > 700 && id !== 'string') await page.shot(`${folder}/${id}-${tab}-${w}.png`);
    }
    console.log(w, h, lang, rows.join(' / ') || '問題なし');
  }
} else {
  const play = async (label, name) => {
    const times = [], tops = [], lacks = [];
    for (let i = 0; i < 4; i++) {
      const count = await page.run('live.top = 0, live.notices.length'); await press(name); await sleep(700);
      const [started, top] = await page.run(`[live.notices.slice(${count}).find((n) => n.type === 'started')?.at - live.pressed, live.top]`); times.push(started); tops.push(top);
      await press('⏸ Pause'); await sleep(150); lacks.push(...await page.run(`live.notices.slice(${count}).filter((n) => n.type === 'ended').map((n) => n.lack)`)); await press('Reset'); await sleep(60);
    }
    console.log(label, name, '押してから', times.map((t) => t?.toFixed(0)).join('・'), 'ms、頭', tops.map((t) => t.toFixed(3)).join('・'), '足りなかった標本', Math.max(...lacks));
  };
  for (const id of IDS) for (const name of ['♪ 前の音', '♪ 後の音']) { await choose(id); await sleep(150); await play(id, name); }
  for (const set of ['length:1.5,tension:20,diameter:1.2,stiff:1', 'length:1.5,tension:20,at:5,diameter:1.2', 'length:0.2,tension:150,at:5,diameter:0.4,stiff:1', 'length:0.2,tension:20,at:5,diameter:1.2,stiff:1', 'at:5,decay:none,diameter:1,stiff:1']) { await page.open(`${SITE}?${Math.random()}#v=1&e=string-1&set=${set}`); await sleep(200); await play(set, '▶ 弾く'); }
}
console.log('画面の間違い', page.errors); await page.close();
