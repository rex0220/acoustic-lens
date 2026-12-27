// 音の側の試作（audio/）を、画面なしの Chrome で動かす（音は消してある）。引数は、作ったものを出している URL
import { launch } from './chrome.mjs';
const chrome = await launch();
try {
  await chrome.open(process.argv[2]); await chrome.run("document.getElementById('go').click()");
  let result = null; for (let i = 0; i < 150 && !result; i += 1) { await new Promise((ok) => setTimeout(ok, 300)); result = await chrome.run('window.result ?? null'); }
  console.log(JSON.stringify(result, null, 1), chrome.errors);
} finally { await chrome.close(); }
