// スライダーでの組み替えを、本物のブラウザーの入力（マウス・指・キー）で動かし、決まる時と、描き替えの間を調べる。数の欄の Enter と貼り付けも（UI-12、設計書 5.11・5.14、付録 C.11・B.8・B.9）。
// 使い方: check-screen.mjs と同じように配ってから、node prototypes/phase1/check-drag.mjs
import { launch } from './chrome.mjs';
const page = await launch({ text: 16 });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (name, value) => console.log(`${name}: ${JSON.stringify(value)}`);
const look = `(() => { const s = (n) => [...document.querySelectorAll('.controls label')].find((e) => e.textContent.startsWith(n))?.querySelector('input'); const p = document.querySelectorAll('.controls button')[1].textContent; return { 長さ: s('長さ').value, 時刻: Number(s('時刻').value), ボタン: p.trim(), 違う値: [...document.querySelectorAll('[data-change] b')].map((e) => e.textContent).join() }; })()`;
const place = (name) => page.run(`(() => { const r = [...document.querySelectorAll('.controls label')].find((e) => e.textContent.startsWith('${name}')).querySelector('input').getBoundingClientRect(); return [r.left, r.top + r.height / 2, r.width]; })()`);
const mouse = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
const touch = (type, x, y) => page.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const key = async (name, code) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode: code }); };
const begin = () => page.run(`document.querySelectorAll('.controls button')[0].click()`);
const choose = (id) => page.run(`(() => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '${id}'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
try {
  await page.size(1440, 900);
  await page.open(`http://127.0.0.1:${process.env.PORT ?? 4417}/acoustic-lens/`);
  // 出来事の順を記録する
  await page.run(`(() => { globalThis.log = []; for (const t of ['pointerdown', 'input', 'pointerup', 'change']) document.addEventListener(t, (e) => { if (e.target.type === 'range') log.push(t); }, true); })()`);
  for (const [name, down, move, up] of [['マウス', 'mousePressed', 'mouseMoved', 'mouseReleased'], ['指', 'touchStart', 'touchMove', 'touchEnd']]) {
    const send = name === 'マウス' ? mouse : touch;
    if (name === '指') await page.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await choose('string'); await begin(); await wait(600);
    say(`${name} 始める前`, await page.run(look));
    const [x, y, w] = await place('長さ');
    await page.run('log.length = 0');
    await send(down, x + w * 0.35, y);
    for (let i = 0; i < 20; i += 1) { await send(move, x + w * (0.35 + i * 0.01), y); await wait(16); }
    await wait(900);
    say(`${name} 押さえたまま 0.9 秒`, await page.run(look));
    await send(up, x + w * 0.54, y);
    await wait(30); say(`${name} 離してすぐ`, await page.run(look));
    await wait(700); say(`${name} 離して 0.7 秒`, await page.run(look));
    say(`${name} 出来事の順`, await page.run(`log.filter((t, i) => t !== log[i - 1]).join(' → ')`));
  }
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  // 押さえている間にキーを押してから離す（1S-01）。値が変わらないキーでも、離せば鳴り始める
  for (const [name, code, to] of [['Shift', 16, 0.5], ['Meta', 91, 0.5], ['ArrowRight', 39, 1]]) {
    await choose('string'); await begin(); await wait(400);
    const [x, y, w] = await place('長さ');
    const at = (share) => x + 8 + (w - 16) * share;
    await mouse('mousePressed', at(0.35), y);
    for (let i = 1; i <= 10; i += 1) { await mouse('mouseMoved', at(0.35 + ((to - 0.35) * i) / 10), y); await wait(16); }
    await key(name, code); await wait(700);
    say(`押さえて ${name} の 0.7 秒後`, await page.run(look));
    await mouse('mouseReleased', at(to), y); await wait(700);
    say(`離して 0.7 秒`, await page.run(look));
  }
  // キー
  await choose('string'); await begin(); await wait(400);
  await page.run(`[...document.querySelectorAll('.controls label')].find((e) => e.textContent.startsWith('長さ')).querySelector('input').focus()`);
  for (let i = 0; i < 3; i += 1) { await key('ArrowRight', 39); await wait(100); }
  await wait(200); say('キー 最後から 0.3 秒', await page.run(look));
  await wait(800); say('キー 最後から 1.1 秒', await page.run(look));
  // 聴き比べ。音の時計で進み、音を出せない知らせが出ないこと
  await choose('open-closed');
  for (const name of ['♪ 前の音', '♪ 後の音', '♪ 前の音']) {
    await page.run(`[...document.querySelectorAll('.changes button')].find((e) => e.textContent === '${name}').click()`); await wait(300);
    say(name, await page.run(`({ 時刻: [...document.querySelectorAll('.controls label')].find((e) => e.textContent.startsWith('時刻')).querySelector('input').getAttribute('aria-valuetext'), 高さ: document.querySelector('.meters dd').textContent, 知らせ: document.querySelector('.controls [role=status]').textContent, 押した形: [...document.querySelectorAll('.changes [aria-pressed=true]')].map((e) => e.textContent).join() })`));
  }
  // 動かしている間の、描き替えの間。いちばん重い、弦 2 本の長さと、管
  for (const id of ['string', 'open-closed', 'beats']) for (const figure of [0, 1, 2]) {
    await choose(id);
    await page.run(`(() => { [...document.querySelectorAll('[role=group]')].find((e) => e.getAttribute('aria-label') === '大きく見る図').children[${figure}].click(); const mine = (globalThis.gaps = []); let last = performance.now(); (function f(now) { mine.push(now - last); last = now; if (gaps === mine) requestAnimationFrame(f); })(last); })()`);
    const [x, y, w] = await place('長さ');
    await mouse('mousePressed', x + 2, y);
    const start = Date.now();
    while (Date.now() - start < 1500) await mouse('mouseMoved', x + w * (0.5 + 0.48 * Math.sin((Date.now() - start) / 150)), y);
    await mouse('mouseReleased', x + w * 0.98, y);
    say(`描き替えの間 ${id} 図 ${figure}`, await page.run(`(() => { const g = gaps.slice(3); gaps = null; g.sort((a, b) => a - b); return { 回数: g.length, 中央: +g[g.length >> 1].toFixed(1), '95%': +g[Math.floor(g.length * 0.95)].toFixed(1), 最大: +g.at(-1).toFixed(1) }; })()`));
  }
  // 数の欄。本物の Enter・ボタン・貼り付け（1E-02・1E-07）
  await choose('string');
  await page.run(`[...document.querySelectorAll('[role=group]')].find((e) => e.getAttribute('aria-label') === '詳しい値').children[1].click()`); await wait(80);
  const field = (n) => `document.querySelector('[data-field=${n}] input')`;
  const type = async (n, t) => { await page.run(`${field(n)}.focus(), ${field(n)}.select()`); await page.send('Input.insertText', { text: t }); await wait(60); };
  const enter = async () => { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await wait(80); };
  const see = async (what) => say(what, await page.run(`({ 長さの欄: ${field('length')}.value, 誤り: ${field('length')}.getAttribute('aria-invalid'), 違う値: [...document.querySelectorAll('[data-change]')].map((e) => e.textContent.replace('戻す', '').trim()).join('・') })`));
  await type('length', '0.5'); await see('書いただけ'); await enter(); await see('Enter');
  await type('length', '9'); await enter(); await see('範囲の外で Enter');
  await type('length', '0.65000000000000013'); await enter(); await see('19 文字を貼り付けて Enter');
  await choose('open-closed');
  for (const text of ['0.0000000000000000000000000000001', '0.000000000000000000000000000001']) { await type('temperature', text); await enter(); say(`${text.length} 文字の気温で Enter（1S-02）`, await page.run(`[${field('temperature')}.value.length, ${field('temperature')}.getAttribute('aria-invalid'), [...document.querySelectorAll('[data-change=temperature] b')].map((e) => e.textContent).join()]`)); }
  await choose('string');
  await type('tension', '40'); await page.run(`document.querySelector('[data-field=tension] button').click()`); await wait(80); await see('張力 40 を「この値にする」');
  console.log('誤り', page.errors);
} finally { await page.close(); }
