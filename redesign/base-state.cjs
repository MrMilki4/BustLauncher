const { connect, sleep } = require('./cdp.cjs');
const fs = require('fs');
(async () => {
  const c = await connect();
  await c.key('Escape');
  await sleep(200);
  await c.evaluate(`localStorage.setItem('bustlauncher_sidebar_collapsed', '0')`);
  await c.send('Page.reload');
  await sleep(2500);
  await c.screenshot('redesign/shots/00-home.png');
  // settings
  await c.evaluate(`location.hash = '#/settings'`);
  await sleep(900);
  await c.screenshot('redesign/shots/00-settings.png');
  const settingsDom = await c.evaluate(`(() => {
    const root = document.querySelector('main'); const lines = [];
    const walk = (el, depth) => {
      if (depth > 10) return; const tag = el.tagName.toLowerCase();
      if (['svg','path','circle','line','polyline','rect'].includes(tag)) return;
      const cls = typeof el.className === 'string' ? el.className : '';
      let own = ''; for (const n of el.childNodes) if (n.nodeType===3) own += n.textContent.trim()+' ';
      own = own.trim().replace(/\\s+/g,' ').slice(0,70);
      const attrs = []; for (const a of ['data-testid','role','data-tab','placeholder','type','aria-label']) if (el.getAttribute(a)) attrs.push(a+'='+el.getAttribute(a));
      lines.push('  '.repeat(depth) + tag + (attrs.length?'['+attrs.join(',')+']':'') + ' .' + cls.split(/\\s+/).filter(Boolean).slice(0,12).join(' ') + (own?' :: '+own:''));
      for (const ch of el.children) walk(ch, depth+1);
    };
    walk(root, 0); return lines.join('\\n');
  })()`);
  fs.writeFileSync('redesign/dom-settings.txt', settingsDom);
  // instances
  await c.evaluate(`location.hash = '#/instances'`);
  await sleep(900);
  await c.screenshot('redesign/shots/00-instances.png');
  await c.evaluate(`location.hash = '#/'`);
  await sleep(700);
  await c.click('main [data-testid="open-version-picker"]');
  await sleep(600);
  await c.click('[data-tab="cheats"]');
  await sleep(900);
  await c.screenshot('redesign/shots/00-picker-cheats.png');
  console.log('done');
  c.close();
})();
