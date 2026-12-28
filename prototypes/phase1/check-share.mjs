// 共有 URL を、本物の Chrome のアドレス・履歴・クリップボードで確かめる（SHR-01〜03、AUD-01、設計書 5.12、付録 C.12）。
// 使い方: check-screen.mjs と同じように配ってから、node prototypes/phase1/check-share.mjs [写真を置く場所]
import { launch } from './chrome.mjs';
const page = await launch({ text: 16 }), shots = process.argv[2];
const SITE = `http://127.0.0.1:${process.env.PORT ?? 4417}/acoustic-lens/`, origin = new URL(SITE).origin;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
let bad = 0;
const check = (name, isOk, value) => { if (!isOk) bad += 1; console.log(`${isOk ? 'ok  ' : 'だめ'} ${name}${isOk && value === undefined ? '' : `: ${JSON.stringify(value)}`}`); };
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);
// 開くたびに、音の出口を作った回数と、アドレスの知らせを数える
await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `globalThis.made = 0; globalThis.changes = 0; const Real = AudioContext; globalThis.AudioContext = class extends Real { constructor(...a) { super(...a); globalThis.made += 1; } }; addEventListener('hashchange', () => { globalThis.changes += 1; });` });
const LOOK = `(() => { const range = (n) => [...document.querySelectorAll('.controls label')].find((e) => e.textContent.startsWith(n))?.querySelector('input').value; const on = (n) => [...document.querySelectorAll('[role=group]')].find((e) => e.getAttribute('aria-label') === n)?.querySelector('[aria-pressed=true]')?.textContent;
  return { 実験: document.querySelector('select').value, 長さ: range('長さ'), 時刻: Number(range('時刻')), 図: on('大きく見る図'), 欄: on('詳しい値'), 区間: on('1 区間'), 違う値: [...document.querySelectorAll('[data-change] b')].map((e) => e.textContent).join(), 動き: document.querySelectorAll('.controls button')[1].textContent.trim() }; })()`;
const look = () => page.run(LOOK), notice = () => page.run(`document.querySelector('.notice p')?.textContent ?? null`), hash = () => page.run('location.hash');
const press = (name) => page.run(`(() => { const e = [...document.querySelectorAll('button')].find((e) => (e.getAttribute('aria-label') ?? e.textContent).trim() === '${name}'); if (!e) throw new Error('ボタンが無い: ${name}'); e.click(); })()`);
const choose = (id) => page.run(`(() => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '${id}'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const slide = (name, value) => page.run(`(() => { const s = [...document.querySelectorAll('.controls label')].find((e) => e.textContent.startsWith('${name}')).querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(s, '${value}'); s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
const allow = (setting) => page.send('Browser.setPermission', { permission: { name: 'clipboard-write', allowWithoutSanitization: false }, setting, origin });
/** 何も無いページを挟んで、開き直す。`#` の後ろだけの違いだと、読み直しにならない */
const open = async (text) => { await page.open('about:blank'); await page.open(SITE + (text === '' ? '' : `#${text}`)); await page.run(`Object.defineProperty(navigator, 'language', { get: () => 'ja' })`); await press('日本語'); await wait(100); };
try {
  await page.size(1280, 800);
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true }); // 画面なしの窓は、選ばれていないことになっていて、クリップボードを使えない
  await page.send('Browser.grantPermissions', { origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
  const TEXT = 'v=1&e=closed-pipe-1&set=length:0.5&from=open-pipe-1&fset=length:0.5&t=0.0008569&side=before&fig=wave&only=3&wave=long&tab=compare&len=round-trip';
  await open(TEXT);
  const seen = await look();
  check('設計書の例を開く', same([seen.実験, seen.長さ, seen.図, seen.欄, seen.区間, seen.動き], ['open-closed', '0.5', '波形', '前と後', '1 往復', '▶ Resume']), seen);
  check('開いただけでは、音の出口を作らない（AUD-01）', await page.run('made') === 0);
  await press('URL をコピー'); await wait(150);
  check('クリップボードに、同じ URL が入る。アドレスは変えない', same([await page.run('navigator.clipboard.readText()'), await hash()], [`${SITE}#${TEXT}`, `#${TEXT}`]), await page.run('navigator.clipboard.readText()'));
  check('「コピーしました」が、見えていて、読まれる', await page.run(`document.querySelector('header [role=status]').textContent === 'コピーしました'`));
  const width = () => page.run(`[...document.querySelectorAll('header button')].map((e) => Math.round(e.getBoundingClientRect().left * 10)).join()`);
  const during = await width();
  await wait(3100);
  check('3 秒で消え、隣は動かない', await page.run(`document.querySelector('header [role=status]').textContent === ''`) && during === await width(), [during, await width()]);

  // 開いた後にアドレスを替える、戻る、進む
  await page.run(`location.hash = 'v=1&e=beats-1'`); await wait(150);
  check('アドレスを替えると開く', (await look()).実験 === 'beats');
  await page.run('history.back()'); await wait(200);
  check('「戻る」で、前の URL に戻る', same(await look(), seen), await look());
  await page.run('history.forward()'); await wait(200);
  check('「進む」で、また開く', (await look()).実験 === 'beats');
  const [changes, length] = [await page.run('changes'), await page.run('history.length')];
  await choose('pluck'); await wait(200);
  check('実験を選ぶと、アドレスを消す。知らせも、履歴も増えない（replaceState）', same([await hash(), await page.run('changes'), await page.run('history.length'), (await look()).実験], ['', changes, length, 'pluck']), [await hash(), await page.run('changes'), await page.run('history.length')]);
  await page.send('Page.reload'); await wait(700);
  check('読み直すと、標準の弦', (await look()).実験 === 'string');

  // 読めない URL
  await open('v=1&e=string-9');
  check('初めから読めない', (await look()).実験 === 'string' && (await notice()).endsWith('標準の弦を出しています。'), await notice());
  if (shots) await page.shot(`${shots}/share-problem.png`);
  await press('▶ 弾く'); await wait(600);
  await page.run(`location.hash = 'v=2'`); await wait(100);
  const [one, first] = [await look(), await notice()]; await wait(400); const two = await look();
  check('鳴っている間に読めない URL にしても、続く', one.動き === '⏸ Pause' && two.時刻 > one.時刻 && first.endsWith('画面は、そのままです。'), [one.時刻, two.時刻, first]);
  // 鳴っている間のコピーと、開くこと
  await press('URL をコピー'); await wait(100);
  const copied = new URLSearchParams((await page.run('navigator.clipboard.readText()')).split('#')[1]);
  check('鳴っている間にコピーしても、続く。時刻が入る', Number(copied.get('t')) > 0.9 && (await look()).動き === '⏸ Pause', copied.toString());
  check('コピーできたら、読めない知らせは消える', await notice() === null);
  await page.run(`location.hash = '${TEXT}'`); await wait(500);
  const [stopped] = [await look()]; await wait(300);
  check('鳴っている間に開くと、URL の時刻で止まる', same(stopped, seen) && same(await look(), seen), stopped);
  // スライダーで動かし始めると消える
  await slide('長さ', 0.6); await wait(50);
  check('スライダーを動かし始めると、アドレスを消す', await hash() === '');

  // 自動でコピーできない
  await allow('denied');
  await open('v=1&e=string-1');
  await press('URL をコピー'); await wait(150);
  const field = () => page.run(`(() => { const e = document.querySelector('.notice input'); return e && [e === document.activeElement, e.selectionStart, e.selectionEnd === e.value.length, e.value, getSelection().toString() === e.value, e.scrollLeft]; })()`);
  check('許されていなければ、URL の欄に、フォーカスと選択が移る', same((await field())?.slice(0, 5), [true, 0, true, `${SITE}#v=1&e=string-1`, true]), await field());
  if (shots) await page.shot(`${shots}/share-manual.png`);
  // 本物の Cmd+C で写せるか。クリップボードは、画面なしの Chrome の中だけのもの
  await page.run(`globalThis.kept = null; addEventListener('copy', (e) => { globalThis.kept = getSelection().toString(); })`);
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'c', code: 'KeyC', windowsVirtualKeyCode: 67, modifiers: 4, commands: ['copy'] });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'c', code: 'KeyC', windowsVirtualKeyCode: 67, modifiers: 4 });
  check('そのまま Cmd+C で写せる', await page.run('kept') === `${SITE}#v=1&e=string-1`, await page.run('kept'));
  await press('閉じる'); await wait(50);
  check('閉じると、フォーカスは「URL をコピー」へ', await page.run(`document.activeElement.getAttribute('aria-label')`) === 'URL をコピー' && await notice() === null);
  console.log(`だめ ${bad}`, page.errors);
} finally { await page.close(); }
