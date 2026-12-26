const { connect, sleep } = require('./cdp.cjs');
const fs = require('fs');
(async () => {
  const c = await connect();
  const data = await c.evaluate(`(() => {
    const root = document.getElementById('root');
    const lines = [];
    const walk = (el, depth) => {
      if (depth > 14) return;
      const tag = el.tagName.toLowerCase();
      if (['svg', 'path', 'circle', 'line', 'polyline', 'rect', 'defs', 'clippath', 'g'].includes(tag)) return;
      const cls = typeof el.className === 'string' ? el.className : '';
      const attrs = [];
      for (const a of ['data-testid', 'role', 'data-tab', 'href', 'type', 'placeholder', 'title', 'aria-label']) if (el.getAttribute(a)) attrs.push(a + '=' + el.getAttribute(a));
      let own = '';
      for (const n of el.childNodes) if (n.nodeType === 3) own += n.textContent.trim() + ' ';
      own = own.trim().replace(/\\s+/g, ' ').slice(0, 80);
      const shortCls = cls.split(/\\s+/).filter(Boolean).slice(0, 14).join(' ');
      lines.push('  '.repeat(depth) + tag + (attrs.length ? '[' + attrs.join(',') + ']' : '') + (shortCls ? ' .' + shortCls : '') + (own ? ' :: ' + own : ''));
      for (const ch of el.children) walk(ch, depth + 1);
    };
    walk(root, 0);
    return { lines: lines.join('\\n'), href: location.href, links: [...document.querySelectorAll('a')].map(a => a.getAttribute('href') + ' | ' + a.textContent.trim()) };
  })()`);
  fs.writeFileSync('redesign/dom-play.txt', data.lines);
  console.log('href:', data.href);
  console.log('links:', data.links);
  console.log('lines:', data.lines.split('\n').length);
  c.close();
})();
