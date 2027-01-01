// README の写真に使う場面を探す。「強く吹く（開管）」の、吹き始めから 1 秒のあたりを 1/8 ずつ進めて撮る。使い方: 配ってから、node prototypes/phase2/blow-photo.mjs <写真の置き場所>
import { launch } from '../phase1/chrome.mjs';
const [folder] = process.argv.slice(2), page = await launch(), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
await page.size(1400, 880); await page.open('http://127.0.0.1:4427/acoustic-lens/#v=1&e=blow-open-strong-1&from=blow-open-1&t=1&tab=compare'); await sleep(200);
await page.run(`document.querySelector('button[lang=ja]').click()`);
for (let i = 1; i <= 8; i += 1) {
  await page.run(`[...document.querySelectorAll('.controls button')].find((e) => e.textContent.trim() === 'Step ▶').click()`); await sleep(700);
  console.log(i, await page.run(`[document.querySelector('.story').innerText.replace(/\\n+/g, ' / ').slice(0, 260), document.querySelector('[data-part=inward]')?.textContent, [...document.querySelectorAll('.controls input')].at(-1).getAttribute('aria-valuetext')].join(' ｜ ')`));
  await page.shot(`${folder}/blow-${i}.png`);
}
await page.close();
