// 弦と、たたく管の解説が、前の版と 1 文字も違わないかを見る（付録 C.24）。
// 動かし方: cd prototypes/phase1; node --import ./hooks.mjs ../phase2/same-stories.mjs <前の版の置き場所>
const [old] = process.argv.slice(2);
const load = async (root) => ({ ...(await import(`${root}/src/engine/index.ts`)), ...(await import(`${root}/src/explain/index.ts`)), ...(await import(`${root}/src/text/index.ts`)) });
const versions = [await load(old), await load(new URL('../..', import.meta.url).pathname.replace(/\/$/, ''))];
const { SAMPLES } = await import('../../src/samples/index.ts');
const standard = Object.entries(SAMPLES).filter(([, { bodies: [body] }]) => !body.blow).map(([, { bodies }]) => bodies);
const first = (type) => standard.find(([body]) => body.type === type)[0];
const CASES = [
  ...standard,
  ...[5, 50, 49.99].map((at) => [{ ...first('string'), pluck: { at, height: 3 } }]), [{ ...first('string'), decay: null }],
  ...['open', 'closed'].flatMap((left) => [0.2, 1.5].flatMap((length) => [0.2, null].flatMap((decay) => [false, true].map((endCorrection) => [{ ...first('pipe'), left, length, decay, endCorrection }])))),
];
let [count, different] = [0, 0];
for (const bodies of CASES) {
  const definition = { format: 'acoustic-lens-instrument', version: 1, name: '比べる', bodies };
  const runs = versions.map(({ createRun, parseInstrument }) => createRun(parseInstrument(definition).instrument));
  const { roundTrip, end, tickSeconds } = runs[1];
  const ticks = [...Array.from({ length: 60 }, (_, k) => Math.round((k * roundTrip) / 16)), 1, 7, 50, 133, ...[10, 50, 128].map((k) => k * roundTrip), ...[0.1, 0.3, 1, 2].map((t) => Math.round(t / tickSeconds)), end - 1, end].filter((tick) => tick <= end);
  for (const tick of ticks) for (const [unit, speed] of [['eighth', null], ['round-trip', null], ['tenth', null], ['eighth', 1], ['eighth', 200]]) for (const language of ['ja', 'en']) {
    const [before, after] = versions.map(({ explain, tellStory, TEXTS, stateAt }, i) => JSON.stringify(tellStory(explain({ definition, run: runs[i], state: stateAt(runs[i], tick).state, unit, speed }), TEXTS[language])));
    count += 1;
    if (before !== after && ++different < 4) console.log(tick, unit, speed, before, after);
  }
}
console.log(`定義 ${CASES.length}、文 ${count}、違うもの ${different}`);
