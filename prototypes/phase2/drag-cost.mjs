// drag-cost.js を、画面なしの Chrome で動かす。使い方: node prototypes/phase2/drag-cost.mjs
import { readFileSync } from 'node:fs'; import { launch } from '../phase1/chrome.mjs';
const page = await launch(); await page.size(1280, 800); await page.open('http://127.0.0.1:4427/acoustic-lens/'); await new Promise((ok) => setTimeout(ok, 500));
console.log(await page.run(`(async () => { ${readFileSync(new URL('drag-cost.js', import.meta.url), 'utf8')} })()`)); await page.close();
