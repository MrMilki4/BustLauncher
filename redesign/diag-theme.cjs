const path = require('path');
const fs = require('fs');
const { spawn, execFileSync } = require('child_process');
const asar = require('@electron/asar');
const { connect, sleep } = require('./cdp.cjs');
const root = path.join(__dirname, '..');
const previewRoot = path.join(process.env.TEMP, `bust-diag-${Date.now()}`);
const exe = path.join(previewRoot, 'Bust Launcher.exe');
const profile = path.join(process.env.TEMP, `bust-diag-prof-${Date.now()}`);
const PORT = 9351;
(async () => {
  fs.mkdirSync(path.join(previewRoot, 'resources'), { recursive: true });
  for (const f of fs.readdirSync(root)) {
    const src = path.join(root, f), dst = path.join(previewRoot, f);
    if (fs.existsSync(dst) || f === 'resources') continue;
    try {
      if (fs.statSync(src).isFile() && /\.(exe|dll|pak|dat|bin|json)$/.test(f)) fs.linkSync(src, dst);
      else if (f === 'locales' && fs.statSync(src).isDirectory()) fs.symlinkSync(src, dst, 'junction');
    } catch (e) {}
  }
  await asar.createPackage(path.join(root, 'asar_extract'), path.join(previewRoot, 'resources', 'app.asar'));
  const env = Object.assign({}, process.env); delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(exe, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`], { stdio: 'ignore', env, cwd: previewRoot });
  try {
    for (let i = 0; i < 40; i++) { await sleep(500); try { if ((await fetch(`http://127.0.0.1:${PORT}/json/list`)).ok) break; } catch (e) {} }
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    console.log('targets:', list.map(t => `${t.type}:${t.url}`));
    const c = await connect(PORT);
    await sleep(2000);
    await c.evaluate(`(() => {
      window.__attrLog = [];
      const origSet = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function(k, v) {
        if (k === 'data-bust-theme') window.__attrLog.push({ v, t: Math.round(performance.now()), stack: new Error().stack.split('\n').slice(2,6).join(' | ') });
        return origSet.call(this, k, v);
      };
      const origApply = window.BustThemes.apply;
      window.BustThemes.apply = function(id, opts) {
        window.__attrLog.push({ apply: id, t: Math.round(performance.now()), stack: new Error().stack.split('\n').slice(2,6).join(' | ') });
        return origApply(id, opts);
      };
      return true;
    })()`);
    for (const id of ['washi', 'obsidian', 'mecha']) {
      await c.evaluate(`window.BustThemes.apply('${id}')`);
      await sleep(1500);
      await c.evaluate(`location.hash = '#/settings'`);
      await sleep(1500);
      console.log(id, 'now:', await c.evaluate(`window.BustThemes.active()`), 'log:', JSON.stringify(await c.evaluate(`window.__attrLog.splice(0)`), null, 1));
    }
    c.close();
  } finally {
    try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
  }
})();
