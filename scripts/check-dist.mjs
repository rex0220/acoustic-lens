// @ts-check
// 公開するもの（dist/）の確かめ（docs/architecture.md 5.15・6.9、REL-01・REL-02・REL-04）。ワークフローが、ビルドの後に走らせる。
//
// 使い方: node scripts/check-dist.mjs [フォルダー。省くと dist] [--base /acoustic-lens/]
// 問題が無ければ 0、あれば書き出して 1 で終わる。
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { crc32 } from 'node:zlib';

/** 置いてよいもの。試作・ソースマップ・実験の元のファイルなどが混ざったら気づく */
const ALLOWED = [/^index\.html$/, /^favicon\.svg$/, /^card\.png$/, /^license\.txt$/, /^third-party-licenses\.md$/, /^tailwindcss-license\.txt$/, /^assets\/(?:index|maker|speaker)-[\w-]+\.js$/, /^assets\/index-[\w-]+\.css$/];
/** ライセンスの原文と、その表示を置くところ（5.13） */
const LICENSES = [
  ['Acoustic Lens', 'LICENSE', 'license.txt'],
  ['react', 'node_modules/react/LICENSE', 'third-party-licenses.md'],
  ['react-dom', 'node_modules/react-dom/LICENSE', 'third-party-licenses.md'],
  ['scheduler', 'node_modules/scheduler/LICENSE', 'third-party-licenses.md'],
  ['tailwindcss', 'node_modules/tailwindcss/LICENSE', 'tailwindcss-license.txt'],
];
/** index.html に書いてよいタグと属性 @type {Readonly<Record<string, readonly string[]>>} */
const ATTRIBUTES = {
  html: ['lang'],
  head: [],
  meta: ['charset', 'name', 'property', 'content'],
  link: ['rel', 'type', 'href', 'crossorigin'],
  script: ['type', 'src', 'crossorigin'],
  body: [],
  div: ['id'],
};
/** リンクを貼った先に出す画像。大きさは、製品の画面を撮った窓（6.9） */
const CARD = { file: 'card.png', width: 1200, height: 630 };
/** 公開する場所。リンクの見出しには、`https://` から書く */
const SITE = 'https://rex0220.github.io/acoustic-lens/';
/** リンクの見出し（REL-04）。値を決めていないもの（null）は、空でなければよい @type {readonly (readonly [string, string | null])[]} */
const PREVIEW = [
  ['property="og:type"', 'website'],
  ['property="og:site_name"', null],
  ['property="og:title"', null],
  ['property="og:description"', null],
  ['property="og:url"', SITE],
  ['property="og:image"', `${SITE}${CARD.file}`],
  ['property="og:image:width"', String(CARD.width)],
  ['property="og:image:height"', String(CARD.height)],
  ['property="og:image:alt"', null],
  ['property="og:locale"', 'ja_JP'],
  ['name="twitter:card"', 'summary_large_image'],
];
/** 読んでよいファイル */
const SCRIPT = /^assets\/index-[\w-]+\.js$/;
/** 画面のスクリプトが、後から読む、音の部品（5.4）。Worker と AudioWorklet で 1 つずつ */
const SOUND = ['maker', 'speaker'];
/** `type` は、省くか、この種類。違うと、ブラウザーが読まない @type {Readonly<Record<string, { readonly form: RegExp; readonly type: string }>>} */
const LINKS = { icon: { form: /^favicon\.svg$/, type: 'image/svg+xml' }, stylesheet: { form: /^assets\/index-[\w-]+\.css$/, type: 'text/css' } };
/** HTML の空白。`\s` は U+00A0 なども含むが、それで区切ったタグを、ブラウザーは別の名前のタグとして読む */
const SPACE = '[ \t\n\f\r]';
const ATTRIBUTE = new RegExp(`${SPACE}+([a-z]+)(?:="([^"]*)")?`, 'g');
/** タグの名前の後ろ、`>` の手前まで */
const REST = `(?:${SPACE}+[a-z]+(?:="[^"]*")?)*${SPACE}*`;
/** Vite の書き出す形のタグ。題とスクリプトは、中に別のタグを書けるので、閉じるところまでを 1 つとみなす */
const TAG = new RegExp(`<title>[^<]*</title>|<(script)${REST}></script>|<(html|head|meta|link|body|div)${REST}/?>|</(?:html|head|body|div)>`, 'g');

const { values, positionals } = parseArgs({ allowPositionals: true, options: { base: { type: 'string', default: '/' } } });
const dir = positionals[0] ?? 'dist';
const { base } = values;
/** @type {string[]} */
const problems = [];

/** あって、空でない。 @param {string} path */
const isFilled = (path) => existsSync(join(dir, path)) && statSync(join(dir, path)).size > 0;
/** @param {string} path */
const read = (path) => (isFilled(path) ? readFileSync(join(dir, path), 'utf8') : '');

/**
 * PNG の、書いてある幅と高さ。PNG でないか、絵が無いか、切れているか、壊れていれば null。
 * 部分（長さ・名前・中身・検査の値）を、初めから終わりまで順に読む（1bB-07）
 * @param {string} path
 */
function sizeOf(path) {
  if (!isFilled(path)) return null;
  const bytes = readFileSync(join(dir, path));
  if (bytes.subarray(0, 8).toString('latin1') !== '\x89PNG\r\n\x1a\n') return null;
  /** @type {string[]} */
  const names = [];
  let drawn = 0;
  for (let at = 8; at < bytes.length; ) {
    if (at + 12 > bytes.length) return null;
    const end = at + 8 + bytes.readUInt32BE(at);
    if (end + 4 > bytes.length || crc32(bytes.subarray(at + 4, end)) !== bytes.readUInt32BE(end)) return null;
    const name = bytes.subarray(at + 4, at + 8).toString('latin1');
    if (name === 'IDAT') drawn += end - at - 8;
    names.push(name);
    at = end + 4;
  }
  const isWhole = names[0] === 'IHDR' && names.indexOf('IEND') === names.length - 1 && drawn > 0;
  return isWhole ? { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) } : null;
}

/**
 * スクリプトの構文を読み、書いてある文字列と、ほかのファイルを読み込む書き方があるかを調べる。読めなければ null（1F-03）。
 * 読み取りには、ビルドに使う Vite の部品を使う
 * @param {string} code
 * @returns {Promise<{ readonly strings: ReadonlySet<string>; readonly isLoading: boolean } | null>}
 */
async function inspect(code) {
  const { parseAst } = await import('vite');
  /** @type {Set<string>} */
  const strings = new Set();
  let isLoading = false;
  /** @param {any} node */
  const walk = (node) => {
    if (typeof node !== 'object' || node === null) return;
    if (node.type === 'Literal' && typeof node.value === 'string') strings.add(node.value);
    if (node.type === 'TemplateLiteral' && node.expressions.length === 0) strings.add(node.quasis[0].value.cooked);
    if (node.type === 'ImportDeclaration' || node.type === 'ImportExpression' || (/^Export(?:All|Named)Declaration$/.test(node.type) && node.source)) isLoading = true;
    if (node.type === 'Identifier' && node.name === 'importScripts') isLoading = true;
    for (const each of Object.values(node)) walk(each);
  };
  try {
    walk(parseAst(code));
  } catch {
    return null;
  }
  return { strings, isLoading };
}

if (!isFilled('index.html')) {
  problems.push(`${dir}/index.html が無い`);
} else {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
  for (const file of files) {
    if (!ALLOWED.some((form) => form.test(file))) problems.push(`公開しないはずのファイルがある: ${file}`);
    // このサイトの CSS は、ほかのファイルを読まない
    if (file.endsWith('.css') && /@import|url\(\s*["']?(?!data:|#)/i.test(read(file))) problems.push(`${file} が、ほかのファイルを読んでいる`);
  }

  // 決めたタグを取り除いて、`<` が残れば断る。知らない書き方は、読み解こうとしない
  /** @type {Set<string>} */
  const found = new Set();
  /** `meta` の名前と中身。名前は、`property="og:title"` のように、属性ごと書く @type {Map<string, string>} */
  const metas = new Map();
  /** `index.html` が読むスクリプト */
  let main = '';
  const rest = read('index.html')
    .replace(/^<!doctype html>/i, '')
    .replace(TAG, (tag, script, name) => {
      const kind = script ?? name;
      if (kind === undefined) return ''; // 題と、閉じるタグ
      const attributes = [...tag.matchAll(ATTRIBUTE)].map(([, key = '', value = '']) => /** @type {const} */ ([key, value]));
      const { type, src, rel, href, id, content = '' } = Object.fromEntries(attributes);
      const isKnown = attributes.every(([key]) => ATTRIBUTES[kind]?.includes(key)) && new Set(attributes.map(([key]) => key)).size === attributes.length;
      /** @type {readonly [string, string | undefined, RegExp] | undefined} */
      const file = kind === 'script' ? ['script', type === 'module' ? src : undefined, SCRIPT] : kind === 'link' ? [rel ?? '', href, LINKS[rel ?? '']?.form ?? /$^/] : undefined;
      if (file !== undefined) {
        const [use, address = '', form] = file;
        const path = address.startsWith(base) ? address.slice(base.length) : '';
        if (!form.test(path)) problems.push(`index.html が、決めた場所にないものを読んでいる: ${tag}`);
        else if (!isFilled(path)) problems.push(`index.html の読む ${address} が無い`);
        else if (kind === 'link' && type !== undefined && type !== LINKS[use]?.type) problems.push(`index.html が、種類の違うものとして読んでいる: ${tag}`);
        else {
          found.add(use);
          if (use === 'script') main = path;
        }
      }
      if (kind === 'meta') {
        const names = attributes.filter(([key]) => key !== 'content');
        const [[key, value] = ['', '']] = names;
        const name = `${key}="${value}"`;
        if (names.length !== 1) problems.push(`index.html に、名前がちょうど 1 つでない meta がある: ${tag}`);
        else if (metas.has(name)) problems.push(`index.html に、同じ名前の meta が 2 つある: ${name}`);
        else metas.set(name, content);
      }
      if (id === 'root') found.add('root');
      if (!isKnown) problems.push(`index.html に、決めていない属性がある: ${tag}`);
      return '';
    });
  const left = rest.indexOf('<');
  if (left >= 0) problems.push(`index.html に、決めていない書き方がある: ${rest.slice(left, left + 80)}`);
  if (!found.has('script')) problems.push('index.html がスクリプトを読んでいない');
  if (!found.has('stylesheet')) problems.push('index.html がスタイルを読んでいない');
  if (!found.has('root')) problems.push('index.html に、画面を描く場所（id="root"）が無い');

  // リンクの見出し。無くても、間違っていても、サイトを開いただけでは気づかない
  for (const [name, value] of PREVIEW) {
    const written = metas.get(name)?.trim() ?? '';
    if (written === '') problems.push(`リンクの見出し ${name} が無いか、空`);
    else if (value !== null && written !== value) problems.push(`リンクの見出し ${name} が ${value} でない: ${written}`);
  }
  const size = sizeOf(CARD.file);
  if (size === null) problems.push(`リンクの画像 ${CARD.file} が無いか、PNG でない`);
  else if (size.width !== CARD.width || size.height !== CARD.height) problems.push(`リンクの画像 ${CARD.file} が ${CARD.width}×${CARD.height} でない: ${size.width}×${size.height}`);

  // 表示は、もとの文と照らし合わせる
  for (const [name = '', from = '', place = ''] of LICENSES) {
    const original = readFileSync(new URL(`../${from}`, import.meta.url), 'utf8');
    const text = read(place);
    // third-party-licenses.md は、部品ごとに「## 名前 - 版 (種類)」の見出しがある
    const section = place.endsWith('.md') ? (text.split(/^## /m).find((each) => each.startsWith(`${name} - `)) ?? '') : text;
    if (!section.includes(original)) problems.push(`${place} に、${name} の表示が無い`);
  }

  // 音の部品は、画面が開いた後に読むので、無くても、押すまで気づかない
  /** @type {Map<string, string>} */
  const sounds = new Map();
  for (const name of SOUND) {
    const parts = files.filter((file) => file.startsWith(`assets/${name}-`));
    const [part = ''] = parts;
    if (parts.length === 1 && isFilled(part)) sounds.set(name, part);
    else problems.push(`音の部品 ${name} が、ちょうど 1 つ無い`);
  }
  // スクリプトの構文を読むのは、ほかに問題が無いときだけ（読み取る道具の用意に、時間がかかる）
  if (problems.length === 0) {
    const page = await inspect(read(main));
    if (page === null) problems.push(`${main} が、JavaScript として読めない`);
    for (const [name, part] of sounds) {
      const inside = await inspect(read(part));
      // 画面のスクリプトの中の文字列 1 つが、置いた場所と、ちょうど同じ。前後に余分な文字が付いていても、読めない（1F-02）
      if (page !== null && !page.strings.has(`${base}${part}`)) problems.push(`画面のスクリプトが、音の部品 ${base}${part} を読んでいない`);
      if (inside === null) problems.push(`音の部品 ${name} が、JavaScript として読めない`);
      // 部品の中から、ほかのファイルは読まない。AudioWorklet では、読めないブラウザーがある
      else if (inside.isLoading) problems.push(`音の部品 ${name} が、ほかのファイルを読んでいる`);
    }
  }
}

for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exitCode = 1;
else console.log(`${dir} は公開できます（${base}）`);
