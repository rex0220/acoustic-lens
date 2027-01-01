// 鳴らない管で、「何を変えると鳴るか」が出るまでの時間と、そのための計算で画面が止まる長さを測る（付録 C.24）。
// 使い方: node prototypes/phase1/serve.mjs <作ったサイト> 4427 & node prototypes/phase2/remedy-time.mjs
import { launch } from '../phase1/chrome.mjs';
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const page = await launch({ text: 16 });
await page.size(1280, 800);
for (const [name, hash] of [['標準の開管・40 Pa', 'e=blow-open-1&set=blow:40&t=1'], ['1.5 m・0.2 秒・20 Pa', 'e=blow-open-1&set=length:1.5,decay:0.2,blow:20&t=1'], ['0.2 m・0.2 秒・20 Pa', 'e=blow-open-1&set=length:0.2,decay:0.2,blow:20&t=1'], ['1.5 m・0.2 秒・400 Pa の閉管', 'e=blow-closed-strong-1&set=length:1.5,decay:0.2,blow:400&t=1']]) {
  await page.open('about:blank');
  await page.open(`http://127.0.0.1:4427/acoustic-lens/#v=1&${hash}`);
  await sleep(1500);
  // 鳴り始めに戻し、また 1 つ進めると、もう求めてあるので、すぐ出る。組み替えると、求め直す
  const told = await page.run(`(async () => {
    const line = () => [...document.querySelectorAll('section.story p')].at(-1).textContent;
    const first = line();
    const tasks = [];
    new PerformanceObserver((list) => tasks.push(...list.getEntries().map(({ duration }) => Math.round(duration)))).observe({ type: 'longtask' });
    const slider = document.querySelectorAll('input[type=range]');
    const length = slider[1];
    const began = performance.now();
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(length, String(Number(length.value) === 1.5 ? 1.49 : Number(length.value) + 0.01)); length.dispatchEvent(new Event('input', { bubbles: true })); length.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((ok) => setTimeout(ok, 40));
    const step = [...document.querySelectorAll('.controls button')].find((each) => each.textContent.startsWith('Step ▶') || each.textContent.includes('Step ▶') || each.textContent === 'Step ▸') ?? [...document.querySelectorAll('.controls button')].filter((each) => each.textContent.includes('Step')).at(-1);
    step.click();
    let shown = null;
    while (performance.now() - began < 3000) { await new Promise((ok) => setTimeout(ok, 5)); if (/鳴ります/.test(line())) { shown = Math.round(performance.now() - began); break; } }
    await new Promise((ok) => setTimeout(ok, 200));
    return [first, line(), shown, tasks.join()];
  })()`);
  console.log(name, JSON.stringify(told), page.errors.join());
}
await page.close();
