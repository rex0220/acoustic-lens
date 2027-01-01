// 単位の換算（ENG-06）。計算の中は SI 単位（m、s、kg、N、Pa、J）で持つ。
// 換算は、定義を読む所（definition/compile.ts）と、画面へ出す所だけで行う。

/** 0 ℃ は何 K か */
const ZERO_CELSIUS = 273.15;
export const toKelvin = (celsius: number): number => celsius + ZERO_CELSIUS;

// 割り算にする。`0.986 * 0.001` は 0.000986 からわずかにずれるが、`0.986 / 1000` はずれない
export const fromMillimeters = (millimeters: number): number => millimeters / 1000;
export const fromGramsPerMeter = (gramsPerMeter: number): number => gramsPerMeter / 1000;
export const fromGigapascals = (gigapascals: number): number => gigapascals * 1e9;
export const fromMilliseconds = (milliseconds: number): number => milliseconds / 1000;
export const fromPercent = (percent: number): number => percent / 100;

/** 高さの比をセントにする。1 オクターブ（2 倍）が 1200 セント */
export const toCents = (ratio: number): number => 1200 * Math.log2(ratio);
/** 大きさの比を dB にする。10 倍が 20 dB。0 なら負の無限大になるので、呼ぶ側で下限を決める */
export const toDecibels = (ratio: number): number => 20 * Math.log10(ratio);
