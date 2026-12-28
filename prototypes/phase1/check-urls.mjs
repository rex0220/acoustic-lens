// 公開した共有 URL の一覧（tests/urls/）を、本物の Chrome で、すべて開く（SHR-01・TST-04、設計書 5.15、付録 C.14）。
// 知らせが出ないこと、一覧と同じ刻みで止まっていること、アドレスが書き換わらないこと、`Step Back` で前へ戻れること、画面に NaN が無いことを見る。
// 使い方: SITE=http://localhost:4427/acoustic-lens/ node check-urls.mjs [一覧のファイル]。公開した後は、SITE に公開した場所を書く。
import { readdirSync, readFileSync } from 'node:fs';
import { launch } from './chrome.mjs';
const SITE = process.env.SITE ?? 'http://localhost:4427/acoustic-lens/';
const place = new URL('../../tests/urls/', import.meta.url);
const page = await launch(); await page.size(1280, 800); let bad = 0;
for (const file of process.argv[2] ? [process.argv[2]] : readdirSync(place)) {
  const lines = readFileSync(new URL(file, place), 'utf8').trimEnd().split('\n').slice(1).map((line) => line.split('\t').slice(0, 2)).map(([text, tick]) => [text, Number(tick)]);
  await page.open('about:blank'); // 同じページの `#` だけを替えると、読み込みの合図が来ない
  await page.open(`${SITE}#${lines[0][0]}`); // 初めの 1 件は、アドレスを開いて読み込む。残りは、開いたまま `#` の後ろを替える
  const wrong = await page.run(`(async () => {
    const wrong = []; const wait = (ms = 40) => new Promise((ok) => setTimeout(ok, ms));
    const at = () => Number([...document.querySelectorAll('.controls input')].at(-1).value);
    for (const [text, tick] of ${JSON.stringify(lines)}) {
      if (location.hash !== '#' + text) location.hash = text;
      await wait();
      const alert = document.querySelector('[role=alert]')?.textContent ?? null;
      const found = [alert, at(), location.hash === '#' + text, /NaN|undefined|Infinity/.test(document.body.innerText)];
      const back = [...document.querySelectorAll('button')].find((b) => b.textContent === '◀ Step Back');
      if (tick === 0) found.push(back.getAttribute('aria-disabled') === 'true');
      else { back.click(); for (let i = 0; i < 60 && at() >= tick; i += 1) await wait(10); found.push(at() < tick); }
      if (JSON.stringify(found) !== JSON.stringify([null, tick, true, false, true])) wrong.push([text.slice(0, 120), tick, ...found]);
    }
    return wrong;
  })()`);
  bad += wrong.length; console.log(`${file}: ${lines.length} 件、だめだったもの ${wrong.length}`, wrong.slice(0, 5));
}
console.log(`${SITE}: 合わせて ${bad} 件、画面の間違い`, page.errors); await page.close();
process.exitCode = bad + page.errors.length === 0 ? 0 : 1;
