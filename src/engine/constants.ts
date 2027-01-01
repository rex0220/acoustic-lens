// 定義に書かない定数（設計書 3.3、付録 A.1）。値は SI 単位。

/**
 * 乾いた空気の比熱比と気体定数（J/(kg·K)）。管の中の音の速さ `√(γ·R·T)` に使う。
 * U.S. Standard Atmosphere, 1976（NASA-TM-X-74335）の値。気体定数は、R* 8314.32 ÷ M₀ 28.9644（設計書 付録 A.1）。
 */
export const AIR_HEAT_RATIO = 1.4;
export const AIR_GAS_CONSTANT = 287.053;
/** 標準の大気圧（Pa）。出典は上と同じ */
const ATMOSPHERE = 101_325;
/** 空気の硬さ `γp₀`（Pa）。音圧を、これで割ると、空気の縮みになる。気温で変えない（設計書 3.3） */
export const AIR_STIFFNESS = AIR_HEAT_RATIO * ATMOSPHERE;

/**
 * 開口端補正（PHY-11）。開いた端 1 つにつき、管の半径のこの倍だけ、計算する長さを伸ばす。つばの無い管の、低い音での値。
 * Levine と Schwinger（1948、Phys. Rev. 73, 383）の式。発表された 0.6133 でなく、計算し直した値を使う（arXiv:2612.01816、設計書 付録 A.1）。
 */
export const END_CORRECTION = 0.6127;

/** 標準の弦の太さ（m）と線密度（kg/m）。太さを書いた弦の線密度は、太さの 2 乗に比例させる（DEF-02、設計書 8.3） */
export const STRING_DIAMETER = 0.0004;
export const STRING_DENSITY = 0.000986;

/** 音の標本の数（1 秒あたり） */
export const SAMPLE_RATE = 48_000;
/** 太さを書いた弦の聴く音に足す倍音の、高さの上限（Hz、AD-32） */
export const HEARD_LIMIT = 20_000;

/** 1 秒の刻みの数の目安。長さの分け方 N は、`CELL_MULTIPLE × round(τ × TARGET_RATE / CELL_MULTIPLE)` を、下の範囲に収める（AD-02） */
export const TARGET_RATE = 96_000;
/** N を 8 の倍数にして、`Step` の「1/8」を刻みちょうどにする（STP-02） */
export const CELL_MULTIPLE = 8;
export const MIN_CELLS = 96;
export const MAX_CELLS = 512;

/** 吹く管の、1 秒の刻みの数の目安と、N の範囲（AD-28）。2 秒ぶんを、鳴り始めから順に計算するので、たたく管より粗くする */
export const BLOWN_RATE = 72_000;
export const MIN_BLOWN_CELLS = 64;
export const MAX_BLOWN_CELLS = 256;

/**
 * 息の式の定数（設計書 7.3）。名前の無い数の比で、単位は無い。
 * Terrien ほか（arXiv:1403.7487）の (1) 式と、Auvray ほか（arXiv:1601.05545）の値。実物の笛に合わせたものではなく、仮の値として使う。
 */
export const JET = {
  /** 流れの幅 b は、息の厚さのこの倍 */
  spread: 2 / 5,
  /** 息に乗って進む間に、揺れが育つ割合。長さ ÷ 息の厚さに掛ける */
  growth: 0.3,
  /** 揺れが進む速さは、息の速さのこの倍 */
  travel: 0.4,
  /** 口を通る流れが、渦になる前に細くなる割合 */
  narrowing: 0.6,
} as const;
/** 息の効き目を、0 と 1 の間でなめらかにつなぐ時間（秒）。吹き始めと、吹き終わりの前。仮の値で、出典は無い */
export const BREATH_FADE = 0.02;

/** 「減らない」ときの、鳴り終わりの時刻（秒）（DEF-07） */
export const ENDLESS_SECONDS = 10;
