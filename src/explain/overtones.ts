// 倍音の大きさの読み方（UI-05・UI-08、docs/architecture.md 5.8・5.9）。

/** これより小さい倍音は、棒を描かず、「ほぼ 0」とする（dB。いちばん大きい倍音が 0） */
export const SILENT = -50;
export const isSilent = (level: number): boolean => level < SILENT;
