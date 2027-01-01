// README の写真を撮る（設計書 5.13、付録 C.13）。言語ごとに 4 枚。初めの 2 枚は、案内の手順に出る場面。3 枚めは、吹いている管（付録 C.25）。4 枚めは、硬い弦の倍音の図（付録 C.32）。終わりに、リンクの見出しの画像（6.9）を 1 枚。
// 撮る前に、画面の言語・大きい図・時刻・値が、README の写真の説明（画像は index.html の og:image:alt）に書いた数と合うかを確かめ、違えば撮らずに止める（1G-06）。撮った後は、目でも見る。
// 使い方: check-screen.mjs と同じように配ってから、node prototypes/phase1/photos.mjs [写真を置く場所（無ければ docs/images。画像は public/card.png）]
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './chrome.mjs';
const to = process.argv[2] ?? fileURLToPath(new URL('../../docs/images', import.meta.url)); mkdirSync(to, { recursive: true });
const NAMES = { ja: { readme: 'README.ja.md', body: '弦と管', bars: '倍音', compare: '前と後', bounced: '左の端', breath: '息: 中へ 88%', turned: '1 倍音の波が、1 往復しました', shift: '+147' }, en: { readme: 'README.md', body: 'String/pipe', bars: 'Harmonics', compare: 'Before and after', bounced: 'left end', breath: 'Breath: 88% in', turned: 'The wave of harmonic 1 has made 1 round trip', shift: '+147' } };
/** README の、その写真の説明 */
const altOf = (lang, photo) => new RegExp(`!\\[([^\\]]+)\\]\\(docs/images/${photo}-${lang}\\.png\\)`).exec(readFileSync(new URL(`../../${NAMES[lang].readme}`, import.meta.url), 'utf8'))[1];
/** リンクの見出しの、画像の説明 */
const cardAlt = () => /property="og:image:alt" content="([^"]+)"/.exec(readFileSync(new URL('../../index.html', import.meta.url), 'utf8'))[1];
/** いまの画面が、撮るはずの場面か */
async function check(page, lang, photo, figure, ...words) {
  const now = await page.run(`(() => { const clean = (e) => e.innerText.replaceAll('\\u00a0', ' '); return { lang: document.documentElement.lang, figures: [...document.querySelectorAll('[aria-pressed=true]')].map((b) => b.textContent.trim()), clock: [...document.querySelectorAll('.controls input')].at(-1).getAttribute('aria-valuetext'), all: clean(document.body), fits: document.documentElement.scrollHeight <= innerHeight, outlines: document.querySelectorAll('svg [data-part=outline]').length }; })()`);
  const alt = photo === 'card' ? cardAlt() : altOf(lang, photo), numbers = alt.match(/[\d.]*\d(?: ?(?:Hz|ms|ミリ秒))/g) ?? [];
  const wrong = [now.lang === lang ? '' : `言語 ${now.lang}`, now.fits ? '' : '窓に収まらない', photo === 'bounce' || now.outlines > 0 ? '' : '枠線の棒が無い', now.figures.includes(figure) ? '' : `図 ${now.figures}`, ...[...numbers, ...words].filter((word) => !`${now.all} ${now.clock}`.includes(word))].filter((each) => each !== '');
  if (wrong.length > 0 || numbers.length === 0) throw new Error(`${photo}-${lang}: 画面と説明が合わない: ${wrong.join('、') || '説明に数が無い'}`);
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
  await act(`await choose('open-closed'); for (let i = 0; i < 10; i += 1) await press('Step ▶'); await press('${n.bars}');`); // 値の欄は、初めから「前と後」（6.3）
  await check(page, lang, 'harmonics', n.bars, n.compare);
  await page.shot(`${to}/harmonics-${lang}.png`);
  await page.open('about:blank'); await page.open(`http://127.0.0.1:${process.env.PORT ?? 4417}/acoustic-lens/#v=1&e=blow-open-strong-1&from=blow-open-1&t=1&tab=compare`);
  await act(`document.querySelector('button[lang=${lang}]').click(); await wait(80); await press('Step ▶');`);
  await check(page, lang, 'blow', n.body, n.compare, n.breath, '100 Pa', '500 Pa');
  await page.shot(`${to}/blow-${lang}.png`);
  await act(`await choose('stiff'); for (let i = 0; i < 16; i += 1) await press('Step ▶'); await press('${n.bars}');`);
  await check(page, lang, 'stiff', n.bars, n.compare, n.turned, n.shift);
  await page.shot(`${to}/stiff-${lang}.png`);
}
// リンクの見出しの画像（P36）。「開管と閉管」の、12 回めの Step。小さい図の枠線と、「前と後」の表も入る
await page.size(1200, 630); await page.open(`http://127.0.0.1:${process.env.PORT ?? 4417}/acoustic-lens/`);
await act(`document.querySelector('button[lang=ja]').click(); await wait(80); await choose('open-closed'); for (let i = 0; i < 12; i += 1) await press('Step ▶');`);
await check(page, 'ja', 'card', NAMES.ja.body, NAMES.ja.compare, '閉じた端', '音圧が低い、帰りの波', '左へ進んでいます');
await page.shot(process.argv[2] === undefined ? fileURLToPath(new URL('../../public/card.png', import.meta.url)) : `${to}/card.png`);
console.log(page.errors); await page.close();
