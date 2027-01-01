// edge.mjs の結果をまとめる（付録 F.8）。使い方: node edge-sum.mjs 置き場所
import { readdirSync, readFileSync } from 'node:fs'; import { join } from 'node:path';
const [folder] = process.argv.slice(2), rows = readdirSync(folder).filter((name) => /^edge-\d+\.jsonl$/.test(name)).flatMap((name) => readFileSync(join(folder, name), 'utf8').trim().split('\n').map((line) => JSON.parse(line)));
const show = ({ speed, peak, p, trend, o }) => `毎秒 ${(1000 * speed).toFixed(2)} mm、頭 ${peak.toFixed(5)} Pa（${(20 * Math.log10(peak / 0.01)).toFixed(1)} dB）、${p} Pa、${trend} ${JSON.stringify(o)}`;
const top = (list, key) => list.reduce((best, row) => (best === undefined || row[key] > best[key] ? row : best), undefined), isStep = ({ p }) => (p < 100 ? Number.isInteger(p) : p % 10 === 0);
const silent = rows.filter((row) => !row.sounds), steady = rows.filter((row) => row.sounds && row.trend === 'steady'), losing = silent.filter((row) => !row.isGaining), late = silent.filter((row) => row.isGaining);
console.log(`計算 ${rows.length}、管 ${new Set(rows.map(({ o }) => JSON.stringify(o))).size}、鳴らない ${silent.length}（育たない ${losing.length}、2 秒では足りない ${late.length}）`);
console.log('続いている音の、いちばん小さいもの:', show(steady.reduce((best, row) => (row.speed < best.speed ? row : best))));
console.log('育たない揺れの、いちばん大きいもの:', show(top(losing, 'speed')), '\n　　頭の、いちばん大きいもの:', show(top(losing, 'peak')));
console.log('2 秒では足りないものの頭。つまみの段:', show(top(late.filter(isStep), 'peak')), '\n　　半径 10 mm:', show(top(late.filter((row) => isStep(row) && row.o.radius === 10), 'peak')), '\n　　境目のすぐ下:', show(top(late, 'peak')));
console.log('2 秒では足りないものの、いちばん小さい流れ:', Math.min(...late.map(({ speed }) => speed)));
console.log('0.2 秒前との比で決めたときと、わけが違うもの: 足りない → 育たない', losing.filter(({ trend }) => trend === 'growing').length, '、育たない → 足りない', late.filter(({ trend }) => trend !== 'growing').length);
