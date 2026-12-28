// README の写真を撮る（設計書 5.13、付録 C.13）。言語ごとに 2 枚。どちらも、案内の手順に出る場面。
// 撮る前に、画面の言語・大きい図・時刻・値が、README の写真の説明に書いた数と合うかを確かめ、違えば撮らずに止める（1G-06）。撮った後は、目でも見る。
// 使い方: check-screen.mjs と同じように配ってから、node prototypes/phase1/photos.mjs [写真を置く場所（無ければ docs/images）]
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './chrome.mjs';
const to = process.argv[2] ?? fileURLToPath(new URL('../../docs/images', import.meta.url)); mkdirSync(to, { recursive: true });
const NAMES = { ja: { readme: 'README.ja.md', body: '弦と管', bars: '倍音', compare: '前と後', bounced: '左の端' }, en: { readme: 'README.md', body: 'String/pipe', bars: 'Harmonics', compare: 'Before and after', bounced: 'left end' } };
/** README の、その写真の説明 */
const altOf = (lang, photo) => new RegExp(`!\\[([^\\]]+)\\]\\(docs/images/${photo}-${lang}\\.png\\)`).exec(readFileSync(new URL(`../../${NAMES[lang].readme}`, import.meta.url), 'utf8'))[1];
/** いまの画面が、撮るはずの場面か */
async function check(page, lang, photo, figure, ...words) {
  const now = await page.run(`(() => { const clean = (e) => e.innerText.replaceAll('\\u00a0', ' '); return { lang: document.documentElement.lang, figures: [...document.querySelectorAll('[aria-pressed=true]')].map((b) => b.textContent.trim()), clock: [...document.querySelectorAll('.controls input')].at(-1).getAttribute('aria-valuetext'), all: clean(document.body) }; })()`);
  const alt = altOf(lang, photo), numbers = alt.match(/[\d.]*\d(?: ?(?:Hz|ms|ミリ秒))/g) ?? [];
  const wrong = [now.lang === lang ? '' : `言語 ${now.lang}`, now.figures.includes(figure) ? '' : `図 ${now.figures}`, ...[...numbers, ...words].filter((word) => !`${now.all} ${now.clock}`.includes(word))].filter((each) => each !== '');
  if (wrong.length > 0 || numbers.length === 0) throw new Error(`${photo}-${lang}: 画面と README が合わない: ${wrong.join('、') || '説明に数が無い'}`);
  console.log(`${photo}-${lang}: ${figure}、${now.clock}、${numbers.join('、')}`);
}
const help = `const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const press = async (name) => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === name && e.getBoundingClientRect().width > 0); if (!b) throw new Error('無い: ' + name); b.click(); await wait(60); };
const choose = async (id) => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, id); s.dispatchEvent(new Event('change', { bubbles: true })); await wait(80); };`;
const page = await launch();
const act = (code) => page.run(`(async () => { ${help} ${code} await wait(900); })()`);
await page.size(1400, 880);
for (const [lang, n] of Object.entries(NAMES)) {
  await page.open(`http://127.0.0.1:${process.env.PORT ?? 4417}/acoustic-lens/`);
  await act(`document.querySelector('button[lang=${lang}]').click(); await wait(80); await press('Step ▶'); await press('Step ▶');`);
  await check(page, lang, 'bounce', n.body, n.bounced);
  await page.shot(`${to}/bounce-${lang}.png`);
  await act(`await choose('open-closed'); for (let i = 0; i < 10; i += 1) await press('Step ▶'); await press('${n.bars}'); await press('${n.compare}');`);
  await check(page, lang, 'harmonics', n.bars, n.compare);
  await page.shot(`${to}/harmonics-${lang}.png`);
}
console.log(page.errors); await page.close();
