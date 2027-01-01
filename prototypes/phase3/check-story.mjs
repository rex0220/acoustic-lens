// 実装の 4（設計書 8.11）の解説の欄を、画面なしの Chrome で調べる。欄に入りきらず、欄の中を送って読む分（ピクセル）と、横のはみ出し。いままでの弦と並べる。
// 使い方: npx vite --port 4428 を動かしておき、node prototypes/phase3/check-story.mjs [文字の大きさ %] [写真の置き場所]。音は消してある
import { launch } from '../phase1/chrome.mjs';
const [percent = '100', folder] = process.argv.slice(2), page = await launch(), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const press = (name) => page.run(`(() => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === '${name}' && e.getBoundingClientRect().width > 0); if (!b) throw new Error('無い: ${name}'); b.click(); })()`);
const STRINGS = { 標準: 'v=1&e=string-1', 硬い弦: 'v=1&e=string-1&set=diameter:1,stiff:1', ゆるい弦: 'v=1&e=string-1&set=tension:37.5,diameter:1,stiff:1', 低い弦: 'v=1&e=string-1&set=length:1.5,tension:20,diameter:1.2,stiff:1', 端の弦: 'v=1&e=string-1&set=length:0.2,tension:20,at:5,diameter:1.2,stiff:1' };
const SCENES = { 鳴り始め: ['', []], 途中: ['', ['Step ▶']], 節目: ['', Array(16).fill('Step ▶')], '0.1 秒': ['&t=0.1&len=tenth', []], '1x': ['', ['BEGIN']] };
const measure = () => page.run(`(() => { const area = document.querySelector('section.story'), box = area.querySelector('.scroll-pane');
  return [box.scrollHeight - box.clientHeight, Math.max(box.scrollWidth - box.clientWidth, area.scrollWidth - area.clientWidth), document.documentElement.scrollWidth - innerWidth]; })()`);
for (const [w, h] of [[1920, 1080], [1366, 768], [1280, 800], [1280, 600], [1024, 768], [844, 390], [768, 1024], [390, 844], [360, 640], [320, 568]]) for (const lang of ['ja', 'en']) {
  await page.size(w, h); const rows = [];
  for (const [name, hash] of Object.entries(STRINGS)) {
    const cells = [];
    for (const [scene, [more, clicks]] of Object.entries(SCENES)) {
      await page.open(`http://localhost:4428/?${Math.random()}#${hash}${more}`); await sleep(120);
      await page.run(`document.documentElement.style.fontSize = '${percent}%'; document.querySelector('button[lang=${lang}]').click()`);
      if (name !== '標準' && !(await page.run('location.hash')).includes('set=')) throw new Error(`読めない URL: ${name}`);
      for (const each of clicks) { await press(each === 'BEGIN' ? (lang === 'ja' ? '▶ 弾く' : '▶ Pluck') : each); if (each !== 'BEGIN') await sleep(12); }
      await sleep(clicks.length ? 450 : 60);
      const [hidden, side, wide] = await measure(); cells.push(`${scene} ${hidden}${side > 0 || wide > 0 ? `★横 ${side}・${wide}` : ''}`);
      if (folder && [1280, 390].includes(w) && h > 700 && name !== '標準' && percent === '100') await page.shot(`${folder}/${name}-${scene}-${w}-${lang}.png`);
    }
    rows.push(`${name}: ${cells.join('、')}`);
  }
  console.log(`${w}×${h} ${lang}　${rows.join('　')}`);
}
console.log('画面の間違い', page.errors); await page.close();
