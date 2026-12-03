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
      if (d && Array.isArray(d.decks)) return { decks: d.decks, opts: { shuffle: true, reverse: false, unknown: false, mode: 'flip', ...d.opts } };
    } catch { /* storage unavailable or broken */ }
    return { decks: [], opts: { shuffle: true, reverse: false, unknown: false, mode: 'flip' } };
  })();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { showError(t('Could not save: the browser storage is full.')); }
  }

  // ---------- Parsing ----------
  // Counts with the right plural form (Czech has three: 1 kartička, 2–4 kartičky, 5+ kartiček)
  const PLURALS = {
    card: { en: ['card', 'cards'], cs: ['kartička', 'kartičky', 'kartiček'] },
    row: { en: ['row', 'rows'], cs: ['řádek', 'řádky', 'řádků'] },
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
  const isKnownName = s => [...FRONT, ...BACK, ...EXTRA].includes(norm(s));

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
    if (f < 0) f = [0, 1, 2].find(i => i !== b && i !== x);
    if (b < 0 || b === f) b = [0, 1, 2, 3].find(i => i !== f && i !== x);
    pending.map = { f, b, x };
  }

  function openSetup() {
    $('setup').hidden = false;
    $('deck-name').value = pending.name;
    $('has-header').parentElement.hidden = pending.kind === 'json';
    $('has-header').checked = !!pending.header;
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
  }

  function buildCards() {
    const { f, b, x } = pending.map;
    return dataRows()
      .map(r => ({ f: (r[f] || '').trim(), b: (r[b] || '').trim(), x: x >= 0 ? (r[x] || '').trim() : '' }))
      .filter(c => c.f && c.b);
  }

  function renderPreview() {
    const cols = columns(), rows = dataRows();
    const { f, b, x } = pending.map;
    const role = i => (i === f ? 'role-front' : i === b ? 'role-back' : i === x ? 'role-extra' : '');
    const tag = i => (i === f ? ` · ${t('front')}` : i === b ? ` · ${t('back')}` : i === x ? ` · ${t('hint')}` : '');
    let h = '<thead><tr>' + cols.map((c, i) => `<th class="${role(i)}">${esc(c)}${esc(tag(i))}</th>`).join('') + '</tr></thead><tbody>';
    for (const r of rows.slice(0, 8)) h += '<tr>' + cols.map((_, i) => `<td class="${role(i)}">${esc(r[i] || '')}</td>`).join('') + '</tr>';
    if (rows.length > 8) h += `<tr><td colspan="${cols.length}" class="muted">… ${esc(t('{rows} more', { rows: count(rows.length - 8, 'row') }))}</td></tr>`;
    $('preview').innerHTML = h + '</tbody>';
    const n = buildCards().length, skipped = rows.length - n;
    $('setup-info').textContent = count(n, 'card') + (skipped ? ' · ' + t('{rows} without a front or back left out', { rows: count(skipped, 'row') }) : '');
    $('create').disabled = n === 0;
  }

  // ---------- Library: decks ----------
  function knownCount(deck) { return deck.known.filter(i => i < deck.cards.length).length; }

  function renderDecks() {
    $('no-decks').hidden = store.decks.length > 0;
    $('decks').innerHTML = store.decks.map(d => {
      const k = knownCount(d), n = d.cards.length;
      return `<li class="deck" data-id="${esc(d.id)}">
        <div>
          <div class="deck-name">${esc(d.name)}</div>
          <div class="deck-meta">${esc(count(n, 'card'))} · ${esc(t('{k} known', { k }))}</div>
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
        download(JSON.stringify(deck.cards.map(c => (c.x ? { front: c.f, back: c.b, hint: c.x } : { front: c.f, back: c.b })), null, 2), 'application/json', fileName(deck.name) + '.json');
        break;
      case 'csv':
        download('﻿front;back;hint\r\n' + deck.cards.map(c => [c.f, c.b, c.x || ''].map(csvCell).join(';')).join('\r\n'), 'text/csv', fileName(deck.name) + '.csv');
        break;
      case 'delete':
        if (confirm(t('Delete the deck "{name}"?', { name: deck.name }))) {
          store.decks = store.decks.filter(d => d !== deck);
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
  $('paste-load').addEventListener('click', () => loadText($('paste').value, t('Pasted cards')));

  const SAMPLE = `pojem;význam;nápověda
vrstevnice;čára spojující body se stejnou nadmořskou výškou;hnědá barva
zdůrazněná vrstevnice;silnější vrstevnice, obvykle každá 4. nebo 5.;
kóta;výškový bod s uvedenou nadmořskou výškou;černá tečka s číslem
výškopis;znázornění terénu: vrstevnice, kóty, šrafy;
polohopis;sídla, komunikace, vodstvo, porost a hranice;
popis;názvy a vysvětlující texty na mapě;
hřbetnice;čára spojující nejvyšší místa hřbetu;
údolnice;čára spojující nejnižší místa údolí;tudy teče voda
úpatnice;čára, kde svah přechází v rovinu;
UTM;příčné válcové zobrazení v pásech širokých 6°;Universal Transverse Mercator
střední poledník pásu UTM;λ = 3° + 6° · n;
měřítko 1 : 100 000;1 cm na mapě = 1 km ve skutečnosti;
interval vrstevnic;výškový rozdíl dvou sousedních vrstevnic;
legenda;vysvětlivky všech použitých mapových znaků;
rám mapy;vnitřní a vnější rám s údaji o zeměpisných souřadnicích;`;
  $('sample').addEventListener('click', () => loadText(SAMPLE, t('Cartography terms')));

  // Setup panel
  $('has-header').addEventListener('change', () => { pending.header = $('has-header').checked; guessColumns(); fillSelects(); renderPreview(); });
  for (const [id, key] of [['col-front', 'f'], ['col-back', 'b'], ['col-extra', 'x']]) {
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
    $('opt-shuffle').checked = opts.shuffle;
    $('opt-reverse').checked = opts.reverse;
    $('opt-unknown').checked = opts.unknown;
    queue = []; pos = 0; results.clear();
    $('summary').hidden = true;
    setMode(opts.mode);
    startRound(null);
    if (queue.length && opts.mode !== 'list') toggleStageParts(true);
    window.scrollTo({ top: 0 });
  }

  function closeStudy() {
    deck = null;
    $('study').hidden = true;
    $('library').hidden = false;
    renderDecks();
  }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // indices: the cards to go through, or null for "all (or all unknown)"
  function startRound(indices) {
    let list = indices || deck.cards.map((_, i) => i);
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
    $('face-front').className = sizeClass(front);
    $('face-front').innerHTML = renderValue(front);
    $('face-back').className = sizeClass(back);
    $('face-back').innerHTML = renderValue(back);
    $('face-hint').innerHTML = c.x ? renderValue(c.x) : '';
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

  function mark(know) {
    if (!deck || pos >= queue.length) return;
    const idx = queue[pos];
    results.set(idx, know);
    const has = deck.known.includes(idx);
    if (know && !has) deck.known.push(idx);
    if (!know && has) deck.known = deck.known.filter(i => i !== idx);
    save();
    pos++;
    if (pos >= queue.length) showSummary(false);
    else showCard();
  }

  function previous() {
    if (pos === 0) return;
    pos--;
    $('summary').hidden = true;
    toggleStageParts(true);
    showCard();
  }

  function showSummary(nothingLeft) {
    updateCounts();
    $('bar').style.width = '100%';
    $('summary').hidden = false;
    let ok = 0, again = 0;
    for (const v of results.values()) v ? ok++ : again++;
    $('summary-text').textContent = nothingLeft
      ? t('You know all the cards in this deck.')
      : t('You knew {k} of {n} cards.', { k: ok, n: queue.length });
    $('again-round').hidden = again === 0;
    $('again-round').textContent = again === 1 ? t('Repeat the card I didn\'t know') : t('Repeat the {cards} I didn\'t know', { cards: count(again, 'card') });
    toggleStageParts(false);
  }

  function toggleStageParts(show) {
    $('flash').hidden = !show;
    $('answer-btns').hidden = !show || opts.mode === 'type';
    $('type-box').hidden = !show || opts.mode !== 'type';
    document.querySelector('.nav-btns').hidden = !show;
  }

  function setMode(mode) {
    opts.mode = mode;
    save();
    for (const b of document.querySelectorAll('[data-mode]')) b.classList.toggle('active', b.dataset.mode === mode);
    const list = mode === 'list';
    $('list').hidden = !list;
    $('stage').hidden = list;
    document.querySelector('.progress').hidden = list;
    document.querySelector('.counts').hidden = list;
    for (const id of ['opt-shuffle', 'opt-unknown']) $(id).parentElement.hidden = list;
    $('restart').hidden = list;
    if (list) { renderList(); return; }
    const done = !$('summary').hidden;
    toggleStageParts(!done);
    if (!done && queue.length) showCard();
  }

  // ---------- Type the answer ----------
  const simple = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function distance(a, b) {
    const m = a.length, n = b.length;
    const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return d[m][n];
  }
  // 'right', 'typo' or 'wrong'. Several accepted answers can be split by ; / , or "or"/"nebo".
  function judge(input, answer) {
    const got = simple(input);
    if (!got) return 'wrong';
    const options = [answer, ...answer.split(/\s*[;/|,]\s*|\s+(?:or|nebo)\s+/i)].map(simple).filter(Boolean);
    if (options.includes(got)) return 'right';
    if (options.some(o => o.length >= 5 && distance(o, got) <= (o.length > 12 ? 2 : 1))) return 'typo';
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
  function renderList() {
    const q = simple($('search').value);
    const rows = deck.cards.map((c, i) => ({ c, i })).filter(({ c }) => !q || simple(`${c.f} ${c.b} ${c.x || ''}`).includes(q));
    let h = `<thead><tr><th>#</th><th>${esc(t('Front'))}</th><th>${esc(t('Back'))}</th><th>${esc(t('Hint'))}</th><th></th></tr></thead><tbody>`;
    for (const { c, i } of rows) {
      const known = deck.known.includes(i);
      h += `<tr><td class="num">${i + 1}</td><td>${renderValue(c.f)}</td><td>${renderValue(c.b)}</td><td>${c.x ? renderValue(c.x) : ''}</td>`
        + `<td class="state"><button type="button" class="state-btn ${known ? 'known' : 'learning'}" data-i="${i}">${esc(t(known ? 'Known' : 'Learning'))}</button></td></tr>`;
    }
    $('cards-table').innerHTML = h + '</tbody>';
  }
  $('search').addEventListener('input', renderList);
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
  $('opt-shuffle').addEventListener('change', () => { opts.shuffle = $('opt-shuffle').checked; save(); startRound(null); toggleStageParts(!!queue.length); });
  $('opt-reverse').addEventListener('change', () => { opts.reverse = $('opt-reverse').checked; save(); if (pos < queue.length) showCard(); });
  $('opt-unknown').addEventListener('change', () => { opts.unknown = $('opt-unknown').checked; save(); startRound(null); if (queue.length) toggleStageParts(true); });
  $('restart').addEventListener('click', () => { startRound(null); if (queue.length) toggleStageParts(true); });
  $('reset-progress').addEventListener('click', () => {
    if (!confirm(t('Forget which cards you know in this deck?'))) return;
    deck.known = [];
    save();
    if (opts.mode === 'list') renderList();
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
    }
  });
  const endSwipe = e => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const { dx } = swipe;
    const moved = Math.abs(dx) > 8 || Math.abs(e.clientY - swipe.y) > 8;
    swipe = null;
    flash.classList.remove('dragging', 'swipe-ok', 'swipe-again');
    flash.style.transform = '';
    if (e.type === 'pointercancel') return;
    if (dx > 70) mark(true);
    else if (dx < -70) mark(false);
    else if (!moved && (opts.mode === 'flip' || typeState === 'answered')) setFlipped(!flipped);
  };
  flash.addEventListener('pointerup', endSwipe);
  flash.addEventListener('pointercancel', endSwipe);

  document.addEventListener('keydown', e => {
    if (!deck || $('study').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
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

  renderDecks();
})();
