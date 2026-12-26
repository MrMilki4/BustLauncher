const { connect, sleep } = require('./cdp.cjs');
const fs = require('fs');
(async () => {
  const c = await connect();
  // close any dialog, go home
  await c.key('Escape');
  await sleep(300);
  await c.evaluate(`(() => { location.hash = '#/'; })()`);
  await sleep(1200);
  await c.screenshot('redesign/shots/00-home.png');
  await c.click('main [data-testid="open-version-picker"]');
  await sleep(600);
  await c.click('[data-tab="cheats"]');
  await sleep(1500);
  await c.screenshot('redesign/shots/00-picker-cheats.png');
  const lines = await c.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return 'NO DIALOG';
    const lines = [];
    const walk = (el, depth) => {
      if (depth > 12) return;
      const tag = el.tagName.toLowerCase();
      if (['svg', 'path', 'circle', 'line', 'polyline', 'rect', 'defs', 'clippath', 'g'].includes(tag)) return;
      const cls = typeof el.className === 'string' ? el.className : '';
      const attrs = [];
      for (const a of ['data-testid', 'role', 'data-tab', 'href', 'type', 'placeholder', 'title', 'aria-label', 'data-state']) if (el.getAttribute(a)) attrs.push(a + '=' + el.getAttribute(a));
      let own = '';
      for (const n of el.childNodes) if (n.nodeType === 3) own += n.textContent.trim() + ' ';
      own = own.trim().replace(/\\s+/g, ' ').slice(0, 90);
      const shortCls = cls.split(/\\s+/).filter(Boolean).slice(0, 22).join(' ');
      lines.push('  '.repeat(depth) + tag + (attrs.length ? '[' + attrs.join(',') + ']' : '') + (shortCls ? ' .' + shortCls : '') + (own ? ' :: ' + own : ''));
      for (const ch of el.children) walk(ch, depth + 1);
    };
    walk(dialog, 0);
    return lines.join('\\n');
  })()`);
  fs.writeFileSync('redesign/dom-picker.txt', lines);
  console.log('picker lines:', lines.split('\n').length);
  c.close();
})();
