const { connect, sleep } = require('./cdp.cjs');
const fs = require('fs');
(async () => {
  const c = await connect();
  // Ensure fresh state & go to Play page
  await c.evaluate(`(async () => { location.hash = '#/'; })()`);
  await sleep(300);
  await c.click('[data-testid="open-version-picker"]');
  await sleep(800);
  await c.screenshot('redesign/shots/00-picker.png');
  const lines = await c.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return 'NO DIALOG';
    const root = dialog;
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
      const shortCls = cls.split(/\\s+/).filter(Boolean).slice(0, 16).join(' ');
      lines.push('  '.repeat(depth) + tag + (attrs.length ? '[' + attrs.join(',') + ']' : '') + (shortCls ? ' .' + shortCls : '') + (own ? ' :: ' + own : ''));
      for (const ch of el.children) walk(ch, depth + 1);
    };
    walk(root, 0);
    return lines.join('\\n');
  })()`);
  fs.writeFileSync('redesign/dom-picker.txt', lines);
  console.log('picker lines:', lines.split('\n').length);
  c.close();
})();
