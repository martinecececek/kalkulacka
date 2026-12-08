'use strict';

/*
 * Lessons: a learning path for every deck.
 * Units = themes (or parts of 12 cards when a deck has no themes), each split into
 * lessons of about 6 cards. A lesson is ~10 short exercises: multiple choice both
 * ways, typing the answer and matching pairs. Wrong answers come back at the end.
 * Every card has a level 0–5 (deck.srs); level 3+ counts as learned.
 * XP, the daily goal and the day streak live in store.stats.
 * Uses the helpers that flashcards.js puts on window.FC.
 */
(() => {
  const FC = window.FC;
  if (!FC) return;
  const $ = id => document.getElementById(id);
  const { store, save, esc } = FC;

  const LESSON_CARDS = 6;   // cards per lesson node
  const LEARNED = 3;        // level from which a card counts as learned
  const MAX_LEVEL = 5;
  const MAX_RUNS = 4;       // after this many rounds a lesson counts as finished even if not every card is learned
  const PART = 12;          // cards per unit when a deck has no themes

  const Fun = window.FCFun;
  const cap = s => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s);
  const CHEERS = ['Go for it!', 'One more lesson?', 'You can do it!', 'Learning is fun!', "Let's go!", 'You are doing great!'];
  let pendingUnlock = false; // a lesson was just mastered: animate the next node on the path
  const shuffle = FC.shuffle;
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // ---------- XP, daily goal, streak ----------
  function stats() {
    if (!store.stats) store.stats = { xp: 0, days: {}, goal: 30 };
    const s = store.stats;
    for (const k of ['lessons', 'perfect', 'bestCombo', 'masteredCount', 'chests', 'fixed']) if (typeof s[k] !== 'number') s[k] = 0;
    return s;
  }
  // New badges: a toast for each, a little apart
  function announceBadges(list, delay = 0) {
    list.forEach((b, k) => setTimeout(() => Fun.toast(b.icon, t('New badge!'), t(b.name)), delay + k * 900));
  }
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayXP = () => stats().days[dayKey()] || 0;
  function streakDays() {
    const days = stats().days, d = new Date();
    let n = 0;
    if (!days[dayKey(d)]) d.setDate(d.getDate() - 1); // today not done yet: the streak is still alive
    while (days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function addXP(n) {
    const s = stats(), k = dayKey();
    s.xp += n;
    s.days[k] = (s.days[k] || 0) + n;
    const keys = Object.keys(s.days).sort();
    while (keys.length > 400) delete s.days[keys.shift()];
  }

  // ---------- Card levels ----------
  const levels = d => d.srs || (d.srs = {});
  const level = (d, i) => (i in levels(d) ? levels(d)[i] : -1); // -1 = not seen yet
  // A right answer raises a card at most one level per lesson (a new card starts at 2), so even a
  // perfect lesson has to be repeated once before its cards count as learned. A wrong answer lowers it.
  function grade(d, i, ok) {
    const m = levels(d), s = level(d, i);
    const gained = L && L.gained;
    if (ok) {
      if (gained && gained.has(i)) return;
      if (gained) gained.add(i);
      m[i] = s < 0 ? 2 : Math.min(MAX_LEVEL, s + 1);
    } else {
      m[i] = Math.max(0, s - 1);
    }
    // keep the "known" list of the other study modes in step
    const has = d.known.includes(i);
    if (m[i] >= LEARNED && !has) d.known.push(i);
    if (m[i] < 2 && has) d.known = d.known.filter(x => x !== i);
  }

  // ---------- Units and lessons ----------
  function unitsOf(d) {
    const byTheme = new Map();
    d.cards.forEach((c, i) => {
      const k = c.th || '';
      if (!byTheme.has(k)) byTheme.set(k, []);
      byTheme.get(k).push(i);
    });
    let units;
    if ([...byTheme.keys()].some(Boolean)) {
      units = [...byTheme].filter(([k]) => k).map(([name, idx]) => ({ name, idx }));
      if (byTheme.has('')) units.push({ name: t('No theme'), idx: byTheme.get('') });
    } else {
      units = [];
      for (let i = 0; i < d.cards.length; i += PART) {
        units.push({ name: t('Part {n}', { n: units.length + 1 }), idx: d.cards.map((_, j) => j).slice(i, i + PART) });
      }
    }
    for (const u of units) {
      const k = Math.max(1, Math.ceil(u.idx.length / LESSON_CARDS));
      u.lessons = Array.from({ length: k }, (_, j) => u.idx.slice(Math.floor(j * u.idx.length / k), Math.floor((j + 1) * u.idx.length / k)));
    }
    return units;
  }
  const learnedIn = (d, idx) => idx.filter(i => level(d, i) >= LEARNED).length;
  // Runs of a lesson still needed to master it, if every answer is right:
  // a new card needs 2 runs, a card at level 0–2 needs 3 − level more
  // (never more than MAX_RUNS rounds in total: after that the lesson is finished anyway)
  const runsLeft = (d, idx, ran = 0) => Math.max(0, Math.min(MAX_RUNS - ran,
    ...idx.map(i => (level(d, i) < 0 ? 2 : Math.max(0, LEARNED - level(d, i))))));
  const runsDone = (d, key, idx) => Math.max((d.runs || {})[key] || 0, idx.some(i => level(d, i) >= 0) ? 1 : 0);
  // The ring around a lesson: one slice per run, filled slices = runs done
  function ringStyle(total, filled, color = 'var(--c)') {
    if (total > 8) { filled = Math.round(filled * 8 / total); total = 8; }
    total = Math.max(1, total);
    const seg = 360 / total, gap = total > 1 ? Math.min(12, seg * 0.2) : 0, parts = [];
    for (let k = 0; k < total; k++) {
      const a = (k * seg + gap / 2).toFixed(1), b = ((k + 1) * seg - gap / 2).toFixed(1);
      parts.push(`transparent ${(k * seg).toFixed(1)}deg ${a}deg`, `${k < filled ? color : 'var(--key)'} ${a}deg ${b}deg`, `transparent ${b}deg ${((k + 1) * seg).toFixed(1)}deg`);
    }
    return `background: conic-gradient(${parts.join(', ')})`;
  }
  // How close a lesson is to mastered, 0–1 (each card counts up to level 3)
  const masteryOf = (d, idx) => idx.reduce((a, i) => a + Math.max(0, Math.min(LEARNED, level(d, i))), 0) / (LEARNED * idx.length);
  // Cards to practise: missed and not corrected yet (deck.mistakes), plus the ones at a low level
  const weakCards = d => {
    const set = new Set((d.mistakes || []).filter(i => i < d.cards.length));
    d.cards.forEach((_, i) => { if (level(d, i) >= 0 && level(d, i) <= 1) set.add(i); });
    return [...set];
  };
  function remember(d, i) { d.mistakes = d.mistakes || []; if (!d.mistakes.includes(i)) d.mistakes.push(i); }
  function forget(d, i) { if (d.mistakes) d.mistakes = d.mistakes.filter(x => x !== i); }

  // ---------- Path ----------
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.2 2 9.3l6.9-1z"/></svg>';
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17l9-10"/></svg>';
  const CHEST = '<svg viewBox="0 0 64 56" aria-hidden="true"><g class="ch-lid"><path d="M6 23v-7A10 10 0 0 1 16 6h32a10 10 0 0 1 10 10v7z"/></g><rect class="ch-box" x="6" y="23" width="52" height="28" rx="4"/><rect class="ch-band" x="6" y="23" width="52" height="6"/><ellipse class="ch-glow" cx="32" cy="24" rx="22" ry="6"/><rect class="ch-lock" x="27" y="20" width="10" height="13" rx="2"/></svg>';
  const BOLT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>';
  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  let deck = null;
  let nextLesson = null;
  let reviewPools = []; // per unit: the cards of its unlocked lessons

  // Lessons unlock in order: each one needs the previous lesson finished.
  // A lesson is mastered when every card in it is learned (level 3+); repeat it until then.
  // Mastered lessons are remembered (deck.mastered), so a card forgotten later does not lock the path again.
  const lessonKey = (u, li) => `${u.name}#${li}`;
  function markMastered(d, key) {
    d.mastered = d.mastered || [];
    if (d.mastered.includes(key)) return false;
    d.mastered.push(key);
    return true;
  }

  function goalSelect(goal) {
    return `<select id="goal-select" aria-label="${esc(t('Daily goal'))}">${[10, 20, 30, 50, 100]
      .map(g => `<option value="${g}"${g === goal ? ' selected' : ''}>${g} XP</option>`).join('')}</select>`;
  }

  function renderPath(d) {
    deck = d;
    const el = $('path');
    const units = unitsOf(d);
    const s = stats(), today = todayXP(), streak = streakDays(), weak = weakCards(d);
    nextLesson = null;
    reviewPools = [];
    let body = '';
    let open = true; // the previous lesson is finished, so the next one is unlocked
    units.forEach((u, ui) => {
      const learned = learnedIn(d, u.idx);
      const unitLocked = !open;
      reviewPools[ui] = [];
      body += `<section class="unit${unitLocked ? ' locked' : ''}" style="--hue:${(ui * 47 + 220) % 360}">
        <header class="unit-head">
          <div class="unit-title">
            <small>${esc(t('Unit {n}', { n: ui + 1 }))} · ${learned} / ${u.idx.length}</small>
            <h3>${esc(cap(u.name))}</h3>
          </div>
          ${unitLocked ? `<span class="unit-lock" title="${esc(t('Finish the previous lessons first'))}">${LOCK}</span>`
            : `<button type="button" class="unit-review" data-review="${ui}">${esc(t('Practise'))}</button>`}
        </header>
        <div class="unit-path">`;
      // the treasure chest sits in the middle of the unit and opens once the lessons above it are mastered
      const chestAfter = Math.max(0, Math.ceil(u.lessons.length / 2) - 1);
      let allAbove = true;
      u.lessons.forEach((L, li) => {
        const lr = learnedIn(d, L), seen = L.some(i => level(d, i) >= 0), done = lr === L.length;
        const locked = !open;
        const ran = runsDone(d, lessonKey(u, li), L), left = runsLeft(d, L, ran);
        if (!locked && (done || ((d.runs || {})[lessonKey(u, li)] || 0) >= MAX_RUNS) && markMastered(d, lessonKey(u, li))) save();
        const complete = !locked && (d.mastered || []).includes(lessonKey(u, li));
        const isNext = !locked && !complete && !nextLesson;
        if (isNext) nextLesson = { ui, li };
        if (!locked) reviewPools[ui].push(...L);
        open = complete;
        if (!complete) allAbove = false;
        const state = locked ? 'locked' : done ? 'done' : complete ? 'complete' : seen ? 'started' : 'new';
        const x = Math.round(Math.sin(li * 1.25 + ui * 0.7) * 72);
        const ring = locked ? ringStyle(2, 0) : done ? ringStyle(Math.max(ran, 1), Math.max(ran, 1), 'var(--gold)') : ringStyle(ran + left, ran);
        body += `<div class="node-wrap${isNext ? ' has-bubble' : ''}" style="--x:${x}px">
          ${isNext ? `<span class="node-bubble">${esc(seen ? t('Continue') : t('Start'))}</span>${Fun.mascot('idle', `path-mascot ${x > 0 ? 'left' : 'right'}`)}` : ''}
          <span class="node-ring" style="${ring}">
            <button type="button" class="node ${state}${isNext ? ' next' : ''}" data-unit="${ui}" data-lesson="${li}"${locked ? ' aria-disabled="true"' : ''}
              title="${esc(cap(u.name))} · ${esc(t('Lesson {n}', { n: li + 1 }))}${locked ? ` · ${esc(t('Locked'))}` : `${done ? '' : ` · ${esc(t('{rounds} to go', { rounds: FC.count(left, 'round') }))}`} · ${esc(t('{k} of {n} cards learned', { k: lr, n: L.length }))}`}">${locked ? LOCK : complete ? CHECK : STAR}</button>
          </span>
        </div>`;
        if (li === chestAfter) {
          const opened = (d.chests || []).includes(u.name);
          const chestState = opened ? 'opened' : allAbove ? 'ready' : 'locked';
          body += `<div class="node-wrap chest-wrap" style="--x:0px">
            <button type="button" class="chest ${chestState}" data-chest="${ui}" title="${esc(chestState === 'locked' ? t('Master the lessons above to open the chest') : chestState === 'ready' ? t('Open the chest!') : t('Chest opened'))}">${CHEST}</button>
          </div>`;
        }
      });
      body += '</div></section>';
    });
    const lvl = Fun.levelInfo(s.xp);
    const got = s.badges || {};
    el.innerHTML = `
      <div class="path-stats">
        <div class="stat-tile streak-tile${today ? ' on' : ''}">
          <span class="stat-ico">🔥</span>
          <div><b>${esc(FC.count(streak, 'day'))}</b><small>${esc(t('Streak'))}</small></div>
        </div>
        <div class="stat-tile goal">
          <span class="goal-ring" style="--p:${Math.min(1, today / s.goal).toFixed(3)}">${BOLT}</span>
          <div><b>${today} / ${s.goal} XP</b><small>${esc(t('Daily goal'))} ${goalSelect(s.goal)}</small></div>
        </div>
        <div class="stat-tile level-tile" title="${s.xp} XP ${esc(t('In total'))}">
          <span class="lv-badge">${lvl.lv}</span>
          <div><b>${esc(t('Level {n}', { n: lvl.lv }))}</b><small><span class="lv-bar"><i style="--w:${(lvl.into / lvl.need * 100).toFixed(1)}%"></i></span>${lvl.into} / ${lvl.need}</small></div>
        </div>
        <div class="path-actions">
          <button type="button" class="primary path-go" id="path-continue">${esc(nextLesson ? t('Continue') : t('Practise'))}</button>
          <button type="button" class="small" id="path-weak"${weak.length ? '' : ' disabled'}>${esc(t('Practise mistakes'))}${weak.length ? ` (${weak.length})` : ''}</button>
        </div>
      </div>
      <div class="path-legend">
        <span><i class="lg new">${STAR}</i>${esc(t('New'))}</span>
        <span><i class="lg done">${CHECK}</i>${esc(t('Mastered'))}</span>
        <span><i class="lg complete">${CHECK}</i>${esc(t('Mastered, something forgotten'))}</span>
        <span><i class="lg ring"></i>${esc(t('Ring slices = rounds to master the lesson'))}</span>
        <span><i class="lg locked">${LOCK}</i>${esc(t('Locked'))}</span>
      </div>
      <details class="badge-shelf">
        <summary>🏅 ${esc(t('Badges'))} <span>${Object.keys(got).length} / ${Fun.BADGES.length}</span></summary>
        <div class="badges">${Fun.BADGES.map(b => `<div class="badge${got[b.id] ? ' got' : ''}" title="${esc(t(b.desc))}">
          <span class="b-icon">${got[b.id] ? b.icon : '🔒'}</span><b>${esc(t(b.name))}</b><small>${esc(t(b.desc))}</small></div>`).join('')}</div>
      </details>
      <div class="units">${body}</div>`;
  }

  // ---------- Building a lesson ----------
  let L = null; // the running lesson

  function themeIndex(d) {
    const m = new Map();
    d.cards.forEach((c, i) => { const k = c.th || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(i); });
    return m;
  }

  // Up to n other cards whose side differs from card i, preferring the same theme
  function distractors(d, i, side, n, byTheme) {
    const val = j => (side === 'f' ? d.cards[j].f : d.cards[j].b);
    const used = new Set([FC.simple(val(i))]);
    const out = [];
    const all = d.cards.map((_, j) => j);
    for (const pool of [shuffle((byTheme.get(d.cards[i].th || '') || []).slice()), shuffle(all)]) {
      for (const j of pool) {
        if (out.length >= n) return out;
        const k = FC.simple(val(j));
        if (j === i || !k || used.has(k)) continue;
        used.add(k);
        out.push(j);
      }
    }
    return out;
  }

  // Exercise for card i at its level. Types: mc-fb (front → pick back), mc-bf (back → pick front), type, match
  function exerciseFor(d, i, kind, byTheme, isNew = false) {
    const c = d.cards[i];
    if (kind === 'type') {
      // type the shorter side, shown the longer one
      const answerFront = c.f.length <= c.b.length;
      return { type: 'type', cards: [i], prompt: answerFront ? c.b : c.f, answer: answerFront ? c.f : c.b, answerFront };
    }
    const side = kind === 'mc-fb' ? 'b' : 'f';
    return { type: 'mc', dir: kind, cards: [i], isNew, wrong: distractors(d, i, side, 3, byTheme) };
  }

  function buildLesson(d, pool, title) {
    const byTheme = themeIndex(d);
    const unseen = shuffle(pool.filter(i => level(d, i) < 0));
    const seen = shuffle(pool.filter(i => level(d, i) >= 0)).sort((a, b) => level(d, a) - level(d, b));
    const targets = [...unseen.slice(0, 4), ...seen, ...unseen.slice(4)].slice(0, 7);
    const first = [], second = [];
    for (const i of targets) {
      const s = level(d, i);
      if (s < 0) {
        first.push(exerciseFor(d, i, 'mc-fb', byTheme, true));
        second.push(exerciseFor(d, i, 'mc-bf', byTheme));
      } else if (s <= 1) {
        first.push(exerciseFor(d, i, pick(['mc-fb', 'mc-bf']), byTheme));
      } else if (s <= 3) {
        first.push(exerciseFor(d, i, pick(['mc-bf', 'type']), byTheme));
      } else {
        first.push(exerciseFor(d, i, 'type', byTheme));
      }
    }
    if (targets.length >= 4) second.push({ type: 'match', cards: shuffle(targets.slice()).slice(0, Math.min(5, targets.length)) });
    // short lessons get extra practice on the weakest cards
    const extra = targets.slice().sort((a, b) => level(d, a) - level(d, b));
    for (let k = 0; first.length + second.length < 8 && k < extra.length * 2; k++) {
      second.push(exerciseFor(d, extra[k % extra.length], level(d, extra[k % extra.length]) >= 2 ? 'type' : 'mc-bf', byTheme));
    }
    const queue = [...shuffle(first), ...shuffle(second)].slice(0, 12);
    // phase 'main' = the lesson, then 'fix' = correcting the mistakes collected in fix[]
    return {
      gained: new Set(), // cards that already went up a level in this lesson
      title, queue, total: queue.length, done: 0, firstTry: 0, mistakes: 0, combo: 0, best: 0,
      t0: Date.now(), state: 'asking', sel: null, byTheme, phase: 'main', fix: [], fixTotal: 0, fixDone: 0,
    };
  }

  // ---------- Lesson screen ----------
  const lessonEl = $('lesson'), bodyEl = $('lesson-body'), footEl = $('lesson-foot');
  const checkBtn = $('lesson-check'), skipBtn = $('lesson-skip'), feedbackEl = $('lesson-feedback');

  // key: set for lessons on the path, so finishing it unlocks the next one
  function startLesson(pool, title, key = null) {
    if (!deck || !pool.length) return;
    L = buildLesson(deck, pool, title);
    if (!L.queue.length) { L = null; return; }
    L.key = key;
    L.pool = pool;
    lessonEl.hidden = false;
    document.body.classList.add('in-lesson');
    $('lesson-title').textContent = title;
    skipBtn.textContent = t("I don't know");
    $('lesson-close').setAttribute('aria-label', t('End lesson'));
    $('lesson-sound').setAttribute('aria-label', t('Sound'));
    updateSoundBtn();
    updateTop();
    renderExercise();
    if (!FC.reduced) FC.play(lessonEl, [{ opacity: 0, transform: 'scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
  }

  function closeLesson() {
    L = null;
    lessonEl.hidden = true;
    document.body.classList.remove('in-lesson');
    if (deck) renderPath(deck);
    const next = document.querySelector('.node.next') || document.querySelector('.chest.ready');
    if (next) next.scrollIntoView({ block: 'center', behavior: FC.reduced ? 'auto' : 'smooth' });
    if (pendingUnlock && next) {
      pendingUnlock = false;
      // the newly unlocked lesson pops open
      setTimeout(() => {
        const chest = document.querySelector('.chest.ready');
        for (const el of [next, chest]) {
          if (!el) continue;
          el.classList.add('unlocking');
          const r = el.getBoundingClientRect();
          if (!FC.reduced) FC.sparks(r.left + r.width / 2, r.top + r.height / 2, ['#f5b40b', '#5b76f0', '#2f9e5b', '#ef4444'], 16, 70);
        }
        const m = document.querySelector('.path-mascot');
        if (m) { Fun.setMood(m, 'cheer'); Fun.say(m, chest ? t('Open the chest!') : t('New lesson unlocked!')); }
        sound('unlock');
      }, FC.reduced ? 0 : 450);
    }
  }

  function askClose() {
    if (!L || L.state === 'finished' || confirm(t('End the lesson? Your answers so far count, but you get no XP for it.'))) closeLesson();
  }

  function updateTop() {
    const fixing = L.phase === 'fix';
    $('lesson-bar').style.width = `${(fixing ? L.fixDone / L.fixTotal : L.done / L.total) * 100}%`;
    $('lesson-bar').classList.toggle('fixing', fixing);
    const pct = fixing ? L.fixDone / L.fixTotal : L.done / L.total;
    if (pct > (L.lastPct || 0)) { const b = $('lesson-bar'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
    L.lastPct = pct;
    const f = $('lesson-fix');
    const waiting = fixing ? L.fixTotal - L.fixDone : L.fix.length;
    f.hidden = waiting === 0;
    f.textContent = `↺ ${waiting}`;
    f.title = t('Mistakes to correct');
    const c = $('lesson-combo');
    c.hidden = L.combo < 3;
    c.classList.toggle('hot', L.combo >= 5);
    c.textContent = `🔥 ${L.combo}`;
  }

  function setFoot(state, html = '') {
    footEl.className = 'lesson-foot' + (state ? ' ' + state : '');
    feedbackEl.innerHTML = html;
    skipBtn.hidden = state !== '';
  }

  const prompts = {
    'mc-fb': () => t('What does it mean?'),
    'mc-bf': () => t('Which term is it?'),
  };

  function renderExercise() {
    const ex = L.queue[0];
    L.state = 'asking';
    L.sel = null;
    setFoot('');
    checkBtn.textContent = t('Check');
    checkBtn.disabled = true;
    checkBtn.hidden = ex.type === 'match';
    const d = deck;
    let h = '';
    if (ex.type === 'mc') {
      const i = ex.cards[0], c = d.cards[i];
      const side = ex.dir === 'mc-fb' ? 'b' : 'f';
      const prompt = ex.dir === 'mc-fb' ? c.f : c.b;
      ex.options = shuffle([i, ...ex.wrong]);
      ex.correct = ex.options.indexOf(i);
      const texts = ex.options.map(j => d.cards[j][side]);
      const short = texts.every(s => s.length <= 32);
      // a card seen for the first time: hover (or tap) the term to see what it means
      const tip = ex.isNew ? `<span class="new-tip" role="tooltip"><small>${esc(t('New term'))}</small>${FC.renderValue(c.b)}${c.x ? `<em>${FC.renderValue(c.x)}</em>` : ''}</span>` : '';
      h = `<p class="ex-kind">${ex.isNew ? `<span class="new-badge" title="${esc(t('This term is new: a mistake does not count, and you can hover over it to see what it means.'))}">${esc(t('NEW'))}</span>` : ''}${esc(prompts[ex.dir]())}</p>
        <div class="ex-speaker">${Fun.mascot('idle', 'lesson-mascot')}<div class="ex-prompt bubble${prompt.length > 60 ? ' long' : ''}">${ex.isNew ? `<span class="new-term" tabindex="0">${FC.renderValue(prompt)}${tip}</span>` : FC.renderValue(prompt)}</div></div>
        ${ex.isNew ? `<p class="new-help">${esc(t('Hover over the new term (or tap it) to see what it means.'))}</p>` : ''}
        <div class="options${short ? ' short' : ''}">${texts.map((s, k) => `<button type="button" class="option" data-k="${k}"><kbd>${k + 1}</kbd><span>${FC.renderValue(s)}</span></button>`).join('')}</div>`;
    } else if (ex.type === 'type') {
      h = `<p class="ex-kind">${esc(ex.answerFront ? t('Write the term') : t('Write the answer'))}</p>
        <div class="ex-speaker">${Fun.mascot('think', 'lesson-mascot')}<div class="ex-prompt bubble${ex.prompt.length > 60 ? ' long' : ''}">${FC.renderValue(ex.prompt)}</div></div>
        <input class="ex-input" id="lesson-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(t('Type the answer'))}">`;
    } else {
      const left = shuffle(ex.cards.slice()), right = shuffle(ex.cards.slice());
      ex.matched = new Set();
      ex.missed = new Set();
      h = `<p class="ex-kind">${esc(t('Match the pairs'))}</p>
        <div class="match">
          <div class="match-col">${left.map(i => `<button type="button" class="mtile front" data-i="${i}">${FC.renderValue(d.cards[i].f)}</button>`).join('')}</div>
          <div class="match-col">${right.map(i => `<button type="button" class="mtile back" data-i="${i}">${FC.renderValue(d.cards[i].b)}</button>`).join('')}</div>
        </div>`;
    }
    bodyEl.innerHTML = `<div class="ex">${h}</div>`;
    if (!FC.reduced) {
      FC.play(bodyEl.firstElementChild, [{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
      // answers pop in one after another
      bodyEl.querySelectorAll('.option, .mtile, .ex-input').forEach((el, k) => FC.play(el,
        [{ opacity: 0, transform: 'translateY(14px) scale(.96)' }, { opacity: 1, transform: 'none' }],
        { duration: 280, delay: 90 + k * 55, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'backwards' }));
      const m = bodyEl.querySelector('.lesson-mascot');
      if (m) FC.play(m, [{ transform: 'scale(.4) rotate(-12deg)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
    }
    const inp = $('lesson-input');
    if (inp) {
      inp.addEventListener('input', () => { checkBtn.disabled = !inp.value.trim(); });
      setTimeout(() => inp.focus(), 30);
    }
  }

  // ---- answering ----
  bodyEl.addEventListener('click', e => {
    const term = e.target.closest('.new-term');
    if (term) { term.classList.toggle('show'); return; }
    if (!L || L.state !== 'asking') return;
    const opt = e.target.closest('.option');
    if (opt) {
      bodyEl.querySelectorAll('.option').forEach(b => b.classList.toggle('selected', b === opt));
      L.sel = +opt.dataset.k;
      checkBtn.disabled = false;
      sound('tap');
      FC.pop(opt);
      return;
    }
    const tile = e.target.closest('.mtile');
    if (tile && !tile.disabled) matchTap(tile);
  });

  function matchTap(tile) {
    const ex = L.queue[0];
    const other = bodyEl.querySelector(`.mtile.selected.${tile.classList.contains('front') ? 'back' : 'front'}`);
    const same = bodyEl.querySelector(`.mtile.selected.${tile.classList.contains('front') ? 'front' : 'back'}`);
    if (same && same !== tile) same.classList.remove('selected');
    if (!other) { tile.classList.toggle('selected'); sound('tap'); return; }
    const a = +tile.dataset.i, b = +other.dataset.i;
    if (a === b) {
      for (const el of [tile, other]) { el.classList.remove('selected'); el.classList.add('matched'); el.disabled = true; FC.pop(el); }
      ex.matched.add(a);
      sound('ok');
      if (ex.matched.size === ex.cards.length) {
        // graded once the board is cleared: pairs without a mistake go up, the others down
        if (!ex.failed) for (const i of ex.cards) grade(deck, i, !ex.missed.has(i));
        for (const i of ex.missed) addFix(exerciseFor(deck, i, 'mc-fb', L.byTheme));
        save();
        finishExercise(true, null, ex.missed.size ? 1 : 2, ex.missed.size === 0);
      }
    } else {
      ex.missed.add(a);
      ex.missed.add(b);
      L.mistakes++;
      L.combo = 0;
      updateTop();
      sound('bad');
      for (const el of [tile, other]) { el.classList.remove('selected'); el.classList.add('miss'); FC.shake(el); setTimeout(() => el.classList.remove('miss'), 450); }
    }
  }

  function check() {
    if (!L) return;
    if (L.state === 'fix-intro') { startFix(); return; }
    if (L.state === 'answered') { nextExercise(); return; }
    if (L.state === 'finished') {
      if (L.repeat) startLesson(L.pool, L.title, L.key);
      else closeLesson();
      return;
    }
    const ex = L.queue[0];
    if (ex.type === 'mc') {
      if (L.sel == null) return;
      resolve(L.sel === ex.correct);
    } else if (ex.type === 'type') {
      const inp = $('lesson-input');
      if (!inp.value.trim()) return;
      const r = FC.judge(inp.value, ex.answer);
      resolve(r !== 'wrong', r === 'typo');
    }
  }

  function correctText(ex) {
    const c = deck.cards[ex.cards[0]];
    if (ex.type === 'type') return ex.answer;
    return ex.dir === 'mc-fb' ? c.b : c.f;
  }

  // ok: answered right; typo: right with a small typo
  function resolve(ok, typo = false) {
    const ex = L.queue[0];
    // typed answers can be overruled ("I was right"): remember how things were before
    L.undo = ex.type === 'type' && !ok ? {
      level: level(deck, ex.cards[0]), gained: L.gained.has(ex.cards[0]), known: deck.known.slice(),
      mistakes: (deck.mistakes || []).slice(), failed: !!ex.failed, mistakesCount: L.mistakes, combo: L.combo,
    } : null;
    // first meeting with a card: a wrong answer only shows what it means, nothing is lost
    const learning = !ok && ex.isNew && !ex.failed && level(deck, ex.cards[0]) < 0;
    if (!ex.failed && !learning) grade(deck, ex.cards[0], ok);
    save();
    if (ex.type === 'mc') {
      bodyEl.querySelectorAll('.option').forEach((b, k) => {
        b.disabled = true;
        if (k === ex.correct) b.classList.add('right');
        else if (k === L.sel) { b.classList.add('wrong'); FC.shake(b); }
      });
    } else {
      const inp = $('lesson-input');
      inp.readOnly = true;
      inp.classList.add(ok ? 'right' : 'wrong');
      if (!ok) FC.shake(inp);
    }
    if (learning) { learnNew(ex); return; }
    finishExercise(ok, typo ? correctText(ex) : null, 1);
  }

  // A new card answered wrong (or "I don't know"): explain it, no mistake, no lost combo
  function learnNew(ex) {
    L.state = 'answered';
    ex.failed = true; // no XP for it, but it is not repeated either: the card comes up again later
    L.done++;
    sound('tap');
    react('think');
    const c = deck.cards[ex.cards[0]];
    setFoot('learn', `<b>${esc(t('New term'))}</b><span>${esc(c.f)} = ${FC.renderValue(c.b)}</span>`
      + (c.x ? `<span class="fb-hint">${FC.renderValue(c.x)}</span>` : '')
      + `<span class="fb-note">${esc(t("No problem, you're just learning it."))}</span>`);
    checkBtn.hidden = false;
    checkBtn.disabled = false;
    checkBtn.textContent = t('Continue');
    checkBtn.focus({ preventScroll: true });
    updateTop();
  }

  const PRAISE = ['Great!', 'Excellent!', 'Nice!', 'Correct!', 'Well done!'];
  // xp: points for a first-try answer; clean: no slips (keeps the combo going)
  function finishExercise(ok, typoAnswer, xp, clean = true) {
    const ex = L.queue[0];
    L.state = 'answered';
    if (ok) {
      if (L.phase === 'fix') {
        L.fixDone++;
        for (const i of ex.cards) forget(deck, i); // corrected
        save();
      } else L.done++;
      if (!ex.failed) {
        L.firstTry += xp;
        if (clean) { L.combo++; L.best = Math.max(L.best, L.combo); }
        // an old mistake answered right counts as corrected, unless it was missed again in this lesson
        if (ex.type !== 'match' && !L.fix.some(f => f.cards.includes(ex.cards[0]))) forget(deck, ex.cards[0]);
      }
      sound('ok', L.combo);
      react('happy');
      if (!ex.failed && !FC.reduced) {
        const r = checkBtn.getBoundingClientRect();
        FC.floatText(`+${xp} XP`, r.left + r.width / 2, r.top - 6, 'xp-float');
        FC.sparks(r.left + r.width / 2, r.top + r.height / 2, ['#2f9e5b', '#7ddc9f', '#f5b40b'], 10, 60);
      }
      const hint = ex.type !== 'match' && deck.cards[ex.cards[0]].x;
      setFoot('ok', `<b>${esc(t(pick(PRAISE)))}</b>`
        + (typoAnswer ? `<span>${esc(t('Watch the spelling:'))} <i>${esc(typoAnswer)}</i></span>` : '')
        + (hint ? `<span class="fb-hint">${FC.renderValue(hint)}</span>` : ''));
      celebrateCombo();
    } else {
      L.mistakes++;
      L.combo = 0;
      ex.failed = true;
      if (L.phase === 'fix') L.queue.push(ex); // try again later in the correction round
      else addFix(ex);
      sound('bad');
      react('sad');
      Fun.buzz(90);
      setFoot('bad', `<b>${esc(t('Correct answer:'))}</b><span>${FC.renderValue(correctText(ex))}</span>`
        + `<span class="fb-note">↺ ${esc(L.phase === 'fix' ? t('It comes back once more.') : t("You'll correct it at the end of the lesson."))}</span>`
        + (L.undo ? `<button type="button" class="fb-override">${esc(t('I was right'))}</button>` : ''));
    }
    checkBtn.hidden = false;
    checkBtn.disabled = false;
    checkBtn.textContent = t('Continue');
    checkBtn.focus({ preventScroll: true });
    updateTop();
  }

  // the mascot next to the question reacts to the answer
  function react(mood) {
    const m = bodyEl.querySelector('.lesson-mascot');
    if (m) Fun.setMood(m, mood);
  }

  // "I was right": undo the wrong verdict of a typed answer and count it as right
  feedbackEl.addEventListener('click', e => {
    if (!e.target.closest('.fb-override') || !L || !L.undo || L.state !== 'answered') return;
    const u = L.undo, ex = L.queue[0], i = ex.cards[0];
    L.undo = null;
    if (u.level < 0) delete levels(deck)[i]; else levels(deck)[i] = u.level;
    if (u.gained) L.gained.add(i); else L.gained.delete(i);
    deck.known = u.known;
    deck.mistakes = u.mistakes;
    ex.failed = u.failed;
    L.mistakes = u.mistakesCount;
    L.combo = u.combo;
    if (L.phase === 'fix') L.queue.pop(); else L.fix = L.fix.filter(f => f !== ex);
    if (!ex.failed) grade(deck, i, true);
    save();
    const inp = $('lesson-input');
    if (inp) { inp.classList.remove('wrong'); inp.classList.add('right'); }
    finishExercise(true, null, 1);
  });

  function celebrateCombo() {
    if (L.combo < 5 || L.combo % 5 || FC.reduced) return;
    react('cheer');
    Fun.buzz([20, 40, 20]);
    const r = $('lesson-combo').getBoundingClientRect();
    FC.floatText(t('{n} in a row', { n: L.combo }) + '!', r.left + r.width / 2, r.bottom + 20, 'streak-float');
    FC.sparks(r.left + r.width / 2, r.top + r.height / 2, ['#f5b40b', '#ef4444', '#a855f7', '#2f9e5b'], 18, 90);
  }

  function nextExercise() {
    L.queue.shift();
    if (L.queue.length) renderExercise();
    else if (L.phase === 'main' && L.fix.length) showFixIntro();
    else finishLesson();
  }

  // ---- correcting the mistakes ----
  function addFix(ex) {
    for (const i of ex.cards) remember(deck, i);
    if (!L.fix.includes(ex) && !L.fix.some(f => f.type !== 'match' && f.cards[0] === ex.cards[0] && ex.type !== 'match')) L.fix.push(ex);
  }

  function showFixIntro() {
    L.state = 'fix-intro';
    L.done = L.total; // the questions themselves are done; the bar fills up
    $('lesson-bar').style.width = '100%';
    const cards = [...new Set(L.fix.flatMap(ex => ex.cards))];
    bodyEl.innerHTML = `<div class="ex fix-intro">
      ${Fun.mascot('think', 'fix-mascot')}
      <h2>${esc(t('Now correct your mistakes'))}</h2>
      <p>${esc(t('You missed {n} in this lesson. Go through them once more.', { n: FC.count(cards.length, 'question') }))}</p>
      <div class="fix-list">${cards.map(i => `<span>${esc(deck.cards[i].f)}</span>`).join('')}</div>
    </div>`;
    if (!FC.reduced) FC.play(bodyEl.firstElementChild, [{ opacity: 0, transform: 'scale(.95)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' });
    setFoot('fixing');
    skipBtn.hidden = true;
    checkBtn.hidden = false;
    checkBtn.disabled = false;
    checkBtn.textContent = t('Correct mistakes');
    checkBtn.focus({ preventScroll: true });
    $('lesson-combo').hidden = true;
  }

  function startFix() {
    L.phase = 'fix';
    L.queue = L.fix.slice();
    for (const ex of L.queue) ex.fixed = false;
    L.fixTotal = L.queue.length;
    L.fixDone = 0;
    updateTop();
    renderExercise();
  }

  skipBtn.addEventListener('click', () => {
    if (L && L.state === 'finished') { closeLesson(); return; } // "Back to the path"
    if (!L || L.state !== 'asking') return;
    const ex = L.queue[0];
    if (ex.type === 'match') {
      for (const i of ex.cards) if (!ex.matched.has(i)) ex.missed.add(i);
      if (!ex.failed) for (const i of ex.cards) grade(deck, i, !ex.missed.has(i));
      save();
      bodyEl.querySelectorAll('.mtile').forEach(b => { b.disabled = true; });
      L.state = 'answered';
      ex.failed = true;
      L.mistakes++;
      L.combo = 0;
      if (L.phase === 'fix') L.fixDone++; else L.done++;
      for (const i of ex.missed) addFix(exerciseFor(deck, i, 'mc-fb', L.byTheme));
      sound('bad');
      setFoot('bad', `<b>${esc(t('Correct answer:'))}</b><span>${ex.cards.map(i => `${esc(deck.cards[i].f)} = ${esc(deck.cards[i].b)}`).join('<br>')}</span>`);
      checkBtn.hidden = false;
      checkBtn.disabled = false;
      checkBtn.textContent = t('Continue');
      updateTop();
      return;
    }
    L.sel = -1;
    resolve(false);
  });
  checkBtn.addEventListener('click', check);
  $('lesson-close').addEventListener('click', askClose);

  // ---- end of the lesson ----
  function finishLesson() {
    const perfect = L.mistakes === 0;
    const xp = L.firstTry + 5 + (perfect ? 5 : 0);
    const hadToday = todayXP() > 0, goalBefore = todayXP() >= stats().goal;
    const lvBefore = Fun.levelInfo(stats().xp).lv;
    addXP(xp);
    const st = stats();
    st.lessons++;
    if (perfect) st.perfect++;
    st.bestCombo = Math.max(st.bestCombo, L.best);
    st.fixed += L.fixTotal;
    const lvNow = Fun.levelInfo(st.xp);
    // path lessons: mastered once every card is learned, otherwise offer to repeat it
    let mastery = '';
    L.repeat = false;
    if (L.key) {
      deck.runs = deck.runs || {};
      deck.runs[L.key] = (deck.runs[L.key] || 0) + 1;
      const learned = L.pool.filter(i => level(deck, i) >= LEARNED).length, n = L.pool.length;
      const ran = deck.runs[L.key], left = runsLeft(deck, L.pool, ran);
      const pips = Array.from({ length: Math.min(8, ran + left) }, (_, k) => `<i class="${k < ran ? 'on' : ''}"></i>`).join('');
      const pct = Math.round(masteryOf(deck, L.pool) * 100);
      const all = learned === n || ran >= MAX_RUNS, fresh = all && markMastered(deck, L.key);
      L.repeat = !all;
      if (fresh) { st.masteredCount++; pendingUnlock = true; }
      mastery = `<div class="mastery${all ? ' all' : ''}">
          <div class="mastery-top"><span>${esc(t('Lesson mastered'))}</span><b>${pct} %</b></div>
          <div class="mastery-bar"><div style="--w:${pct}%"></div></div>
          <small class="mastery-sub">${esc(t('{k} of {n} cards learned', { k: learned, n }))}</small>
          <div class="pips" title="${esc(t('Rounds'))}"><span>${esc(t('Rounds'))}</span>${pips}</div>
          <p>${esc(all ? (fresh ? t('Lesson mastered! The next lesson is unlocked.') : learned === n ? t('You know every card in this lesson.') : t('Lesson mastered'))
            : t('{rounds} more to master the lesson.', { rounds: FC.count(left, 'round') }))}</p>
        </div>`;
    }
    const streak = streakDays();
    const newBadges = Fun.checkBadges(st, { streak, hour: new Date().getHours() });
    save();
    const goalNow = todayXP() >= stats().goal;
    const acc = Math.round((L.total - Math.min(L.total, L.mistakes)) / L.total * 100);
    const secs = Math.round((Date.now() - L.t0) / 1000);
    const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    L.state = 'finished';
    $('lesson-bar').style.width = '100%';
    $('lesson-combo').hidden = true;
    const banners = [];
    if (!hadToday) banners.push(`<div class="result-banner streak">🔥 ${esc(t('{days} in a row!', { days: FC.count(streak, 'day') }))}</div>`);
    if (goalNow && !goalBefore) banners.push(`<div class="result-banner goal">⚡ ${esc(t('Daily goal reached!'))}</div>`);
    if (lvNow.lv > lvBefore) banners.unshift(`<div class="result-banner level">⭐ ${esc(t('New level: {n}!', { n: lvNow.lv }))}</div>`);
    if (L.fixTotal) banners.unshift(`<div class="result-banner fixed">↺ ${esc(t('Mistakes corrected: {n}', { n: L.fixTotal }))}</div>`);
    bodyEl.innerHTML = `<div class="ex lesson-result">
      <div class="result-burst" aria-hidden="true">${Fun.mascot('cheer', `result-mascot${perfect ? ' perfect' : ''}`)}</div>
      <h2>${esc(perfect ? t('Perfect lesson!') : t('Lesson complete!'))}</h2>
      <div class="result-tiles">
        <div class="rtile xp"><small>XP</small><b data-count="${xp}">+0</b></div>
        <div class="rtile acc"><small>${esc(t('Accuracy'))}</small><b data-count="${acc}" data-suffix=" %">0 %</b></div>
        <div class="rtile time"><small>${esc(t('Time'))}</small><b>${time}</b></div>
      </div>
      <div class="lv-row"><span class="lv-badge">${lvNow.lv}</span><span class="lv-bar big"><i style="--w:${(lvNow.into / lvNow.need * 100).toFixed(1)}%"></i></span><small>${lvNow.into} / ${lvNow.need} XP</small></div>
      ${mastery}
      ${banners.join('')}
      ${newBadges.length ? `<div class="new-badges">${newBadges.map(b => `<div class="nb"><span>${b.icon}</span><b>${esc(t('New badge!'))}</b><small>${esc(t(b.name))}</small></div>`).join('')}</div>` : ''}
    </div>`;
    setFoot('done');
    skipBtn.hidden = !L.repeat;
    skipBtn.textContent = t('Back to the path');
    checkBtn.hidden = false;
    checkBtn.disabled = false;
    checkBtn.textContent = L.repeat ? t('Next round') : t('Continue');
    checkBtn.focus({ preventScroll: true });
    sound('done');
    countUp();
    if (!FC.reduced) {
      FC.play(bodyEl.querySelector('.result-burst'), [{ transform: 'scale(0) rotate(-30deg)' }, { transform: 'scale(1.2) rotate(8deg)', offset: 0.7 }, { transform: 'none' }], { duration: 600, easing: 'ease-out' });
      bodyEl.querySelectorAll('.rtile, .lv-row, .mastery, .result-banner, .nb').forEach((el, k) => FC.play(el, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 350, delay: 250 + k * 120, easing: 'ease-out', fill: 'backwards' }));
      setTimeout(FC.confetti, 200);
      const lvBar = bodyEl.querySelector('.lv-row i');
      if (lvBar) FC.play(lvBar, [{ width: '0%' }, { width: lvBar.style.getPropertyValue('--w') }], { duration: 900, delay: 500, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'backwards' });
    }
    const rm = bodyEl.querySelector('.result-mascot');
    const line = t(perfect ? 'You are a star!' : L.repeat ? 'Once more and you will know it!' : 'Great job!');
    if (rm) setTimeout(() => { if (rm.isConnected) Fun.say(rm, line, 2600); }, FC.reduced ? 0 : 700);
    if (lvNow.lv > lvBefore) setTimeout(() => { Fun.toast('⭐', t('New level: {n}!', { n: lvNow.lv }), t('Keep it up!')); sound('unlock'); }, FC.reduced ? 0 : 1200);
    announceBadges(newBadges, FC.reduced ? 0 : 1800);
    if (perfect) Fun.buzz([30, 60, 30, 60, 60]);
  }

  function countUp() {
    const els = bodyEl.querySelectorAll('[data-count]');
    const t0 = performance.now();
    const fin = () => els.forEach(el => { el.textContent = (el.closest('.xp') ? '+' : '') + el.dataset.count + (el.dataset.suffix || ''); });
    if (FC.reduced) { fin(); return; }
    const step = now => {
      const k = Math.min(1, Math.max(0, (now - t0) / 900)), e = 1 - Math.pow(1 - k, 3);
      els.forEach(el => { el.textContent = (el.closest('.xp') ? '+' : '') + Math.round(el.dataset.count * e) + (el.dataset.suffix || ''); });
      if (k < 1 && L && L.state === 'finished') requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(fin, 1000);
  }

  // ---------- Sound ----------
  let audio = null;
  const NOTES = {
    tap: { wave: 'sine', len: 0.06, vol: 0.06, seq: [[900, 0]] },
    ok: { wave: 'sine', len: 0.16, vol: 0.16, seq: [[660, 0], [990, 0.09]] },
    bad: { wave: 'triangle', len: 0.2, vol: 0.18, seq: [[220, 0], [165, 0.12]] },
    done: { wave: 'sine', len: 0.32, vol: 0.16, seq: [[523, 0], [659, 0.11], [784, 0.22], [1047, 0.33]] },
    unlock: { wave: 'triangle', len: 0.22, vol: 0.14, seq: [[784, 0], [988, 0.08], [1175, 0.16], [1568, 0.26]] },
    coin: { wave: 'square', len: 0.09, vol: 0.06, seq: [[988, 0], [1319, 0.07]] },
  };
  // combo: the "right" sound climbs a semitone with every answer in a row (up to 7)
  function sound(kind, combo = 0) {
    if (store.opts.sound === false) return;
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const n = NOTES[kind];
    for (const [f, at] of n.seq) {
      const o = audio.createOscillator(), g = audio.createGain(), s = audio.currentTime + at;
      o.type = n.wave;
      o.frequency.value = f * Math.pow(2, Math.min(combo, 7) / 12);
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(n.vol, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + n.len);
      o.connect(g).connect(audio.destination);
      o.start(s);
      o.stop(s + n.len + 0.05);
    }
  }
  function updateSoundBtn() {
    const on = store.opts.sound !== false;
    $('lesson-sound').setAttribute('aria-pressed', String(on));
    $('lesson-sound').textContent = on ? '🔊' : '🔇';
  }
  $('lesson-sound').addEventListener('click', () => { store.opts.sound = store.opts.sound === false; save(); updateSoundBtn(); });

  // ---------- Keyboard ----------
  document.addEventListener('keydown', e => {
    if (!L || lessonEl.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    // the deck page underneath must not react (Esc would close it)
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); askClose(); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!checkBtn.hidden && !checkBtn.disabled) check();
      return;
    }
    const inInput = document.activeElement && document.activeElement.id === 'lesson-input';
    if (!inInput && L.state === 'asking' && /^[1-9]$/.test(e.key)) {
      const b = bodyEl.querySelector(`.option[data-k="${+e.key - 1}"]`);
      if (b) b.click();
    }
  }, true);

  // ---------- Path clicks ----------
  $('path').addEventListener('click', e => {
    if (!deck) return;
    const units = unitsOf(deck);
    const node = e.target.closest('.node');
    if (node) {
      const u = units[+node.dataset.unit], li = +node.dataset.lesson;
      if (node.classList.contains('locked')) { lockedHint(node); return; }
      startLesson(u.lessons[li], `${cap(u.name)} · ${t('Lesson {n}', { n: li + 1 })}`, lessonKey(u, li));
      return;
    }
    if (e.target.closest('.unit-lock')) { lockedHint(e.target.closest('.unit-lock')); return; }
    const chest = e.target.closest('.chest');
    if (chest) { openChest(chest, units[+chest.dataset.chest]); return; }
    const pm = e.target.closest('.path-mascot');
    if (pm) { Fun.setMood(pm, 'happy'); Fun.say(pm, t(pick(CHEERS))); sound('tap'); return; }
    const rev = e.target.closest('[data-review]');
    if (rev) {
      const u = units[+rev.dataset.review];
      startLesson(reviewPools[+rev.dataset.review] || u.idx, `${cap(u.name)} · ${t('Practise')}`);
      return;
    }
    if (e.target.closest('#path-continue')) {
      if (nextLesson) {
        const u = units[nextLesson.ui];
        startLesson(u.lessons[nextLesson.li], `${cap(u.name)} · ${t('Lesson {n}', { n: nextLesson.li + 1 })}`, lessonKey(u, nextLesson.li));
      } else {
        startLesson(deck.cards.map((_, i) => i), t('Practise'));
      }
      return;
    }
    if (e.target.closest('#path-weak')) startLesson(weakCards(deck), t('Practise mistakes'));
  });
  const CHEST_XP = 20;

  function openChest(el, u) {
    if (el.classList.contains('locked')) { lockedHint(el, t('Master the lessons above to open the chest')); return; }
    if (el.classList.contains('opened') || document.querySelector('.chest-show')) { FC.pop(el); return; }
    // the reward is saved straight away, the show follows
    deck.chests = deck.chests || [];
    if (!deck.chests.includes(u.name)) deck.chests.push(u.name);
    const st = stats();
    st.chests++;
    addXP(CHEST_XP);
    const fresh = Fun.checkBadges(st, { streak: streakDays() });
    save();
    chestShow(() => {
      renderPath(deck);
      renderStats();
      announceBadges(fresh, 300);
      const m = document.querySelector('.path-mascot');
      if (m) { Fun.setMood(m, 'happy'); Fun.say(m, t('Treasure!')); }
    });
  }

  // Full-screen chest opening: it drops in, wiggles, bursts open with light rays and coins, then the reward
  function chestShow(onClose) {
    const ov = document.createElement('div');
    ov.className = 'chest-show';
    ov.setAttribute('data-no-i18n', '');
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = `<div class="cs-stage">
        <div class="cs-rays"></div>
        <div class="cs-chest">${CHEST}</div>
        <div class="cs-reward">+${CHEST_XP} XP</div>
      </div>
      <p class="cs-title">${esc(t('Treasure!'))}</p>
      ${Fun.mascot('cheer', 'cs-mascot')}
      <button type="button" class="cs-ok">${esc(t('Collect'))}</button>`;
    document.body.append(ov);
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, FC.reduced ? 0 : ms));
    let closed = false;
    const close = () => {
      if (closed || !ov.classList.contains('reveal')) return;
      closed = true;
      timers.forEach(clearTimeout);
      document.removeEventListener('keydown', onKey, true);
      ov.classList.add('out');
      setTimeout(() => { ov.remove(); onClose(); }, FC.reduced ? 0 : 250);
    };
    const onKey = e => {
      e.stopImmediatePropagation();
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); }
    };
    document.addEventListener('keydown', onKey, true);
    ov.querySelector('.cs-ok').addEventListener('click', close);
    ov.addEventListener('click', e => { if (e.target === ov) close(); });

    later(() => { ov.classList.add('shake'); sound('tap'); }, 450);
    later(() => sound('tap'), 800);
    later(() => sound('tap'), 1100);
    later(() => {
      ov.classList.remove('shake');
      ov.classList.add('open');
      sound('done');
      Fun.buzz([40, 30, 60]);
      if (!FC.reduced) {
        coinBurst(ov.querySelector('.cs-stage'));
        const r = ov.querySelector('.cs-chest').getBoundingClientRect();
        FC.sparks(r.left + r.width / 2, r.top + r.height * 0.35, ['#f5b40b', '#ffd85e', '#ffffff', '#f08c2e'], 28, 150);
        for (let k = 0; k < 6; k++) setTimeout(() => sound('coin'), 120 + k * 85);
      }
    }, 1450);
    later(() => { ov.classList.add('reveal'); ov.querySelector('.cs-ok').focus({ preventScroll: true }); }, 1850);
  }

  // Coins flying out of the chest in arcs
  function coinBurst(stage) {
    for (let k = 0; k < 16; k++) {
      const c = document.createElement('span');
      c.className = 'cs-coin';
      stage.append(c);
      const dx = (Math.random() - 0.5) * 380, up = 120 + Math.random() * 120, fall = 140 + Math.random() * 120, spin = (Math.random() - 0.5) * 720;
      FC.play(c, [
        { transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 },
        { transform: `translate(calc(-50% + ${dx * 0.55}px), calc(-50% - ${up}px)) rotate(${spin / 2}deg) scale(1)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${fall}px)) rotate(${spin}deg) scale(.85)`, opacity: 0 },
      ], { duration: 1100 + Math.random() * 500, delay: k * 25, easing: 'cubic-bezier(.25,.6,.45,1)', fill: 'backwards' }, () => c.remove());
    }
  }

  function lockedHint(el, text = t('Finish the previous lesson first')) {
    FC.shake(el);
    const r = el.getBoundingClientRect();
    if (!FC.reduced) FC.floatText(text, r.left + r.width / 2, r.top - 4, 'lock-float');
    const next = document.querySelector('.node.next');
    if (next) setTimeout(() => FC.pop(next), 300);
  }

  $('path').addEventListener('change', e => {
    if (e.target.id === 'goal-select') { stats().goal = +e.target.value; save(); renderPath(deck); renderStats(); }
  });

  // ---------- Stats in the library ----------
  function renderStats() {
    const el = $('fc-stats');
    if (!el) return;
    const s = stats();
    if (!s.xp) { el.hidden = true; return; }
    const today = todayXP();
    el.hidden = false;
    el.innerHTML = `<span class="chip${today ? ' on' : ''}">🔥 ${esc(FC.count(streakDays(), 'day'))}</span>
      <span class="chip">⚡ ${today} / ${s.goal} XP ${esc(t('today'))}</span>
      <span class="chip">⭐ ${esc(t('Level {n}', { n: Fun.levelInfo(s.xp).lv }))}</span>
      <span class="chip">🏅 ${Object.keys(s.badges || {}).length} / ${Fun.BADGES.length}</span>`;
  }

  window.FCLesson = { renderPath, renderStats, isOpen: () => !!L && !lessonEl.hidden };
  renderStats();
  // the deck page may already be open in lesson mode
  if (FC.getDeck() && store.opts.mode === 'lesson') renderPath(FC.getDeck());
})();
