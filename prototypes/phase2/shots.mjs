// 実装の 3（設計書 7.12）の画面を、共有 URL で開いて撮る。使い方: node prototypes/phase1/serve.mjs <作ったサイト> 4427 & node prototypes/phase2/shots.mjs <写真の置き場所> [名前の一部]
import { launch } from '../phase1/chrome.mjs';
const [folder, only = ''] = process.argv.slice(2), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const CASES = [
  // 名前、URL、幅、高さ、文字、言語、始めてからの秒（無ければ止まったまま）
  ['open-weak', 'v=1&e=blow-open-1&t=1.5', 1280, 800],
  ['open-strong', 'v=1&e=blow-open-strong-1&from=blow-open-1&t=1.5&only=2&tab=compare', 1280, 800],
  ['open-start', 'v=1&e=blow-open-1&tab=rebuild', 1280, 800],
  ['open-after', 'v=1&e=blow-open-strong-1&from=blow-open-1&t=2.1', 1280, 800],
  ['tap-blow', 'v=1&e=blow-open-1&from=open-pipe-1&t=1&fig=bars&tab=compare', 1280, 800],
  ['closed-max', 'v=1&e=blow-closed-strong-1&set=blow:1200,length:1.2,decay:none&from=blow-closed-1&t=1.5&fig=bars&tab=compare', 1280, 800],
  ['silent', 'v=1&e=blow-open-1&set=blow:40&from=open-pipe-1&t=1', 1280, 800],
  ['silent-bars', 'v=1&e=blow-open-1&set=blow:40&from=open-pipe-1&t=1&fig=bars&tab=compare', 1280, 800],
  ['correction', 'v=1&e=blow-open-1&set=correction:1,blow:1200&t=1.5&only=3', 1280, 800],
  ['narrow-320', 'v=1&e=blow-open-strong-1&from=blow-open-1&t=1.5&only=2&tab=compare', 320, 568],
  ['narrow-390', 'v=1&e=blow-closed-strong-1&from=blow-closed-1&t=1.5&only=3&tab=rebuild', 390, 844],
  ['large-text', 'v=1&e=blow-open-strong-1&from=blow-open-1&t=1.5', 1280, 800, 32],
  ['large-narrow', 'v=1&e=blow-open-strong-1&from=blow-open-1&t=1.5', 390, 844, 32],
  ['english', 'v=1&e=blow-closed-strong-1&from=blow-closed-1&t=1.5&only=3', 1280, 800, 16, 'en'],
  ['english-bars', 'v=1&e=blow-open-strong-1&from=open-pipe-1&t=2.05&fig=bars&tab=compare', 1280, 800, 16, 'en'],
  ['playing', 'v=1&e=blow-open-strong-1&from=blow-open-1', 1280, 800, 16, 'ja', 1.2],
  ['figure-320', 'v=1&e=blow-open-strong-1&from=blow-open-1&t=1.5&only=2', 320, 568, 16, 'ja', 0, '.figure-note'],
  ['figure-320-bars', 'v=1&e=blow-open-1&from=open-pipe-1&t=0.0004&fig=bars', 320, 568, 16, 'en', 0, '.figure-note'],
  ['figure-large', 'v=1&e=blow-closed-strong-1&set=blow:1200&from=blow-closed-1&t=1.5&only=5', 390, 844, 32, 'ja', 0, '.figure-note'],
  ['bars-large', 'v=1&e=blow-open-1&from=open-pipe-1&t=0.0004&fig=bars', 390, 844, 32, 'ja', 0, '.figure-note'],
  ['tiny-ja', 'v=1&e=blow-open-strong-1&set=correction:1,blow:1200&from=blow-open-1&t=1.5&only=4', 320, 568, 32, 'ja', 0, '.figure svg'],
  ['tiny-en', 'v=1&e=blow-open-strong-1&from=blow-open-1&t=1.5', 320, 568, 32, 'en', 0, '.figure svg'],
  ['short-ja', 'v=1&e=blow-open-strong-1&set=correction:1,blow:1200&from=blow-open-1&t=1.5&only=4', 480, 320, 16, 'ja', 0, '.figure'],
  ['long-value-1280', 'v=1&e=blow-open-1&set=blow:57.12345678901235&t=1&tab=rebuild', 1280, 800],
  ['long-value-320', 'v=1&e=blow-open-1&set=blow:57.12345678901235&t=1', 320, 568, 16, 'en'],
  ['both-tags', 'v=1&e=blow-open-1&from=open-pipe-1&t=0.0004&fig=bars', 1280, 800],
  ['one-tag', 'v=1&e=blow-open-1&from=open-pipe-1&t=0.05&fig=bars', 1280, 800],
  ['wave-short', 'v=1&e=blow-open-strong-1&from=blow-open-1&t=1.5&fig=wave', 1280, 800],
  ['wave-long', 'v=1&e=blow-open-1&from=open-pipe-1&t=0.3&fig=wave&wave=long&tab=rebuild', 1280, 800],
  ['silent-before', 'v=1&e=blow-open-1&from=blow-open-1&fset=blow:40&t=1&fig=bars&tab=compare', 1280, 800],
].filter(([name]) => name.includes(only));
// Chrome を 4 つ並べて撮る
const jobs = [16, 32].flatMap((text) => { const mine = CASES.filter(([, , , , size = 16]) => size === text), lanes = text === 16 ? 3 : 1; return Array.from({ length: lanes }, (_, i) => [text, mine.filter((_, j) => j % lanes === i)]); }).filter(([, mine]) => mine.length > 0);
await Promise.all(jobs.map(async ([size, mine]) => {
  const page = await launch({ text: size });
  for (const [name, hash, w, h, , language = 'ja', seconds, show] of mine) {
    await page.size(w, h); await page.open('about:blank'); await page.open(`http://127.0.0.1:4427/acoustic-lens/#${hash}`); await sleep(150);
    await page.run(`document.querySelector('button[lang=${language}]')?.click()`);
    if (seconds) { await page.run(`document.querySelector('.controls button').click()`); await sleep(seconds * 1000); }
    if (show) await page.run(`(() => { const all = [...document.querySelectorAll('${show}')]; all.at(-1)?.scrollIntoView({ block: 'end' }); })()`);
    await sleep(120);
    const [chosen, over, notice] = await page.run(`[document.querySelector('select').value, document.documentElement.scrollWidth - innerWidth, document.querySelector('[role=alert], .notice')?.textContent ?? '']`);
    console.log(name, chosen, over > 0 ? `はみ出し ${over}` : '', notice, page.errors.join());
    await page.shot(`${folder}/${name}.png`);
  }
  await page.close();
}));
