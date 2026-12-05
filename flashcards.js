'use strict';

/*
 * Flashcards from JSON or CSV.
 * Load a file (or pasted text) → pick the front/back/hint columns → study:
 * flip cards or type the answer, mark "know it" / "still learning", repeat the rest.
 * Decks and progress are kept in localStorage.
 */
(() => {
  const KEY = 'kalk-flash-v1';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- Storage ----------
  const store = (() => {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      // keep everything that was saved (XP, streak, badges live in d.stats), only fill in defaults
      if (d && Array.isArray(d.decks)) return { ...d, removed: Array.isArray(d.removed) ? d.removed : [], opts: { shuffle: true, reverse: false, unknown: false, mode: 'flip', ...d.opts } };
    } catch { /* storage unavailable or broken */ }
    return { decks: [], removed: [], opts: { shuffle: true, reverse: false, unknown: false, mode: 'flip' } };
  })();
  if (!store.opts.lessonsIntro) { store.opts.mode = 'lesson'; store.opts.lessonsIntro = true; }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { showError(t('Could not save: the browser storage is full.')); }
  }

  // ---------- Built-in decks (flashcards-decks.js) ----------
  // Added on the first visit. When the file changes, the cards are replaced and
  // "known" progress is carried over by the card's front text.
  function signature(cards) {
    let h = 5381;
    const s = JSON.stringify(cards);
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return cards.length + ':' + h.toString(36);
  }
  function syncBuiltins() {
    store.removed = store.removed || [];
    let changed = false;
    for (const b of window.BUILTIN_DECKS || []) {
      const sig = signature(b.cards);
      const d = store.decks.find(x => x.builtin === b.id);
      if (!d) {
        if (store.removed.includes(b.id)) continue;
        store.decks.push({ id: 'builtin-' + b.id, builtin: b.id, sig, name: b.name, cards: b.cards.map(c => ({ ...c })), known: [], created: 0 });
        changed = true;
      } else if (d.sig !== sig) {
        const known = new Set(d.known.map(i => d.cards[i] && d.cards[i].f).filter(Boolean));
        const lv = new Map(Object.entries(d.srs || {}).filter(([i]) => d.cards[i]).map(([i, v]) => [d.cards[i].f, v]));
        d.cards = b.cards.map(c => ({ ...c }));
        d.known = d.cards.map((c, i) => (known.has(c.f) ? i : -1)).filter(i => i >= 0);
        d.srs = {};
        d.cards.forEach((c, i) => { if (lv.has(c.f)) d.srs[i] = lv.get(c.f); });
        d.sig = sig;
        changed = true;
      }
    }
    if (changed) save();
  }
  syncBuiltins();

  // ---------- Parsing ----------
  // Counts with the right plural form (Czech has three: 1 kartička, 2–4 kartičky, 5+ kartiček)
  const PLURALS = {
    card: { en: ['card', 'cards'], cs: ['kartička', 'kartičky', 'kartiček'] },
    row: { en: ['row', 'rows'], cs: ['řádek', 'řádky', 'řádků'] },
    theme: { en: ['theme', 'themes'], cs: ['téma', 'témata', 'témat'] },
    day: { en: ['day', 'days'], cs: ['den', 'dny', 'dní'] },
    question: { en: ['question', 'questions'], cs: ['otázku', 'otázky', 'otázek'] },
    round: { en: ['round', 'rounds'], cs: ['kolo', 'kola', 'kol'] },
  };
  function count(n, word) {
    const p = PLURALS[word];
    if (LANG === 'cs') return `${n} ${p.cs[n === 1 ? 0 : n >= 2 && n <= 4 ? 1 : 2]}`;
    return `${n} ${p.en[n === 1 ? 0 : 1]}`;
  }

  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

  function detectDelimiter(text) {
    const lines = text.split(/\r?\n/).filter(l => l.trim()).slice(0, 12);
    let best = ',', bestScore = 0;
    for (const d of ['\t', ';', ',', '|']) {
      const counts = lines.map(l => {
        let n = 0, q = false;
        for (const c of l) { if (c === '"') q = !q; else if (c === d && !q) n++; }
        return n;
      });
      const min = Math.min(...counts);
      const score = min > 0 ? min + (counts.every(c => c === counts[0]) ? 0.5 : 0) : 0;
      if (score > bestScore) { bestScore = score; best = d; }
    }
    return best;
  }

  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const delim = detectDelimiter(text);
    const rows = [];
    let row = [], field = '', quoted = false, i = 0;
    while (i < text.length) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
        } else field += c;
      } else if (c === '"' && field.trim() === '') { quoted = true; field = ''; }
      else if (c === delim) { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
      i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.map(r => r.map(c => c.trim())).filter(r => r.some(c => c !== ''));
  }

  const cell = v => (v == null ? '' : typeof v === 'object' ? (Array.isArray(v) ? v.map(cell).join(', ') : JSON.stringify(v)) : String(v));

  // Returns { cols, rows, header: 'implicit' } for JSON
  function parseJSON(text) {
    let data = JSON.parse(text);
    if (data && !Array.isArray(data) && typeof data === 'object') {
      const inner = Object.values(data).find(v => Array.isArray(v) && v.length && typeof v[0] === 'object');
      if (inner) data = inner;
      else return { cols: ['key', 'value'], rows: Object.entries(data).map(([k, v]) => [k, cell(v)]) };
    }
    if (!Array.isArray(data) || !data.length) throw new Error('empty');
    if (data.every(Array.isArray)) {
      const w = Math.max(...data.map(r => r.length));
      return { cols: Array.from({ length: w }, (_, i) => t('Column {n}', { n: i + 1 })), rows: data.map(r => Array.from({ length: w }, (_, i) => cell(r[i]))) };
    }
    if (data.every(x => x && typeof x === 'object')) {
      const cols = [];
      for (const o of data) for (const k of Object.keys(o)) if (!cols.includes(k)) cols.push(k);
      return { cols, rows: data.map(o => cols.map(k => cell(o[k]))) };
    }
    return { cols: [t('Column {n}', { n: 1 })], rows: data.map(v => [cell(v)]) };
  }

  const FRONT = ['front', 'question', 'term', 'word', 'q', 'prompt', 'otazka', 'pojem', 'slovo', 'predni', 'predni strana', 'cesky', 'czech', 'cz'];
  const BACK = ['back', 'answer', 'definition', 'meaning', 'translation', 'a', 'odpoved', 'vyznam', 'definice', 'preklad', 'zadni', 'zadni strana', 'anglicky', 'english', 'en'];
  const EXTRA = ['hint', 'note', 'notes', 'example', 'extra', 'comment', 'napoveda', 'poznamka', 'priklad', 'komentar'];
  const THEME = ['theme', 'topic', 'category', 'chapter', 'section', 'group', 'subject', 'lesson', 'unit', 'tag',
    'tema', 'okruh', 'kategorie', 'kapitola', 'oblast', 'skupina', 'predmet', 'lekce', 'tematicky okruh'];
  const isKnownName = s => [...FRONT, ...BACK, ...EXTRA, ...THEME].includes(norm(s));

  // Themes of a deck in the order they first appear: [[name, count], ...]; '' = cards without a theme
  function themesOf(d) {
    const m = new Map();
    for (const c of d.cards) m.set(c.th || '', (m.get(c.th || '') || 0) + 1);
    return [...m];
  }
  const namedThemes = d => themesOf(d).filter(([n]) => n);

  // ---------- Library: loading ----------
  let pending = null; // data waiting in the setup panel

  function showError(msg) {
    const el = $('load-error');
    el.textContent = msg;
    el.hidden = !msg;
  }

  function loadText(text, name) {
    showError('');
    text = String(text || '');
    if (!text.trim()) { showError(t('The file is empty.')); return; }
    const trimmed = text.replace(/^﻿/, '').trim();
    let table;
    try {
      if (trimmed[0] === '[' || trimmed[0] === '{') {
        const j = parseJSON(trimmed);
        table = { kind: 'json', cols: j.cols, rows: j.rows };
      } else {
        const rows = parseCSV(trimmed);
        if (!rows.length) throw new Error('empty');
        const w = Math.max(...rows.map(r => r.length));
        rows.forEach(r => { while (r.length < w) r.push(''); });
        table = { kind: 'csv', rows, header: rows.length > 1 && rows[0].some(isKnownName) };
      }
    } catch (e) {
      showError(trimmed[0] === '[' || trimmed[0] === '{' ? t('This is not valid JSON.') : t('Could not read the data.'));
      return;
    }
    const width = table.kind === 'json' ? table.cols.length : table.rows[0].length;
    if (width < 2) { showError(t('The data needs at least two columns: one for the front and one for the back.')); return; }
    pending = { ...table, name: (name || t('New deck')).replace(/\.(json|csv|tsv|txt)$/i, '') };
    openSetup();
  }

  function columns() {
    if (pending.kind === 'json') return pending.cols;
    return pending.header ? pending.rows[0].map((c, i) => c || t('Column {n}', { n: i + 1 })) : pending.rows[0].map((_, i) => t('Column {n}', { n: i + 1 }));
  }
  function dataRows() {
    return pending.kind === 'json' ? pending.rows : pending.header ? pending.rows.slice(1) : pending.rows;
  }

  function guessColumns() {
    const names = (pending.kind === 'json' || pending.header) ? columns().map(norm) : [];
    let f = names.findIndex(n => FRONT.includes(n));
    let b = names.findIndex(n => BACK.includes(n));
    const x = names.findIndex(n => EXTRA.includes(n));
    const th = names.findIndex(n => THEME.includes(n));
    if (f < 0) f = [0, 1, 2, 3].find(i => i !== b && i !== x && i !== th);
    if (b < 0 || b === f) b = [0, 1, 2, 3, 4].find(i => i !== f && i !== x && i !== th);
    pending.map = { f, b, x, th };
  }

  function openSetup() {
    $('setup').hidden = false;
    $('deck-name').value = pending.name;
    $('has-header').parentElement.hidden = pending.kind === 'json';
    $('has-header').checked = !!pending.header;
    $('deck-theme').value = '';
    guessColumns();
    fillSelects();
    renderPreview();
    $('setup').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function fillSelects() {
    const cols = columns();
    const opts = (sel, none) => (none ? `<option value="-1">${esc(t('— none —'))}</option>` : '')
      + cols.map((c, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${esc(c)}</option>`).join('');
    $('col-front').innerHTML = opts(pending.map.f);
    $('col-back').innerHTML = opts(pending.map.b);
    $('col-extra').innerHTML = opts(pending.map.x, true);
    $('col-extra').value = String(pending.map.x);
    $('col-theme').innerHTML = opts(pending.map.th, true);
    $('col-theme').value = String(pending.map.th);
  }

  function buildCards() {
    const { f, b, x, th } = pending.map;
    const fallback = $('deck-theme').value.trim();
    return dataRows()
      .map(r => {
        const c = { f: (r[f] || '').trim(), b: (r[b] || '').trim(), x: x >= 0 ? (r[x] || '').trim() : '' };
        const theme = (th >= 0 ? (r[th] || '').trim() : '') || fallback;
        if (theme) c.th = theme;
        return c;
      })
      .filter(c => c.f && c.b);
  }

  function renderPreview() {
    const cols = columns(), rows = dataRows();
    const { f, b, x, th } = pending.map;
    const role = i => (i === f ? 'role-front' : i === b ? 'role-back' : i === x ? 'role-extra' : i === th ? 'role-theme' : '');
    const tag = i => (i === f ? ` · ${t('front')}` : i === b ? ` · ${t('back')}` : i === x ? ` · ${t('hint')}` : i === th ? ` · ${t('theme')}` : '');
    let h = '<thead><tr>' + cols.map((c, i) => `<th class="${role(i)}">${esc(c)}${esc(tag(i))}</th>`).join('') + '</tr></thead><tbody>';
    for (const r of rows.slice(0, 8)) h += '<tr>' + cols.map((_, i) => `<td class="${role(i)}">${esc(r[i] || '')}</td>`).join('') + '</tr>';
    if (rows.length > 8) h += `<tr><td colspan="${cols.length}" class="muted">… ${esc(t('{rows} more', { rows: count(rows.length - 8, 'row') }))}</td></tr>`;
    $('preview').innerHTML = h + '</tbody>';
    const cards = buildCards(), n = cards.length, skipped = rows.length - n;
    const nThemes = new Set(cards.map(c => c.th).filter(Boolean)).size;
    $('setup-info').textContent = count(n, 'card') + (nThemes ? ' · ' + count(nThemes, 'theme') : '') + (skipped ? ' · ' + t('{rows} without a front or back left out', { rows: count(skipped, 'row') }) : '');
    $('create').disabled = n === 0;
  }

  // ---------- Library: decks ----------
  function knownCount(deck) { return deck.known.filter(i => i < deck.cards.length).length; }

  function renderDecks() {
    $('no-decks').hidden = store.decks.length > 0;
    if (window.FCLesson) window.FCLesson.renderStats();
    $('restore-builtin').hidden = !(store.removed || []).some(id => (window.BUILTIN_DECKS || []).some(b => b.id === id));
    $('decks').innerHTML = store.decks.map(d => {
      const k = knownCount(d), n = d.cards.length, nt = namedThemes(d).length;
      return `<li class="deck" data-id="${esc(d.id)}">
        <div>
          <div class="deck-name">${esc(d.name)}${d.builtin ? ` <span class="badge">${esc(t('Built-in'))}</span>` : ''}</div>
          <div class="deck-meta">${esc(count(n, 'card'))} · ${esc(t('{k} known', { k }))}${nt ? ' · ' + esc(count(nt, 'theme')) : ''}</div>
          <div class="deck-bar"><div style="width:${n ? (k / n * 100).toFixed(1) : 0}%"></div></div>
        </div>
        <div class="deck-actions">
          <button type="button" class="primary" data-act="study">${esc(t('Study'))}</button>
          <button type="button" class="small" data-act="rename">${esc(t('Rename'))}</button>
          <button type="button" class="small" data-act="json">JSON</button>
          <button type="button" class="small" data-act="csv">CSV</button>
          <button type="button" class="small danger-text" data-act="delete">${esc(t('Delete'))}</button>
        </div>
      </li>`;
    }).join('');
  }

  function download(text, type, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const fileName = s => (s || 'deck').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'deck';
  const csvCell = s => (/[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

  $('decks').addEventListener('click', e => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const deck = store.decks.find(d => d.id === btn.closest('.deck').dataset.id);
    if (!deck) return;
    switch (btn.dataset.act) {
      case 'study': openStudy(deck); break;
      case 'rename': {
        const name = prompt(t('New name for the deck'), deck.name);
        if (name && name.trim()) { deck.name = name.trim(); save(); renderDecks(); }
        break;
      }
      case 'json':
        download(JSON.stringify(deck.cards.map(c => {
          const o = { front: c.f, back: c.b };
          if (c.x) o.hint = c.x;
          if (c.th) o.theme = c.th;
          return o;
        }), null, 2), 'application/json', fileName(deck.name) + '.json');
        break;
      case 'csv':
        download('﻿front;back;hint;theme\r\n' + deck.cards.map(c => [c.f, c.b, c.x || '', c.th || ''].map(csvCell).join(';')).join('\r\n'), 'text/csv', fileName(deck.name) + '.csv');
        break;
      case 'delete':
        if (confirm(t('Delete the deck "{name}"?', { name: deck.name }))) {
          store.decks = store.decks.filter(d => d !== deck);
          if (deck.builtin) (store.removed = store.removed || []).push(deck.builtin);
          save(); renderDecks();
        }
        break;
    }
  });

  // File input, drag and drop, paste, sample
  function readFile(file) {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => loadText(r.result, file.name);
    r.onerror = () => showError(t('Could not read the data.'));
    r.readAsText(file);
  }
  $('file').addEventListener('change', () => { readFile($('file').files[0]); $('file').value = ''; });
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('over')));
  drop.addEventListener('drop', e => { e.preventDefault(); readFile(e.dataTransfer.files[0]); });
  // dropping anywhere on the library works too
  document.addEventListener('dragover', e => { if (!$('library').hidden) e.preventDefault(); });
  document.addEventListener('drop', e => { if (!$('library').hidden && !drop.contains(e.target)) { e.preventDefault(); readFile(e.dataTransfer.files[0]); } });
  $('restore-builtin').addEventListener('click', () => { store.removed = []; syncBuiltins(); renderDecks(); });
  $('paste-load').addEventListener('click', () => loadText($('paste').value, t('Pasted cards')));

  const SAMPLE = `pojem;význam;nápověda;téma
vrstevnice;čára spojující body se stejnou nadmořskou výškou;hnědá barva;Výškopis
zdůrazněná vrstevnice;silnější vrstevnice, obvykle každá 4. nebo 5.;;Výškopis
kóta;výškový bod s uvedenou nadmořskou výškou;černá tečka s číslem;Výškopis
interval vrstevnic;výškový rozdíl dvou sousedních vrstevnic;;Výškopis
hřbetnice;čára spojující nejvyšší místa hřbetu;;Tvary reliéfu
údolnice;čára spojující nejnižší místa údolí;tudy teče voda;Tvary reliéfu
úpatnice;čára, kde svah přechází v rovinu;;Tvary reliéfu
výškopis;znázornění terénu: vrstevnice, kóty, šrafy;;Obsah mapy
polohopis;sídla, komunikace, vodstvo, porost a hranice;;Obsah mapy
popis;názvy a vysvětlující texty na mapě;;Obsah mapy
legenda;vysvětlivky všech použitých mapových znaků;;Obsah mapy
rám mapy;vnitřní a vnější rám s údaji o zeměpisných souřadnicích;;Obsah mapy
UTM;příčné válcové zobrazení v pásech širokých 6°;Universal Transverse Mercator;Zobrazení a měřítko
střední poledník pásu UTM;λ = 3° + 6° · n;;Zobrazení a měřítko
měřítko 1 : 100 000;1 cm na mapě = 1 km ve skutečnosti;;Zobrazení a měřítko`;
  $('sample').addEventListener('click', () => loadText(SAMPLE, t('Cartography terms')));

  // Setup panel
  $('has-header').addEventListener('change', () => { pending.header = $('has-header').checked; guessColumns(); fillSelects(); renderPreview(); });
  $('deck-theme').addEventListener('input', renderPreview);
  for (const [id, key] of [['col-front', 'f'], ['col-back', 'b'], ['col-extra', 'x'], ['col-theme', 'th']]) {
    $(id).addEventListener('change', () => { pending.map[key] = +$(id).value; renderPreview(); });
  }
  $('cancel-setup').addEventListener('click', () => { pending = null; $('setup').hidden = true; });
  $('create').addEventListener('click', () => {
    const cards = buildCards();
    if (!cards.length) return;
    const deck = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: $('deck-name').value.trim() || pending.name, cards, known: [], created: Date.now() };
    store.decks.unshift(deck);
    save();
    pending = null;
    $('setup').hidden = true;
    renderDecks();
    openStudy(deck);
  });

  // ---------- Study ----------
  let deck = null;
  let queue = [];   // card indices for this round
  let pos = 0;
  let flipped = false;
  const results = new Map(); // card index → true (know it) / false (still learning)
  let typeState = 'asking';

  const opts = store.opts;

  function openStudy(d) {
    deck = d;
    $('library').hidden = true;
    $('study').hidden = false;
    $('study-title').textContent = deck.name;
    setOn('opt-shuffle', opts.shuffle);
    setOn('opt-reverse', opts.reverse);
    setOn('opt-unknown', opts.unknown);
    queue = []; pos = 0; results.clear();
    $('summary').hidden = true;
    $('search').value = '';
    renderThemeFilter();
    setMode(opts.mode);
    startRound(null);
    if (queue.length && opts.mode !== 'list') toggleStageParts(true);
    window.scrollTo({ top: 0 });
  }

  function closeStudy() {
    settleFly();
    deck = null;
    $('study').hidden = true;
    $('library').hidden = false;
    renderDecks();
  }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // Theme filter: deck.themeFilter is 'all', 'none' (cards without a theme) or 't:' + theme name
  function inTheme(c) {
    const fl = deck.themeFilter || 'all';
    if (fl === 'all') return true;
    if (fl === 'none') return !c.th;
    return c.th === fl.slice(2);
  }
  function renderThemeFilter() {
    const all = themesOf(deck), named = all.filter(([n]) => n);
    $('theme-filter').hidden = named.length === 0;
    const valid = ['all', ...all.map(([n]) => (n ? 't:' + n : 'none'))];
    if (!valid.includes(deck.themeFilter || 'all')) deck.themeFilter = 'all';
    $('opt-theme').innerHTML = `<option value="all">${esc(t('All themes'))} (${deck.cards.length})</option>`
      + all.map(([n, k]) => `<option value="${esc(n ? 't:' + n : 'none')}">${esc(n || t('No theme'))} (${k})</option>`).join('');
    $('opt-theme').value = deck.themeFilter || 'all';
    $('theme-list').innerHTML = named.map(([n]) => `<option value="${esc(n)}"></option>`).join('');
  }

  // indices: the cards to go through, or null for "all (or all unknown) in the chosen theme"
  function startRound(indices) {
    settleFly();
    streak = 0;
    let list = indices || deck.cards.map((_, i) => i).filter(i => inTheme(deck.cards[i]));
    if (!indices && opts.unknown) list = list.filter(i => !deck.known.includes(i));
    queue = opts.shuffle ? shuffle(list.slice()) : list.slice();
    pos = 0;
    results.clear();
    $('summary').hidden = true;
    if (!queue.length) { showSummary(true); return; }
    showCard();
  }

  const IMG = /^(https?:\/\/\S+\.(png|jpe?g|gif|svg|webp|avif)(\?\S*)?|data:image\/[\w+.-]+;base64,\S+)$/i;
  function renderValue(s) {
    const v = String(s).trim();
    if (IMG.test(v)) return `<img src="${esc(v)}" alt="">`;
    return esc(v).replace(/\n/g, '<br>');
  }
  function sizeClass(s) { return s.length > 160 ? 'face-body very-long' : s.length > 50 ? 'face-body long' : 'face-body'; }

  const sides = c => (opts.reverse ? [c.b, c.f] : [c.f, c.b]);

  function setFlipped(v, animate = true) {
    flipped = v;
    const el = $('flash');
    if (!animate) el.classList.add('no-anim');
    el.classList.toggle('flipped', v);
    if (!animate) { void el.offsetWidth; el.classList.remove('no-anim'); }
  }

  function showCard() {
    const idx = queue[pos];
    const c = deck.cards[idx];
    const [front, back] = sides(c);
    setFlipped(false, false);
    $('flash').classList.remove('swipe-ok', 'swipe-again');
    showStamp(null);
    $('face-front').className = sizeClass(front);
    $('face-front').innerHTML = renderValue(front);
    $('face-back').className = sizeClass(back);
    $('face-back').innerHTML = renderValue(back);
    $('face-hint').innerHTML = c.x ? renderValue(c.x) : '';
    for (const id of ['face-front', 'face-back']) $(id).parentElement.dataset.theme = c.th || '';
    $('face-front').parentElement.dataset.side = t(opts.reverse ? 'Answer' : 'Question');
    $('face-back').parentElement.dataset.side = t(opts.reverse ? 'Question' : 'Answer');
    typeState = 'asking';
    $('type-input').value = '';
    $('type-result').innerHTML = '';
    $('type-result').className = 'type-result';
    $('type-check').textContent = t('Check');
    if (opts.mode === 'type') setTimeout(() => $('type-input').focus(), 0);
    updateCounts();
  }

  function updateCounts() {
    const n = queue.length;
    let ok = 0, again = 0;
    for (const v of results.values()) v ? ok++ : again++;
    $('count-pos').textContent = n ? t('Card {i} of {n}', { i: Math.min(pos + 1, n), n }) : '';
    $('count-known').textContent = t('{k} known', { k: ok });
    $('count-again').textContent = t('{k} still learning', { k: again });
    $('bar').style.width = n ? `${(Math.min(pos, n) / n) * 100}%` : '0';
  }

  // ---------- Animations ----------
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let fly = null;   // the card flying away: { anim, done }
  let streak = 0;   // cards known in a row

  // el.animate + a callback that runs once when it ends. A timer backs up onfinish,
  // because animations pause in background tabs and the card must still move on.
  function play(el, frames, o, onEnd) {
    const anim = el.animate(frames, o);
    if (onEnd) {
      let called = false;
      const end = () => { if (!called) { called = true; onEnd(anim); } };
      anim.onfinish = end;
      setTimeout(end, (o.duration || 0) + (o.delay || 0) + 80);
    }
    return anim;
  }

  // Finish a flying card right away (another mark, a mode switch, leaving the deck…)
  function settleFly() {
    if (!fly) return;
    const f = fly;
    fly = null;
    f.anim.cancel();
    f.done();
  }

  function showStamp(know, opacity = 1) {
    const st = $('stamp');
    if (know == null) { st.className = 'stamp'; st.style.opacity = ''; return; }
    st.className = 'stamp ' + (know ? 'ok' : 'again');
    st.textContent = t(know ? 'Know it' : 'Still learning');
    st.style.opacity = opacity;
  }

  function enterCard(fromLeft) {
    if (reduced || $('flash').hidden) return;
    play($('flash'), fromLeft
      ? [{ transform: 'translateX(-60px) rotate(-4deg)', opacity: 0 }, { transform: 'none', opacity: 1 }]
      : [{ transform: 'translateY(26px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1.15)' }, a => a.cancel());
  }

  function fxLayer() {
    let l = $('fx');
    if (!l) {
      l = document.createElement('div');
      l.id = 'fx';
      l.className = 'fx';
      l.setAttribute('aria-hidden', 'true');
      l.setAttribute('data-no-i18n', '');
      document.body.append(l);
    }
    return l;
  }
  function centerOf(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function floatText(text, x, y, cls) {
    const el = document.createElement('span');
    el.className = 'fx-float ' + cls;
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    fxLayer().append(el);
    play(el, [
      { transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 },
      { transform: 'translate(-50%, -110%) scale(1.15)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%, -260%) scale(1)', opacity: 0 },
    ], { duration: 900, easing: 'ease-out' }, () => el.remove());
  }
  function sparks(x, y, colors, n = 12, dist = 70) {
    const layer = fxLayer();
    for (let i = 0; i < n; i++) {
      const el = document.createElement('span');
      el.className = 'fx-spark';
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.background = colors[i % colors.length];
      layer.append(el);
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = dist * (0.6 + Math.random() * 0.6);
      play(el, [
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(0)`, opacity: 0.2 },
      ], { duration: 550 + Math.random() * 300, easing: 'cubic-bezier(.1,.8,.3,1)' }, () => el.remove());
    }
  }
  function confetti() {
    if (reduced) return;
    const layer = fxLayer(), colors = ['#2f9e5b', '#a855f7', '#f5b40b', '#3b82f6', '#ef4444', '#14b8a6'];
    for (let i = 0; i < 90; i++) {
      const el = document.createElement('span');
      el.className = 'fx-confetti';
      el.style.left = Math.random() * 100 + 'vw';
      el.style.background = colors[i % colors.length];
      if (i % 3 === 0) el.style.borderRadius = '50%';
      layer.append(el);
      const drift = (Math.random() - 0.5) * 200, spin = (Math.random() - 0.5) * 1440;
      play(el, [
        { transform: 'translate(0, -5vh) rotate(0deg)', opacity: 1 },
        { transform: `translate(${drift}px, 105vh) rotate(${spin}deg)`, opacity: 0.9 },
      ], { duration: 1800 + Math.random() * 1400, delay: Math.random() * 500, easing: 'cubic-bezier(.25,.4,.6,1)' }, () => el.remove());
    }
  }
  function pop(el) {
    if (reduced) return;
    el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
  }
  function shake(el) {
    if (reduced) return;
    el.animate([0, -12, 10, -8, 6, -3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 420, easing: 'ease-out' });
  }

  // "+1", sparks and the streak after marking a card
  function feedback(know) {
    const btn = $(know ? 'btn-know' : 'btn-again');
    const from = centerOf(btn.offsetParent ? btn : $('flash'));
    if (!reduced) {
      floatText(know ? '+1' : '↺', from.x, from.y - 10, know ? 'ok' : 'again');
      if (know) sparks(from.x, from.y, ['#2f9e5b', '#7ddc9f', '#f5b40b']);
    }
    pop($(know ? 'known-wrap' : 'again-wrap'));
    const st = $('streak');
    st.hidden = streak < 3;
    if (streak >= 3) {
      st.textContent = '🔥 ' + t('{n} in a row', { n: streak });
      pop(st);
      if (streak % 5 === 0 && !reduced) {
        const c = centerOf($('flash'));
        floatText(t('{n} in a row', { n: streak }) + '!', c.x, c.y - 40, 'streak-float');
        sparks(c.x, c.y, ['#f5b40b', '#ef4444', '#a855f7', '#2f9e5b'], 24, 160);
      }
    }
  }

  function mark(know, fromX = 0) {
    settleFly();
    if (!deck || pos >= queue.length) return;
    const idx = queue[pos];
    results.set(idx, know);
    const has = deck.known.includes(idx);
    if (know && !has) deck.known.push(idx);
    if (!know && has) deck.known = deck.known.filter(i => i !== idx);
    save();
    streak = know ? streak + 1 : 0;
    pos++;
    updateCounts();
    feedback(know);
    const next = () => { if (pos >= queue.length) showSummary(false); else showCard(); };
    const el = $('flash');
    if (reduced || el.hidden) { next(); return; }
    // the card flies off: right and up for "know it", left and down for "still learning"
    const dir = know ? 1 : -1;
    el.classList.add(know ? 'swipe-ok' : 'swipe-again');
    showStamp(know);
    const anim = play(el, [
      { transform: `translateX(${fromX}px) rotate(${fromX / 25}deg)`, opacity: 1 },
      { transform: `translate(${fromX + dir * Math.min(innerWidth * 0.75, 760)}px, ${know ? -40 : 50}px) rotate(${dir * 24}deg)`, opacity: 0 },
    ], { duration: 380, easing: 'cubic-bezier(.45,0,.8,.35)', fill: 'forwards' }, a => { if (fly && fly.anim === a) settleFly(); });
    const done = () => {
      el.classList.remove('swipe-ok', 'swipe-again');
      showStamp(null);
      next();
      if (pos < queue.length) enterCard(false);
    };
    fly = { anim, done };
  }

  function previous() {
    settleFly();
    if (pos === 0) return;
    pos--;
    streak = 0;
    $('summary').hidden = true;
    toggleStageParts(true);
    showCard();
    enterCard(true);
  }

  function showSummary(nothingLeft) {
    updateCounts();
    $('bar').style.width = '100%';
    $('summary').hidden = false;
    let ok = 0, again = 0;
    for (const v of results.values()) v ? ok++ : again++;
    const pct = nothingLeft ? 100 : Math.round(ok / Math.max(1, queue.length) * 100);
    $('summary-msg').textContent = t(pct >= 90 ? 'Excellent!' : pct >= 70 ? 'Well done!' : pct >= 40 ? 'Getting there.' : 'Keep practising, it will come.');
    animateRing(pct);
    if (pct >= 80 && (nothingLeft || queue.length >= 3)) setTimeout(confetti, reduced ? 0 : 250);
    else if (!reduced) $('summary').animate([{ transform: 'translateY(20px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 350, easing: 'ease-out' });
    $('summary-text').textContent = nothingLeft
      ? ((deck.themeFilter || 'all') === 'all' ? t('You know all the cards in this deck.') : t('You know all the cards in this theme.'))
      : t('You knew {k} of {n} cards.', { k: ok, n: queue.length });
    $('again-round').hidden = again === 0;
    $('again-round').textContent = again === 1 ? t('Repeat the card I didn\'t know') : t('Repeat the {cards} I didn\'t know', { cards: count(again, 'card') });
    toggleStageParts(false);
  }

  // Score ring: the arc grows and the number counts up
  let ringRaf = 0;
  function animateRing(pct) {
    const fg = $('ring-fg'), C = 2 * Math.PI * 52;
    fg.style.strokeDasharray = C;
    fg.style.transition = 'none';
    fg.style.strokeDashoffset = C;
    fg.style.stroke = pct >= 70 ? '#2f9e5b' : pct >= 40 ? '#f5b40b' : '#d9822b';
    void fg.getBoundingClientRect();
    fg.style.transition = reduced ? 'none' : '';
    fg.style.strokeDashoffset = C * (1 - pct / 100);
    cancelAnimationFrame(ringRaf);
    if (reduced) { $('ring-num').textContent = pct + ' %'; return; }
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, Math.max(0, (now - t0) / 1000)), e = 1 - Math.pow(1 - k, 3);
      $('ring-num').textContent = Math.round(pct * e) + ' %';
      if (k < 1) ringRaf = requestAnimationFrame(step);
    };
    ringRaf = requestAnimationFrame(step);
    setTimeout(() => { cancelAnimationFrame(ringRaf); $('ring-num').textContent = pct + ' %'; }, 1100);
  }

  function toggleStageParts(show) {
    $('flash').hidden = !show;
    $('answer-btns').hidden = !show || opts.mode === 'type';
    $('type-box').hidden = !show || opts.mode !== 'type';
    document.querySelector('.nav-btns').hidden = !show;
  }

  function setMode(mode) {
    settleFly();
    if (mode === 'lesson' && !window.FCLesson) mode = 'flip';
    opts.mode = mode;
    save();
    for (const b of document.querySelectorAll('[data-mode]')) b.classList.toggle('active', b.dataset.mode === mode);
    const list = mode === 'list', lesson = mode === 'lesson';
    $('list').hidden = !list;
    $('path').hidden = !lesson;
    $('stage').hidden = list || lesson;
    document.querySelector('.study-opts').hidden = lesson;
    document.querySelector('.progress').hidden = list || lesson;
    document.querySelector('.counts').hidden = list || lesson;
    for (const id of ['opt-shuffle', 'opt-unknown']) $(id).hidden = list;
    $('restart').hidden = list;
    if (lesson) { window.FCLesson.renderPath(deck); return; }
    if (list) { renderList(); return; }
    const done = !$('summary').hidden;
    toggleStageParts(!done);
    if (!done && queue.length) showCard();
  }

  // ---------- Type the answer ----------
  const simple = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  // Damerau–Levenshtein distance: a swapped pair of letters counts as one mistake
  function distance(a, b) {
    const m = a.length, n = b.length;
    const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  // How many small mistakes an answer of this length may have
  const tolerance = n => (n <= 3 ? 0 : n <= 7 ? 1 : n <= 12 ? 2 : 3);
  const sortWords = s => s.split(' ').sort().join(' ');

  // 'right', 'typo' (accepted with a small slip) or 'wrong'.
  // Capitals, accents, punctuation, word order and text in brackets do not matter.
  // Several accepted answers can be split by ; / , | or "or" / "nebo" / "neboli".
  // Leaving out a word of a longer term is accepted as a slip, as long as the main (longest) word is there.
  function judge(input, answer) {
    const got = simple(input);
    if (!got) return 'wrong';
    const noBrackets = x => x.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
    const parts = [answer, ...answer.split(/\s*[;/|,]\s*|\s+(?:or|nebo|neboli)\s+/i)];
    const options = [...new Set(parts.flatMap(o => [o, noBrackets(o)]).map(simple).filter(Boolean))];
    const gotSorted = sortWords(got);
    if (options.some(o => o === got || sortWords(o) === gotSorted)) return 'right';
    if (options.some(o => distance(o, got) <= tolerance(o.length) || distance(sortWords(o), gotSorted) <= tolerance(o.length))) return 'typo';
    const near = (w, x) => w === x || distance(w, x) <= tolerance(x.length);
    const gw = got.split(' ');
    for (const o of options) {
      const ow = o.split(' ');
      if (ow.length < 2) continue;
      const longest = ow.reduce((x, y) => (y.length > x.length ? y : x));
      if (gw.length * 2 >= ow.length && gw.every(w => ow.some(x => near(w, x))) && gw.some(w => near(w, longest))) return 'typo';
    }
    return 'wrong';
  }

  $('type-box').addEventListener('submit', e => {
    e.preventDefault();
    if (pos >= queue.length) return;
    if (typeState === 'answered') { mark(results.get(queue[pos]) === true); return; }
    const c = deck.cards[queue[pos]];
    const answer = sides(c)[1];
    const res = judge($('type-input').value, answer);
    const box = $('type-result');
    typeState = 'answered';
    setFlipped(true);
    results.set(queue[pos], res !== 'wrong');
    updateCounts();
    const el = $('flash');
    if (res === 'wrong') { el.classList.add('swipe-again'); shake(el); }
    else { el.classList.add('swipe-ok'); const c = centerOf(el); if (!reduced) sparks(c.x, c.y, ['#2f9e5b', '#7ddc9f', '#f5b40b'], 14, 120); }
    if (res === 'right') {
      box.className = 'type-result right';
      box.textContent = t('Correct!') + ' ' + t('Press Enter for the next card.');
    } else if (res === 'typo') {
      box.className = 'type-result right';
      box.textContent = t('Correct, with a small typo.') + ' ' + t('Press Enter for the next card.');
    } else {
      box.className = 'type-result wrong';
      const yours = $('type-input').value.trim();
      box.innerHTML = (yours ? `<span class="yours">${esc(yours)}</span> → ` : '') + `<b>${esc(answer)}</b> `
        + `<button type="button" class="small" id="override">${esc(t('I was right'))}</button>`;
      $('override').addEventListener('click', () => { results.set(queue[pos], true); mark(true); });
    }
    $('type-check').textContent = t('Next');
  });
  $('type-input').addEventListener('input', () => { if (typeState === 'asking') $('type-check').textContent = t('Check'); });

  // ---------- All cards list ----------
  let shown = []; // card indices visible in the list (search + theme filter)
  function renderList() {
    const q = simple($('search').value);
    const rows = deck.cards.map((c, i) => ({ c, i }))
      .filter(({ c }) => inTheme(c) && (!q || simple(`${c.f} ${c.b} ${c.x || ''} ${c.th || ''}`).includes(q)));
    shown = rows.map(r => r.i);
    let h = `<thead><tr><th>#</th><th>${esc(t('Front'))}</th><th>${esc(t('Back'))}</th><th>${esc(t('Hint'))}</th><th>${esc(t('Theme'))}</th><th></th></tr></thead><tbody>`;
    for (const { c, i } of rows) {
      const known = deck.known.includes(i);
      h += `<tr><td class="num">${i + 1}</td><td>${renderValue(c.f)}</td><td>${renderValue(c.b)}</td><td>${c.x ? renderValue(c.x) : ''}</td>`
        + `<td class="theme-cell"><input class="theme-input" list="theme-list" data-i="${i}" value="${esc(c.th || '')}" aria-label="${esc(t('Theme'))}"></td>`
        + `<td class="state"><button type="button" class="state-btn ${known ? 'known' : 'learning'}" data-i="${i}">${esc(t(known ? 'Known' : 'Learning'))}</button></td></tr>`;
    }
    $('cards-table').innerHTML = h + '</tbody>';
    $('bulk-info').textContent = count(shown.length, 'card');
    $('bulk-set').disabled = shown.length === 0;
  }
  $('search').addEventListener('input', renderList);

  function setTheme(c, v) {
    v = v.trim();
    if (v) c.th = v; else delete c.th;
  }
  // Edit one card's theme right in the table (the list is not re-rendered so Tab keeps working)
  $('cards-table').addEventListener('change', e => {
    const inp = e.target.closest('.theme-input');
    if (!inp) return;
    setTheme(deck.cards[+inp.dataset.i], inp.value);
    save();
    renderThemeFilter();
  });
  $('cards-table').addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.closest('.theme-input')) { e.preventDefault(); e.target.blur(); }
  });
  // One theme for every card shown (e.g. search "hornin", then set the theme "Petrologie")
  $('bulk').addEventListener('submit', e => {
    e.preventDefault();
    if (!shown.length) return;
    const v = $('bulk-theme').value.trim();
    const msg = v ? t('Set the theme "{theme}" for {cards}?', { theme: v, cards: count(shown.length, 'card') })
      : t('Remove the theme from {cards}?', { cards: count(shown.length, 'card') });
    if (shown.length > 1 && !confirm(msg)) return;
    for (const i of shown) setTheme(deck.cards[i], v);
    save();
    renderThemeFilter();
    renderList();
  });
  $('cards-table').addEventListener('click', e => {
    const b = e.target.closest('.state-btn');
    if (!b) return;
    const i = +b.dataset.i;
    deck.known = deck.known.includes(i) ? deck.known.filter(x => x !== i) : [...deck.known, i];
    save();
    renderList();
  });

  // ---------- Study controls ----------
  $('back').addEventListener('click', closeStudy);
  for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => setMode(b.dataset.mode));
  $('opt-theme').addEventListener('change', () => {
    deck.themeFilter = $('opt-theme').value;
    save();
    if (opts.mode === 'list') { renderList(); return; }
    startRound(null);
    if (queue.length) toggleStageParts(true);
  });
  // Option toggle buttons
  function isOn(id) { return $(id).getAttribute('aria-pressed') === 'true'; }
  function setOn(id, v) { $(id).setAttribute('aria-pressed', String(!!v)); }
  function onToggle(id, fn) {
    $(id).addEventListener('click', () => { setOn(id, !isOn(id)); pop($(id)); fn(isOn(id)); });
  }
  onToggle('opt-shuffle', v => { opts.shuffle = v; save(); startRound(null); toggleStageParts(!!queue.length); enterCard(false); });
  onToggle('opt-reverse', v => { opts.reverse = v; save(); if (pos < queue.length && opts.mode !== 'list') { showCard(); enterCard(false); } else if (opts.mode === 'list') renderList(); });
  onToggle('opt-unknown', v => { opts.unknown = v; save(); startRound(null); if (queue.length) { toggleStageParts(true); enterCard(false); } });
  $('restart').addEventListener('click', () => { startRound(null); if (queue.length) toggleStageParts(true); });
  $('reset-progress').addEventListener('click', () => {
    if (!confirm(t('Forget which cards you know in this deck?'))) return;
    deck.known = [];
    deck.srs = {};
    deck.lessonsDone = [];
    deck.mastered = [];
    deck.mistakes = [];
    save();
    if (opts.mode === 'lesson') window.FCLesson.renderPath(deck);
    else if (opts.mode === 'list') renderList();
    else { startRound(null); if (queue.length) toggleStageParts(true); }
  });
  $('again-round').addEventListener('click', () => {
    const again = [...results.entries()].filter(([, v]) => !v).map(([i]) => i);
    startRound(again);
    toggleStageParts(true);
  });
  $('full-round').addEventListener('click', () => {
    const wasUnknown = opts.unknown;
    opts.unknown = false;
    startRound(null);
    opts.unknown = wasUnknown;
    toggleStageParts(true);
  });
  $('btn-again').addEventListener('click', () => mark(false));
  $('btn-know').addEventListener('click', () => mark(true));
  $('btn-flip').addEventListener('click', () => setFlipped(!flipped));
  $('btn-prev').addEventListener('click', previous);

  // Tap to flip, swipe right = know it, swipe left = still learning
  const flash = $('flash');
  let swipe = null;
  flash.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    settleFly();
    swipe = { x: e.clientX, y: e.clientY, dx: 0, id: e.pointerId };
    flash.setPointerCapture(e.pointerId);
  });
  flash.addEventListener('pointermove', e => {
    if (!swipe || e.pointerId !== swipe.id) return;
    swipe.dx = e.clientX - swipe.x;
    if (Math.abs(swipe.dx) > 8) {
      flash.classList.add('dragging');
      flash.style.transform = `translateX(${swipe.dx}px) rotate(${swipe.dx / 25}deg)`;
      flash.classList.toggle('swipe-ok', swipe.dx > 70);
      flash.classList.toggle('swipe-again', swipe.dx < -70);
      // the stamp fades in as the card is dragged
      if (Math.abs(swipe.dx) > 20) showStamp(swipe.dx > 0, Math.min(1, (Math.abs(swipe.dx) - 20) / 60)); else showStamp(null);
    }
  });
  const endSwipe = e => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const { dx } = swipe;
    const moved = Math.abs(dx) > 8 || Math.abs(e.clientY - swipe.y) > 8;
    swipe = null;
    flash.classList.remove('dragging', 'swipe-ok', 'swipe-again');
    flash.style.transform = '';
    if (Math.abs(dx) <= 70 || e.type === 'pointercancel') showStamp(null);
    if (e.type === 'pointercancel') return;
    if (dx > 70) mark(true, dx);
    else if (dx < -70) mark(false, dx);
    else if (!moved && (opts.mode === 'flip' || typeState === 'answered')) setFlipped(!flipped);
  };
  flash.addEventListener('pointerup', endSwipe);
  flash.addEventListener('pointercancel', endSwipe);

  document.addEventListener('keydown', e => {
    if (!deck || $('study').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (window.FCLesson && window.FCLesson.isOpen()) return;
    if (opts.mode === 'lesson' && e.key !== 'Escape') return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.key === 'Escape') { if (typing) document.activeElement.blur(); else closeStudy(); return; }
    if (typing || opts.mode === 'list' || !$('summary').hidden) return;
    if (opts.mode === 'type') return;
    if (e.key === ' ' || (e.key === 'Enter' && document.activeElement.tagName !== 'BUTTON')) {
      // Space always flips, even right after clicking a button (it would press it again otherwise)
      e.preventDefault(); setFlipped(!flipped);
    } else if (e.key === '1') mark(false);
    else if (e.key === '2') mark(true);
    else if (e.key === 'ArrowLeft') previous();
  });

  // Helpers for the lessons (flashcards-lesson.js)
  window.FC = {
    store, save, esc, count, shuffle, simple, judge, renderValue,
    reduced, play, pop, shake, sparks, floatText, confetti,
    getDeck: () => deck,
  };

  renderDecks();
})();
