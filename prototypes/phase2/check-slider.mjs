// 吹く強さのつまみを、本物の入力（キー・マウス）で動かす。描き替えの速さも測る（UI-12、設計書 7.8）。
// 使い方: node prototypes/phase1/serve.mjs <作ったサイト> 4427 & node prototypes/phase2/check-slider.mjs
import { launch } from '../phase1/chrome.mjs';
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const NAMES = '長さ', BLOW = '吹く強さ';
async function open(hash) {
  const page = await launch(); await page.size(1280, 800); await page.open(`http://127.0.0.1:4427/acoustic-lens/#${hash}`); await wait(200);
  await page.run(`document.querySelector('button[lang=ja]').click()`); await wait(80);
  const input = (name) => `[...document.querySelectorAll('.controls label')].find((e) => e.textContent.startsWith('${name}')).querySelector('input')`;
  return { ...page, input, place: (name) => page.run(`(() => { const r = ${input(name)}.getBoundingClientRect(); return [r.left, r.top + r.height / 2, r.width]; })()`),
    mouse: (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }),
    key: async (name, code) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode: code }); await wait(60); },
    see: (name) => page.run(`${input(name)}.getAttribute('aria-valuetext')`) };
}
const KEYS = [['ArrowRight', 39], ['ArrowUp', 38], ['ArrowLeft', 37], ['ArrowDown', 40], ['PageUp', 33], ['PageDown', 34], ['End', 35], ['ArrowRight', 39], ['ArrowLeft', 37], ['Home', 36], ['ArrowLeft', 37], ['ArrowRight', 39]];
async function keys() {
  const lines = [];
  for (const [title, hash] of [['標準の 100 Pa から', 'v=1&e=blow-open-1'], ['選べない 57.1 Pa から', 'v=1&e=blow-open-1&set=blow:57.1']]) {
    const page = await open(hash); await page.run(`${page.input(BLOW)}.focus()`); const seen = [await page.see(BLOW)];
    for (const [name, code] of KEYS) { await page.key(name, code); seen.push(`${name} ${await page.see(BLOW)}`); }
    lines.push(`${title}: ${seen.join(' → ')}`, `誤り ${page.errors.length}`); await page.close();
  }
  return lines;
}
async function drag() {
  const page = await open('v=1&e=blow-open-1'); await page.run(`document.querySelector('.controls button').click()`); await wait(700); const [x, y, w] = await page.place(BLOW); const at = (share) => x + 8 + (w - 16) * share; const lines = [];
  await page.mouse('mousePressed', at(0.4), y); const seen = [];
  for (let i = 0; i <= 12; i += 1) { await page.mouse('mouseMoved', at(0.4 + i * 0.05), y); await wait(60); seen.push(await page.see(BLOW)); }
  const time = () => page.run(`${page.input('時刻')}.getAttribute('aria-valuetext')`);
  await wait(500); lines.push(`マウスで動かした値: ${seen.join('・')}`, `押さえたまま 0.5 秒の時刻: ${await time()}`);
  await page.mouse('mouseReleased', at(1), y); await wait(600); lines.push(`離して 0.6 秒: ${await time()}、鳴っている ${await page.run(`document.querySelectorAll('.controls button')[1].textContent`)}`, `誤り ${page.errors.length}`); await page.close(); return lines;
}
/** 押さえて動かし続けたときの、絵が替わった回数。値が替わった描き替えだけを数える */
async function speed(title, hash, name) {
  const page = await open(hash); const lines = [];
  for (const figure of [0, 2]) {
    await page.run(`[...document.querySelectorAll('[role=group]')].find((e) => e.getAttribute('aria-label') === '大きく見る図').children[${figure}].click()`); await wait(100);
    await page.run(`(() => { const mine = (globalThis.seen = []); let last = ''; (function f() { const now = ${page.input(name)}.getAttribute('aria-valuetext'); if (now !== last) { last = now; mine.push(performance.now()); } if (seen === mine) requestAnimationFrame(f); })(); })()`);
    const [x, y, w] = await page.place(name); await page.mouse('mousePressed', x + w / 2, y); const start = Date.now();
    while (Date.now() - start < 3000) await page.mouse('mouseMoved', x + 8 + (w - 16) * (0.5 + 0.48 * Math.sin((Date.now() - start) / 300)), y);
    const [count, middle, most] = await page.run(`(() => { const g = seen.slice(1).map((t, i) => t - seen[i]).sort((a, b) => a - b); const n = seen.length; seen = null; return [n, g[g.length >> 1], g.at(-1)]; })()`);
    await page.mouse('mouseReleased', x + w / 2, y); await wait(300);
    lines.push(`${title} ${name} ${figure === 0 ? '弦と管' : '倍音'}: 1 秒に ${(count / 3).toFixed(1)} 回、間の中央 ${middle.toFixed(0)} ms、最大 ${most.toFixed(0)} ms`);
  }
  await page.close(); return lines;
}
console.log((await Promise.all([keys(), drag()])).flat().join('\n'));
// 速さは、1 つずつ測る
for (const each of [['標準の開管', 'v=1&e=blow-open-1&from=open-pipe-1', BLOW], ['いちばん重い 1.5 m・0.2 秒', 'v=1&e=blow-open-1&set=length:1.5,decay:0.2&from=blow-open-strong-1', BLOW], ['0.2 m・0.5 秒', 'v=1&e=blow-open-1&set=length:0.2&from=blow-open-strong-1', BLOW], ['たたく（いままで）', 'v=1&e=closed-pipe-1&from=open-pipe-1', NAMES]]) console.log((await speed(...each)).join('\n'));
