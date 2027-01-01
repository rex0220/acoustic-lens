// 実装の 3（設計書 8.11）の画面を、画面なしの Chrome で調べる。図の中の字のはみ出しと重なり、図の高さ、切れた計測の名前、値の欄のはみ出し。
// 使い方: node prototypes/phase1/serve.mjs <作ったサイト> 4427 & node prototypes/phase3/check-figures.mjs [文字の大きさ（16 か 32）] [写真の置き場所]
import { launch } from '../phase1/chrome.mjs';
const [text = '16', folder] = process.argv.slice(2), page = await launch({ text: Number(text) }), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), SITE = 'http://localhost:4427/acoustic-lens/';
const press = (name) => page.run(`(() => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === ${JSON.stringify(name)} && e.getBoundingClientRect().width > 0); if (!b) throw new Error('無い: ${name}'); b.click(); })()`);
const choose = (id) => page.run(`(() => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '${id}'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const NAMES = { ja: ['弦と管', '波形', '倍音', '値', '前と後'], en: ['String/pipe', 'Waveform', 'Harmonics', 'Values', 'Before and after'] };
const WILD = '#v=1&e=string-1&set=length:0.2,tension:20,diameter:1.2,stiff:1&from=string-1';
const look = () => page.run(`(() => {
  const found = [], seen = (e) => e.getBoundingClientRect().width > 0;
  for (const svg of [...document.querySelectorAll('svg[role=img]')].filter(seen)) { const box = svg.getBoundingClientRect(); const texts = [...svg.querySelectorAll('text')].map((t) => [t.textContent, t.getBoundingClientRect()]);
    for (const [word, r] of texts) if (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1) found.push('図の外 ' + word);
    for (const part of ['number', 'frequency', 'shift']) { let end = -1; for (const t of svg.querySelectorAll('[data-part=' + part + ']')) { const r = t.getBoundingClientRect(); if (r.left < end) found.push('重なり ' + part + ' ' + t.textContent); end = r.right; } } }
  for (const e of [...document.querySelectorAll('.meters dt')].filter(seen)) if (e.scrollWidth > e.clientWidth) found.push('切れた名前 ' + e.textContent);
  for (const e of [...document.querySelectorAll('.readings *, .compare *, .meters *, .figure-note *')].filter((e) => seen(e) && !e.closest('[aria-hidden=true]'))) { const r = e.getBoundingClientRect(); if (r.right > innerWidth + 0.5) found.push('窓の外 ' + e.textContent.slice(0, 20)); }
  for (const e of [...document.querySelectorAll('.readings > div, .compare')].filter(seen)) if (e.scrollWidth > e.parentElement.clientWidth + 1) found.push('欄の外 ' + e.textContent.slice(0, 20));
  return [[...new Set(found)], Math.round([...document.querySelectorAll('svg[role=img]')].filter(seen)[0].getBoundingClientRect().height)]; })()`);
await page.size(1280, 800); await page.open(SITE);
for (const [w, h] of [[1920, 1080], [1366, 768], [1280, 800], [1280, 600], [1024, 768], [844, 390], [768, 1024], [390, 844], [360, 640], [320, 568]]) for (const lang of ['ja', 'en']) {
  await page.size(w, h); await page.run(`document.querySelector('button[lang=${lang}]').click()`); const rows = [], tall = []; const [, wave, bars, values, compare] = NAMES[lang];
  for (const id of ['open-closed', 'stiff', 'stiff-length', 'wild']) {
    if (id === 'wild') { await page.open(`${SITE}?${Math.random()}${WILD}`); await page.run(`document.querySelector('button[lang=${lang}]').click()`); } else await choose(id);
    for (const [figure, tab] of [[bars, values], [wave, compare]]) { await press(figure); await press(tab); await sleep(50); const [found, height] = await look(); if (figure === bars) tall.push(`${id} ${height}`); if (found.length) rows.push(`${id} ${figure}: ${found.slice(0, 6).join('、')}`);
      if (folder && figure === bars && [1280, 390].includes(w) && h > 700) await page.shot(`${folder}/fig-${id}-${w}-${lang}-${text}.png`); }
  }
  console.log(w, h, lang, '倍音の図の高さ', tall.join('・'), rows.join(' / ') || '問題なし');
}
console.log('画面の間違い', page.errors); await page.close();
