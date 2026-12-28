// 使い方の案内の「はじめに」の手順を、本物の Chrome で、書いてあるとおりに押して通す（HLP-04、設計書 5.13、付録 C.13）。2 つの言語で行う。
// 押すものは、案内の文の [名前] から読む。結果の数も、案内の文から読んで、画面にあるかを見る。画面に出ない数（回数など）は、並べて出す。
// 使い方: check-screen.mjs と同じように配ってから、node prototypes/phase1/check-guide.mjs [ja / en] [幅] [高さ]
import { launch } from './chrome.mjs';
const [only, width = 1280, height = 800] = process.argv.slice(2);
const page = await launch(); let bad = 0;
const help = `const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const seen = (e) => e.getBoundingClientRect().width > 0;
const press = async (name, ms = 60) => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === name && seen(e)); if (!b) throw new Error('押すものが無い: ' + name); if (b.getAttribute('aria-disabled') === 'true') throw new Error('押せない: ' + name); b.click(); await wait(ms); };
const choose = async (name) => { const s = document.querySelector('select'); const o = [...s.options].find((e) => e.textContent === name); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value); s.dispatchEvent(new Event('change', { bubbles: true })); await wait(60); };
const slide = async (name, value) => { const i = [...document.querySelectorAll('.controls label')].find((e) => e.textContent.startsWith(name)).querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, value); i.dispatchEvent(new Event('input', { bubbles: true })); await wait(700); };
const steps = async (name, count) => { for (let i = 0; i < count; i += 1) await press(name, 40); await wait(450); };
const clock = () => [...document.querySelectorAll('.controls input')].at(-1).getAttribute('aria-valuetext');
const story = () => document.querySelector('.story').innerText.replace(/\\n+/g, ' / ');
const more = async () => { const b = document.querySelector('button[aria-expanded=false]'); if (b && seen(b)) { b.click(); await wait(60); } };`;
const act = (code) => page.run(`(async () => { ${help} ${code} })()`);
const q = JSON.stringify;
for (const lang of only ? [only] : ['ja', 'en']) {
  await page.size(Number(width), Number(height)); await page.open(process.env.SITE ?? `http://127.0.0.1:${process.env.PORT ?? 4417}/acoustic-lens/`); await act(`document.querySelector('button[lang=${lang}]').click(); await wait(100); await more();`);
  const guide = await act(`document.querySelector('header button[aria-haspopup=dialog]').click(); await wait(100); const list = [...document.querySelectorAll('dialog ol li')].map((li) => { const [action, result] = li.querySelectorAll('p'); return { action: action.textContent, names: [...action.querySelectorAll('strong')].map((s) => s.textContent), result: result.textContent, resultNames: [...result.querySelectorAll('strong')].map((s) => s.textContent), numbers: result.textContent.match(/[−+]?[\\d,.]*\\d(?: ?(?:Hz|ms|ミリ秒))?/g) ?? [] }; }); [...document.querySelectorAll('dialog button')].at(-1).click(); await wait(100); return list;`);
  const ja = lang === 'ja', counts = guide.map(({ action, result }) => [...`${action} ${result}`.matchAll(/(\d+) (?:回|more times|times)/g)].map(([, n]) => Number(n)));
  const pick = (i, ...order) => order.map((k) => guide[i].names[k]);
  const go = [
    () => { const [sample, speed, once, begin] = ja ? pick(0, 1, 2, 3, 4) : pick(0, 0, 2, 3, 4); return `await choose(${q(sample)}); await press(${q(once)}); await press(${q(begin)}, 900); const early = { clock: clock(), story: story() }; const until = performance.now() + 8000; while (document.querySelectorAll('.controls button')[1].getAttribute('aria-disabled') !== 'true') { if (performance.now() > until) throw new Error('鳴り終わらない: ' + clock()); await wait(50); } await wait(250); window.early = early;`; },
    () => { const [begin, pause] = pick(1, 0, 1); return `await press(${q(begin)}, 800); await press(${q(pause)}, 100); const at = clock(); await press(${q(guide[1].resultNames[0])}, 300); const later = clock(); await press(${q(pause)}); window.early = { at, later };`; },
    () => { const [reset, , , step] = ja ? pick(2, 0, 1, 2, 3) : pick(2, 0, 1, 2, 3); return `await press(${q(reset)}); await press('1/8'); await steps(${q(step)}, 2);`; },
    () => `await steps(${q(guide[3].names[0])}, ${counts[3][0]});`,
    () => `await press(${q(ja ? guide[4].names[1] : guide[4].names[0])}, 500);`,
    () => `await press(${q(guide[5].names[0])}, 450); const back = clock(); await press(${q(guide[5].names[1])}, 450); window.early = { back };`,
    () => { const [sample, before, after] = ja ? pick(6, 1, 2, 3) : pick(6, 0, 2, 3); return `await choose(${q(sample)}); await press(${q(before)}, 250); const one = document.querySelector('.meters').innerText.replace(/\\n+/g, ' '); await press(${q(after)}, 250); window.early = { one };`; },
    () => { const [before, reset, step] = pick(7, 0, 1, 2); return `await press(${q(before)}, 150); await press(${q(reset)}); await steps(${q(step)}, ${counts[7][0]}); const here = story(); await steps(${q(step)}, ${ja ? counts[7][1] : 16}); window.early = { here };`; },
    () => { const [after, reset, step] = pick(8, 0, 1, 2); return `await press(${q(after)}, 150); await press(${q(reset)}); await steps(${q(step)}, 4); await steps(${q(step)}, 16); const half = story(); await steps(${q(step)}, 16); window.early = { half };`; },
    () => { const [bars, compare] = pick(9, 0, 1); return `await press(${q(bars)}); await press(${q(compare)}, 200); window.early = { table: document.querySelector('.compare').innerText.replace(/\\s+/g, ' ') };`; },
    () => { const [sample, length, begin] = ja ? pick(10, 1, 2, 3) : pick(10, 0, 2, 3); return `await choose(${q(sample)}); await slide(${q(length)}, '0.325'); await press(${q(begin)}, 600); const half = document.querySelector('.meters').innerText.replace(/\\n+/g, ' '); await press(${q(guide[10].resultNames[ja ? 1 : 0])}, 300); const back = document.querySelector('.meters').innerText.replace(/\\n+/g, ' '); document.querySelectorAll('.controls button')[1].click(); window.early = { half, back };`; },
  ];
  if (go.length !== guide.length) { bad += 1; console.log(`手順の数が違う: ${guide.length}`); }
  for (const [i, { action, result, numbers }] of guide.entries()) {
    let state;
    try { state = await act(`window.early = {}; ${go[i]()} return { clock: clock(), story: story(), all: document.body.innerText + ' ' + JSON.stringify(window.early), early: window.early };`); } catch (error) { bad += 1; console.log(`${lang} ${i + 1} ✗ ${error.message.split('\n')[0]}`); break; }
    const missing = numbers.filter((n) => !state.all.replaceAll('\u00a0', ' ').includes(n));
    console.log(`\n${lang} ${i + 1}. ${action}\n   → ${state.clock} ｜ ${state.story.slice(0, 260)}\n   途中: ${JSON.stringify(state.early).slice(0, 420)}\n   案内: ${result}${missing.length ? `\n   画面に無い数: ${missing.join('、')}` : ''}`);
  }
}
if (page.errors.length > 0) { bad += 1; console.log(page.errors); }
console.log(`\n通せなかった手順と、画面の間違い: ${bad}`); await page.close();
