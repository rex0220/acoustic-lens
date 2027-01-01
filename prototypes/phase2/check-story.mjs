// 解説の欄に、文が収まるかを測る（設計書 7.9、付録 C.24）。使い方: node prototypes/phase1/serve.mjs <作ったサイト> 4427 & cd prototypes/phase1; node --import ./hooks.mjs ../phase2/check-story.mjs [写真の置き場所]
import { createRun, parseInstrument } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
import { launch } from '../phase1/chrome.mjs';
const [folder] = process.argv.slice(2), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** 標準の管の、440 往復めから k/16 の時刻（秒） */
const { roundTrip, tickSeconds } = createRun(parseInstrument(SAMPLES['blow-open-1']).instrument);
const mark = (k) => Number(((440 + k / 16) * roundTrip * tickSeconds).toFixed(7));
const STRONG = 'e=blow-closed-strong-1&set=blow:1200&from=blow-closed-1', OPEN = 'e=blow-open-1&from=open-pipe-1';
const SCENES = [
  // 名前、URL、動かす秒（無ければ止まったまま）
  ['弦の 1x', 'e=string-1', 0.5], ['たたく管の途中', 'e=open-pipe-1&t=0.0005'], ['たたく閉管の 1x', 'e=closed-pipe-1', 0.15],
  ['口の空気', `${OPEN}&t=${mark(4)}`], ['往復の節目', `${STRONG}&t=${mark(0)}`], ['反射', `${OPEN}&t=${mark(2)}`], ['0.1 秒', `${OPEN}&t=1&len=tenth`], ['息を弱める', `${OPEN}&t=1.99&len=tenth`], ['息を弱める 減らない', 'e=blow-open-1&set=decay:none&t=1.99&len=tenth'], ['吹き終わり', `${OPEN}&t=2`], ['鳴り終わり', `${STRONG}&t=2.5`],
  ['鳴らない 遅い', 'e=blow-open-1&set=blow:57&t=1'], ['鳴らない 育たない', 'e=blow-open-1&set=blow:40&t=1'], ['1x 育つ途中', `${OPEN}`, 0.15], ['1x 跳んだ閉管', 'e=blow-closed-strong-1&from=blow-closed-1', 1], ['1x 5 倍音', STRONG, 1], ['1x 吹き終わりの後', STRONG, 2.05],
];
const SIZES = [[1280, 800], [1440, 900], [1024, 768], [390, 844], [320, 568]];
const lanes = [0, 1, 2];
const rows = new Map(SCENES.map(([name]) => [name, []]));
await Promise.all(lanes.map(async (lane) => {
  const page = await launch({ text: 16 });
  for (const [name, hash, seconds] of SCENES.filter((_, i) => i % lanes.length === lane)) for (const language of ['ja', 'en']) {
    await page.size(1280, 800); await page.open('about:blank'); await page.open(`http://127.0.0.1:4427/acoustic-lens/#v=1&${hash}`); await sleep(120);
    await page.run(`document.querySelector('button[lang=${language}]')?.click()`);
    if (seconds) { await page.run(`document.querySelector('.controls button').click()`); await sleep(seconds * 1000); }
    await sleep(350);
    for (const [w, h] of SIZES) {
      await page.size(w, h); await sleep(60);
      const [title, need, have, notice] = await page.run(`(() => { const story = document.querySelector('section.story'); const pane = story.querySelector('.scroll-pane'); return [story.querySelector('h2').textContent, pane.scrollHeight, pane.clientHeight, document.querySelector('.notice')?.textContent ?? '']; })()`);
      if (notice || (language === 'ja' && w === 1280)) rows.get(name).unshift(`${title} ${notice}`);
      rows.get(name).push(`${language} ${w}: ${need > have + 1 ? `送る ${need}/${have}` : `${need}/${have}`}`);
      if (folder && w === 1280) await page.shot(`${folder}/story-${name}-${language}.png`);
      if (page.errors.length > 0) console.log(name, page.errors.join());
    }
  }
  await page.close();
}));
for (const [name, list] of rows) console.log(`${name}: ${list.join(' | ')}`);
