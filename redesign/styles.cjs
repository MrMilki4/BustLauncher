const { connect } = require('./cdp.cjs');
(async () => {
  const c = await connect();
  const info = await c.evaluate(`(() => {
    const shell = document.querySelector('#root > div');
    const aside = document.querySelector('aside');
    const header = document.querySelector('header');
    const main = document.querySelector('main');
    AM = document.querySelector('main > div');
    return { shell: shell?.getAttribute('style'), aside: aside?.getAttribute('style'), header: header?.getAttribute('style'), main: main?.getAttribute('style'), mainFirst: main?.firstElementChild?.getAttribute('style'), shellClass: shell?.className, bodyRect: document.body.getBoundingClientRect().toJSON(), dpr: devicePixelRatio, inner: [innerWidth, innerHeight], asideRect: aside?.getBoundingClientRect().toJSON(), headerRect: header?.getBoundingClientRect().toJSON(), mainRect: main?.getBoundingClientRect().toJSON() };
  })()`);
  console.log(JSON.stringify(info, null, 2));
  c.close();
})();
