import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { SAMPLES } from '../src/samples';
import { TEXTS } from '../src/text';
import { hertz } from '../src/text/format';
import { sourceOf } from '../src/ui/model/source';

// 公開のしくみ（REL-01・REL-02・REL-04・TST-04、docs/architecture.md 5.15・6.9）。Reactor Lens のテストを写して直した。ライセンスの表示を置くところは release.test.ts

const root = fileURLToPath(new URL('..', import.meta.url));

describe('公開のワークフロー（REL-01・TST-04）', () => {
  const text = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
  const jobs = text.slice(text.indexOf('\njobs:'));
  const [toTest, toDeploy] = [jobs.indexOf('\n  test:'), jobs.indexOf('\n  deploy:')];
  const [check, test, deploy] = [jobs.slice(0, toTest), jobs.slice(toTest, toDeploy), jobs.slice(toDeploy)];
  const runsOf = (job: string) => [...job.matchAll(/^ {8}run: (.+)$/gm)].map(([, command]) => command);
  /** リポジトリが非公開の間は、公開しない */
  const ON_MAIN = "if: github.event_name == 'push' && github.ref == 'refs/heads/main' && !github.event.repository.private";
  const ARCH = 'test "$(node -p process.arch)" = "${{ matrix.cpu }}"';
  /** 公開するものを渡すのは、2 台のうち 1 台だけ */
  const ONCE = ON_MAIN.replace('if: ', "if: matrix.cpu == 'x64' && ");

  it('仕事は 3 つ。確かめの 2 つは、x64 と arm64 で走らせ、どれかが失敗しても、ほかは終わりまで見る', () => {
    expect([...jobs.matchAll(/^ {2}(\w+):$/gm)].map(([, name]) => name)).toEqual(['check', 'test', 'deploy']);
    for (const job of [check, test]) {
      expect([...job.matchAll(/- cpu: (\S+)\n {12}os: (\S+)\n/g)].map(([, cpu, os]) => [cpu, os])).toEqual([
        ['x64', 'ubuntu-24.04'],
        ['arm64', 'ubuntu-24.04-arm'],
      ]);
      expect(job).toMatch(/^ {4}runs-on: \$\{\{ matrix\.os \}\}$/m);
      expect(job).toMatch(/^ {6}fail-fast: false$/m);
    }
    expect(text).not.toMatch(/exclude:/);
  });

  it('テストは、分けた数だけの番号を、2 つの CPU ですべて動かす。1 つでも欠けたら落ちる', () => {
    expect(/^ {8}cpu: \[(.+)\]$/m.exec(test)?.[1]).toBe('x64, arm64');
    const parts = /^ {8}part: \[(.+)\]$/m.exec(test)![1]!.split(', ').map(Number);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts).toEqual(parts.map((_, i) => i + 1));
    expect(runsOf(test)).toEqual([ARCH, 'npm ci', `npm run test -- --shard=\${{ matrix.part }}/${parts.length}`]);
    expect(test).toContain(`name: Test (\${{ matrix.cpu }}, \${{ matrix.part }}/${parts.length})`);
    expect(test).not.toMatch(/\bif: /); // 条件を付けて飛ばさない
  });

  it('CPU・型検査・lint・ビルド・dist の確かめを、この順に行う。失敗を見逃す書き方は無い', () => {
    expect(runsOf(check)).toEqual([ARCH, 'npm ci', 'npm run typecheck', 'npm run lint', 'npm run build', 'node scripts/check-dist.mjs dist --base /acoustic-lens/']);
    expect(check).toContain('VITE_BASE_PATH: /acoustic-lens/');
    expect(text).not.toMatch(/continue-on-error|always\(\)|failure\(\)|\|\| true/);
    // 確かめる手順に、条件を付けて飛ばさない。条件があるのは、公開するものを渡す手順だけ
    expect(check.match(/\bif: .+/g)).toEqual([ONCE]);
    expect(check.indexOf(ONCE)).toBeGreaterThan(check.indexOf('check-dist.mjs'));
  });

  it('公開は、すべての確かめが通った後、main への push のときだけ', () => {
    expect(deploy).toMatch(/^ {4}needs: \[check, test\]$/m);
    // 置くのは、いちばん新しい main だと確かめてから
    expect(deploy.match(/\bif: .+/g)).toEqual([ON_MAIN, "if: steps.latest.outputs.publish == 'true'"]);
    expect(deploy).toMatch(/if: steps\.latest\.outputs\.publish == 'true'\n {8}uses: actions\/deploy-pages@v5\n/);
    expect(deploy).toMatch(/ {8}id: latest\n {8}run: \|\n/);
    // 公開の権限は、公開の処理だけが持つ
    expect(text.match(/^.*: (?:read|write)$/gm)?.map((line) => line.trim())).toEqual(['contents: read', 'pages: write', 'id-token: write']);
    expect(check + test).not.toContain('permissions:');
    expect(deploy).toMatch(/environment:\n {6}name: github-pages\n/);
  });

  it('使う Actions と、渡すフォルダーが決めたとおり。同じブランチのものは、順に走らせる', () => {
    expect([...text.matchAll(/uses: (.+)$/gm)].map(([, name]) => name)).toEqual([
      'actions/checkout@v7',
      'actions/setup-node@v7',
      'actions/upload-pages-artifact@v5',
      'actions/checkout@v7',
      'actions/setup-node@v7',
      'actions/deploy-pages@v5',
    ]);
    expect(check).toMatch(/upload-pages-artifact@v5\n {8}with:\n {10}path: dist\n/);
    // どのブランチの push と pull request でも走る。取り出した後に、書き込める鍵を残さない
    expect(text).toMatch(/^on:\n {2}push:\n {4}branches: \['\*\*'\]\n {2}pull_request:\n\n/m);
    for (const job of [check, test]) {
      expect(job).toMatch(/^ {10}persist-credentials: false$/m);
      expect(job).toMatch(/^ {10}node-version: 24$/m);
    }
    expect(text).toMatch(/^concurrency:\n {2}group: ci-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: false$/m);
  });
});

describe('古い版を公開しない確かめ（REL-01）', () => {
  const work = mkdtempSync(join(tmpdir(), 'acoustic-lens-latest-'));
  afterAll(() => rmSync(work, { recursive: true }));
  const text = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
  const script = /id: latest\n {8}run: \|\n((?: {10}.*\n)+)/.exec(text)![1]!.replace(/^ {10}/gm, '');
  /** 手元の人の設定を読まない */
  const env = { PATH: process.env['PATH'], GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.invalid' };
  // GitHub の代わりにする、手元のリポジトリ
  const server = join(work, 'owner/repo');
  const git = (...args: readonly string[]): string => {
    const { status, stdout, stderr } = spawnSync('git', ['-C', server, ...args], { encoding: 'utf8', env });
    if (status !== 0) throw new Error(stderr);
    return stdout.trim();
  };
  mkdirSync(server, { recursive: true });
  git('init', '--quiet', '--bare');
  const tree = git('hash-object', '-t', 'tree', '-w', '/dev/null');
  const commit = (message: string, ...parents: readonly string[]): string => git('commit-tree', tree, '-m', message, ...parents.flatMap((parent) => ['-p', parent]));
  const old = commit('古い');
  const latest = commit('新しい', old);
  const other = commit('別のブランチ', latest);
  git('update-ref', 'refs/heads/main', latest);
  git('update-ref', 'refs/heads/other', other);

  /** GitHub と同じ `bash -e` で動かす。publish が無ければ、公開しない */
  const run = (sha: string, { ref = 'refs/heads/main', place = work } = {}) => {
    const output = join(work, 'output');
    writeFileSync(output, '');
    const { status, stdout } = spawnSync('bash', ['-e', '-c', script], { env: { ...env, GITHUB_SERVER_URL: `file://${place}`, GITHUB_REPOSITORY: 'owner/repo', GITHUB_SHA: sha, GITHUB_REF: ref, GITHUB_OUTPUT: output }, encoding: 'utf8' });
    return { status, output: readFileSync(output, 'utf8'), stdout };
  };

  const PUBLISHED = { status: 0, output: 'publish=true\n', stdout: '' };
  /** 公開せずに終わる。どの実行が、なぜ止まったかを知らせる */
  const skipped = (sha: string, ref = 'refs/heads/main') => ({ status: 0, output: '', stdout: `::notice::Not published. This run is for ${sha} on ${ref}. The latest commit on refs/heads/main is ${latest}.\n` });

  it('いちばん新しい main だけを公開する。古い実行のやり直しと、別のブランチは、公開せずに終わる', () => {
    expect(run(latest)).toEqual(PUBLISHED);
    for (const sha of [old, other]) expect(run(sha)).toEqual(skipped(sha));
  });

  it('main と同じコミットでも、`Main` というブランチなら公開しない', () => {
    expect(run(latest, { ref: 'refs/heads/Main' })).toEqual(skipped(latest, 'refs/heads/Main'));
  });

  it.each(['refs/tags/x/refs/heads/main', 'refs/heads/x/refs/heads/main', 'refs/heads/refs/heads/main'])('%s があっても、答えは変わらない', (name) => {
    git('update-ref', name, old);
    expect(git('ls-remote', '.', 'refs/heads/main').split('\n')).toHaveLength(2);
    expect(run(latest)).toEqual(PUBLISHED);
    expect(run(old)).toEqual(skipped(old));
    // main が無ければ、似た名前のものを main とみなさずに、失敗する
    git('update-ref', '-d', 'refs/heads/main');
    expect(run(old)).toEqual({ status: 1, output: '', stdout: '' });
    git('update-ref', 'refs/heads/main', latest);
    git('update-ref', '-d', name);
  });

  it('問い合わせに失敗したら、公開せずに失敗する', () => {
    expect(run(latest, { place: join(work, 'nowhere') })).toEqual({ status: 1, output: '', stdout: '' });
  });
});

/** 本物の `index.html` の、`meta` の行 */
const METAS = [...readFileSync(join(root, 'index.html'), 'utf8').matchAll(/<meta [^>]*>/g)].map(([tag]) => tag);
/** 見出しの中身。名前は、`og:title` のように、属性の中だけ */
const previewOf = (name: string): string => METAS.map((tag) => new RegExp(`^<meta (?:name|property)="${name}" content="([^"]*)" />$`).exec(tag)?.[1]).find((content) => content !== undefined)!;
const CARD = readFileSync(join(root, 'public/card.png'));

describe('リンクの見出し（REL-04）', () => {
  it('題名はページの題、説明はページの説明と同じ。日本語と英語の両方で書く', () => {
    const page = readFileSync(join(root, 'index.html'), 'utf8');
    expect([previewOf('og:title'), previewOf('og:site_name')]).toEqual([/<title>(.*)<\/title>/.exec(page)![1], 'Acoustic Lens']);
    expect(previewOf('og:description')).toBe(previewOf('description'));
    expect(previewOf('description')).toMatch(/弦と管の中の波[\s\S]*waves in strings and pipes/);
  });

  it('画像の説明に、本物の画面にある数だけを書く。使わない言葉が無い', () => {
    const alt = previewOf('og:image:alt');
    const pitches = (['open-pipe-1', 'closed-pipe-1'] as const).map((id) => hertz(sourceOf(SAMPLES[id]).run.bodies[0]!.fundamental));
    expect(alt.match(/[\d.]*\d(?: Hz)?/g)).toEqual(pitches);
    for (const word of ['左の端を閉じた管', '音圧の低い波が、左へ', '開管の', '閉管の', TEXTS.ja.values.tabs.compare]) expect(alt).toContain(word);
    for (const tag of METAS) expect(tag).not.toMatch(/初めて|唯一|for the first time|the only\b/i);
  });

  it('画像は、書いた大きさの PNG', () => {
    expect([CARD.readUInt32BE(16), CARD.readUInt32BE(20)]).toEqual([Number(previewOf('og:image:width')), Number(previewOf('og:image:height'))]);
    expect(CARD.length).toBeLessThan(300_000);
  });
});

describe('dist の確かめ（REL-01・REL-02・REL-04）', () => {
  const work = mkdtempSync(join(tmpdir(), 'acoustic-lens-dist-'));
  afterAll(() => rmSync(work, { recursive: true }));
  const good = join(work, 'good');
  const original = (name: string): string => readFileSync(join(root, 'node_modules', name, 'LICENSE'), 'utf8');
  const own = readFileSync(join(root, 'LICENSE'), 'utf8');
  const license = (name: string): string => `## ${name} - 1.0.0 (MIT)\n\n${original(name)}\n\n`;
  const HEAD = `${METAS.join('\n')}<link rel="icon" type="image/svg+xml" href="/acoustic-lens/favicon.svg" /><title>題 A</title>`;
  const LOADS = '<script type="module" crossorigin src="/acoustic-lens/assets/index-a_B-1.js"></script><link rel="stylesheet" crossorigin href="/acoustic-lens/assets/index-c.css">';
  const PAGE = `<!doctype html>\n<html lang="ja"><head>${HEAD}${LOADS}</head><body><div id="root"></div></body></html>\n`;
  mkdirSync(join(good, 'assets'), { recursive: true });
  const files = {
    'index.html': PAGE,
    'favicon.svg': '<svg/>',
    'card.png': CARD,
    'license.txt': own,
    'third-party-licenses.md': `# Licenses\n\n${['react-dom', 'react', 'scheduler'].map(license).join('')}`,
    'tailwindcss-license.txt': original('tailwindcss'),
    'assets/index-a_B-1.js': 'const a=`/acoustic-lens/assets/speaker-B-2.js`;new Worker(new URL(`/acoustic-lens/assets/maker-A_1.js`,``+import.meta.url))',
    'assets/index-c.css': 'x',
    'assets/maker-A_1.js': 'x',
    'assets/speaker-B-2.js': 'x',
  };
  for (const [name, content] of Object.entries(files)) writeFileSync(join(good, name), content);
  const run = (dir: string, base = '/acoustic-lens/') => {
    const { status, stderr } = spawnSync(process.execPath, [join(root, 'scripts/check-dist.mjs'), dir, '--base', base], { encoding: 'utf8' });
    return { status, stderr };
  };
  let count = 0;
  /** そろったものを写し、1 か所だけ変える。content が null なら消す */
  const broken = (name: string, content: string | Buffer | null) => {
    const dir = join(work, `broken-${(count += 1)}`);
    cpSync(good, dir, { recursive: true });
    mkdirSync(join(dir, name, '..'), { recursive: true });
    if (content === null) rmSync(join(dir, name));
    else writeFileSync(join(dir, name), content);
    return run(dir);
  };

  it('そろっていれば通る', () => {
    expect(run(good)).toEqual({ status: 0, stderr: '' });
  });

  it('タグの中は、HTML の空白のどれで区切っても通る', () => {
    for (const space of ['\t', '\n', '\f', '\r', ' \n  ']) {
      const spaced = PAGE.replaceAll(/<(?:script|link|div)[^>]*>/g, (tag) => tag.replaceAll(' ', space));
      expect(broken('index.html', spaced)).toEqual({ status: 0, stderr: '' });
    }
  });

  /** 読む場所か、その印が違うもの */
  const ELSEWHERE = '決めた場所にないものを読んでいる';
  /** 種類（`type`）が違うもの */
  const KIND = '種類の違うものとして読んでいる';
  /** 決めたタグの形でないもの */
  const UNKNOWN = '決めていない書き方がある';
  const APP = '/acoustic-lens/assets/index-a_B-1.js';
  /** HTML の空白でない文字で区切ったもの。ブラウザーは、スクリプトとも、描く場所とも読まない */
  const SPLIT = ['\u00a0', '\v', '\u3000'].flatMap((space) =>
    ['<script ', '" crossorigin src', '<div ', 'id="root">'].map((from): [string, string | null, string] => ['index.html', PAGE.replace(from, from.endsWith('>') ? `id="root"${space}>` : from.replace(' ', space)), UNKNOWN]),
  );
  it.each([
    ['index.html', null, 'index.html が無い'],
    ['index.html', PAGE.replaceAll('/acoustic-lens/', '/'), ELSEWHERE],
    ['index.html', PAGE.replace('/acoustic-lens/assets/index-c.css', 'https://example.com/a.css'), ELSEWHERE],
    ['index.html', PAGE.replace('/acoustic-lens/favicon.svg', '/acoustic-lens/../good/favicon.svg'), ELSEWHERE],
    ['index.html', PAGE.replace('/acoustic-lens/favicon.svg', '//example.com/acoustic-lens/favicon.svg'), ELSEWHERE],
    ['index.html', PAGE.replace('/acoustic-lens/favicon.svg', '/ACOUSTIC-LENS/favicon.svg'), ELSEWHERE],
    ['index.html', PAGE.replace(' type="module"', ''), ELSEWHERE],
    ['index.html', PAGE.replace('type="module"', 'type="text/plain"'), ELSEWHERE],
    ['index.html', PAGE.replace('rel="stylesheet"', 'rel="preload"'), ELSEWHERE],
    ['index.html', PAGE.replace('rel="stylesheet"', 'rel="constructor"'), ELSEWHERE],
    // 種類が違うと、ブラウザーは、読んでも使わない（Reactor Lens の 1F-02）
    ['index.html', PAGE.replace('rel="stylesheet"', 'rel="stylesheet" type="text/plain"'), KIND],
    ['index.html', PAGE.replace('rel="stylesheet"', 'rel="stylesheet" type=""'), KIND],
    ['index.html', PAGE.replace('image/svg+xml', 'text/css'), KIND],
    // 別の種類のファイルを読む
    ['index.html', PAGE.replace(APP, '/acoustic-lens/favicon.svg'), ELSEWHERE],
    ['index.html', PAGE.replace(APP, '/acoustic-lens/assets/index-c.css'), ELSEWHERE],
    ['index.html', PAGE.replace('/acoustic-lens/assets/index-c.css', APP), ELSEWHERE],
    ['index.html', PAGE.replace('/acoustic-lens/favicon.svg', '/acoustic-lens/license.txt'), ELSEWHERE],
    ['index.html', PAGE.replace(/<script.*<\/script>/, ''), 'スクリプトを読んでいない'],
    ['index.html', PAGE.replace(/<link rel="stylesheet"[^>]*>/, ''), 'スタイルを読んでいない'],
    ['index.html', PAGE.replace('id="root"', 'id="app"'), '画面を描く場所'],
    // 決めたもののほかは、読み解かずに断る。引用符の中の `>` で、読み違えない
    ['index.html', PAGE.replace('</body>', '<img alt=">" src="https://example.org/a"></body>'), UNKNOWN],
    ['index.html', PAGE.replace('</body>', '<img src="https://example.com/a.png"></body>'), UNKNOWN],
    ['index.html', PAGE.replace('</body>', '<iframe srcdoc="x"></iframe></body>'), UNKNOWN],
    ['index.html', PAGE.replace('</body>', '<SCRIPT src="https://example.com/a.js"></SCRIPT></body>'), UNKNOWN],
    ['index.html', PAGE.replace('</body>', '<script>1</script></body>'), UNKNOWN],
    ['index.html', PAGE.replace('<div id="root">', "<div id='root'>"), UNKNOWN],
    ['index.html', PAGE.replace(/<script.*<\/script>/, '<!-- $& -->'), UNKNOWN],
    ['index.html', PAGE.replace('</head>', '<!--x--></head>'), UNKNOWN],
    ['index.html', PAGE.replace(/<script.*<\/script>/, '<title>$&</title>'), UNKNOWN],
    ['index.html', PAGE.replace('<div ', '<div onclick="1" '), '決めていない属性がある'],
    ['index.html', PAGE.replace('<div ', '<div id="other" '), '決めていない属性がある'],
    ['index.html', PAGE.replace('<div ', '<div hidden '), '決めていない属性がある'],
    ['index.html', PAGE.replace('</head>', '<meta http="1" /></head>'), '決めていない属性がある'],
    ['index.html', PAGE.replace('</head>', '<meta http-equiv="refresh" content="0" /></head>'), UNKNOWN],
    ...SPLIT,
    ['assets/index-c.css', 'a{background:url(https://example.com/a.png)}', 'ほかのファイルを読んでいる'],
    ['assets/index-c.css', '@import "https://example.com/a.css";', 'ほかのファイルを読んでいる'],
    ['license.txt', null, 'Acoustic Lens の表示が無い'],
    ['license.txt', own.replace('rex0220', 'someone'), 'Acoustic Lens の表示が無い'],
    ['tailwindcss-license.txt', null, 'tailwindcss の表示が無い'],
    ['tailwindcss-license.txt', original('tailwindcss').slice(0, 400), 'tailwindcss の表示が無い'],
    ['favicon.svg', null, 'favicon.svg が無い'],
    ['assets/index-a_B-1.js', null, 'index-a_B-1.js が無い'],
    ['assets/index-c.css', '', 'index-c.css が無い'],
    ['third-party-licenses.md', null, 'react の表示が無い'],
    ['third-party-licenses.md', files['third-party-licenses.md'].replace(license('react'), ''), 'に、react の表示が無い'],
    ['third-party-licenses.md', files['third-party-licenses.md'].replace(license('react-dom'), ''), 'に、react-dom の表示が無い'],
    ['third-party-licenses.md', files['third-party-licenses.md'].replace(license('scheduler'), '## scheduler - 1.0.0 (MIT)\n'), 'scheduler の表示が無い'],
    // 音の部品。画面のスクリプトが、置いた場所のとおりに読む
    ['assets/maker-A_1.js', null, '音の部品 maker が、ちょうど 1 つ無い'],
    ['assets/speaker-B-2.js', '', '音の部品 speaker が、ちょうど 1 つ無い'],
    ['assets/speaker-C.js', 'x', '音の部品 speaker が、ちょうど 1 つ無い'],
    ['assets/index-a_B-1.js', files['assets/index-a_B-1.js'].replace('/acoustic-lens/assets/speaker', '/assets/speaker'), '音の部品 /acoustic-lens/assets/speaker-B-2.js を読んでいない'],
    ['assets/index-a_B-1.js', files['assets/index-a_B-1.js'].replace('maker-A_1', 'maker-A_2'), '音の部品 /acoustic-lens/assets/maker-A_1.js を読んでいない'],
    // 前後に余分な文字が付いた場所や、部品の名前が文の中に出てくるだけでは、読んだことにならない（1F-02）
    ['assets/index-a_B-1.js', files['assets/index-a_B-1.js'].replace('/acoustic-lens/assets/maker', '/wrong/acoustic-lens/assets/maker'), '音の部品 /acoustic-lens/assets/maker-A_1.js を読んでいない'],
    ['assets/index-a_B-1.js', files['assets/index-a_B-1.js'].replace('speaker-B-2.js', 'speaker-B-2.jsx'), '音の部品 /acoustic-lens/assets/speaker-B-2.js を読んでいない'],
    ['assets/index-a_B-1.js', `${files['assets/index-a_B-1.js'].replace('maker-A_1', 'maker-A_2')}// /acoustic-lens/assets/maker-A_1.js`, '音の部品 /acoustic-lens/assets/maker-A_1.js を読んでいない'],
    ['assets/index-a_B-1.js', `${files['assets/index-a_B-1.js']}{`, 'assets/index-a_B-1.js が、JavaScript として読めない'],
    // どの書き方で読み込んでも、構文が壊れていても、気づく（1F-03）
    ...['import{a}from"./index-a_B-1.js"', 'import"./a.js"', 'export{x}from"./missing.js"', 'export*from"./missing.js"', 'const a=()=>import("./a.js")', 'self.importScripts("a.js")', 'importScripts("a.js")'].flatMap((code) =>
      ['maker-A_1', 'speaker-B-2'].map((part): [string, string | null, string] => [`assets/${part}.js`, code, `音の部品 ${part.split('-')[0]} が、ほかのファイルを読んでいる`])),
    ['assets/maker-A_1.js', '{', '音の部品 maker が、JavaScript として読めない'],
    ['assets/speaker-B-2.js', 'const a=', '音の部品 speaker が、JavaScript として読めない'],
    ['assets/other-1.js', 'x', '公開しないはずのファイルがある: assets/other-1.js'],
    ['prototypes/viewer.html', 'x', '公開しないはずのファイルがある: prototypes/viewer.html'],
    ['assets/index-a_B-1.js.map', 'x', '公開しないはずのファイルがある: assets/index-a_B-1.js.map'],
  ])('%s を壊すと、見つける（%#）', (name, content, message) => {
    const { status, stderr } = broken(name, content);
    expect(status).toBe(1);
    expect(stderr).toContain(message);
  });

  /** 名前の `meta` を、別のものに替える */
  const swapped = (name: string, to: (tag: string) => string): string => {
    const tag = METAS.find((each) => each.includes(`="${name}"`))!;
    expect(PAGE.split(tag)).toHaveLength(2);
    return PAGE.replace(tag, () => to(tag));
  };
  const PREVIEW = ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'og:locale', 'twitter:card'];
  const contentOf = (content: string) => (tag: string): string => tag.replace(/content="[^"]*"/, `content="${content}"`);
  it.each(PREVIEW)('リンクの見出し %s が、無くても、空でも、2 つあっても、見つける（REL-04）', (name) => {
    for (const to of [() => '', contentOf(''), contentOf(' \n')]) expect(broken('index.html', swapped(name, to))).toEqual({ status: 1, stderr: expect.stringMatching(new RegExp(`^リンクの見出し \\w+="${name}" が無いか、空\n$`)) });
    expect(broken('index.html', swapped(name, (tag) => `${tag}${tag}`))).toEqual({ status: 1, stderr: expect.stringMatching(new RegExp(`^index.html に、同じ名前の meta が 2 つある: \\w+="${name}"\n$`)) });
  });

  /** 途中で切れた PNG。`IDAT` までは、本物と同じ */
  const CUT = CARD.subarray(0, CARD.length - 40);
  const sized = (width: number, height: number): Buffer => {
    const bytes = Buffer.from(CARD);
    bytes.writeUInt32BE(width, 16);
    bytes.writeUInt32BE(height, 20);
    bytes.writeUInt32BE(crc32(bytes.subarray(12, 29)), 29);
    return bytes;
  };
  /** PNG の部分 1 つ。長さと検査の値は、正しい */
  const chunk = (kind: string, data = Buffer.alloc(0)): Buffer => {
    const bytes = Buffer.concat([Buffer.alloc(4), Buffer.from(kind), data, Buffer.alloc(4)]);
    bytes.writeUInt32BE(data.length, 0);
    bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
    return bytes;
  };
  /** 初めの印と `IHDR` */
  const [IHDR, IEND] = [CARD.subarray(0, 33), chunk('IEND')];
  const turned = (at: number): Buffer => {
    const bytes = Buffer.from(CARD);
    bytes[at]! ^= 1;
    return bytes;
  };
  it.each<[what: string, name: string, content: string | Buffer | null, message: string]>([
    ['別の場所を指す og:url', 'index.html', swapped('og:url', contentOf('https://rex0220.github.io/array-lens/')), '見出し property="og:url" が https://rex0220.github.io/acoustic-lens/ でない'],
    ['終わりの / が無い og:url', 'index.html', swapped('og:url', contentOf('https://rex0220.github.io/acoustic-lens')), '見出し property="og:url" が'],
    ['途中から書いた画像の場所', 'index.html', swapped('og:image', contentOf('/acoustic-lens/card.png')), '見出し property="og:image" が'],
    ['暗号の無い画像の場所', 'index.html', swapped('og:image', contentOf('http://rex0220.github.io/acoustic-lens/card.png')), '見出し property="og:image" が'],
    ['違う幅', 'index.html', swapped('og:image:width', contentOf('1280')), '見出し property="og:image:width" が 1200 でない'],
    ['違う高さ', 'index.html', swapped('og:image:height', contentOf('600')), '見出し property="og:image:height" が 630 でない'],
    ['小さい画像の見せ方', 'index.html', swapped('twitter:card', contentOf('summary')), '見出し name="twitter:card" が summary_large_image でない'],
    ['property でなく name で書いた見出し', 'index.html', swapped('og:title', (tag) => tag.replace('property=', 'name=')), '見出し property="og:title" が無いか、空'],
    ['名前が 2 つある meta', 'index.html', swapped('og:title', (tag) => tag.replace('property=', 'name="title" property=')), '名前がちょうど 1 つでない meta がある'],
    ['名前の無い meta', 'index.html', swapped('og:title', (tag) => tag.replace(/property="[^"]*" /, '')), '名前がちょうど 1 つでない meta がある'],
    ['画像が無い', 'card.png', null, 'リンクの画像 card.png が無いか、PNG でない'],
    ['空の画像', 'card.png', '', 'リンクの画像 card.png が無いか、PNG でない'],
    ['PNG でない画像', 'card.png', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), CARD.subarray(4)]), 'リンクの画像 card.png が無いか、PNG でない'],
    ['途中で切れた画像', 'card.png', CUT, 'リンクの画像 card.png が無いか、PNG でない'],
    ['絵の無い画像（1bB-07）', 'card.png', Buffer.concat([IHDR, IEND]), 'リンクの画像 card.png が無いか、PNG でない'],
    ['絵の中身が空の画像', 'card.png', Buffer.concat([IHDR, chunk('IDAT'), IEND]), 'リンクの画像 card.png が無いか、PNG でない'],
    ['初めと終わりだけをつないだ画像', 'card.png', Buffer.concat([CARD.subarray(0, 34), CARD.subarray(-12)]), 'リンクの画像 card.png が無いか、PNG でない'],
    ['途中が 1 文字だけ違う画像', 'card.png', turned(70_000), 'リンクの画像 card.png が無いか、PNG でない'],
    ['終わりの印が無い画像', 'card.png', CARD.subarray(0, -12), 'リンクの画像 card.png が無いか、PNG でない'],
    ['後ろに余分のある画像', 'card.png', Buffer.concat([CARD, Buffer.from([0])]), 'リンクの画像 card.png が無いか、PNG でない'],
    ['2 つつないだ画像', 'card.png', Buffer.concat([CARD, CARD.subarray(8)]), 'リンクの画像 card.png が無いか、PNG でない'],
    ['横長の画像', 'card.png', sized(1280, 630), 'リンクの画像 card.png が 1200×630 でない: 1280×630'],
    ['縦だけが違う画像', 'card.png', sized(1200, 628), 'リンクの画像 card.png が 1200×630 でない: 1200×628'],
    ['縦と横が逆の画像', 'card.png', sized(630, 1200), 'リンクの画像 card.png が 1200×630 でない: 630×1200'],
  ])('%s を、見つける（REL-04）', (_, name, content, message) => {
    const { status, stderr } = broken(name, content);
    expect([status, stderr.trim().split('\n')]).toEqual([1, [expect.stringContaining(message), ...(message.includes('ちょうど 1 つでない') ? [expect.stringContaining('og:title')] : [])]]);
  });

  it('音の部品の場所は、画面が読むスクリプトの中だけを見る。読まない古いスクリプトに書いてあっても、通さない（1F-02）', () => {
    const dir = join(work, 'stale');
    cpSync(good, dir, { recursive: true });
    writeFileSync(join(dir, 'assets/index-old.js'), files['assets/index-a_B-1.js']);
    writeFileSync(join(dir, 'assets/index-a_B-1.js'), 'x');
    const { status, stderr } = run(dir);
    expect([status, stderr.trim().split('\n')]).toEqual([1, ['maker-A_1', 'speaker-B-2'].map((part) => `画面のスクリプトが、音の部品 /acoustic-lens/assets/${part}.js を読んでいない`)]);
  });

  it('音の部品に、読み込みでない import の字や、自分の書き出しがあっても通る（1F-03）', () => {
    for (const code of ['const a="import x";// import "./a.js"', 'const a=1;export{a}', 'const a=import.meta.url']) expect(broken('assets/maker-A_1.js', code)).toEqual({ status: 0, stderr: '' });
  });

  it('スタイルの種類は、正しく書いてあっても通る（Reactor Lens の 1F-02）', () => {
    expect(broken('index.html', PAGE.replace('rel="stylesheet"', 'rel="stylesheet" type="text/css"'))).toEqual({ status: 0, stderr: '' });
  });

  it('別の場所のために作ったものは通さない', () => {
    expect(run(good, '/other/').status).toBe(1);
  });

  it('置く場所を省くと、サイトの根に置くものとして見る', () => {
    for (const name of ['index.html', 'assets/index-a_B-1.js'] as const) writeFileSync(join(good, name), files[name].replaceAll(/(?<=["`])\/acoustic-lens\//g, '/'));
    expect(spawnSync(process.execPath, [join(root, 'scripts/check-dist.mjs'), good]).status).toBe(0);
  });
});
