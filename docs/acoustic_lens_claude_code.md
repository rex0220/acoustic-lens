# Acoustic Lens — Claude Code 実装仕様書（MVP / Phase 1〜3）

## 1. プロジェクト概要・実装方針

- **プロジェクト名:** Acoustic Lens（アコースティック・レンズ）
- **コンセプト:** 管楽器・弦楽器の定常波・倍音構成・音色変化を1画面でリアルタイムに「見て・聴いて」実験できる、ブラウザ完結型インタラクティブ音響シミュレーター。
- **技術的コア設計:**
  - **単一物理モデルの共有:** 1次元デジタル導波管（1D Digital Waveguide：右進行波 $y^+$ と左進行波 $y^-$ の遅延線＋境界反射フィルタ）をコアアルゴリズムとして採用する。
  - **実時間モード（1x）:** `AudioWorkletProcessor` 上で 48kHz 音声合成を行いつつ、約 60fps 間隔で空間スナップショットをメインスレッドへ送信して SVG と FFT を描画する。
  - **スロー観察モード（1/200x 〜 1/1000x）:** 音声出力をフェードアウト（ミュート）し、メインスレッド側の純粋 TypeScript ソルバーで同一の導波管ステップを微小サンプル単位で進め、イミュータブルなスナップショット履歴（`Step ▶` / `◀ Step Back`）を構築する。
- **UI/UX 設計方針:**
  - `Engine Lens` と統一されたダークテーマ・1画面完結レイアウト（スクロール不要な高密度・高視認性UI）。
  - 日英バイリンガル対応（`JA` / `EN` 切替）および URL クエリによる状態共有の実装。

---

## 2. 推奨技術スタック・ディレクトリ構成

- **フレームワーク:** React + TypeScript + Vite
- **音響エンジン:** Web Audio API (`AudioContext` + `AudioWorkletNode`)
- **描画:** SVG（共鳴体断面図・疎密粒子・位相ロック波形・倍音スペクトルバー）
- **スタイリング:** CSS Modules または Tailwind CSS（ダークテーマ基調）

```text
src/
├── audio/
│   ├── waveguideEngine.ts     # AudioContext / AudioWorklet 管理・パラメータ同期・フォールバック制御
│   └── waveguideProcessor.ts  # AudioWorkletProcessor（48kHz 1Dデジタル導波管＋空間スナップショット送信）
├── physics/
│   ├── types.ts               # 境界条件・物理パラメータ・スナップショット・プリセット型定義
│   ├── constants.ts           # 標準定数（音速 343m/s、弦張力、プリセット定義）
│   ├── waveguideStepper.ts    # メインスレッド用純粋関数ステップ更新（スロー観察・コマ送り・巻き戻し用）
│   ├── spectrum.ts            # 空間分布・時間波形からの倍音解析（DFT/FFT・スペクトル重心・音名換算）
│   └── narrator.ts            # 現在の境界条件・倍音変化から日英のリアルタイム解説文を生成
├── components/
│   ├── TopControlBar.tsx      # プリセット、Audio ON/Mute、Pluck/Blow、時間倍率、履歴スライダー、操作スライダー
│   ├── ResonatorDiagram.tsx   # 左側：共鳴体断面図 SVG（弦定常波 / 管内空気粒子疎密・音圧分布 / 節・腹マーカー）
│   ├── WaveSpectrumCharts.tsx # 右上：位相ロック音圧波形＆倍音スペクトルバー（f1〜12f1）
│   ├── MetricsPanel.tsx       # 右下：主要6メーター＆詳細タブ（値 / 組み替え / 前と後 / URL・音階）
│   └── HelpModal.tsx          # 物理モデル（進行波反射・開管閉管の境界条件）と操作説明モーダル
├── utils/
│   └── urlState.ts            # パラメータの URL クエリエンコード/デコード
└── App.tsx
```

---

## 3. 画面構成・UI 仕様（1画面完結レイアウト）

### 3.1 上部：コントロール＆実験バー
- **プリセット選択:** `基音と倍音（標準弦）` / `両端開管 vs 一端閉管` / `撥弦位置と倍音欠落` / `オーバートーン（倍音吹き）` / `うなり（2弦の微差）` / `非調和性（ピアノ剛性弦）`
- **ユーティリティ:** `[URL をコピー]` / `[JA]` `[EN]` / `[?]`
- **音響・時間操作:**
  - `[🔊 Audio ON / Mute]` ＋ マスター音量スライダー（`0%` 〜 `100%`、初期はブラウザ自動再生ポリシー準拠のためユーザー操作で起動）
  - `[Pluck / Blow（発音）]` / `[⏸ Pause]` / `[◀ Step Back]` / `[Step ▶]` / `[Reset]`
  - **速度切替:** `[1x（実時間）]` / `[1/200x（波動観察）]` / `[1/1000x（節・腹観察）]`
  - **直前へジャンプ:** `[発音開始]` / `[定常波成立]` / `[減衰完了]` と履歴スライダー
- **操作スライダー:**
  - `管長 / 弦長 L`: `0.20 m` 〜 `1.50 m`（デフォルト `0.65 m`）
  - `音速 / 波速 c`: `150 m/s` 〜 `500 m/s`（弦張力換算または気温 `-10℃` 〜 `40℃` 連動）
  - `励起位置 x0`: `0.05`（`5%`：端寄り）〜 `0.50`（`50%`：中央）、デフォルト `0.20`
  - `減衰率（損失）`: `0.985` 〜 `0.9995`（デフォルト `0.996`）

### 3.2 左側：共鳴体断面図（SVG メインビジュアル）
- **状況解説ナレーション（断面図上部）:** 現在の境界条件・基本周波数・倍音欠落理由をリアルタイム表示。
- **モード別描画仕様:**
  1. **`string`（弦：両端固定 $R_L = -1, R_R = -1$）:**
     - 空間グリッド $i = 0 \dots N$ の瞬時変位 $y(x_i) = y^+[i] + y^-[i]$ を滑らかな SVG `<path>` で描画。
     - オプションで第1〜第5倍音成分の定常波包絡線を薄い破線で重ね描き。
     - 変位が常にゼロになる「節（Node）」と振幅最大の「腹（Anti-node）」にマーカー表示。
  2. **`open-pipe`（両端開管 $R_L = -1, R_R = -1$） / `closed-pipe`（一端閉管 $R_L = +1, R_R = -1$）:**
     - 管壁の描画（閉端は厚い壁で封鎖、開端は開放表示）。
     - **音圧分布グラデーション:** 局所音圧 $p(x_i) = p^+[i] + p^-[i]$ を管内部の矩形ストリップ群として描画（正圧＝赤系、負圧＝青系、ゼロ＝無色）。
     - **空気粒子の縦波（疎密波）アニメーション:** 管内に配置した約 120 個の粒子ドットを、粒子速度（進行波の差 $u(x_i) \propto p^+[i] - p^-[i]$ の時間積分変位）に応じて左右に振動させ、疎密が視覚的に分かるように描画。

### 3.3 右側上段：リアルタイム波形＆倍音スペクトル
- **合成音圧波形（オシロスコープ）:**
  - 聴取点 $x_{\text{mic}}$ における最新 2〜3 基本周期分の時間波形を表示。ゼロクロス点トリガーによる位相ロックを行い、定常状態では波形形状が静止して観察できるようにする。
- **倍音スペクトルバー:**
  - 基本周波数 $f_1$ の整数倍（$1f_1, 2f_1, \dots, 12f_1$）における振幅スペクトル（相対 dB 表示、`-60 dB` 〜 `0 dB`）。
  - 閉管時の偶数倍音（$2f_1, 4f_1, 6f_1\dots$）消滅や、励起位置 $x_0 = 0.50$ での偶数倍音ノッチが視覚的に明瞭に確認できること。

### 3.4 右側下段：数値パネル＆分析タブ
- **主要メーター（6項目グリッド）:**
  1. `基本周波数 f1` (`Hz`)
  2. `音名・セント偏差` (`例: A3 +0¢`)
  3. `波速 c` (`m/s`)
  4. `基本波長 λ1` (`m` — 弦・開管では $2L$、一端閉管では $4L$)
  5. `スペクトル重心` (`Hz` — 音色の明るさ指標)
  6. `全波動エネルギー` (`mJ` — 運動＋ポテンシャルエネルギー総和)
- **詳細タブ（4種）:**
  1. **`値`（モード別エネルギー内訳）:** 第1〜第8固有振動モードのエネルギー構成比（%）および理論周波数一覧。
  2. **`組み替え`:** 境界条件（`弦：両端固定` / `開管：両端開放` / `閉管：一端閉鎖`）、励起方式（`撥弦・単発パルス` / `持続励起（吹き続け）`）、非調和性（分散フィルタ強度）の切替。
  3. **`前と後`:** 境界条件や励起位置を変更する前（基準スナップショット）と現在の倍音スペクトル・周波数・波長の差分比較テーブル。
  4. **`URL / 音階`:** 現在のパラメータの URL コピー、および PC キーボード（`A W S E D F T G Y H U J K` の 1 オクターブ）を押下して管長/弦長 $L$ を自動変更しながら発音する簡易演奏パネル。

---

## 4. 物理モデル数式仕様（1D デジタル導波管）

### 4.1 境界条件と基本周波数の関係

空間サンプル数 $N = \text{round}\!\left(\frac{f_s L}{c}\right)$（$f_s = 48000\,\text{Hz}$）とする。

| モード | 左端反射係数 $R_L$ | 右端反射係数 $R_R$ | 基本波長 $\lambda_1$ | 基本周波数 $f_1$ | 含まれる倍音 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **弦（両端固定）** | `-1.0` | `-1.0` | $2L$ | $\frac{c}{2L}$ | 全倍音（$1, 2, 3, 4\dots$） |
| **両端開管** | `-1.0` | `-1.0` | $2L$ | $\frac{c}{2L}$ | 全倍音（$1, 2, 3, 4\dots$） |
| **一端閉管（左閉・右開）** | `+1.0` | `-1.0` | $4L$ | $\frac{c}{4L}$ | **奇数倍音のみ**（$1, 3, 5, 7\dots$） |

### 4.2 1サンプル更新アルゴリズム（純粋関数＆AudioWorklet共通）

遅延線配列 `right[0..N-1]`（右向き進行波 $y^+$）と `left[0..N-1]`（左向き進行波 $y^-$）をリングバッファポインタ `ptr` で進める：

1. **現在位置の読み出しと合成出力:**
   $$y_{\text{out}} = y^+[\text{ptr}] + y^-[\text{ptr}]$$
2. **右端反射＋周波数依存ローパス損失（高次倍音の自然減衰）:**
   $$r_{\text{raw}} = R_R \cdot g \cdot y^+[\text{ptr}], \qquad s_{\text{lp}} \leftarrow s_{\text{lp}} + \alpha_{\text{lp}} (r_{\text{raw}} - s_{\text{lp}})$$
3. **左端反射:**
   $$l_{\text{ref}} = R_L \cdot g \cdot y^-[\text{ptr}]$$
4. **遅延線への書き戻しとポインタ進行:**
   $$y^+[\text{ptr}] \leftarrow l_{\text{ref}}, \qquad y^-[\text{ptr}] \leftarrow s_{\text{lp}}, \qquad \text{ptr} \leftarrow (\text{ptr} + 1) \bmod N$$

### 4.3 励起（Pluck / Blow）モデル

- **撥弦（Pluck：単発三角波変位）:**
  励起位置 $x_0 \in [0.05, 0.50]$ に対応するインデックス $k_0 = \lfloor x_0 N \rfloor$ を頂点とする高さ $A$ の三角波分布 $d(i)$ を生成し、$y^+[i] \mathrel{+}= 0.5\,d(i)$、$y^-[i] \mathrel{+}= 0.5\,d(i)$ として注入する（初期速度ゼロ・初期変位ありの厳密解）。
- **持続励起（Blow：管楽器のリード・エッジ駆動）:**
  非線形飽和関数 $\tanh(\cdot)$ を用いた簡易圧力帰還を左端入力に毎サンプル微小加算することで、管長に応じた固有周波数で自励発振（定常波の維持）を再現する。

---

## 5. TypeScript コア実装コード

### 5.1 共通物理ステッパー（`src/physics/waveguideStepper.ts`）

スロー観察モード（`1/200x` / `1/1000x`）およびコマ送り（`Step ▶`）・巻き戻し（スナップショット復元）で使用する純粋関数実装。

```ts
export type BoundaryMode = 'string' | 'open-pipe' | 'closed-pipe';
export type ExcitationMode = 'pluck' | 'blow';

export interface AcousticParams {
  sampleRate: number;      // 48000 Hz
  length: number;          // 管長・弦長 L [m] (0.20 ~ 1.50)
  waveSpeed: number;       // 波速 c [m/s] (デフォルト 343.0)
  boundary: BoundaryMode;  // 境界条件
  excitation: ExcitationMode;
  pluckPos: number;        // 励起位置 x0 (0.05 ~ 0.50)
  damping: number;         // ループ減衰率 g (0.985 ~ 0.9995)
  lowpass: number;         // 高域減衰係数 alpha (0.05 ~ 0.80)
  blowPressure: number;    // 持続励起強度 (0.0 ~ 1.0)
}

export interface WaveguideSnapshot {
  sampleIndex: number;     // 累計サンプル数
  time: number;            // 経過時間 [s]
  N: number;               // 空間分割数（遅延線長）
  ptr: number;             // リングバッファ現在位置
  right: Float32Array;     // 右向き進行波 y+
  left: Float32Array;      // 左向き進行波 y-
  lpState: number;         // ローパスフィルタ内部状態
  particleDisp: Float32Array; // 管内空気粒子の累積変位（疎密表示用）
  micHistory: Float32Array;   // オシロスコープ用直近サンプル履歴
}

export function getReflectionCoeffs(mode: BoundaryMode): { rLeft: number; rRight: number } {
  switch (mode) {
    case 'string':
      return { rLeft: -1.0, rRight: -1.0 };
    case 'open-pipe':
      return { rLeft: -1.0, rRight: -1.0 };
    case 'closed-pipe':
      return { rLeft: +1.0, rRight: -1.0 };
  }
}

export function computeFundamentalHz(p: AcousticParams): number {
  const divisor = p.boundary === 'closed-pipe' ? 4.0 : 2.0;
  return p.waveSpeed / (divisor * p.length);
}

export function createWaveguideSnapshot(p: AcousticParams): WaveguideSnapshot {
  const N = Math.max(16, Math.min(2048, Math.round((p.sampleRate * p.length) / p.waveSpeed)));
  return {
    sampleIndex: 0,
    time: 0,
    N,
    ptr: 0,
    right: new Float32Array(N),
    left: new Float32Array(N),
    lpState: 0,
    particleDisp: new Float32Array(N),
    micHistory: new Float32Array(512),
  };
}

/** 撥弦（単発三角波変位）をイミュータブルに注入 */
export function triggerPluck(
  snap: WaveguideSnapshot,
  pluckPos: number,
  amplitude = 0.8
): WaveguideSnapshot {
  const { N, ptr } = snap;
  const right = new Float32Array(snap.right);
  const left = new Float32Array(snap.left);
  const k0 = Math.max(1, Math.min(N - 2, Math.floor(pluckPos * N)));

  for (let x = 0; x < N; x++) {
    const bufIdx = (ptr + x) % N;
    const shape = x <= k0 ? x / k0 : (N - x) / (N - k0);
    right[bufIdx] += 0.5 * amplitude * shape;
    left[bufIdx] += 0.5 * amplitude * shape;
  }

  return { ...snap, right, left };
}

/** 1D デジタル導波管を sampleSteps サンプル分だけ進める（スロー観察・コマ送り用） */
export function stepWaveguide(
  prev: WaveguideSnapshot,
  p: AcousticParams,
  sampleSteps: number
): WaveguideSnapshot {
  const { N } = prev;
  const right = new Float32Array(prev.right);
  const left = new Float32Array(prev.left);
  const particleDisp = new Float32Array(prev.particleDisp);
  const micHistory = new Float32Array(prev.micHistory);

  let { ptr, lpState, sampleIndex } = prev;
  const { rLeft, rRight } = getReflectionCoeffs(p.boundary);
  const micOffset = Math.floor(N * 0.72); // 聴取点（非対称位置で全倍音を拾う）

  for (let s = 0; s < sampleSteps; s++) {
    const rOut = right[ptr];
    const lOut = left[ptr];

    // 右端反射 ＋ 1次ローパス減衰
    const rawRefR = rRight * p.damping * rOut;
    lpState = lpState + p.lowpass * (rawRefR - lpState);

    // 左端反射 ＋ 持続励起（吹き続けモード時）
    let refL = rLeft * p.damping * lOut;
    if (p.excitation === 'blow' && p.blowPressure > 0) {
      const reedDrive = p.blowPressure * 0.04 * Math.tanh(2.5 * (p.blowPressure - lOut));
      refL += reedDrive;
    }

    right[ptr] = refL;
    left[ptr] = lpState;
    ptr = (ptr + 1) % N;
    sampleIndex++;

    // 聴取点サンプルを履歴バッファへシフト格納
    const micIdx = (ptr + micOffset) % N;
    const micSample = right[micIdx] + left[micIdx];
    micHistory.copyWithin(0, 1);
    micHistory[micHistory.length - 1] = micSample;
  }

  // 空気粒子変位（疎密可視化用）：体積速度 u(x) = y+(x) - y-(x) の空間積分近似
  for (let x = 0; x < N; x++) {
    const idx = (ptr + x) % N;
    const velocity = right[idx] - left[idx];
    particleDisp[x] = particleDisp[x] * 0.92 + velocity * 0.35;
  }

  return {
    sampleIndex,
    time: sampleIndex / p.sampleRate,
    N,
    ptr,
    right,
    left,
    lpState,
    particleDisp,
    micHistory,
  };
}

/** 空間座標 x = 0 .. N-1 の瞬時合成変位（または音圧）配列を取得 */
export function extractSpatialField(snap: WaveguideSnapshot): Float32Array {
  const { N, ptr, right, left } = snap;
  const field = new Float32Array(N);
  for (let x = 0; x < N; x++) {
    const idx = (ptr + x) % N;
    field[x] = right[idx] + left[idx];
  }
  return field;
}
```

### 5.2 AudioWorklet プロセッサ（`src/audio/waveguideProcessor.ts`）

```ts
// AudioWorkletGlobalScope 上で動作する 48kHz リアルタイム合成プロセッサ
class AcousticWaveguideProcessor extends AudioWorkletProcessor {
  private right = new Float32Array(2048);
  private left = new Float32Array(2048);
  private N = 109;
  private ptr = 0;
  private lpState = 0;

  private rLeft = -1.0;
  private rRight = -1.0;
  private damping = 0.996;
  private lowpass = 0.25;
  private excitation: 'pluck' | 'blow' = 'pluck';
  private blowPressure = 0.0;
  private frameCounter = 0;

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent) => {
      const msg = event.data;
      if (msg.type === 'params') {
        const nextN = Math.max(16, Math.min(2048, Math.round(msg.N)));
        if (nextN !== this.N) {
          this.N = nextN;
          this.ptr = this.ptr % this.N;
        }
        this.rLeft = msg.rLeft;
        this.rRight = msg.rRight;
        this.damping = msg.damping;
        this.lowpass = msg.lowpass;
        this.excitation = msg.excitation;
        this.blowPressure = msg.blowPressure;
      } else if (msg.type === 'pluck') {
        const k0 = Math.max(1, Math.min(this.N - 2, Math.floor(msg.pluckPos * this.N)));
        const amp = msg.amplitude ?? 0.8;
        for (let x = 0; x < this.N; x++) {
          const idx = (this.ptr + x) % this.N;
          const shape = x <= k0 ? x / k0 : (this.N - x) / (this.N - k0);
          this.right[idx] += 0.5 * amp * shape;
          this.left[idx] += 0.5 * amp * shape;
        }
      } else if (msg.type === 'clear') {
        this.right.fill(0);
        this.left.fill(0);
        this.lpState = 0;
      }
    };
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const output = outputs[0]?.[0];
    if (!output) return true;

    const N = this.N;
    const micOffset = Math.floor(N * 0.72);

    for (let i = 0; i < output.length; i++) {
      const rOut = this.right[this.ptr];
      const lOut = this.left[this.ptr];

      const rawRefR = this.rRight * this.damping * rOut;
      this.lpState = this.lpState + this.lowpass * (rawRefR - this.lpState);

      let refL = this.rLeft * this.damping * lOut;
      if (this.excitation === 'blow' && this.blowPressure > 0) {
        refL += this.blowPressure * 0.04 * Math.tanh(2.5 * (this.blowPressure - lOut));
      }

      this.right[this.ptr] = refL;
      this.left[this.ptr] = this.lpState;
      this.ptr = (this.ptr + 1) % N;

      const micIdx = (this.ptr + micOffset) % N;
      const sample = this.right[micIdx] + this.left[micIdx];
      // 安全リミッタ（過大音量防止）
      output[i] = Math.max(-0.95, Math.min(0.95, sample));
    }

    // 約 60fps（48000 / 128 / 6 ≈ 62.5Hz）ごとに空間分布スナップショットをUIへ送信
    this.frameCounter++;
    if (this.frameCounter >= 6) {
      this.frameCounter = 0;
      const spatial = new Float32Array(N);
      const velocity = new Float32Array(N);
      for (let x = 0; x < N; x++) {
        const idx = (this.ptr + x) % N;
        spatial[x] = this.right[idx] + this.left[idx];
        velocity[x] = this.right[idx] - this.left[idx];
      }
      this.port.postMessage({ type: 'visual', spatial, velocity });
    }

    return true;
  }
}

registerProcessor('acoustic-waveguide-processor', AcousticWaveguideProcessor);
```

---

## 6. 開発ロードマップと受け入れ基準（Acceptance Criteria）

### Phase 1（MVP：1Dデジタル導波管エンジン＋基本可視化）
- [ ] `Audio ON` 押下後に `Pluck / Blow` を実行すると、管長・弦長 $L$ と波速 $c$ に一致した音程の音が遅延なく鳴ること。
- [ ] 同じ長さ $L$ のまま `両端開管` から `一端閉管` に切り替えると、基本周波数 $f_1$ が半分（1オクターブ下）になり、スペクトル表示から偶数倍音（$2f_1, 4f_1, 6f_1$）が消えること。
- [ ] 撥弦位置 `pluckPos` を `0.50`（中央）に設定すると、第2・第4・第6倍音が消失して丸い音色になること。
- [ ] 速度を `1/200x` または `Step ▶` に切り替えると音が自動ミュートされ、進行波が端で反射して定常波を形成する過程をコマ送り・履歴スライダーで往復観察できること。

### Phase 2（実験プリセット・比較タブ・キーボード演奏）
- [ ] 6種類の実験プリセット（2弦のうなり、非調和性含む）がドロップダウンから即座に再現できること。
- [ ] `前と後` タブで境界条件や励起位置変更前後の周波数・波長・倍音構成比（dB）が差分比較できること。
- [ ] PC キーボード（`A`〜`K`）でのリアルタイム音階演奏と URL クエリによる状態共有が機能すること。

### Phase 3（指穴インタラクション・円錐管・バイリンガル対応）
- [ ] 管断面図上の指穴（音孔）をクリック開閉すると実効管長が変化し、音程と定常波の節位置がリアルタイム連動すること。
- [ ] `JA` / `EN` 言語切替でナレーション・UIラベル・ヘルプモーダルがすべて切り替わること。