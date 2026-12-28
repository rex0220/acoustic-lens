// @ts-check
// CPU をまたぐ共有 URL の一覧を作る（docs/architecture.md 5.15、TST-04）。動かした CPU で計算する。
//
// 使い方: node scripts/write-urls.mjs tests/urls/v1.0.0-arm64.txt
// 公開した後は、前の一覧を書き直さず、別のファイルとして足す（SHR-01）。
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

/**
 * 弦や管と、組み替え。後、その組み替え、前、その組み替え。前が無ければ、前の 2 つを省く。
 * 6 つの定義、組み替えられる 8 つの値、範囲の端、「減らない」、指数で書く数、桁の多い数が、どれも入るようにする。
 */
const RUNS = /** @type {const} */ ([
  // 4 つの実験のまま
  ['string-1', {}],
  ['closed-pipe-1', {}, 'open-pipe-1', {}],
  ['pluck-middle-1', {}, 'pluck-end-1', {}],
  ['beats-1', {}],
  // 案内の手順のおしまい
  ['string-1', { length: 0.325 }, 'string-1', {}],
  // 範囲の端
  ['string-1', { length: 0.2, tension: 150, at: 5, decay: 1 }, 'string-1', { length: 1.5, tension: 20, at: 50, decay: 10 }],
  ['beats-1', { length: 1.5, tension: 20, tension2: 150, at: 33, decay: null }, 'beats-1', { length: 0.2, tension: 150, tension2: 20 }],
  ['closed-pipe-1', { length: 1.5, temperature: -10, radius: 20, correction: true, decay: 0.2 }, 'open-pipe-1', { length: 0.2, temperature: 40, radius: 5, correction: true, decay: 10 }],
  // 弦と管を比べる。「減らない」
  ['string-1', { tension: 97.3, at: 37, decay: null }, 'open-pipe-1', { length: 0.777, decay: null }],
  ['closed-pipe-1', { decay: null, radius: 7.25 }, 'closed-pipe-1', { correction: true }],
  // ほとんど同じ高さの 2 本
  ['beats-1', { tension2: 80.66 }, 'pluck-end-1', { at: 12.5 }],
  // 指数で書く数と、桁の多い数
  ['open-pipe-1', { temperature: 1e-7, length: 0.1 + 0.2 }, 'pluck-middle-1', { length: 2 / 3, tension: 200 / 3 }],
]);

const [, , file] = process.argv;
if (file === undefined) throw new Error('書き出すファイルを書いてください');

// 画面と同じコードを、Vite に読ませる
const server = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, watch: null, hmr: false, ws: false } });
const [{ SAMPLES }, { nextMark }, { sourceOf }, { adjusted }, { createPlayer }, { sharedFrom }, { encodeShare }, { FIGURES, OVERTONES, SPANS, TABS, UNITS }, { readingsIn }] = await Promise.all(
  ['src/samples/index', 'src/engine/index', 'src/ui/model/source', 'src/ui/model/rebuild', 'src/ui/model/player', 'src/ui/model/opened', 'src/share/url', 'src/share/look', 'tests/readings'].map((name) => server.ssrLoadModule(`/${name}.ts`)),
);
const silent = { play() {}, stop: () => null, place: () => null };

const lines = [`# ${process.arch}（Node.js ${process.version}、${process.platform}）`];
for (const [id, changes, otherId, otherChanges] of RUNS) {
  const after = adjusted(sourceOf(SAMPLES[id], id), changes);
  const before = otherId === undefined ? null : adjusted(sourceOf(SAMPLES[otherId], otherId), otherChanges);
  for (const side of before === null ? ['after'] : ['after', 'before']) {
    const { run } = side === 'before' ? before : after;
    /** 目盛りを `count` 個進めた刻み @param {string} unit @param {number} count */
    const mark = (unit, count) => {
      let tick = 0;
      for (let i = 0; i < count; i += 1) tick = nextMark(run, tick, unit);
      return tick;
    };
    // 鳴り始め、端で返るところ、1 往復、たたき終わりから 1 往復、0.1 秒の目盛り、目盛りに乗らない所、鳴り終わり
    for (const tick of new Set([0, mark('eighth', 1), mark('eighth', 2), mark('eighth', 7), run.roundTrip, mark('eighth', 20), mark('tenth', 2), Math.round(run.end * 0.3719), run.end - 1, run.end])) {
      const player = createPlayer(after, { sounder: silent, now: () => 0 });
      player.open(after, before, { side, tick });
      const at = lines.length;
      player.setUnit(UNITS[at % UNITS.length]);
      const look = { figure: FIGURES[at % FIGURES.length], overtone: [null, ...OVERTONES][at % (OVERTONES.length + 1)], span: SPANS[at % SPANS.length], tab: TABS[(at >> 1) % TABS.length] };
      const { tick: shown, values, levels } = readingsIn(player);
      lines.push([encodeShare(sharedFrom(player, look)), shown, values.join(), levels.map((level) => level ?? '').join()].join('\t'));
    }
  }
}
await server.close();
writeFileSync(file, `${lines.join('\n')}\n`);
console.log(`${file} に、${lines.length - 1} 行を書きました（${process.arch}）`);
