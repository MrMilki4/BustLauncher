// Smoke-tests the packaged app (root resources/app.asar) in a throwaway profile:
// verifies the theme manager + Settings panel load from inside the asar.
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { connect, sleep } = require('./cdp.cjs');

const root = path.join(__dirname, '..');
const exe = path.join(root, 'Bust Launcher.exe');
const profile = path.join(process.env.TEMP || process.env.TMP || '.', 'opencode', 'bust-theme-smoke');
const PORT = 9334;

(async () => {
  const child = spawn(exe, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`], { stdio: 'ignore', windowsHide: false });
  let ok = false;
  try {
    let up = false;
    for (let i = 0; i < 30 && !up; i++) {
      await sleep(500);
      try { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); if (r.ok) up = true; } catch (e) { /* keep waiting */ }
    }
    if (!up) throw new Error('packaged app did not open CDP');
    const c = await connect(PORT);
    await sleep(1500);
    const info = await c.evaluate(`(() => ({ url: location.href, themes: window.BustThemes ? window.BustThemes.list.map((t) => t.id) : null, theme: document.documentElement.getAttribute('data-bust-theme') }))()`);
    console.log('boot', JSON.stringify(info));
    await c.evaluate(`location.hash = '#/settings'`);
    await sleep(1200);
    const panel = await c.evaluate(`(() => { const p = document.getElementById('bust-theme-panel'); return { panel: !!p, tiles: p ? Array.from(p.querySelectorAll('.bust-theme-tile')).map((t) => t.getAttribute('data-theme-id') + ':' + t.getAttribute('aria-checked')) : [] }; })()`);
    console.log('settings', JSON.stringify(panel));
    await c.evaluate(`window.BustThemes.apply('daybreak')`);
    await sleep(900);
    const day = await c.evaluate(`(() => ({ theme: document.documentElement.getAttribute('data-bust-theme'), bg: getComputedStyle(document.body).backgroundColor, saved: localStorage.getItem('bustlauncher_theme'), link: !!document.getElementById('bust-theme-css') }))()`);
    console.log('daybreak', JSON.stringify(day));
    await c.evaluate(`window.BustThemes.apply('brutal')`);
    await sleep(700);
    const brutal = await c.evaluate(`(() => ({ theme: document.documentElement.getAttribute('data-bust-theme'), link: document.getElementById('bust-theme-css') ? document.getElementById('bust-theme-css').getAttribute('href') : null, saved: localStorage.getItem('bustlauncher_theme') }))()`);
    console.log('brutal', JSON.stringify(brutal));
    await c.evaluate(`window.BustThemes.apply('terminal')`);
    await sleep(700);
    const terminal = await c.evaluate(`(() => ({ theme: document.documentElement.getAttribute('data-bust-theme'), link: document.getElementById('bust-theme-css') ? document.getElementById('bust-theme-css').getAttribute('href') : null, saved: localStorage.getItem('bustlauncher_theme') }))()`);
    console.log('terminal', JSON.stringify(terminal));
    await c.evaluate(`window.BustThemes.apply('pixel')`);
    await sleep(700);
    const pixel = await c.evaluate(`(() => ({ theme: document.documentElement.getAttribute('data-bust-theme'), link: document.getElementById('bust-theme-css') ? document.getElementById('bust-theme-css').getAttribute('href') : null, saved: localStorage.getItem('bustlauncher_theme') }))()`);
    console.log('pixel', JSON.stringify(pixel));
    await c.evaluate(`window.BustThemes.apply('synthwave')`);
    await sleep(700);
    const synth = await c.evaluate(`(() => ({ theme: document.documentElement.getAttribute('data-bust-theme'), link: document.getElementById('bust-theme-css') ? document.getElementById('bust-theme-css').getAttribute('href') : null, saved: localStorage.getItem('bustlauncher_theme') }))()`);
    console.log('synthwave', JSON.stringify(synth));
    await c.evaluate(`window.BustThemes.apply('scratch')`);
    await sleep(600);
    const scratch = await c.evaluate(`(() => ({ theme: document.documentElement.getAttribute('data-bust-theme'), bg: getComputedStyle(document.body).backgroundColor, link: !!document.getElementById('bust-theme-css') }))()`);
    console.log('scratch', JSON.stringify(scratch));
    ok = info.themes && info.themes.join(',') === 'scratch,aurora,daybreak,brutal,terminal,pixel,synthwave,washi,obsidian,mecha,steampunk,velvet' && panel.panel && panel.tiles.length === 12 && day.theme === 'daybreak' && day.link === true && brutal.theme === 'brutal' && brutal.saved === 'brutal' && !!brutal.link && terminal.theme === 'terminal' && terminal.saved === 'terminal' && !!terminal.link && pixel.theme === 'pixel' && pixel.saved === 'pixel' && pixel.link === './themes/pixel.css' && synth.theme === 'synthwave' && synth.saved === 'synthwave' && synth.link === './themes/synthwave.css' && scratch.theme === 'scratch' && !scratch.link;
    c.close();
  } catch (e) {
    console.error('SMOKE FAILED:', e && e.message);
  } finally {
    try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) { /* ignore */ }
  }
  console.log(ok ? 'PACKAGED SMOKE OK' : 'PACKAGED SMOKE FAILED');
  process.exit(ok ? 0 : 1);
})();
