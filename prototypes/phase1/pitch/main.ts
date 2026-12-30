// 出口の時計を読むページ（設計書 6.10）。製品の src/audio/ で「標準の弦」を 3 回鳴らしながら、getOutputTimestamp を読む。その音を、iPhone で録る。
// ?silent で開くと、音量を 0 にして鳴らす（道具から動かすとき）。分かるのは、音の部品が同じ速さで渡し続けているかまで。高さの合否は、録音で決める（recording.mjs）
import { BROWSER, createOutput, type Report } from '../../../src/audio/output';
import { VOLUME } from '../../../src/audio/level';
import { soundOf } from '../listen/sounds';
import { centsOf, fitLine } from './line';

const at = (id: string): HTMLElement => document.getElementById(id)!;
const RATE = 48_000, TIMES = 3, GAP = 700;
const browser = /Edg\//.test(navigator.userAgent) ? 'Edge' : /Chrome\//.test(navigator.userAgent) ? 'Chrome' : /Safari\//.test(navigator.userAgent) ? 'Safari' : 'ほか';
/** 出口の速さ。`sampleRate` を書かずに作ると、出口に合わせた値になる */
const hardware = async (): Promise<number> => { const probe = new AudioContext(), rate = probe.sampleRate; await probe.close(); return rate; };
const showRate = async (): Promise<number> => { const rate = await hardware(); at('rate').textContent = `${rate.toLocaleString('en-US')} Hz（${browser}）`; return rate; };
const wait = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));

async function measure(silent: boolean): Promise<object> {
  const before = await showRate(); let context: AudioContext | null = null, done: (report: Report | string) => void = () => {};
  const output = createOutput({ onEnd: (report) => done(report), onTrouble: (reason) => done(reason) }, { ...BROWSER, context: () => (context = BROWSER.context()) });
  output.setVolume(VOLUME.initial, silent);
  const stamps: [number, number][] = [], reports: Report[] = []; let strange = 0;
  const timer = setInterval(() => { // 同じ値を 2 度入れない。0 のままと、先を指す値は、使えない値として数える
    if (context?.state !== 'running') return;
    const { contextTime = 0, performanceTime = 0 } = context.getOutputTimestamp();
    if (contextTime <= 0 || performanceTime <= 0 || contextTime > context.currentTime) strange += 1; else if (stamps.at(-1)?.[1] !== contextTime) stamps.push([performanceTime / 1000, contextTime]);
  }, 20);
  try {
    for (let k = 0; k < TIMES; k += 1) {
      at('state').textContent = `${k + 1} 回目を鳴らしています`;
      const report = await new Promise<Report | string>((ok) => { done = ok; output.play(soundOf('string')); });
      if (typeof report === 'string') throw new Error(`音を出せませんでした: ${report}`);
      reports.push(report); await wait(GAP);
    }
  } finally { clearInterval(timer); }
  const used: AudioContext = context!, delay = [used.baseLatency, used.outputLatency]; void used.close(); const after = await showRate();
  const span = stamps.length ? stamps.at(-1)![0] - stamps[0]![0] : 0, middle = stamps.length ? stamps[0]![0] + span / 2 : 0;
  if (span < 10) throw new Error(`出口の時計が、10 秒続けて読めませんでした（読めた数 ${stamps.length}、使えない値 ${strange}）`);
  const all = fitLine(stamps), half = (late: boolean) => centsOf(fitLine(stamps.filter(([x]) => x > middle === late)).slope);
  const jumps = stamps.map(([x, y]) => (y - all.at(x)) * 1000);
  return { ブラウザー: browser, 出口: before, 後の出口: after, 部品の速さ: used.sampleRate, 秒: span, 読めた数: stamps.length, 使えない値: strange, 毎秒の標本: all.slope * RATE, ずれセント: centsOf(all.slope), 前半: half(false), 後半: half(true), 外れミリ秒: [Math.min(...jumps), Math.max(...jumps)], 足りない標本: reports.map(({ lack }) => lack), 出した標本: reports.map(({ played }) => played), 遅れ: delay };
}
const signed = (value: number, digits: number): string => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(digits)}`;
at('go').onclick = async () => {
  const go = at('go') as HTMLButtonElement, silent = location.search === '?silent'; go.disabled = true; at('found').replaceChildren(); at('state').className = '';
  let result: Record<string, unknown>;
  try {
    result = await measure(silent) as Record<string, unknown>; const r = result as Record<string, number> & { 外れミリ秒: number[]; 足りない標本: number[] };
    // 途中で出口が止まると、時計に段が付き、傾きも狂う。機械が忙しいときに起きた（付録 C.19）
    const isJumped = r.外れミリ秒[1]! - r.外れミリ秒[0]! > 3; at('state').className = isJumped ? 'bad' : '';
    at('state').textContent = `終わりました。録音を止めてください。${isJumped ? '出口の時計が、途中で跳びました。ほかの仕事を止めて、録音からやり直してください。' : ''}`;
    for (const [name, value] of [['1 秒に進んだ標本', r.毎秒の標本!.toFixed(2)], ['48,000 個との差', `${signed(r.ずれセント!, 3)} セント`], ['前半と後半', `${signed(r.前半!, 3)}、${signed(r.後半!, 3)} セント`], ['直線からの外れ', `${r.外れミリ秒.map((v) => signed(v, 2)).join(' 〜 ')} ミリ秒`], ['読めた数・使えない値', `${r.読めた数}・${r.使えない値}`], ['足りなかった標本', r.足りない標本.join('、')]] as const) { const row = document.createElement('tr'); for (const text of [name, value]) row.append(Object.assign(document.createElement('td'), { textContent: text })); at('found').append(row); }
  } catch (error) { result = { ブラウザー: browser, だめ: String(error) }; at('state').className = 'bad'; at('state').textContent = String(error); }
  (window as unknown as { result: unknown }).result = result; await fetch('./result', { method: 'POST', body: JSON.stringify(result) }).catch(() => {}); go.disabled = false;
};
void showRate();
