'use strict';

/*
 * The playful bits of the lessons:
 *  - Glóbík, a little planet mascot (inline SVG) with moods: idle, happy, sad, cheer, think
 *  - player levels from XP
 *  - badges with unlock toasts
 * Load before flashcards-lesson.js. Everything is on window.FCFun.
 */
(() => {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Mascot ----------
  const BODY = `
    <defs>
      <radialGradient id="glb-body" cx="36%" cy="30%" r="78%">
        <stop offset="0" stop-color="#8fd0ff"/><stop offset=".55" stop-color="#3f8cff"/><stop offset="1" stop-color="#2557d6"/>
      </radialGradient>
    </defs>
    <ellipse class="m-shadow" cx="60" cy="113" rx="25" ry="4.5"/>
    <g class="m-jump">
      <g class="m-arm m-arm-l"><ellipse cx="22" cy="72" rx="7" ry="12"/></g>
      <g class="m-arm m-arm-r"><ellipse cx="98" cy="72" rx="7" ry="12"/></g>
      <ellipse class="m-foot" cx="46" cy="105" rx="10" ry="6"/>
      <ellipse class="m-foot" cx="74" cy="105" rx="10" ry="6"/>
      <circle class="m-body" cx="60" cy="63" r="40" fill="url(#glb-body)"/>
      <path class="m-land" d="M27 52c5-10 17-13 24-8s3 13-5 15-15 5-19-7zM68 84c8-5 19-3 21 3s-6 11-14 10-11-9-7-13zM77 33c5-4 13-1 13 5s-8 6-12 4-4-7-1-9z"/>
      <path class="m-ring" d="M17 74c14 13 72 13 86-1"/>
      <g class="m-eyes">
        <g class="m-eye"><ellipse cx="46" cy="57" rx="9" ry="11" fill="#fff"/><circle class="m-pupil" cx="47" cy="59" r="5"/><circle cx="49" cy="56" r="1.8" fill="#fff"/></g>
        <g class="m-eye"><ellipse cx="74" cy="57" rx="9" ry="11" fill="#fff"/><circle class="m-pupil" cx="75" cy="59" r="5"/><circle cx="77" cy="56" r="1.8" fill="#fff"/></g>
      </g>
      <path class="m-brow" d="M37 47l13-6M83 47l-13-6"/>
      <ellipse class="m-cheek" cx="35" cy="73" rx="6" ry="3.5"/>
      <ellipse class="m-cheek" cx="85" cy="73" rx="6" ry="3.5"/>
      <path class="m-mouth m-smile" d="M50 75q10 9 20 0"/>
      <path class="m-mouth m-grin" d="M47 73q13 17 26 0z"/>
      <path class="m-mouth m-frown" d="M51 82q9-7 18 0"/>
      <ellipse class="m-mouth m-o" cx="60" cy="79" rx="5" ry="6"/>
      <path class="m-drop" d="M93 40q5 8 0 11q-5-3 0-11z"/>
      <path class="m-crown" d="M43 24l6 9 11-13 11 13 6-9 2 14H41z"/>
    </g>`;

  // HTML for a mascot; mood: idle | happy | sad | cheer | think
  function mascot(mood = 'idle', cls = '') {
    return `<span class="mascot-wrap ${cls}"><svg class="mascot mood-${mood}" viewBox="0 0 120 120" aria-hidden="true">${BODY}</svg></span>`;
  }

  // Change the mood of the mascot inside el (restarts its animation)
  function setMood(el, mood) {
    const svg = el && (el.matches && el.matches('svg.mascot') ? el : el.querySelector('svg.mascot'));
    if (!svg) return;
    svg.setAttribute('class', `mascot mood-${mood}`);
    void svg.getBoundingClientRect();
  }

  // A speech bubble next to the mascot for a moment
  function say(el, text, ms = 2200) {
    const wrap = el && el.closest('.mascot-wrap') || el;
    if (!wrap) return;
    let b = wrap.querySelector('.m-say');
    if (!b) { b = document.createElement('span'); b.className = 'm-say'; wrap.append(b); }
    b.textContent = text;
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
    clearTimeout(b._t);
    b._t = setTimeout(() => b.classList.remove('show'), ms);
  }

  // ---------- Levels ----------
  // Level 1 → 2 needs 50 XP, each next level 25 XP more
  function levelInfo(xp) {
    let lv = 1, base = 0, need = 50;
    while (xp >= base + need) { base += need; lv++; need = 50 + (lv - 1) * 25; }
    return { lv, into: xp - base, need };
  }

  // ---------- Badges ----------
  // test(s, ctx): s = store.stats, ctx = { streak, hour }
  const BADGES = [
    { id: 'first', icon: '🎓', name: 'First step', desc: 'Finish your first lesson', test: s => s.lessons >= 1 },
    { id: 'lessons10', icon: '📚', name: 'Hard worker', desc: 'Finish 10 lessons', test: s => s.lessons >= 10 },
    { id: 'lessons50', icon: '🧠', name: 'Big brain', desc: 'Finish 50 lessons', test: s => s.lessons >= 50 },
    { id: 'perfect', icon: '💯', name: 'Flawless', desc: 'Finish a lesson without a mistake', test: s => s.perfect >= 1 },
    { id: 'perfect10', icon: '🎯', name: 'Sharpshooter', desc: 'Finish 10 lessons without a mistake', test: s => s.perfect >= 10 },
    { id: 'combo10', icon: '🌊', name: 'On a roll', desc: '10 right answers in a row', test: s => s.bestCombo >= 10 },
    { id: 'master', icon: '⭐', name: 'Lesson master', desc: 'Master a lesson', test: s => s.masteredCount >= 1 },
    { id: 'master10', icon: '🌟', name: 'Star student', desc: 'Master 10 lessons', test: s => s.masteredCount >= 10 },
    { id: 'chest', icon: '🎁', name: 'Treasure hunter', desc: 'Open a unit chest', test: s => s.chests >= 1 },
    { id: 'fixer', icon: '🔧', name: 'Fixer', desc: 'Correct 10 mistakes', test: s => s.fixed >= 10 },
    { id: 'streak3', icon: '🔥', name: 'On fire', desc: 'A 3-day streak', test: (s, c) => c.streak >= 3 },
    { id: 'streak7', icon: '📅', name: 'Whole week', desc: 'A 7-day streak', test: (s, c) => c.streak >= 7 },
    { id: 'xp100', icon: '⚡', name: '100 XP', desc: 'Earn 100 XP', test: s => s.xp >= 100 },
    { id: 'xp1000', icon: '💎', name: '1000 XP', desc: 'Earn 1000 XP', test: s => s.xp >= 1000 },
    { id: 'night', icon: '🌙', name: 'Late shift', desc: 'Finish a lesson after 10 pm', test: (s, c) => c.hour != null && c.hour >= 22 },
    { id: 'early', icon: '🌅', name: 'Early bird', desc: 'Finish a lesson before 7 am', test: (s, c) => c.hour != null && c.hour < 7 },
  ];

  // Returns the badges earned just now and remembers them in s.badges
  function checkBadges(s, ctx) {
    s.badges = s.badges || {};
    const fresh = [];
    for (const b of BADGES) {
      if (s.badges[b.id]) continue;
      let ok = false;
      try { ok = b.test(s, ctx); } catch { ok = false; }
      if (ok) { s.badges[b.id] = Date.now(); fresh.push(b); }
    }
    return fresh;
  }

  // ---------- Toast ----------
  let toastBox = null;
  function toast(icon, title, text) {
    if (!toastBox) {
      toastBox = document.createElement('div');
      toastBox.className = 'fun-toasts';
      toastBox.setAttribute('aria-live', 'polite');
      toastBox.setAttribute('data-no-i18n', '');
      document.body.append(toastBox);
    }
    const el = document.createElement('div');
    el.className = 'fun-toast';
    el.innerHTML = `<span class="ft-icon">${esc(icon)}</span><span><b>${esc(title)}</b><small>${esc(text)}</small></span>`;
    toastBox.append(el);
    setTimeout(() => el.classList.add('out'), reduced ? 2500 : 3200);
    setTimeout(() => el.remove(), 3800);
  }

  // ---------- Phone vibration ----------
  function buzz(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch { /* not supported */ }
  }

  window.FCFun = { mascot, setMood, say, levelInfo, BADGES, checkBadges, toast, buzz };
})();
