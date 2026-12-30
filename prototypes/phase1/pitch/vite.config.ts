// 出口を確かめるページだけの設定。動かし方: npx vite prototypes/phase1/pitch。読んだ値は、この画面にも 1 行ずつ出る（控えるときは、出力をファイルへ）
import { defineConfig, type Connect } from 'vite';
const receive: Connect.NextHandleFunction = (request, response, next) => {
  if (request.method !== 'POST' || !request.url?.endsWith('/result')) return next();
  let text = ''; request.on('data', (part) => { text += part; }); request.on('end', () => { console.log(`RESULT ${JSON.stringify(JSON.parse(text))}`); response.end('ok'); });
};
export default defineConfig({ base: '/acoustic-lens/', plugins: [{ name: 'result', configureServer: (server) => { server.middlewares.use(receive); }, configurePreviewServer: (server) => { server.middlewares.use(receive); } }] });
