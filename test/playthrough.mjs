// Automated playthrough: title to ending, driven with real key events.
// The page is opened with ?test so that time only moves when this script steps it;
// nothing else is called on the game. Usage: node test/playthrough.mjs [url] [--shots]
import { chromium } from 'playwright';

const url = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'http://localhost:5183/') + '?test';
const SHOTS = process.argv.includes('--shots');
const HEADED = process.argv.includes('--headed');
const STEPS_PER_TICK = 4;            // 30 decisions a second
const MAX_SIM_SECONDS = 20 * 60;

let browser;
try { browser = await chromium.launch({ headless: !HEADED, args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] }); }
catch { browser = await chromium.launch({ channel: 'chrome', headless: !HEADED }); }
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });
await page.goto(url);
await page.waitForFunction(() => window.__cc && window.__cc.game);

const down = new Set();
async function setKey(code, on) {
  if (on && !down.has(code)) { down.add(code); await page.keyboard.down(code); }
  else if (!on && down.has(code)) { down.delete(code); await page.keyboard.up(code); }
}
async function releaseAll() { for (const c of [...down]) await setKey(c, false); }
const tick = (draw) => page.evaluate(([n, d]) => { window.__cc.step(n, d); return window.__cc.sense(); }, [STEPS_PER_TICK, draw]);

const log = [];
let s = await tick(true), ticks = 0, lastState = '', lastLap = -9, shot = 0, enterCooldown = 0, retries = 0, ended = false;
const t0 = Date.now();
while (s.steps / 120 < MAX_SIM_SECONDS) {
  ticks++;
  if (s.state !== lastState) {
    console.log(`[${(s.steps / 120).toFixed(1)}s] state ${lastState || '-'} -> ${s.state} (event ${s.event + 1})`);
    if (s.state === 'result') {
      console.log(`    result: ${s.result.line}, total ${s.result.total.toFixed(2)}s, passed ${s.result.passed}`);
      log.push({ event: s.event, ...s.result });
      if (!s.result.passed) retries++;
    }
    lastState = s.state; enterCooldown = 45;
    if (SHOTS) await page.screenshot({ path: `.playwright-mcp/pt-${String(shot++).padStart(2, '0')}-${s.state}.jpg`, quality: 80 });
  }
  if (s.state === 'ending' && s.stateT > 5) { ended = true; break; }
  if (s.state === 'race' && !s.finished) {
    if (s.lap !== lastLap) { lastLap = s.lap; if (s.lap >= 0) console.log(`    lap ${s.lap + 1} begins at ${s.time.toFixed(2)}s, place ${s.place}`); }
    const live = s.time >= 0;
    const vt = s.cmax > 1e-4 ? Math.sqrt(88 / s.cmax) : 999;
    const dz = 0.035;
    await setKey('ArrowRight', live && s.err > dz);
    await setKey('ArrowLeft', live && s.err < -dz);
    await setKey('ArrowUp', live && s.vf < vt);
    await setKey('ArrowDown', live && s.vf > vt * 1.22);
    await setKey('Space', live && s.vf > vt * 0.97 && Math.abs(s.err) > 0.16 && Math.abs(s.curv) > 0.006);
    const boost = live && s.cmax < 0.0025 && (down.has('ShiftLeft') ? s.heat > 0.03 : s.heat > 0.5);
    await setKey('ShiftLeft', boost);
    if (SHOTS && ticks % 240 === 0) await page.screenshot({ path: `.playwright-mcp/pt-${String(shot++).padStart(2, '0')}-race.jpg`, quality: 80 });
  } else {
    await releaseAll();
    if (--enterCooldown <= 0 && s.state !== 'race' && s.state !== 'ending') { await page.keyboard.press('Enter'); enterCooldown = 45; }
  }
  s = await tick(SHOTS || ticks % 30 === 0);
}
await releaseAll();
const sim = s.steps / 120;
console.log(`simulated ${sim.toFixed(1)}s in ${((Date.now() - t0) / 1000).toFixed(1)}s wall, retries ${retries}`);
if (errors.length) console.log('page errors:\n  ' + errors.join('\n  '));
await browser.close();
const ok = ended && errors.length === 0 && log.filter((r) => r.passed).length >= 3;
console.log(ok ? 'PLAYTHROUGH PASSED: reached the ending' : 'PLAYTHROUGH FAILED');
process.exit(ok ? 0 : 1);
