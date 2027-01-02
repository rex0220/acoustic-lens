// @ts-check
// CPU をまたぐ共有 URL の一覧を作る（docs/architecture.md 5.15、TST-04）。動かした CPU で計算する。
//
// 使い方: node scripts/write-urls.mjs tests/urls/v1.3.0-arm64.txt
// 中身は、ファイルの名前の版で決まる。公開した後は、前の一覧を書き直さず、別のファイルとして足す（SHR-01）。
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

/**
 * v1.0.0。弦や管と、組み替え。後、その組み替え、前、その組み替え。前が無ければ、前の 2 つを省く。
 * 6 つの定義、組み替えられる 8 つの値、範囲の端、「減らない」、指数で書く数、桁の多い数が、どれも入るようにする。
 */
const FIRST = /** @type {const} */ ([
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
/**
 * v1.2.0 で足した、吹く管（7.12 の 7）。足した 4 つの定義、鳴る倍音の違い、鳴らないもの、範囲の端が入るようにする。
 * 跳ぶ境目の近くは、機械で分かれうる（P59）ので、入れない。
 */
const BLOWN = /** @type {const} */ ([
  // 3 つの実験のまま
  ['blow-open-1', {}, 'open-pipe-1', {}],
  ['blow-open-strong-1', {}, 'blow-open-1', {}],
  ['blow-closed-strong-1', {}, 'blow-closed-1', {}],
  // もっと上の倍音。13 倍音以上も
  ['blow-closed-strong-1', { blow: 1200 }, 'blow-open-strong-1', { blow: 1200 }],
  ['blow-closed-strong-1', { length: 1.2, decay: null, blow: 1200 }, 'closed-pipe-1', { length: 1.2 }],
  // 範囲の端。「前」は鳴らない
  ['blow-open-1', { length: 0.2, temperature: -10, radius: 20, correction: true, decay: 10, blow: 1200 }, 'blow-closed-1', { length: 1.5, temperature: 40, radius: 5, decay: 0.2, blow: 20 }],
  // 鳴らない。2 秒では足りないものと、育たないもの
  ['blow-open-1', { blow: 57 }, 'blow-open-1', { blow: 40 }],
  // 育ちきらないものと、桁の多い強さ
  ['blow-open-1', { length: 1, blow: 80 }, 'blow-open-1', { blow: 1000 / 3 }],
  // 弦と比べる。指数で書く数
  ['string-1', {}, 'blow-closed-1', { temperature: 1e-7, radius: 7.25 }],
]);
/** v1.3.0 で足した、太さと硬さのある弦（8.11 の 7）。足した 4 つの定義、硬さの有る無し、範囲の端、いままでの弦への戻し方、管との比べが入るようにする */
const STIFF = /** @type {const} */ ([
  // 2 つの実験のまま
  ['stiff-string-1', {}, 'thick-string-1', {}],
  ['stiff-short-1', {}, 'stiff-long-1', {}],
  // 標準の弦から、太さと硬さを変える
  ['string-1', { diameter: 1, stiff: true }, 'string-1', { diameter: 1 }],
  // 範囲の端
  ['string-1', { length: 0.2, tension: 20, at: 5, decay: 10, diameter: 1.2, stiff: true }, 'string-1', { length: 1.5, tension: 20, at: 50, decay: 1, diameter: 1.2 }],
  ['stiff-long-1', { length: 1.5, tension: 20, decay: null, diameter: 1.2 }, 'thick-string-1', { length: 0.2, tension: 150, decay: null, diameter: 0.5 }],
  // 硬さのある 0.4 mm と、太さも硬さも外して、いままでの弦に戻したもの
  ['stiff-string-1', { diameter: 0.4 }, 'stiff-string-1', { diameter: 0.4, stiff: false }],
  // 硬さだけを替える。桁の多い数
  ['thick-string-1', { diameter: 2 / 3, stiff: true }, 'stiff-short-1', { stiff: false, at: 0.1 + 12.2 }],
  // たたく管、吹く管と比べる
  ['closed-pipe-1', {}, 'stiff-short-1', { decay: 1, tension: 200 / 3 }],
  ['stiff-string-1', { at: 50 }, 'blow-open-1', {}],
]);
/** ファイルの名前の版ごとの中身 @type {Readonly<Record<string, readonly (readonly [string, object, string?, object?])[]>>} */
const LISTS = { 'v1.0.0': FIRST, 'v1.2.0': BLOWN, 'v1.3.0': STIFF };

const [, , file] = process.argv;
if (file === undefined) throw new Error('書き出すファイルを書いてください');
const version = /(?:^|\/)(v\d+\.\d+\.\d+)-[^/]+$/.exec(file)?.[1] ?? '';
const list = LISTS[version];
if (list === undefined) throw new Error(`ファイルの名前は、${Object.keys(LISTS).map((each) => `${each}-`).join('・')} のどれかで始めてください`);
const isFirst = version === 'v1.0.0';

// 画面と同じコードを、Vite に読ませる
const server = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, watch: null, hmr: false, ws: false } });
const [{ SAMPLES }, { nextMark, steadyOf }, { sourceOf }, { adjusted }, { createPlayer }, { sharedFrom }, { encodeShare }, { FIGURES, OVERTONES, SPANS, TABS, UNITS }, { readingsIn }] = await Promise.all(
  ['src/samples/index', 'src/engine/index', 'src/ui/model/source', 'src/ui/model/rebuild', 'src/ui/model/player', 'src/ui/model/opened', 'src/share/url', 'src/share/look', 'tests/readings'].map((name) => server.ssrLoadModule(`/${name}.ts`)),
);
const silent = { play() {}, stop: () => null, place: () => null };

const lines = [`# ${process.arch}（Node.js ${process.version}、${process.platform}）`];
for (const [id, changes, otherId, otherChanges] of list) {
  const after = adjusted(sourceOf(SAMPLES[id], id), changes);
  const before = otherId === undefined ? null : adjusted(sourceOf(SAMPLES[otherId], otherId), otherChanges);
  for (const side of before === null ? ['after'] : ['after', 'before']) {
    const { run, definition } = side === 'before' ? before : after;
    const isThick = definition.bodies[0].diameter !== undefined;
    /** 目盛りを `count` 個進めた刻み @param {string} unit @param {number} count */
    const mark = (unit, count) => {
      let tick = 0;
      for (let i = 0; i < count; i += 1) tick = nextMark(run, tick, unit);
      return tick;
    };
    // 鳴り始め、端で返るところ、1 往復、たたき終わりから 1 往復、0.1 秒の目盛り、目盛りに乗らない所、鳴り終わり
    const first = () => [0, mark('eighth', 1), mark('eighth', 2), mark('eighth', 7), run.roundTrip, mark('eighth', 20), mark('tenth', 2), Math.round(run.end * 0.3719), run.end - 1, run.end];
    // 吹く管は、育つ途中、続いている間、息を弱めている間、吹き終わりと、その 1 往復後も
    const blown = () => [0, mark('eighth', 2), run.roundTrip, mark('tenth', 2), Math.round(run.end * 0.3719), Math.round((steadyOf(run).tick + run.blowEnd) / 2), run.blowEnd, run.blowEnd + run.roundTrip, run.end];
    // 太さを書いた弦は、形が 1 往復で戻りきらないので、往復の前後も
    const thick = () => [0, mark('eighth', 2), mark('eighth', 7), run.roundTrip, mark('eighth', 20), mark('tenth', 2), Math.round(run.end * 0.3719), run.end];
    const plain = () => [0, mark('eighth', 7), Math.round(run.end * 0.3719), run.end];
    for (const tick of new Set(isFirst ? first() : run.blowEnd !== null ? blown() : isThick ? thick() : plain())) {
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
