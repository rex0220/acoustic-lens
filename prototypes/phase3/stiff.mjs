// 硬い弦の使い捨ての試作（要件 付録 A.25・A.26）。製品のコードではない。
// 両端が「動かないが、傾ける」硬い弦では、ちょうど sin(nπx/L) が 1 つずつの揺れ方になり、高さは n·f0·√(1 + B·n²)。
// 行きの波と帰りの波は、製品と同じ「傾きの輪」（2N マス。0〜N−1 が行き、N〜2N−1 が帰り）を、倍音ごとに、それぞれの速さで回して求める。
// 時刻 t の輪は、鳴り始めから 1 回で求まる。順に進めた記録は要らない。

/** 鋼のヤング率（Pa）。直径 0.4 mm で 0.986 g/m になる重さを、太さの 2 乗で増やす */
export const YOUNG = 2.07e11, DENSITY = 0.986e-3, THIN = 0.4e-3;

/** 弦の値。length m、tension N、diameter m、decay 秒（null は減らない）、at は左からの割合、height m */
export function stringOf({ length = 0.65, tension = 80.65, diameter = THIN, isStiff = true, decay = 4, damping = 0.06, at = 0.23, height = 3e-3, young = YOUNG, density = DENSITY * (diameter / THIN) ** 2 } = {}) {
  const speed = Math.sqrt(tension / density), ideal = speed / (2 * length);
  const bend = isStiff ? (young * Math.PI * diameter ** 4) / 64 : 0; // 曲げにくさ EI
  const B = (Math.PI ** 2 * bend) / (tension * length ** 2);
  const frequency = (n) => n * ideal * Math.sqrt(1 + B * n * n);
  const sigma = decay === null ? 0 : Math.log(1000) / decay;
  /** n 倍音の減る速さ。製品と同じ: 1 倍音は指定の秒数で 60 dB、ほかは 1 + r(n² − 1) 倍に近い */
  const loss = (n) => sigma * (1 + damping * (n * n - 1));
  return { length, tension, diameter, density, speed, ideal, bend, B, frequency, loss, at, height, decay };
}

/** 20 kHz（か limit Hz）までの倍音の数 */
export const countTo = (s, limit = 20_000, most = 4000) => { let n = 0; while (n < most && s.frequency(n + 1) < limit) n += 1; return n; };

/** 引っぱって離す前の形の、倍音ごとの大きさ（変位、m）。1 点を押さえて引いた、つり合いの形: 三角の大きさ ÷ (1 + B·n²)。引いた点の高さが height になるようにそろえる */
export function startOf(s, count) {
  const shape = Float64Array.from({ length: count + 1 }, (_, n) => (n === 0 ? 0 : Math.sin(n * Math.PI * s.at) / (n * n * (1 + s.B * n * n))));
  // 引いた点の高さ。足りない分（count より上）も入れるため、多めに足す
  let top = 0; for (let n = Math.max(count, 20_000); n > 0; n -= 1) top += Math.sin(n * Math.PI * s.at) ** 2 / (n * n * (1 + s.B * n * n));
  return shape.map((value) => (value * s.height) / top);
}

/** 時刻 t の、場所 x での、行きの波と帰りの波の変位（m） */
export function wavesAt(s, start, t, x) {
  let going = 0, coming = 0;
  for (let n = 1; n < start.length; n += 1) {
    const size = (start[n] / 2) * Math.exp(-s.loss(n) * t), place = (n * Math.PI * x) / s.length, turn = 2 * Math.PI * s.frequency(n) * t;
    going += size * Math.sin(place - turn); coming += size * Math.sin(place + turn);
  }
  return [going, coming];
}

/** 左の端にかかる力の、倍音ごとの大きさ（N）。曲げの分も入る: k·T·(1 + B·n²) */
export const forcesOf = (s, start) => start.map((value, n) => value * ((n * Math.PI) / s.length) * s.tension * (1 + s.B * n * n));

/** 聴く音。first 番目から count 個（毎秒 rate 個） */
export function soundOf(s, { first = 0, count, rate = 48_000, limit = 20_000 }) {
  const many = countTo(s, limit), force = forcesOf(s, startOf(s, many)), out = new Float64Array(count);
  for (let n = 1; n <= many; n += 1) {
    const w = (2 * Math.PI * s.frequency(n)) / rate, d = s.loss(n) / rate, size = force[n] * Math.exp(-d * first);
    if (Math.abs(size) < 1e-12) continue;
    // 複素数を 1 回ずつ掛けて回す
    const c = Math.exp(-d) * Math.cos(w), q = Math.exp(-d) * Math.sin(w); let re = size * Math.cos(w * first), im = size * Math.sin(w * first);
    for (let i = 0; i < count; i += 1) { out[i] += re; const next = re * c - im * q; im = re * q + im * c; re = next; if ((i & 1023) === 0 && re * re + im * im < 1e-22) break; }
  }
  return out;
}
export const cents = (ratio) => 1200 * Math.log2(ratio);
