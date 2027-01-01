// 吹く管の解説を、場面ごとに並べて読む（設計書 7.9、付録 C.24）。
// 動かし方: cd prototypes/phase1; node --import ./hooks.mjs ../phase2/stories.mjs [ja|en] [名前の一部]
import { createRun, nextMark, parseInstrument, stateAt, tickAt } from '../../src/engine/index.ts';
import { explain, findRemedy } from '../../src/explain/index.ts';
import { tellRemedy, tellStory, TEXTS } from '../../src/text/index.ts';

const [language = 'ja', wanted = ''] = process.argv.slice(2);
const pipe = (left, pressure, changes = {}) => ({
  format: 'acoustic-lens-instrument', version: 1, name: '吹く管',
  bodies: [{ type: 'pipe', length: 0.39, left, temperature: 20, radius: 10, endCorrection: false, decay: 0.5, damping: 0.1, ...changes, blow: { pressure, duration: 2, distance: 4, thickness: 1, offset: 0.1, ratio: 5 } }],
});
const CASES = {
  'open 100': pipe('open', 100), 'open 500': pipe('open', 500), 'closed 100': pipe('closed', 100), 'closed 500': pipe('closed', 500), 'closed 1200': pipe('closed', 1200),
  'open 57': pipe('open', 57), 'open 40': pipe('open', 40), 'open 1 m 80': pipe('open', 80, { length: 1 }), 'open 100 forever': pipe('open', 100, { decay: null }), 'closed 1.5 m 1200': pipe('closed', 1200, { length: 1.5, decay: 2 }),
};
for (const [name, definition] of Object.entries(CASES)) {
  if (!name.includes(wanted)) continue;
  const run = createRun(parseInstrument(definition).instrument);
  const tell = (label, tick, unit = 'eighth', speed = null) => {
    const story = explain({ definition, run, state: stateAt(run, tick).state, unit, speed });
    const { title, paragraphs } = tellStory(story, TEXTS[language]);
    console.log(`  [${label}] (${story.scene.kind}) ${title}`);
    for (const paragraph of paragraphs) console.log(`      ${paragraph}`);
    return story.scene.kind;
  };
  console.log(`\n=== ${name}`);
  const { roundTrip: trip, blowEnd, end } = run;
  const at = (seconds) => tickAt(run, seconds);
  tell('1x 0.05', at(0.05), 'eighth', 1);
  tell('1x 1.0', at(1), 'eighth', 1);
  tell('1x 2.2', at(2.2), 'eighth', 1);
  tell('1/200 1.0', at(1), 'eighth', 200);
  for (const seconds of [0.1, 0.2, 1, 2.1]) tell(`0.1 秒 ${seconds}`, at(seconds), 'tenth');
  tell('1 刻み', 1);
  const lap = Math.round(at(1) / trip) * trip;
  for (let k = 0; k < 9; k++) tell(`約 1 秒の節目 + ${k}/16`, lap + (k * trip) / 16);
  tell('吹き終わり', blowEnd);
  let tick = blowEnd;
  for (let k = 0; k < 5; k++) tell(`吹き終わり + ${k + 1}`, (tick = nextMark(run, tick, 'eighth')));
  const first = nextMark(run, blowEnd, 'eighth');
  tell('数え始め + 1 往復', first + trip);
  tell('数え始め + 2 往復', first + 2 * trip);
  tell('往復の節目', (Math.floor(blowEnd / trip) + 3) * trip, 'trip');
  tell('鳴り終わり', end);
  for (const step of findRemedy(definition)) if (step) console.log(step);
  const search = findRemedy(definition);
  let found;
  do found = search.next(); while (!found.done);
  console.log('  変え方:', tellRemedy(found.value, TEXTS[language]));
}
