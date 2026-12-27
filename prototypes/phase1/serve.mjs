// 作ったものを、GitHub Pages と同じ条件（サブフォルダー、特別なヘッダー無し）で出す。POST /result で届いた結果を書き出す
import { readFile } from 'node:fs/promises'; import { createServer } from 'node:http'; import { join, normalize } from 'node:path';
const [folder, port] = process.argv.slice(2); const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://x');
  if (request.method === 'POST') { let body = ''; for await (const part of request) body += part; console.log(request.headers['user-agent'].split(' ').at(-1), body); response.end(); return; }
  const path = normalize(pathname.replace(/^\/acoustic-lens\//, '/')); const file = path.endsWith('/') ? `${path}index.html` : path;
  try { const data = await readFile(join(folder, file)); response.setHeader('content-type', types[file.split('.').at(-1)] ?? 'application/octet-stream'); response.end(data); } catch { response.statusCode = 404; response.end(); }
}).listen(Number(port), '127.0.0.1');
