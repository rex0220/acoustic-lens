import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const folder = (name: string): string => fileURLToPath(new URL(`../src/${name}`, import.meta.url));
const ENGINE = folder('engine');
const AUDIO = folder('audio');
const SAMPLES = folder('samples');
const EXPLAIN = folder('explain');
const SHARE = folder('share');
const TEXT = folder('text');
const MODEL = folder('ui/model');

/**
 * エンジンで使わない書き方（ENG-01: ブラウザーと Web Audio の API、ENG-02: 実行のたびに変わる値）。
 * `random` は、取り出し方がいろいろあるので、どこにあっても違反にする。`Math` は `Math.名前` の形だけを許す。その場で読み込む `import()` と `import.meta` も使わない。
 * うっかりの違反を見つけるためのもので、わざと隠した書き方を、すべて防ぐものではない。
 */
const FORBIDDEN =
  /\b(?:window|document|navigator|localStorage|sessionStorage|fetch|XMLHttpRequest|WebSocket|Worker|\w*AudioContext|AudioWorklet\w*|registerProcessor|currentTime|currentFrame|requestAnimationFrame|setTimeout|setInterval|queueMicrotask|performance|Date|Intl|random|crypto|globalThis|self|process|require|console|Reflect|eval|Function|constructor)\b|\bMath\b(?!\s*\.\s*\w)|\bimport\s*[(.]/g;

/** コメントを空白にする。文字列は残す。中の `//` をコメントとみなすと、その後ろの違反を見逃す。 */
const stripComments = (source: string): string =>
  source.replace(/(['"`])(?:\\[\s\S]|(?!\1)[^\\])*\1|\/\*[\s\S]*?\*\/|\/\/.*$/gm, (part, quote: string | undefined) => (quote === undefined ? ' ' : part));

/**
 * ソース 1 つの違反。file は絶対パス。読み込んでよいのは、`allowed` の中のファイルだけ。
 * `types` の中からは、型だけを読み込んでよい。文の頭が `import type` か `export type` のものだけを、型の読み込みとみなす。
 */
function violations(file: string, source: string, allowed: readonly string[] = [ENGINE], types: readonly string[] = []): string[] {
  const code = stripComments(source);
  const outside = [...code.matchAll(/(?<!['".])\b(?:from|import)\s*(['"])([^'"]+)\1/g)].filter(({ index, 2: name = '' }) => {
    const head = code.slice(0, index).split(/\b(?=(?:import|export)\b)/).at(-1) ?? '';
    // `import type from './x'` は、`type` という名前の値を読み込む
    const isType = /^(?:import|export)\s+type\b(?!\s*(?:,|$))/.test(head);
    return !name.startsWith('.') || ![...allowed, ...(isType ? types : [])].some((root) => relative(root, resolve(dirname(file), name)).split(sep)[0] !== '..');
  });
  return [...outside.map((match) => `import ${match[2]}`), ...(code.match(FORBIDDEN) ?? [])];
}

/** 調べるファイル。TypeScript と JavaScript のソースを、どの拡張子でも拾う */
const isSource = (name: string): boolean => /\.[cm]?[jt]sx?$/.test(name);
const filesIn = (root: string): string[] =>
  readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter(isSource)
    .map((name) => join(root, name));

/** 音の側のうち、ブラウザーの API を使わず、Node.js で確かめるもの（設計書 5.2）。残りの 3 つは、それを包むだけ */
const PURE = ['level.ts', 'supply.ts', 'queue.ts', 'clock.ts'];

describe('音の側の境界（設計書 5.2）', () => {
  it('ブラウザーに触れるファイルは、3 つだけ', () => {
    expect(readdirSync(AUDIO).sort()).toEqual([...PURE, 'maker.ts', 'speaker.ts', 'output.ts', 'tsconfig.json'].sort());
  });
  it.each(PURE)('%s は、エンジンだけを使い、ブラウザーの API と時計を使わない', (name) => {
    const file = join(AUDIO, name);
    // `currentTime` は、渡された値の名前。ブラウザーの型を外して検査するので、ほかから取ると、型検査で落ちる
    expect(violations(file, readFileSync(file, 'utf8'), [ENGINE, AUDIO]).filter((name) => name !== 'currentTime')).toEqual([]);
  });
  it.each(['maker.ts', 'speaker.ts', 'output.ts'])('%s は、エンジンと音の側だけを読み込む。画面と時計の部品には触れない', (name) => {
    const file = join(AUDIO, name);
    const found = violations(file, readFileSync(file, 'utf8'), [ENGINE, AUDIO]);
    expect(found.filter((word) => /^import .|^(?:window|document|localStorage|sessionStorage|fetch|requestAnimationFrame|random|Date)$/.test(word))).toEqual([]);
  });
});

describe('エンジンの境界（ENG-01・ENG-02）', () => {
  const files = filesIn(ENGINE);

  it('エンジンのファイルを見つけている', () => {
    expect(files).toContain(join(ENGINE, 'definition', 'parse.ts'));
  });

  it.each(files)('%s は、外の部品とブラウザーの API を使わない', (file) => {
    const source = readFileSync(file, 'utf8');
    expect(violations(file, source)).toEqual([]);
    expect(source).not.toMatch(/\/\/\/\s*<reference|\bdeclare\b/); // 外した型を足し直さない
  });

  it('違反を見つけられる', () => {
    const file = join(ENGINE, 'definition', 'x.ts');
    expect(violations(file, `import { useState } from 'react';`)).toEqual(['import react']);
    expect(violations(file, `import data from '../../samples/string.json';`)).toEqual(['import ../../samples/string.json']);
    expect(violations(file, `import{a}from'react';import"node:fs";export * from "vue";`)).toEqual(['import react', 'import node:fs', 'import vue']);
    expect(violations(file, `const m = import('node:fs');`)).toEqual(['import(']);
    expect(violations(file, `const t = Date.now() + Math.random() + Math['random']();`)).toEqual(['Date', 'random', 'Math', 'random']);
    expect(violations(file, `new OfflineAudioContext(1, 1, 1); class A extends AudioWorkletProcessor {} const t = context.currentTime;`)).toEqual(['OfflineAudioContext', 'AudioWorkletProcessor', 'currentTime']);
    expect(violations(file, `const url = "//"; const get = () => Reflect.get(globalThis, 'location'); // window`)).toEqual(['Reflect', 'globalThis']);
    expect(violations(file, `import x/**/from "react"`)).toEqual(['import react']);
    expect(violations(file, `const y = Math.max(1, Math . min(2, 3));`)).toEqual([]);
    expect(violations(file, `/* window */ import { a } from '../units'; // window は使わない`)).toEqual([]);
  });
});

describe('実験・解説・見え方・文・画面のモデルの境界（設計書 5.2）', () => {
  /** 読み込んでよいフォルダーと、型だけを読み込んでよいフォルダー。どれも、React と DOM と Web Audio と時計を使わない */
  const ALLOWED = [
    [SAMPLES, [SAMPLES], []],
    [EXPLAIN, [ENGINE, EXPLAIN], []],
    [SHARE, [ENGINE, SAMPLES, SHARE], []],
    [TEXT, [TEXT], [ENGINE, SAMPLES, EXPLAIN, SHARE]],
    [MODEL, [ENGINE, EXPLAIN, SHARE, MODEL], []],
  ] as const;
  const roots = [ENGINE, ...ALLOWED.map(([root]) => root)];

  it.each(ALLOWED.flatMap(([root, allowed, types]) => filesIn(root).map((file) => [relative(folder(''), file), file, allowed, types] as const)))('%s', (_, file, allowed, types) => {
    expect(violations(file, readFileSync(file, 'utf8'), allowed, types)).toEqual([]);
  });

  it('どのフォルダーも、DOM と Node.js の型を外して、型を検査する', () => {
    const { compilerOptions, include } = JSON.parse(readFileSync(folder('../tsconfig.json'), 'utf8')) as { compilerOptions: { lib: string[]; types: string[] }; include: string[] };
    expect([compilerOptions.lib, compilerOptions.types]).toEqual([['ES2022'], []]);
    expect(include.map((name) => folder(`../${name}`)).sort()).toEqual([...roots, ...PURE.map((name) => join(AUDIO, name))].sort());
    // 外した型を足し直さない
    for (const root of roots) for (const file of filesIn(root)) expect(readFileSync(file, 'utf8')).not.toMatch(/\/\/\/\s*<reference|\bdeclare\b/);
  });

  /**
   * 音の側を読み込んでいる所。「画面のファイル → 音の側のファイル」。引用符や書き方（`import './x'`・`import('./x')`・`new URL('./x', …)`）が違っても拾えるように、
   * `./`・`../`・`/src/`（Vite の、プロジェクトの根からの書き方）で始まる文字列は、すべて読み込み先とみなす（1E-04・1S-05）。名前を式で組み立てたものは、拾えない
   */
  const audioIn = (file: string, source: string): string[] =>
    [...stripComments(source).matchAll(/(['"`])((?:\.{1,2}|\/src)\/(?:(?!\1).)*)\1/g)]
      .map(({ 2: name = '' }) => relative(AUDIO, name.startsWith('/') ? folder(`..${name}`) : resolve(dirname(file), name)).replace(/(?:\.[cm]?[jt]sx?)?(?:\?.*)?$/, ''))
      .filter((target) => target.split(sep)[0] !== '..')
      .map((target) => `${relative(folder('ui'), file)} → ${target}`);

  it('画面のうち、音の側に触れるのは、つなぎの 1 つと、音量の範囲を読む操作の欄だけ（1E-04）', () => {
    const using = filesIn(folder('ui')).flatMap((file) => audioIn(file, readFileSync(file, 'utf8')));
    expect(using.sort()).toEqual(['hooks/stage.ts → level', 'hooks/stage.ts → output', 'panels/ControlPanel.tsx → level']);
  });

  it('画面の側では、`import.meta.glob` を使わない。何を読むかが、書いた名前だけでは分からない（1S-05）', () => {
    const GLOB = /import\s*\.\s*meta\s*\.\s*glob/;
    for (const file of filesIn(folder('ui'))) expect(stripComments(readFileSync(file, 'utf8')), file).not.toMatch(GLOB);
    expect(`const all = import.meta.glob('../../**/*.ts');`).toMatch(GLOB);
  });

  it('音の側の読み込みを、文字列で書いてあれば、どの書き方でも見つけられる（1E-04・1S-05）', () => {
    const file = join(folder('ui'), 'panels', 'ControlPanel.tsx');
    const wanted = ['panels/ControlPanel.tsx → output'];
    for (const source of [
      `import { createOutput } from '../../audio/output';`, `import { createOutput } from "../../audio/output";`, `import '../../audio/output';`, `import"../../audio/output.ts";`, `const made = await import('../../audio/output');`,
      'const made = import(`../../audio/output`);', `export * from '../../audio/output';`, `import type { Output } from '../../audio/output';`, `const url = new URL('../../audio/output.ts', import.meta.url);`, `import url from '../../audio/output.ts?worker&url';`,
      `import { createOutput } from '../hooks/../../audio/output';`,
      `import { createOutput } from '/src/audio/output';`, `const url = new URL("/src/audio/output.ts", import.meta.url);`, 'const made = import(`/src/audio/output.ts`);',
    ]) expect(audioIn(file, source), source).toEqual(wanted);
    expect(audioIn(file, `import { VOLUME } from '../../audio/level'; import { createOutput } from "../../audio/output";`)).toEqual(['panels/ControlPanel.tsx → level', ...wanted]);
    expect(audioIn(file, `// import '../../audio/output';\nimport { a } from '../../engine'; const text = '音を audio/output から';`)).toEqual([]);
  });

  it('ファイルを見つけていて、違反を見つけられる', () => {
    for (const root of roots) expect(filesIn(root).length).toBeGreaterThan(0);
    const file = join(MODEL, 'x.ts');
    expect(violations(file, `import { useState } from 'react'; import '../panels/Panel'; import { a } from './player';`, [ENGINE, MODEL])).toEqual(['import react', 'import ../panels/Panel']);
    expect(violations(file, `const now = performance.now();`, [ENGINE, MODEL])).toEqual(['performance']);
    expect(['a.ts', 'a.tsx', 'a.mts', 'a.cts', 'a.js', 'a.jsx', 'a.mjs', 'a.cjs', 'string.json', 'README.md', 'a.ts.txt'].filter(isSource)).toEqual(['a.ts', 'a.tsx', 'a.mts', 'a.cts', 'a.js', 'a.jsx', 'a.mjs', 'a.cjs']);
  });

  it('型だけを読み込んでよいフォルダーから、値を読み込むと、違反になる', () => {
    const file = join(TEXT, 'x.ts');
    const check = (source: string): string[] => violations(file, source, [TEXT], [ENGINE, EXPLAIN]);
    expect(check(`import type { State } from '../engine';\nexport type { Note } from '../explain';\nimport type {\n  A,\n} from '../engine';\nimport type Body from '../engine';`)).toEqual([]);
    for (const wrong of [`import { shapeOf } from '../engine';`, `import { type State } from '../engine';`, `import type, { shapeOf } from '../engine';`, `import type from '../engine';`, `export { shapeOf } from '../engine';`, `export * from '../engine';`, `import '../engine';`]) expect(check(wrong), wrong).toEqual(['import ../engine']);
    // 前の文が型の読み込みでも、後の文は別に見る
    expect(check(`import type { State } from '../engine';\nimport { noteOf } from '../explain';\nimport type { Note } from '../explain';`)).toEqual(['import ../explain']);
    expect(check(`import type { SampleId } from '../samples';`)).toEqual(['import ../samples']);
    expect(check(`import type { ReactNode } from 'react';`)).toEqual(['import react']);
  });
});
