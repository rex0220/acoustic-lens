// ページを 1 枚撮る。使い方: node shoot.mjs URL 幅 高さ 書き出し先
import { launch } from './chrome.mjs';
const [url, width, height, file] = process.argv.slice(2); const chrome = await launch();
try { await chrome.size(Number(width), Number(height)); await chrome.open(url); await chrome.shot(file); console.log(chrome.errors); } finally { await chrome.close(); }
