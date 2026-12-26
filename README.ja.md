# Acoustic Lens

**See and hear every wave.** — [English](README.md)

Acoustic Lens は、弦と管の音の、ブラウザー教材（になる予定のもの）です。中の波を少しずつ進めて・戻して、音の高さと音色がどう決まるかを、目と耳の両方でのぞきます。Z80 CPU を 1 命令ずつのぞく [Z80 Lens](https://github.com/rex0220/z80-lens)、機械式時計を 1 ビートずつのぞく [Watch Lens](https://github.com/rex0220/watch-lens)、ガソリンエンジンをのぞく [Engine Lens](https://github.com/rex0220/engine-lens) の姉妹作です。

> **作っている途中です。** できているのは、計算のエンジンだけです。開いて動かせるページも、聴ける音も、まだありません。次に、画面と音を作ります。

## エンジンができること

- **2 つの波で計算する。** 右へ進む波と左へ進む波を動かし、両端で返します。音の高さや倍音は、決め打ちではなく、返り方の結果として出ます。
- **弦と管を鳴らす。** 弦 1 本、弦 2 本、両端の開いた管、片方の端の閉じた管を計算します。長さ、張力、弾く位置、気温、開口端補正などを変えられます。
- **進めて、戻す。** どの時刻の状態も、鳴り始めから直に求めます。戻した状態は、進める前とすべての値が同じです。
- **1 つの計算から全部を出す。** 形、音圧、倍音、エネルギー、48 kHz の音を、どれも同じ波から求めます。

## 4 つの実験

結果は、計算した音と波から測ったものです。

| 実験 | 起きること |
|---|---|
| 標準の弦 | 0.65 m・220 Hz の弦の、23% の所を弾く。三角の形が 2 つの波に分かれ、1 往復で、ほぼ元の形に戻る。1〜12 倍音がすべて鳴る |
| 開管と閉管 | 同じ長さでも、片方の端を閉じると 1 オクターブ低くなり、偶数倍音が無くなる。開口端補正（半径 10 mm）を入れると、差は 1173 セントに縮む |
| 弾く位置 | 中央を弾くと、偶数倍音が無く、柔らかい音になる。端の近く（10%）を弾くと、高い倍音が増えて、明るい音になる |
| うなり | 440 Hz と 443 Hz の 2 本の弦が、1 秒に 3 回、大きくなったり小さくなったりする |

## 本物と違うところ

- すべて、波の速さと、端での返り方から計算しています。
- 弦の重さ、音の消える速さ、管を鳴らし始める「たたく波」の形などは、桁を合わせた**仮の値**です。実在の楽器を再現したものではありません。
- 弦の硬さ、楽器の胴、部屋の響き、弾く指の幅は計算しません。
- 管は、1 回たたいて鳴らします。吹き続ける音は、後の版で足す予定です。

音は、いまのところ数値で確かめただけで、耳ではまだ確かめていません。

## 開発

Node.js 22.12 以上（23 と 25 を除く）が要ります。

```sh
npm install
npm run typecheck
npm run lint
npm test
```

`src/engine/` のエンジンは、DOM も Web Audio も使わない TypeScript です。弦と管は JSON で定めます（[`src/samples/`](src/samples/)）。

```ts
import { createRun, harmonicsOf, nextMark, parseInstrument, renderSound, shapeOf, stateAt } from './src/engine';
import { SAMPLES } from './src/samples';

const parsed = parseInstrument(SAMPLES['string-1']);
if (!parsed.ok) throw new Error(parsed.diagnostics[0]?.message);

const run = createRun(parsed.instrument);
const tick = nextMark(run, 0, 'eighth'); // 端から端までの 1/8 だけ進んだ時刻
const result = stateAt(run, tick);
if (result.ok) {
  shapeOf(result.state, 0).total; // 弦の形（m）
  harmonicsOf(result.state).bodies[0]?.levels; // 1〜12 倍音の大きさ（dB）
}
renderSound(run, 0, 48_000); // 初めの 1 秒の音
```

要件は [docs/requirements.md](docs/requirements.md)、設計は [docs/architecture.md](docs/architecture.md) にあります。

## ライセンス

[MIT](LICENSE)
