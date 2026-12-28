// 解説の文が、欄の中で送らずに読めるかを調べる（設計書 5.9、付録 C.10）。欄の高さが、文で変わらないことも見る。
// 使い方: check-screen.mjs と同じ準備をしてから、node prototypes/phase1/check-story.mjs [何組目] [組の数]
import { launch } from './chrome.mjs';
const SIZES = [[1920, 1080], [1440, 900], [1366, 768], [1366, 650], [1200, 600], [1024, 768], [768, 1024], [768, 680], [667, 375], [480, 544], [430, 932], [390, 844], [390, 667], [360, 740], [320, 568]];
const [part = 0, parts = 1] = process.argv.slice(2).map(Number);
const probe = `(async () => {
  const one = (s) => document.querySelector(s), drawn = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  const set = (e, proto, value, type) => { Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(e, value); e.dispatchEvent(new Event(type, { bubbles: true })); };
  const group = (...names) => [...document.querySelectorAll('[role=group]')].find((e) => names.includes(e.getAttribute('aria-label')));
  const slider = () => [...document.querySelectorAll('input[type=range]')].at(-1), button = (i) => [...one('.controls').querySelectorAll('button')][i];
  const seen = [], heights = new Set();
  for (const lang of ['ja', 'en']) { one('button[lang=' + lang + ']').click();
    for (const id of ['string', 'open-closed', 'pluck', 'beats']) { set(one('select'), HTMLSelectElement, id, 'change'); await drawn();
      const trip = id === 'open-closed' ? 224 : id === 'beats' ? 224 : 432, end = Number(slider().max);
      group('1 区間', 'Section').children[0].click();
      const look = async (name) => { await drawn(); const pane = one('.story .scroll-pane'); heights.add(Math.round(one('.story').getBoundingClientRect().height)); seen.push([pane.scrollHeight - pane.clientHeight, pane.clientHeight, lang, id, name, one('.story h2').textContent]); };
      for (let k = 0; k <= 36; k += 1) { set(slider(), HTMLInputElement, String(Math.round((k * trip) / 16)), 'input'); await look('1/8 × ' + k); }
      set(slider(), HTMLInputElement, String(end), 'input'); await look('鳴り終わり');
      group('1 区間', 'Section').children[2].click(); set(slider(), HTMLInputElement, String(Math.round(end / 8)), 'input'); await look('0.1 秒');
      group('1 区間', 'Section').children[0].click(); button(0).click(); await look('1x'); button(1).click();
    } }
  const over = seen.filter(([d]) => d > 1), worst = [...over].sort((a, b) => b[0] - a[0]);
  const name = (list) => list.map(([d, h, ...at]) => at.join(' ') + ' +' + d).join(' | ');
  return { count: seen.length, fits: seen.length - over.length, heights: [...heights], pane: seen[0][1], worst: name(worst.slice(0, 2)), scenes: [...new Set(over.map((row) => row[2] + ' ' + row[5].replace(/[0-9.]+/g, 'n')))].length };
})()`;
const page = await launch();
try {
  for (const [i, [w, h]] of SIZES.entries()) {
    if (i % parts !== part) continue;
    await page.size(w, h); await page.open(`http://127.0.0.1:${process.env.PORT ?? 4417}/acoustic-lens/`);
    const { count, fits, heights, pane, worst } = await page.run(probe);
    console.log(`${w}×${h} 欄 ${heights.join('/')}（中 ${pane}） 送らずに読める ${fits}/${count}（${Math.round((fits / count) * 100)}%） ${worst}`);
  }
  if (page.errors.length > 0) console.log(page.errors);
} finally { await page.close(); }
