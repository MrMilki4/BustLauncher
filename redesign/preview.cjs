// Usage: node redesign/preview.cjs <variant-dir-name> [--no-qa]
const fs = require('fs');
const path = require('path');
const { connect, sleep } = require('./cdp.cjs');

async function settle(c) {
  // Background Electron windows throttle animation frames; bring the window
  // forward and fast-forward finite enter animations before taking a shot.
  try { await c.send('Page.bringToFront'); } catch (e) { /* ignore */ }
  // Park the synthetic cursor over an empty strip so shots don't catch stray hover states.
  try { await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 18, y: 470 }); } catch (e) { /* ignore */ }
  await c.evaluate(`(() => { try { document.getAnimations().forEach((a) => { const t = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming(); if (t && t.iterations !== Infinity) a.finish(); }); } catch (e) {} return true; })()`);
  await sleep(150);
}

async function scrollToThemes(c) {
  return c.evaluate(`(() => {
    const p = document.getElementById('bust-theme-panel');
    if (!p) return false;
    const sc = p.closest('.overflow-y-auto');
    const r = p.getBoundingClientRect();
    const cr = sc ? sc.getBoundingClientRect() : { top: 0, height: window.innerHeight };
    const top = sc ? sc.scrollTop + (r.top - cr.top) - Math.max(12, (cr.height - r.height) / 2) : 0;
    if (sc) sc.scrollTop = Math.max(0, top);
    return true;
  })()`);
}

(async () => {
  const name = process.argv[2];
  const qa = !process.argv.includes('--no-qa');
  if (!name) { console.error('variant dir required'); process.exit(1); }
  const vdir = path.join(__dirname, 'variants', name);
  const css = ['style.css', 'fonts.css'].map((f) => path.join(vdir, f)).filter(fs.existsSync).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const jsPath = path.join(vdir, 'layer.js');
  const js = fs.existsSync(jsPath) ? fs.readFileSync(jsPath, 'utf8') : '';
  const outDir = path.join(__dirname, 'shots');
  fs.mkdirSync(outDir, { recursive: true });

  const c = await connect();
  // Reset to a clean base state (original theme, sidebar expanded)
  await c.key('Escape');
  await sleep(150);
  await c.evaluate(`(() => { localStorage.setItem('bustlauncher_sidebar_collapsed', '0'); localStorage.setItem('bustlauncher_theme', 'scratch'); location.hash = '#/'; return true; })()`);
  await c.send('Page.reload');
  await sleep(2300);
  await c.insertCss(css);
  if (js) await c.insertJs(js);
  await c.evaluate(`document.fonts.ready.then(() => true)`);
  await sleep(1200);
  await settle(c);
  await c.screenshot(path.join(outDir, `${name}-home.png`));

  // Version picker with Cheats tab
  await c.click('main [data-testid="open-version-picker"]');
  for (let i = 0; i < 24; i++) {
    if (await c.evaluate(`!!document.querySelector('[role="dialog"] [data-tab="cheats"]')`)) break;
    await sleep(120);
  }
  await sleep(350);
  await c.click('[data-tab="cheats"]');
  await sleep(1100);
  await settle(c);
  await c.screenshot(path.join(outDir, `${name}-picker.png`));

  if (qa) {
    // close dialog & visit other pages for visual QA
    await c.click('[role="dialog"] button[aria-label="Закрыть"]');
    await sleep(400);
    await c.evaluate(`location.hash = '#/settings'`);
    await sleep(1400);
    await settle(c);
    await c.screenshot(path.join(outDir, `${name}-settings.png`));
    if (await scrollToThemes(c)) {
      await sleep(600);
      await settle(c);
      await c.screenshot(path.join(outDir, `${name}-settings-themes.png`));
    }
    await c.evaluate(`location.hash = '#/instances'`);
    await sleep(1600);
    await settle(c);
    await c.screenshot(path.join(outDir, `${name}-instances.png`));
    await c.evaluate(`location.hash = '#/'; const sc = document.querySelector('main .overflow-y-auto'); if (sc) sc.scrollTop = 0;`);
    await sleep(700);
  }
  console.log(`captured ${name}`);
  c.close();
})();
