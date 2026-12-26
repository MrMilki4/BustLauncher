// Isolated preview in %TEMP% — never touches the real resources/app.asar or user profile.
const path = require('path');
const fs = require('fs');
const { spawn, execFileSync } = require('child_process');
const asar = require('@electron/asar');
const { connect, sleep } = require('./cdp.cjs');

const root = path.join(__dirname, '..');
const appDir = path.join(root, 'asar_extract');
const previewRoot = path.join(process.env.TEMP || 'C:\\Temp', `bust-theme-preview-app-${Date.now()}`);
const exe = path.join(previewRoot, 'Bust Launcher.exe');
const profile = path.join(process.env.TEMP || 'C:\\Temp', 'bust-theme-preview-profile-2');
const out = path.join(__dirname, 'shots');
const PORT = 9341;
const IDS = ['washi', 'obsidian', 'mecha', 'steampunk', 'velvet'];

async function settle(c) {
  try { await c.send('Page.bringToFront'); } catch (e) {}
  await c.evaluate(`(() => {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    try { document.getAnimations().forEach((a) => { const t = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming(); if (t && t.iterations !== Infinity) a.finish(); }); } catch (e) {}
    return true;
  })()`);
  try { await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 12, y: 600 }); } catch (e) {}
  await sleep(250);
}
async function applyAndWait(c, id) {
  await c.evaluate(`window.BustThemes.apply(${JSON.stringify(id)})`);
  for (let i = 0; i < 50; i++) {
    const st = await c.evaluate(`(() => {
      const l = document.getElementById('bust-theme-css');
      return { active: window.BustThemes.active(), ready: document.documentElement.getAttribute('data-bust-theme-ready'),
        link: l ? l.getAttribute('data-theme') : null, disabled: l ? l.disabled : null };
    })()`);
    if (st.active === id && st.ready === id && st.link === id && !st.disabled) return st;
    await sleep(150);
  }
  throw new Error('theme did not settle: ' + id);
}
async function assertState(c, id, route) {
  const st = await c.evaluate(`({ active: window.BustThemes.active(), hash: location.hash, dialog: !!document.querySelector('[role="dialog"]') })`);
  if (st.active !== id) throw new Error(`state mismatch: want ${id}, got ${JSON.stringify(st)}`);
  if (route === 'dialog' && !st.dialog) throw new Error('dialog missing in shot for ' + id);
  if (route === '/settings' && st.dialog) throw new Error('dialog still open for ' + id);
  return st;
}
async function shot(c, id, kind, file) {
  await settle(c);
  await assertState(c, id, kind);
  await c.screenshot(path.join(out, file));
  const after = await c.evaluate('window.BustThemes.active()');
  if (after !== id) throw new Error(`theme changed during capture: ${id} -> ${after}`);
}
async function go(c, hash) {
  await c.evaluate(`(() => { location.hash = ${JSON.stringify(hash)}; return true; })()`);
  await sleep(1200);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(path.join(previewRoot, 'resources'), { recursive: true });
  for (const f of fs.readdirSync(root)) {
    const src = path.join(root, f);
    const dst = path.join(previewRoot, f);
    if (fs.existsSync(dst) || f === 'resources') continue;
    try {
      if (fs.statSync(src).isFile() && /\.(exe|dll|pak|dat|bin|json)$/.test(f)) fs.linkSync(src, dst);
      else if (f === 'locales' && fs.statSync(src).isDirectory()) fs.symlinkSync(src, dst, 'junction');
    } catch (e) {}
  }
  const previewAsar = path.join(previewRoot, 'resources', 'app.asar');
  if (fs.existsSync(previewAsar)) fs.unlinkSync(previewAsar);
  await asar.createPackage(appDir, previewAsar);

  const env = Object.assign({}, process.env);
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(exe, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`], {
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: false, env, cwd: previewRoot,
  });
  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      await sleep(500);
      try { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); if (r.ok) up = true; } catch (e) {}
    }
    if (!up) throw new Error('preview CDP did not start');
    const c = await connect(PORT);
    await sleep(2000);
    try {
      const { windowId } = await c.send('Browser.getWindowForTarget');
      await c.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
      await c.send('Browser.setWindowBounds', { windowId, bounds: { width: 1680, height: 1060 } });
      await sleep(800);
    } catch (e) { console.log('window bounds skip:', e.message); }

    await c.evaluate(`(() => {
      const prof = { id: 'steve-preview-offline', username: 'Steve', uuid: '00000000-0000-0000-0000-000000000001', accessToken: '0', type: 'offline' };
      localStorage.setItem('bustlauncher_profiles', JSON.stringify([prof]));
      localStorage.setItem('bustlauncher_active_profile', JSON.stringify(prof.id));
      localStorage.setItem('bustlauncher_last_version', '1.16.5');
      localStorage.setItem('bustlauncher_sidebar_collapsed', '0');
      localStorage.setItem('bustlauncher_theme', 'scratch');
      location.hash = '#/';
      return true;
    })()`);
    await c.send('Page.reload');
    await sleep(3500);

    const list = await c.evaluate('window.BustThemes.list.map(t => t.id)');
    console.log('themes:', list.join(', '));

    for (const id of IDS) {
      await applyAndWait(c, id);
      await go(c, '#/');
      await c.evaluate(`(() => { const m = document.querySelector('main'); if (m) m.scrollTop = 0; return true; })()`);
      await sleep(300);
      await shot(c, id, '/', `showcase-${id}-home.png`);

      // Open version picker modal
      await c.click('main [data-testid="open-version-picker"]');
      for (let i = 0; i < 25; i++) {
        if (await c.evaluate(`!!document.querySelector('[role="dialog"] [data-tab="cheats"]')`)) break;
        await sleep(150);
      }
      await sleep(250);
      await c.click('[role="dialog"] [data-tab="cheats"]');
      await sleep(900);
      await shot(c, id, 'dialog', `showcase-${id}-picker.png`);

      // Close dialog via close icon button
      await c.evaluate(`(() => { const b = document.querySelector('[role="dialog"] button[aria-label="Закрыть"]'); if (b) b.click(); return true; })()`);
      for (let i = 0; i < 20; i++) {
        if (!(await c.evaluate(`!!document.querySelector('[role="dialog"]')`))) break;
        await sleep(150);
      }

      await go(c, '#/settings');
      await c.evaluate(`(() => { const m = document.querySelector('main'); if (m) m.scrollTop = 0; return true; })()`);
      await sleep(250);
      await shot(c, id, '/settings', `showcase-${id}-settings.png`);

      await c.evaluate(`(() => {
        const p = document.getElementById('bust-theme-panel');
        const sc = p && p.closest('main');
        if (p && sc) { const r = p.getBoundingClientRect(); sc.scrollTop = Math.max(0, sc.scrollTop + r.top - 88); }
        return true;
      })()`);
      await sleep(400);
      await shot(c, id, '/settings', `showcase-${id}-panel.png`);
      console.log('captured', id);
    }
    c.close();
  } finally {
    try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  }
})();
