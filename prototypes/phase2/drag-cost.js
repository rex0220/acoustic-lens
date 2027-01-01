// つまみを押さえたまま 1 回動かしたときに、計算・描き直し・並べ直しに掛かる時間（ミリ秒）。画面に出すまでの時間は入らない。共有 URL を替えながら測る（7.8）
// 窓を出さない WebKit では、`setTimeout` が 1 秒ずつに延ばされるので、くり返しの中では使わない
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), yielded = () => new Promise((ok) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => ok(port1.close()); port2.postMessage(0); }), lines = [], set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
const CASES = [['標準の開管', 'v=1&e=blow-open-1&from=open-pipe-1'], ['1.5 m・0.2 秒', 'v=1&e=blow-open-1&set=length:1.5,decay:0.2&from=blow-open-strong-1'], ['0.2 m・0.5 秒', 'v=1&e=blow-open-1&set=length:0.2&from=blow-open-strong-1'], ['1.2 m・減らない・閉管', 'v=1&e=blow-closed-strong-1&set=length:1.2,decay:none,blow:1200&from=blow-closed-1'], ['たたく（いままで）', 'v=1&e=closed-pipe-1&from=open-pipe-1']];
for (const [title, hash] of CASES) {
  location.hash = `#${hash}`; await wait(300);
  if (document.querySelector('.notice')) { lines.push(`${title} 開けない`); continue; }
  const sliders = [...document.querySelectorAll('.controls label')].map((e) => [e.textContent, e.querySelector('input')]).filter(([name]) => /^(吹く強さ|Blow pressure|長さ|Length)/.test(name));
  for (const [name, input] of sliders) {
    const times = [], [low, high] = [Number(input.min), Number(input.max)], from = Number(input.value), isBlow = /^(吹|B)/.test(name);
    input.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1 }));
    for (let i = 1; i <= 24; i += 1) {
      // 長さは、初めの値の近くだけを動かす。範囲の全部だと、軽い長さも混ざる
      const next = isBlow ? low + ((high - low) * ((i * 7) % 24)) / 24 : Math.min(high, Math.max(low, from + (i % 2 ? 1 : -1) * 0.005 * Math.ceil(i / 2)));
      const start = performance.now(); set.call(input, String(next)); input.dispatchEvent(new Event('input', { bubbles: true })); await Promise.resolve(); document.body.offsetHeight; times.push(performance.now() - start); await yielded();
    }
    input.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 1 })); await yielded();
    times.sort((a, b) => a - b); lines.push(`${title} ${name.replace(/[\d.,]+ (m|Pa)$/, '')}: 中央 ${times[12].toFixed(0)}、最大 ${times.at(-1).toFixed(0)}`);
  }
}
return lines.join('\n');
