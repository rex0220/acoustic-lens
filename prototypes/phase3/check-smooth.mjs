// 1x で鳴らしている間の、描き替えの間隔を、画面なしの Chrome で測る。使い方: node prototypes/phase1/serve.mjs <作ったサイト> 4427 & node prototypes/phase3/check-smooth.mjs <図の名前> <共有 URL の set の中身> ...
import { launch } from '../phase1/chrome.mjs';
const page = await launch(), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), SITE = process.env.SITE ?? 'http://localhost:4427/acoustic-lens/';
await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.frames = []; const mark = (t) => { frames.push(t); requestAnimationFrame(mark); }; requestAnimationFrame(mark);` });
const press = (name) => page.run(`(() => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === '${name}' && e.getBoundingClientRect().width > 0); if (!b) throw new Error('無い: ${name}'); b.click(); })()`);
const [figure, ...sets] = process.argv.slice(2);
await page.size(1280, 800); await page.open(SITE);
for (const set of sets) {
  await page.open(`${SITE}?${Math.random()}#v=1&e=string-1&set=${set}`); await sleep(300); await press(figure); await press('▶ 弾く'); await sleep(1200);
  const intervals = await page.run(`(async () => { frames.length = 0; await new Promise((ok) => setTimeout(ok, 4000)); return frames.slice(1).map((t, i) => t - frames[i]); })()`);
  const at = (list, share) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * share)].toFixed(1);
  console.log(set.padEnd(60), figure, '枚', intervals.length, '間隔 中央', at(intervals, 0.5), '95%', at(intervals, 0.95), '最大', at(intervals, 1), ' 25ms 超', intervals.filter((t) => t > 25).length);
}
console.log('画面の間違い', page.errors); await page.close();
