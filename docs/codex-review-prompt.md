# Codex レビュー依頼文

レビューのたびに、「共通の指示」と、その回の節を渡す。読み出し専用で動かす。

```sh
cd ~/Projects/acoustic-lens
codex exec -s read-only -o /tmp/acoustic-lens-（回）.md "docs/codex-review-prompt.md の「共通の指示」と「（その回の節の名前）」に従って、レビューしてください。"
```

| 回 | 対象 | 結果 |
|---|---|---|
| 0A・0B | 設計書 0.2（`e17b9a1`） | 2026-12-26 に済み。裁定は設計書の付録 B.1・B.2 |
| 0R | 設計書 0.3（`83fe23f`）で変えた所 | 2026-12-26 に済み。裁定は付録 B.3 |
| 0C・0D | Phase 0 の実装（`487f194`） | 2026-12-27 に済み。裁定は付録 B.4 |
| 0E | 0C・0D を反映した差分（`487f194..0068244`） | 2026-12-27 に済み。裁定は付録 B.5 |
| 1A・1B | Phase 1 の設計（設計書 0.14 の 5 章、要件 0.6。`2557c18`） | 2026-12-27 に済み。裁定は付録 B.6 |
| 1R | 1A・1B を反映して書き直した所（設計書 0.15、要件 0.7） | 2026-12-27 に済み。裁定は付録 B.7 |
| 1C・1D・1E | Phase 1 の実装の 1〜5（`git diff 3da1181 cd95bc9`。設計書 0.21） | 2026-12-28 に済み。裁定は付録 B.8 |
| 1S | 1C・1D・1E を反映した差分（`git diff cd95bc9 94631f3`。設計書 0.22、要件 0.8） | 2026-12-28 に済み。裁定は付録 B.9 |
| 1F・1G | Phase 1 の実装の 6〜8 と、1S で直した所（`git diff 94631f3 65f8391`。設計書 0.26、要件 0.9） | 2026-12-28 に済み。裁定は付録 B.10 |
| 1bA | Phase 1b の設計（設計書 0.30 の 6 章、要件 0.11。`eabecc4`） | 2026-12-30 に済み。裁定は付録 B.11 |
| 1bB | Phase 1b の実装の 1〜3（`git diff d19b780 331fa8f`。設計書 0.34、要件 0.12） | 2026-12-30 に済み。裁定は付録 B.12 |
| 2A・2B | Phase 2 の設計（`a0193d4`。設計書 0.38 の 7 章・付録 F、要件 0.16） | 2026-12-31 に済み。裁定は付録 B.13 |
| 2C・2D | Phase 2 の実装の 1〜5（`git diff 0cddbb8 08fb7ee`。設計書 0.44、要件 0.18） | 2027-01-01 に済み。裁定は付録 B.14 |
| 3A・3B | Phase 3 の設計（`02ddfb7`。設計書 0.48 の 8 章・付録 G、要件 0.21） | 2027-01-01 に済み。裁定は付録 B.15 |
| 3C・3D | Phase 3 の実装の 1〜5（`git diff 664d88f a3bf551`。設計書 0.54、要件 0.23） | 2027-01-02 に済み。裁定は付録 B.16 |

## 共通の指示

あなたは、波動の数値計算・楽器の音響・音の信号処理・TypeScript に詳しい、厳格なレビュアーです。Claude Code が書いた Acoustic Lens の設計と実装を、書いた人とは独立した目で確かめてください。

Acoustic Lens は、弦と管の中の波を少しずつ進めて・戻して、聴こえる高さと音色がどう決まるかを、目と耳の両方でのぞく、ブラウザーの教材です。

- ファイルを書き換えないでください。読むことと、コマンドで確かめることだけをしてください。一時ファイルも作れないので、自分の計算は `node --input-type=module -e '…'` で動かしてください。
- 主張は、文書の文だけで判断せず、式の導き直し・計算・コードの実行で確かめてください。確かめられなかったことは「未確認」と書いてください。
- 出典の資料を開けないときは、知識と計算で妥当かどうかを見て、「出典は未確認」と書いてください。
- 推測で指摘を水増ししないでください。無ければ「指摘なし」と書いてください。好みの改善は書かないでください。
- 日本語で書いてください。

読むもの:

| 文書 | 中身 |
|---|---|
| `docs/requirements.md` | **要件の正本** |
| `docs/architecture.md` | 設計と判断（`AD-`）、試作の記録（付録 A・D・E・F・G）、レビューの記録（付録 B）、実装の記録（付録 C） |
| `docs/acoustic_lens.md`・`docs/acoustic_lens_claude_code.md` | 企画書と実装仕様書。出発点の文書で、書き換えない |
| `src/`・`tests/` | 製品のコードとテスト。計算は `src/engine/`、音の側は `src/audio/`、解説の中身は `src/explain/`、言葉は `src/text/`、組み替えられる値は `src/share/`、画面は `src/ui/` |
| `prototypes/phase0/`〜`prototypes/phase3/` | 使い捨ての試作 |
| `.github/workflows/ci.yml`・`scripts/`・`tests/urls/` | GitHub での確かめと公開、公開するファイルの確かめ、CPU をまたぐ共有 URL の一覧 |
| `../reactor-lens/` | 姉妹作。Phase 1 の設計は「違うところだけ」を書いているので、`docs/architecture.md` の 5 章と `src/`・`tests/` を、もとの決まりとして読む |

食い違いは、要件 → 設計書 → 企画書・仕様書の順に優先する。

### 必ず見る 4 点

1. **波の向きと、反射の符号**。行きの波が右へ、帰りの波が左へ進むか。固定端・閉じた端・開いた端での返り方が、変位・傾き・音圧・流れのどれで見ても正しいか。仕様書のコードは、ここを誤り、偶数倍音が初めから無かった（要件 A.2）。
2. **高さと倍音**。決め打ちでなく、反射の結果として出るか。消えるはずの倍音が消え、消えないはずの倍音が残ることを、テストで区別できるか。
3. **エネルギーと単位**。残っているエネルギーが増えないか。mm と m、g/m と kg/m、℃ と K、% と比、ミリ秒と秒の換算。
4. **同じ定義と時刻なら、すべての値がビットまで同じになるか**。どの順で時刻を移っても、区間の長さを替えても、戻っても、音の側で 128 個ずつ作っても。

### 前提

- 要件の付録 A の A.1・A.3・A.8〜A.19・A.21〜A.25・A.27・A.28 と、設計書の 3.11・3.12・5.16〜5.19・6.13〜6.15・7.13・8.12 は、オーナーが合意した点。別の案の提案は要らない。ただし、理由に書いた事実や計算が誤っていれば指摘する。
- 教材なので、特定の楽器の音と合うことは求めない（要件 2.2）。設計書 4 章の「計算していないもの」は、承知のうえで省いている。省いたせいで、因果の説明が逆になる・誤解を招くものがあれば指摘する。
- 出典の無い値は、設計書の付録 A.1 に「仮の値」と書いてある。桁や傾向がおかしいものだけ指摘する。
- `prototypes/` の書き方の指摘は要らない。試作の誤りで、設計の判断や付録 A・D・E・F・G の数値が変わるものを指摘する。

### 製品のコードの動かし方

読み出し専用でも、次のコマンドは動く。テストは全部で 1 分ほど。いくつかのレビューを同時に動かすときは、要るファイルだけを名指しする。

```sh
npx tsc --noEmit && npx tsc --noEmit -p src/audio && npx tsc --noEmit -p src/ui && npx tsc --noEmit -p tests && npx oxlint
npx vitest run --configLoader native --project node tests/player.test.ts tests/undecided.test.ts   # 画面の無いもの
npx vitest run --configLoader native --project dom tests/ui/rebuild.test.tsx   # 画面の部品（happy-dom）
cd prototypes/phase1   # hooks.mjs は、拡張子の無い読み込みと JSON を、Node.js だけで読むための決まり
node --import ./hooks.mjs --input-type=module -e '
const { parseInstrument, createRun, stateAt, harmonicsOf } = await import("../../src/engine/index.ts");
const { voicesIn } = await import("../../src/engine/run.ts"); // 中の輪は voicesIn(run)[0].ring
const { SAMPLES } = await import("../../src/samples/index.ts");
const run = createRun(parseInstrument(SAMPLES["string-1"]).instrument);
console.log(run.end, harmonicsOf(stateAt(run, 0).state), voicesIn(run)[0].ring.valueAt(5, 0));'
node --import ./hooks.mjs --input-type=module -e '
const { studio } = await import("../../tests/studio.ts"); // まねた時計と音。pass(ミリ秒) で、描き替えながら進む
const { SAMPLES } = await import("../../src/samples/index.ts");
const { sourceOf } = await import("../../src/ui/model/source.ts");
const { comparisonOf } = await import("../../src/ui/model/compare.ts");
const { explain } = await import("../../src/explain/index.ts");
const { TEXTS } = await import("../../src/text/index.ts");
const { tellStory } = await import("../../src/text/story.ts");
const { player, calls, pass } = studio();
player.open(sourceOf(SAMPLES["closed-pipe-1"]), sourceOf(SAMPLES["open-pipe-1"])); // 後、前
player.begin(); pass(300); player.adjust("length", 0.5, true); player.pause(); player.step(); pass(400);
console.log(calls, player.state.tick, player.motion, comparisonOf(player).changed);
const { source: { definition, run }, state, unit } = player;
console.log(tellStory(explain({ definition, run, state, unit, speed: null }), TEXTS.ja));'
```

ファイルは書けないので、わざと誤らせたコードでテストを動かすことはできない。テストの強さは、同じ確かめを `node` で書き、誤った式を入れて比べる。

### 試作の動かし方

`prototypes/phase0/` で動かす。どれも、1 つずつ動かせば 10 秒以内に終わる。計算の本体は `model.mjs`、48 kHz への変換は `sound.mjs` にある。

| コマンド | 中身 |
|---|---|
| `node check-samples.mjs` | 4 つの実験の倍音、元の形に戻ること、弦の両端、弦の形と 2 つの波（A.2） |
| `node check-pulse.mjs`、`node check-modes.mjs` | 管をたたいた波の返り方、粒の動き、補正、倍音ごとのエネルギーの割合（A.2） |
| `node check-theory.mjs` | 理論との比べ。聴く音から測った高さ・減り方・大きさ（A.3） |
| `node check-range.mjs` | 範囲の端の組み合わせ（A.4） |
| `node check-robust.mjs` | 仮の値を 20% 増減した組み合わせ（A.5） |
| `node check-sound.mjs`、`node check-time.mjs` | 48 kHz への変換、時間（A.6・A.7） |
| `node check-end.mjs` | 開口端補正の係数の計算し直し、管の壁の損失の概算（A.1） |

設計と試作は、次の点が違う。試作に合わせる必要は無い。

- 試作は、定義の検査をせず、はじめから SI 単位の値を受け取る。
- 試作は、目盛り（3.6）、`State` と公開 API（3.7）を持たない。

`prototypes/phase2/`（吹く）は、そのフォルダーで動かす。計算の本体は `breath.mjs`（形を選べる、読みやすいほう）と `fast.mjs`（設計で決めた形を、速く組み直したもの）。`blow.mjs` と `try-*.mjs` は、要件のときの古い形で、設計には使っていない。どれも、1 つずつなら 1 分以内に終わる。

| コマンド | 中身 |
|---|---|
| `node final.mjs table`（`jump`・`odd`・`quiet` も） | 決めた形での値、跳ぶ強さ、短い管の例外、鳴らないものの音の頭（F.1）。後ろに `triangle` などと書くと、別の広がり方になる |
| `node map.mjs open three`、`node lossless.mjs open` | 長さ・減り方・強さと、鳴る倍音の地図（F.1） |
| `node sway.mjs 0`（0〜3） | 仮の値 ±20%（F.1） |
| `node power.mjs`、`node loud.mjs`、`node small.mjs open` | エネルギーの出入り、音の頭、口の流れの小さいもの（F.1） |
| `node coarse.mjs open`、`node spike.mjs`、`node across.mjs`、`node ring-bars.mjs` | 刻みの粗さ、吹き終わりの雑音、途中の輪の倍音（F.2） |
| `node fast.mjs`、`node same.mjs` | 計算の時間、2 つの作り方の値が同じこと（F.3） |
| `node drift.mjs` | 通り抜ける流れ（F.5） |
| `review/` の中の `survey.mjs`（引数は `open`・`closed` と `mid`・`cold`・`hot`）の後に `ana.mjs`・`change.mjs`、ほかに `balance.mjs open`・`points.mjs` など | 設計レビューの後の測り直し（F.7） |

実装の段で足した道具は、`prototypes/phase1` で `node --import ./hooks.mjs ../phase2/（名前）.mjs` と動かす。`stories.mjs`（吹く管の全部の場面の文を並べる）、`guide-facts.mjs`（案内に書く数）、`story-sweep.mjs`（文の前提を 3,960 とおりで調べる。時間がかかる）、`edge.mjs`・`edge-sum.mjs`・`edge-tiny.mjs`・`fade-out.mjs`・`march-time.mjs`（実装レビューの後の測り直し。付録 F.8）。`check-*.mjs`・`shots.mjs`・`remedy-time.mjs` は、本物の Chrome を使うので、読み出し専用では動かない。`unchanged.mjs`・`same-stories.mjs` は、別に取り出した古い版と比べるので、そのままでは動かない。

自分の計算は、`import { blow, pitch, levels, ringAt } from "./breath.mjs"` で始められる。`blow({ left: "open", length: 0.39, decay: 0.5 }, 100, { cells: cellsOf({ length: 0.39 }), exact: true })` が、設計で決めた形になる（`cellsOf` は `fast.mjs`）。

`prototypes/phase3/`（硬い弦）は、そのフォルダーで `node --import ../phase1/hooks.mjs （名前）.mjs` と動かす。設計で決めた形の本体は `voice.mjs`（`valuesOf` が弦の値、`ringOf` が輪、`heardOf` が聴く音、`stiffRun` が、いまのエンジンの `Run` に差し込んだもの）。`stiff.mjs` と、`try-` の付かないものは、要件のときの試作（要件 A.26）。`try-top.mjs` と `try-slow.mjs` は 1 分近く、ほかは 30 秒以内。`photo.mjs`・`bars-photo.mjs` は、本物の Chrome を使うので、読み出し専用では動かない。

| コマンド | 中身 |
|---|---|
| `check.mjs`、`naive.mjs`、`same.mjs`、`facts.mjs`、`table.mjs` | 要件 A.26 の数。別の計算との比べ、いまのエンジンとの比べ、ずれの表 |
| `try-ring.mjs` | 輪と、いまの読み出し（G.2） |
| `try-heard.mjs` | 聴く音。個数によらないこと、時間（G.3） |
| `try-energy.mjs` | エネルギー（G.4） |
| `try-peak.mjs`、`try-loud.mjs`、`try-level.mjs` | 音の頭、前と後の差、大きさの減り方（G.5） |
| `try-height.mjs`、`try-bound.mjs`、`try-top.mjs` | 変位の頭と、揺れの幅（G.6） |
| `try-thick.mjs`、`try-images.mjs` | 太いだけの弦の刻みと雑音（G.7）、断面の傾きの見積もり（G.9） |
| `try-slow.mjs`、`try-story.mjs`、`try-sway.mjs` | 1x の形（G.8）、いまの解説の文（G.9）、仮の値の増減（G.10） |
| `review/` の中の `cost.mjs`・`fast.mjs`・`sound.mjs`・`seam.mjs`・`band.mjs`・`cut.mjs`・`screen.mjs` | 設計レビューの後の測り直し（G.12）。`review` のフォルダーで、`node --import ../../phase1/hooks.mjs （名前）.mjs` と動かす |

実装の段で足した道具のうち、`prototypes/phase1` で `node --import ./hooks.mjs ../phase3/guide-facts.mjs` と動かすもの（案内と README に書く数）は、読み出し専用でも動く。`check-figures.mjs`・`check-screen.mjs`・`check-smooth.mjs`・`check-story.mjs` は本物の Chrome を使い、`unchanged.mjs` は別に取り出した古い版と比べるので、そのままでは動かない。製品の「硬い弦」は、`SAMPLES["stiff-string-1"]`・`SAMPLES["thick-string-1"]`・`SAMPLES["stiff-long-1"]`・`SAMPLES["stiff-short-1"]` で鳴らせる。

自分の計算は、`node --import ../phase1/hooks.mjs --input-type=module -e 'const { valuesOf, stiffRun } = await import("./voice.mjs"); …'` で始められる。`valuesOf({ length: 0.65, tension: 80.65, diameter: 1e-3, decay: 4, at: 23 })` が、実験「硬い弦」の「後」になる。

### 指摘の書き方

指摘ごとに、ID（`0A-01` のように、回の名前と通し番号）・重要度・場所（`ファイル:行`）・問題・根拠（確かめた方法と結果）・直し方の案を書いてください。重要度の高い順に並べ、最後に「確かめたが問題が無かった主な点」と、全体の判定（進んでよい、直せば進んでよい、設計からやり直す）を書いてください。

| 重要度 | 意味 |
|---|---|
| Critical | 誤った計算・状態の破壊・要件の違反になる |
| Major | 設計の穴、文書どうしの矛盾、前提の誤り、テストできない要件 |
| Minor | あいまいな書き方、用語の揺れ、小さな抜け |

## Phase 3 の実装レビュー C・D（済み。硬い弦）

2027-01-02 に、`git diff 664d88f a3bf551`（実装の 1〜5。設計書 0.54、要件 0.23）を対象に行った。指摘の ID は `3C-01`・`3D-01` から。C では、硬い弦の式、輪と時刻、減る速さ、聴く音、音の頭と上限、定義と共有 URL、画面の側の計算、テストの強さなどを、D では、倍音の図、弦の図と波形、計測・値・前と後・組み替え、解説の因果、見どころ、低い窓・狭い窓・大きい字、案内、README と写真、2 つの言語、テストの強さ、文書の 11 点を頼んだ。依頼文の全文は `eb034b8` にある。

## Phase 3 の設計レビュー A・B（済み。硬い弦）

2027-01-01 に、`02ddfb7`（設計書 0.48 の 8 章・付録 G、要件 0.21）を対象に行った。指摘の ID は `3A-01`・`3B-01` から。A では、式の導き直し、輪、減る速さ、聴く音、同じ値になること、輪と音が同じ波であること、エネルギー、音の頭と上限、太いだけの弦の刻み、長い周期、定義と共有 URL、テストの 12 点を、B では、倍音の図、弦の図、波形・計測・値、解説の因果、場面の漏れ、実験と見どころ、組み替え、案内と README、2 つの言語、テスト、進め方、文書の 12 点を頼んだ。依頼文の全文は `02ddfb7` にある。

## Phase 2 の実装レビュー C・D（済み。吹く）

2027-01-01 に、`git diff 0cddbb8 08fb7ee`（実装の 1〜5。設計書 0.44、要件 0.18）を対象に行った。指摘の ID は `2C-01`・`2D-01` から。C では、息の計算、輪と時刻、続いている音の値、読み出し、定義と種類、共有 URL、音、画面の側の計算、テストの強さの 9 点を、D では、息の図、どの時刻の値か、解説の因果、何を変えると鳴るか、操作と組み替え、狭い窓と字、案内、README、2 つの言語、VoiceOver の手順書、テストの強さ、文書の 12 点を頼んだ。依頼文の全文は `ddae32c` にある。

## Phase 2 の設計レビュー A・B（済み。吹く）

2026-12-31 に、`a0193d4`（設計書 0.38 の 7 章・付録 F、要件 0.16）を対象に行った。指摘の ID は `2A-01`・`2B-01` から。A では、息の式、1 往復ずつの進め方、吹き終わりのつなぎ目、続いている音の値、エネルギー、刻みの粗さなど、計算の 12 点を、B では、定義、種類と設定、共有 URL、実験、音、画面、解説、案内、テスト、文書の 12 点を頼んだ。依頼文の全文は `a0193d4` にある。

## Phase 1b の実装レビュー（済み。見どころ）

2026-12-30 に、`git diff d19b780 331fa8f`（設計書 0.34、要件 0.12）を対象に行った。指摘の ID は `1bB-01` から。実験を選ぶ・初めから、見どころ、枠線の棒、壁と印と重なりの字、案内と README、リンクの見出し、VoiceOver の手順書、テストの強さ、44.1 kHz の確かめの手順、文書の 10 点を頼んだ。依頼文の全文は `5730d28` にある。

## Phase 1b の設計レビュー（済み。見どころ）

2026-12-30 に、設計書 0.30 の 6 章と要件 0.11（`eabecc4`）を対象に行った。指摘の ID は `1bA-01` から。壁と印、重ねる棒、重なりの字、見どころの条件と文、実験を選ぶ・初めから、5 章との食い違い、リンクの見出し、44.1 kHz の測り方、テストと進め方、文書の 11 点を頼んだ。依頼文の全文は `eabecc4` にある。

## Phase 1 の実装レビュー F（済み。共有 URL・1S で直した所・公開のしくみ）

2026-12-28 に、`94631f3` から `65f8391` までの差分（実装の 6〜8 と、1S で直した所）を、1F・1G の 2 つに分けて行った。v1.0.0 を公開する前の、最後のレビュー。指摘の ID は `1F-01` から。URL の書き方、壊れた URL、開いた後、アドレスとのつなぎ、コピー、1S で直した所、CPU をまたぐ URL、公開のしくみ、ライセンスの表示、テストの強さの 10 点を頼んだ。2 つに共通の前提も含めて、依頼文の全文は `65f8391` にある。

## Phase 1 の実装レビュー G（済み。使い方の案内・README・文書）

同じ日に、同じ版を対象に行った。指摘の ID は `1G-01` から。案内と README の音響、数、手順、画面の名前、音の注意、断りと出典、ほかの教材、2 つの言語、ダイアログ、文書、テストの強さの 11 点を頼んだ。依頼文の全文は `65f8391` にある。

## Phase 1 の実装の再レビュー（済み。1C・1D・1E の反映の差分）

2026-12-28 に、`cd95bc9` から `94631f3` までの差分を対象に行った。指摘の ID は `1S-01` から。17 件が本当に直ったか、鳴り終わり、開始を待っている間、用意している間、図と時刻、スライダー、倍音 1 つの線、ほぼ同じ高さ、1 秒の波形、数の欄と比べる表、テスト、文書の 12 点を頼んだ。依頼文の全文は `94631f3` にある。

## Phase 1 の実装レビュー C（済み。音の側・再生・組み替え）

2026-12-28 に、実装の 1〜5（`git diff 3da1181 cd95bc9`。設計書 0.21）を、1C・1D・1E の 3 つに分けて行った。指摘の ID は `1C-01` から。音の道筋、上げ下げと倍率、時計と止めた時刻、断られたとき、再生と操作、「前」の決め方と組み替え、React とのつなぎ、足した読み出し、テストの強さの 9 点を頼んだ。3 つに共通の前提も含めて、依頼文の全文は `94631f3` にある。

## Phase 1 の実装レビュー D（済み。図・波形・倍音・計測・解説・2 つの言語）

同じ日に、同じ版を対象に行った。指摘の ID は `1D-01` から。図が計算の結果だけか、1x の間の図、波形、倍音、計測、解説の因果、数の書き方、2 つの言語、重さ、テストの強さの 10 点を頼んだ。依頼文の全文は `94631f3` にある。

## Phase 1 の実装レビュー E（済み。組み替えの欄・前と後・画面の並び・境界・文書）

同じ日に、同じ版を対象に行った。指摘の ID は `1E-01` から。値の読み書き、引き継ぎ、標準と違う値、前と後、表の書き方、操作の部品、並び、境界と依存、テスト、文書の 10 点を頼んだ。依頼文の全文は `94631f3` にある。

## Phase 1 の設計の再レビュー（済み。1A・1B の反映で書き直した所）

2026-12-27 に、設計書 0.15（`2f623fc`）の、`2557c18` からの差分を対象に行った。指摘の ID は `1R-01` から。再生の状態、時計、操作の表、「前」の決め方、共有 URL、解説、足す読み出しと図、テストと手順、記録の 9 点を頼んだ。依頼文の全文は `2f623fc` にある。

## Phase 1 の設計レビュー A（済み。音と、図の計算）

2026-12-27 に、設計書 0.14（`2557c18`）を対象に行った。指摘の ID は `1A-01` から。倍率、音の作り、時計、雑音、足す読み出し、図、波形、比べ方、記録の 9 点を頼んだ。依頼文の全文は `2557c18` にある。

## Phase 1 の設計レビュー B（済み。操作・画面・前と後・URL・テスト）

同じ日に、同じ版を対象に行った。指摘の ID は `1B-01` から。操作の重なり、「前」の決め方、組み替え、比べる表、共有 URL、解説、画面、断る・知らせる、要件とテスト、進め方の 10 点を頼んだ。依頼文の全文は `2557c18` にある。

## Phase 0 の実装の再レビュー（済み。0C・0D の反映の差分）

2026-12-27 に、`git diff 487f194 0068244` を対象に行った。指摘の ID は `0E-01` から。依頼文の全文は `0068244` にある。

## Phase 0 の実装レビュー C（済み。計算）

2026-12-27 に、`487f194` を対象に行った。指摘の ID は `0C-01` から。依頼文の全文は `0068244` にある。

## Phase 0 の実装レビュー D（済み。定義・目盛り・API・実験・テスト）

同じ日に、同じ版を対象に行った。指摘の ID は `0D-01` から。依頼文の全文は `0068244` にある。

## Phase 0 の設計の再レビュー（済み。0.3 版で変えた所）

2026-12-26 に、設計書 0.3（`83fe23f`）を対象に行った。指摘の ID は `0R-01` から。一様な損失の式、直に求める方法、たたいている間、粒の動き、倍音、聴く音、検査の表、API とテスト、付録 B の裁定、捨てたものの 10 点を頼んだ。依頼文の全文は `83fe23f` にある。

## Phase 0 の設計レビュー A（済み。物理と数値計算）

2026-12-26 に、設計書 0.2（`e17b9a1`）を対象に行った。指摘の ID は `0A-01` から。波と反射、損失、エネルギー、変位と粒の動き、聴く音、倍音の測り方、実験と合否、値と出典、見通しの 9 点を頼んだ。依頼文の全文は `e17b9a1` にある。

## Phase 0 の設計レビュー B（済み。要件・定義・API・テスト）

同じ日に、同じ版を対象に行った。指摘の ID は `0B-01` から。要件どうしの矛盾、定義の JSON、時刻と目盛り、変わらないことの約束、公開 API、テスト、時間と大きさ、音の側の 8 点を頼んだ。依頼文の全文は `e17b9a1` にある。
