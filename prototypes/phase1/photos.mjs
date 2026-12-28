// README の写真を撮る（設計書 5.13、付録 C.13）。言語ごとに 2 枚。どちらも、案内の手順に出る場面。
// 使い方: check-screen.mjs と同じように配ってから、node prototypes/phase1/photos.mjs [写真を置く場所（無ければ docs/images）]
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './chrome.mjs';
const to = process.argv[2] ?? fileURLToPath(new URL('../../docs/images', import.meta.url)); mkdirSync(to, { recursive: true });
const NAMES = { ja: { bars: '倍音', compare: '前と後' }, en: { bars: 'Harmonics', compare: 'Before and after' } };
const help = `const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const press = async (name) => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === name && e.getBoundingClientRect().width > 0); if (!b) throw new Error('無い: ' + name); b.click(); await wait(60); };
const choose = async (id) => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, id); s.dispatchEvent(new Event('change', { bubbles: true })); await wait(80); };`;
const page = await launch();
const act = (code) => page.run(`(async () => { ${help} ${code} await wait(900); })()`);
await page.size(1400, 880);
for (const [lang, n] of Object.entries(NAMES)) {
  await page.open(`http://127.0.0.1:${process.env.PORT ?? 4417}/acoustic-lens/`);
  await act(`document.querySelector('button[lang=${lang}]').click(); await wait(80); await press('Step ▶'); await press('Step ▶');`);
  await page.shot(`${to}/bounce-${lang}.png`);
  await act(`await choose('open-closed'); for (let i = 0; i < 10; i += 1) await press('Step ▶'); await press('${n.bars}'); await press('${n.compare}');`);
  await page.shot(`${to}/harmonics-${lang}.png`);
}
console.log(page.errors); await page.close();
