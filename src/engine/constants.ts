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

/** 1 秒の刻みの数の目安。長さの分け方 N は、`CELL_MULTIPLE × round(τ × TARGET_RATE / CELL_MULTIPLE)` を、下の範囲に収める（AD-02） */
export const TARGET_RATE = 96_000;
/** N を 8 の倍数にして、`Step` の「1/8」を刻みちょうどにする（STP-02） */
export const CELL_MULTIPLE = 8;
export const MIN_CELLS = 96;
export const MAX_CELLS = 512;

/** 「減らない」ときの、鳴り終わりの時刻（秒）（DEF-07） */
export const ENDLESS_SECONDS = 10;
