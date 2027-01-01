// いまの解説の文が、硬い弦（実験 A の「後」）で、どれだけ正しいか。文をそのまま書き出す
import { stiffRun } from './voice.mjs';
const { stateAt } = await import('../../src/engine/index.ts'), { explain } = await import('../../src/explain/index.ts'), { tellStory, TEXTS } = await import('../../src/text/index.ts');
const { run, definition } = stiffRun({ diameter: 1e-3 }), eighth = run.roundTrip / 16;
for (const [name, tick, unit, speed] of [['始め', 0, 'eighth', null], ['1/8', eighth, 'eighth', null], ['2/8', 2 * eighth, 'eighth', null], ['5/8', 5 * eighth, 'eighth', null], ['1 往復', run.roundTrip, 'eighth', null], ['20 往復', 20 * run.roundTrip, 'round-trip', null], ['0.1 秒', Math.round(0.1 / run.tickSeconds), 'tenth', null], ['1x', Math.round(0.5 / run.tickSeconds), 'eighth', 1], ['遅い', 100, 'eighth', 200], ['終わり', run.end, 'eighth', null]]) { const { title, paragraphs } = tellStory(explain({ definition, run, state: stateAt(run, tick).state, unit, speed }), TEXTS.ja); console.log(`【${name}】${title}｜${paragraphs.join(' ／ ')}`); }
