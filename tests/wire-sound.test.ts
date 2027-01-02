// 太さを書いた弦の、聴く音（PHY-08・17、AUD-02・03、TST-05、P73・P77、設計書 8.6・8.10）。高さと大きさは、標本だけから測る。
import { describe, expect, it } from 'vitest';
import { gainOf } from '../src/audio/level';
import { ceilingOf, createRun, harmonicsOf, peakOf as headOf, renderSound, type Run } from '../src/engine';
import { bentBy, giveOf, pitchOf, sizeOf } from '../src/engine/wire';
import { blown, bodyOf, combine, type Json, peakOf, pipe, range, runOf, stateOf, string, wire } from './helpers';

const RATE = 48_000;
/** PHY-17 の式。製品の値は使わない */
function pitchesOf(json: Json) {
  const { diameter, length, tension, stiffness } = json as Record<string, number | null> as { diameter: number; length: number; tension: number; stiffness: number | null };
  const ideal = Math.sqrt(tension / (0.986e-3 * (diameter / 0.4) ** 2)) / (2 * length);
  const bend = stiffness === null ? 0 : (Math.PI ** 3 * stiffness * 1e9 * (diameter / 1000) ** 4) / (64 * tension * length ** 2);
  return { bend, pitch: (n: number): number => n * ideal * Math.sqrt(1 + bend * n * n) };
}
const nameOf = (json: Json): string => `${json.stiffness === null ? '太いだけ' : '硬い'} ${json.diameter} mm ${json.length} m ${json.tension} N`;
const CORNERS = combine({ stiffness: [207, null], diameter: [0.4, 1.2], length: [0.2, 1.5], tension: [20, 150] }).filter(({ stiffness, diameter }) => stiffness !== null || diameter !== 0.4);
const named = (list: readonly Json[]): [string, Json][] => list.map((json) => [nameOf(json), json]);

/** sin⁸ の窓を掛けた、標本のスペクトル。線の裾は、5 本より外で、−100 dB より十分に小さい */
function spectrumOf(samples: Float64Array) {
  const count = samples.length;
  const windowed = samples.map((value, i) => value * Math.sin((Math.PI * (i + 0.5)) / count) ** 8);
  const share = 35 / 128; // sin⁸ の平均
  /** その周波数の、複素数の大きさ（回す前の、窓の真ん中を 0 とした位相で） */
  function at(hertz: number): readonly [number, number] {
    const turn = (2 * Math.PI * hertz) / RATE;
    const [cosine, sine] = [Math.cos(turn), Math.sin(turn)];
    // 誤差がたまらないように、1,024 個ごとに、角度を求め直す
    let [re, im] = [0, 0];
    for (let first = 0; first < count; first += 1024) {
      let [x, y] = [Math.cos(turn * (first + 0.5 - count / 2)), Math.sin(turn * (first + 0.5 - count / 2))];
      for (let i = first; i < Math.min(count, first + 1024); i++) {
        re += windowed[i]! * x;
        im -= windowed[i]! * y;
        [x, y] = [x * cosine - y * sine, x * sine + y * cosine];
      }
    }
    return [(2 * re) / (count * share), (2 * im) / (count * share)];
  }
  const size = (hertz: number): number => Math.hypot(...at(hertz));
  return { size };
}
/** `near` のあたりの、線の高さ（Hz）。山の両側の大きさが釣り合う所 */
function lineNear(size: (hertz: number) => number, near: number, width: number): number {
  let center = near;
  for (let k = 0; k < 6; k++) {
    const [low, middle, high] = [-width, 0, width].map((shift) => Math.log(size(center + shift))) as [number, number, number];
    center += (0.5 * width * (low - high)) / (low - 2 * middle + high);
  }
  return center;
}

describe('倍音の高さと大きさ（PHY-08・PHY-17・ENG-05、AUD-02）', () => {
  it.each(named(CORNERS))('%s: 標本から測った 1〜12 倍音の高さと大きさが、式と、図の値に合う', (_, corner) => {
    const json = wire({ ...corner, decay: null });
    const { bend, pitch } = pitchesOf(json);
    const run = runOf(json);
    const count = Math.ceil((40 / pitch(1)) * RATE);
    const { size } = spectrumOf(renderSound(run, 0, count));
    const { levels, frequencies } = harmonicsOf(stateOf(run, 0)).bodies[0]!;
    const sizes = range(1, 12).map((n) => size(pitch(n)));
    const top = Math.max(...sizes);
    for (const n of range(1, 12)) {
      if (pitch(n) >= 20_000) { expect(20 * Math.log10(sizes[n - 1]! / top)).toBeLessThan(-100); continue; }
      const cents = 1200 * Math.log2(lineNear(size, pitch(n), pitch(1) / 40) / pitch(n));
      expect(Math.abs(cents), `${n} 倍音の高さ`).toBeLessThan(0.01);
      expect(frequencies[n - 1]! / pitch(n)).toBeCloseTo(1, 12);
      expect(Math.abs(20 * Math.log10(sizes[n - 1]! / top) - levels[n - 1]!), `${n} 倍音の大きさ`).toBeLessThan(0.01);
      expect(levels[n - 1]!).toBeGreaterThan(-40); // 1〜12 倍音は、どれも残っている
    }
    // 整数倍の高さ（どの倍音からも、基音の 0.2 倍より離れた所）には、音が無い。太いだけの弦では、そこが倍音の高さ
    const wholes = range(2, 60).map((n) => n * pitch(1)).filter((hertz) => hertz < 20_000 && range(1, 70).every((n) => Math.abs(pitch(n) - hertz) > 0.2 * pitch(1))).slice(0, 5);
    expect(wholes.length > 0).toBe(bend > 0);
    for (const hertz of wholes) expect(20 * Math.log10(size(hertz) / top)).toBeLessThan(-60);
  });

  it('輪から求めた倍音の大きさと、音を作る式の力の大きさが同じ（マスの平均の分を戻す。N = 96 の弦でも）', () => {
    for (const corner of CORNERS) for (const at of [5, 23]) {
      const json = wire({ ...corner, pluck: { at, height: 3 } });
      const body = bodyOf(json);
      const forces = range(1, 12).map((n) => Math.abs(n * sizeOf(body.wire!, n) * bentBy(body.wire!, n)));
      const { levels } = harmonicsOf(stateOf(runOf(json), 0)).bodies[0]!;
      levels.forEach((level, i) => expect(Math.abs(level - 20 * Math.log10(forces[i]! / Math.max(...forces)))).toBeLessThan(1e-6));
    }
    expect(Math.min(...CORNERS.map((corner) => bodyOf(wire(corner)).cells))).toBe(96);
  });

  it('節を弾いた倍音は無く、ほかの倍音は残っている（TST-02）。高さは、節を弾いても変わらない', () => {
    for (const stiffness of [207, null]) {
      const json = wire({ stiffness, decay: null, pluck: { at: 50, height: 3 } });
      const { pitch } = pitchesOf(json);
      const { size } = spectrumOf(renderSound(runOf(json), 0, Math.ceil((40 / pitch(1)) * RATE)));
      for (const n of range(1, 12)) {
        const level = 20 * Math.log10(size(pitch(n)) / size(pitch(1)));
        if (n % 2 === 0) expect(level).toBeLessThan(-100);
        else expect(level).toBeCloseTo(-20 * Math.log10(n), 2);
      }
    }
  });
});

/** 細かい格子の全部の周波数の大きさ。長さは 2 の累乗 */
function bandOf(samples: Float64Array): Float64Array {
  const count = samples.length;
  const re = samples.map((value, i) => value * Math.sin((Math.PI * (i + 0.5)) / count) ** 8);
  const im = new Float64Array(count);
  for (let i = 1, j = 0; i < count; i++) {
    let bit = count >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j]!, re[i]!];
  }
  for (let width = 2; width <= count; width *= 2) {
    const half = width / 2;
    const turns = Array.from({ length: half }, (_, k) => [Math.cos((2 * Math.PI * k) / width), -Math.sin((2 * Math.PI * k) / width)] as const);
    for (let k = 0; k < half; k++) {
      const [cosine, sine] = turns[k]!;
      for (let a = k; a < count; a += width) {
        const b = a + half;
        const [x, y] = [re[b]! * cosine - im[b]! * sine, re[b]! * sine + im[b]! * cosine];
        re[b] = re[a]! - x;
        im[b] = im[a]! - y;
        re[a]! += x;
        im[a]! += y;
      }
    }
  }
  return Float64Array.from({ length: count / 2 }, (_, k) => (2 * Math.hypot(re[k]!, im[k]!)) / (count * (35 / 128)));
}

describe('20 kHz までの全部の倍音（AUD-02、P77）', () => {
  const THICK = CORNERS.filter(({ stiffness }) => stiffness === null);
  it.each(named(THICK))('%s: 強い倍音は式のとおりで、弱い倍音と、倍音の間と、20 kHz より上に、余分な音が無い', (_, corner) => {
    for (const at of [23, 25]) {
      const json = wire({ ...corner, decay: null, pluck: { at, height: 3 } });
      const { pitch } = pitchesOf(json);
      const samples = renderSound(runOf(json), 0, 2 ** Math.ceil(Math.log2((24 / pitch(1)) * RATE)));
      const { size } = spectrumOf(samples);
      const expected = (n: number): number => Math.abs(Math.sin((n * Math.PI * at) / 100)) / n;
      const first = size(pitch(1));
      const last = Math.floor(20_000 / pitch(1));
      let strong = 0;
      for (let n = 2; n * pitch(1) < 20_000; n++) {
        const wanted = expected(n) / expected(1);
        const made = size(pitch(n)) / first;
        if (wanted > 1e-3) {
          expect(Math.abs(20 * Math.log10(made / wanted)), `${n} 倍音`).toBeLessThan(0.05);
          strong++;
        } else expect(Math.abs(made - wanted), `${n} 倍音`).toBeLessThan(1e-5);
      }
      expect(strong).toBeGreaterThan(0.5 * last);
      const step = RATE / samples.length;
      const noise = bandOf(samples).reduce((top, value, k) => {
        const place = (k * step) / pitch(1);
        const isLine = Math.abs(place - Math.round(place)) * pitch(1) < 9 * step && Math.round(place) >= 1 && Math.round(place) * pitch(1) < 20_000;
        return isLine ? top : Math.max(top, value);
      }, 0);
      expect(20 * Math.log10(noise / first)).toBeLessThan(-100);
    }
  });

  it('減り方を「番号が N を超えたら、また遅くなる」式にしない。1 秒後に、8 kHz より上の音が残らない（3A-06）', () => {
    const json = wire({ diameter: 1.2, length: 1.5, tension: 20, decay: 4, stiffness: null });
    const count = 2 ** 16;
    const band = bandOf(renderSound(runOf(json), RATE, count));
    const topIn = (from: number, to: number): number => band.reduce((top, value, k) => (k * RATE >= from * count && k * RATE < to * count ? Math.max(top, value) : top), 0);
    expect(20 * Math.log10(topIn(8000, 24_000) / topIn(0, 100))).toBeLessThan(-150);
    expect(topIn(0, 100)).toBeGreaterThan(0.001); // 基音は残っている
  });
});

describe('いままでの計算とのつながり（P77）', () => {
  it('0.4 mm の弦の音を、2 つの計算で作ると、全体の大きさも、10 kHz までの強い倍音も、ほとんど同じ', () => {
    for (const changes of [...combine({ length: [0.2, 1.5], tension: [20, 150], decay: [null], at: [5, 23] }), ...combine({ length: [0.2, 1.5], tension: [20, 150], decay: [4], at: [5, 23] })]) {
      const { at, ...rest } = changes as Json & { at: number };
      const json = string({ ...rest, pluck: { at, height: 3 } });
      const body = bodyOf(json);
      const fresh = createRun({ name: 'x', bodies: [{ ...body, start: [], wire: { bend: 0, ideal: body.fundamental, at: at / 100, height: 0.003, give: giveOf(0, at / 100) } }] });
      const sounds = [runOf(json), fresh].map((run) => renderSound(run, 4800, Math.ceil((24 / body.fundamental) * RATE))) as [Float64Array, Float64Array];
      const [old, made] = sounds.map((samples) => Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length)) as [number, number];
      expect(Math.abs(20 * Math.log10(old / made)), JSON.stringify(changes)).toBeLessThan(0.05);
      const [a, b] = sounds.map((samples) => spectrumOf(samples).size) as [(hertz: number) => number, (hertz: number) => number];
      // 基音の −60 dB より大きい倍音を、全部調べる
      const strong: number[] = [];
      for (let n = 1; n * body.fundamental < 10_000; n++) {
        if (Math.abs(Math.sin((n * Math.PI * at) / 100)) < 0.6 || b(n * body.fundamental) < 1e-3 * b(body.fundamental)) continue;
        strong.push(n);
        expect(Math.abs(20 * Math.log10(a(n * body.fundamental) / b(n * body.fundamental))), `${JSON.stringify(changes)} の ${n} 倍音`).toBeLessThan(1.3);
      }
      expect(strong.length).toBeGreaterThan(5);
      if (rest.decay === null && rest.length === 1.5 && rest.tension === 20 && at === 5) expect(strong).toContain(210); // いちばん違う倍音。1.24 dB（付録 C.28）
    }
  });
});

describe('作る個数と順（TST-05、ENG-04、STP-03）', () => {
  it.each([207, null])('硬さ %s: 1・127・128・480 個ずつ作っても、途中から作っても、ビットまで同じ', (stiffness) => {
    const run = runOf(wire({ stiffness, decay: 1 }));
    const whole = renderSound(run, 0, 3000);
    expect(peakOf(whole)).toBeGreaterThan(0.1);
    for (const size of [1, 127, 128, 480]) {
      const other = runOf(wire({ stiffness, decay: 1 }));
      const count = size === 1 ? 600 : 2880;
      const starts = range(0, Math.floor(count / size), size).reverse();
      const made = new Float64Array(starts.length * size);
      for (const first of starts) made.set(renderSound(other, first, size), first);
      expect(made).toEqual(whole.slice(0, made.length));
    }
    expect(renderSound(run, 2000, 500)).toEqual(whole.slice(2000, 2500));
    const last = renderSound(run, Math.floor(run.end * run.tickSeconds * RATE) - 100, 300);
    expect(peakOf(last)).toBeLessThan(2e-3 * peakOf(whole));
  });
});

describe('音の頭と、倍率の基準（AUD-03、P73、設計書 8.6）', () => {
  const secondsOf = (run: Run): number => run.end * run.tickSeconds;
  const headIn = (run: Run, seconds: number): number => peakOf(renderSound(run, 0, Math.floor(seconds * RATE)));
  const STIFF = CORNERS.filter(({ stiffness }) => stiffness !== null);
  /** 出口への倍率。1 つだけで鳴らすなら、弦か管かは、倍率に関わらない */
  const outOf = (run: Run): number => gainOf({ type: 'string', isBlown: run.blowEnd !== null, peak: ceilingOf(run) });

  it.each(named(STIFF))('%s: どの標本も、基準を越えない。減る弦の頭は、全部の標本の頭と同じ', (_, corner) => {
    for (const at of [5, 23, 50]) {
      for (const decay of [1, 4, 10]) {
        const run = runOf(wire({ ...corner, decay, pluck: { at, height: 3 } }));
        const head = headIn(run, secondsOf(run));
        expect([at, decay, headOf(run), ceilingOf(run)]).toEqual([at, decay, head, head]);
      }
      const endless = runOf(wire({ ...corner, decay: null, pluck: { at, height: 3 } }));
      const [head, ceiling] = [headIn(endless, secondsOf(endless)), ceilingOf(endless)];
      expect(headOf(endless)).toBe(headIn(endless, 1));
      expect(ceiling).toBeGreaterThanOrEqual(head); // 丸めの分も（3C-02）
      expect(ceiling).toBeLessThan(3 * head); // 基準が大きすぎて、音が小さくなりすぎない
      expect(outOf(endless) * head).toBeLessThanOrEqual(0.5);
    }
  });
  it('頭を探す範囲は、太いだけの弦で 2 周期、「減らない」硬い弦で 1 秒ちょうど。区切りの残りで、もっと大きくなる弦でも（3C-01）', () => {
    for (const [changes, at, later] of [[{ length: 0.2882, tension: 150, diameter: 0.41 }, 23, 1.03], [{ length: 0.2, tension: 150, diameter: 0.41, stiffness: null }, 6.75, 1.001]] as const) {
      const run = runOf(wire({ ...changes, decay: null, pluck: { at, height: 3 } }));
      const count = 'stiffness' in changes ? Math.ceil((2 / run.bodies[0]!.fundamental) * RATE) : RATE;
      expect(headOf(run)).toBe(peakOf(renderSound(run, 0, count)));
      expect(peakOf(renderSound(run, 0, Math.ceil(count / 256) * 256)) / headOf(run)).toBeGreaterThan(later); // 見分けのつく例であること
    }
    // 2 周期は、標本の数では端数になる。2 周期めが終わるまでの標本を、全部入れる。終わりの 1 つが、いちばん大きい弦もある
    const run = runOf(wire({ length: 0.2, tension: 150, diameter: 0.6, stiffness: null, decay: null, pluck: { at: 5, height: 3 } }));
    const count = Math.ceil((2 / run.bodies[0]!.fundamental) * RATE);
    expect(headOf(run)).toBe(peakOf(renderSound(run, 0, count)));
    expect(headOf(run)).toBeGreaterThan(1.005 * peakOf(renderSound(run, 0, count - 1)));
  });
  it('範囲の端の、太いだけの弦・いままでの弦・管でも、倍率を掛けた音は 1 を越えない', () => {
    const jsons = [...CORNERS.filter(({ stiffness }) => stiffness === null).map((corner) => wire(corner)), ...combine({ length: [0.2, 1.5], tension: [20, 150] }).map((corner) => string(corner))];
    for (const json of jsons) for (const decay of [4, null]) for (const at of [5, 23]) {
      const run = runOf({ ...json, decay, pluck: { at, height: 3 } });
      const loudest = outOf(run) * headIn(run, Math.min(4, secondsOf(run)));
      expect([loudest > 0.49, loudest < 0.52], JSON.stringify(json)).toEqual([true, true]);
    }
    for (const json of [pipe(), pipe({ left: 'closed' }), blown(), blown(500)]) expect(outOf(runOf(json)) * headIn(runOf(json), 2.5)).toBeLessThan(0.54);
  });

  it('「硬い弦」の頭は、後の周期に来ることがある。初めの 2 周期だけでは足りない', () => {
    const late = STIFF.flatMap((corner) => [null, 10].map((decay) => wire({ ...corner, decay }))).map((json) => {
      const run = runOf(json);
      return headOf(run) / headIn(run, 2 / run.bodies[0]!.fundamental);
    });
    expect(Math.min(...late)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...late)).toBeGreaterThan(1.02);
  });

  it('太いだけの弦・いままでの弦・管では、基準は頭と同じ。標準の弦の値', () => {
    for (const json of [wire({ stiffness: null }), wire({ stiffness: null, decay: null }), string(), string({ decay: null }), pipe(), blown()]) {
      const run = runOf(json);
      expect(ceilingOf(run)).toBe(headOf(run));
    }
    // 太いだけの弦の頭も、後の標本が、わずかに越えることがある（付録 G.7 と同じ 2% まで）
    for (const corner of CORNERS.filter(({ stiffness }) => stiffness === null)) {
      const run = runOf(wire({ ...corner, decay: null }));
      expect(headIn(run, 1) / headOf(run)).toBeLessThan(1.02);
    }
    expect(headOf(runOf(wire()))).toBeCloseTo(2.3367, 3);
  });

  it('力の大きさは、いままでの弦と同じ物差し（N）。1 倍音の大きさが、式のとおり', () => {
    const json = wire({ decay: null });
    const { pitch } = pitchesOf(json);
    const body = bodyOf(json);
    const { size } = spectrumOf(renderSound(runOf(json), 0, Math.ceil((40 / pitch(1)) * RATE)));
    expect(pitchOf(body.wire!, 1)).toBeCloseTo(pitch(1), 9);
    expect(size(pitch(1)) / (80.65 * (Math.PI / 0.65) * sizeOf(body.wire!, 1) * (1 + pitchesOf(json).bend))).toBeCloseTo(1, 5);
  });
});
