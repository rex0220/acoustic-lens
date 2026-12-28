// 共有 URL の時刻と長さ（SHR-05、設計書 5.12、付録 D.7・C.12）。製品の符号化（src/share/url.ts）で測る。使い方: node --import ./prototypes/phase1/hooks.mjs prototypes/phase1/check-url.mjs
import { createRun, parseInstrument, tickAt } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
import { FIRST_LOOK } from '../../src/share/look.ts';
import { applied, limitOf, settingsOf } from '../../src/share/settings.ts';
import { decodeShare, encodeShare } from '../../src/share/url.ts';

const SITE = 'https://rex0220.github.io/acoustic-lens/#';
const LONG_LOOK = { figure: 'wave', overtone: 5, span: 'long', tab: 'compare' };
const made = (base, changes = {}) => ({ base, definition: applied(SAMPLES[base], changes) });
/** 書いて、読み戻し、もう一度書いて同じ文字になることも確かめる */
function write(shared) {
  const text = encodeShare(shared), result = decodeShare(text);
  if (!result.ok) throw new Error(`${result.problem}: ${text}`);
  if (encodeShare(result.shared) !== text) throw new Error(`書き直すと違う: ${text}`);
  return [text, result.shared];
}

// 1. どの刻みの時刻も、同じ刻みに戻るか
let bad = 0, count = 0, shortest = 1;
for (const [base, changes] of [['string-1'], ['open-pipe-1'], ...[0.2, 0.337, 1.5].flatMap((length) => [['string-1', { length, decay: 10 }], ['string-1', { length, tension: 150, decay: 10 }], ['open-pipe-1', { length, decay: 10 }], ['closed-pipe-1', { length, temperature: 40, correction: true, decay: 10 }]])]) {
  const after = made(base, changes), run = createRun(parseInstrument(after.definition).instrument);
  shortest = Math.min(shortest, run.tickSeconds);
  for (let i = 0; i < 40_000; i++) {
    const tick = i < 200 ? i : Math.floor(run.end * ((i * 0.6180339887) % 1));
    const [, { seconds }] = write({ after, before: null, side: 'after', seconds: tick * run.tickSeconds, look: FIRST_LOOK, unit: 'eighth' });
    count++;
    if (tickAt(run, seconds) !== tick) bad++;
  }
}
console.log(`${count} 個の時刻で、違う刻みに戻ったもの ${bad}。いちばん短い刻み ${(shortest * 1e6).toFixed(2)} µs`);

// 2. 長さ。範囲の中で、いちばん長く書く数を探す。0 に近い気温は、画面に 32 文字で書ける、いちばん長いもの
const longest = (definition, key) => {
  const { min, max } = limitOf(definition, key), tries = key === 'temperature' ? [-1.2345678901234567e-13] : [];
  for (let i = 1; i < 20_000; i++) tries.push(min + (max - min) * ((i * 0.6180339887498949) % 1));
  return tries.reduce((best, value) => (String(value).length > String(best).length ? value : best));
};
const worst = (base) => { const usual = settingsOf(SAMPLES[base]); return made(base, Object.fromEntries(Object.keys(usual).map((key) => [key, key === 'correction' ? !usual[key] : longest(SAMPLES[base], key)]))); };
const show = (name, shared) => { const [text] = write({ before: null, side: 'after', seconds: 0, look: FIRST_LOOK, unit: 'eighth', ...shared }); console.log(`${name}: ${SITE.length + text.length} 文字  #${text}`); };
show('初めのもの', { after: made('string-1') });
show('ふつう', { after: made('closed-pipe-1'), before: made('open-pipe-1'), seconds: 0.0008523, look: { ...FIRST_LOOK, overtone: 3 } });
show('組み替えたもの', { after: made('string-1', { length: 0.5, tension: 120, at: 12.5, decay: 6 }), before: made('string-1', { length: 0.5, at: 12.5 }), side: 'before', seconds: 1.2345678, look: LONG_LOOK, unit: 'round-trip' });
for (const base of ['beats-1', 'closed-pipe-1']) show(`桁の多い数ばかり（${base}）`, { after: worst(base), before: worst(base), side: 'before', seconds: 9.9999999, look: LONG_LOOK, unit: 'round-trip' });
