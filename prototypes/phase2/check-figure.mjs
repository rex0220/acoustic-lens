// 吹く管の説明の文が増えたので、大きい図の高さが足りるかを、窓ごとに測る（2B-12、設計書 5.6・7.8）。文字の重なりと、図の外へ出た字も数える。
// 使い方: node prototypes/phase1/serve.mjs <作ったサイト> 4427 & node prototypes/phase2/check-figure.mjs
import { launch } from '../phase1/chrome.mjs';
const SIZES = [[1920, 1080], [1366, 650], [1280, 800], [1280, 720], [1200, 600], [1024, 768], [1024, 680], [768, 1024], [768, 680], [767, 544], [844, 390], [667, 375], [568, 320], [480, 320], [480, 543], [430, 932], [390, 844], [390, 667], [360, 740], [360, 480], [320, 568], [320, 480]];
const CASES = {
  'たたく（いままで）': 'v=1&e=closed-pipe-1&from=open-pipe-1&t=0.05&only=2',
  '吹く 開': 'v=1&e=blow-open-strong-1&from=blow-open-1&t=1.5&only=2',
  '吹く 開・補正': 'v=1&e=blow-open-strong-1&set=correction:1,blow:1200&from=blow-open-1&t=1.5&only=4',
  '吹く 閉': 'v=1&e=blow-closed-strong-1&set=length:1.2,decay:none,blow:1200&from=blow-closed-1&t=1.5&only=3',
  '倍音': 'v=1&e=blow-open-1&from=open-pipe-1&t=0.0004&fig=bars',
  '倍音 強さ違い': 'v=1&e=blow-open-strong-1&from=blow-open-1&t=1.5&fig=bars',
  '倍音 たたく途中': 'v=1&e=closed-pipe-1&from=open-pipe-1&t=0.0004&fig=bars',
  '波形': 'v=1&e=blow-open-strong-1&from=blow-open-1&t=1.5&fig=wave',
};
const probe = `(() => { const svg = document.querySelector('.figure svg'), own = svg.getBoundingClientRect(); const words = [...svg.querySelectorAll('text')].filter((e) => e.dataset.part !== 'silent').map((e) => [e.textContent, e.getBoundingClientRect()]);
  const hits = []; words.forEach(([a, p], i) => { if (p.left < own.left - 2 || p.right > own.right + 2 || p.top < own.top - 4 || p.bottom > own.bottom + 4) hits.push('外 ' + a); for (const [b, q] of words.slice(i + 1)) if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 4) hits.push(a + ' × ' + b); });
  const c = document.querySelector('.controls').getBoundingClientRect(); return [Math.round(own.height), hits, Math.max(0, document.documentElement.scrollWidth - innerWidth), Math.round(c.height)]; })()`;
// 目安に届かないものだけを書き出す。ALL=1 なら全部
const isBad = (tall, h, hits, over) => tall < (h < 320 ? 85 : 120) || hits.length > 0 || over > 0;
const lanes = process.argv[2] ? [Number(process.argv[2])].flatMap((text) => [[text, 0, 2], [text, 1, 2]]) : [[16, 0, 4], [16, 1, 4], [16, 2, 4], [16, 3, 4]];
let least = Infinity;
const jobs = SIZES.flatMap((size) => ['ja', 'en'].map((language) => [size, language]));
const lines = await Promise.all(lanes.map(async ([text, lane, count]) => {
  const page = await launch({ text }), out = [];
  for (const [i, [[w, h], language]] of jobs.entries()) {
    if (i % count !== lane) continue;
    await page.size(w, h); const found = [];
    for (const [name, hash] of Object.entries(CASES)) {
      await page.open('about:blank'); await page.open(`http://127.0.0.1:4427/acoustic-lens/#${hash}`); await page.run(`document.querySelector('button[lang=${language}]')?.click()`); await new Promise((ok) => setTimeout(ok, 90));
      const [tall, hits, over, controls] = await page.run(probe); least = Math.min(least, tall); if (process.env.ALL || isBad(tall, h, hits, over)) found.push(`${name} ${tall}${hits.length ? ` [${hits.join(' / ')}]` : ''}${over ? ` はみ出し ${over}` : ''}${name === '吹く 開' ? ` 操作の欄 ${controls}` : ''}`);
    }
    if (found.length > 0) out.push([i, `${w}×${h} ${language}: ${found.join(' ｜ ')}`]);
  }
  await page.close(); return out;
}));
console.log(lines.flat().sort(([a], [b]) => a - b).map(([, line]) => line).join('\n') || '目安に届かないものは無い', '\nいちばん低い図', least);
