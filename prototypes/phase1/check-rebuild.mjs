// 組み替えと、前と後の画面を、本物のブラウザーで動かして、写真を撮る（設計書 5.14、付録 C.11）。
// 使い方: check-screen.mjs と同じように配ってから、node prototypes/phase1/check-rebuild.mjs 写真を置く場所
import { launch } from './chrome.mjs';
const [shots] = process.argv.slice(2);
const page = await launch({ text: 16 });
const tools = `(() => { globalThis.T = {
  wait: (ms) => new Promise((ok) => setTimeout(ok, ms)),
  named: (name) => [...document.querySelectorAll('button')].find((e) => (e.getAttribute('aria-label') ?? e.textContent) === name),
  press: async (name) => { const b = T.named(name); if (!b) throw new Error('無い: ' + name); b.click(); await T.wait(60); },
  choose: async (id) => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, id); s.dispatchEvent(new Event('change', { bubbles: true })); await T.wait(60); },
  write: async (name, value) => { const l = [...document.querySelectorAll('.fields label')].find((e) => e.textContent === name); const i = document.getElementById(l.htmlFor); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, value); i.dispatchEvent(new Event('input', { bubbles: true })); await T.wait(30); },
  set: async (name, value) => { await T.write(name, value); await T.press(name + ': この値にする'); },
}; })()`;
const SIZES = [[1440, 900], [1200, 600], [1024, 768], [390, 844], [320, 568]];
try {
  for (const [w, h] of SIZES) {
    await page.size(w, h);
    await page.open(`http://127.0.0.1:${process.env.PORT ?? 4417}/acoustic-lens/`);
    await page.run(tools);
    const shot = async (name) => { if (w < 768) await page.run(`document.querySelector('${name.startsWith('changes') ? '.changes' : '.values'}').scrollIntoView(), T.wait(100)`); await page.shot(`${shots}/${name}-${w}x${h}.png`); };
    await page.run(`(async () => { await T.choose('open-closed'); await T.press('Step ▶'); await T.press('組み替え'); await T.wait(400); })()`);
    await shot('rebuild-pipe');
    await page.run(`(async () => { for (const [n, v] of [['長さ', '0.523'], ['気温', '-5'], ['管の半径', '12.5']]) await T.set(n, v); await T.press('有'); await T.press('減らない'); await T.write('気温', '99'); })()`);
    await shot('changes-pipe');
    await page.run(`(async () => { await T.press('前と後'); for (let i = 0; i < 4; i += 1) await T.press('Step ▶'); await T.wait(400); })()`);
    await shot('compare-pipe');
    await page.run(`(async () => { await T.choose('beats'); await T.press('組み替え'); await T.set('1 本目の張力', '70'); await T.set('減り方', '3'); })()`);
    await shot('rebuild-strings');
    await page.run(`(async () => { await T.press('前と後'); for (let i = 0; i < 4; i += 1) await T.press('Step ▶'); await T.wait(400); })()`);
    await shot('compare-strings');
  }
  console.log('撮った', page.errors);
} finally { await page.close(); }
