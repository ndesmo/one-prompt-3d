// The automated playthrough: a real browser, real key events, start to ending.
// The page runs with ?test so time only advances when this script steps it (a time hook);
// every control input is a genuine keydown/keyup. Usage: node test/playthrough.mjs [url]
import { chromium } from 'playwright';
const base = process.argv[2] || process.env.LR_URL || 'http://localhost:5391/';
const LIMIT = 120000;
let browser;
const kill = setTimeout(async () => { console.log('FAIL: timeout'); try { await browser?.close(); } catch {} process.exit(2); }, LIMIT);
const t0 = Date.now();
let ok = false;
try {
  browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0, 400)));
  await page.goto(base + (process.env.LR_Q || '?test'), { waitUntil: 'load', timeout: 20000 });
  await page.waitForFunction(() => window.__lr, null, { timeout: 15000 });
  let st = await page.evaluate(() => window.__lr.state());
  if (st.mode !== 'ready') throw new Error('expected title state, got ' + st.mode);
  await page.keyboard.press('Enter');
  const held = new Set();
  const hold = async (key, want) => {
    if (want && !held.has(key)) { held.add(key); await page.keyboard.down(key); }
    else if (!want && held.has(key)) { held.delete(key); await page.keyboard.up(key); }
  };
  let lastLeg = -1, n = 0;
  while (st.mode !== 'done') {
    // the bot: look ahead along the lantern line and steer at it
    const sp = Math.hypot(st.vx, st.vz), la = 14 + sp * 0.8;
    const tx = st.aheadX;
    let err = Math.atan2(tx - st.x, la) - st.yaw; err = Math.atan2(Math.sin(err), Math.cos(err));
    const live = st.mode === 'run';
    await hold('ArrowLeft', live && st.ground && err > 0.03);
    await hold('ArrowRight', live && st.ground && err < -0.03);
    await hold('ArrowDown', live && sp > 27);
    await hold('ArrowUp', live && sp < 14);
    st = await page.evaluate(() => window.__lr.step(12));
    if (st.leg !== lastLeg) { lastLeg = st.leg; console.log(`leg ${st.leg + 1} at clock ${st.clock.toFixed(1)} s, z ${Math.round(st.z)}`); }
    if (st.clock > 1500) throw new Error('never finished; z=' + st.z);
    if (++n % 400 === 0) console.log(`  ... z ${Math.round(st.z)} speed ${sp.toFixed(1)} wipes ${st.wipes}`);
  }
  for (const k of [...held]) await hold(k, false);
  await page.waitForFunction(() => document.body.className === 'end', null, { timeout: 15000 });
  const card = await page.evaluate(() => document.body.className === 'end' ? document.getElementById('end').innerText : '');
  await page.screenshot({ path: '.playwright-mcp/playthrough-end.png' });
  console.log('ending card:', card.replace(/\s+/g, ' ').slice(0, 200));
  console.log(`result: time ${st.finishClock.toFixed(1)} s, lanterns ${st.lit}, falls ${st.wipes}, beatDawn ${st.beatDawn}, score ${st.score}`);
  if (errs.length) throw new Error('console errors: ' + errs.join(' | '));
  if (!card || st.z < 9000) throw new Error('no ending');
  ok = true;
} catch (e) { console.log('FAIL:', String(e).slice(0, 600)); }
finally { clearTimeout(kill); try { await browser?.close(); } catch {} }
console.log(ok ? `PASS in ${((Date.now() - t0) / 1000).toFixed(1)} s` : 'FAILED');
process.exit(ok ? 0 : 1);
