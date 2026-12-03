'use strict';

/*
 * Island map core: terrain generation, hydrology and contouring.
 * No DOM here, so it can be tested in Node.
 *
 * The map field is 200 × 200 mm (20 × 20 km at 1 : 100 000). Heights live on a
 * grid of N × N nodes; node (i, j) is at x = i·CELL, y = j·CELL mm from the
 * top-left corner of the map field (y grows downwards, north is up).
 */
const IslandCore = (() => {
  const N = 257;
  const SIZE = 200;
  const CELL = SIZE / (N - 1);
  const NN = N * N;
  const NB8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

  // ---------- Random numbers and noise ----------

  function rng32(seed) {
    let a = seed >>> 0 || 1;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeNoise(rnd) {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const k = Math.floor(rnd() * (i + 1));
      const tmp = p[i]; p[i] = p[k]; p[k] = tmp;
    }
    const perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const gx = [1, -1, 1, -1, 1, -1, 0, 0];
    const gy = [1, 1, -1, -1, 0, 0, 1, -1];
    const F2 = 0.5 * (Math.sqrt(3) - 1);
    const G2 = (3 - Math.sqrt(3)) / 6;
    // 2D simplex noise, roughly in [-1, 1]
    return (x, y) => {
      const s = (x + y) * F2;
      const i = Math.floor(x + s), j = Math.floor(y + s);
      const t = (i + j) * G2;
      const x0 = x - (i - t), y0 = y - (j - t);
      const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
      const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
      const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      const ii = i & 255, jj = j & 255;
      let n = 0;
      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 > 0) { const g = perm[ii + perm[jj]] & 7; t0 *= t0; n += t0 * t0 * (gx[g] * x0 + gy[g] * y0); }
      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 > 0) { const g = perm[ii + i1 + perm[jj + j1]] & 7; t1 *= t1; n += t1 * t1 * (gx[g] * x1 + gy[g] * y1); }
      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 > 0) { const g = perm[ii + 1 + perm[jj + 1]] & 7; t2 *= t2; n += t2 * t2 * (gx[g] * x2 + gy[g] * y2); }
      return 70 * n;
    };
  }

  function fbm(noise, x, y, oct) {
    let sum = 0, amp = 1, f = 1, norm = 0;
    for (let o = 0; o < oct; o++) {
      sum += amp * noise(x * f, y * f);
      norm += amp; amp *= 0.5; f *= 2.03;
    }
    return sum / norm;
  }

  // Ridged noise in [0, 1]: sharp crests along the zero lines of the noise.
  function ridged(noise, x, y, oct) {
    let sum = 0, amp = 1, f = 1, norm = 0, w = 1;
    for (let o = 0; o < oct; o++) {
      let r = 1 - Math.abs(noise(x * f, y * f));
      r *= r;
      sum += r * amp * w;
      norm += amp;
      w = Math.min(1, r * 1.6);
      amp *= 0.5; f *= 2.1;
    }
    return sum / norm;
  }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- Terrain generation ----------

  /*
   * p: { seed, shape ('random' or one of SHAPES), maxH (m), land (share of the map field, 0.5–0.75), coast (0–1),
   *      rugged (0–1), lowland (direction in degrees, 0 = east, 90 = north; -1 = random), lakes (0–4) }
   */
  function generate(p) {
    const rnd = rng32(p.seed);
    const nWarp = makeNoise(rnd), nShape = makeNoise(rnd), nMask = makeNoise(rnd), nRel = makeNoise(rnd), nLow = makeNoise(rnd);
    const ang = p.lowland >= 0 ? p.lowland * Math.PI / 180 : rnd() * Math.PI * 2;
    const dlx = Math.cos(ang), dly = Math.sin(ang);
    // Large-scale warp bends the outline a little; fine-scale warp makes bays and headlands.
    const warp = 0.05 + 0.1 * p.coast, warp2 = 0.02 + 0.1 * p.coast;
    const sx = rnd() * 100, sy = rnd() * 100;
    const base = shapeField(p.shape, rnd);

    const L = new Float32Array(NN);
    const WX = new Float32Array(NN), WY = new Float32Array(NN);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1) * 2 - 1, v = 1 - j / (N - 1) * 2;
        const wx = u + warp * fbm(nWarp, u * 1.3 + sx, v * 1.3 + sy, 3) + warp2 * fbm(nWarp, u * 4.5 - sx, v * 4.5 + 3.1, 3);
        const wy = v + warp * fbm(nWarp, u * 1.3 - sy, v * 1.3 + sx + 7.3, 3) + warp2 * fbm(nWarp, u * 4.5 + 9.7, v * 4.5 - sy, 3);
        let l = 1.6 * base(wx, wy) + 0.12 * fbm(nShape, wx * 2.4 + sx, wy * 2.4, 5)
          + p.coast * (0.16 * fbm(nShape, wx * 4.2 - 13, wy * 4.2 + 5, 3) + 0.09 * fbm(nShape, u * 9 + 31, v * 9 - 17, 3));
        // keep the map edge as sea; rounded corners and warped coordinates avoid straight coasts
        const ex = wx * 1.04, ey = wy * 1.04;
        const edge = Math.pow(ex ** 4 + ey ** 4, 0.25);
        if (edge > 0.84) l -= ((edge - 0.84) / 0.16) ** 2 * 1.2;
        const hard = Math.max(Math.abs(u), Math.abs(v));
        if (hard > 0.92) l -= ((hard - 0.92) / 0.08) ** 2 * 3;
        const k = j * N + i;
        L[k] = l; WX[k] = wx; WY[k] = wy;
      }
    }

    // Threshold so the island covers the requested share of the map field
    const sorted = Float32Array.from(L).sort();
    const thr = sorted[Math.floor((1 - p.land) * NN)];
    let dmax = 0;
    for (let k = 0; k < NN; k++) { L[k] -= thr; if (L[k] > dmax) dmax = L[k]; }

    const h = new Float32Array(NN);
    let hmax = 0;
    const sharp = 1 + 1.6 * p.rugged;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        const d = L[k];
        if (d <= 0) { h[k] = d / dmax * 600 - 2; continue; }
        const u = i / (N - 1) * 2 - 1, v = 1 - j / (N - 1) * 2;
        const s = u * dlx + v * dly + 0.25 * fbm(nMask, u * 1.8, v * 1.8, 3);
        const mount = smooth(0.35, -0.35, s);
        const rel = Math.pow(ridged(nRel, WX[k] * 2.3 + 50, WY[k] * 2.3, 5), sharp);
        const dn = d / dmax;
        const low = 0.05 + 0.025 * fbm(nLow, u * 6, v * 6, 2);
        h[k] = Math.pow(dn, 0.85) * (low + mount * (0.25 + 0.75 * rel)) + 0.6 * mount * Math.pow(dn, 2) * rel;
        if (h[k] > hmax) hmax = h[k];
      }
    }
    for (let k = 0; k < NN; k++) if (h[k] > 0) h[k] = Math.max(0.6, h[k] / hmax * p.maxH);
    cleanup(h, false);
    fillPits(h, 0.25);

    // Basins for lakes
    for (let n = 0; n < (p.lakes | 0); n++) {
      for (let tries = 0; tries < 200; tries++) {
        const i = 20 + Math.floor(rnd() * (N - 40)), j = 20 + Math.floor(rnd() * (N - 40));
        const k0 = j * N + i;
        if (h[k0] < 0.06 * p.maxH || h[k0] > 0.55 * p.maxH) continue;
        const rad = 5 + rnd() * 6, depth = 25 + rnd() * 35, base = h[k0];
        const R = Math.ceil(rad * 2.2);
        for (let dj = -R; dj <= R; dj++) {
          for (let di = -R; di <= R; di++) {
            const ii = i + di, jj = j + dj;
            if (ii < 1 || jj < 1 || ii >= N - 1 || jj >= N - 1) continue;
            const k = jj * N + ii;
            if (h[k] <= 0) continue;
            const g = Math.exp(-(di * di + dj * dj) / (rad * rad));
            const target = base + (h[k] - base) * (1 - g) - depth * g;
            h[k] = Math.max(1, Math.min(h[k], target));
          }
        }
        break;
      }
    }

    cleanup(h, true);
    return h;
  }

  // ---------- Island outlines ----------
  const SHAPES = ['round', 'long', 'lobes', 'crescent', 'branched'];

  // Returns f(x, y) in map units (-1…1): positive inside the basic outline, falling off outside.
  function shapeField(shape, rnd) {
    if (!SHAPES.includes(shape)) shape = SHAPES[Math.floor(rnd() * SHAPES.length)];
    const pos = [], neg = [];
    const disc = (x, y, r, el = 1, a = 0) => ({ x, y, r, el, c: Math.cos(a), s: Math.sin(a) });
    const seg = (ax, ay, bx, by, r) => ({ ax, ay, bx, by, r, seg: true });
    const ang = rnd() * Math.PI * 2;
    // Each outline already covers about half of the field, so the coast follows the
    // template instead of being pushed out to the map edge.
    const diag = () => Math.PI / 4 + Math.floor(rnd() * 4) * Math.PI / 2 + (rnd() - 0.5) * 0.5;
    switch (shape) {
      case 'round':
        pos.push(disc((rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.1, 0.8, 1.1 + rnd() * 0.25, diag()));
        break;
      case 'long': {
        // diagonal, often bent like a boomerang
        const a = diag();
        const L = 0.9 + rnd() * 0.1, bend = (rnd() < 0.5 ? -1 : 1) * (0.15 + rnd() * 0.3);
        const c = Math.cos(a), sn = Math.sin(a);
        const mx = -sn * bend, my = c * bend;
        pos.push(seg(-c * L, -sn * L, mx, my, 0.4 + rnd() * 0.06));
        pos.push(seg(mx, my, c * L, sn * L, 0.38 + rnd() * 0.06));
        break;
      }
      case 'lobes': {
        const n = 2 + (rnd() < 0.5 ? 1 : 0);
        const a0 = n === 2 ? diag() : ang;
        for (let i = 0; i < n; i++) {
          const a = a0 + i * Math.PI * 2 / n + (rnd() - 0.5) * 0.4;
          const R = n === 2 ? 0.46 : 0.45;
          pos.push(disc(Math.cos(a) * R, Math.sin(a) * R, (n === 2 ? 0.56 : 0.47) + rnd() * 0.06, 1 + rnd() * 0.25, rnd() * 3));
        }
        break;
      }
      case 'crescent':
        pos.push(disc(-Math.cos(ang) * 0.06, -Math.sin(ang) * 0.06, 0.95, 1 + rnd() * 0.15, ang));
        neg.push(disc(Math.cos(ang) * 0.8, Math.sin(ang) * 0.8, 0.5 + rnd() * 0.1));
        break;
      case 'branched': {
        pos.push(disc(0, 0, 0.5, 1 + rnd() * 0.2, ang));
        const n = 3 + Math.floor(rnd() * 3);
        for (let i = 0; i < n; i++) {
          const a = ang + i * Math.PI * 2 / n + (rnd() - 0.5) * 0.6;
          const L = 0.88 + rnd() * 0.12;
          pos.push(seg(0, 0, Math.cos(a) * L, Math.sin(a) * L, 0.22 + rnd() * 0.1));
        }
        break;
      }
    }
    const val = (o, x, y) => {
      let d;
      if (o.seg) {
        const dx = o.bx - o.ax, dy = o.by - o.ay;
        const t = clamp(((x - o.ax) * dx + (y - o.ay) * dy) / (dx * dx + dy * dy), 0, 1);
        d = Math.hypot(x - o.ax - t * dx, y - o.ay - t * dy);
      } else {
        const px = x - o.x, py = y - o.y;
        d = Math.hypot((px * o.c - py * o.s) / o.el, (px * o.s + py * o.c) * o.el);
      }
      return 1 - d / o.r;
    };
    const K = 0.12;
    return (x, y) => {
      let sum = 0;
      for (const o of pos) sum += Math.exp(val(o, x, y) / K);
      let f = K * Math.log(sum);
      for (const o of neg) f -= 1.4 * Math.max(0, val(o, x, y) + 0.15);
      return f * 0.6;
    };
  }

  // Keep the map edge as sea, lift isolated below-sea land and (optionally) drop tiny islets.
  function cleanup(h, dropIslets) {
    for (let i = 0; i < N; i++) {
      for (const k of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (h[k] > -5) h[k] = -5;
    }
    const sea = seaMask(h);
    for (let k = 0; k < NN; k++) if (!sea[k] && h[k] <= 0) h[k] = 0.6;
    if (!dropIslets) return;
    const comp = new Int32Array(NN).fill(-1);
    const sizes = [];
    const stack = [];
    for (let k = 0; k < NN; k++) {
      if (sea[k] || comp[k] >= 0) continue;
      const id = sizes.length;
      let size = 0;
      comp[k] = id; stack.push(k);
      while (stack.length) {
        const c = stack.pop(); size++;
        const ci = c % N, cj = (c - ci) / N;
        for (const [di, dj] of NB8) {
          const ii = ci + di, jj = cj + dj;
          if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
          const n = jj * N + ii;
          if (!sea[n] && comp[n] < 0) { comp[n] = id; stack.push(n); }
        }
      }
      sizes.push(size);
    }
    const biggest = sizes.indexOf(Math.max(...sizes));
    for (let k = 0; k < NN; k++) {
      const c = comp[k];
      if (c >= 0 && c !== biggest && sizes[c] < 60) h[k] = -2;
    }
  }

  // Sea = water below 0 m connected to the map edge.
  function seaMask(h) {
    const sea = new Uint8Array(NN);
    const q = new Int32Array(NN);
    let qh = 0, qt = 0;
    for (let i = 0; i < N; i++) {
      for (const k of [i, (N - 1) * N + i, i * N, i * N + N - 1]) {
        if (!sea[k] && h[k] <= 0) { sea[k] = 1; q[qt++] = k; }
      }
    }
    while (qh < qt) {
      const c = q[qh++];
      const ci = c % N, cj = (c - ci) / N;
      for (let d = 0; d < 4; d++) {
        const ii = ci + NB8[d][0], jj = cj + NB8[d][1];
        if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const n = jj * N + ii;
        if (!sea[n] && h[n] <= 0) { sea[n] = 1; q[qt++] = n; }
      }
    }
    return sea;
  }

  // ---------- Hydrology ----------

  // Fill closed depressions on land so water can always run off (slight slope eps per node).
  function fillPits(h, eps) {
    const sea = seaMask(h);
    const key = new Float64Array(NN);
    const closed = new Uint8Array(NN);
    const heap = Heap(key);
    for (let k = 0; k < NN; k++) {
      key[k] = h[k];
      if (sea[k]) { closed[k] = 1; key[k] = 0; heap.push(k); }
    }
    while (heap.size) {
      const c = heap.pop();
      const ci = c % N, cj = (c - ci) / N;
      for (const [di, dj] of NB8) {
        const ii = ci + di, jj = cj + dj;
        if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const n = jj * N + ii;
        if (closed[n]) continue;
        closed[n] = 1;
        if (key[n] <= key[c] + eps) key[n] = key[c] + eps;
        h[n] = key[n];
        heap.push(n);
      }
    }
  }

  // Binary min-heap of node indices keyed by a Float64Array.
  function Heap(key) {
    const a = new Int32Array(NN);
    let n = 0;
    return {
      get size() { return n; },
      push(v) {
        let i = n++;
        a[i] = v;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (key[a[p]] <= key[a[i]]) break;
          const tmp = a[p]; a[p] = a[i]; a[i] = tmp; i = p;
        }
      },
      pop() {
        const top = a[0];
        a[0] = a[--n];
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < n && key[a[l]] < key[a[m]]) m = l;
          if (r < n && key[a[r]] < key[a[m]]) m = r;
          if (m === i) break;
          const tmp = a[m]; a[m] = a[i]; a[i] = tmp; i = m;
        }
        return top;
      },
    };
  }

  /*
   * opts: { threshold: catchment in cells that starts a river, carve: 0–1 }
   * Returns sea mask, filled surface, lakes, flow, rivers and the display surface
   * used for contours (depressions filled, lakes flat, valleys cut in along rivers).
   */
  function hydrology(h, opts) {
    const sea = seaMask(h);
    const F = new Float64Array(NN);
    const closed = new Uint8Array(NN);
    const heap = Heap(F);
    const order = new Int32Array(NN);
    let on = 0;
    for (let k = 0; k < NN; k++) {
      if (sea[k]) { F[k] = Math.min(h[k], 0); continue; }
      F[k] = Math.max(h[k], 0.5);
    }
    // Seed the flood with sea nodes that touch land
    for (let k = 0; k < NN; k++) {
      if (!sea[k]) continue;
      closed[k] = 1;
      const ci = k % N, cj = (k - ci) / N;
      let coast = false;
      for (const [di, dj] of NB8) {
        const ii = ci + di, jj = cj + dj;
        if (ii >= 0 && jj >= 0 && ii < N && jj < N && !sea[jj * N + ii]) { coast = true; break; }
      }
      if (coast) { F[k] = 0; heap.push(k); }
    }
    const EPS = 1e-3;
    while (heap.size) {
      const c = heap.pop();
      if (!sea[c]) order[on++] = c;
      const ci = c % N, cj = (c - ci) / N;
      for (const [di, dj] of NB8) {
        const ii = ci + di, jj = cj + dj;
        if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const n = jj * N + ii;
        if (closed[n]) continue;
        closed[n] = 1;
        if (F[n] <= F[c] + EPS) F[n] = F[c] + EPS;
        heap.push(n);
      }
    }

    // Flow direction: steepest descent on the filled surface
    const rec = new Int32Array(NN).fill(-1);
    for (let k = 0; k < NN; k++) {
      if (sea[k]) continue;
      const ci = k % N, cj = (k - ci) / N;
      let best = -1, bs = 0;
      for (const [di, dj] of NB8) {
        const ii = ci + di, jj = cj + dj;
        if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const n = jj * N + ii;
        const s = (F[k] - F[n]) / (di && dj ? Math.SQRT2 : 1);
        if (s > bs) { bs = s; best = n; }
      }
      rec[k] = best;
    }

    // Lakes: filled water deeper than 2 m in groups of at least 8 nodes
    const lake = new Uint8Array(NN);
    const deep = new Uint8Array(NN);
    for (let k = 0; k < NN; k++) if (!sea[k] && F[k] - Math.max(h[k], 0.5) > 2) deep[k] = 1;
    const seen = new Uint8Array(NN);
    const stack = [];
    const lakes = [];
    for (let k = 0; k < NN; k++) {
      if (!deep[k] || seen[k]) continue;
      const cells = [];
      seen[k] = 1; stack.push(k);
      while (stack.length) {
        const c = stack.pop(); cells.push(c);
        const ci = c % N, cj = (c - ci) / N;
        for (const [di, dj] of NB8) {
          const ii = ci + di, jj = cj + dj;
          if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
          const n = jj * N + ii;
          if (deep[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
        }
      }
      if (cells.length >= 8) {
        let lvl = 0;
        for (const c of cells) { lake[c] = 1; lvl = Math.max(lvl, F[c]); }
        lakes.push({ level: lvl, size: cells.length });
      }
    }

    // Flow accumulation (cells), processed from the highest node down
    const acc = new Float32Array(NN);
    for (let o = on - 1; o >= 0; o--) {
      const c = order[o];
      acc[c] += 1;
      if (rec[c] >= 0) acc[rec[c]] += acc[c];
    }

    // River network
    const thr = opts.threshold;
    const isRiver = new Uint8Array(NN);
    for (let k = 0; k < NN; k++) if (!sea[k] && !lake[k] && acc[k] >= thr) isRiver[k] = 1;
    const up = new Uint8Array(NN);
    const fromLake = new Int32Array(NN).fill(-1);
    for (let k = 0; k < NN; k++) {
      const r = rec[k];
      if (r < 0 || !isRiver[r]) continue;
      if (isRiver[k]) up[r]++;
      else if (lake[k]) fromLake[r] = k;
    }
    const rivers = [];
    const mouths = [];
    const pt = k => { const i = k % N; return [i * CELL, (k - i) / N * CELL]; };
    for (let k = 0; k < NN; k++) {
      if (!isRiver[k] || up[k] === 1) continue;
      const pts = [], accs = [];
      if (up[k] === 0 && fromLake[k] >= 0) { pts.push(pt(fromLake[k])); accs.push(acc[k]); }
      let c = k;
      pts.push(pt(c)); accs.push(acc[c]);
      let end = 'junction';
      for (let guard = 0; guard < NN; guard++) {
        const d = rec[c];
        if (d < 0) { end = 'sink'; break; }
        if (sea[d]) {
          // end the river where it crosses the coastline
          const a = Math.max(h[c], 0.5), b = Math.min(h[d], -0.01);
          const t = clamp(a / (a - b), 0, 1);
          const p0 = pt(c), p1 = pt(d);
          pts.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]);
          accs.push(acc[c]);
          end = 'sea';
          mouths.push(pts[pts.length - 1]);
          break;
        }
        pts.push(pt(d)); accs.push(acc[d]);
        if (lake[d]) { end = 'lake'; break; }
        if (up[d] !== 1) break;
        c = d;
      }
      if (pts.length >= 2) rivers.push({ pts, accs, end, source: up[k] === 0 && fromLake[k] < 0 });
    }

    // Display surface: filled, lakes flat, valleys cut along the rivers
    const disp = new Float32Array(NN);
    const carve = new Float32Array(NN);
    if (opts.carve > 0) {
      const R = 3;
      for (let k = 0; k < NN; k++) {
        if (!isRiver[k]) continue;
        const depth = opts.carve * (4 + 5 * Math.log2(1 + acc[k] / thr));
        const ci = k % N, cj = (k - ci) / N;
        for (let dj = -R; dj <= R; dj++) {
          for (let di = -R; di <= R; di++) {
            const ii = ci + di, jj = cj + dj;
            if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
            const dist = Math.hypot(di, dj);
            if (dist > R + 0.5) continue;
            const n = jj * N + ii;
            const v = depth * (1 - dist / (R + 1));
            if (v > carve[n]) carve[n] = v;
          }
        }
      }
    }
    for (let k = 0; k < NN; k++) {
      if (sea[k]) disp[k] = Math.min(h[k], -0.5);
      else if (lake[k]) disp[k] = F[k];
      else disp[k] = Math.max(0.5, F[k] - carve[k]);
    }
    return { sea, F, lake, lakes, acc, rec, rivers, mouths, disp, carve, isRiver };
  }

  // ---------- Contours (marching squares) ----------

  const HOFF = N * (N - 1);

  function edgePoint(f, e, level) {
    if (e < HOFF) {
      const i = e % (N - 1), j = (e - i) / (N - 1);
      const a = f[j * N + i], b = f[j * N + i + 1];
      return [(i + (level - a) / (b - a)) * CELL, j * CELL];
    }
    const e2 = e - HOFF;
    const i = e2 % N, j = (e2 - i) / N;
    const a = f[j * N + i], b = f[(j + 1) * N + i];
    return [i * CELL, (j + (level - a) / (b - a)) * CELL];
  }

  // Returns polylines [{ pts: [[x, y] mm], closed }] where f crosses level.
  function contour(f, level) {
    const segA = [], segB = [];
    const T = (i, j) => j * (N - 1) + i;
    const B = (i, j) => (j + 1) * (N - 1) + i;
    const Lf = (i, j) => HOFF + j * N + i;
    const Rt = (i, j) => HOFF + j * N + i + 1;
    for (let j = 0; j < N - 1; j++) {
      for (let i = 0; i < N - 1; i++) {
        const k = j * N + i;
        const tl = f[k], tr = f[k + 1], br = f[k + N + 1], bl = f[k + N];
        const c = (tl > level ? 8 : 0) | (tr > level ? 4 : 0) | (br > level ? 2 : 0) | (bl > level ? 1 : 0);
        if (c === 0 || c === 15) continue;
        const t = T(i, j), b = B(i, j), l = Lf(i, j), r = Rt(i, j);
        switch (c) {
          case 1: case 14: segA.push(l); segB.push(b); break;
          case 2: case 13: segA.push(b); segB.push(r); break;
          case 3: case 12: segA.push(l); segB.push(r); break;
          case 4: case 11: segA.push(t); segB.push(r); break;
          case 6: case 9: segA.push(t); segB.push(b); break;
          case 7: case 8: segA.push(l); segB.push(t); break;
          case 5: case 10: {
            const hi = (tl + tr + br + bl) / 4 > level;
            if ((c === 5) === hi) { segA.push(l, b); segB.push(t, r); }
            else { segA.push(t, l); segB.push(r, b); }
            break;
          }
        }
      }
    }
    // Join segments that share an edge
    const ns = segA.length;
    const map = new Map();
    const add = (e, s) => { const v = map.get(e); if (v === undefined) map.set(e, [s]); else v.push(s); };
    for (let s = 0; s < ns; s++) { add(segA[s], s); add(segB[s], s); }
    const used = new Uint8Array(ns);
    const out = [];
    const other = (s, e) => (segA[s] === e ? segB[s] : segA[s]);
    const next = (e, s) => { const v = map.get(e); for (const x of v) if (x !== s && !used[x]) return x; return -1; };
    for (let s0 = 0; s0 < ns; s0++) {
      if (used[s0]) continue;
      used[s0] = 1;
      const fwd = [segA[s0], segB[s0]];
      let s = s0, e = segB[s0];
      for (;;) { const n = next(e, s); if (n < 0) break; used[n] = 1; e = other(n, e); fwd.push(e); s = n; }
      let closed = fwd[0] === fwd[fwd.length - 1];
      if (!closed) {
        const back = [];
        s = s0; e = segA[s0];
        for (;;) { const n = next(e, s); if (n < 0) break; used[n] = 1; e = other(n, e); back.push(e); s = n; }
        fwd.unshift(...back.reverse());
        closed = fwd[0] === fwd[fwd.length - 1];
      }
      if (closed) fwd.pop();
      out.push({ pts: fwd.map(ed => edgePoint(f, ed, level)), closed });
    }
    return out;
  }

  // ---------- Geometry helpers ----------

  function polyLength(pts, closed) {
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (closed && pts.length > 1) len += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
    return len;
  }

  function simplify(pts, tol, closed) {
    if (pts.length < 4) return pts.slice();
    const keep = new Uint8Array(pts.length);
    keep[0] = keep[pts.length - 1] = 1;
    const st = [[0, pts.length - 1]];
    const t2 = tol * tol;
    while (st.length) {
      const [a, b] = st.pop();
      const [ax, ay] = pts[a], [bx, by] = pts[b];
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      let md = -1, mi = -1;
      for (let i = a + 1; i < b; i++) {
        const [px, py] = pts[i];
        let d;
        if (L2 === 0) d = (px - ax) ** 2 + (py - ay) ** 2;
        else {
          const tt = clamp(((px - ax) * dx + (py - ay) * dy) / L2, 0, 1);
          d = (px - ax - tt * dx) ** 2 + (py - ay - tt * dy) ** 2;
        }
        if (d > md) { md = d; mi = i; }
      }
      if (md > t2) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    if (closed) keep[Math.floor(pts.length / 2)] = 1;
    return pts.filter((_, i) => keep[i]);
  }

  // Chaikin corner cutting; open lines keep their end points.
  function chaikin(pts, iter, closed) {
    let p = pts;
    for (let it = 0; it < iter; it++) {
      if (p.length < 3) return p;
      const q = [];
      const n = p.length;
      if (!closed) q.push(p[0]);
      const last = closed ? n : n - 1;
      for (let i = 0; i < last; i++) {
        const a = p[i], b = p[(i + 1) % n];
        q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
        q.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      if (!closed) q.push(p[n - 1]);
      p = q;
    }
    return p;
  }

  // SVG path through the points (Catmull-Rom as cubic Béziers).
  const fx = v => (Math.round(v * 100) / 100).toString();
  function smoothPath(pts, closed) {
    const n = pts.length;
    if (n < 2) return '';
    if (n === 2) return `M${fx(pts[0][0])} ${fx(pts[0][1])}L${fx(pts[1][0])} ${fx(pts[1][1])}`;
    const P = i => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
    let d = `M${fx(pts[0][0])} ${fx(pts[0][1])}`;
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += `C${fx(c1x)} ${fx(c1y)} ${fx(c2x)} ${fx(c2y)} ${fx(p2[0])} ${fx(p2[1])}`;
    }
    return closed ? d + 'Z' : d;
  }

  function linePath(pts, closed) {
    if (!pts.length) return '';
    let d = `M${fx(pts[0][0])} ${fx(pts[0][1])}`;
    for (let i = 1; i < pts.length; i++) d += `L${fx(pts[i][0])} ${fx(pts[i][1])}`;
    return closed ? d + 'Z' : d;
  }

  // Dense points along a Catmull-Rom curve (for measuring and intersections).
  function sampleSmooth(pts, closed, step = 0.5) {
    const n = pts.length;
    if (n < 2) return pts.slice();
    const P = i => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
    const out = [];
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const m = Math.max(1, Math.ceil(len / step));
      for (let s = 0; s < m; s++) {
        const t = s / m, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    out.push(closed ? pts[0].slice() : pts[n - 1].slice());
    return out;
  }

  // Bilinear height at map position (mm).
  function sample(f, x, y) {
    const gx = clamp(x / CELL, 0, N - 1.001), gy = clamp(y / CELL, 0, N - 1.001);
    const i = Math.floor(gx), j = Math.floor(gy), tx = gx - i, ty = gy - j;
    const k = j * N + i;
    return (f[k] * (1 - tx) + f[k + 1] * tx) * (1 - ty) + (f[k + N] * (1 - tx) + f[k + N + 1] * tx) * ty;
  }

  // Gradient in m per mm (x east, y down).
  function gradient(f, x, y) {
    const e = CELL;
    return [(sample(f, x + e, y) - sample(f, x - e, y)) / (2 * e), (sample(f, x, y + e) - sample(f, x, y - e)) / (2 * e)];
  }

  function segIntersect(a, b, c, d) {
    const r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1];
    const den = r0 * s1 - r1 * s0;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den;
    const u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    return { x: a[0] + t * r0, y: a[1] + t * r1, t, u };
  }

  // Multi-source distance (in nodes, 8-neighbour) from mask cells.
  function distanceFrom(mask) {
    const dist = new Float32Array(NN).fill(1e9);
    const heap = Heap(dist);
    for (let k = 0; k < NN; k++) if (mask[k]) { dist[k] = 0; heap.push(k); }
    const done = new Uint8Array(NN);
    while (heap.size) {
      const c = heap.pop();
      if (done[c]) continue;
      done[c] = 1;
      const ci = c % N, cj = (c - ci) / N;
      for (const [di, dj] of NB8) {
        const ii = ci + di, jj = cj + dj;
        if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const n = jj * N + ii;
        const nd = dist[c] + (di && dj ? Math.SQRT2 : 1);
        if (nd < dist[n]) { dist[n] = nd; heap.push(n); }
      }
    }
    return dist;
  }

  // ---------- Routing (roads and paths) ----------

  // Growable min-heap of (node, priority) pairs.
  function PQ() {
    let pr = new Float64Array(4096), nd = new Int32Array(4096), n = 0;
    const swap = (a, b) => { const p = pr[a]; pr[a] = pr[b]; pr[b] = p; const q = nd[a]; nd[a] = nd[b]; nd[b] = q; };
    return {
      get size() { return n; },
      push(v, p) {
        if (n === pr.length) {
          const a = new Float64Array(n * 2); a.set(pr); pr = a;
          const b = new Int32Array(n * 2); b.set(nd); nd = b;
        }
        let i = n++;
        pr[i] = p; nd[i] = v;
        while (i > 0) { const q = (i - 1) >> 1; if (pr[q] <= pr[i]) break; swap(i, q); i = q; }
      },
      pop() {
        const top = nd[0];
        n--;
        pr[0] = pr[n]; nd[0] = nd[n];
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < n && pr[l] < pr[m]) m = l;
          if (r < n && pr[r] < pr[m]) m = r;
          if (m === i) break;
          swap(i, m); i = m;
        }
        return top;
      },
    };
  }

  /*
   * Cheapest path between two nodes (A*). Returns node indices or null.
   * o: { h: heights, blocked: Uint8 (sea, lakes), river: Uint8, cheap: Uint8 (existing roads),
   *      bank: Uint8 (river banks, a little dearer), maxGrade: comfortable grade (0.09 = 9 %), riverCost: extra cost of a crossing,
   *      tunnel: longest tunnel in nodes (0 = none) }
   * A tunnel shows up in the path as a jump between two nodes that are not neighbours.
   */
  function route(start, goal, o) {
    const g = new Float64Array(NN).fill(Infinity);
    const from = new Int32Array(NN).fill(-1);
    const closed = new Uint8Array(NN);
    const pq = PQ();
    const cellM = CELL * 100;
    // goal may be a node index or a mask (Uint8Array): then any marked node ends the search
    const multi = goal instanceof Uint8Array;
    const gi = multi ? 0 : goal % N, gj = multi ? 0 : (goal - gi) / N;
    const minStep = o.cheap ? 0.35 : 1;
    const H = multi ? () => 0 : k => { const i = k % N, j = (k - i) / N; return Math.hypot(i - gi, j - gj) * minStep; };
    const isGoal = multi ? k => goal[k] === 1 : k => k === goal;
    let found = -1;
    g[start] = 0;
    pq.push(start, H(start));
    while (pq.size) {
      const c = pq.pop();
      if (isGoal(c)) { found = c; break; }
      if (closed[c]) continue;
      closed[c] = 1;
      const ci = c % N, cj = (c - ci) / N;
      for (const [di, dj] of NB8) {
        const ii = ci + di, jj = cj + dj;
        if (ii < 2 || jj < 2 || ii >= N - 2 || jj >= N - 2) continue;
        const n = jj * N + ii;
        if (closed[n] || (o.blocked[n] && !isGoal(n))) continue;
        const d = di && dj ? Math.SQRT2 : 1;
        const grade = Math.abs(o.h[n] - o.h[c]) / (d * cellM);
        const q = grade / o.maxGrade;
        let cost = d * (1 + 3 * q * q + (q > 1 ? 40 * (q - 1) * (q - 1) : 0));
        if (o.cheap && o.cheap[n]) cost *= 0.35;
        if (o.river && o.river[n] && !o.river[c]) cost += o.riverCost || 0;
        if (o.bank && o.bank[n]) cost += 0.6 * d;
        const ng = g[c] + cost;
        if (ng < g[n]) { g[n] = ng; from[n] = c; pq.push(n, ng + H(n)); }
      }
      // Tunnels: straight through a hill, between portals of similar height
      if (o.tunnel) {
        for (const [di, dj] of NB8) {
          const d = di && dj ? Math.SQRT2 : 1;
          let top = -Infinity;
          for (let len = 1; len <= o.tunnel; len++) {
            const ii = ci + di * len, jj = cj + dj * len;
            if (ii < 2 || jj < 2 || ii >= N - 2 || jj >= N - 2) break;
            const n = jj * N + ii;
            if (o.blocked[n]) break;
            if (len >= 4 && !closed[n]) {
              const portal = Math.max(o.h[c], o.h[n]);
              const grade = Math.abs(o.h[n] - o.h[c]) / (len * d * cellM);
              if (top - portal > 30 && grade < o.maxGrade * 0.8) {
                const ng = g[c] + len * d * 2.5 + 12;
                if (ng < g[n]) { g[n] = ng; from[n] = c; pq.push(n, ng + H(n)); }
              }
            }
            top = Math.max(top, o.h[n]);
          }
        }
      }
    }
    if (found < 0) return null;
    const path = [found];
    for (let k = found; k !== start; k = from[k]) path.push(from[k]);
    return path.reverse();
  }

  // ---------- Vegetation ----------
  // 0 open land, 1 rainforest, 2 palm grove, 3 mangrove, 4 grassland
  function vegetation(h, hyd, seed) {
    const rnd = rng32((seed ^ 0x5bd1e995) >>> 0);
    const nA = makeNoise(rnd), nB = makeNoise(rnd);
    const { sea, disp, mouths } = hyd;
    const dc = distanceFrom(sea);
    let maxH = 0;
    for (let k = 0; k < NN; k++) if (!sea[k] && disp[k] > maxH) maxH = disp[k];
    const nearMouth = new Uint8Array(NN);
    for (const [mx, my] of mouths) {
      const ci = Math.round(mx / CELL), cj = Math.round(my / CELL), R = 16;
      for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
        const ii = ci + di, jj = cj + dj;
        if (ii >= 0 && jj >= 0 && ii < N && jj < N && di * di + dj * dj <= R * R) nearMouth[jj * N + ii] = 1;
      }
    }
    let veg = new Uint8Array(NN);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        if (sea[k]) continue;
        const u = i / N, v = j / N;
        const a = fbm(nA, u * 9, v * 9, 3), b = fbm(nB, u * 6, v * 6, 3);
        const z = disp[k], d = dc[k];
        let c = 1;
        if (z < 10 && d <= 6 && (nearMouth[k] || a > 0.25)) c = 3;
        else if (z > 0.9 * maxH) c = 4;
        else if (z < 45 && d < 28 && b > -0.2) c = 2;
        else if (z < 70 && a < -0.3) c = 0;
        else if (z < 35 && b < -0.35) c = 4;
        veg[k] = c;
      }
    }
    // Majority filter removes speckles
    for (let pass = 0; pass < 2; pass++) {
      const out = veg.slice();
      const cnt = new Uint8Array(5);
      for (let j = 1; j < N - 1; j++) {
        for (let i = 1; i < N - 1; i++) {
          const k = j * N + i;
          if (sea[k]) continue;
          cnt.fill(0);
          for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) cnt[veg[k + dj * N + di]]++;
          let best = veg[k];
          for (let c = 0; c < 5; c++) if (cnt[c] > cnt[best]) best = c;
          if (cnt[best] >= 5) out[k] = best;
        }
      }
      veg = out;
    }
    return veg;
  }

  // Indicator field of a value, blurred, for smooth area outlines.
  function indicator(arr, test, blur) {
    let f = new Float32Array(NN);
    for (let k = 0; k < NN; k++) f[k] = test(arr[k], k) ? 1 : 0;
    for (let b = 0; b < blur; b++) {
      const g = new Float32Array(NN);
      for (let j = 1; j < N - 1; j++) {
        for (let i = 1; i < N - 1; i++) {
          const k = j * N + i;
          g[k] = (f[k] * 4 + f[k - 1] + f[k + 1] + f[k - N] + f[k + N]) / 8;
        }
      }
      f = g;
    }
    for (let i = 0; i < N; i++) { f[i] = 0; f[(N - 1) * N + i] = 0; f[i * N] = 0; f[i * N + N - 1] = 0; }
    return f;
  }

  // ---------- Names in an invented island language ----------
  const SYL = ['ka', 'lo', 'ma', 'nu', 'ri', 'ta', 'pe', 'ho', 'la', 'mo', 'ki', 'sa', 'te', 'vo', 'na', 'li', 'ru', 'mi', 'ko', 'ha', 'ne', 'tu', 'va', 'si', 'po', 'le', 'a', 'o', 'e', 'i'];
  const END = ['', '', '', 'n', 'l', 'r', 's'];
  function makeName(rnd) {
    let s = '';
    while (s.length < 4 || s.length > 9) {
      const n = 2 + (rnd() < 0.45 ? 1 : 0);
      s = '';
      for (let i = 0; i < n; i++) s += SYL[Math.floor(rnd() * SYL.length)];
      s += END[Math.floor(rnd() * END.length)];
      s = s.replace(/([aeiou])\1/g, '$1');
    }
    return s[0].toUpperCase() + s.slice(1);
  }
  // Generic words of the same language: river, lake, bay, cape, sea, range
  const WORDS = { river: 'Ola', lake: 'Nuva', bay: 'Ko', cape: 'Naki', sea: 'Selavi', range: 'Teruka' };

  return {
    N, SIZE, CELL, NN, SHAPES, shapeField, rng32, makeNoise, fbm, generate, cleanup, fillPits, seaMask, hydrology, contour,
    polyLength, simplify, chaikin, smoothPath, linePath, sampleSmooth, sample, gradient,
    segIntersect, distanceFrom, route, vegetation, indicator, makeName, WORDS, clamp,
  };
})();

if (typeof module !== 'undefined') module.exports = IslandCore;
