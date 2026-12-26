// Captures the Settings theme picker + home screen for every theme in the manifest.
// Usage: node redesign/capture-themes.cjs [--only id,id]
const path = require('path');
const { connect, sleep } = require('./cdp.cjs');

const out = path.join(__dirname, 'shots');

async function state(c) {
  return c.evaluate(`(() => {
    const p = document.getElementById('bust-theme-panel');
    return {
      hash: location.hash,
      theme: document.documentElement.getAttribute('data-bust-theme'),
      saved: (() => { try { return localStorage.getItem('bustlauncher_theme'); } catch (e) { return null; } })(),
      panel: !!p,
      checked: p ? Array.from(p.querySelectorAll('.bust-theme-tile[aria-checked="true"]')).map((t) => t.getAttribute('data-theme-id')).join(',') : ''
    };
  })()`);
}

async function go(c, hash) {
  await c.evaluate(`(() => { if (location.hash !== ${JSON.stringify('#' + hash)}) location.hash = ${JSON.stringify('#' + hash)}; return true; })()`);
  await sleep(1300);
}

async function settle(c) {
  try { await c.send('Page.bringToFront'); } catch (e) { /* ignore */ }
  // Park the synthetic cursor over an empty strip so screenshots don't catch
  // stray :hover states or tooltips wherever the physical cursor happens to sit.
  try { await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 18, y: 470 }); } catch (e) { /* ignore */ }
  await c.evaluate(`(() => { try { document.getAnimations().forEach((a) => { const t = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming(); if (t && t.iterations !== Infinity) a.finish(); }); } catch (e) {} return true; })()`);
  await sleep(150);
}

async function scrollPanel(c) {
  return c.evaluate(`(() => {
    const p = document.getElementById('bust-theme-panel');
    if (!p) return false;
    const sc = p.closest('.overflow-y-auto');
    const r = p.getBoundingClientRect();
    if (sc) {
      const cr = sc.getBoundingClientRect();
      sc.scrollTop = Math.max(0, sc.scrollTop + (r.top - cr.top) - Math.max(14, (cr.height - r.height) / 2));
    }
    return true;
  })()`);
}

(async () => {
  const onlyArg = process.argv.indexOf('--only');
  const only = onlyArg > 0 ? process.argv[onlyArg + 1].split(',') : null;
  const c = await connect();
  await c.key('Escape');
  await sleep(200);

  // start clean on settings, then reload so a freshly built theme manifest is picked up
  await c.evaluate(`(() => { localStorage.setItem('bustlauncher_sidebar_collapsed', '0'); localStorage.setItem('bustlauncher_theme', 'scratch'); location.hash = '#/settings'; return true; })()`);
  await c.send('Page.reload');
  await sleep(2400);
  const themes = await c.evaluate(`(window.BustThemes && window.BustThemes.list) || []`);
  if (!themes.length) throw new Error('BustThemes is not available');

  for (const t of themes) {
    if (only && !only.includes(t.id)) continue;
    await c.evaluate(`(() => { window.BustThemes.apply(${JSON.stringify(t.id)}); return true; })()`);
    await sleep(1700);
    await c.evaluate(`document.fonts.ready.then(() => true)`);
    await sleep(400);
    await go(c, '/settings');
    if (!(await scrollPanel(c))) console.log('WARN no panel for', t.id);
    await sleep(500);
    await settle(c);
    await c.screenshot(path.join(out, `themes-settings-${t.id}.png`));
    console.log('settings', t.id, JSON.stringify(await state(c)));
    await go(c, '/');
    await sleep(400);
    await settle(c);
    await c.screenshot(path.join(out, `themes-home-${t.id}.png`));
    console.log('home    ', t.id, JSON.stringify(await state(c)));
  }

  // persistence check: reload while the last captured theme is active
  await c.send('Page.reload');
  await sleep(2400);
  console.log('after reload', JSON.stringify(await state(c)));

  // leave dev app on settings / Scratch for the next preview run
  await c.evaluate(`(() => { window.BustThemes.apply('scratch'); location.hash = '#/settings'; return true; })()`);
  await sleep(1400);
  await scrollPanel(c);
  await sleep(400);
  console.log('reset', JSON.stringify(await state(c)));
  c.close();
})();
