// 使い方の案内の「はじめに」の手順を、本物の Chrome で、書いてあるとおりに押して通す（HLP-04、設計書 5.13、付録 C.13）。2 つの言語で行う。
// 押すものは、案内の文の [名前] から読む。結果の数も、案内の文から読んで、画面にあるかを見る。画面に出ない数（回数など）は、並べて出す。
// 使い方: check-screen.mjs と同じように配ってから、node prototypes/phase1/check-guide.mjs [ja / en] [幅] [高さ] [changed]
// changed を付けると、値・図・欄・1 区間・消音を変えてから、手順の前の文（もう何かを変えてあるとき）のとおりにして始める。押すものは、その文の [名前] から読む
import { launch } from './chrome.mjs';
const [only, width = 1280, height = 800, state] = process.argv.slice(2);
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
    () => `await press(${q(guide[9].names[0])}, 200); window.early = { table: document.querySelector('.compare').innerText.replace(/\\s+/g, ' '), bars: document.querySelectorAll('.figure-large svg [data-bar], .figure svg [data-bar]').length, silent: [...document.querySelectorAll('svg [data-part=silent]')].length, outlines: document.querySelectorAll('svg [data-part=outline]').length, note: document.querySelector('.figure-note').innerText.replace(/\\s+/g, ' ') };`,
    () => { const [sample, length, begin] = ja ? pick(10, 1, 2, 3) : pick(10, 0, 2, 3); return `await choose(${q(sample)}); await slide(${q(length)}, '0.325'); await press(${q(begin)}, 600); const half = document.querySelector('.meters').innerText.replace(/\\n+/g, ' '); await press(${q(guide[10].resultNames[ja ? 1 : 0])}, 300); const back = document.querySelector('.meters').innerText.replace(/\\n+/g, ' '); document.querySelectorAll('.controls button')[1].click(); window.early = { half, back };`; },
    // 12。前を鳴り終わりまで聴き、後は 1 秒の所と、息を止めた後を見る
    () => { const [sample, before, after] = ja ? pick(11, 1, 2, 3) : pick(11, 0, 2, 3); return `await choose(${q(sample)}); await press(${q(before)}, 900); const ends = clock(); await press(${q(after)}, 1000); const lasting = clock() + ' ' + story(); await wait(1150); const stopped = clock() + ' ' + story(); document.querySelectorAll('.controls button')[1].click(); window.early = { ends, lasting, stopped };`; },
    // 13。つまみの目盛りは、強さの対数
    () => { const [blow, begin] = pick(12, 0, 1); return `const meters = () => document.querySelector('.meters').innerText.replace(/\\n+/g, ' '); const soft = meters(); await slide(${q(blow)}, String(Math.log(500).toFixed(4))); await press(${q(begin)}, 900); const hard = meters(); document.querySelectorAll('.controls button')[1].click(); window.early = { soft, hard };`; },
    // 14。硬い弦を 1 往復
    () => { const [sample, step] = ja ? pick(13, 1, 2) : pick(13, 0, 2); return `await choose(${q(sample)}); await steps(${q(step)}, ${counts[13][0]}); window.early = { pressed: [...document.querySelectorAll('[aria-pressed=true]')].filter(seen).map((b) => b.textContent.trim()) };`; },
    // 15。点線の上の枠線（前）と、離れる棒（後）。右端の x から、点線との差をピクセルで見る。聴いた後は、後の側に戻る
    () => { const [bars] = pick(14, 0), [before, after] = guide[14].resultNames; return `await press(${q(bars)}, 200); const figure = [...document.querySelectorAll('svg')].find((s) => s.querySelector('[data-part=shift]')); const lines = [...figure.querySelector('[data-part=multiples]').getAttribute('d').matchAll(/M([\\d.]+)/g)].map(([, x]) => Number(x)); const middle = (e) => { const b = e.getBBox(); return b.x + b.width / 2; }; const off = (list) => list.map((e, i) => Number((middle(e) - lines[i]).toFixed(1))); const gaps = { outlines: off([...figure.querySelectorAll('[data-part=outline]')]), bars: off([...figure.querySelectorAll('[data-bar]')]) }; const shifts = [...figure.querySelectorAll('[data-part=shift]')].map((e) => e.textContent).join(' '); await press(${q(before)}, 700); const first = clock(); await press(${q(after)}, 700); const second = clock(); document.querySelectorAll('.controls button')[1].click(); window.early = { gaps, shifts, first, second };`; },
  ];
  if (go.length !== guide.length) { bad += 1; console.log(`手順の数が違う: ${guide.length}`); }
  if (state === 'changed') {
    const names = await act(`document.querySelector('header button[aria-haspopup=dialog]').click(); await wait(100); const p = [...document.querySelectorAll('dialog p')][1]; const list = [...p.querySelectorAll('strong')].map((s) => s.textContent); [...document.querySelectorAll('dialog button')].at(-1).click(); await wait(100); return list;`);
    const [mute, again] = [names[3], names[6]], sample = ja ? names[5] : names[4]; // 初めの 3 つは、音を出すボタン
    console.log(`${lang} 手順の前: ${mute} → ${sample} → ${again}`);
    try {
      await act(`await press(${q(mute)}); await slide(${q(ja ? '長さ' : 'Length')}, '0.5'); await press(${q(ja ? '波形' : 'Waveform')}); await press(${q(ja ? '組み替え' : 'Rebuild')}); await press(${q(ja ? '0.1 秒' : '0.1 s')}); await press('Step ▶', 500);`);
      const now = await act(`await press(${q(mute)}); await choose(${q(sample)}); await press(${q(again)}, 300); return { clock: clock(), story: story(), pressed: [...document.querySelectorAll('[aria-pressed=true]')].filter(seen).map((b) => b.textContent.trim()) };`);
      console.log(`   → ${JSON.stringify(now)}`);
    } catch (error) { bad += 1; console.log(`${lang} 手順の前 ✗ ${error.message.split('\n')[0]}`); }
  }
  for (const [i, { action, result, numbers }] of guide.entries()) {
    let state;
    try { state = await act(`window.early = {}; ${go[i]()} return { clock: clock(), story: story(), all: document.body.innerText + ' ' + JSON.stringify(window.early), early: window.early };`); } catch (error) { bad += 1; console.log(`${lang} ${i + 1} ✗ ${error.message.split('\n')[0]}`); break; }
    const missing = numbers.filter((n) => !state.all.replaceAll('\u00a0', ' ').includes(n));
    console.log(`\n${lang} ${i + 1}. ${action}\n   → ${state.clock} ｜ ${state.story.slice(0, 260)}\n   途中: ${JSON.stringify(state.early).slice(0, 420)}\n   案内: ${result}${missing.length ? `\n   画面に無い数: ${missing.join('、')}` : ''}`);
  }
}
if (page.errors.length > 0) { bad += 1; console.log(page.errors); }
console.log(`\n通せなかった手順と、画面の間違い: ${bad}`); await page.close();
