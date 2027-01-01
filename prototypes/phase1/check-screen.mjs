// 製品の画面を、窓 39 通りで調べる（設計書 5.14、付録 C.8・C.9・B.8）。Reactor Lens の同じ道具から写して直した。
// 使い方: VITE_BASE_PATH=/acoustic-lens/ npm run build && node prototypes/phase1/serve.mjs dist 4417 を動かしてから、node prototypes/phase1/check-screen.mjs [何組目] [組の数] [文字の大きさ（%）] [写真を置く場所]
// 直している間は、ONLY=320x480,1200x600 のように窓を、SCENES=始め,閉管 のように場面を選べる。LIST=20 なら、見つけた例を 20 件まで書く。SILENT=1 なら、音を出せない機械のふりをして、知らせが出ている並びを調べる。BARS=1 なら、送りの棒を出す。NOTE=problem か NOTE=manual なら、共有 URL の知らせ（読めない・手でコピーする）を出したままにする
import { launch } from './chrome.mjs';
const SIZES = [[1200,630],[1920,1080],[1680,1050],[1440,900],[1366,768],[1366,650],[1280,800],[1280,720],[1280,600],[1200,600],[1199,680],[1180,820],[1024,768],[1024,680],[900,700],[820,1180],[768,1024],[768,680],[767,544],[767,543],[844,390],[740,360],[667,375],[640,360],[568,320],[480,544],[480,543],[480,320],[480,272],[479,544],[430,932],[390,844],[390,667],[390,544],[360,740],[320,568],[320,544],[390,500],[360,480],[320,480]];
const [part = 0, parts = 1, percent = 100] = process.argv.slice(2, 5).map(Number), only = process.env.ONLY?.split(','), shots = process.argv[5];
const probe = `(async () => {
  const out = {}; let count = 0; const heights = {};
  const add = (what, where) => { (out[what] ??= []).push(where); };
  const big = ${percent} > 100, rem = ${percent} * 0.16;
  const note = '${process.env.NOTE ?? ''}'; if (note === 'manual') navigator.clipboard.writeText = () => Promise.reject(new Error());
  const promised = !big && !note && (innerWidth >= 1200 ? innerHeight >= 600 : innerWidth >= 768 && innerHeight >= 680);
  const box = (e) => e.getBoundingClientRect(), one = (s) => document.querySelector(s);
  const hit = (a, b, m = 1) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
  const drawn = async () => { // 並びが 2 回続けて同じになるまで待つ
    let before = ''; for (let i = 0; i < 20; i += 1) { await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); const now = [...document.querySelectorAll('.figure svg, .figure .absolute, .story')].map((e) => JSON.stringify(box(e)) + e.getAttribute('viewBox')).join(); if (now === before) return; before = now; }
    add('並びが落ち着かない', innerWidth + '');
  };
  const group = (...names) => [...document.querySelectorAll('[role=group]')].find((e) => names.includes(e.getAttribute('aria-label')));
  const controls = () => [...one('.controls').querySelectorAll('button')]; const [BEGIN, PAUSE, BACK, STEP] = [0, 1, 2, 3];
  const press = async (i) => { controls()[i].click(); await drawn(); };
  const choose = async (id) => { const s = one('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, id); s.dispatchEvent(new Event('change', { bubbles: true })); await drawn(); };
  // React は、押した次の仕事で描き直す。並びが落ち着くまで待つのは、組ごとに、最後の 1 回でよい
  const flush = () => new Promise((ok) => setTimeout(ok));
  const tab = async (i) => { group('詳しい値', 'Details').children[i].click(); await drawn(); };
  const fields = () => [...document.querySelectorAll('.fields input')];
  const write = async (input, value) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); await drawn(); input.form.requestSubmit(); await drawn(); };
  // 動いている間の並びは、音の無い遅い速さと、1x の両方で見る。1x は、鳴り終わる前に調べ終わらないことがあるので、そのつど鳴らし直す
  const slow = async (i) => { group('速さ', 'Speed').children[i].click(); await drawn(); };
  const mute = async () => { controls().find((e) => /^(消音|Mute)$/.test(e.textContent)).click(); await drawn(); };
  // 時刻（秒）へ移る。つまみの右の端が、鳴り終わり
  const seek = async (seconds) => { const s = [...document.querySelectorAll('.controls label')].find((e) => /^(時刻|Time)/.test(e.textContent)).querySelector('input'); const end = { 'overblow-open': 2.5, 'overblow-closed': 2.5, blow: 2.5 }[one('select').value] ?? 10; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(s, String(Math.round((Number(s.max) * seconds) / end))); s.dispatchEvent(new Event('input', { bubbles: true })); await drawn(); };
  const harden = async (...values) => { await choose('string'); await tab(1); for (const [i, value] of values.entries()) if (value !== null) await write(fields()[i], value); group('硬さ', 'Stiffness').children[1].click(); await drawn(); };
  const SCENES = {
    '始め 標準の弦': async () => { await choose('string'); await slow(1); },
    '始め 標準の弦 足りない': async () => { await choose('string'); await slow(1); await mute(); group('1 区間', 'Section').children[2].click(); await drawn(); },
    '始め 開管と閉管 足りない': async () => { await choose('open-closed'); await mute(); },
    '始め 弾く位置 足りない': async () => { await choose('pluck'); await mute(); },
    '始め うなり 足りない': async () => { await choose('beats'); await slow(2); await mute(); },
    '減り方が違う': async () => { await choose('open-closed'); await tab(1); [...document.querySelectorAll('[data-field=decay] button')].at(-1).click(); await drawn(); },
    '弦と閉管': async () => { await choose('open-closed'); await tab(1); group('種類', 'Kind').children[0].click(); await drawn(); },
    '閉管と弦': async () => { await choose('open-closed'); await tab(1); group('種類', 'Kind').children[0].click(); await drawn(); one('.changes [role=group] button').click(); await drawn(); group('移る', 'Go to').children[0].click(); await drawn(); },
    '始め 開管と閉管': async () => { await choose('open-closed'); },
    '始め 弾く位置': async () => { await choose('pluck'); },
    '始め うなり': async () => { await choose('beats'); await slow(2); },
    '弾く位置 前の音': async () => { await choose('pluck'); one('.changes [role=group] button').click(); await drawn(); await press(STEP); },
    '標準の弦': async () => { await choose('string'); await press(STEP); },
    '閉管': async () => { await choose('open-closed'); for (let i = 0; i < 12; i += 1) await press(STEP); },
    'たたいている途中': async () => { await choose('open-closed'); const s = [...document.querySelectorAll('.controls label')].find((e) => /^(時刻|Time)/.test(e.textContent)).querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(s, '20'); s.dispatchEvent(new Event('input', { bubbles: true })); await drawn(); },
    '閉管 1x': async () => { await choose('open-closed'); await press(BEGIN); },
    'うなり 4 回め': async () => { await choose('beats'); for (let i = 0; i < 4; i += 1) await press(STEP); },
    'うなり 1x': async () => { await choose('beats'); await press(BEGIN); },
    // 値を 6 つ変え、「前の音」「後の音」も出た、いちばん混んだ並び（5.11）
    '管を組み替え': async () => { await choose('open-closed'); await tab(1); const [length, temperature, radius] = fields(); await write(length, '1.2345'); await write(temperature, '-7.25'); await write(radius, '12.75'); group('開口端補正', 'End correction').children[1].click(); await drawn(); [...document.querySelectorAll('[data-field=decay] button')].at(-1).click(); await drawn(); await press(STEP); },
    '弦 2 本を組み替え': async () => { await choose('beats'); await tab(1); const [, tension, , , decay] = fields(); await write(tension, '101.25'); await write(decay, '3.125'); group('移る', 'Go to').children[2].click(); await drawn(); },
    // 吹く管（付録 C.25）。初めの 3 つは、いちばん長い見どころの文
    '始め 吹き続ける': async () => { await choose('blow'); },
    '始め 吹き続ける 足りない': async () => { await choose('blow'); await mute(); },
    '始め 強く吹く 開': async () => { await choose('overblow-open'); },
    '始め 強く吹く 閉': async () => { await choose('overblow-closed'); },
    '吹く 開 返る': async () => { await choose('overblow-open'); await seek(1); for (let i = 0; i < 3; i += 1) await press(STEP); },
    '吹く 開 口': async () => { await choose('overblow-open'); await seek(1); await press(STEP); },
    '吹く 閉 口': async () => { await choose('overblow-closed'); await seek(1); await press(STEP); },
    '吹く 育つ途中': async () => { await choose('blow'); await seek(0.1); },
    '吹く 続く': async () => { await choose('blow'); for (let i = 0; i < 10; i += 1) await press(STEP); },
    '吹き終わり': async () => { await choose('overblow-closed'); group('移る', 'Go to').children[1].click(); await drawn(); },
    '吹く 後': async () => { await choose('overblow-open'); await seek(2.1); await press(STEP); },
    '吹く 前の音': async () => { await choose('blow'); one('.changes [role=group] button').click(); await drawn(); await press(STEP); },
    '鳴らない': async () => { await choose('blow'); await tab(1); await write(one('[data-field=blow] input'), '40'); await seek(1); await new Promise((ok) => setTimeout(ok, 700)); },
    '鳴らない 遅い': async () => { await choose('blow'); await tab(1); await write(one('[data-field=blow] input'), '57'); await seek(1); await new Promise((ok) => setTimeout(ok, 700)); },
    '息を弱める': async () => { await choose('overblow-open'); group('1 区間', 'Section').children[2].click(); await drawn(); await seek(1.99); },
    '吹く 閉 1x': async () => { await choose('overblow-closed'); await press(BEGIN); },
    '吹く管を組み替え': async () => { await choose('overblow-closed'); await tab(1); const [length, temperature, radius] = fields(); await write(length, '1.2345'); await write(temperature, '-7.25'); await write(radius, '12.75'); await write(one('[data-field=blow] input'), '1123.5'); group('開口端補正', 'End correction').children[1].click(); await drawn(); [...document.querySelectorAll('[data-field=decay] button')].at(-1).click(); await drawn(); await seek(1); await press(STEP); },
    // 硬い弦（付録 C.32）。範囲の端の 2 つは、ずれがいちばん大きいもの（12 倍音が、基音の 66 倍）と、いちばん低いもの
    '始め 硬い弦': async () => { await choose('stiff'); },
    '始め 硬い弦 足りない': async () => { await choose('stiff'); await slow(1); await mute(); group('1 区間', 'Section').children[2].click(); await drawn(); },
    '始め 長い弦と短い弦': async () => { await choose('stiff-length'); },
    '始め 長い弦と短い弦 足りない': async () => { await choose('stiff-length'); await slow(2); await mute(); },
    '硬い弦 1 往復': async () => { await choose('stiff'); for (let i = 0; i < 16; i += 1) await press(STEP); },
    '硬い弦 前の音': async () => { await choose('stiff-length'); one('.changes [role=group] button').click(); await drawn(); await press(STEP); },
    '硬い弦の終わり': async () => { await choose('stiff'); group('移る', 'Go to').children[2].click(); await drawn(); },
    '硬い弦 端のずれ': async () => { await harden('0.2', '20', '5', null, '1.2'); await press(STEP); },
    '硬い弦 低い端': async () => { await harden('1.5', '20', '50', null, '1.2'); for (let i = 0; i < 3; i += 1) await press(STEP); },
    '硬い弦と閉管': async () => { await choose('stiff'); await tab(1); group('種類', 'Kind').children[2].click(); await drawn(); },
    '硬い弦 1x': async () => { await choose('stiff'); await press(BEGIN); },
    '硬い弦を組み替え': async () => { await harden('1.2345', '101.25', '33.25', '3.125', '1.125'); await press(STEP); },
    '弾く位置の終わり': async () => { await choose('pluck'); group('移る', 'Go to').children[2].click(); await drawn(); },
  };
  if (${Boolean(process.env.SILENT)}) { globalThis.AudioContext = undefined; for (const name of Object.keys(SCENES)) if (!name.endsWith('1x')) delete SCENES[name]; }
  const chosen = ${JSON.stringify(process.env.SCENES?.split(',') ?? null)}; if (chosen) for (const name of Object.keys(SCENES)) if (!chosen.some((c) => name.includes(c))) delete SCENES[name];
  for (const [scene, go] of Object.entries(SCENES)) {
    if (controls().find((e) => /^(消音|Mute)$/.test(e.textContent)).getAttribute('aria-pressed') === 'true') await mute();
    await slow(0); await tab(0); await go();
    // 実験を選ぶと消えるので、場面を作ってから出す
    if (note === 'problem') { location.hash = ''; location.hash = 'v=9'; } if (note === 'manual') { await flush(); [...document.querySelectorAll('header button')].find((e) => /^(URL をコピー|Copy URL)$/.test(e.getAttribute('aria-label'))).click(); } if (note) await drawn();
    const isRebuilt = scene.endsWith('組み替え');
    const changes = document.querySelectorAll('[data-change]').length; if (isRebuilt !== (changes === (scene.startsWith('吹く') ? 8 : 6) && one('.changes [role=group]') !== null)) add('組み替えが、できていない', scene);
    for (const lang of ['ja', 'en']) for (const show of isRebuilt ? [1, 2] : [0]) for (const fig of isRebuilt ? [0] : [0, 0.5, 1, 1.5, 2]) for (const open of innerWidth < 48 * rem ? [false, true] : [false]) {
      one('button[lang=' + lang + ']').click(); await flush();
      group('詳しい値', 'Details').children[show].click(); await flush();
      // 0.5 は倍音を 1 つ重ねた図、1.5 は 1 秒の波形
      group('大きく見る図', 'Large figure').children[Math.floor(fig)].click(); await flush();
      if (fig < 1) group('重ねる倍音', 'Overlay harmonic').children[fig ? (scene.length % 5) + 1 : 0].click();
      if (Math.floor(fig) === 1) group('波形の長さ', 'Length of the waveform').children[fig === 1 ? 0 : 1].click();
      await flush();
      const more = one('button[aria-expanded]');
      if ((more.getAttribute('aria-expanded') === 'true') !== open) more.click();
      if (scene.endsWith('1x') && !controls()[PAUSE].textContent.includes('Pause')) controls()[BEGIN].click();
      await drawn(); count += 1;
      if (${Boolean(process.env.SILENT)} !== (one('.controls [role=status]').textContent !== '')) add('知らせが、出るはずと違う', scene);
      const at = [scene, lang, fig, show, open ? '開' : ''].join(' ');
      { const guide = /^(見どころ|Look for): /.test(one('.story p')?.textContent ?? ''), first = box(one('.story p')), pane = box(one('.story'));
        if (guide !== scene.startsWith('始め')) add('見どころが、出るはずと違う', at);
        if (guide && !big && first.bottom > pane.bottom - 4) add('見どころが、送らないと読めない ' + Math.round(first.bottom - pane.bottom + 4), at);
        const isShown = (e) => e && box(e).width > 0;
        // 見ていない側の枠線（6.5）。弦 2 本の側があるとき、「前」が無いとき、同じ定義のとき、「前」が鳴り終わった後（吹く 続く）、「前」が鳴らないとき（吹く管を組み替え）は出ない
        const base = scene.replace(' 足りない', ''), outlines = [...document.querySelectorAll('[data-part=outline]')].filter(isShown);
        const wants = ['始め 開管と閉管', '始め 弾く位置', '弾く位置 前の音', '閉管', '閉管 1x', '管を組み替え', 'たたいている途中', '弾く位置の終わり', '弦と閉管', '閉管と弦', '減り方が違う', '始め 吹き続ける', '始め 強く吹く 開', '始め 強く吹く 閉', '吹く 開 返る', '吹く 開 口', '吹く 閉 口', '吹く 育つ途中', '吹き終わり', '吹く 後', '吹く 前の音', '鳴らない', '鳴らない 遅い', '息を弱める', '吹く 閉 1x', '始め 硬い弦', '始め 長い弦と短い弦', '硬い弦 1 往復', '硬い弦 前の音', '硬い弦の終わり', '硬い弦 端のずれ', '硬い弦 低い端', '硬い弦と閉管', '硬い弦 1x', '硬い弦を組み替え'].includes(base) && (fig === 2 || innerWidth >= 48 * rem);
        if (wants !== outlines.length > 0) add('枠線が、出るはずと違う', at + ' ' + outlines.length);
        for (const e of outlines) { const b = e.getBBox(), r = box(e.ownerSVGElement); if (b.x < 0 || b.x + b.width > r.width || b.y < 0) add('枠線が、枠の外', at); }
        // 重なりの字（6.7）。「弦と管」を大きく見て、止まっているときだけ。「前の音」の場面は、止めた時刻が決まらないので見ない。
        // いちばん低い窓（高さ 272）の「うなり 4 回め」は、減った波の山が 4 ピクセルに届かないことがあるので、書かなくてもよい
        const flat = document.querySelectorAll('[data-part=overlap]').length; if (base !== '弾く位置 前の音' && !(base === 'うなり 4 回め' && innerHeight < 300 && flat === 0) && flat !== (fig >= 1 ? 0 : { '始め 標準の弦': 1, '始め 弾く位置': 1, '始め うなり': 2, 'うなり 4 回め': 1, '弦と閉管': 1, '始め 硬い弦': 1, '始め 長い弦と短い弦': 1 }[base] ?? 0)) add('重なりの字が、出るはずと違う', at + ' ' + flat);
        // 閉じた端の壁（6.6）。管の図の中にあり、上下の壁の間から出ない
        for (const e of document.querySelectorAll('[data-part=closed-end]')) { const b = e.getBBox(), w = e.ownerSVGElement.querySelector('[data-part=wall]').getBBox(); if (b.x < w.x - 0.1 || b.x > w.x + w.width * 0.06) add('閉じた端の壁が、離れすぎている', at + ' ' + Math.round(b.x - w.x)); }
        const again = [...document.querySelectorAll('.restart')].filter(isShown).length; if (again !== (innerWidth >= 48 * rem || open ? 1 : 0)) add('「初めから」の数が違う', at + ' ' + again); }
      if (note !== '' !== (one('.notice') !== null)) add('共有 URL の知らせが、出るはずと違う', at);
      if (note && !big && (innerWidth >= 1200 ? innerHeight >= 600 : innerWidth >= 768 && innerHeight >= 680)) { const over = document.documentElement.scrollHeight - innerHeight; if (over > 64) add('知らせの分より、高くなる ' + over, at); }
      if (note === 'manual' && box(one('.notice input')).width < 150) add('URL の欄が狭い ' + Math.round(box(one('.notice input')).width), at);
      if (note && !big && box(one('.notice')).bottom > innerHeight) add('知らせが、窓に入らない', at);
      { const [a, ...rest] = [one('h1'), ...document.querySelectorAll('header button, header select')].map(box); /* 幅 360 より狭い窓では、「強く吹く（開管）」と「長い弦と短い弦」の名前が入らず、2 段になる */ if (innerWidth >= (lang === 'ja' ? (/^(overblow|stiff-length)/.test(one('select').value) ? 360 : 320) : 390) && !big && rest.some((b) => b.top >= a.bottom)) add('題名の行が 2 段になる', at); }
      if (document.documentElement.scrollWidth > innerWidth) add('横にはみ出す ' + (document.documentElement.scrollWidth - innerWidth), at);
      const panels = [...document.querySelectorAll('header, .notice, .controls, .story, .figure, .minis > section, .meters-panel, .values, .changes')].filter((e) => box(e).width > 0);
      panels.forEach((a, i) => panels.slice(i + 1).forEach((b) => { if (hit(box(a), box(b))) add('欄が重なる ' + a.className.slice(0, 40) + ' / ' + b.className.slice(0, 40), at); }));
      for (const e of [...panels, ...document.querySelectorAll('.scroll-pane')]) if (e.scrollWidth > e.clientWidth + 1) add('中身が横にはみ出す ' + e.className.slice(0, 40) + ' ' + (e.scrollWidth - e.clientWidth), at);
      for (const e of document.querySelectorAll('.notice p, .notice button, .controls button, .controls label, .controls p:not(.sr-only), header button, header h1, .figure button, .figure-note p, .changes button, .changes b, .values button, .values input, .compare :is(th, td)')) if (box(e).width > 0 && (e.scrollWidth > e.clientWidth + 1 || box(e).right > innerWidth)) add('文字が切れる', at + ' ' + e.textContent.slice(0, 30));
      /* 「…」で省く欄なので、1 ピクセル足りないだけでも、終わりの字が消える。字の幅をじかに測る */ const wide = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width; };
      for (const e of document.querySelectorAll('.meters dt, .meters dd')) if (wide(e) > box(e).width + 0.05 || e.scrollWidth > e.clientWidth + 1 || box(e).right > box(one('.meters-panel')).right) add('計測が切れる', at + ' ' + e.textContent);
      if (!big && innerWidth < 768 && (innerWidth >= 480 && innerHeight >= 272 || innerHeight >= 544)) { /* 吹く管は、高さ 360 より低い窓では、図の下の説明の終わりが出てよい（7.8） */ const [a, b] = [box(one('.story')), box(one(innerHeight < 360 && one('.has-breath') ? '.figure .absolute' : '.figure'))]; const d = Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top); if (d > innerHeight) add('解説と図が一度に入らない ' + Math.round(d - innerHeight), at); }
      const area = one('.figure .absolute'); if (box(area).height < (innerHeight < 320 ? 85 : 120)) add('図が小さすぎる', at + ' ' + Math.round(box(area).height));
      if (!big && innerWidth >= 1280 && box(one('.controls')).height > 80 && !one('.controls [role=status]').textContent) add('操作が 3 段になる', at);
      const m = one('.meters-panel'); if (m.scrollHeight > m.clientHeight + 1) add('計測が縦に切れる', at);
      const tall = Math.round(box(one('.story')).height); if ((heights.story ??= tall) !== tall) add('解説の欄の高さが変わる ' + (tall - heights.story), at);
      if (box(one('.story')).height < 30 || box(one('.values')).height < 40) add('解説か値の欄がつぶれる', at);
      if (box(one('.changes')).height < 17) add('標準と違う値が見えない', at);
      if (one('.changes').scrollHeight > one('.changes').clientHeight + 1) add('標準と違う値が入り切らない ' + (one('.changes').scrollHeight - one('.changes').clientHeight), at);
      if (promised) { if (document.documentElement.scrollHeight > innerHeight + 1) add('約束した高さで送る ' + (document.documentElement.scrollHeight - innerHeight), at); for (const e of panels) if (box(e).bottom > innerHeight + 1) add('窓の外 ' + e.className.slice(0, 40), at); }
      for (const svg of document.querySelectorAll('svg[role=img]')) { const r = box(svg); if (r.width === 0) continue; const texts = [...svg.querySelectorAll('text')]; const boxes = texts.map(box);
        for (const t of texts) if (parseFloat(getComputedStyle(t).fontSize) * svg.getScreenCTM().a < 11.99) add('図の文字が小さい', at);
        for (const e of svg.querySelectorAll('[data-line], [data-part=string] path')) { const b = e.getBBox(); if (b.y < 0 || b.y + b.height > r.height) add('線が枠の外', at + ' ' + e.dataset.line); }
        boxes.forEach((b, i) => { if (b.left < r.left - 1 || b.right > r.right + 1 || b.top < r.top - 1 || b.bottom > r.bottom + 2) add('図の文字がはみ出す', at + ' ' + texts[i].textContent); boxes.slice(i + 1).forEach((c, j) => { if (hit(b, c, 2.5)) add('図の文字が重なる', at + ' ' + texts[i].textContent + ' × ' + texts[i + 1 + j].textContent); }); }); }
      if (scene === '標準の弦' && fig === 0 && lang === 'ja' && !open) Object.assign(heights, { page: document.documentElement.scrollHeight, figure: Math.round(box(area).height), values: Math.round(box(one('.values')).height), controls: Math.round(box(one('.controls')).height) });
    }
  }
  await tab(0); await choose('open-closed'); one('button[lang=ja]').click(); group('大きく見る図', 'Large figure').children[0].click(); for (let i = 0; i < 12; i += 1) await press(STEP);
  return { count, heights, out: Object.entries(out).map(([k, v]) => [k, v.length, v.slice(0, ${Number(process.env.LIST ?? 3)})]) };
})()`;
const page = await launch({ text: (16 * percent) / 100 }); let total = 0, bad = 0;
try {
  for (const [i, [w, h]] of SIZES.entries()) {
    if (only ? !only.includes(`${w}x${h}`) : i % parts !== part) continue;
    await page.size(w, h); await page.open(`http://127.0.0.1:${process.env.PORT ?? 4417}/acoustic-lens/`);
    if (await page.run('parseFloat(getComputedStyle(document.documentElement).fontSize)') !== (16 * percent) / 100) throw new Error('文字の大きさが変わっていません');
    const { count, heights, out } = await page.run(probe); total += count;
    console.log(`${w}×${h} ${JSON.stringify(heights)}`);
    for (const [k, n, v] of out) { bad += n; console.log(`   ${k}: ${n} 例 ${v.join(' | ')}`); }
    if (shots) await page.shot(`${shots}/screen-${percent}-${w}x${h}.png`);
  }
  console.log(`${total} 通り、見つかったもの ${bad}`, page.errors);
} finally { await page.close(); }
