// 出口の時計を、画面なしの Chrome で読む（道具の確かめ用。設計書 6.10）。使い方: SITE=http://127.0.0.1:4440/acoustic-lens/ node prototypes/phase1/pitch/clock.mjs
// 消音のまま動かすので、音は出ない。この Chrome は、本物の出口の代わりに、機械の時計で動く空の出口を使うことがある。本物の出口は、オーナーがふつうの Chrome と Safari で開いて測る
import { launch } from '../chrome.mjs';
const page = await launch(); await page.open(`${process.env.SITE ?? 'http://127.0.0.1:4440/acoustic-lens/'}?silent`);
await page.run(`document.querySelector('#go').click()`); let result = null;
for (let k = 0; k < 60 && !result; k += 1) { await new Promise((ok) => setTimeout(ok, 500)); result = await page.run('window.result ?? null'); }
console.log(JSON.stringify(result, null, 1), await page.run(`document.body.innerText`), page.errors); await page.close(); process.exitCode = result && !result['だめ'] && !page.errors.length ? 0 : 1;
