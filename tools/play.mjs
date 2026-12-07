// Play the build with real key presses and save frames.
//   node tools/play.mjs "<query>" '<steps json>'
// steps: [{"key":"Enter"}, {"hold":"KeyD","ms":900}, {"down":"KeyW"}, {"up":"KeyW"}, {"wait":1500}, {"shot":"name"}]
// Frames go to .playwright-mcp/<name>.png. Prints the game state after each shot. Hard limit 55 s; always closes the browser.
import { chromium } from 'playwright';
const [query = '', stepsJson = '[]'] = process.argv.slice(2);
const base = process.env.LR_URL || 'http://localhost:5391/';
let browser;
const kill = setTimeout(async () => { console.log('TIMEOUT'); try { await browser?.close(); } catch {} process.exit(2); }, 55000);
try {
  const steps = JSON.parse(stepsJson);
  browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
  await page.goto(base + (query ? '?' + query : ''), { waitUntil: 'load', timeout: 15000 });
  await page.waitForFunction(() => window.__lr, null, { timeout: 15000 });
  await page.waitForTimeout(2500);
  for (const s of steps) {
    if (s.key) await page.keyboard.press(s.key);
    else if (s.hold) { await page.keyboard.down(s.hold); await page.waitForTimeout(s.ms || 300); await page.keyboard.up(s.hold); }
    else if (s.down) await page.keyboard.down(s.down);
    else if (s.up) await page.keyboard.up(s.up);
    else if (s.wait) await page.waitForTimeout(s.wait);
    else if (s.shot) {
      await page.screenshot({ path: `.playwright-mcp/${s.shot}.png` });
      const st = await page.evaluate(() => { const t = window.__lr.state(); return { mode: t.mode, z: Math.round(t.z), kmh: Math.round(t.speed * 3.6), ground: t.ground, wipes: t.wipes, score: t.score, lit: t.lit, clock: Math.round(t.clock), fps: Math.round(window.__lr.fps()) }; });
      console.log(s.shot, JSON.stringify(st));
    }
  }
} catch (e) { console.log('ERROR', String(e).slice(0, 400)); process.exitCode = 1; }
finally { clearTimeout(kill); try { await browser?.close(); } catch {} }
