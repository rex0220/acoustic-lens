// http で配った製品を、「安全でない場所」として開いたとき、音がどうなるかを見る（REL-03、設計書 5.15、付録 C.14）。
// AudioWorklet は、https か localhost でしか使えない。スマートフォンから LAN の http を開いたときと同じ条件を、名前の読み替えで作る。
// 使い方: node prototypes/phase1/serve.mjs dist 4427 の後に、node prototypes/phase1/check-origin.mjs
import { launch } from './chrome.mjs';
const page = await launch({ more: ['--host-resolver-rules=MAP lens.test 127.0.0.1'] }); await page.size(1280, 800);
for (const host of ['localhost', 'lens.test']) {
  await page.open(`http://${host}:${process.env.PORT ?? 4427}/acoustic-lens/`);
  console.log(host, await page.run(`(async () => {
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    [...document.querySelectorAll('button')].find((b) => b.textContent === '▶ 弾く').click(); await wait(900);
    const clock = [...document.querySelectorAll('.controls input')].at(-1).getAttribute('aria-valuetext');
    return { secure: isSecureContext, worklet: 'audioWorklet' in AudioContext.prototype ? 'あり' : 'なし', trouble: document.querySelector('.controls [role=status]')?.textContent ?? '', clock };
  })()`));
}
console.log('画面の間違い', page.errors); await page.close();
