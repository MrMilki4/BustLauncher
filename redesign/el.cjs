// Usage: node redesign/el.cjs "<selector>" [maxLen]
const { connect } = require('./cdp.cjs');
(async () => {
  const sel = process.argv[2]; const max = Number(process.argv[3] || 4000);
  const c = await connect();
  const html = await c.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return el ? el.outerHTML.replace(/<svg[\\s\\S]*?<\\/svg>/g, '<svg/>') : 'NOT FOUND'; })()`);
  console.log(html.slice(0, max));
  c.close();
})();
