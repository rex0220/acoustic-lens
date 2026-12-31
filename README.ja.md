# Acoustic Lens

**See and hear every wave.** — [English](README.md)

Acoustic Lens は、ブラウザーで動く、弦と管の音の教材です。中の波を少しずつ進めて・戻して、音の高さと音色がどう決まるかを、目と耳の両方でのぞけます。Z80 CPU を 1 命令ずつのぞく [Z80 Lens](https://github.com/rex0220/z80-lens)、機械式時計を 1 ビートずつのぞく [Watch Lens](https://github.com/rex0220/watch-lens)、エンジンをクランクの角度でのぞく [Engine Lens](https://github.com/rex0220/engine-lens)、原子炉をのぞく [Reactor Lens](https://github.com/rex0220/reactor-lens)、アンテナのビームをのぞく [Array Lens](https://github.com/rex0220/array-lens)、会社の利益と現金のすき間をのぞく [Cash Gap Lens](https://github.com/rex0220/cash-gap-lens) の姉妹作です。

> **音が出ます。ヘッドホンでは、先に、機械の音量を下げてください。** ボタンを押すまでは、鳴りません。音を出せない機械でも、同じことを、図と数と文で見られます。

**動かす:** <https://rex0220.github.io/acoustic-lens/>

![標準の弦の、弾いてから 0.57 ミリ秒後の画面。左に、弦の形と、それを作る行きの波と帰りの波。行きの波の左の端が、返ったばかりの谷になっている。右に、固定された端では正負が逆になって返るという解説、波形、倍音の棒、計測の値が並ぶ](docs/images/bounce-ja.png)

## できること

- **聴く。** `▶ 弾く`（管では `▶ たたく`）を押すと、実際の速さで鳴ります。速すぎて見えない揺れは、ゆっくり動かして見せます。
- **進めて、戻す。** `Step ▶` で、選んだ長さ（1/8、1 往復、0.1 秒）の次の目盛りまで進み、`◀ Step Back` で前の目盛りまで戻ります。1/8 は、波が端から端まで進む時間の 8 分の 1 です。同じ時刻なら、進んで着いても、戻って着いても、すべての値が同じです。`1/200x` と `1/1000x` の速さでは、波の進みを目で追えます。
- **起きたことを読む。** 波がどの端で、どう返ったか、なぜその高さになるか、弱い倍音がなぜ弱いかを、計算した値から文にします。
- **3 つの図を見比べる。** 弦と管の中の波、波形、倍音の棒を出します。1x で動いている間のほかは、3 つとも同じ時刻のものです。倍音 1 つだけの形と、その節と腹を、図に重ねることもできます。
- **組み替えて比べる。** 長さ、張力、弾く位置、管の端の開と閉、気温、半径、開口端補正、減り方を変えると、前と後の値が、同じ時刻で並びます。倍音の図には、見ていない側の倍音を、枠線だけの棒で重ねます。`♪ 前の音` と `♪ 後の音` で、耳でも比べられます。標準と違う値は、いつも画面に出ていて、1 つずつ戻せます。
- **見せる。** `URL をコピー` で作ったリンクを開くと、同じ弦や管が、同じ時刻の、同じ見え方で出ます。
- **使い方を読む。** 右上の `?` で、使い方の案内が開きます。はじめの手順、画面の見かた、音のことば、何を計算しているかを読めます。開いている間も、音と動きは止まりません。

画面の文は、日本語と英語を切り替えられます。

## 7 つの実験

実験を選ぶと、何を押して、何を見て聴けばよいかが、解説に出ます。図も、その実験に合ったものになります。`実験を初めから` で、いつでも、組み替える前の値と見え方に戻れます。

| 実験 | 見どころ |
|---|---|
| 標準の弦 | 0.65 m・220.0 Hz の弦の、左の端から 23% の所を弾く。三角の形が 2 つの波に分かれ、1 往復で、また三角に戻る。1〜12 倍音が、どれも鳴っている |
| 開管と閉管 | 同じ長さでも、左の端を閉じると 1 オクターブ低くなり、偶数倍音が無くなる。両方の管に開口端補正を入れると、差は 1,173 セントに縮む |
| 弾く位置 | 真ん中を弾くと、偶数倍音が無くなり、柔らかい音になる。端の近く（10%）を弾くと、高い倍音が増えて、明るい音になる |
| うなり | 440.0 Hz と 443.0 Hz の 2 本の弦が、1 秒に 3 回、大きくなったり小さくなったりする |
| 吹き続ける | 開管をたたいた音はすぐに消えるのに、同じ管を吹いた音は、吹いている間、続く。波が往復する間に失われる分を、息が足している |
| 強く吹く（開管） | 管は同じなのに、吹く強さを 100 Pa から 500 Pa にすると、ほぼ 1 オクターブ上の 2 倍音に跳ぶ。1・3・5 倍音は無くなり、2・4・6 倍音が残る |
| 強く吹く（閉管） | 左の端を閉じた管は、強く吹いても 2 倍音には跳べず、ほぼ 1 オクターブと 5 度上の 3 倍音に跳ぶ |

![開管と閉管の実験の画面。左に、倍音の棒。塗った棒は閉管で、奇数倍音は残り、偶数倍音の所には棒が無く、ほぼ 0 と書いてある。白い枠線だけの棒は開管で、偶数倍音にもある。右に、解説と、管の断面、波形、開管の 440.0 Hz と閉管の 220.0 Hz を並べた、前と後の表](docs/images/harmonics-ja.png)

## 本物と違うところ

- 画面の動きと数値と、聴こえる音は、同じ 1 つの計算の結果です。行きの波と帰りの波を進めて、端で返しています。別に作った音は使っていません。
- 弦には硬さが無く、管では波が長さの方向だけに進む、理想の弦と管です。実在の楽器の音を再現したものではありません。
- 弦の重さ、音の減る速さ、管をたたく波の形などは、桁を合わせた**仮の値**です。どれが仮の値かは、画面の `?` の「この計算について」に一覧があります。
- 弦の硬さ、弦の伸び、縦と横の揺れの違い、弾く指の幅は、計算していません。本物の弦では、硬さのために、高い倍音ほど、整数倍より少し高くなります。
- 楽器の胴と、部屋の響きは、計算していません。
- 弦の端や管の開いた端から出ていく音も、全体で同じように減ることにしています。
- 管は、左の端を 1 回たたいて鳴らします。吹き続ける音は、計算していません。
- 1x の速さで動いている間の図は、直近の 1 周期の中の形を、ゆっくり揺れて見えるように並べたもので、実際の速さではありません。弦の揺れと空気の粒の動きは、大きく描いています。何倍かは、図の下に書いてあります。

すべてブラウザーの中で動きます。音も、設定も、サーバーに送りません。言語の選択だけを、ブラウザーに覚えておきます。動作を確かめたのは、macOS の Chrome です。

## 値の出典

| 値 | 出典 |
|---|---|
| 空気の比熱比、気体定数、気圧 | [U.S. Standard Atmosphere, 1976](https://ntrs.nasa.gov/citations/19770009539)（NASA-TM-X-74335）の、乾いた空気の値 |
| 開口端補正 | [Levine と Schwinger（1948）](https://link.aps.org/doi/10.1103/PhysRev.73.383) の理論の値。論文の 0.6133 を、[2026 年の、査読前の論文](https://arxiv.org/abs/2612.01816) の指摘に合わせて、0.6127 に直した |

値の一つ一つと、仮の値の一覧は、[docs/architecture.md](docs/architecture.md) の付録 A.1 にあります。

## ほかの教材

弦の波と音を扱うものは、ほかにもあります。弦を弾いたり、弓でこすったりして、いろいろな音を鳴らしたいときは [Luthier](https://cjros.itch.io/luthier)、弦を弾きながら、倍音をその場で見たいときは [Plucked Strings](https://www.emergentmind.com/visualizations/plucked-strings)、弦の端の留め方を替えて、ゆっくりした動きを見たいときは [Vibration Playground](https://soundscrapers.github.io/VibrationPlayground/string.html) があります。どれも、ブラウザーで動きます。

Acoustic Lens は、演奏を楽しむためのものではありません。聴こえる高さと音色のわけを追うために、弦や管の中の波を少しずつ進めて・戻し、端での返り方を見て、組み替える前と後を耳で比べます。

## 開発

Node.js 22.12 以上（23 と 25 を除く）が要ります。

```sh
npm install
npm run dev        # 開発用の画面
npm run typecheck
npm run lint
npm test
npm run build
```

`src/engine/` の計算は、DOM も Web Audio も使わない TypeScript で、Node.js でも動きます。弦と管は JSON で定めます（[`src/samples/`](src/samples/)）。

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

[MIT](LICENSE)。同梱しているライブラリのライセンスは、サイトに置いてあります（[React](https://rex0220.github.io/acoustic-lens/third-party-licenses.md)、[Tailwind CSS](https://rex0220.github.io/acoustic-lens/tailwindcss-license.txt)）。
