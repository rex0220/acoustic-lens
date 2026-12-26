// テストで使う定義。どれも JSON のとおりの、書き換えてよい新しい値を返す。
export type Json = Record<string, unknown>;

/** 標準の弦と管（設計書 3.2 の例） */
export const string = (changes: Json = {}): Json => ({
  type: 'string', length: 0.65, tension: 80.65, density: 0.986, decay: 4, damping: 0.06, pluck: { at: 23, height: 3 }, ...changes,
});
export const pipe = (changes: Json = {}): Json => ({
  type: 'pipe', length: 0.39, left: 'open', temperature: 20, radius: 10, endCorrection: false, decay: 0.5, damping: 0.1, tap: { duration: 0.5, pressure: 100 }, ...changes,
});
export const instrument = (bodies: unknown, changes: Json = {}): Json => ({ format: 'acoustic-lens-instrument', version: 1, name: '標準の弦', bodies, ...changes });

/** 項目を 1 つ除いた写し */
export const without = (json: Json, key: string): Json => Object.fromEntries(Object.entries(json).filter(([name]) => name !== key));
