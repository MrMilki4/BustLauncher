const { connect, sleep } = require('./cdp.cjs');
(async () => {
  const c = await connect();
  const info = await c.evaluate(`(() => {
    const outline = [];
    const walk = (el, depth) => {
      if (depth > 4) return;
      const cls = typeof el.className === 'string' ? el.className.slice(0, 100) : '';
      const txt = Array.from(el.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent.trim()).filter(Boolean).join(' ').slice(0, 60);
      outline.push('  '.repeat(depth) + el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls.split(/\\s+/).slice(0, 6).join('.') : '') + (txt ? ' :: ' + txt : ''));
      for (const ch of el.children) walk(ch, depth + 1);
    };
    walk(document.body, 0);
    return outline.join('\\n');
  })()`);
  console.log(info);
  await c.screenshot('redesign/shots/00-current.png');
  console.log('SCREENSHOT_SAVED');
  c.close();
})();
