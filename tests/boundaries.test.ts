import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ENGINE = fileURLToPath(new URL('../src/engine', import.meta.url));
const AUDIO = fileURLToPath(new URL('../src/audio', import.meta.url));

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

/** ソース 1 つの違反。file は絶対パス。読み込んでよいのは、`allowed` の中のファイルだけ。 */
function violations(file: string, source: string, allowed: readonly string[] = [ENGINE]): string[] {
  const code = stripComments(source);
  const imported = [...code.matchAll(/(?<!['".])\b(?:from|import)\s*(['"])([^'"]+)\1/g)].map((match) => match[2] ?? '');
  const isInside = (name: string): boolean => allowed.some((root) => relative(root, resolve(dirname(file), name)).split(sep)[0] !== '..');
  const outside = imported.filter((name) => !name.startsWith('.') || !isInside(name));
  return [...outside.map((name) => `import ${name}`), ...(code.match(FORBIDDEN) ?? [])];
}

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
  const files = readdirSync(ENGINE, { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.[cm]?[jt]sx?$/.test(name))
    .map((name) => join(ENGINE, name));

  it('エンジンのファイルを見つけている', () => {
    expect(files).toContain(join(ENGINE, 'definition', 'parse.ts'));
  });

  it.each(files)('%s は、外の部品とブラウザーの API を使わない', (file) => {
    const source = readFileSync(file, 'utf8');
    expect(violations(file, source)).toEqual([]);
    expect(source).not.toMatch(/\/\/\/\s*<reference|\bdeclare\b/); // 外した型を足し直さない
  });

  it('DOM と Node.js の型を外して、型を検査する', () => {
    const { compilerOptions, include } = JSON.parse(readFileSync(join(ENGINE, '../../tsconfig.json'), 'utf8')) as { compilerOptions: { lib: string[]; types: string[] }; include: string[] };
    expect([compilerOptions.lib, compilerOptions.types, include]).toEqual([['ES2022'], [], ['src/engine', 'src/samples', ...PURE.map((name) => `src/audio/${name}`)]]);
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
