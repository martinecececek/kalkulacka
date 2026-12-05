'use strict';

/*
 * Site navigation, shared by every page.
 * Builds the top bar (brand, pages in groups, language switch) and a menu for
 * narrow screens, and puts the page description next to the page title.
 * Load it after i18n.js. To add a page, add it to NAV below.
 */
(() => {
  const NAV = [
    {
      group: 'Calculate',
      items: [
        { href: 'index.html', label: 'Calculator', desc: 'Functions, fractions, memory and history', icon: 'calc' },
        { href: 'coords.html', label: 'Coordinates', desc: 'Distance, bearing and area on the globe', icon: 'globe' },
      ],
    },
    {
      group: 'Sky',
      items: [
        { href: 'stars.html', label: 'Star map', desc: 'The night sky for any date, time and place', icon: 'star' },
        { href: 'sun.html', label: 'Sun', desc: 'Every day of the year, noon height and day length', icon: 'sun' },
      ],
    },
    {
      group: 'Learn',
      items: [
        { href: 'island.html', label: 'Island', desc: 'Topographic map 1 : 100 000 on an A3 sheet', icon: 'island' },
        { href: 'flashcards.html', label: 'Geolingo', desc: 'Study from JSON or CSV cards', icon: 'earth' },
      ],
    },
  ];

  const ICONS = {
    calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.2 2 9.3l6.9-1z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    island: '<path d="M2 18c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0"/><path d="M5 14c1.5-5 4-8 7-8 2.5 0 4.5 2.5 7 8z"/>',
    earth: '<circle cx="12" cy="12" r="10"/><path d="M3.2 9.2H7l2 2v2.3l2 2v6.3"/><path d="M8 3.4v2.4l2.4 1.7h2.8l1.6 2h3.4l2.4-2.6"/><path d="M21.7 14.6h-4.5l-1.7 1.9v4.9"/>',
    cards: '<rect x="3" y="6" width="14" height="15" rx="2"/><path d="M7 3h11a3 3 0 0 1 3 3v11"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
  };
  // size and colours are also set as attributes, so the icons stay small even if style.css is missing or stale
  const icon = name => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  const tr = s => (typeof t === 'function' ? t(s) : s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const all = NAV.flatMap(g => g.items.map(it => ({ ...it, group: g.group })));
  const current = all.find(it => it.href === file) || all[0];

  // ---- Top bar ----
  const bar = document.createElement('header');
  bar.className = 'site-bar';
  bar.setAttribute('data-no-i18n', '');
  bar.innerHTML = `
    <div class="site-bar-inner">
      <a class="brand" href="index.html">
        <span class="brand-logo">${icon('globe')}</span>
        <span class="brand-name">${esc(tr('Geo tools'))}</span>
      </a>
      <nav class="site-nav" aria-label="${esc(tr('Pages'))}">
        ${NAV.map(g => `<div class="nav-group" role="group" aria-label="${esc(tr(g.group))}" title="${esc(tr(g.group))}">
          ${g.items.map(it => `<a href="${it.href}"${it === current || it.href === current.href ? ' aria-current="page"' : ''} title="${esc(tr(it.desc))}">${icon(it.icon)}<span>${esc(tr(it.label))}</span></a>`).join('')}
        </div>`).join('')}
      </nav>
      <div class="site-tools">
        <div class="site-lang"></div>
        <button type="button" class="menu-btn" aria-expanded="false" aria-controls="site-menu" aria-label="${esc(tr('Menu'))}">
          ${icon('menu')}<span class="menu-current">${esc(tr(current.label))}</span>
        </button>
      </div>
    </div>
    <div class="site-menu" id="site-menu" hidden>
      ${NAV.map(g => `<section class="menu-group">
        <h2>${esc(tr(g.group))}</h2>
        ${g.items.map(it => `<a href="${it.href}"${it.href === current.href ? ' aria-current="page"' : ''}>
          <span class="menu-icon">${icon(it.icon)}</span>
          <span class="menu-text"><b>${esc(tr(it.label))}</b><small>${esc(tr(it.desc))}</small></span>
        </a>`).join('')}
      </section>`).join('')}
    </div>
    <div class="menu-backdrop" hidden></div>`;
  document.body.prepend(bar);

  // ---- Menu for narrow screens ----
  const btn = bar.querySelector('.menu-btn');
  const menu = bar.querySelector('.site-menu');
  const backdrop = bar.querySelector('.menu-backdrop');
  function setOpen(open) {
    menu.hidden = !open;
    backdrop.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.querySelector('svg').innerHTML = ICONS[open ? 'close' : 'menu'];
    bar.classList.toggle('menu-open', open);
    if (open) (menu.querySelector('[aria-current]') || menu.querySelector('a')).focus({ preventScroll: true });
  }
  btn.addEventListener('click', () => setOpen(menu.hidden));
  backdrop.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !menu.hidden) { setOpen(false); btn.focus(); }
  });
  matchMedia('(min-width: 1080px)').addEventListener('change', e => { if (e.matches) setOpen(false); });

  // ---- Page title: icon and short description ----
  const head = document.querySelector('.page-head');
  if (head) {
    const h1 = head.querySelector('h1');
    if (h1 && !head.querySelector('.page-desc')) {
      const title = document.createElement('div');
      title.className = 'page-title';
      h1.before(title);
      title.innerHTML = `<span class="page-icon" aria-hidden="true">${icon(current.icon)}</span>`;
      title.append(h1);
      const p = document.createElement('p');
      p.className = 'page-desc';
      p.setAttribute('data-no-i18n', '');
      p.textContent = tr(current.desc);
      title.append(p);
    }
  }
})();
