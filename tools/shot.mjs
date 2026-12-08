// Screenshot helper: node tools/shot.mjs "<query>" <name> [waitSeconds] [jsToEval]
// Opens the dev server page, waits, optionally evaluates JS, saves .playwright-mcp/<name>.png,
// prints state, fps and console errors, and always closes the browser. Hard limit 45 s.
import { chromium } from 'playwright';
const [query = '', name = 'shot', wait = '2', js = ''] = process.argv.slice(2);
const base = process.env.LR_URL || 'http://localhost:5391/';
let browser;
const kill = setTimeout(async () => { console.log('TIMEOUT'); try { await browser?.close(); } catch {} process.exit(2); }, 45000);
try {
  browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  page.on('console', (m) => { if (['error','warning','info'].includes(m.type())) errs.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0, 400)));
  await page.goto(base + (query ? '?' + query : ''), { waitUntil: 'load', timeout: 15000 });
  await page.waitForFunction(() => window.__lr, null, { timeout: 10000 });
  if (js) { const r = await page.evaluate(js); if (r !== undefined) console.log("eval:", r); }
  await page.waitForTimeout(parseFloat(wait) * 1000);
  await page.screenshot({ path: `.playwright-mcp/${name}.png` });
  const st = await page.evaluate(() => ({ ...window.__lr.state(), fps: Math.round(window.__lr.fps()), info: window.__lr.info() }));
  console.log(JSON.stringify(st, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
  if (errs.length) console.log('CONSOLE:', errs.slice(0, 8).join('\n'));
} catch (e) { console.log('ERROR', String(e).slice(0, 500)); process.exitCode = 1; }
finally { clearTimeout(kill); try { await browser?.close(); } catch {} }
