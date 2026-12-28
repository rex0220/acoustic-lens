// 製品の画面の動きを調べる（設計書 5.14、付録 C.8・C.9）。使い方は check-screen.mjs と同じ。
// node check-move.mjs load（読み込むもの）/ keys（キーボード）/ step（Step の時間）/ calm（視差効果を減らす）/ run [実験の id] [body | body3 | wave | second | bars]（描き替えの間隔。大きい図は、弦と管、3 倍音を重ねた図、3 周期、1 秒、倍音）
import { launch } from './chrome.mjs';
const [part, id = 'string', view = 'body'] = process.argv.slice(2);
const URL_ = process.env.SITE ?? `http://127.0.0.1:${process.env.PORT ?? 4417}/acoustic-lens/`;
const page = await launch();
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const key = async (name, code, text) => { await page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: name, code: name, windowsVirtualKeyCode: code, ...(text ? { text } : {}) }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code }); };
const click = (name) => page.run(`[...document.querySelectorAll('button')].find((b) => b.textContent === ${JSON.stringify(name)}).click()`);
const choose = (id) => page.run(`(() => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '${id}'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const SLIDER = `document.querySelector('.controls label input[aria-valuetext*="秒"], .controls label input[aria-valuetext*="s"]')`;
const time = () => page.run(`${SLIDER}.getAttribute('aria-valuetext')`);
const trouble = () => page.run(`document.querySelector('.controls [role=status]').textContent`);
const loaded = () => page.run(`performance.getEntriesByType('resource').map((e) => e.name)`);
await page.size(1440, 900); await page.open(URL_); await click('JA'); await sleep(100);

if (part === 'load') {
  console.log('開いただけ:', await loaded());
  await click('Step ▶'); await sleep(500); console.log('Step の後に増えたもの:', (await loaded()).filter((name) => /maker|speaker/.test(name)));
  await click('Reset'); const began = performance.now(); await click('▶ 弾く');
  while ((await time()) === '0.00 ミリ秒' && performance.now() - began < 5000) await sleep(20);
  console.log(`弾いてから動き出すまで ${Math.round(performance.now() - began)} ミリ秒（調べる側の往復を含む）`);
  const [a, now] = [await time(), performance.now()]; await sleep(2000); const [b, later] = [await time(), performance.now()];
  console.log(`${a} → ${b}（その間 ${Math.round(later - now)} ミリ秒）、音を出せないわけ: 「${await trouble()}」`);
  console.log('弾いた後:', (await loaded()).filter((name) => /maker|speaker/.test(name)), 'Worker と AudioWorklet の外への通信:', (await loaded()).filter((name) => !name.startsWith(URL_)));
  await choose('open-closed'); await click('▶ たたく'); await sleep(1200); console.log('閉管を終わりまで:', await time(), await page.run(`document.querySelectorAll('.controls button')[1].getAttribute('aria-disabled')`), `「${await trouble()}」`);
}
if (part === 'keys') {
  const focused = () => page.run(`(() => { const e = document.activeElement; return e === document.body ? '' : (e.getAttribute('aria-label') ?? e.closest('label')?.firstChild.textContent ?? '') + '|' + e.tagName + '|' + (e.textContent || ''); })()`);
  for (const [w, lang] of [[1440, 'JA'], [390, 'EN']]) {
    await page.size(w, 844); await page.open(URL_); await click(lang); await page.run('document.activeElement.blur()');
    if (w < 768) await page.run(`document.querySelector('button[aria-expanded]').click()`);
    const reached = [];
    for (let i = 0; i < 60; i += 1) { await key('Tab', 9); const now = await focused(); if (now === '' || (reached.length && now === reached[0])) break; reached.push(now); }
    const all = await page.run(`[...document.querySelectorAll('button, input, select')].filter((e) => e.getBoundingClientRect().width > 0 && !e.disabled).length`);
    console.log(`${w} ${lang}: Tab で ${reached.length} / ${all} 個`); if (w > 768) console.log(reached.map((x) => (x.includes('|SELECT|') ? '実験' : x.split('|').at(-1) || x.split('|')[0])).join(' → '));
  }
  await page.size(1440, 900); await page.open(URL_); await click('JA');
  const focus = (name) => page.run(`[...document.querySelectorAll('button')].find((b) => b.textContent === ${JSON.stringify(name)}).focus()`);
  await focus('Step ▶'); for (let i = 0; i < 3; i += 1) { await key('Enter', 13, '\r'); await sleep(350); } console.log('Enter で Step を 3 回:', await time());
  await focus('◀ Step Back'); for (let i = 0; i < 4; i += 1) await key('Enter', 13, '\r'); console.log('Step Back を 4 回:', await time(), '/ 押せなくなっても位置が残る:', await focused());
  await page.run(`${SLIDER}.focus()`); for (let i = 0; i < 2; i += 1) await key('ArrowRight', 39); console.log('時刻のつまみを右へ 2 回:', await time(), await page.run(`${SLIDER}.value`));
  await key('End', 35); console.log('End:', await time()); await key('Home', 36); console.log('Home:', await time());
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 }); console.log('縁取り:', await page.run(`getComputedStyle(document.activeElement).outline`));
}
if (part === 'step') for (const id of ['string', 'open-closed', 'beats']) {
  await choose(id);
  for (const unit of ['1/8', '1 往復', '0.1 秒']) {
    await click(unit); const times = [];
    for (let i = 0; i < 4; i += 1) {
      times.push(await page.run(`new Promise((ok) => { const figure = document.querySelector('.figure svg[role=img]'); let last = performance.now(), count = 0; const start = last; const o = new MutationObserver(() => { last = performance.now(); count += 1; }); o.observe(figure, { subtree: true, attributes: true, childList: true }); [...document.querySelectorAll('button')].find((b) => b.textContent === 'Step ▶').click(); setTimeout(() => { o.disconnect(); ok([Math.round(last - start), count]); }, 1300); })`));
    }
    console.log(`${id} ${unit}: [図が最後に替わるまでのミリ秒, 替わった回数]`, JSON.stringify(times), await time());
  }
}
if (part === 'calm') {
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await sleep(200);
  const drawn = () => page.run(`[...document.querySelectorAll('.figure svg[role=img] [data-line], .figure svg[role=img] [data-part]')].map((e) => e.dataset.line ?? e.dataset.part).join()`);
  await click('▶ 弾く'); await sleep(1000); console.log('1x の弦:', await drawn(), '|', await page.run(`document.querySelector('.figure-note p[aria-hidden=false]').innerText`)); await click('⏸ Pause');
  await choose('open-closed'); await click('▶ たたく'); await sleep(200); console.log('1x の管:', await drawn());
}
// 描き替えの間隔。1x の管は 0.5 秒で終わるので、終わるたびに鳴らし直す
if (part === 'run') for (const speed of ['1x', '1/200x', '1/1000x']) {
  await choose(id); for (const name of { body: ['弦と管'], body3: ['弦と管', '3'], wave: ['波形', '3 周期'], second: ['波形', '1 秒'], bars: ['倍音'] }[view]) await click(name);
  await click(speed); const begin = id === 'open-closed' ? '▶ たたく' : '▶ 弾く'; await click(begin); await sleep(400);
  const r = await page.run(`new Promise((ok) => { const gaps = [], costs = [], long = []; let before = performance.now(); const start = before; const o = new PerformanceObserver((l) => long.push(...l.getEntries().map((e) => Math.round(e.duration)))); o.observe({ entryTypes: ['longtask'] }); const f = () => { const now = performance.now(); gaps.push(now - before); before = now; const c = new MessageChannel(); c.port1.onmessage = () => costs.push(performance.now() - now); c.port2.postMessage(0); if (document.querySelectorAll('.controls button')[1].getAttribute('aria-disabled')) document.querySelectorAll('.controls button')[0].click(); if (now - start < 6000) requestAnimationFrame(f); else { const sort = (x) => x.sort((a, b) => a - b); sort(gaps); sort(costs); const at = (x, q) => x[Math.floor((x.length - 1) * q)]; ok({ frames: gaps.length, gap: [at(gaps, 0.5), at(gaps, 0.99), gaps.at(-1)], cost: [at(costs, 0.5), at(costs, 0.99), costs.at(-1)], long }); } }; requestAnimationFrame(f); })`);
  const write = (values) => values.map((v) => v.toFixed(1)).join(' / ');
  console.log(`${id} ${view} ${speed}: 6 秒で ${r.frames} 回、間隔 ${write(r.gap)} ms（中央・99%・最大）、描き替え 1 回の仕事 ${write(r.cost)} ms、50 ms を超えた仕事 ${JSON.stringify(r.long)}、${await time()}、「${await trouble()}」`);
  await click('⏸ Pause').catch(() => {});
}
console.log('間違い', page.errors); await page.close();
