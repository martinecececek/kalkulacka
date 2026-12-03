'use strict';

/*
 * Island topographic map editor.
 * The sheet is an SVG in millimetres (A3 landscape, 420 × 297). The map field is
 * 200 × 200 mm at MX, MY; everything inside it uses map millimetres (0–200, y down).
 */
(() => {
  const C = IslandCore;
  const { N, CELL, NN } = C;
  const MX = 44, MY = 50, MS = 200;
  const SHEET_W = 420, SHEET_H = 297;
  const STORE_KEY = 'kalk-island-v1';

  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f2 = v => (Math.round(v * 100) / 100).toString();
  const clamp = C.clamp;

  // ---------- Map text (the sheet has its own language setting) ----------
  const MAP_TEXT = {
    cs: {
      title: 'IDEÁLNÍ OSTROV', subtitle: 'topografická mapa', legend: 'VYSVĚTLIVKY',
      g_settle: 'SÍDLA A OBJEKTY', g_roads: 'KOMUNIKACE', g_water: 'VODSTVO', g_veg: 'POROST A POVRCH',
      g_relief: 'VÝŠKOPIS', g_names: 'POPIS', g_math: 'MATEMATICKÉ PRVKY',
      builtup: 'zastavěná plocha', building: 'budova', sports: 'hřiště', swamp: 'bažina', beach: 'pláž, písčina',
      church: 'kostel', chapel: 'kaple', lighthouse: 'maják', tower: 'rozhledna', cave: 'jeskyně', spring: 'pramen',
      waterfall: 'vodopád', port: 'přístav', monument: 'pomník', transmitter: 'vysílač', ruin: 'zřícenina', hut: 'chata, útulna',
      castle: 'hrad', chateau: 'zámek', gas: 'čerpací stanice', camp: 'tábořiště', viewpoint: 'vyhlídka',
      road1: 'hlavní silnice', road2: 'vedlejší silnice', track: 'zpevněná cesta', path: 'pěšina', tunnel: 'tunel',
      bridge: 'most', power: 'elektrické vedení', cable: 'lanovka', pier: 'molo, vlnolam',
      trail_red: 'turistická trasa (červená)', trail_blue: 'turistická trasa (modrá)', trail_green: 'turistická trasa (zelená)',
      coast: 'pobřežní čára', river: 'vodní tok', lake: 'jezero',
      veg1: 'deštný prales', veg2: 'palmový háj', veg3: 'mangrovy', veg4: 'travnatý porost',
      contour: 'základní vrstevnice ({i} m)', index: 'zdůrazněná vrstevnice ({j} m)', cnum: 'kóta vrstevnice', spot: 'výškový bod s kótou',
      st_town: 'město', st_village: 'obec, osada', st_peak: 'vrchol', st_range: 'pohoří, hřbet', st_cape: 'mys, poloostrov',
      st_region: 'krajina, část území', st_river: 'vodní tok', st_lake: 'jezero, záliv', st_sea: 'moře', st_object: 'popis objektu',
      grid: 'kilometrová síť UTM (2 km)', axes: 'rovník a střední poledník',
      interval: 'Interval vrstevnic {i} m', heights: 'Výšky v metrech nad mořem',
      proj: 'Zobrazení UTM, pás {z}, střední poledník {l}', datum: 'Elipsoid WGS 84, souřadnicová síť UTM po 2 km',
      author: 'Autor', km: 'km', N: 's. š.', S: 'j. š.', E: 'v. d.', W: 'z. d.', objSample: 'maják',
    },
    en: {
      title: 'IDEAL ISLAND', subtitle: 'topographic map', legend: 'LEGEND',
      g_settle: 'SETTLEMENTS AND FEATURES', g_roads: 'TRANSPORT', g_water: 'HYDROGRAPHY', g_veg: 'VEGETATION AND LAND COVER',
      g_relief: 'RELIEF', g_names: 'LETTERING', g_math: 'MATHEMATICAL ELEMENTS',
      builtup: 'built-up area', building: 'building', sports: 'sports ground', swamp: 'swamp', beach: 'beach, sand',
      church: 'church', chapel: 'chapel', lighthouse: 'lighthouse', tower: 'lookout tower', cave: 'cave', spring: 'spring',
      waterfall: 'waterfall', port: 'harbour', monument: 'monument', transmitter: 'transmitter', ruin: 'ruin', hut: 'hut, shelter',
      castle: 'castle', chateau: 'chateau', gas: 'filling station', camp: 'campsite', viewpoint: 'viewpoint',
      road1: 'main road', road2: 'minor road', track: 'track', path: 'footpath', tunnel: 'tunnel',
      bridge: 'bridge', power: 'power line', cable: 'cableway', pier: 'pier, breakwater',
      trail_red: 'marked trail (red)', trail_blue: 'marked trail (blue)', trail_green: 'marked trail (green)',
      coast: 'coastline', river: 'river, stream', lake: 'lake',
      veg1: 'rainforest', veg2: 'palm grove', veg3: 'mangroves', veg4: 'grassland',
      contour: 'contour ({i} m)', index: 'index contour ({j} m)', cnum: 'contour value', spot: 'spot height',
      st_town: 'town', st_village: 'village', st_peak: 'peak', st_range: 'mountain range, ridge', st_cape: 'cape, peninsula',
      st_region: 'region', st_river: 'river', st_lake: 'lake, bay', st_sea: 'sea', st_object: 'feature name',
      grid: 'UTM grid (2 km)', axes: 'equator and central meridian',
      interval: 'Contour interval {i} m', heights: 'Heights in metres above sea level',
      proj: 'UTM projection, zone {z}, central meridian {l}', datum: 'WGS 84 ellipsoid, UTM grid at 2 km',
      author: 'Author', km: 'km', N: 'N', S: 'S', E: 'E', W: 'W', objSample: 'lighthouse',
    },
  };
  const M = (k, vars) => {
    let s = (MAP_TEXT[S.sheet.lang] || MAP_TEXT.cs)[k] || k;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, x) => (x in vars ? vars[x] : m));
    return s;
  };

  // ---------- Map symbols ----------
  const FONTS = { sans: 'Arial, Helvetica, sans-serif', serif: "Georgia, 'Times New Roman', serif" };
  const BLUE = '#1f6fb5', BROWN = '#a0582a';

  const STYLES = {
    town: { name: 'Town', font: 'sans', size: 3.4, weight: 700, color: '#111' },
    village: { name: 'Village', font: 'sans', size: 2.5, weight: 400, color: '#111' },
    peak: { name: 'Peak', font: 'sans', size: 2.1, weight: 600, color: '#111' },
    range: { name: 'Mountain range', font: 'serif', size: 2.8, color: '#6b4320', caps: true, spacing: 0.9 },
    cape: { name: 'Cape, peninsula', font: 'serif', size: 2.4, italic: true, color: '#111' },
    region: { name: 'Region', font: 'serif', size: 3.2, color: '#444', caps: true, spacing: 1.4 },
    river: { name: 'River', font: 'serif', size: 2.3, italic: true, color: BLUE },
    lake: { name: 'Lake, bay', font: 'serif', size: 2.8, italic: true, color: BLUE },
    sea: { name: 'Sea', font: 'serif', size: 4.6, italic: true, color: BLUE, caps: true, spacing: 1.6 },
    object: { name: 'Feature note', font: 'sans', size: 1.8, color: '#111' },
  };
  const STYLE_ORDER = ['town', 'village', 'peak', 'range', 'cape', 'region', 'river', 'lake', 'sea', 'object'];

  const K = '#111';
  const SYMBOLS = {
    church: { name: 'Church', svg: `<circle r=".7" fill="${K}"/><path d="M0-.7V-2.5M-.6-1.9H.6" stroke="${K}" stroke-width=".24" fill="none"/>` },
    chapel: { name: 'Chapel', svg: `<circle r=".55" fill="#fff" stroke="${K}" stroke-width=".22"/><path d="M0-.55V-2M-.45-1.5H.45" stroke="${K}" stroke-width=".22" fill="none"/>` },
    lighthouse: { name: 'Lighthouse', svg: `<circle r=".55" fill="${K}"/><path d="M.85 0H1.6M-.85 0H-1.6M0 .85V1.6M0-.85V-1.6M.6 .6L1.13 1.13M-.6 .6L-1.13 1.13M.6-.6L1.13-1.13M-.6-.6L-1.13-1.13" stroke="${K}" stroke-width=".18"/>` },
    tower: { name: 'Lookout tower', svg: `<path d="M-.9 1H.9M-.6 1L0-1.5L.6 1M-.35 0H.35" fill="none" stroke="${K}" stroke-width=".22" stroke-linejoin="round"/>` },
    cave: { name: 'Cave', svg: `<path d="M-1 .7Q-1-.9 0-.9Q1-.9 1 .7H.45Q.45-.3 0-.3Q-.45-.3-.45 .7Z" fill="${K}"/>` },
    spring: { name: 'Spring', svg: `<circle r=".5" fill="#fff" stroke="${BLUE}" stroke-width=".25"/><path d="M.5 0H1.7" stroke="${BLUE}" stroke-width=".25"/>` },
    waterfall: { name: 'Waterfall', svg: `<path d="M-1.1-.35H1.1M-1.1 .35H1.1" stroke="${BLUE}" stroke-width=".3"/>` },
    port: { name: 'Harbour', svg: `<g fill="none" stroke="${K}" stroke-width=".22" stroke-linecap="round"><circle cy="-1.15" r=".3"/><path d="M0-.85V1.2M-.7-.35H.7M-1 .4Q-.9 1.2 0 1.2Q.9 1.2 1 .4"/></g>` },
    monument: { name: 'Monument', svg: `<path d="M-.32 .9L-.18-1.3H.18L.32 .9Z" fill="${K}"/><path d="M-.75 .95H.75" stroke="${K}" stroke-width=".25"/>` },
    transmitter: { name: 'Transmitter', svg: `<path d="M0 1.1V-.9" stroke="${K}" stroke-width=".22"/><circle cy="-1.1" r=".25" fill="${K}"/><path d="M-.65-1.65A.85 .85 0 0 0-.65-.55M.65-1.65A.85 .85 0 0 1 .65-.55" fill="none" stroke="${K}" stroke-width=".16"/>` },
    ruin: { name: 'Ruin', svg: `<path d="M-1 .8V-.6H-.55V-.2H-.2V-.8H.2V-.2H.55V-.6H1V.8" fill="none" stroke="${K}" stroke-width=".22" stroke-dasharray=".55 .25"/>` },
    hut: { name: 'Hut, shelter', svg: `<path d="M-.8 .8V-.1L0-.9L.8-.1V.8Z" fill="#fff" stroke="${K}" stroke-width=".22" stroke-linejoin="round"/>` },
    castle: { name: 'Castle', svg: `<path d="M-1 1V-.55H-.62V-1H-.2V-.55H.2V-1H.62V-.55H1V1Z" fill="${K}"/><rect x="-.22" y=".25" width=".44" height=".75" fill="#fff"/>` },
    chateau: { name: 'Chateau', svg: `<path d="M-1.15 .85V-.35H-.75V-.95H-.4V-.35H.4V-.95H.75V-.35H1.15V.85Z" fill="#fff" stroke="${K}" stroke-width=".2" stroke-linejoin="round"/><path d="M-.4 .1H.4" stroke="${K}" stroke-width=".2"/>` },
    gas: { name: 'Filling station', svg: `<rect x="-.75" y="-.95" width="1.05" height="1.9" rx=".12" fill="${K}"/><rect x="-.55" y="-.75" width=".65" height=".5" fill="#fff"/><path d="M.3-.45H.65V.55Q.65 .8 .9 .8" fill="none" stroke="${K}" stroke-width=".18"/>` },
    camp: { name: 'Campsite', svg: `<path d="M-1.15 .8L0-1L1.15 .8Z" fill="#fff" stroke="${K}" stroke-width=".22" stroke-linejoin="round"/><path d="M0-1V.8M-.35 .8L0 .15L.35 .8" fill="none" stroke="${K}" stroke-width=".16"/>` },
    viewpoint: { name: 'Viewpoint', svg: `<path d="M-1 .7A1 1 0 0 1 1 .7Z" fill="none" stroke="${K}" stroke-width=".2"/><circle cy=".7" r=".28" fill="${K}"/><path d="M0-.75V-1.4M-.75-.35L-1.2-.7M.75-.35L1.2-.7" stroke="${K}" stroke-width=".16"/>` },
  };
  const SYMBOL_ORDER = ['church', 'chapel', 'castle', 'chateau', 'lighthouse', 'tower', 'viewpoint', 'monument', 'transmitter', 'ruin', 'hut', 'camp', 'gas', 'cave', 'port', 'spring', 'waterfall'];
  const WATER_SYMBOLS = new Set(['spring', 'waterfall']);

  // Line types: list of strokes drawn bottom to top
  const LINES = {
    road1: { name: 'Main road', smooth: true, bridge: true, w: 1.0, strokes: [{ c: K, w: 1.0 }, { c: '#f3a43b', w: 0.6 }] },
    road2: { name: 'Minor road', smooth: true, bridge: true, w: 0.75, strokes: [{ c: K, w: 0.75 }, { c: '#fff', w: 0.4 }] },
    track: { name: 'Track', smooth: true, bridge: true, w: 0.35, strokes: [{ c: K, w: 0.32 }] },
    path: { name: 'Footpath', smooth: true, bridge: true, w: 0.25, strokes: [{ c: K, w: 0.2, dash: '1 .6' }] },
    tunnel: { name: 'Tunnel', smooth: true, w: 0.75, strokes: [{ c: K, w: 0.75, dash: '.9 .6' }, { c: '#fff', w: 0.5 }] },
    power: { name: 'Power line', smooth: false, w: 0.6, strokes: [{ c: K, w: 0.14 }, { c: K, w: 0.6, dash: '0 4', cap: 'round' }] },
    cable: { name: 'Cableway', smooth: false, w: 1.0, strokes: [{ c: K, w: 0.22 }, { c: K, w: 1.0, dash: '.22 3' }] },
    pier: { name: 'Pier, breakwater', smooth: false, w: 0.6, strokes: [{ c: K, w: 0.6 }] },
    trail_red: { name: 'Marked trail (red)', smooth: true, w: 0.4, strokes: [{ c: '#d7262b', w: 0.4, dash: '1.5 .55' }] },
    trail_blue: { name: 'Marked trail (blue)', smooth: true, w: 0.4, strokes: [{ c: '#1d5fc9', w: 0.4, dash: '1.5 .55' }] },
    trail_green: { name: 'Marked trail (green)', smooth: true, w: 0.4, strokes: [{ c: '#1f9a3c', w: 0.4, dash: '1.5 .55' }] },
  };
  const LINE_ORDER = ['road1', 'road2', 'track', 'path', 'tunnel', 'trail_red', 'trail_blue', 'trail_green', 'cable', 'power', 'pier'];

  const AREAS = {
    builtup: { name: 'Built-up area', smooth: false, fill: '#cfcfcf', stroke: '#444', sw: 0.12 },
    sports: { name: 'Sports ground', smooth: false, fill: '#dcecc4', stroke: K, sw: 0.15 },
    beach: { name: 'Beach, sand', smooth: true, fill: 'url(#pat-beach)', stroke: 'none', sw: 0 },
    swamp: { name: 'Swamp', smooth: true, fill: 'url(#pat-swamp)', stroke: 'none', sw: 0 },
  };
  const AREA_ORDER = ['builtup', 'sports', 'beach', 'swamp'];

  const VEG = {
    1: { name: 'Rainforest', fill: '#d2e4c1', pat: 'pat-forest' },
    2: { name: 'Palm grove', fill: '#e5eecd', pat: 'pat-palm' },
    3: { name: 'Mangroves', fill: '#d0e5de', pat: 'pat-mangrove' },
    4: { name: 'Grassland', fill: '#f0f1d6', pat: 'pat-grass' },
    0: { name: 'Open land (no fill)' },
  };

  const DEFS = `
    <pattern id="pat-forest" patternUnits="userSpaceOnUse" width="3.4" height="3.4">
      <circle cx=".85" cy=".85" r=".38" fill="none" stroke="#7aa665" stroke-width=".1"/>
      <circle cx="2.55" cy="2.55" r=".38" fill="none" stroke="#7aa665" stroke-width=".1"/>
    </pattern>
    <pattern id="pat-palm" patternUnits="userSpaceOnUse" width="4" height="4">
      <g id="palm-g" fill="none" stroke="#5c8a45" stroke-width=".11" stroke-linecap="round">
        <path d="M1 1.6V.85M1 .85Q.55 .5.3.9M1 .85Q1.45 .5 1.7.9M1 .85Q.75.25.6.15M1 .85Q1.25.25 1.4.15"/>
      </g>
      <use href="#palm-g" xlink:href="#palm-g" x="2" y="2"/>
    </pattern>
    <pattern id="pat-mangrove" patternUnits="userSpaceOnUse" width="3.6" height="3.6">
      <g id="mang-g" fill="none" stroke="#3f7468" stroke-width=".11" stroke-linecap="round">
        <path d="M.9.3V1.1M.9 1.1Q.5 1.1.4 1.5M.9 1.1Q1.3 1.1 1.4 1.5M.9 1.1V1.5M.6.55H1.2"/>
      </g>
      <use href="#mang-g" xlink:href="#mang-g" x="1.8" y="1.8"/>
    </pattern>
    <pattern id="pat-grass" patternUnits="userSpaceOnUse" width="3" height="3">
      <path d="M.6.6V1.2M.9.6V1.2M2.1 2.1V2.7" stroke="#8a9a55" stroke-width=".1"/>
    </pattern>
    <pattern id="pat-swamp" patternUnits="userSpaceOnUse" width="3" height="1.4">
      <path d="M.2.5H1.6M1.7 1.2H2.8" stroke="${BLUE}" stroke-width=".13"/>
    </pattern>
    <pattern id="pat-beach" patternUnits="userSpaceOnUse" width="1.6" height="1.6">
      <rect width="1.6" height="1.6" fill="#f6ebc6"/>
      <circle cx=".4" cy=".4" r=".13" fill="#b8954a"/><circle cx="1.2" cy="1.2" r=".13" fill="#b8954a"/>
    </pattern>
    <clipPath id="clip-field"><rect x="0" y="0" width="${MS}" height="${MS}"/></clipPath>
    <clipPath id="clip-land"><path id="land-clip" d=""/></clipPath>
    <mask id="clabel-mask" maskUnits="userSpaceOnUse" x="-5" y="-5" width="${MS + 10}" height="${MS + 10}">
      <rect x="-5" y="-5" width="${MS + 10}" height="${MS + 10}" fill="#fff"/>
      <g id="mask-holes"></g>
    </mask>`;

  // ---------- State ----------
  const S = {
    gen: { seed: 1, shape: 'random', maxH: 850, land: 54, coast: 60, rugged: 50, lowland: -1, lakes: 2, towns: 4 },
    hyd: { density: 5, carve: 70 },
    con: { interval: 'auto', index: 'auto', numbers: 18, spots: 7 },
    sheet: { name: '', n: 0, lang: 'cs', author: '', note: '' },
    layers: { veg: true, contours: true, cnums: true, water: true, grid: true, lines: true, points: true, spots: true, names: true, halo: true, sheet: true },
    terrain: null,
    veg: null,
    objects: [],
    nextId: 1,
  };
  const LAYERS = [
    ['veg', 'Vegetation'], ['contours', 'Contours'], ['cnums', 'Contour numbers'], ['water', 'Water'],
    ['grid', 'Grid'], ['lines', 'Roads and lines'], ['points', 'Buildings and symbols'], ['spots', 'Spot heights'],
    ['names', 'Names'], ['halo', 'Name halos'], ['sheet', 'Frame, legend, title'],
  ];

  let D = null; // derived data: hydrology, contours, paths
  const tool = { id: 'select', brushSize: 8, brushStrength: 40, vegClass: 1, style: 'village', symbol: 'church', line: 'road2', area: 'builtup' };
  let selected = null;
  let drag = null;
  let drawing = null;
  let pointer = null; // last pointer position in map mm
  const undoStack = [], redoStack = [];
  let lastEditKey = null;

  // ---------- Helpers ----------
  const thresholdCells = () => Math.round(600 * Math.pow(0.7, S.hyd.density - 1));
  const lambda0 = () => 3 + 6 * S.sheet.n;
  const zone = () => S.sheet.n + 31;
  const byId = id => S.objects.find(o => o.id === id);
  const nameRng = (() => { let r = C.rng32(Date.now() & 0xffffffff); return () => r(); })();
  const newName = () => C.makeName(nameRng);

  function defaultText(style) {
    const n = newName(), W = C.WORDS;
    switch (style) {
      case 'river': return `${W.river} ${n}`;
      case 'lake': return `${W.lake} ${n}`;
      case 'sea': return `${W.sea} ${n}`;
      case 'range': return `${W.range} ${n}`;
      case 'cape': return `${W.cape} ${n}`;
      case 'object': return M('objSample');
      default: return n;
    }
  }

  function dms(deg, pos, neg) {
    const h = deg < 0 ? neg : pos;
    let s = Math.round(Math.abs(deg) * 3600);
    const d = Math.floor(s / 3600); s -= d * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    return `${d}°${String(m).padStart(2, '0')}′${String(s).padStart(2, '0')}″ ${h}`;
  }
  const latAt = y => (100 - y) / 100 * 5.4 / 60;
  const lonAt = x => lambda0() + (x - 100) / 100 * 5.4 / 60;

  function heightAt(x, y) { return D ? C.sample(D.disp, x, y) : 0; }

  // ---------- Derived data ----------
  function deriveAll() {
    const t0 = performance.now();
    const hyd = C.hydrology(S.terrain, { threshold: thresholdCells(), carve: S.hyd.carve / 100 });
    D = { hyd, disp: hyd.disp };
    deriveContours();
    deriveWater();
    deriveVeg();
    D.time = performance.now() - t0;
  }

  // Quick surface while a brush stroke is running (keeps the last hydrology).
  function deriveFast() {
    const { sea, carve, lake, F } = D.hyd;
    const disp = new Float32Array(NN);
    const t = S.terrain;
    for (let k = 0; k < NN; k++) {
      const v = t[k];
      if (v > 0) disp[k] = lake[k] && v <= F[k] ? F[k] : Math.max(0.5, v - carve[k]);
      else disp[k] = sea[k] ? Math.min(v, -0.5) : 0.5;
    }
    D.disp = disp;
    deriveContours();
  }

  function contourSettings(maxH) {
    let interval = S.con.interval === 'auto' ? 0 : +S.con.interval;
    if (!interval) {
      let best = 50, bd = 1e9;
      for (const i of [50, 40, 25, 20, 100]) {
        const n = Math.floor((maxH - 0.01) / i);
        const d = n >= 15 && n <= 20 ? Math.abs(n - 17.5) * 0.01 : Math.min(Math.abs(n - 15), Math.abs(n - 20)) + 1;
        if (d < bd) { bd = d; best = i; }
      }
      interval = best;
    }
    let every = S.con.index === 'auto' ? 0 : +S.con.index;
    if (!every) every = interval === 25 || interval === 50 ? 4 : 5;
    return { interval, every };
  }

  function deriveContours() {
    const disp = D.disp;
    let maxH = 0;
    for (let k = 0; k < NN; k++) if (disp[k] > maxH) maxH = disp[k];
    const { interval, every } = contourSettings(maxH);
    D.maxH = maxH; D.interval = interval; D.every = every;
    D.contours = [];
    let base = '', idx = '';
    for (let lvl = interval; lvl < maxH; lvl += interval) {
      const isIdx = (lvl / interval) % every === 0;
      const lines = [];
      for (const ln of C.contour(disp, lvl)) {
        if (C.polyLength(ln.pts, ln.closed) < 1.2) continue;
        const pts = C.simplify(ln.pts, 0.06, ln.closed);
        lines.push({ pts, closed: ln.closed });
        const d = C.smoothPath(pts, ln.closed);
        if (isIdx) idx += d; else base += d;
      }
      D.contours.push({ level: lvl, index: isIdx, lines });
    }
    D.contourCount = D.contours.length;
    D.basePath = base; D.indexPath = idx;
    let coast = '';
    D.coastRings = [];
    for (const ln of C.contour(disp, 0)) {
      if (C.polyLength(ln.pts, true) < 0.8) continue;
      const pts = C.simplify(ln.pts, 0.05, true);
      D.coastRings.push(pts);
      coast += C.smoothPath(pts, true);
    }
    D.coastPath = coast;
  }

  function areaPaths(f) {
    let d = '';
    for (const ln of C.contour(f, 0.5)) {
      if (C.polyLength(ln.pts, true) < 1) continue;
      d += C.smoothPath(C.simplify(ln.pts, 0.06, true), true);
    }
    return d;
  }

  function deriveWater() {
    const { lake, rivers } = D.hyd;
    D.lakePath = areaPaths(C.indicator(lake, v => v === 1, 1));
    const thr = thresholdCells();
    const pieces = new Map();
    D.riverLines = [];
    for (const r of rivers) {
      const pts = C.chaikin(r.pts, 3, false);
      D.riverLines.push(pts);
      const n = pts.length, m = r.accs.length;
      let cur = null, curW = -1;
      for (let q = 0; q < n; q++) {
        const a = r.accs[Math.min(m - 1, Math.round(q / Math.max(1, n - 1) * (m - 1)))];
        const w = Math.round(clamp(0.1 + 0.085 * Math.log2(Math.max(1, a / thr)), 0.1, 0.55) * 20) / 20;
        if (w !== curW) {
          if (cur) cur.push(pts[q]);
          if (cur && cur.length > 1) { const key = curW.toFixed(2); pieces.set(key, (pieces.get(key) || '') + C.linePath(cur, false)); }
          cur = [pts[q]]; curW = w;
        } else cur.push(pts[q]);
      }
      if (cur && cur.length > 1) { const key = curW.toFixed(2); pieces.set(key, (pieces.get(key) || '') + C.linePath(cur, false)); }
    }
    D.riverPieces = pieces;
    // Every stream gets a spring mark at its source; waterfalls on the steepest drops
    D.springs = rivers.filter(r => r.source).map(r => r.pts[0]);
    const falls = [];
    for (const r of rivers) {
      for (let q = 0; q + 2 < r.pts.length; q++) {
        if (r.accs[q] < thr * 2) continue;
        const a = r.pts[q], b = r.pts[q + 2];
        const dist = Math.hypot(b[0] - a[0], b[1] - a[1]) * 100;
        const g = (C.sample(D.disp, a[0], a[1]) - C.sample(D.disp, b[0], b[1])) / dist;
        if (g > 0.12) falls.push({ g, x: r.pts[q + 1][0], y: r.pts[q + 1][1], ang: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI });
      }
    }
    falls.sort((a, b) => b.g - a.g);
    D.falls = [];
    for (const f of falls) {
      if (D.falls.length >= 3) break;
      if (D.falls.every(o => Math.hypot(o.x - f.x, o.y - f.y) > 15)) D.falls.push(f);
    }
  }

  function deriveVeg() {
    const sea = D.hyd.sea;
    // Let land classes run a little into the sea so the coastline clip gives clean edges
    let ext = S.veg.slice();
    for (let pass = 0; pass < 2; pass++) {
      const nx = ext.slice();
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
        const k = j * N + i;
        if (!sea[k] || nx[k]) continue;
        const c = ext[k - 1] || ext[k + 1] || ext[k - N] || ext[k + N];
        if (c) nx[k] = c;
      }
      ext = nx;
    }
    for (let k = 0; k < NN; k++) if (sea[k] && !ext[k]) ext[k] = 0;
    D.vegPaths = {};
    D.vegUsed = {};
    for (const c of [1, 2, 3, 4]) {
      let cnt = 0;
      for (let k = 0; k < NN; k++) if (!sea[k] && S.veg[k] === c) cnt++;
      D.vegUsed[c] = cnt;
      D.vegPaths[c] = cnt ? areaPaths(C.indicator(ext, v => v === c, 1)) : '';
    }
  }

  // ---------- Automatic content ----------
  function autoSpots() {
    S.objects = S.objects.filter(o => !(o.kind === 'spot' && o.auto));
    const disp = D.disp, sea = D.hyd.sea;
    const R = 8, cands = [];
    for (let j = R; j < N - R; j++) for (let i = R; i < N - R; i++) {
      const k = j * N + i, v = disp[k];
      if (sea[k] || v < 0.15 * D.maxH) continue;
      let top = true;
      for (let dj = -R; dj <= R && top; dj++) for (let di = -R; di <= R; di++) {
        if ((di || dj) && disp[k + dj * N + di] > v) { top = false; break; }
      }
      if (top) cands.push([v, i, j]);
    }
    cands.sort((a, b) => b[0] - a[0]);
    const chosen = [];
    for (const c of cands) {
      if (chosen.length >= S.con.spots) break;
      if (chosen.some(o => Math.hypot(o[1] - c[1], o[2] - c[2]) < 16)) continue;
      chosen.push(c);
    }
    for (const [, i, j] of chosen) {
      S.objects.push({ id: S.nextId++, kind: 'spot', x: i * CELL, y: j * CELL, name: newName(), place: 'r', auto: true });
    }
  }

  function snapToContour(x, y, maxDist) {
    let best = null, bd = maxDist * maxDist;
    for (const c of D.contours) {
      for (const ln of c.lines) {
        const p = ln.pts, n = p.length;
        for (let i = 0; i < n; i++) {
          const dx = p[i][0] - x, dy = p[i][1] - y, d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = { c, ln, i }; }
        }
      }
    }
    if (!best) return null;
    const p = best.ln.pts, n = p.length, i = best.i;
    const a = p[best.ln.closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const b = p[best.ln.closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    // Project onto the segment a-b for a point exactly on the line
    let px = p[i][0], py = p[i][1];
    const sx = b[0] - a[0], sy = b[1] - a[1], L2 = sx * sx + sy * sy;
    if (L2 > 0) {
      const tt = clamp(((x - a[0]) * sx + (y - a[1]) * sy) / L2, 0, 1);
      px = a[0] + tt * sx; py = a[1] + tt * sy;
    }
    let ang = Math.atan2(sy, sx) * 180 / Math.PI;
    const g = C.gradient(D.disp, px, py);
    const r = ang * Math.PI / 180;
    if (Math.sin(r) * g[0] - Math.cos(r) * g[1] < 0) ang += 180;
    if (ang > 180) ang -= 360;
    return { x: px, y: py, level: best.c.level, ang };
  }

  function autoContourNumbers() {
    S.objects = S.objects.filter(o => o.kind !== 'clabel');
    const cands = [];
    const isRiver = D.hyd.isRiver, lake = D.hyd.lake;
    const spots = S.objects.filter(o => o.kind === 'spot');
    const busy = pointIndex(3);
    for (const o of S.objects) {
      if (o.kind === 'block' || o.kind === 'symbol' || o.kind === 'label') busy.add(o.x, o.y);
      if (o.kind === 'line' || o.kind === 'area') for (const p of C.sampleSmooth(o.pts, o.kind === 'area', 1.5)) busy.add(p[0], p[1]);
    }
    for (const c of D.contours) {
      for (const ln of c.lines) {
        const p = ln.pts;
        const dense = C.sampleSmooth(p, ln.closed, 0.5);
        const n = dense.length;
        if (n < 30) continue;
        for (let i = 6; i < n - 6; i += 8) {
          const [x, y] = dense[i];
          if (x < 8 || y < 8 || x > MS - 8 || y > MS - 8) continue;
          const a = dense[i - 5], b = dense[i + 5];
          const v1 = [x - a[0], y - a[1]], v2 = [b[0] - x, b[1] - y];
          const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1);
          if (cos < 0.93) continue;
          const g = C.gradient(D.disp, x, y);
          const spacing = D.interval / (Math.hypot(g[0], g[1]) || 1e-6);
          if (spacing < 2.2) continue;
          const ci = Math.round(x / CELL), cj = Math.round(y / CELL);
          let near = false;
          for (let dj = -3; dj <= 3 && !near; dj++) for (let di = -3; di <= 3; di++) {
            const k = (cj + dj) * N + ci + di;
            if (isRiver[k] || lake[k]) { near = true; break; }
          }
          if (near || spots.some(s => Math.hypot(s.x - x, s.y - y) < 5) || busy.near(x, y, 3)) continue;
          cands.push({ x, y, w: c.index ? 1.25 : 1 });
        }
      }
    }
    if (!cands.length) return;
    const minD = new Float64Array(cands.length).fill(1e9);
    // Start near the middle of the island, then always take the candidate farthest from the rest
    let first = 0, fd = 1e9;
    cands.forEach((c, i) => { const d = Math.hypot(c.x - 100, c.y - 100) / c.w; if (d < fd) { fd = d; first = i; } });
    const chosen = [first];
    const upd = ci => { const c = cands[ci]; for (let i = 0; i < cands.length; i++) minD[i] = Math.min(minD[i], Math.hypot(cands[i].x - c.x, cands[i].y - c.y)); };
    upd(first);
    while (chosen.length < S.con.numbers) {
      let bi = -1, bv = 0;
      for (let i = 0; i < cands.length; i++) { const v = minD[i] * cands[i].w; if (v > bv) { bv = v; bi = i; } }
      if (bi < 0 || minD[bi] < 4) break;
      chosen.push(bi); upd(bi);
    }
    for (const ci of chosen) {
      const s = snapToContour(cands[ci].x, cands[ci].y, 2);
      if (s) S.objects.push({ id: S.nextId++, kind: 'clabel', x: s.x, y: s.y });
    }
  }

  function offsetLine(pts, d) {
    const n = pts.length, out = [];
    let sum = 0;
    const normals = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1;
      sum += tx / L;
      return [ty / L, -tx / L];
    });
    // pick the side that is "above" on the page
    let ny = 0; normals.forEach(v => { ny += v[1]; });
    const s = ny < 0 ? 1 : -1;
    for (let i = 0; i < n; i++) out.push([pts[i][0] + normals[i][0] * d * s, pts[i][1] + normals[i][1] * d * s]);
    return out;
  }

  function autoNames() {
    S.objects = S.objects.filter(o => !(o.kind === 'label' && o.auto && o.grp !== 'settle'));
    const { sea, lake, acc, rec, isRiver } = D.hyd;
    const W = C.WORDS;
    const add = (style, text, x, y, extra) => S.objects.push({ id: S.nextId++, kind: 'label', style, text, x, y, rot: 0, auto: true, ...extra });
    const crowded = (x, y, r) => S.objects.some(o => (o.kind === 'label' || o.kind === 'spot') && Math.hypot(o.x - x, o.y - y) < r);

    // Sea: the place where the whole (horizontal) label stays farthest from land
    const land = new Uint8Array(NN);
    for (let k = 0; k < NN; k++) land[k] = sea[k] ? 0 : 1;
    const dl = C.distanceFrom(land);
    const seaName = `${W.sea} ${newName()}`;
    const half = (seaName.length * (STYLES.sea.size * 0.62 + STYLES.sea.spacing)) / 2;
    const margin = Math.ceil((half + 3) / CELL);
    let bk = -1, bv = 0;
    const hc = Math.ceil(half / CELL);
    if (margin < N / 2) {
      for (let j = 10; j < N - 10; j++) for (let i = margin; i < N - margin; i++) {
        let v = 1e9;
        for (let s = -1; s <= 1; s += 0.25) v = Math.min(v, dl[j * N + i + Math.round(s * hc)]);
        if (v > bv) { bv = v; bk = j * N + i; }
      }
    }
    if (bk >= 0 && bv > 2) add('sea', seaName, (bk % N) * CELL, Math.floor(bk / N) * CELL);

    // Rivers: main stems of the biggest mouths
    const mouthCells = [];
    for (let k = 0; k < NN; k++) if (isRiver[k] && rec[k] >= 0 && sea[rec[k]]) mouthCells.push(k);
    mouthCells.sort((a, b) => acc[b] - acc[a]);
    const ups = new Map();
    for (let k = 0; k < NN; k++) if (isRiver[k] && rec[k] >= 0) { const r = rec[k]; if (!ups.has(r)) ups.set(r, []); ups.get(r).push(k); }
    let named = 0;
    for (const m of mouthCells) {
      if (named >= 3) break;
      const stem = [m];
      let c = m;
      for (;;) {
        const u = ups.get(c);
        if (!u || !u.length) break;
        let best = u[0];
        for (const x of u) if (acc[x] > acc[best]) best = x;
        stem.push(best); c = best;
      }
      if (stem.length < 30) continue;
      let pts = stem.map(k => [(k % N) * CELL, Math.floor(k / N) * CELL]).reverse();
      const name = `${W.river} ${newName()}`;
      const textLen = name.length * STYLES.river.size * 0.55;
      const total = C.polyLength(pts, false);
      const want = Math.min(total * 0.8, Math.max(textLen * 1.7, 22));
      // window around the middle of the stem
      let s0 = (total - want) / 2, acc0 = 0;
      const win = [];
      for (let i = 1; i < pts.length; i++) {
        const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (acc0 + seg >= s0 && acc0 <= s0 + want) win.push(pts[i]);
        acc0 += seg;
      }
      if (win.length < 4) continue;
      let path = C.chaikin(win.filter((_, i) => i % 3 === 0 || i === win.length - 1), 4, false);
      path = offsetLine(path, 1.7);
      if (path[path.length - 1][0] < path[0][0]) path.reverse();
      path = C.simplify(path, 0.05, false).map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]);
      const mid = path[Math.floor(path.length / 2)];
      add('river', name, mid[0], mid[1], { path });
      named++;
    }

    // Lakes
    const seen = new Uint8Array(NN);
    for (let k = 0; k < NN; k++) {
      if (!lake[k] || seen[k]) continue;
      const st = [k]; seen[k] = 1;
      let sx = 0, sy = 0, n = 0, maxY = 0;
      while (st.length) {
        const c = st.pop(); n++;
        const ci = c % N, cj = (c - ci) / N;
        sx += ci; sy += cj; maxY = Math.max(maxY, cj);
        for (const d of [1, -1, N, -N]) { const q = c + d; if (lake[q] && !seen[q]) { seen[q] = 1; st.push(q); } }
      }
      if (n < 12) continue;
      const cx = sx / n * CELL, cy = sy / n * CELL;
      const below = n > 120 ? cy : maxY * CELL + 2.6;
      if (!crowded(cx, below, 10)) add('lake', `${W.lake} ${newName()}`, cx, below);
    }

    // Bays and capes from the share of land around coastal points
    const SAT = new Float64Array((N + 1) * (N + 1));
    for (let j = 0; j < N; j++) {
      let row = 0;
      for (let i = 0; i < N; i++) { row += land[j * N + i]; SAT[(j + 1) * (N + 1) + i + 1] = SAT[j * (N + 1) + i + 1] + row; }
    }
    const R = 16;
    const frac = (i, j) => {
      const i0 = Math.max(0, i - R), j0 = Math.max(0, j - R), i1 = Math.min(N, i + R + 1), j1 = Math.min(N, j + R + 1);
      const s = SAT[j1 * (N + 1) + i1] - SAT[j0 * (N + 1) + i1] - SAT[j1 * (N + 1) + i0] + SAT[j0 * (N + 1) + i0];
      return s / ((i1 - i0) * (j1 - j0));
    };
    const ds = C.distanceFrom(sea);
    const bays = [], capes = [];
    for (let j = R; j < N - R; j += 2) for (let i = R; i < N - R; i += 2) {
      const k = j * N + i;
      if (sea[k] && dl[k] >= 3 && dl[k] <= 7) { const f = frac(i, j); if (f > 0.55) bays.push([f, i, j]); }
      if (!sea[k] && ds[k] <= 1.5) { const f = frac(i, j); if (f < 0.3) capes.push([1 - f, i, j]); }
    }
    const pick = (list, count, sep) => {
      list.sort((a, b) => b[0] - a[0]);
      const out = [];
      for (const c of list) { if (out.length >= count) break; if (out.every(o => Math.hypot(o[1] - c[1], o[2] - c[2]) > sep)) out.push(c); }
      return out;
    };
    for (const [, i, j] of pick(bays, 2, 45)) if (!crowded(i * CELL, j * CELL, 10)) add('lake', `${W.bay} ${newName()}`, i * CELL, j * CELL);
    let cxm = 0, cym = 0, cn = 0;
    for (let k = 0; k < NN; k++) if (land[k]) { cxm += k % N; cym += Math.floor(k / N); cn++; }
    cxm = cxm / cn * CELL; cym = cym / cn * CELL;
    for (const [, i, j] of pick(capes, 2, 50)) {
      const x = i * CELL, y = j * CELL;
      const dx = x - cxm, dy = y - cym, L = Math.hypot(dx, dy) || 1;
      if (!crowded(x + dx / L * 5, y + dy / L * 4, 10)) add('cape', `${W.cape} ${newName()}`, x + dx / L * 5, y + dy / L * 4);
    }

    // Mountain range between the two highest spot heights
    const spots = S.objects.filter(o => o.kind === 'spot').map(s => ({ s, h: heightAt(s.x, s.y) })).sort((a, b) => b.h - a.h);
    if (spots.length >= 2) {
      const a = spots[0].s, b = spots.find(o => Math.hypot(o.s.x - a.x, o.s.y - a.y) > 15 && Math.hypot(o.s.x - a.x, o.s.y - a.y) < 70);
      if (b) {
        let ang = Math.atan2(b.s.y - a.y, b.s.x - a.x) * 180 / Math.PI;
        if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
        const mx = (a.x + b.s.x) / 2, my = (a.y + b.s.y) / 2;
        const r = (ang + 90) * Math.PI / 180;
        add('range', `${W.range} ${newName()}`, mx + Math.cos(r) * 3, my + Math.sin(r) * 3, { rot: Math.round(ang) });
      }
    }
  }

  // ---------- Settlements and roads ----------

  // Points index for "is anything within r mm?" checks.
  function pointIndex(cell = 2) {
    const m = new Map();
    const key = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
    return {
      add(x, y) { const k = key(x, y); if (!m.has(k)) m.set(k, []); m.get(k).push([x, y]); },
      near(x, y, r) {
        const c0 = Math.floor((x - r) / cell), c1 = Math.floor((x + r) / cell);
        const r0 = Math.floor((y - r) / cell), r1 = Math.floor((y + r) / cell);
        for (let a = c0; a <= c1; a++) for (let b = r0; b <= r1; b++) {
          const l = m.get(`${a},${b}`);
          if (l) for (const p of l) if (Math.hypot(p[0] - x, p[1] - y) < r) return true;
        }
        return false;
      },
    };
  }

  function convexHull(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (p.length < 3) return p;
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }

  function autoSettlements() {
    S.objects = S.objects.filter(o => o.grp !== 'settle');
    const count = S.gen.towns;
    if (!count) return;
    const { sea, lake, isRiver } = D.hyd;
    const disp = D.disp;
    const rnd = C.rng32((S.gen.seed * 31 + 7) >>> 0);
    const objs = [];
    const add = o => { o.id = S.nextId++; o.auto = true; o.grp = 'settle'; objs.push(o); S.objects.push(o); return o; };
    const kAt = (x, y) => clamp(Math.round(y / CELL), 0, N - 1) * N + clamp(Math.round(x / CELL), 0, N - 1);
    const isLand = k => !sea[k] && !lake[k];

    // Terrain measures: slope (m/m), local flatness, distance to sea and rivers, shelter
    const slope = new Float32Array(NN);
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i;
      slope[k] = Math.hypot(disp[k + 1] - disp[k - 1], disp[k + N] - disp[k - N]) / (2 * CELL * 100);
    }
    const SAT = (arr, R) => {
      const T = new Float64Array((N + 1) * (N + 1));
      for (let j = 0; j < N; j++) { let row = 0; for (let i = 0; i < N; i++) { row += arr[j * N + i]; T[(j + 1) * (N + 1) + i + 1] = T[j * (N + 1) + i + 1] + row; } }
      return (i, j) => {
        const i0 = Math.max(0, i - R), j0 = Math.max(0, j - R), i1 = Math.min(N, i + R + 1), j1 = Math.min(N, j + R + 1);
        return (T[j1 * (N + 1) + i1] - T[j0 * (N + 1) + i1] - T[j1 * (N + 1) + i0] + T[j0 * (N + 1) + i0]) / ((i1 - i0) * (j1 - j0));
      };
    };
    const flatAt = SAT(slope, 4);
    const landArr = new Uint8Array(NN);
    for (let k = 0; k < NN; k++) landArr[k] = sea[k] ? 0 : 1;
    const shelterAt = SAT(landArr, 16);
    const dSea = C.distanceFrom(sea);
    const dRiver = C.distanceFrom(isRiver);

    // Candidate sites
    const cands = [];
    for (let j = 14; j < N - 14; j += 2) for (let i = 14; i < N - 14; i += 2) {
      const k = j * N + i;
      if (!isLand(k) || isRiver[k] || dRiver[k] < 1.5) continue;
      const flat = flatAt(i, j);
      if (flat > 0.13 || disp[k] > 220) continue;
      const shelter = shelterAt(i, j);
      const s = -flat * 14 - disp[k] / 220 + (dRiver[k] < 8 ? 0.5 : 0) + shelter * 0.8 + rnd() * 0.25;
      cands.push({ i, j, k, s, coast: dSea[k], shelter, x: i * CELL, y: j * CELL });
    }
    if (!cands.length) return;
    // The main town is a harbour in a sheltered spot on the coast
    const coastal = cands.filter(c => c.coast >= 1.5 && c.coast <= 4);
    const townSite = (coastal.length ? coastal : cands)
      .map(c => ({ c, v: c.s + c.shelter * 1.4 + (dRiver[c.k] < 7 ? 0.4 : 0) }))
      .sort((a, b) => b.v - a.v)[0].c;
    // Roads. The network starts at the town; each further settlement is routed to the
    // nearest point of the network built so far and its road end is snapped exactly onto it,
    // so every settlement on the map is connected. Sites that cannot be reached are skipped.
    const blocked = new Uint8Array(NN);
    for (let k = 0; k < NN; k++) if (!isLand(k)) blocked[k] = 1;
    const bank = new Uint8Array(NN);
    for (let k = 0; k < NN; k++) if (dRiver[k] > 0 && dRiver[k] <= 1.5) bank[k] = 1;
    const net = new Uint8Array(NN);      // nodes on or next to a road: goals for later routes
    const cheap = new Uint8Array(NN);    // roads are cheap to follow (used by footpaths)
    const mainNet = new Uint8Array(NN);  // nodes along main roads
    const netPts = [];                   // exact points on the road curves, for snapping
    const roadLines = [];
    const markNet = (path, main) => {
      for (const k of path) {
        const ci = k % N, cj = (k - ci) / N;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const q = (cj + dj) * N + ci + di;
          net[q] = 1; cheap[q] = 1;
          if (main) mainNet[q] = 1;
        }
      }
    };
    const nearestNet = (x, y) => {
      let best = null, bd = 1e9;
      for (const p of netPts) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = p; } }
      return best;
    };
    // Turn a routed path (from a place to the network) into a line that ends exactly on the network
    const pathToLine = (path, type, fromXY, snapEnd = true) => {
      let pts = path.map(k => [(k % N) * CELL, Math.floor(k / N) * CELL]);
      if (fromXY) pts[0] = fromXY.slice();
      if (pts.length < 2 && !snapEnd) return null;
      const end = snapEnd ? nearestNet(pts[pts.length - 1][0], pts[pts.length - 1][1]) : null;
      pts = C.simplify(pts, 0.35, false);
      if (end) {
        const last = pts[pts.length - 1];
        if (Math.hypot(end[0] - last[0], end[1] - last[1]) < 0.4 && pts.length > 1) pts[pts.length - 1] = end.slice();
        else pts.push(end.slice());
      }
      pts = pts.map(p => [+p[0].toFixed(2), +p[1].toFixed(2)]);
      if (pts.length < 2 || C.polyLength(pts, false) < 0.3) return null;
      return add({ kind: 'line', type, pts, smooth: true });
    };
    // A routed road with tunnels becomes road pieces joined by straight tunnel lines
    const cellXY = k => [(k % N) * CELL, Math.floor(k / N) * CELL];
    const roadFromPath = (path, type, fromXY) => {
      const pieces = [[path[0]]], tunnels = [];
      for (let q = 1; q < path.length; q++) {
        const a = path[q - 1], b = path[q];
        const jump = Math.max(Math.abs((a % N) - (b % N)), Math.abs(Math.floor(a / N) - Math.floor(b / N))) > 1;
        if (jump) { tunnels.push([a, b]); pieces.push([b]); } else pieces[pieces.length - 1].push(b);
      }
      const made = [];
      pieces.forEach((pc, idx) => {
        const o = pathToLine(pc, type, idx === 0 ? fromXY : null, idx === pieces.length - 1);
        if (o) made.push(o);
      });
      for (const [a, b] of tunnels) {
        const A = cellXY(a), B = cellXY(b);
        made.push(add({ kind: 'line', type: 'tunnel', pts: [A, B].map(p => [+p[0].toFixed(2), +p[1].toFixed(2)]), smooth: false }));
      }
      return made;
    };
    const addToNet = (o, path, main) => {
      if (o) for (const p of C.sampleSmooth(o.pts, false, 0.3)) netPts.push(p);
      markNet(path, main);
    };

    const town = { ...townSite, town: true };
    const sites = [town];
    netPts.push([town.x, town.y]);
    markNet([town.k], true);
    const routeOpts = { h: disp, blocked, river: isRiver, bank, maxGrade: 0.08, riverCost: 8, tunnel: 16 };
    const pool = cands.slice();
    let mainRoads = 0;
    while (sites.length < count) {
      // good ground, spread over the island
      let best = -1, bv = -1e9;
      pool.forEach((c, idx) => {
        const dmin = Math.min(...sites.map(s => Math.hypot(s.i - c.i, s.j - c.j)));
        if (dmin < 45) return;
        const v = c.s + 0.02 * Math.min(dmin, 110);
        if (v > bv) { bv = v; best = idx; }
      });
      if (best < 0) break;
      const c = pool.splice(best, 1)[0];
      const path = C.route(c.k, net, routeOpts);
      if (!path) continue; // not reachable over land: try another site
      const end = path[path.length - 1];
      const main = mainNet[end] === 1 && mainRoads < 2;
      const made = roadFromPath(path, main ? 'road1' : 'road2', [c.x, c.y]);
      if (main) mainRoads++;
      made.forEach(o => addToNet(o, [], main));
      markNet(path, main);
      for (const o of made) if (o.type !== 'tunnel') roadLines.push(o);
      sites.push({ ...c, town: false });
    }
    const live = sites;

    // Street samples for spacing checks
    const roadIdx = pointIndex(2);
    const roadSamples = [], sampleLines = [];
    const addSamples = o => {
      const pts = o.smooth ? C.sampleSmooth(o.pts, false, 0.5) : densify(o.pts);
      sampleLines.push(pts);
      for (const p of pts) { roadIdx.add(p[0], p[1]); roadSamples.push(p); }
    };
    function densify(pts) {
      const out = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5));
        for (let s = 1; s <= n; s++) out.push([a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n]);
      }
      return out;
    }
    roadLines.forEach(addSamples);
    const bIdx = pointIndex(2);
    const okGround = (x, y, maxSlope = 0.2) => {
      if (x < 3 || y < 3 || x > MS - 3 || y > MS - 3) return false;
      const k = kAt(x, y);
      if (!isLand(k) || dRiver[k] < 1.6 || dSea[k] < 1 || slope[k] > maxSlope) return false;
      return true;
    };
    const straightOk = (x0, y0, x1, y1) => {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.4);
      for (let s = 0; s <= n; s++) {
        const x = x0 + (x1 - x0) * s / n, y = y0 + (y1 - y0) * s / n;
        const k = kAt(x, y);
        if (!okGround(x, y, 0.16) || isRiver[k]) return false;
      }
      return true;
    };
    const dirAt = (x, y) => {
      // direction of the nearest street sample
      let bl = null, bi = -1, bd = 1e9;
      for (const l of sampleLines) l.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; bi = i; bl = l; } });
      if (!bl || bl.length < 2) return [1, 0];
      const a = bl[Math.max(0, bi - 3)], b = bl[Math.min(bl.length - 1, bi + 3)];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    };

    for (const st of live) {
      const R = st.town ? 8 : 4;
      const name = newName();
      // Streets: extra cross streets for the town, a through street for dead-end villages
      const [dx, dy] = dirAt(st.x, st.y);
      const extra = [];
      if (st.town) {
        for (const off of [-4, -1.5, 1.5, 4]) {
          for (const side of [-1, 1]) {
            const L = 2.5 + rnd() * 2.5;
            let x0 = st.x + dx * off, y0 = st.y + dy * off;
            let bd = 1e9;
            for (const p of roadSamples) { const d = Math.hypot(p[0] - x0, p[1] - y0); if (d < bd) { bd = d; x0 = p[0]; y0 = p[1]; } }
            const x1 = x0 - dy * side * L, y1 = y0 + dx * side * L;
            if (rnd() < 0.8 && straightOk(x0, y0, x1, y1) && !extra.some(e => Math.hypot(e[0][0] - x0, e[0][1] - y0) < 1 && Math.sign((e[1][0] - e[0][0]) * -dy + (e[1][1] - e[0][1]) * dx) === side)) extra.push([[x0, y0], [x1, y1]]);
          }
        }
      } else {
        const L = R * 0.9;
        const x1 = st.x - dx * L, y1 = st.y - dy * L;
        if (!roadIdx.near(x1, y1, 1.2) && straightOk(st.x, st.y, x1, y1)) extra.push([[st.x, st.y], [x1, y1]]);
      }
      for (const seg of extra) {
        const o = add({ kind: 'line', type: 'road2', pts: seg.map(p => [+p[0].toFixed(2), +p[1].toFixed(2)]), smooth: false });
        addSamples(o);
      }
      // Buildings along the streets
      const houses = [];
      const step = st.town ? 1.25 : 1.6;
      let lastPlaced = null;
      for (const line of sampleLines) {
      lastPlaced = null;
      for (let n = 0; n < line.length; n++) {
        const p = line[n];
        if (Math.hypot(p[0] - st.x, p[1] - st.y) >= R) continue;
        if (lastPlaced && Math.hypot(p[0] - lastPlaced[0], p[1] - lastPlaced[1]) < step) continue;
        lastPlaced = p;
        const q = line[Math.min(line.length - 1, n + 1)], q0 = line[Math.max(0, n - 1)];
        let tx = q[0] - q0[0], ty = q[1] - q0[1];
        const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        const ang = Math.atan2(ty, tx) * 180 / Math.PI;
        const near = Math.hypot(p[0] - st.x, p[1] - st.y) / R;
        for (const side of [-1, 1]) {
          for (const row of st.town && near < 0.8 ? [1, 2] : [1]) {
            if (rnd() < (row === 1 ? 0.12 : 0.35)) continue;
            const off = row === 1 ? 1.05 : 2.35;
            const x = p[0] - ty * side * off, y = p[1] + tx * side * off;
            if (!okGround(x, y) || bIdx.near(x, y, 1.05) || roadIdx.near(x, y, 0.7)) continue;
            const big = st.town && near < 0.35;
            const w = +((big ? 1.15 : 0.8) + rnd() * 0.4).toFixed(2), h = +((big ? 0.8 : 0.55) + rnd() * 0.25).toFixed(2);
            bIdx.add(x, y);
            houses.push(add({ kind: 'block', x, y, w, h, rot: Math.round(ang) }));
          }
        }
      }
      }
      // Built-up area around the town
      if (st.town && houses.length >= 6) {
        const corners = [];
        for (const b of houses) {
          const r = b.rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
          for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) corners.push([b.x + (u * b.w / 2) * c - (v * b.h / 2) * s, b.y + (u * b.w / 2) * s + (v * b.h / 2) * c]);
        }
        const hull = convexHull(corners);
        const cx = hull.reduce((a, p) => a + p[0], 0) / hull.length, cy = hull.reduce((a, p) => a + p[1], 0) / hull.length;
        const pts = hull.map(p => { const L = Math.hypot(p[0] - cx, p[1] - cy) || 1; return [+(p[0] + (p[0] - cx) / L * 0.5).toFixed(2), +(p[1] + (p[1] - cy) / L * 0.5).toFixed(2)]; });
        add({ kind: 'area', type: 'builtup', pts, smooth: false });
      }
      // Church or chapel on a free spot near the centre
      if (st.town || rnd() < 0.75) {
        for (let r = 1.2; r < R; r += 0.6) {
          let done = false;
          for (let a = 0; a < 8 && !done; a++) {
            const x = st.x + Math.cos(a * Math.PI / 4) * r, y = st.y + Math.sin(a * Math.PI / 4) * r;
            if (okGround(x, y) && !bIdx.near(x, y, 1.6) && !roadIdx.near(x, y, 1.3)) {
              add({ kind: 'symbol', type: st.town ? 'church' : 'chapel', x, y });
              bIdx.add(x, y); done = true;
            }
          }
          if (done) break;
        }
      }
      // Harbour: a pier from the nearest shore and the anchor beside it
      if (st.town) {
        // every direction that reaches the sea, nearest first; the pier must end in open water
        const dirs = [];
        for (let a = 0; a < 48; a++) {
          const ux = Math.cos(a * Math.PI / 24), uy = Math.sin(a * Math.PI / 24);
          for (let r = 0.5; r < 20; r += 0.25) {
            if (sea[kAt(st.x + ux * r, st.y + uy * r)]) { dirs.push({ r, ux, uy }); break; }
          }
        }
        dirs.sort((a, b) => a.r - b.r);
        const openWater = (x, y) => sea[kAt(x, y)] && dSea[kAt(x, y)] === 0;
        const best = dirs.find(d => {
          const ex = st.x + d.ux * (d.r + 2.2), ey = st.y + d.uy * (d.r + 2.2);
          return openWater(ex, ey) && openWater(st.x + d.ux * (d.r + 1.1), st.y + d.uy * (d.r + 1.1));
        }) || dirs[0];
        if (best) {
          const sx = st.x + best.ux * best.r, sy = st.y + best.uy * best.r;
          const ex = sx + best.ux * 2.2, ey = sy + best.uy * 2.2;
          {
            add({ kind: 'line', type: 'pier', pts: [[+(sx - best.ux * 0.3).toFixed(2), +(sy - best.uy * 0.3).toFixed(2)], [+ex.toFixed(2), +ey.toFixed(2)]], smooth: false });
            const px = sx + best.ux * 1.4 - best.uy * 1.9, py = sy + best.uy * 1.4 + best.ux * 1.9;
            const qx = sx + best.ux * 1.4 + best.uy * 1.9, qy = sy + best.uy * 1.4 - best.ux * 1.9;
            const [ax, ay] = sea[kAt(px, py)] ? [px, py] : sea[kAt(qx, qy)] ? [qx, qy] : [ex + best.ux * 1.6, ey + best.uy * 1.6];
            add({ kind: 'symbol', type: 'port', x: ax, y: ay });
          }
        }
      }
      // Name beside the settlement, where it does not hit other names
      const extent = houses.reduce((m, b) => Math.max(m, Math.hypot(b.x - st.x, b.y - st.y)), 1.5) + 2.4;
      const style = st.town ? 'town' : 'village';
      const tw = name.length * STYLES[style].size * 0.58;
      const tries = [[0, -1], [0, 1], [1, 0], [-1, 0], [0.8, -0.8], [-0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]];
      let pos = null;
      for (const [ux, uy] of tries) {
        const x = st.x + ux * (extent + tw / 2 * Math.abs(ux)), y = st.y + uy * extent;
        if (x - tw / 2 < 3 || x + tw / 2 > MS - 3 || y < 4 || y > MS - 3) continue;
        if (S.objects.some(o => (o.kind === 'label' || o.kind === 'spot') && Math.hypot(o.x - x, o.y - y) < 7)) continue;
        let clash = false;
        for (let s = -0.5; s <= 0.5 && !clash; s += 0.25) if (bIdx.near(x + s * tw, y, 1.2)) clash = true;
        if (!clash) { pos = [x, y]; break; }
      }
      if (!pos) pos = [st.x, st.y - extent];
      add({ kind: 'label', style, text: name, x: pos[0], y: pos[1], rot: 0 });
      st.name = name;
    }

    // Trails and paths start from places and end on the road network (or at a given node)
    const trail = (fromK, goal, type) => {
      const path = C.route(fromK, goal, { h: disp, blocked, river: isRiver, maxGrade: 0.25, riverCost: 3 });
      if (!path || path.length < 2) return null;
      return pathToLine(path, type, null, goal === net);
    };
    const maxH = D.maxH || 1;
    const nearestSettlement = (x, y, not) => live.filter(s => s !== not).reduce((m, s) => (!m || Math.hypot(s.x - x, s.y - y) < Math.hypot(m.x - x, m.y - y) ? s : m), null);

    // Lighthouses on the most exposed capes; the one near the harbour has a blue coastal trail
    const capes = [];
    for (let j = 10; j < N - 10; j += 2) for (let i = 10; i < N - 10; i += 2) {
      const k = j * N + i;
      if (sea[k] || dSea[k] > 1.5) continue;
      capes.push({ i, j, k, v: 1 - shelterAt(i, j), d: Math.hypot(i - town.i, j - town.j) });
    }
    const nearCape = capes.filter(c => c.d > 18 && c.d < 70).sort((a, b) => (b.v - b.d / 400) - (a.v - a.d / 400))[0];
    const lights = [];
    if (nearCape && nearCape.v > 0.55) {
      lights.push(nearCape);
      add({ kind: 'symbol', type: 'lighthouse', x: nearCape.i * CELL, y: nearCape.j * CELL });
      trail(nearCape.k, net, 'trail_blue');
    }
    const farCape = capes.filter(c => c.v > 0.62 && lights.every(l => Math.hypot(l.i - c.i, l.j - c.j) > 60)).sort((a, b) => b.v - a.v)[0];
    if (farCape) add({ kind: 'symbol', type: 'lighthouse', x: farCape.i * CELL, y: farCape.j * CELL });

    // Red trail over the two highest summits: lookout tower on the top one, viewpoint on the other
    const peaks = S.objects.filter(o => o.kind === 'spot').sort((a, b) => heightAt(b.x, b.y) - heightAt(a.x, a.y));
    const usedPeaks = new Set();
    if (peaks.length) {
      const p1 = peaks[0];
      usedPeaks.add(p1);
      add({ kind: 'symbol', type: 'tower', x: p1.x - 2, y: p1.y + 0.3 });
      const A = nearestSettlement(p1.x, p1.y);
      if (A) trail(A.k, kAt(p1.x, p1.y), 'trail_red');
      const p2 = peaks.slice(1).find(p => Math.hypot(p.x - p1.x, p.y - p1.y) > 12 && Math.hypot(p.x - p1.x, p.y - p1.y) < 70);
      if (p2) {
        usedPeaks.add(p2);
        trail(kAt(p1.x, p1.y), kAt(p2.x, p2.y), 'trail_red');
        const B = nearestSettlement(p2.x, p2.y, A);
        if (B) trail(kAt(p2.x, p2.y), B.k, 'trail_red');
        add({ kind: 'symbol', type: 'viewpoint', x: p2.x - 2, y: p2.y + 0.4 });
      }
    }
    // A castle (or castle ruin) on a lower hill not far from a settlement, reached by a path
    const castleHill = peaks
      .filter(p => !usedPeaks.has(p) && heightAt(p.x, p.y) > 120 && heightAt(p.x, p.y) < 0.8 * maxH)
      .map(p => { const st = nearestSettlement(p.x, p.y); return { p, d: st ? Math.hypot(st.x - p.x, st.y - p.y) : 1e9 }; })
      .filter(o => o.d > 10 && o.d < 60)
      .sort((a, b) => a.d - b.d)[0];
    if (castleHill) {
      const { p } = castleHill;
      add({ kind: 'symbol', type: live.length > 2 && rnd() < 0.5 ? 'ruin' : 'castle', x: p.x - 1.9, y: p.y + 0.2 });
      trail(kAt(p.x, p.y), net, 'path');
    }
    // Filling station beside the main road at the edge of the town
    const mainLine = roadLines.find(o => o.type === 'road1') || roadLines[0];
    if (mainLine) {
      const sm = C.sampleSmooth(mainLine.pts, false, 0.5);
      for (let q = 1; q < sm.length - 1; q++) {
        const d = Math.hypot(sm[q][0] - town.x, sm[q][1] - town.y);
        if (d < 9 || d > 15) continue;
        const tx = sm[q + 1][0] - sm[q - 1][0], ty = sm[q + 1][1] - sm[q - 1][1], L = Math.hypot(tx, ty) || 1;
        const x = sm[q][0] - ty / L * 1.7, y = sm[q][1] + tx / L * 1.7;
        if (okGround(x, y) && !bIdx.near(x, y, 1.5) && !roadIdx.near(x, y, 1)) { add({ kind: 'symbol', type: 'gas', x, y }); break; }
      }
    }
    // Caves on steep mountain slopes away from roads
    const caveC = [];
    for (let j = 12; j < N - 12; j += 2) for (let i = 12; i < N - 12; i += 2) {
      const k = j * N + i;
      if (!isLand(k) || slope[k] < 0.3 || disp[k] < 0.15 * maxH || disp[k] > 0.8 * maxH) continue;
      if (roadIdx.near(i * CELL, j * CELL, 4) || isRiver[k]) continue;
      caveC.push({ i, j, v: slope[k] + rnd() * 0.2 });
    }
    caveC.sort((a, b) => b.v - a.v);
    const caves = [];
    for (const c of caveC) {
      if (caves.length >= 2) break;
      if (caves.every(o => Math.hypot(o.i - c.i, o.j - c.j) > 40) && S.objects.every(o => o.kind !== 'spot' || Math.hypot(o.x - c.i * CELL, o.y - c.j * CELL) > 4)) caves.push(c);
    }
    for (const c of caves) add({ kind: 'symbol', type: 'cave', x: c.i * CELL, y: c.j * CELL });
    // Campsite on the coast near a settlement, close to a road
    let camp = null;
    for (let j = 12; j < N - 12; j += 2) for (let i = 12; i < N - 12; i += 2) {
      const k = j * N + i, x = i * CELL, y = j * CELL;
      if (!isLand(k) || dSea[k] < 2 || dSea[k] > 5 || flatAt(i, j) > 0.08 || !okGround(x, y)) continue;
      const st = nearestSettlement(x, y);
      if (!st) continue;
      const d = Math.hypot(st.x - x, st.y - y);
      if (d < 7 || d > 22 || bIdx.near(x, y, 3) || !roadIdx.near(x, y, 6) || roadIdx.near(x, y, 1.2)) continue;
      const v = (S.veg[k] === 2 ? 0.5 : 0) - d / 40 + rnd() * 0.2;
      if (!camp || v > camp.v) camp = { x, y, v };
    }
    if (camp) add({ kind: 'symbol', type: 'camp', x: camp.x, y: camp.y });
  }

  function snapAllClabels() {
    for (const o of S.objects) {
      if (o.kind !== 'clabel') continue;
      const s = snapToContour(o.x, o.y, 4);
      o.snap = s;
      if (s) { o.x = s.x; o.y = s.y; }
    }
  }

  // ---------- Generation ----------
  function generate(keepManual = true) {
    S.terrain = C.generate({
      seed: S.gen.seed, shape: S.gen.shape, maxH: S.gen.maxH, land: S.gen.land / 100, coast: S.gen.coast / 100,
      rugged: S.gen.rugged / 100, lowland: S.gen.lowland, lakes: S.gen.lakes,
    });
    S.veg = new Uint8Array(NN);
    deriveAll();
    S.veg = C.vegetation(S.terrain, D.hyd, S.gen.seed);
    deriveVeg();
    S.objects = keepManual ? S.objects.filter(o => !o.auto && o.kind !== 'clabel') : [];
    autoSpots();
    autoSettlements();
    autoContourNumbers();
    autoNames();
    if (!S.sheet.name) S.sheet.name = newName();
  }

  // ---------- Undo ----------
  function snapshot() {
    return { terrain: S.terrain.slice(), veg: S.veg.slice(), objects: JSON.stringify(S.objects), nextId: S.nextId, name: S.sheet.name };
  }
  function restore(s) {
    S.terrain = s.terrain; S.veg = s.veg; S.objects = JSON.parse(s.objects); S.nextId = s.nextId; S.sheet.name = s.name;
    if (selected && !byId(selected)) selected = null;
    deriveAll(); snapAllClabels();
    syncInputs(); renderAll(); renderProps(); save();
  }
  function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > 40) undoStack.shift();
    redoStack.length = 0;
    lastEditKey = null;
  }
  function beginEdit(key) { if (lastEditKey !== key) { pushUndo(); lastEditKey = key; } }
  function undo() { if (!undoStack.length) return; redoStack.push(snapshot()); restore(undoStack.pop()); lastEditKey = null; }
  function redo() { if (!redoStack.length) return; undoStack.push(snapshot()); restore(redoStack.pop()); lastEditKey = null; }

  // ---------- Save / load ----------
  function b64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(str) {
    const s = atob(str), out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function serialize() {
    const q = new Int16Array(NN);
    for (let k = 0; k < NN; k++) q[k] = clamp(Math.round(S.terrain[k] * 10), -32767, 32767);
    return {
      app: 'island-map', version: 1, gen: S.gen, hyd: S.hyd, con: S.con, sheet: S.sheet, layers: S.layers,
      terrain: b64(new Uint8Array(q.buffer)), veg: b64(S.veg), objects: S.objects.map(o => { const c = { ...o }; delete c.snap; return c; }), nextId: S.nextId,
    };
  }
  function deserialize(data) {
    if (!data || data.app !== 'island-map') throw new Error('not an island project');
    Object.assign(S.gen, data.gen); Object.assign(S.hyd, data.hyd); Object.assign(S.con, data.con);
    Object.assign(S.sheet, data.sheet); Object.assign(S.layers, data.layers);
    const q = new Int16Array(unb64(data.terrain).buffer);
    S.terrain = new Float32Array(NN);
    for (let k = 0; k < NN; k++) S.terrain[k] = q[k] / 10;
    S.veg = unb64(data.veg);
    S.objects = data.objects || [];
    S.nextId = data.nextId || (Math.max(0, ...S.objects.map(o => o.id)) + 1);
  }
  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(serialize())); } catch { /* storage full or unavailable */ }
    }, 600);
  }

  // ---------- SVG skeleton ----------
  const svg = $('sheet');
  const vp = $('viewport');
  svg.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  svg.innerHTML = `
    <defs>${DEFS}</defs>
    <rect class="paper" x="0" y="0" width="${SHEET_W}" height="${SHEET_H}" fill="#fff"/>
    <g id="g-sheet"></g>
    <g id="g-map" transform="translate(${MX} ${MY})">
      <g clip-path="url(#clip-field)">
        <g id="L-veg" clip-path="url(#clip-land)" pointer-events="none"></g>
        <g id="L-areas" clip-path="url(#clip-land)"></g>
        <g id="L-contours" mask="url(#clabel-mask)" pointer-events="none"></g>
        <g id="L-coast" pointer-events="none"></g>
        <g id="L-water" pointer-events="none"></g>
        <g id="L-grid" pointer-events="none"></g>
        <g id="L-lines"></g>
        <g id="L-points"></g>
        <g id="L-spots"></g>
        <g id="L-clabels"></g>
        <g id="L-labels"></g>
      </g>
      <g id="L-overlay" pointer-events="none"></g>
    </g>
    <g id="g-frame" transform="translate(${MX} ${MY})"></g>`;
  const G = id => svg.querySelector('#' + id);

  // ---------- Rendering: terrain ----------
  function renderTerrain() {
    G('land-clip').setAttribute('d', D.coastPath);
    const L = S.layers;
    let veg = '';
    if (L.veg) {
      for (const c of [1, 2, 3, 4]) {
        const d = D.vegPaths[c];
        if (!d) continue;
        veg += `<path d="${d}" fill="${VEG[c].fill}" fill-rule="evenodd"/><path d="${d}" fill="url(#${VEG[c].pat})" fill-rule="evenodd"/>`;
      }
    }
    G('L-veg').innerHTML = veg;
    G('L-contours').innerHTML = L.contours
      ? `<path d="${D.basePath}" fill="none" stroke="${BROWN}" stroke-width=".13" stroke-linejoin="round"/><path d="${D.indexPath}" fill="none" stroke="${BROWN}" stroke-width=".28" stroke-linejoin="round"/>`
      : '';
    G('L-coast').innerHTML = `<path d="${D.coastPath}" fill="none" stroke="${K}" stroke-width=".28" stroke-linejoin="round"/>`;
    let water = '';
    if (L.water) {
      for (const [w, d] of D.riverPieces) water += `<path d="${d}" fill="none" stroke="${BLUE}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (D.lakePath) water += `<path d="${D.lakePath}" fill="#b4dcf3" stroke="${BLUE}" stroke-width=".15" fill-rule="evenodd"/>`;
      for (const f of D.falls) water += `<path d="M-.25-.85V.85M.25-.85V.85" transform="translate(${f2(f.x)} ${f2(f.y)}) rotate(${f2(f.ang)})" stroke="${BLUE}" stroke-width=".3"/>`;
      for (const [x, y] of D.springs) water += `<circle cx="${f2(x)}" cy="${f2(y)}" r=".38" fill="#fff" stroke="${BLUE}" stroke-width=".18"/>`;
    }
    G('L-water').innerHTML = water;
    let grid = '';
    if (L.grid) {
      let d = '';
      for (let v = 20; v < MS; v += 20) if (v !== 100) d += `M${v} 0V${MS}M0 ${v}H${MS}`;
      grid = `<path d="${d}" stroke="#222" stroke-width=".1" fill="none" opacity=".85"/>`;
    }
    grid += `<path d="M100 0V${MS}M0 100H${MS}" stroke="#111" stroke-width=".38" fill="none"/>`;
    G('L-grid').innerHTML = grid;
  }

  // ---------- Rendering: objects ----------
  function textAttrs(st, halo) {
    let a = `font-family="${FONTS[st.font]}" font-size="${st.size}" fill="${st.color}" text-anchor="middle"`;
    if (st.weight) a += ` font-weight="${st.weight}"`;
    if (st.italic) a += ' font-style="italic"';
    if (st.spacing) a += ` letter-spacing="${st.spacing}"`;
    if (halo && S.layers.halo) a += ` stroke="#fff" stroke-width="${f2(st.size * 0.28)}" stroke-linejoin="round" paint-order="stroke"`;
    return a;
  }

  function labelSVG(o) {
    const st = STYLES[o.style] || STYLES.object;
    const txt = esc(st.caps ? o.text.toUpperCase() : o.text);
    const dy = f2(st.size * 0.35);
    if (o.path && o.path.length > 1) {
      const pid = 'lp' + o.id;
      return `<g data-id="${o.id}" pointer-events="bounding-box"><path id="${pid}" d="${C.smoothPath(o.path, false)}" fill="none"/>`
        + `<text ${textAttrs(st, true)} dy="${dy}"><textPath href="#${pid}" xlink:href="#${pid}" startOffset="50%">${txt}</textPath></text></g>`;
    }
    const rot = o.rot ? ` transform="rotate(${f2(o.rot)} ${f2(o.x)} ${f2(o.y)})"` : '';
    return `<g data-id="${o.id}" pointer-events="bounding-box"><text x="${f2(o.x)}" y="${f2(o.y)}" dy="${dy}"${rot} ${textAttrs(st, true)}>${txt}</text></g>`;
  }

  function spotSVG(o) {
    const h = Math.round(heightAt(o.x, o.y));
    const st = STYLES.peak;
    const num = `font-family="${FONTS.sans}" font-size="1.8" fill="${K}"` + (S.layers.halo ? ' stroke="#fff" stroke-width=".45" stroke-linejoin="round" paint-order="stroke"' : '');
    const nameAttrs = textAttrs(st, true);
    let s = `<g data-id="${o.id}" pointer-events="bounding-box"><circle cx="${f2(o.x)}" cy="${f2(o.y)}" r=".42" fill="${K}"/>`;
    const name = o.name ? esc(o.name) : '';
    const X = v => f2(o.x + v), Y = v => f2(o.y + v);
    switch (o.place || 'r') {
      case 'l':
        if (name) s += `<text x="${X(-0.9)}" y="${Y(-0.5)}" ${nameAttrs} text-anchor="end">${name}</text>`;
        s += `<text x="${X(-0.9)}" y="${Y(name ? 1.7 : 0.6)}" ${num} text-anchor="end">${h}</text>`;
        break;
      case 't':
        if (name) s += `<text x="${X(0)}" y="${Y(-2.9)}" ${nameAttrs}>${name}</text>`;
        s += `<text x="${X(0)}" y="${Y(-0.9)}" ${num} text-anchor="middle">${h}</text>`;
        break;
      case 'b':
        s += `<text x="${X(0)}" y="${Y(2.4)}" ${num} text-anchor="middle">${h}</text>`;
        if (name) s += `<text x="${X(0)}" y="${Y(4.7)}" ${nameAttrs}>${name}</text>`;
        break;
      default:
        if (name) s += `<text x="${X(0.9)}" y="${Y(-0.5)}" ${nameAttrs} text-anchor="start">${name}</text>`;
        s += `<text x="${X(0.9)}" y="${Y(name ? 1.7 : 0.6)}" ${num} text-anchor="start">${h}</text>`;
    }
    return s + '</g>';
  }

  function lineD(o) {
    return o.smooth ? C.smoothPath(o.pts, o.kind === 'area') : C.linePath(o.pts, o.kind === 'area');
  }

  function lineSVG(o) {
    const t = LINES[o.type] || LINES.track;
    const d = lineD(o);
    let s = `<g data-id="${o.id}">`;
    for (const k of t.strokes) {
      s += `<path d="${d}" fill="none" stroke="${k.c}" stroke-width="${k.w}" stroke-linejoin="round" stroke-linecap="${k.cap || (k.dash ? 'butt' : 'round')}"${k.dash ? ` stroke-dasharray="${k.dash}"` : ''}/>`;
    }
    return s + `<path d="${d}" fill="none" stroke="transparent" stroke-width="2.2" pointer-events="stroke"/></g>`;
  }

  function areaSVG(o) {
    const t = AREAS[o.type] || AREAS.builtup;
    return `<g data-id="${o.id}"><path d="${lineD(o)}" fill="${t.fill}" stroke="${t.stroke}" stroke-width="${t.sw}" stroke-linejoin="round"/></g>`;
  }

  function blockSVG(o) {
    return `<g data-id="${o.id}"><rect x="${f2(-o.w / 2)}" y="${f2(-o.h / 2)}" width="${f2(o.w)}" height="${f2(o.h)}" transform="translate(${f2(o.x)} ${f2(o.y)}) rotate(${f2(o.rot || 0)})" fill="${K}"/></g>`;
  }

  function symbolSVG(o) {
    const sym = SYMBOLS[o.type] || SYMBOLS.church;
    return `<g data-id="${o.id}" transform="translate(${f2(o.x)} ${f2(o.y)})" pointer-events="bounding-box">${sym.svg}</g>`;
  }

  // Bridges where roads cross rivers
  function findBridges() {
    const out = [];
    if (!D.riverLines) return out;
    const boxes = D.riverLines.map(p => {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      return [x0, y0, x1, y1];
    });
    for (const o of S.objects) {
      if (o.kind !== 'line' || !LINES[o.type] || !LINES[o.type].bridge || o.pts.length < 2) continue;
      const road = o.smooth ? C.sampleSmooth(o.pts, false, 0.6) : o.pts;
      for (let i = 1; i < road.length; i++) {
        const a = road[i - 1], b = road[i];
        const bx0 = Math.min(a[0], b[0]), bx1 = Math.max(a[0], b[0]), by0 = Math.min(a[1], b[1]), by1 = Math.max(a[1], b[1]);
        D.riverLines.forEach((rv, ri) => {
          const bb = boxes[ri];
          if (bx1 < bb[0] || bx0 > bb[2] || by1 < bb[1] || by0 > bb[3]) return;
          for (let j = 1; j < rv.length; j++) {
            const hit = C.segIntersect(a, b, rv[j - 1], rv[j]);
            if (hit && !out.some(q => Math.hypot(q.x - hit.x, q.y - hit.y) < 1.5)) {
              out.push({ x: hit.x, y: hit.y, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, w: LINES[o.type].w });
            }
          }
        });
      }
    }
    return out;
  }

  function bridgeSVG(b) {
    const hw = b.w / 2 + 0.3, L = 1.2;
    const d = `M${-L} ${-hw}H${L}M${-L} ${hw}H${L}M${-L} ${-hw}l-.45-.45M${L} ${-hw}l.45-.45M${-L} ${hw}l-.45.45M${L} ${hw}l.45.45`;
    return `<path d="${d}" transform="translate(${f2(b.x)} ${f2(b.y)}) rotate(${f2(b.ang)})" fill="none" stroke="${K}" stroke-width=".2"/>`;
  }

  function renderObjects() {
    const L = S.layers;
    let labels = '', spots = '', clabels = '', points = '', lines = '', areas = '', holes = '';
    for (const o of S.objects) {
      switch (o.kind) {
        case 'label': if (L.names) labels += labelSVG(o); break;
        case 'spot': if (L.spots) spots += spotSVG(o); break;
        case 'symbol': if (L.points) points += symbolSVG(o); break;
        case 'block': if (L.points) points = blockSVG(o) + points; break;
        case 'line': if (L.lines) lines += lineSVG(o); break;
        case 'area': if (L.points) areas += areaSVG(o); break;
        case 'clabel': {
          const s = o.snap;
          if (!s || !L.cnums) break;
          const txt = String(s.level);
          const w = txt.length * 0.95 + 0.7;
          const tr = `transform="rotate(${f2(s.ang)} ${f2(s.x)} ${f2(s.y)})"`;
          if (L.contours) holes += `<rect x="${f2(s.x - w / 2)}" y="${f2(s.y - 1.05)}" width="${f2(w)}" height="2.1" ${tr} fill="#000"/>`;
          clabels += `<g data-id="${o.id}" pointer-events="bounding-box"><text x="${f2(s.x)}" y="${f2(s.y)}" dy=".58" ${tr} font-family="${FONTS.sans}" font-size="1.6" fill="${BROWN}" text-anchor="middle">${txt}</text></g>`;
          break;
        }
      }
    }
    D.bridges = findBridges();
    if (L.lines) lines += D.bridges.map(bridgeSVG).join('');
    G('L-labels').innerHTML = labels;
    G('L-spots').innerHTML = spots;
    G('L-clabels').innerHTML = clabels;
    G('mask-holes').innerHTML = holes;
    G('L-points').innerHTML = points;
    G('L-lines').innerHTML = lines;
    G('L-areas').innerHTML = areas;
    renderSheet();
    renderOverlay();
    updateChecks();
  }

  // ---------- Rendering: sheet (frame, title, legend, scale) ----------
  function renderSheet() {
    if (!S.layers.sheet) { G('g-sheet').innerHTML = ''; G('g-frame').innerHTML = renderFrameBasic(); return; }
    G('g-frame').innerHTML = renderFrame();
    let s = '';
    const name = (S.sheet.name || '').trim();
    s += `<text x="${SHEET_W / 2}" y="24" font-family="${FONTS.sans}" font-size="8.5" font-weight="700" letter-spacing="1.2" text-anchor="middle" fill="${K}">${esc(M('title'))}${name ? ' – ' + esc(name.toUpperCase()) : ''}</text>`;
    s += `<text x="${SHEET_W / 2}" y="31" font-family="${FONTS.serif}" font-size="3.6" font-style="italic" text-anchor="middle" fill="#333">${esc(M('subtitle'))}</text>`;
    s += renderLegend();
    s += renderScale();
    const author = (S.sheet.author || '').trim(), note = (S.sheet.note || '').trim();
    s += `<text x="${SHEET_W - 12}" y="${SHEET_H - 11}" font-family="${FONTS.sans}" font-size="2.6" text-anchor="end" fill="${K}">${esc(M('author'))}: ${esc(author || '…')}</text>`;
    if (note) s += `<text x="${SHEET_W - 12}" y="${SHEET_H - 7}" font-family="${FONTS.sans}" font-size="2.2" text-anchor="end" fill="#444">${esc(note)}</text>`;
    G('g-sheet').innerHTML = s;
  }

  function renderFrameBasic() {
    return `<rect x="0" y="0" width="${MS}" height="${MS}" fill="none" stroke="${K}" stroke-width=".2"/>`;
  }

  function kmLabel(x, y, small, big, anchor) {
    return `<text x="${f2(x)}" y="${f2(y)}" font-family="${FONTS.sans}" text-anchor="${anchor || 'middle'}" fill="${K}">`
      + (small ? `<tspan font-size="1.7">${small}</tspan>` : '') + `<tspan font-size="2.5">${big}</tspan></text>`;
  }

  function renderFrame() {
    const B = 2.2, O = 9;
    let s = renderFrameBasic();
    s += `<rect x="${-B}" y="${-B}" width="${MS + 2 * B}" height="${MS + 2 * B}" fill="none" stroke="${K}" stroke-width=".15"/>`;
    s += `<rect x="${-O}" y="${-O}" width="${MS + 2 * O}" height="${MS + 2 * O}" fill="none" stroke="${K}" stroke-width=".7"/>`;
    // Minute bars: the frame spans ±5.4′ around the centre
    const pos = mins => 100 + mins / 5.4 * 100;
    let bars = '';
    for (let m = -6; m <= 5; m++) {
      if (((m % 2) + 2) % 2) continue;
      const a = Math.max(m, -5.4), b = Math.min(m + 1, 5.4);
      if (b <= a) continue;
      const x0 = pos(a), x1 = pos(b);
      bars += `M${f2(x0)} ${-B}H${f2(x1)}V0H${f2(x0)}Z`;
      bars += `M${f2(x0)} ${MS}H${f2(x1)}V${MS + B}H${f2(x0)}Z`;
      const y0 = MS - x1, y1 = MS - x0;
      bars += `M${-B} ${f2(y0)}H0V${f2(y1)}H${-B}Z`;
      bars += `M${MS} ${f2(y0)}H${MS + B}V${f2(y1)}H${MS}Z`;
    }
    s += `<path d="${bars}" fill="${K}"/>`;
    // 10″ ticks outside the bars, longer every 30″
    let ticks = '';
    for (let sec = -320; sec <= 320; sec += 10) {
      const p = 100 + sec / 324 * 100;
      const L = sec % 60 === 0 ? 1.6 : sec % 30 === 0 ? 1.2 : 0.7;
      ticks += `M${f2(p)} ${-B}v${-L}M${f2(p)} ${MS + B}v${L}M${-B} ${f2(p)}h${-L}M${MS + B} ${f2(p)}h${L}`;
    }
    s += `<path d="${ticks}" stroke="${K}" stroke-width=".12" fill="none"/>`;
    // Equator and central meridian, emphasised through the frame
    s += `<path d="M100 ${-O}V0M100 ${MS}V${MS + O}M${-O} 100H0M${MS} 100H${MS + O}" stroke="${K}" stroke-width=".38"/>`;
    // Kilometre values
    const l0 = lambda0();
    for (let k = -8; k <= 8; k += 2) {
      if (k === 0) continue;
      const x = 100 + k * 10;
      const e = String(500 + k);
      s += kmLabel(x, -4.6, e.slice(0, -2), e.slice(-2));
      s += kmLabel(x, MS + 6.6, e.slice(0, -2), e.slice(-2));
      const y = 100 - k * 10;
      const nv = k > 0 ? String(k).padStart(2, '0') : String(10000 + k);
      const small = nv.length > 2 ? nv.slice(0, -2) : '', big = nv.slice(-2);
      s += kmLabel(-5.6, y + 0.9, small, big);
      s += kmLabel(MS + 5.6, y + 0.9, small, big);
    }
    s += kmLabel(100 - 2.6, -4.6, '5', '00', 'end') + kmLabel(100 - 2.6, MS + 6.6, '5', '00', 'end');
    s += kmLabel(-5.6, 100 - 1.4, '', '00') + kmLabel(MS + 5.6, 100 - 1.4, '', '00');
    // Geographic coordinates of the corners, equator and meridian
    const T = (x, y, txt, anchor, size = 2.3) => `<text x="${f2(x)}" y="${f2(y)}" font-family="${FONTS.sans}" font-size="${size}" text-anchor="${anchor}" fill="${K}">${esc(txt)}</text>`;
    const latT = dms(5.4 / 60, M('N'), M('S')), latB = dms(-5.4 / 60, M('N'), M('S'));
    const lonL = dms(l0 - 5.4 / 60, M('E'), M('W')), lonR = dms(l0 + 5.4 / 60, M('E'), M('W'));
    s += T(-O - 1.2, 0.8, latT, 'end') + T(MS + O + 1.2, 0.8, latT, 'start');
    s += T(-O - 1.2, MS + 0.8, latB, 'end') + T(MS + O + 1.2, MS + 0.8, latB, 'start');
    s += T(0, -O - 1.4, lonL, 'middle') + T(MS, -O - 1.4, lonR, 'middle');
    s += T(0, MS + O + 3.2, lonL, 'middle') + T(MS, MS + O + 3.2, lonR, 'middle');
    const eq = `0°00′00″`, mer = dms(l0, M('E'), M('W'));
    s += `<g font-weight="700">` + T(-O - 1.2, 100.9, eq, 'end', 2.5) + T(MS + O + 1.2, 100.9, eq, 'start', 2.5)
      + T(100, -O - 1.4, mer, 'middle', 2.5) + T(100, MS + O + 3.2, mer, 'middle', 2.5) + `</g>`;
    return s;
  }

  function renderScale() {
    const cx = MX + MS / 2, y = MY + MS + 18;
    let s = `<text x="${cx}" y="${y}" font-family="${FONTS.sans}" font-size="4.6" font-weight="700" text-anchor="middle" fill="${K}">1 : 100 000</text>`;
    // Scale bar: 1 km = 10 mm, 1 km on the left in 200 m steps, 5 km on the right
    const x0 = cx - 30, by = y + 3.5, h = 1.4;
    let bar = `<rect x="${x0}" y="${by}" width="60" height="${h}" fill="#fff" stroke="${K}" stroke-width=".2"/>`;
    for (let i = 0; i < 5; i++) if (i % 2 === 0) bar += `<rect x="${x0 + i * 2}" y="${by}" width="2" height="${h}" fill="${K}"/>`;
    for (let i = 1; i < 6; i += 2) bar += `<rect x="${x0 + 10 + i * 10}" y="${by}" width="10" height="${h}" fill="${K}"/>`;
    bar += `<rect x="${x0 + 10}" y="${by}" width="10" height="${h}" fill="${K}"/>`;
    s += bar;
    const lab = (x, t) => `<text x="${x}" y="${by + h + 3}" font-family="${FONTS.sans}" font-size="2.2" text-anchor="middle" fill="${K}">${t}</text>`;
    s += lab(x0, '1');
    for (let i = 0; i <= 5; i++) s += lab(x0 + 10 + i * 10, String(i));
    s += `<text x="${x0 + 63}" y="${by + h + 3}" font-family="${FONTS.sans}" font-size="2.2" fill="${K}">${esc(M('km'))}</text>`;
    return s;
  }

  function legendItems() {
    const items = [];
    const used = k => S.objects.some(o => (o.kind === 'area' || o.kind === 'line' || o.kind === 'symbol') && o.type === k);
    const box = (inner) => inner;
    const grp = (key, list) => { const l = list.filter(Boolean); if (l.length) items.push({ head: M(key) }, ...l); };
    const area = k => used(k) && { text: M(k), sample: box(`<rect x="0" y=".3" width="9" height="4" fill="${AREAS[k].fill}" stroke="${AREAS[k].stroke === 'none' ? '#999' : AREAS[k].stroke}" stroke-width="${AREAS[k].sw || 0.1}"/>`) };
    const sym = k => used(k) && { text: M(k), sample: `<g transform="translate(4.5 2.6)">${SYMBOLS[k].svg}</g>` };
    const line = k => used(k) && { text: M(k), sample: LINES[k].strokes.map(st => `<path d="M0 2.3H9" stroke="${st.c}" stroke-width="${st.w}" fill="none"${st.dash ? ` stroke-dasharray="${st.dash}"` : ''}${st.cap ? ` stroke-linecap="${st.cap}"` : ''}/>`).join('') };

    grp('g_settle', [
      area('builtup'),
      S.objects.some(o => o.kind === 'block') && { text: M('building'), sample: `<rect x="3.2" y="1.4" width="2.6" height="2" fill="${K}"/>` },
      area('sports'),
      ...SYMBOL_ORDER.filter(k => !WATER_SYMBOLS.has(k)).map(sym),
    ]);
    grp('g_roads', [
      ...LINE_ORDER.map(line),
      D.bridges && D.bridges.length && { text: M('bridge'), sample: `<path d="M4.5 0V4.6" stroke="${BLUE}" stroke-width=".3"/><path d="M0 2.3H9" stroke="${K}" stroke-width=".75"/><path d="M0 2.3H9" stroke="#fff" stroke-width=".4"/>${bridgeSVG({ x: 4.5, y: 2.3, ang: 0, w: 0.75 })}` },
    ]);
    grp('g_water', [
      { text: M('coast'), sample: `<path d="M0 2.3H9" stroke="${K}" stroke-width=".28"/>` },
      D.hyd.rivers.length && { text: M('river'), sample: `<path d="M0 2.3Q4.5 1 9 2.6" stroke="${BLUE}" stroke-width=".3" fill="none"/>` },
      D.lakePath && { text: M('lake'), sample: `<rect x="0" y=".3" width="9" height="4" rx="1.5" fill="#b4dcf3" stroke="${BLUE}" stroke-width=".15"/>` },
      area('swamp'),
      (used('spring') || D.springs.length) && { text: M('spring'), sample: `<path d="M3 2.3Q6 1.6 9 2.6" stroke="${BLUE}" stroke-width=".2" fill="none"/><circle cx="2.6" cy="2.3" r=".38" fill="#fff" stroke="${BLUE}" stroke-width=".18"/>` },
      (used('waterfall') || D.falls.length) && { text: M('waterfall'), sample: `<path d="M0 2.3H9" stroke="${BLUE}" stroke-width=".35"/><path d="M4.25 1.45V3.15M4.75 1.45V3.15" stroke="${BLUE}" stroke-width=".3"/>` },
    ]);
    grp('g_veg', [
      ...[1, 2, 3, 4].map(c => D.vegUsed[c] > 0 && { text: M('veg' + c), sample: `<rect x="0" y=".3" width="9" height="4" fill="${VEG[c].fill}"/><rect x="0" y=".3" width="9" height="4" fill="url(#${VEG[c].pat})"/>` }),
      area('beach'),
    ]);
    const hasSpots = S.objects.some(o => o.kind === 'spot');
    grp('g_relief', [
      { text: M('contour', { i: D.interval }), sample: `<path d="M0 2.3H9" stroke="${BROWN}" stroke-width=".13"/>` },
      { text: M('index', { j: D.interval * D.every }), sample: `<path d="M0 2.3H9" stroke="${BROWN}" stroke-width=".28"/>` },
      S.objects.some(o => o.kind === 'clabel') && { text: M('cnum'), sample: `<path d="M0 2.3H2.8M6.2 2.3H9" stroke="${BROWN}" stroke-width=".28"/><text x="4.5" y="2.88" font-family="${FONTS.sans}" font-size="1.6" fill="${BROWN}" text-anchor="middle">${D.interval * D.every}</text>` },
      hasSpots && { text: M('spot'), sample: `<circle cx="2" cy="2.3" r=".42" fill="${K}"/><text x="3" y="2.9" font-family="${FONTS.sans}" font-size="1.8" fill="${K}">${Math.round(D.maxH)}</text>` },
    ]);
    const stylesUsed = new Set(S.objects.filter(o => o.kind === 'label').map(o => o.style));
    if (S.objects.some(o => o.kind === 'spot' && o.name)) stylesUsed.add('peak');
    grp('g_names', STYLE_ORDER.filter(k => stylesUsed.has(k)).map(k => {
      const st = STYLES[k];
      const ex = S.objects.find(o => o.kind === 'label' && o.style === k);
      let sample = ex ? ex.text : (S.objects.find(o => o.kind === 'spot' && o.name) || {}).name || 'Kolamu';
      sample = sample.trim().split(/\s+/).pop();
      if (st.caps) sample = sample.toUpperCase();
      const size = Math.min(st.size, 3.4);
      // keep the sample inside its 20 mm slot
      const est = sample.length * (size * (st.caps ? 0.68 : 0.55) + Math.min(st.spacing || 0, 0.8));
      const fit = est > 20 ? ' textLength="20" lengthAdjust="spacingAndGlyphs"' : '';
      return { text: M('st_' + k), wide: true, sample: `<text x="0" y="3.3"${fit} font-family="${FONTS[st.font]}" font-size="${size}" fill="${st.color}"${st.weight ? ` font-weight="${st.weight}"` : ''}${st.italic ? ' font-style="italic"' : ''}${st.spacing ? ` letter-spacing="${Math.min(st.spacing, 0.8)}"` : ''}>${esc(sample)}</text>` };
    }));
    grp('g_math', [
      S.layers.grid && { text: M('grid'), sample: `<path d="M0 2.3H9" stroke="#222" stroke-width=".1"/>` },
      { text: M('axes'), sample: `<path d="M0 2.3H9" stroke="${K}" stroke-width=".38"/>` },
    ]);
    return items;
  }

  function renderLegend() {
    const x0 = MX + MS + 32, x1 = SHEET_W - 12, top = MY - 9, bottom = MY + MS - 8;
    const items = legendItems();
    const IH = 5.2, HH = 7;
    const total = items.reduce((a, it) => a + (it.head ? HH : it.wide ? IH + 0.6 : IH), 0);
    const avail = bottom - top - 9;
    const cols = total / 2 <= avail ? 2 : 3;
    const colW = (x1 - x0) / cols;
    let s = `<text x="${x0}" y="${top + 3}" font-family="${FONTS.sans}" font-size="3.6" font-weight="700" letter-spacing=".8" fill="${K}">${esc(M('legend'))}</text>`;
    // Fill columns evenly, never leaving a heading alone at the bottom of a column
    const target = total / cols;
    let col = 0, y = top + 9, used = 0;
    const sampleW = 22;
    items.forEach((it, i) => {
      const h = it.head ? HH : it.wide ? IH + 0.6 : IH;
      const nextH = items[i + 1] ? IH : 0;
      if (col < cols - 1 && used > 0 && (used + h > target + IH * 0.5 || (it.head && used + h + nextH > target + IH))) {
        col++; y = top + 9; used = 0;
      }
      const x = x0 + col * colW;
      if (it.head) {
        s += `<text x="${f2(x)}" y="${f2(y + 4.6)}" font-family="${FONTS.sans}" font-size="2.3" font-weight="700" fill="#333">${esc(it.head)}</text>`;
      } else {
        const sx = it.wide ? x : x;
        s += `<g transform="translate(${f2(sx)} ${f2(y)})">${it.sample}</g>`;
        const tx = it.wide ? x + sampleW : x + 12;
        s += `<text x="${f2(tx)}" y="${f2(y + 3.2)}" font-family="${FONTS.sans}" font-size="2.2" fill="${K}">${esc(it.text)}</text>`;
      }
      y += h; used += h;
    });
    // Notes below the legend
    const ny = MY + MS - 3;
    const note = (t, dy) => `<text x="${x0}" y="${f2(ny + dy)}" font-family="${FONTS.sans}" font-size="2.2" fill="#333">${esc(t)}</text>`;
    s += note(M('interval', { i: D.interval }) + ' · ' + M('heights'), 0);
    s += note(M('proj', { z: zone(), l: dms(lambda0(), M('E'), M('W')).replace(/′00″/, '′00″') }), 3.4);
    s += note(M('datum'), 6.8);
    return s;
  }

  // ---------- Rendering: overlay (selection, handles, brush, drawing) ----------
  const mmPerPx = () => view.w / Math.max(1, vp.clientWidth);

  function renderOverlay() {
    const px = mmPerPx();
    let s = '';
    const o = selected ? byId(selected) : null;
    if (o) {
      const el = G('g-map').querySelector(`[data-id="${o.id}"]`);
      if (el) {
        try {
          const b = el.getBBox();
          const p = 3 * px;
          s += `<rect x="${f2(b.x - p)}" y="${f2(b.y - p)}" width="${f2(b.width + 2 * p)}" height="${f2(b.height + 2 * p)}" fill="none" stroke="#4f6bed" stroke-width="${f2(1.5 * px)}" stroke-dasharray="${f2(4 * px)} ${f2(3 * px)}"/>`;
        } catch { /* not rendered */ }
      }
      if (o.kind === 'line' || o.kind === 'area' || (o.kind === 'label' && o.path)) {
        const pts = o.kind === 'label' ? [] : o.pts;
        const r = 4.5 * px;
        pts.forEach((p, i) => {
          s += `<circle data-handle="${i}" cx="${f2(p[0])}" cy="${f2(p[1])}" r="${f2(r)}" fill="#fff" stroke="#4f6bed" stroke-width="${f2(1.5 * px)}" pointer-events="all"/>`;
        });
      }
    }
    if (drawing) {
      const pts = pointer ? [...drawing.pts, [pointer.x, pointer.y]] : drawing.pts;
      if (pts.length > 1) {
        const tmp = { kind: drawing.kind, type: drawing.type, pts, smooth: drawing.smooth, id: 0 };
        s += drawing.kind === 'line' ? lineSVG(tmp).replace('data-id="0"', '') : areaSVG(tmp).replace('data-id="0"', '');
      }
      drawing.pts.forEach(p => { s += `<circle cx="${f2(p[0])}" cy="${f2(p[1])}" r="${f2(3 * px)}" fill="#4f6bed"/>`; });
    }
    if (drag && drag.type === 'block' && drag.cur) {
      const x = Math.min(drag.x0, drag.cur.x), y = Math.min(drag.y0, drag.cur.y);
      s += `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(Math.abs(drag.cur.x - drag.x0))}" height="${f2(Math.abs(drag.cur.y - drag.y0))}" fill="#111" opacity=".6"/>`;
    }
    const brush = TOOL_BY_ID[tool.id] && TOOL_BY_ID[tool.id].brush;
    if (brush && pointer) {
      s += `<circle cx="${f2(pointer.x)}" cy="${f2(pointer.y)}" r="${tool.brushSize}" fill="none" stroke="#fff" stroke-width="${f2(3 * px)}" opacity=".9"/>`;
      s += `<circle cx="${f2(pointer.x)}" cy="${f2(pointer.y)}" r="${tool.brushSize}" fill="none" stroke="#c0392b" stroke-width="${f2(1.4 * px)}"/>`;
      s += `<circle cx="${f2(pointer.x)}" cy="${f2(pointer.y)}" r="${f2(1.5 * px)}" fill="#c0392b"/>`;
    }
    G('L-overlay').innerHTML = s;
    // handles must receive the pointer even though the overlay group does not
    G('L-overlay').setAttribute('pointer-events', o && (o.kind === 'line' || o.kind === 'area') ? 'visiblePainted' : 'none');
  }

  function renderAll() {
    renderTerrain();
    snapAllClabels();
    renderObjects();
  }

  // ---------- Checks ----------
  function updateChecks() {
    const sea = D.hyd.sea;
    let land = 0, cx = 0, cy = 0;
    for (let k = 0; k < NN; k++) if (!sea[k]) { land++; cx += k % N; cy += Math.floor(k / N); }
    const share = land / NN;
    cx = cx / Math.max(1, land) * CELL; cy = cy / Math.max(1, land) * CELL;
    const count = (pred) => S.objects.filter(pred).length;
    const spots = count(o => o.kind === 'spot');
    const namedSpots = count(o => o.kind === 'spot' && o.name);
    const cnums = count(o => o.kind === 'clabel' && o.snap);
    const towns = count(o => o.kind === 'label' && (o.style === 'town' || o.style === 'village'));
    const lakes = D.hyd.lakes.length;
    const rows = [
      [share >= 0.5, t('Island covers at least half of the map field'), Math.round(share * 100) + ' %'],
      [Math.hypot(cx - 100, cy - 100) < 25, t('Island roughly in the middle'), Math.round(Math.hypot(cx - 100, cy - 100) / 10 * 10) / 10 + ' km'],
      [D.maxH >= 600 && D.maxH <= 1000, t('Highest point 600–1000 m'), Math.round(D.maxH) + ' m'],
      [D.contourCount >= 15 && D.contourCount <= 20, t('15–20 contour levels'), String(D.contourCount)],
      [cnums >= 15 && cnums <= 20, t('15–20 contour numbers'), String(cnums)],
      [spots >= 5 && spots <= 10 && namedSpots === spots, t('5–10 spot heights with names'), `${namedSpots}/${spots}`],
      [D.hyd.rivers.length > 0 && lakes > 0, t('Rivers and standing water'), `${lakes} ${t('lakes')}`],
      [towns >= 1 && towns <= 5, t('1–5 settlements (town/village names)'), String(towns)],
      [count(o => o.kind === 'symbol' && o.type === 'port') > 0, t('At least one harbour'), ''],
      [count(o => o.kind === 'line' && /^road|track/.test(o.type)) > 0, t('Roads connect the settlements'), String(count(o => o.kind === 'line'))],
      [count(o => o.kind === 'block') > 0, t('Buildings (ground plans)'), String(count(o => o.kind === 'block'))],
      [count(o => o.kind === 'label' && o.style === 'sea') > 0 && count(o => o.kind === 'label' && o.style === 'river') > 0, t('Sea and rivers are named'), ''],
      [count(o => o.kind === 'label' && (o.style === 'cape' || o.style === 'lake')) > 0, t('Bays, capes or lakes are named'), ''],
      [!!(S.sheet.author || '').trim(), t('Author filled in'), ''],
    ];
    $('checks').innerHTML = rows.map(([ok, label, val]) => `<li class="${ok ? 'ok' : 'bad'}"><span class="mark">${ok ? '✓' : '✗'}</span><span>${esc(label)}</span><span class="val">${esc(val)}</span></li>`).join('');
  }

  // ---------- View ----------
  const view = { x: 0, y: 0, w: SHEET_W, h: SHEET_H };
  function applyView() {
    const W = vp.clientWidth, H = vp.clientHeight;
    view.h = view.w * H / Math.max(1, W);
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
    renderOverlay();
  }
  function fitRect(x, y, w, h, pad) {
    const W = vp.clientWidth, H = vp.clientHeight;
    const s = Math.min(W / (w + 2 * pad), H / (h + 2 * pad));
    view.w = W / s;
    view.x = x + w / 2 - view.w / 2;
    view.y = y + h / 2 - (H / s) / 2;
    applyView();
  }
  const fitSheet = () => fitRect(0, 0, SHEET_W, SHEET_H, 6);
  const fitMap = () => fitRect(MX - 12, MY - 12, MS + 24, MS + 24, 2);
  function zoomAt(px, py, f) {
    const nw = clamp(view.w / f, 8, 1500);
    f = view.w / nw;
    view.x = px - (px - view.x) / f;
    view.y = py - (py - view.y) / f;
    view.w = nw;
    applyView();
  }
  function toSheet(e) {
    const r = svg.getBoundingClientRect();
    return { x: view.x + (e.clientX - r.left) / r.width * view.w, y: view.y + (e.clientY - r.top) / r.height * view.h };
  }
  const toMap = p => ({ x: p.x - MX, y: p.y - MY });

  // ---------- Tools ----------
  const TOOLS = [
    { id: 'select', ic: '↖', label: 'Select', key: 'v', tip: 'Select and move names, symbols, roads and buildings. Drag an empty spot to pan.' },
    { id: 'pan', ic: '✥', label: 'Pan', key: 'h', tip: 'Drag to move the view. Also: middle mouse button or hold Space.' },
    'sep',
    { id: 'push', ic: '⇝', label: 'Push', key: 'p', brush: true, tip: 'Drag contours along with the mouse.' },
    { id: 'raise', ic: '▲', label: 'Raise', key: 'r', brush: true, tip: 'Hold to raise the terrain (adds land in the sea).' },
    { id: 'lower', ic: '▼', label: 'Lower', key: 'd', brush: true, tip: 'Hold to lower the terrain. A closed hollow fills with a lake.' },
    { id: 'smooth', ic: '≈', label: 'Smooth', key: 's', brush: true, tip: 'Smooth out bumps and wiggly contours.' },
    { id: 'flatten', ic: '▬', label: 'Flatten', key: 'f', brush: true, tip: 'Level the terrain to the height where the stroke starts.' },
    { id: 'veg', ic: '♣', label: 'Vegetation', key: 'g', brush: true, tip: 'Paint vegetation.' },
    'sep',
    { id: 'text', ic: 'T', label: 'Name', key: 't', place: true, tip: 'Click to add a name. Pick the kind of name first: each kind has its own fixed font, size and colour.' },
    { id: 'spot', ic: '•', label: 'Spot height', key: 'k', place: true, tip: 'Click to add a spot height. It snaps to the summit nearby.' },
    { id: 'cnum', ic: '#', label: 'Contour number', key: 'c', place: true, tip: 'Click on a contour to add its number.' },
    { id: 'symbol', ic: '⚓', label: 'Symbol', key: 'y', place: true, tip: 'Click to place a symbol.' },
    { id: 'block', ic: '■', label: 'Building', key: 'b', place: true, tip: 'Click to drop a small building, or drag for a bigger one.' },
    { id: 'line', ic: '〰', label: 'Road / line', key: 'l', place: true, tip: 'Click points, double-click or Enter to finish, Esc to cancel.' },
    { id: 'area', ic: '▱', label: 'Area', key: 'a', place: true, tip: 'Click corner points, click the first point, double-click or Enter to close.' },
  ];
  const TOOL_BY_ID = Object.fromEntries(TOOLS.filter(x => x !== 'sep').map(x => [x.id, x]));

  function buildTools() {
    $('tools').innerHTML = TOOLS.map(x => x === 'sep' ? '<span class="sep"></span>'
      : `<button type="button" data-tool="${x.id}" title="${esc(t(x.label))} (${x.key.toUpperCase()}) — ${esc(t(x.tip))}"><span class="ic">${x.ic}</span><span class="tl">${esc(t(x.label))}</span></button>`).join('');
    $('tools').addEventListener('click', e => {
      const b = e.target.closest('[data-tool]');
      if (b) setTool(b.dataset.tool);
    });
  }

  function setTool(id) {
    if (drawing) finishDrawing();
    tool.id = id;
    for (const b of $('tools').querySelectorAll('[data-tool]')) b.classList.toggle('active', b.dataset.tool === id);
    const def = TOOL_BY_ID[id];
    vp.classList.toggle('tool-pan', id === 'pan');
    vp.classList.toggle('tool-brush', !!def.brush);
    vp.classList.toggle('tool-place', !!def.place);
    renderToolOpts();
    renderOverlay();
    status(t(def.tip));
  }

  function opt(label, html) { return `<label>${esc(t(label))} ${html}</label>`; }
  function selectHtml(id, entries, value) {
    return `<select id="${id}">${entries.map(([v, l]) => `<option value="${v}"${String(v) === String(value) ? ' selected' : ''}>${esc(t(l))}</option>`).join('')}</select>`;
  }

  function renderToolOpts() {
    const def = TOOL_BY_ID[tool.id];
    let h = '';
    if (def.brush) {
      h += opt('Size', `<input type="range" id="to-size" min="2" max="40" step="1" value="${tool.brushSize}">`);
      if (tool.id !== 'veg') h += opt('Strength', `<input type="range" id="to-str" min="5" max="100" step="5" value="${tool.brushStrength}">`);
      else h += opt('Paint', selectHtml('to-veg', [1, 2, 3, 4, 0].map(c => [c, VEG[c].name]), tool.vegClass));
    }
    if (tool.id === 'text') h += opt('Kind', selectHtml('to-style', STYLE_ORDER.map(k => [k, STYLES[k].name]), tool.style));
    if (tool.id === 'symbol') h += opt('Symbol', selectHtml('to-symbol', SYMBOL_ORDER.map(k => [k, SYMBOLS[k].name]), tool.symbol));
    if (tool.id === 'line') h += opt('Type', selectHtml('to-line', LINE_ORDER.map(k => [k, LINES[k].name]), tool.line));
    if (tool.id === 'area') h += opt('Type', selectHtml('to-area', AREA_ORDER.map(k => [k, AREAS[k].name]), tool.area));
    $('tool-opts').innerHTML = h;
    const on = (id, f) => { const el = $(id); if (el) el.addEventListener('input', () => { f(el.value); renderOverlay(); }); };
    on('to-size', v => { tool.brushSize = +v; });
    on('to-str', v => { tool.brushStrength = +v; });
    on('to-veg', v => { tool.vegClass = +v; });
    on('to-style', v => { tool.style = v; });
    on('to-symbol', v => { tool.symbol = v; });
    on('to-line', v => { tool.line = v; });
    on('to-area', v => { tool.area = v; });
  }

  // ---------- Brushes ----------
  let fullTimer = 0, lastFull = 0;
  function terrainChanged(final) {
    const now = performance.now();
    if (final || now - lastFull > 350) {
      deriveAll();
      lastFull = performance.now();
    } else deriveFast();
    renderTerrain();
    snapAllClabels();
    renderObjects();
    if (final) save();
  }

  function forEachInBrush(cx, cy, fn) {
    const R = tool.brushSize, r = R / CELL;
    const ci = cx / CELL, cj = cy / CELL;
    const i0 = Math.max(1, Math.floor(ci - r)), i1 = Math.min(N - 2, Math.ceil(ci + r));
    const j0 = Math.max(1, Math.floor(cj - r)), j1 = Math.min(N - 2, Math.ceil(cj + r));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(i - ci, j - cj) / r;
      if (d >= 1) continue;
      const w = (1 - d * d) ** 2;
      fn(j * N + i, w, i, j);
    }
  }

  function brushStep(dt) {
    const p = drag.cur, h = S.terrain, str = tool.brushStrength / 100;
    switch (tool.id) {
      case 'raise': forEachInBrush(p.x, p.y, (k, w) => { h[k] += w * str * 220 * dt; }); break;
      case 'lower': forEachInBrush(p.x, p.y, (k, w) => { h[k] -= w * str * 220 * dt; }); break;
      case 'smooth': {
        const src = h.slice();
        const a = Math.min(1, str * 10 * dt);
        forEachInBrush(p.x, p.y, (k, w) => {
          let s = 0;
          for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) s += src[k + dj * N + di];
          h[k] += (s / 9 - src[k]) * a * w;
        });
        break;
      }
      case 'flatten': {
        const a = Math.min(1, str * 6 * dt);
        forEachInBrush(p.x, p.y, (k, w) => { h[k] += (drag.level - h[k]) * a * w; });
        break;
      }
      case 'veg': {
        const v = S.veg, c = tool.vegClass;
        forEachInBrush(p.x, p.y, (k, w) => { if (w > 0.05) v[k] = c; });
        break;
      }
    }
    for (let i = 0; i < N; i++) for (const k of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (h[k] > -5) h[k] = -5;
  }

  function pushStep(from, to) {
    const dx = to.x - from.x, dy = to.y - from.y;
    if (!dx && !dy) return;
    const src = S.terrain.slice(), h = S.terrain;
    const amt = 0.35 + 0.65 * tool.brushStrength / 100;
    forEachInBrush(to.x, to.y, (k, w, i, j) => {
      h[k] = C.sample(src, i * CELL - dx * w * amt, j * CELL - dy * w * amt);
    });
  }

  function brushLoop(ts) {
    if (!drag || drag.type !== 'brush') return;
    const dt = clamp((ts - (drag.t || ts)) / 1000, 0, 0.05);
    drag.t = ts;
    if (tool.id !== 'push' && dt > 0) {
      brushStep(dt);
      if (tool.id === 'veg') { deriveVeg(); renderTerrain(); } else terrainChanged(false);
    }
    drag.raf = requestAnimationFrame(brushLoop);
  }

  // ---------- Pointer interaction ----------
  let spaceDown = false;
  const pointers = new Map();

  function hitObject(e) {
    const el = e.target.closest && e.target.closest('[data-id]');
    return el ? byId(+el.dataset.id) : null;
  }

  function select(id) {
    selected = id;
    renderOverlay();
    renderProps();
  }

  svg.addEventListener('pointerdown', e => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    svg.setPointerCapture(e.pointerId);
    const p = toSheet(e), m = toMap(p);
    pointer = m;
    if (pointers.size === 2) {
      // pinch zoom
      if (drag && drag.type === 'brush') endBrush(drag);
      const [a, b] = [...pointers.values()];
      drag = { type: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y), mid: toSheet({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }) };
      return;
    }
    if (e.button === 1 || e.button === 2 || spaceDown || tool.id === 'pan') {
      e.preventDefault();
      drag = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
      vp.classList.add('panning');
      return;
    }
    if (e.button !== 0) return;
    const def = TOOL_BY_ID[tool.id];

    if (tool.id === 'select' || tool.id === 'text') {
      const hIdx = e.target.dataset && e.target.dataset.handle;
      if (hIdx !== undefined && selected) {
        const so = byId(selected);
        if (e.altKey && so && so.pts) {
          // Alt+click on a point removes it
          if (so.pts.length > (so.kind === 'area' ? 3 : 2)) { pushUndo(); so.pts.splice(+hIdx, 1); renderObjects(); save(); }
          return;
        }
        drag = { type: 'vertex', id: selected, idx: +hIdx, undo: false };
        return;
      }
      const o = hitObject(e);
      if (o) {
        if (e.altKey && (o.kind === 'line' || o.kind === 'area')) return;
        select(o.id);
        drag = { type: 'move', id: o.id, last: m, undo: false };
        return;
      }
      if (tool.id === 'select') {
        if (selected) select(null);
        drag = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
        vp.classList.add('panning');
        return;
      }
    }
    if (def.brush) {
      pushUndo();
      drag = { type: 'brush', cur: m, last: m, level: C.sample(S.terrain, m.x, m.y) };
      if (tool.id === 'push') drag.t = 0;
      drag.raf = requestAnimationFrame(brushLoop);
      return;
    }
    if (m.x < 0 || m.y < 0 || m.x > MS || m.y > MS) return;
    switch (tool.id) {
      case 'text': {
        pushUndo();
        const o = { id: S.nextId++, kind: 'label', style: tool.style, text: defaultText(tool.style), x: m.x, y: m.y, rot: 0 };
        S.objects.push(o);
        renderObjects(); select(o.id); save();
        setTimeout(() => { const el = $('p-text'); if (el) { el.focus(); el.select(); } }, 0);
        break;
      }
      case 'spot': {
        pushUndo();
        const at = snapSummit(m.x, m.y, 2.5);
        const o = { id: S.nextId++, kind: 'spot', x: at.x, y: at.y, name: newName(), place: 'r' };
        S.objects.push(o);
        renderObjects(); select(o.id); save();
        break;
      }
      case 'cnum': {
        const s = snapToContour(m.x, m.y, 3);
        if (!s) { status(t('Click closer to a contour line.')); break; }
        pushUndo();
        const o = { id: S.nextId++, kind: 'clabel', x: s.x, y: s.y, snap: s };
        S.objects.push(o);
        renderObjects(); select(o.id); save();
        break;
      }
      case 'symbol': {
        pushUndo();
        const o = { id: S.nextId++, kind: 'symbol', type: tool.symbol, x: m.x, y: m.y };
        S.objects.push(o);
        renderObjects(); select(o.id); save();
        break;
      }
      case 'block':
        drag = { type: 'block', x0: m.x, y0: m.y, cur: null };
        break;
      case 'line':
      case 'area': {
        if (!drawing) {
          const kind = tool.id, type = kind === 'line' ? tool.line : tool.area;
          drawing = { kind, type, pts: [], smooth: (kind === 'line' ? LINES : AREAS)[type].smooth };
        }
        const pts = drawing.pts;
        if (drawing.kind === 'area' && pts.length >= 3 && Math.hypot(pts[0][0] - m.x, pts[0][1] - m.y) < 8 * mmPerPx()) { finishDrawing(); break; }
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(last[0] - m.x, last[1] - m.y) > 2 * mmPerPx()) pts.push([+m.x.toFixed(2), +m.y.toFixed(2)]);
        renderOverlay();
        break;
      }
    }
  });

  svg.addEventListener('pointermove', e => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = toSheet(e), m = toMap(p);
    pointer = m;
    showCursorStatus(m);
    if (!drag) { if (drawing || (TOOL_BY_ID[tool.id] || {}).brush) renderOverlay(); return; }
    switch (drag.type) {
      case 'pinch': {
        if (pointers.size < 2) break;
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        zoomAt(drag.mid.x, drag.mid.y, d / drag.dist);
        drag.dist = d;
        break;
      }
      case 'pan': {
        const r = svg.getBoundingClientRect();
        view.x = drag.vx - (e.clientX - drag.sx) / r.width * view.w;
        view.y = drag.vy - (e.clientY - drag.sy) / r.height * view.h;
        applyView();
        break;
      }
      case 'move': {
        const o = byId(drag.id);
        if (!o) break;
        const dx = m.x - drag.last.x, dy = m.y - drag.last.y;
        if (!drag.undo) { if (Math.hypot(dx, dy) < 0.6 * mmPerPx()) break; pushUndo(); drag.undo = true; }
        moveObject(o, dx, dy);
        drag.last = m;
        scheduleObjects();
        break;
      }
      case 'vertex': {
        const o = byId(drag.id);
        if (!o || !o.pts) break;
        if (!drag.undo) { pushUndo(); drag.undo = true; }
        o.pts[drag.idx] = [+m.x.toFixed(2), +m.y.toFixed(2)];
        scheduleObjects();
        break;
      }
      case 'brush':
        if (tool.id === 'push') { pushStep(drag.cur, m); drag.cur = m; terrainChanged(false); }
        else { drag.cur = m; renderOverlay(); }
        break;
      case 'block':
        drag.cur = m; renderOverlay();
        break;
    }
  });

  function endBrush(d) {
    cancelAnimationFrame(d.raf);
    if (tool.id === 'veg') { deriveVeg(); renderTerrain(); renderObjects(); save(); }
    else terrainChanged(true);
  }

  let objRaf = 0;
  function scheduleObjects() {
    if (objRaf) return;
    objRaf = requestAnimationFrame(() => { objRaf = 0; renderObjects(); });
  }

  function pointerEnd(e) {
    if (objRaf) { cancelAnimationFrame(objRaf); objRaf = 0; renderObjects(); }
    pointers.delete(e.pointerId);
    if (!drag) return;
    const d = drag;
    if (d.type === 'pinch') { if (pointers.size < 2) drag = null; return; }
    drag = null;
    vp.classList.remove('panning');
    if (d.type === 'brush') endBrush(d);
    else if (d.type === 'move' || d.type === 'vertex') {
      const o = byId(d.id);
      if (o && d.undo) {
        if (o.kind === 'clabel') { const s = snapToContour(o.x, o.y, 4); if (s) { o.x = s.x; o.y = s.y; o.snap = s; } }
        if (o.kind === 'spot' && !e.shiftKey) { const s = snapSummit(o.x, o.y, 1.2); o.x = s.x; o.y = s.y; }
        renderObjects(); renderProps(); save();
      }
    } else if (d.type === 'block') {
      const m = d.cur || { x: d.x0, y: d.y0 };
      let w = Math.abs(m.x - d.x0), h = Math.abs(m.y - d.y0);
      let x = (m.x + d.x0) / 2, y = (m.y + d.y0) / 2;
      if (w < 0.4 && h < 0.4) { w = 1.1; h = 0.8; x = d.x0; y = d.y0; }
      pushUndo();
      const o = { id: S.nextId++, kind: 'block', x, y, w: Math.max(0.3, +w.toFixed(2)), h: Math.max(0.3, +h.toFixed(2)), rot: 0 };
      S.objects.push(o);
      renderObjects(); select(o.id); save();
    }
  }
  svg.addEventListener('pointerup', pointerEnd);
  svg.addEventListener('pointercancel', pointerEnd);
  svg.addEventListener('pointerleave', () => { if (!drag) { pointer = null; renderOverlay(); status(''); } });
  svg.addEventListener('contextmenu', e => e.preventDefault());

  svg.addEventListener('dblclick', e => {
    if (drawing) {
      const pts = drawing.pts;
      if (pts.length > 2) {
        const a = pts[pts.length - 1], b = pts[pts.length - 2];
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 6 * mmPerPx()) pts.pop();
      }
      finishDrawing();
      return;
    }
    // Double-click on a road or area adds a point (pointer capture makes e.target the svg)
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const o = el ? hitObject({ target: el }) : null;
    if (o && (o.kind === 'line' || o.kind === 'area') && tool.id === 'select') {
      const m = toMap(toSheet(e));
      pushUndo();
      insertVertex(o, m);
      renderObjects(); save();
    }
  });

  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const p = toSheet(e);
    zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018)));
  }, { passive: false });

  function insertVertex(o, m) {
    const pts = o.pts;
    let bi = 0, bd = 1e9;
    const n = pts.length, segs = o.kind === 'area' ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const sx = b[0] - a[0], sy = b[1] - a[1], L2 = sx * sx + sy * sy || 1;
      const tt = clamp(((m.x - a[0]) * sx + (m.y - a[1]) * sy) / L2, 0, 1);
      const d = Math.hypot(a[0] + tt * sx - m.x, a[1] + tt * sy - m.y);
      if (d < bd) { bd = d; bi = i; }
    }
    pts.splice(bi + 1, 0, [+m.x.toFixed(2), +m.y.toFixed(2)]);
  }

  function moveObject(o, dx, dy) {
    if (o.pts) o.pts = o.pts.map(p => [+(p[0] + dx).toFixed(2), +(p[1] + dy).toFixed(2)]);
    if (o.path) o.path = o.path.map(p => [+(p[0] + dx).toFixed(2), +(p[1] + dy).toFixed(2)]);
    if ('x' in o) { o.x += dx; o.y += dy; }
    if (o.kind === 'clabel') o.snap = snapToContour(o.x, o.y, 3) || o.snap;
  }

  function snapSummit(x, y, r) {
    let bx = x, by = y, bh = heightAt(x, y);
    const ci = Math.round(x / CELL), cj = Math.round(y / CELL), R = Math.ceil(r / CELL);
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= N || j >= N || di * di + dj * dj > R * R) continue;
      const v = D.disp[j * N + i];
      if (v > bh) { bh = v; bx = i * CELL; by = j * CELL; }
    }
    return { x: bx, y: by };
  }

  function finishDrawing() {
    const d = drawing;
    drawing = null;
    if (d && d.pts.length >= (d.kind === 'area' ? 3 : 2)) {
      pushUndo();
      const o = { id: S.nextId++, kind: d.kind, type: d.type, pts: d.pts, smooth: d.smooth };
      S.objects.push(o);
      renderObjects(); select(o.id); save();
    } else renderOverlay();
  }

  function deleteSelected() {
    if (!selected) return;
    pushUndo();
    S.objects = S.objects.filter(o => o.id !== selected);
    selected = null;
    renderObjects(); renderProps(); save();
  }

  function duplicateSelected() {
    const o = byId(selected);
    if (!o) return;
    pushUndo();
    const c = JSON.parse(JSON.stringify(o));
    delete c.snap; delete c.auto;
    c.id = S.nextId++;
    moveObject(c, 2, 2);
    S.objects.push(c);
    renderObjects(); select(c.id); save();
  }

  // ---------- Keyboard ----------
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'); };
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !typing()) {
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
      if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); return; }
      if (k === 'd' && selected) { e.preventDefault(); duplicateSelected(); return; }
      return;
    }
    if (typing()) {
      if (e.key === 'Escape') document.activeElement.blur();
      return;
    }
    if (e.key === ' ') { spaceDown = true; vp.classList.add('tool-pan'); e.preventDefault(); return; }
    if (e.key === 'Escape') { if (drawing) { drawing = null; renderOverlay(); } else select(null); return; }
    if (e.key === 'Enter' && drawing) { finishDrawing(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { e.preventDefault(); deleteSelected(); return; }
    if (e.key.startsWith('Arrow') && selected) {
      const o = byId(selected);
      if (!o) return;
      e.preventDefault();
      beginEdit('nudge' + o.id);
      const s = e.shiftKey ? 1 : 0.2;
      moveObject(o, e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0, e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0);
      renderObjects(); save();
      return;
    }
    if (e.key === '+' || e.key === '=') { zoomAt(view.x + view.w / 2, view.y + view.h / 2, 1.25); return; }
    if (e.key === '-') { zoomAt(view.x + view.w / 2, view.y + view.h / 2, 0.8); return; }
    if (e.key === '[') { tool.brushSize = Math.max(2, tool.brushSize - 1); renderToolOpts(); renderOverlay(); return; }
    if (e.key === ']') { tool.brushSize = Math.min(40, tool.brushSize + 1); renderToolOpts(); renderOverlay(); return; }
    const def = TOOLS.find(x => x !== 'sep' && x.key === e.key.toLowerCase());
    if (def && !e.altKey) setTool(def.id);
  });
  document.addEventListener('keyup', e => { if (e.key === ' ') { spaceDown = false; vp.classList.toggle('tool-pan', tool.id === 'pan'); } });

  // ---------- Status line ----------
  let statusText = '';
  function status(s) { statusText = s; $('status').textContent = s; }
  function showCursorStatus(m) {
    if (m.x < 0 || m.y < 0 || m.x > MS || m.y > MS || !D) { $('status').textContent = statusText; return; }
    const E = 490 + m.x / 10, Nk = 10 - m.y / 10;
    const nTxt = Nk >= 0 ? Nk.toFixed(2) : (10000 + Nk).toFixed(2);
    const h = heightAt(m.x, m.y);
    const lang = S.sheet.lang;
    const ns = lang === 'cs' ? ['s. š.', 'j. š.'] : ['N', 'S'], ew = lang === 'cs' ? ['v. d.', 'z. d.'] : ['E', 'W'];
    $('status').textContent = `E ${E.toFixed(2)} km  N ${nTxt} km  ·  ${dms(latAt(m.y), ...ns)}  ${dms(lonAt(m.x), ...ew)}  ·  ${D.hyd.sea[Math.round(m.y / CELL) * N + Math.round(m.x / CELL)] ? t('sea') : Math.round(h) + ' m'}`;
  }

  // ---------- Properties panel ----------
  function field(label, html, wide) { return `<label${wide ? ' class="wide"' : ''}>${esc(t(label))}${html}</label>`; }

  function lineStats(o) {
    const pts = o.smooth ? C.sampleSmooth(o.pts, o.kind === 'area', 0.5) : o.pts;
    let len = 0, maxG = 0;
    const H = pts.map(p => heightAt(p[0], p[1]));
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    // grade over ~100 m windows
    let acc = 0, j = 0;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(acc); }
    for (let i = 0; i < pts.length; i++) {
      while (j < pts.length - 1 && cum[j] - cum[i] < 1) j++;
      const dist = (cum[j] - cum[i]) * 100;
      if (dist > 50) maxG = Math.max(maxG, Math.abs(H[j] - H[i]) / dist * 100);
    }
    let area = 0;
    if (o.kind === 'area') { for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; } area = Math.abs(area) / 2 / 100; }
    return { km: len / 10, maxG, area };
  }

  function renderProps() {
    const box = $('props');
    const o = selected ? byId(selected) : null;
    if (!o) {
      box.innerHTML = `<p class="hint">${esc(t('Nothing selected. Use the Select tool and click a name, symbol, road or building.'))}</p>`;
      return;
    }
    let h = '';
    const del = `<div class="btn-row"><button type="button" class="small" id="p-dup">${esc(t('Duplicate'))}</button><button type="button" class="small danger" id="p-del">${esc(t('Delete'))}</button></div>`;
    switch (o.kind) {
      case 'label':
        h += `<p class="kind">${esc(t('Name'))}</p><div class="fields">`;
        h += field('Text', `<span class="inline"><input id="p-text" value="${esc(o.text)}"><button type="button" class="small icon-btn" id="p-dice" title="${esc(t('New name'))}">⚄</button></span>`, true);
        h += field('Kind', selectHtml('p-style', STYLE_ORDER.map(k => [k, STYLES[k].name]), o.style), true);
        if (!o.path) h += field('Rotation', `<input type="range" id="p-rot" min="-90" max="90" step="1" value="${Math.round(o.rot || 0)}">`, true);
        h += `</div>`;
        if (o.path) h += `<div class="btn-row" style="margin-bottom:8px"><button type="button" class="small" id="p-straight">${esc(t('Straight text'))}</button></div>`;
        h += `<p class="hint">${esc(t('Font, size and colour come from the kind of name, so every name of one kind looks the same.'))}</p>`;
        break;
      case 'spot':
        h += `<p class="kind">${esc(t('Spot height'))}: <span id="p-elev">${Math.round(heightAt(o.x, o.y))}</span> m</p><div class="fields">`;
        h += field('Name', `<span class="inline"><input id="p-name" value="${esc(o.name || '')}"><button type="button" class="small icon-btn" id="p-dice" title="${esc(t('New name'))}">⚄</button></span>`, true);
        h += field('Label position', selectHtml('p-place', [['r', 'Right'], ['l', 'Left'], ['t', 'Above'], ['b', 'Below']], o.place || 'r'), true);
        h += `</div><p class="hint">${esc(t('When you drop it, the point jumps to the highest place nearby. Hold Shift to place it exactly.'))}</p>`;
        break;
      case 'clabel':
        h += `<p class="kind">${esc(t('Contour number'))}: ${o.snap ? o.snap.level : '—'} m</p>`;
        h += `<p class="hint">${esc(t('Drag it along a contour. It turns so the top of the digits faces uphill.'))}</p>`;
        break;
      case 'symbol':
        h += `<p class="kind">${esc(t('Symbol'))}</p><div class="fields">`;
        h += field('Symbol', selectHtml('p-symbol', SYMBOL_ORDER.map(k => [k, SYMBOLS[k].name]), o.type), true);
        h += `</div>`;
        break;
      case 'block':
        h += `<p class="kind">${esc(t('Building'))}</p><div class="fields">`;
        h += field('Width (mm)', `<input type="number" id="p-w" min="0.3" max="10" step="0.1" value="${o.w}">`);
        h += field('Depth (mm)', `<input type="number" id="p-h" min="0.3" max="10" step="0.1" value="${o.h}">`);
        h += field('Rotation', `<input type="range" id="p-brot" min="-90" max="90" step="1" value="${Math.round(o.rot || 0)}">`, true);
        h += `</div>`;
        break;
      case 'line':
      case 'area': {
        const st = lineStats(o);
        const isLine = o.kind === 'line';
        h += `<p class="kind">${esc(t(isLine ? 'Road / line' : 'Area'))}</p><div class="fields">`;
        h += field('Type', isLine ? selectHtml('p-ltype', LINE_ORDER.map(k => [k, LINES[k].name]), o.type) : selectHtml('p-atype', AREA_ORDER.map(k => [k, AREAS[k].name]), o.type), true);
        h += `<label class="wide" style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" id="p-smooth"${o.smooth ? ' checked' : ''}> ${esc(t('Smooth curve'))}</label>`;
        h += `</div><p class="hint" id="p-stats">`;
        h += isLine
          ? esc(t('Length {km} km · steepest {g} %', { km: st.km.toFixed(2), g: st.maxG.toFixed(0) })) + (st.maxG > 12 && /road/.test(o.type) ? ' — ' + esc(t('too steep for a road, add bends')) : '')
          : esc(t('Area {a} km²', { a: st.area.toFixed(2) }));
        h += `</p><p class="hint">${esc(t('Drag the points to reshape. Double-click the line to add a point, Alt+click a point to remove it.'))}</p>`;
        break;
      }
    }
    box.innerHTML = h + del;
    const on = (id, ev, f) => { const el = $(id); if (el) el.addEventListener(ev, () => f(el)); };
    const upd = (key, f) => el => { beginEdit(key + o.id); f(el); renderObjects(); save(); };
    on('p-text', 'input', upd('text', el => { o.text = el.value; delete o.auto; }));
    on('p-style', 'change', upd('style', el => { o.style = el.value; }));
    on('p-rot', 'input', upd('rot', el => { o.rot = +el.value; }));
    on('p-straight', 'click', upd('straight', () => {
      const mid = o.path[Math.floor(o.path.length / 2)];
      const a = o.path[0], b = o.path[o.path.length - 1];
      o.x = mid[0]; o.y = mid[1];
      o.rot = Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI);
      delete o.path; renderProps();
    }));
    on('p-dice', 'click', upd('dice', () => {
      if (o.kind === 'label') { o.text = defaultText(o.style); $('p-text').value = o.text; }
      else { o.name = newName(); $('p-name').value = o.name; }
      lastEditKey = null;
    }));
    on('p-name', 'input', upd('name', el => { o.name = el.value; }));
    on('p-place', 'change', upd('place', el => { o.place = el.value; }));
    on('p-symbol', 'change', upd('symbol', el => { o.type = el.value; }));
    on('p-w', 'input', upd('w', el => { o.w = clamp(+el.value || 0.3, 0.3, 10); }));
    on('p-h', 'input', upd('h', el => { o.h = clamp(+el.value || 0.3, 0.3, 10); }));
    on('p-brot', 'input', upd('brot', el => { o.rot = +el.value; }));
    on('p-ltype', 'change', upd('ltype', el => { o.type = el.value; renderProps(); }));
    on('p-atype', 'change', upd('atype', el => { o.type = el.value; }));
    on('p-smooth', 'change', upd('smooth', el => { o.smooth = el.checked; renderProps(); }));
    on('p-del', 'click', deleteSelected);
    on('p-dup', 'click', duplicateSelected);
  }

  // ---------- Side panel controls ----------
  const GEN_FIELDS = [
    ['g-maxH', 'maxH', v => `${v} m`],
    ['g-land', 'land', v => `${v} %`],
    ['g-coast', 'coast', v => `${v} %`],
    ['g-rugged', 'rugged', v => `${v} %`],
  ];

  function syncInputs() {
    $('g-seed').value = S.gen.seed;
    for (const [id, key, fmt] of GEN_FIELDS) { $(id).value = S.gen[key]; $('o-' + key).textContent = fmt(S.gen[key]); }
    $('g-lowland').value = String(S.gen.lowland);
    $('g-shape').value = S.gen.shape || 'random';
    $('g-towns').value = S.gen.towns; $('o-towns').textContent = S.gen.towns || t('none');
    $('g-lakes').value = String(S.gen.lakes);
    $('h-density').value = S.hyd.density; $('o-density').textContent = `${S.hyd.density}`;
    $('h-carve').value = S.hyd.carve; $('o-carve').textContent = `${S.hyd.carve} %`;
    $('c-interval').value = S.con.interval; $('c-index').value = S.con.index;
    $('c-numbers').value = S.con.numbers; $('o-numbers').textContent = S.con.numbers;
    $('c-spots').value = S.con.spots; $('o-spots').textContent = S.con.spots;
    $('s-name').value = S.sheet.name; $('s-n').value = S.sheet.n; $('s-lang').value = S.sheet.lang;
    $('s-author').value = S.sheet.author; $('s-note').value = S.sheet.note;
    updateMeridianOut();
    for (const [k] of LAYERS) { const el = $('ly-' + k); if (el) el.checked = !!S.layers[k]; }
  }

  function updateMeridianOut() {
    $('o-merid').textContent = `λ = ${dms(lambda0(), ...(LANG === 'cs' ? ['v. d.', 'z. d.'] : ['E', 'W'])).replace(/°00′00″/, '°')} · ${t('zone')} ${zone()}`;
  }

  function bindControls() {
    for (const [id, key, fmt] of GEN_FIELDS) {
      $(id).addEventListener('input', () => { S.gen[key] = +$(id).value; $('o-' + key).textContent = fmt(S.gen[key]); save(); });
    }
    $('g-seed').addEventListener('change', () => { S.gen.seed = (parseInt($('g-seed').value, 10) >>> 0) || 1; $('g-seed').value = S.gen.seed; save(); });
    $('g-dice').addEventListener('click', () => { S.gen.seed = Math.floor(Math.random() * 1e6); $('g-seed').value = S.gen.seed; });
    $('g-lowland').addEventListener('change', () => { S.gen.lowland = +$('g-lowland').value; save(); });
    $('g-shape').addEventListener('change', () => { S.gen.shape = $('g-shape').value; save(); });
    $('g-towns').addEventListener('input', () => { S.gen.towns = +$('g-towns').value; $('o-towns').textContent = S.gen.towns || t('none'); save(); });
    $('g-settle').addEventListener('click', () => {
      pushUndo();
      autoSettlements();
      autoContourNumbers();
      renderAll(); renderProps(); save();
    });
    $('g-lakes').addEventListener('change', () => { S.gen.lakes = +$('g-lakes').value; save(); });
    $('g-generate').addEventListener('click', () => {
      pushUndo();
      S.gen.seed = (parseInt($('g-seed').value, 10) >>> 0) || 1;
      selected = null;
      generate(true);
      renderAll(); renderProps(); save();
    });

    const rehydro = () => { deriveAll(); renderAll(); save(); };
    $('h-density').addEventListener('input', () => { S.hyd.density = +$('h-density').value; $('o-density').textContent = S.hyd.density; });
    $('h-density').addEventListener('change', rehydro);
    $('h-carve').addEventListener('input', () => { S.hyd.carve = +$('h-carve').value; $('o-carve').textContent = `${S.hyd.carve} %`; });
    $('h-carve').addEventListener('change', rehydro);
    $('c-interval').addEventListener('change', () => { S.con.interval = $('c-interval').value; deriveContours(); renderAll(); save(); });
    $('c-index').addEventListener('change', () => { S.con.index = $('c-index').value; deriveContours(); renderAll(); save(); });
    $('c-numbers').addEventListener('input', () => { S.con.numbers = +$('c-numbers').value; $('o-numbers').textContent = S.con.numbers; });
    $('c-spots').addEventListener('input', () => { S.con.spots = +$('c-spots').value; $('o-spots').textContent = S.con.spots; });
    $('c-replace').addEventListener('click', () => { pushUndo(); autoContourNumbers(); renderAll(); save(); });
    $('c-numbers').addEventListener('change', () => { pushUndo(); autoContourNumbers(); renderAll(); save(); });
    $('c-respot').addEventListener('click', () => { pushUndo(); autoSpots(); renderAll(); save(); });
    $('c-spots').addEventListener('change', () => { pushUndo(); autoSpots(); renderAll(); save(); });
    $('v-regen').addEventListener('click', () => { pushUndo(); S.veg = C.vegetation(S.terrain, D.hyd, S.gen.seed); deriveVeg(); renderAll(); save(); });
    $('n-auto').addEventListener('click', () => { pushUndo(); autoNames(); renderAll(); save(); });

    $('s-name').addEventListener('input', () => { S.sheet.name = $('s-name').value; renderSheet(); save(); });
    $('s-name-dice').addEventListener('click', () => { S.sheet.name = newName(); $('s-name').value = S.sheet.name; renderSheet(); save(); });
    $('s-n').addEventListener('input', () => {
      const n = parseInt($('s-n').value, 10);
      if (Number.isNaN(n)) return;
      S.sheet.n = clamp(n, -29, 28);
      updateMeridianOut(); renderSheet(); save();
    });
    $('s-n').addEventListener('change', () => { $('s-n').value = S.sheet.n; });
    $('s-lang').addEventListener('change', () => { S.sheet.lang = $('s-lang').value; renderSheet(); save(); });
    $('s-author').addEventListener('input', () => { S.sheet.author = $('s-author').value; renderSheet(); updateChecks(); save(); });
    $('s-note').addEventListener('input', () => { S.sheet.note = $('s-note').value; renderSheet(); save(); });

    $('layers').innerHTML = LAYERS.map(([k, l]) => `<label><input type="checkbox" id="ly-${k}"${S.layers[k] ? ' checked' : ''}> ${esc(t(l))}</label>`).join('');
    for (const [k] of LAYERS) $('ly-' + k).addEventListener('change', () => { S.layers[k] = $('ly-' + k).checked; renderTerrain(); renderObjects(); save(); });

    $('v-undo').addEventListener('click', undo);
    $('v-redo').addEventListener('click', redo);
    $('v-in').addEventListener('click', () => zoomAt(view.x + view.w / 2, view.y + view.h / 2, 1.3));
    $('v-out').addEventListener('click', () => zoomAt(view.x + view.w / 2, view.y + view.h / 2, 1 / 1.3));
    $('v-fit').addEventListener('click', fitSheet);
    $('v-fit-map').addEventListener('click', fitMap);

    $('f-svg').addEventListener('click', () => download(exportSVG(), 'image/svg+xml', fileBase() + '.svg'));
    $('f-png').addEventListener('click', exportPNG);
    $('f-print').addEventListener('click', () => {
      $('print-root').innerHTML = exportSVG();
      window.print();
      setTimeout(() => { $('print-root').innerHTML = ''; }, 500);
    });
    $('f-save').addEventListener('click', () => download(JSON.stringify(serialize()), 'application/json', fileBase() + '.json'));
    $('f-open').addEventListener('click', () => $('f-file').click());
    $('f-file').addEventListener('change', async () => {
      const f = $('f-file').files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        pushUndo();
        deserialize(data);
        selected = null;
        deriveAll(); syncInputs(); renderAll(); renderProps(); save();
      } catch (err) {
        status(t('This file is not an island project.'));
      }
      $('f-file').value = '';
    });
  }

  // ---------- Export ----------
  const fileBase = () => 'ostrov-' + ((S.sheet.name || 'mapa').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').toLowerCase());

  function exportSVG() {
    const clone = svg.cloneNode(true);
    clone.querySelector('#L-overlay').remove();
    clone.removeAttribute('id');
    clone.removeAttribute('data-no-i18n');
    clone.removeAttribute('style');
    clone.setAttribute('viewBox', `0 0 ${SHEET_W} ${SHEET_H}`);
    clone.setAttribute('width', `${SHEET_W}mm`);
    clone.setAttribute('height', `${SHEET_H}mm`);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    clone.querySelectorAll('[data-id]').forEach(el => el.removeAttribute('data-id'));
    clone.querySelectorAll('[pointer-events]').forEach(el => el.removeAttribute('pointer-events'));
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
  }

  function download(content, type, name) {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function exportPNG() {
    const dpi = 300, W = Math.round(SHEET_W / 25.4 * dpi), H = Math.round(SHEET_H / 25.4 * dpi);
    const url = URL.createObjectURL(new Blob([exportSVG()], { type: 'image/svg+xml' }));
    const img = new Image();
    status(t('Rendering PNG…'));
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url);
      cv.toBlob(b => { download(b, 'image/png', fileBase() + '.png'); status(''); }, 'image/png');
    };
    img.onerror = () => { status(t('PNG export failed. Use Export SVG instead.')); URL.revokeObjectURL(url); };
    img.src = url;
  }

  // ---------- Start ----------
  function start() {
    buildTools();
    bindControls();
    let loaded = false;
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) { deserialize(JSON.parse(raw)); loaded = true; }
    } catch { loaded = false; }
    if (!loaded) {
      S.gen.seed = Math.floor(Math.random() * 1e6);
      S.sheet.lang = LANG === 'en' ? 'en' : 'cs';
      generate(false);
    } else deriveAll();
    syncInputs();
    renderAll();
    setTool('select');
    renderProps();
    fitSheet();
    new ResizeObserver(() => applyView()).observe(vp);
    save();
  }
  start();
})();
