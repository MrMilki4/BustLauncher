/* ============================================================
   Bust Launcher — Theme manager
   Reads window.BUST_THEMES (generated theme-config.js), applies the
   active theme stylesheet, persists the choice in localStorage and
   injects a theme picker panel into the Settings page.
   ============================================================ */
(function () {
  'use strict';

  var STORAGE_KEY = 'bustlauncher_theme';
  var DEFAULT_THEME = 'scratch';
  var LINK_ID = 'bust-theme-css';
  var PANEL_ID = 'bust-theme-panel';
  var THEMES_DIR = './themes/';
  var THEMES = Array.isArray(window.BUST_THEMES) && window.BUST_THEMES.length
    ? window.BUST_THEMES
    : [{ id: DEFAULT_THEME, name: 'Scratch', desc: '' }];

  var docEl = document.documentElement;

  function getTheme(id) {
    for (var i = 0; i < THEMES.length; i++) {
      if (THEMES[i].id === id) return THEMES[i];
    }
    return null;
  }

  function readSaved() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      return getTheme(saved) ? saved : DEFAULT_THEME;
    } catch (e) {
      return DEFAULT_THEME;
    }
  }

  function saveTheme(id) {
    try { localStorage.setItem(STORAGE_KEY, id); } catch (e) { /* ignore */ }
  }

  function getActive() {
    var id = docEl.getAttribute('data-bust-theme');
    return getTheme(id) ? id : DEFAULT_THEME;
  }

  /* Load the stylesheet for a theme; "scratch" means no stylesheet at all. */
  function loadThemeCss(id, done) {
    var old = document.getElementById(LINK_ID);
    if (id === DEFAULT_THEME) {
      if (old) {
        old.disabled = true;
        if (old.parentNode) old.parentNode.removeChild(old);
      }
      if (done) done(true);
      return;
    }
    if (old && old.getAttribute('data-theme') === id && !old.disabled) {
      if (done) done(true);
      return;
    }
    if (old) old.disabled = true;

    var link = document.createElement('link');
    link.id = LINK_ID;
    link.rel = 'stylesheet';
    link.href = THEMES_DIR + id + '.css';
    link.setAttribute('data-theme', id);

    var settled = false;
    function finish(ok) {
      if (settled) return;
      settled = true;
      if (old && old.parentNode) old.parentNode.removeChild(old);
      if (!ok && link.parentNode) link.parentNode.removeChild(link);
      if (done) done(ok);
    }
    link.addEventListener('load', function () { finish(true); });
    link.addEventListener('error', function () { finish(false); });
    document.head.appendChild(link);
  }

  function applyTheme(id, opts) {
    opts = opts || {};
    var theme = getTheme(id) || getTheme(DEFAULT_THEME);
    var previous = getActive();
    docEl.setAttribute('data-bust-theme', theme.id);
    if (opts.persist !== false) saveTheme(theme.id);

    loadThemeCss(theme.id, function (ok) {
      if (!ok && theme.id !== DEFAULT_THEME) {
        /* Missing stylesheet: fall back to the original theme. */
        docEl.setAttribute('data-bust-theme', DEFAULT_THEME);
        saveTheme(DEFAULT_THEME);
        syncPanel();
      }
      docEl.setAttribute('data-bust-theme-ready', docEl.getAttribute('data-bust-theme') || DEFAULT_THEME);
    });
    syncPanel();

    if (previous !== theme.id) {
      try {
        window.dispatchEvent(new CustomEvent('bust:theme-change', {
          detail: { id: theme.id, previous: previous }
        }));
      } catch (e) { /* ignore */ }
    }
  }

  function balanceGrid(grid) {
    var count = grid.children.length;
    var w = grid.clientWidth;
    if (!count || !w) return;
    var gap = 14;
    var maxCols = Math.max(1, Math.floor((w + gap) / (162 + gap)));
    var cols = Math.min(count, maxCols);
    // Even out rows so the last row never ends with a lonely tile (6 → 3+3, 7 → 4+3, 8 → 4+4, …).
    var rows = Math.ceil(count / cols);
    cols = Math.ceil(count / rows);
    var value = 'repeat(' + cols + ', minmax(0, 1fr))';
    if (grid.style.gridTemplateColumns !== value) grid.style.gridTemplateColumns = value;
  }

  /* ---------------- settings panel ---------------- */

  function buildPanel() {
    var section = document.createElement('section');
    section.id = PANEL_ID;
    section.setAttribute('aria-labelledby', 'bust-theme-title');

    var head = document.createElement('div');
    head.className = 'bust-theme-head';

    var headtext = document.createElement('div');
    headtext.className = 'bust-theme-headtext';

    var eyebrow = document.createElement('span');
    eyebrow.className = 'bust-theme-eyebrow';
    eyebrow.textContent = 'Оформление';

    var title = document.createElement('h3');
    title.className = 'bust-theme-title';
    title.id = 'bust-theme-title';
    title.textContent = 'Тема интерфейса';

    var sub = document.createElement('p');
    sub.className = 'bust-theme-sub';
    sub.textContent = 'Выбери настроение лаунчера — тема применится сразу и сохранится между запусками.';

    headtext.appendChild(eyebrow);
    headtext.appendChild(title);
    headtext.appendChild(sub);

    var pill = document.createElement('span');
    pill.className = 'bust-theme-pill';
    pill.setAttribute('aria-live', 'polite');

    head.appendChild(headtext);
    head.appendChild(pill);

    var grid = document.createElement('div');
    grid.className = 'bust-theme-grid';
    grid.setAttribute('role', 'radiogroup');
    grid.setAttribute('aria-labelledby', 'bust-theme-title');

    THEMES.forEach(function (theme) {
      var tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'bust-theme-tile';
      tile.setAttribute('role', 'radio');
      tile.setAttribute('data-theme-id', theme.id);
      tile.setAttribute('aria-checked', 'false');
      tile.setAttribute('aria-label', theme.name + (theme.desc ? ' — ' + theme.desc : ''));

      var swatch = document.createElement('span');
      swatch.className = 'bust-theme-swatch';
      swatch.setAttribute('aria-hidden', 'true');
      ['sw-side', 'sw-top', 'sw-card sw-a', 'sw-card sw-b', 'sw-cta'].forEach(function (cls) {
        var part = document.createElement('i');
        part.className = cls;
        swatch.appendChild(part);
      });

      var info = document.createElement('span');
      info.className = 'bust-theme-info';

      var name = document.createElement('span');
      name.className = 'bust-theme-name';
      name.textContent = theme.name;

      var desc = document.createElement('span');
      desc.className = 'bust-theme-desc';
      desc.textContent = theme.desc || '';

      info.appendChild(name);
      info.appendChild(desc);

      var check = document.createElement('span');
      check.className = 'bust-theme-check';
      check.setAttribute('aria-hidden', 'true');
      check.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

      tile.appendChild(swatch);
      tile.appendChild(info);
      tile.appendChild(check);

      tile.addEventListener('click', function () {
        applyTheme(theme.id);
      });

      grid.appendChild(tile);
    });

    // Keep rows balanced while the panel is responsive and while themes change
    // the settings column width (each theme may set its own content max-width).
    balanceGrid(grid);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(function () { balanceGrid(grid); }).observe(grid);
    }

    grid.addEventListener('keydown', function (e) {
      var key = e.key;
      if (key !== 'ArrowRight' && key !== 'ArrowLeft' && key !== 'ArrowDown' && key !== 'ArrowUp') return;
      var tiles = Array.prototype.slice.call(grid.querySelectorAll('.bust-theme-tile'));
      var idx = tiles.indexOf(document.activeElement);
      if (idx < 0) return;
      e.preventDefault();
      var dir = (key === 'ArrowRight' || key === 'ArrowDown') ? 1 : -1;
      var next = tiles[(idx + dir + tiles.length) % tiles.length];
      next.focus();
      applyTheme(next.getAttribute('data-theme-id'));
    });

    section.appendChild(head);
    section.appendChild(grid);
    return section;
  }

  function syncPanel() {
    var panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    var activeId = getActive();
    var activeTheme = getTheme(activeId) || THEMES[0];
    var tiles = panel.querySelectorAll('.bust-theme-tile');
    for (var i = 0; i < tiles.length; i++) {
      var on = tiles[i].getAttribute('data-theme-id') === activeTheme.id;
      var value = on ? 'true' : 'false';
      if (tiles[i].getAttribute('aria-checked') !== value) tiles[i].setAttribute('aria-checked', value);
    }
    var pill = panel.querySelector('.bust-theme-pill');
    /* Only touch the DOM when something changed: the observer reacts to childList
       mutations, so rewriting textContent with the same value would loop forever. */
    if (pill && pill.textContent !== activeTheme.name) pill.textContent = activeTheme.name;
  }

  function ensurePanel() {
    if (document.getElementById(PANEL_ID)) {
      syncPanel();
      return;
    }
    var container = document.querySelector('#root main .max-w-3xl');
    if (!container) return;
    if (!container.querySelector('[role="tablist"]')) return; /* only the Settings page */
    container.appendChild(buildPanel());
    syncPanel();
  }

  /* Runs synchronously from the observer callback (already a microtask).
     Avoid requestAnimationFrame: backgrounded Electron windows throttle it. */
  function scheduleEnsure() {
    ensurePanel();
  }

  var rootEl = document.getElementById('root');
  if (rootEl) {
    new MutationObserver(scheduleEnsure).observe(rootEl, { childList: true, subtree: true });
  }
  window.addEventListener('hashchange', scheduleEnsure);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleEnsure);
  } else {
    scheduleEnsure();
  }

  /* public API (also used by the redesign preview scripts) */
  window.BustThemes = {
    list: THEMES.slice(),
    active: getActive,
    apply: function (id, opts) { applyTheme(id, opts); },
    refresh: scheduleEnsure
  };

  /* boot: apply the stored theme as early as possible */
  applyTheme(readSaved(), { persist: false });
})();
