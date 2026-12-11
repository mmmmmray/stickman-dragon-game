/* Dragon Run — core game logic (canvas + vanilla JS). Upgrades live in upgrades.js (window.UPGRADES). */
(() => {
'use strict';

// ============================================================ utils
const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const hyp = Math.hypot;
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const $ = (id) => document.getElementById(id);
let RNG = Math.random; // gameplay randomness (non-map)
const rnd = (a, b) => a + Math.random() * (b - a);

// ============================================================ geometry / projection
// World is a flat plane (x,y). Pseudo-3D oblique projection: screen = (x + SKX*y, SKY*y - z)
const T = 28, HW = 28, S = 112, DEPTH = 30, SKX = 0.3, SKY = 0.55, MARGIN = 10;
const PR = 9; // player radius
const SEG_R = 20, HEAD_R = 25, CHEST_R = 22;

// ============================================================ stats
const DEFAULT_STATS = () => ({
  maxHp: 100, moveSpeed: 150, fireRate: 2.5, damage: 10, bulletSpeed: 520, range: 420,
  multishot: 1, spreadDeg: 10, pierce: 0, bounces: 0, critChance: 0.05, critMult: 2,
  homing: 0, explosiveRadius: 0, burnDps: 0, slowPct: 0, lifestealPct: 0, regen: 0,
  bulletSize: 1, chestDamageMult: 1, dragonDamageMult: 1, armor: 0, dodge: 0, shieldMax: 0,
  orbitals: 0, chainLightning: 0, rearShots: 0, executeThreshold: 0, knockback: 0, reviveCharges: 0,
});
// [min, max, isInt]
const STAT_LIMITS = {
  maxHp: [10, 2000, 0], moveSpeed: [60, 330, 0], fireRate: [0.3, 24, 0], damage: [1, 5000, 0],
  bulletSpeed: [200, 1500, 0], range: [120, 900, 0], multishot: [1, 14, 1], spreadDeg: [0, 60, 0],
  pierce: [0, 25, 1], bounces: [0, 12, 1], critChance: [0, 1, 0], critMult: [1, 12, 0],
  homing: [0, 1, 0], explosiveRadius: [0, 240, 0], burnDps: [0, 400, 0], slowPct: [0, 0.5, 0],
  lifestealPct: [0, 1, 0], regen: [0, 60, 0], bulletSize: [0.5, 4, 0], chestDamageMult: [1, 20, 0],
  dragonDamageMult: [0.1, 20, 0], armor: [0, 0.7, 0], dodge: [0, 0.5, 0], shieldMax: [0, 600, 0],
  orbitals: [0, 12, 1], chainLightning: [0, 12, 1], rearShots: [0, 10, 1], executeThreshold: [0, 0.3, 0],
  knockback: [0, 10, 0], reviveCharges: [0, 6, 1],
};
function sanitizeStats(st) {
  const d = DEFAULT_STATS();
  for (const k in d) {
    let v = st[k];
    if (typeof v !== 'number' || !isFinite(v)) v = d[k];
    const lim = STAT_LIMITS[k];
    if (lim) { v = clamp(v, lim[0], lim[1]); if (lim[2]) v = Math.floor(v + 1e-6); }
    st[k] = v;
  }
}

const FALLBACK_UPGRADES = [
  { id: 'fb_dmg', name: 'Power Shot', emoji: '💥', desc: '+25% damage', apply: (s) => { s.damage *= 1.25; } },
  { id: 'fb_rate', name: 'Rapid Fire', emoji: '⚡', desc: '+20% fire rate', apply: (s) => { s.fireRate *= 1.2; } },
  { id: 'fb_hp', name: 'Vitality', emoji: '❤️', desc: '+25 max HP', apply: (s, g) => { s.maxHp += 25; if (g && g.player) g.player.hp += 25; } },
  { id: 'fb_multi', name: 'Twin Shot', emoji: '🔱', desc: '+1 bullet', apply: (s) => { s.multishot += 1; } },
];
function getUpgrades() {
  const u = window.UPGRADES;
  return Array.isArray(u) && u.length >= 2 ? u : FALLBACK_UPGRADES;
}

// ============================================================ audio
let AC = null, muted = false, lastSfx = {};
function initAudio() {
  try {
    if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (C) AC = new C(); }
    if (AC && AC.state === 'suspended') AC.resume();
  } catch (e) { AC = null; }
}
function tone(freq, dur, type, vol, slide, delay) {
  if (muted || !AC) return;
  try {
    const t0 = AC.currentTime + (delay || 0);
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
    g.gain.setValueAtTime(vol || 0.05, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(AC.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  } catch (e) { /* ignore */ }
}
function noise(dur, vol, delay) {
  if (muted || !AC) return;
  try {
    const t0 = AC.currentTime + (delay || 0);
    const n = Math.floor(AC.sampleRate * dur), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = AC.createBufferSource(), g = AC.createGain();
    s.buffer = buf; g.gain.value = vol || 0.08; s.connect(g); g.connect(AC.destination); s.start(t0);
  } catch (e) { /* ignore */ }
}
function sfx(name) {
  if (muted || !AC) return;
  const now = performance.now();
  const minGap = { shoot: 70, hit: 45, kill: 60, hurt: 150 }[name] || 0;
  if (minGap && lastSfx[name] && now - lastSfx[name] < minGap) return;
  lastSfx[name] = now;
  switch (name) {
    case 'shoot': tone(720, 0.07, 'square', 0.025, 360); break;
    case 'hit': tone(240, 0.05, 'triangle', 0.05, 120); break;
    case 'kill': noise(0.18, 0.09); tone(160, 0.2, 'sawtooth', 0.06, 50); break;
    case 'chest': tone(520, 0.1, 'triangle', 0.07); tone(780, 0.12, 'triangle', 0.07, null, 0.08); tone(1040, 0.2, 'triangle', 0.07, null, 0.16); break;
    case 'hurt': tone(150, 0.25, 'sawtooth', 0.09, 60); noise(0.12, 0.06); break;
    case 'pick': tone(660, 0.08, 'square', 0.05); tone(990, 0.14, 'square', 0.05, null, 0.07); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.08, null, i * 0.14)); break;
    case 'lose': [400, 320, 240, 160].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.07, null, i * 0.18)); break;
    case 'dodge': tone(900, 0.08, 'sine', 0.05, 1500); break;
    case 'revive': [330, 440, 660, 880].forEach((f, i) => tone(f, 0.2, 'triangle', 0.08, null, i * 0.08)); break;
    case 'zap': tone(1200, 0.06, 'sawtooth', 0.03, 300); break;
    case 'boom': noise(0.25, 0.1); tone(90, 0.25, 'sine', 0.1, 40); break;
    case 'roar': tone(110, 0.6, 'sawtooth', 0.08, 55); tone(95, 0.6, 'square', 0.04, 45); break;
  }
}

// ============================================================ map generation
function genMap(seed) {
  const rng = mulberry32(seed);
  const cols = 10 + ((rng() * 3) | 0), rows = 7 + ((rng() * 2) | 0);
  const N = cols * rows;
  const hE = new Uint8Array(N), vE = new Uint8Array(N); // edge id -> id+1 / id+cols
  const link = (a, b) => {
    if (b === a + 1) hE[a] = 1; else if (b === a - 1) hE[b] = 1;
    else if (b === a + cols) vE[a] = 1; else vE[b] = 1;
  };
  const vis = new Uint8Array(N);
  const start = (rng() * N) | 0;
  const stack = [start]; vis[start] = 1;
  while (stack.length) {
    const id = stack[stack.length - 1], c = id % cols, r = (id / cols) | 0, nb = [];
    if (c > 0 && !vis[id - 1]) nb.push(id - 1);
    if (c < cols - 1 && !vis[id + 1]) nb.push(id + 1);
    if (r > 0 && !vis[id - cols]) nb.push(id - cols);
    if (r < rows - 1 && !vis[id + cols]) nb.push(id + cols);
    if (!nb.length) { stack.pop(); continue; }
    const n = nb[(rng() * nb.length) | 0];
    vis[n] = 1; link(id, n); stack.push(n);
  }
  // extra edges => loops (so the dragon can't be lured into a single tree and the player can kite)
  const cand = [];
  for (let id = 0; id < N; id++) {
    const c = id % cols, r = (id / cols) | 0;
    if (c < cols - 1 && !hE[id]) cand.push([id, id + 1]);
    if (r < rows - 1 && !vE[id]) cand.push([id, id + cols]);
  }
  for (let i = cand.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = cand[i]; cand[i] = cand[j]; cand[j] = t; }
  const extra = Math.floor(cand.length * 0.2);
  for (let i = 0; i < extra; i++) link(cand[i][0], cand[i][1]);
  const adj = [];
  for (let id = 0; id < N; id++) {
    const c = id % cols, r = (id / cols) | 0, a = [];
    if (c > 0 && hE[id - 1]) a.push(id - 1);
    if (c < cols - 1 && hE[id]) a.push(id + 1);
    if (r > 0 && vE[id - cols]) a.push(id - cols);
    if (r < rows - 1 && vE[id]) a.push(id + cols);
    adj.push(a);
  }
  const tw = (cols - 1) * 4 + 2, th = (rows - 1) * 4 + 2;
  const solid = new Uint8Array(tw * th);
  const fill = (tx, ty, w, h) => { for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) solid[y * tw + x] = 1; };
  for (let id = 0; id < N; id++) {
    const c = id % cols, r = (id / cols) | 0;
    fill(4 * c, 4 * r, 2, 2);
    if (hE[id]) fill(4 * c + 2, 4 * r, 2, 2);
    if (vE[id]) fill(4 * c, 4 * r + 2, 2, 2);
  }
  return {
    seed, cols, rows, N, hE, vE, adj, tw, th, solid,
    W: MARGIN * 2 + tw * T, H: MARGIN * 2 + th * T,
    nx: (c) => MARGIN + HW + c * S, ny: (r) => MARGIN + HW + r * S,
  };
}
const nodeX = (M, id) => M.nx(id % M.cols);
const nodeY = (M, id) => M.ny((id / M.cols) | 0);
function isSolidTile(M, tx, ty) { return tx >= 0 && ty >= 0 && tx < M.tw && ty < M.th && M.solid[ty * M.tw + tx] === 1; }
function walkable(M, x, y) { return isSolidTile(M, Math.floor((x - MARGIN) / T), Math.floor((y - MARGIN) / T)); }
const CIRC = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.71, 0.71], [-0.71, 0.71], [0.71, -0.71], [-0.71, -0.71]];
function circleWalkable(M, x, y, r) {
  if (!walkable(M, x, y)) return false;
  for (let i = 0; i < 8; i++) if (!walkable(M, x + CIRC[i][0] * r, y + CIRC[i][1] * r)) return false;
  return true;
}
function bfsDist(M, src) {
  const d = new Int32Array(M.N).fill(-1); d[src] = 0; const q = [src];
  for (let i = 0; i < q.length; i++) for (const n of M.adj[q[i]]) if (d[n] < 0) { d[n] = d[q[i]] + 1; q.push(n); }
  return d;
}
function nearestNode(M, x, y) {
  const c = clamp(Math.round((x - M.nx(0)) / S), 0, M.cols - 1), r = clamp(Math.round((y - M.ny(0)) / S), 0, M.rows - 1);
  return r * M.cols + c;
}

// ---- prerendered map (stone slabs, walls, pillars)
const MAP_K = 1.5, PADX = 30, PADY = 70, PILLAR = 300;
function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function renderMap(M) {
  const w = Math.ceil(M.W + SKX * M.H) + PADX * 2, h = Math.ceil(SKY * M.H + DEPTH + PILLAR) + PADY;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * MAP_K); cv.height = Math.ceil(h * MAP_K);
  const g = cv.getContext('2d');
  g.scale(MAP_K, MAP_K); g.translate(PADX, PADY);
  const X = (x, y) => x + SKX * y, Y = (y, z) => SKY * y - z;
  const quad = (a, b, c, d) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); };
  const rng = mulberry32(M.seed ^ 0x9e3779b9);

  // pillars under nodes (drawn first, they are behind slabs)
  const pill = [];
  for (let id = 0; id < M.N; id++) {
    const deg = M.adj[id].length;
    if (deg >= 3 || rng() < 0.5) pill.push([nodeX(M, id), nodeY(M, id) + 4, 15, 11]);
  }
  for (let id = 0; id < M.N; id++) { // some mid-edge pillars
    if (M.hE[id] && rng() < 0.18) pill.push([nodeX(M, id) + S / 2, nodeY(M, id) + 4, 13, 10]);
    if (M.vE[id] && rng() < 0.18) pill.push([nodeX(M, id), nodeY(M, id) + S / 2 + 4, 13, 10]);
  }
  pill.sort((a, b) => a[1] - b[1]);
  for (const [px, py, hx, hy] of pill) {
    const x0 = px - hx, x1 = px + hx, y0 = py - hy, y1 = py + hy, len = PILLAR - 40 + rng() * 40;
    const zt = -DEPTH + 2, zb = zt - len;
    const gradF = g.createLinearGradient(0, Y(y1, zt), 0, Y(y1, zb));
    gradF.addColorStop(0, '#5a4235'); gradF.addColorStop(0.55, 'rgba(110,70,45,0.75)'); gradF.addColorStop(1, 'rgba(235,110,30,0)');
    const gradW = g.createLinearGradient(0, Y(y1, zt), 0, Y(y1, zb));
    gradW.addColorStop(0, '#3e2b22'); gradW.addColorStop(0.55, 'rgba(80,48,30,0.7)'); gradW.addColorStop(1, 'rgba(235,110,30,0)');
    g.fillStyle = gradW; quad([X(x0, y0), Y(y0, zt)], [X(x0, y1), Y(y1, zt)], [X(x0, y1), Y(y1, zb)], [X(x0, y0), Y(y0, zb)]); g.fill();
    g.fillStyle = gradF; quad([X(x0, y1), Y(y1, zt)], [X(x1, y1), Y(y1, zt)], [X(x1, y1), Y(y1, zb)], [X(x0, y1), Y(y1, zb)]); g.fill();
    // faint bricks
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1;
    for (let z = zt - 22; z > zb + 60; z -= 26) { g.beginPath(); g.moveTo(X(x0, y1), Y(y1, z)); g.lineTo(X(x1, y1), Y(y1, z)); g.stroke(); }
  }

  // tiles, north -> south
  const solid = (tx, ty) => isSolidTile(M, tx, ty);
  for (let ty = 0; ty < M.th; ty++) {
    for (let tx = 0; tx < M.tw; tx++) {
      if (!solid(tx, ty)) continue;
      const x0 = MARGIN + tx * T, x1 = x0 + T, y0 = MARGIN + ty * T, y1 = y0 + T;
      const hs = hash2(tx, ty, M.seed);
      // walls
      if (!solid(tx, ty + 1)) {
        const l = 17 + hs * 4;
        g.fillStyle = `hsl(14,14%,${l}%)`;
        quad([X(x0, y1) - 0.4, Y(y1, 0)], [X(x1, y1) + 0.4, Y(y1, 0)], [X(x1, y1) + 0.4, Y(y1, -DEPTH)], [X(x0, y1) - 0.4, Y(y1, -DEPTH)]); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.28)'; quad([X(x0, y1), Y(y1, -DEPTH * 0.55)], [X(x1, y1), Y(y1, -DEPTH * 0.55)], [X(x1, y1), Y(y1, -DEPTH)], [X(x0, y1), Y(y1, -DEPTH)]); g.fill();
        g.strokeStyle = 'rgba(255,200,150,0.12)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(x0, y1), Y(y1, -1)); g.lineTo(X(x1, y1), Y(y1, -1)); g.stroke();
      }
      if (!solid(tx - 1, ty)) {
        g.fillStyle = `hsl(12,14%,${11 + hs * 3}%)`;
        quad([X(x0, y0), Y(y0, 0)], [X(x0, y1) + 0.4, Y(y1, 0)], [X(x0, y1) + 0.4, Y(y1, -DEPTH)], [X(x0, y0), Y(y0, -DEPTH)]); g.fill();
      }
      // top
      const l = 24 + hs * 5;
      g.fillStyle = `hsl(14,10%,${l}%)`;
      quad([X(x0, y0) - 0.4, Y(y0, 0) - 0.4], [X(x1, y0) + 0.4, Y(y0, 0) - 0.4], [X(x1, y1) + 0.4, Y(y1, 0) + 0.4], [X(x0, y1) - 0.4, Y(y1, 0) + 0.4]); g.fill();
      // stone seams
      g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(X(x0, y1), Y(y1, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); g.moveTo(X(x1, y0), Y(y0, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); g.stroke();
      if (hs > 0.82) { // crack
        g.strokeStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); const cx = x0 + hs * 20 % T, cy = y0 + 6;
        g.moveTo(X(cx, cy), Y(cy, 0)); g.lineTo(X(cx + 5, cy + 7), Y(cy + 7, 0)); g.lineTo(X(cx + 2, cy + 14), Y(cy + 14, 0)); g.stroke();
      }
      // rim highlights where the slab ends
      g.strokeStyle = 'rgba(210,170,140,0.38)'; g.lineWidth = 1.6; g.beginPath();
      if (!solid(tx, ty - 1)) { g.moveTo(X(x0, y0), Y(y0, 0)); g.lineTo(X(x1, y0), Y(y0, 0)); }
      if (!solid(tx, ty + 1)) { g.moveTo(X(x0, y1), Y(y1, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); }
      if (!solid(tx - 1, ty)) { g.moveTo(X(x0, y0), Y(y0, 0)); g.lineTo(X(x0, y1), Y(y1, 0)); }
      if (!solid(tx + 1, ty)) { g.moveTo(X(x1, y0), Y(y0, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); }
      g.stroke();
    }
  }
  // minimap
  const mm = document.createElement('canvas'); mm.width = M.tw * 3; mm.height = M.th * 3;
  const mg = mm.getContext('2d'); mg.fillStyle = 'rgba(25,10,5,0.55)'; mg.fillRect(0, 0, mm.width, mm.height);
  mg.fillStyle = '#c9b8a8';
  for (let ty = 0; ty < M.th; ty++) for (let tx = 0; tx < M.tw; tx++) if (solid(tx, ty)) mg.fillRect(tx * 3, ty * 3, 3, 3);
  return { canvas: cv, w, h, mini: mm };
}

// ============================================================ game state
const cv = $('game'), ctx = cv.getContext('2d');
let cw = 800, ch = 600, dpr = 1, zoom = 1;
const G = {
  state: 'title', time: 0, M: null, R: null, player: null, stats: null, dragon: null,
  chests: [], bullets: [], parts: [], texts: [], arcs: [], rings: [], embers: [],
  opened: 0, pending: 0, picks: {}, deck: [], offers: null, shake: 0, flash: 0,
  cam: { x: 0, y: 0 }, grace: 0, chestTimer: 0, kills: 0, dmgDealt: 0, seed: 0, banner: '', bannerT: 0,
  debug: {},
};
window.__game = G;

const input = { keys: {}, mx: 0, my: 0, mouseDown: false, mouseIn: false, joy: null, touchActive: false };

function addText(x, y, txt, col, size) {
  G.texts.push({ x, y, txt, col: col || '#fff', size: size || 14, life: 0.9, max: 0.9, vy: -40 });
  if (G.texts.length > 70) G.texts.shift();
}
function burst(x, y, z, n, cols, spd, life, size, grav) {
  for (let i = 0; i < n; i++) {
    if (G.parts.length > 650) break;
    const a = Math.random() * TAU, v = spd * (0.3 + Math.random() * 0.7);
    G.parts.push({
      x, y, z: z || 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: Math.random() * spd * 0.8,
      life: life * (0.6 + Math.random() * 0.4), max: life, col: cols[(Math.random() * cols.length) | 0],
      size: size * (0.6 + Math.random() * 0.7), grav: grav == null ? 380 : grav,
    });
  }
}
function shake(a) { G.shake = Math.min(14, Math.max(G.shake, a)); }
function banner(txt, secs) { G.banner = txt; G.bannerT = secs || 2; const b = $('banner'); b.textContent = txt; b.classList.add('on'); }

// ------------------------------------------------------------ level setup
const SEGMENTS = 49, SEG_SPACING = 22, BODY_HP = 40, HEAD_HP = 260;
const DRAGON_BASE_SPEED = 78, DRAGON_MAX_SPEED = 122;

function nodePos(id) { return { x: nodeX(G.M, id), y: nodeY(G.M, id) }; }

function buildWalk(M, startNode, banned, needLen, rng) {
  // randomised self-avoiding DFS; returns node list starting at startNode, trying to reach needLen px
  const need = Math.ceil(needLen / S) + 1;
  let best = [startNode], budget = 5000;
  const path = [startNode], used = new Set([startNode]);
  banned.forEach((b) => used.add(b));
  (function dfs(n) {
    if (path.length > best.length) best = path.slice();
    if (best.length >= need || budget-- <= 0) return;
    const nb = M.adj[n].filter((x) => !used.has(x));
    for (let i = nb.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = nb[i]; nb[i] = nb[j]; nb[j] = t; }
    for (const x of nb) {
      used.add(x); path.push(x); dfs(x); if (best.length >= need) return; path.pop(); used.delete(x);
      if (budget <= 0) return;
    }
  })(startNode);
  return best;
}

function newGame() {
  initAudio();
  const seed = ((Math.random() * 2147483647) | 0) ^ (Date.now() & 0xffff);
  const M = genMap(seed), R = renderMap(M), rng = mulberry32(seed ^ 0x55aa);
  G.seed = seed; G.M = M; G.R = R;
  // player start: random node with degree >= 2
  const pn = [];
  for (let i = 0; i < M.N; i++) if (M.adj[i].length >= 2) pn.push(i);
  const pStart = pn[(rng() * pn.length) | 0];
  const dP = bfsDist(M, pStart);
  let maxd = 0; for (let i = 0; i < M.N; i++) maxd = Math.max(maxd, dP[i]);
  const cands = [];
  for (let i = 0; i < M.N; i++) if (M.adj[i].length >= 2 && dP[i] >= Math.max(5, Math.floor(maxd * 0.7))) cands.push(i);
  if (!cands.length) for (let i = 0; i < M.N; i++) if (dP[i] >= 3) cands.push(i);
  for (let i = cands.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = cands[i]; cands[i] = cands[j]; cands[j] = t; }
  const need = SEGMENTS * SEG_SPACING + 60;
  let hNode = cands[0], walk = null, bestWalk = null;
  for (const c of cands.slice(0, 12)) {
    let n1 = -1;
    for (const n of M.adj[c]) if (dP[n] < dP[c]) { n1 = n; break; }
    const w = buildWalk(M, c, [n1, pStart], need, rng);
    if (!bestWalk || w.length > bestWalk.length) { bestWalk = w; hNode = c; }
    if (w.length >= Math.ceil(need / S) + 1) { walk = w; hNode = c; break; }
  }
  walk = walk || bestWalk;

  const pp = { x: nodeX(M, pStart), y: nodeY(M, pStart) };
  const P = {
    x: pp.x, y: pp.y, hp: 100, shield: 0, stats: DEFAULT_STATS(), invul: 1, aim: 0, aimTargetX: 0, aimTargetY: 0,
    fireCd: 0.4, walk: 0, moving: false, face: 1, lastHit: -99, flash: 0, orbA: 0, hurtT: 0, dead: false, muzzle: 0, lastDirX: 1, lastDirY: 0,
  };
  G.player = P; G.stats = P.stats;
  G.time = 0; G.chests = []; G.bullets = []; G.parts = []; G.texts = []; G.arcs = []; G.rings = [];
  G.opened = 0; G.pending = 0; G.picks = {}; G.deck = []; G.offers = null; G.shake = 0; G.flash = 0;
  G.kills = 0; G.dmgDealt = 0; G.grace = 6; G.chestTimer = 12; G.won = false;

  // dragon
  const D = {
    segs: [], leader: 0, trail: [], sHead: 0, spacing: SEG_SPACING, x: 0, y: 0, dir: { x: 1, y: 0 },
    at: hNode, from: walk.length > 1 ? walk[1] : -1, to: -1, slowT: 0, slowAmt: 0, stunT: 0, kb: 0,
    aliveCount: SEGMENTS, totalMax: 0, ang: 0, enrage: 0, speedNow: DRAGON_BASE_SPEED, roarT: 0,
  };
  const pts = walk.slice().reverse().map((id) => ({ x: nodeX(M, id), y: nodeY(M, id), s: 0 }));
  for (let i = 1; i < pts.length; i++) pts[i].s = pts[i - 1].s + hyp(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (pts.length === 1) pts.unshift({ x: pts[0].x - 1, y: pts[0].y, s: -1 });
  D.trail = pts; D.sHead = pts[pts.length - 1].s;
  const last = pts[pts.length - 1], prev = pts[pts.length - 2];
  D.x = last.x; D.y = last.y;
  const dl = hyp(last.x - prev.x, last.y - prev.y) || 1;
  D.dir = { x: Math.round((last.x - prev.x) / dl), y: Math.round((last.y - prev.y) / dl) };
  for (let i = 0; i < SEGMENTS; i++) {
    const head = i === 0;
    D.segs.push({
      i, x: D.x, y: D.y, vx: 0, vy: 0, hp: head ? HEAD_HP : BODY_HP, max: head ? HEAD_HP : BODY_HP,
      r: head ? HEAD_R : SEG_R, dr: head ? HEAD_R + 4 : (i > SEGMENTS - 9 ? lerp(SEG_R, SEG_R * 0.72, (i - (SEGMENTS - 9)) / 8) : SEG_R + 1),
      flash: 0, burnT: 0, burnDps: 0, burnAcc: 0, orbCd: 0, alive: true, col: head ? 0 : (Math.floor((i - 1) / 4) % 2 === 0 ? 1 : 0), sx: 0, sy: 0,
    });
    D.totalMax += D.segs[i].max;
  }
  G.dragon = D;
  updateSegPositions(D, 0.016, true);
  G.chestSpots = chestSpots(M);
  placeInitialChests(rng);
  G.cam.x = P.x + SKX * P.y; G.cam.y = SKY * P.y - 10;
  G.picks = {};
  renderUpgradeChips();
  banner('Dragon awakens soon... open chests!', 3);
}

// ------------------------------------------------------------ chests
function chestSpots(M) {
  const s = [];
  for (let id = 0; id < M.N; id++) {
    const x = nodeX(M, id), y = nodeY(M, id);
    if (M.hE[id]) s.push({ x: x + S / 2, y });
    if (M.vE[id]) s.push({ x, y: y + S / 2 });
    if (M.adj[id].length >= 3) s.push({ x, y });
  }
  return s;
}
function spotFree(x, y, minPlayer, minChest) {
  const P = G.player;
  if (hyp(x - P.x, y - P.y) < minPlayer) return false;
  for (const c of G.chests) if (hyp(c.x - x, c.y - y) < minChest) return false;
  const D = G.dragon;
  if (D) for (const s of D.segs) if (s.alive && hyp(s.x - x, s.y - y) < 80) return false;
  return true;
}
function makeChest(x, y) {
  const hp = Math.min(130, 40 + G.opened * 6);
  return { x, y, hp, max: hp, flash: 0, r: CHEST_R, born: G.time, phase: Math.random() * 6 };
}
function placeInitialChests(rng) {
  const spots = G.chestSpots.slice();
  for (let i = spots.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = spots[i]; spots[i] = spots[j]; spots[j] = t; }
  const P = G.player;
  let near = 0;
  for (const s of spots) { // 2 chests close to the start
    const d = hyp(s.x - P.x, s.y - P.y);
    if (near < 2 && d > 150 && d < 360 && spotFree(s.x, s.y, 140, 150)) { G.chests.push(makeChest(s.x, s.y)); near++; }
  }
  for (const s of spots) {
    if (G.chests.length >= 15) break;
    if (spotFree(s.x, s.y, 200, 190)) G.chests.push(makeChest(s.x, s.y));
  }
  for (const s of spots) { // top-up if the map is small
    if (G.chests.length >= 11) break;
    if (spotFree(s.x, s.y, 150, 110)) G.chests.push(makeChest(s.x, s.y));
  }
}
function spawnChest() {
  const spots = G.chestSpots; if (!spots.length) return false;
  for (const [mp, mc] of [[300, 170], [220, 130], [140, 90]]) {
    for (let t = 0; t < 40; t++) {
      const s = spots[(Math.random() * spots.length) | 0];
      if (spotFree(s.x, s.y, mp, mc)) {
        const c = makeChest(s.x, s.y); G.chests.push(c);
        burst(c.x, c.y, 16, 14, ['#ffe066', '#fff2a8'], 90, 0.7, 2.4, -20);
        return true;
      }
    }
  }
  return false;
}
function openChest(ch) {
  const i = G.chests.indexOf(ch); if (i < 0) return;
  G.chests.splice(i, 1);
  G.opened++; G.pending++;
  burst(ch.x, ch.y, 16, 30, ['#ffd23a', '#fff2a8', '#ff9d1c', '#a8702f'], 220, 0.9, 3.2);
  addText(ch.x, ch.y, '🧰 OPENED!', '#ffe066', 17);
  G.rings.push({ x: ch.x, y: ch.y, r: 6, max: 70, life: 0.4, maxLife: 0.4, col: '255,220,90' });
  shake(4); sfx('chest');
}

// ------------------------------------------------------------ dragon motion
function trailAt(D, s, out) {
  const t = D.trail, n = t.length;
  if (s <= t[0].s) { out.x = t[0].x; out.y = t[0].y; return; }
  if (s >= t[n - 1].s) { out.x = t[n - 1].x; out.y = t[n - 1].y; return; }
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m].s <= s) lo = m; else hi = m; }
  const a = t[lo], b = t[hi], f = (s - a.s) / ((b.s - a.s) || 1);
  out.x = a.x + (b.x - a.x) * f; out.y = a.y + (b.y - a.y) * f;
}
const _tmp = { x: 0, y: 0 };
function updateSegPositions(D, dt, snap) {
  for (const sg of D.segs) {
    if (!sg.alive) continue;
    trailAt(D, D.sHead - (sg.i - D.leader) * D.spacing, _tmp);
    if (!snap && dt > 0) { sg.vx = lerp(sg.vx, (_tmp.x - sg.x) / dt, 0.3); sg.vy = lerp(sg.vy, (_tmp.y - sg.y) / dt, 0.3); }
    sg.x = _tmp.x; sg.y = _tmp.y;
  }
  const h = D.segs[D.leader]; if (h) { D.hx = h.x; D.hy = h.y; }
}
function playerSources(M, x, y) {
  const c = (x - M.nx(0)) / S, r = (y - M.ny(0)) / S;
  const cn = clamp(Math.round(c), 0, M.cols - 1), rn = clamp(Math.round(r), 0, M.rows - 1);
  const dx = x - M.nx(cn), dy = y - M.ny(rn);
  const inX = Math.abs(dx) <= HW + 2, inY = Math.abs(dy) <= HW + 2;
  if (inX && inY) return [[rn * M.cols + cn, hyp(dx, dy)]];
  if (inY) {
    const c0 = clamp(Math.floor(c), 0, M.cols - 2);
    return [[rn * M.cols + c0, Math.max(0, x - M.nx(c0))], [rn * M.cols + c0 + 1, Math.max(0, M.nx(c0 + 1) - x)]];
  }
  if (inX) {
    const r0 = clamp(Math.floor(r), 0, M.rows - 2);
    return [[r0 * M.cols + cn, Math.max(0, y - M.ny(r0))], [(r0 + 1) * M.cols + cn, Math.max(0, M.ny(r0 + 1) - y)]];
  }
  return [[nearestNode(M, x, y), hyp(dx, dy)]];
}
function distField(M, srcs) {
  const d = new Float64Array(M.N).fill(1e9), done = new Uint8Array(M.N);
  for (const [id, c] of srcs) d[id] = Math.min(d[id], c);
  for (let it = 0; it < M.N; it++) {
    let b = -1, bv = 1e9;
    for (let i = 0; i < M.N; i++) if (!done[i] && d[i] < bv) { bv = d[i]; b = i; }
    if (b < 0) break;
    done[b] = 1;
    for (const n of M.adj[b]) if (d[b] + S < d[n]) d[n] = d[b] + S;
  }
  return d;
}
function chooseNext(D) {
  const M = G.M, P = G.player;
  const d = distField(M, playerSources(M, P.x, P.y));
  if (d[D.at] <= 40) return false; // player is on top of us
  let best = -1, bv = 1e18;
  for (const n of M.adj[D.at]) {
    const v = d[n] + (n === D.from ? S * 1.2 : 0) + Math.random() * 0.01;
    if (v < bv) { bv = v; best = n; }
  }
  if (best < 0) return false;
  const nx = nodeX(M, best) - D.x, ny = nodeY(M, best) - D.y, l = Math.abs(nx) + Math.abs(ny) || 1;
  const dir = { x: Math.sign(nx) * (Math.abs(nx) > 0 ? 1 : 0), y: Math.sign(ny) * (Math.abs(ny) > 0 ? 1 : 0) };
  if (dir.x !== D.dir.x || dir.y !== D.dir.y) D.trail.push({ x: D.x, y: D.y, s: D.sHead });
  D.dir = dir; D.from = D.at; D.to = best; D.at = -1;
  return true;
}
function advanceDragon(D, dist) {
  const M = G.M; let guard = 0;
  while (dist > 1e-6 && guard++ < 12) {
    if (D.at >= 0) { if (!chooseNext(D)) return; }
    const tx = nodeX(M, D.to), ty = nodeY(M, D.to);
    const dl = Math.abs(tx - D.x) + Math.abs(ty - D.y), step = Math.min(dist, dl);
    if (dl > 0) { D.x += ((tx - D.x) / dl) * step; D.y += ((ty - D.y) / dl) * step; }
    dist -= step; D.sHead += step;
    const tip = D.trail[D.trail.length - 1]; tip.x = D.x; tip.y = D.y; tip.s = D.sHead;
    if (step >= dl - 1e-6) { D.x = tx; D.y = ty; tip.x = tx; tip.y = ty; D.at = D.to; D.to = -1; }
  }
}
function resyncDriver(D) {
  // after retract: recompute from/to/at from tip position and heading
  const M = G.M, tip = D.trail[D.trail.length - 1];
  D.x = tip.x; D.y = tip.y;
  const horiz = D.dir.x !== 0;
  const pos = horiz ? (D.x - M.nx(0)) / S : (D.y - M.ny(0)) / S;
  const lineId = horiz ? clamp(Math.round((D.y - M.ny(0)) / S), 0, M.rows - 1) : clamp(Math.round((D.x - M.nx(0)) / S), 0, M.cols - 1);
  const sgn = horiz ? D.dir.x : D.dir.y;
  const idOf = (p) => (horiz ? lineId * M.cols + p : p * M.cols + lineId);
  const maxP = horiz ? M.cols - 1 : M.rows - 1;
  const near = Math.round(pos);
  if (Math.abs(pos - near) < 0.004) {
    D.at = idOf(clamp(near, 0, maxP)); D.to = -1;
    const bp = near - sgn; D.from = bp >= 0 && bp <= maxP ? idOf(bp) : -1;
  } else {
    const pTo = sgn > 0 ? Math.ceil(pos) : Math.floor(pos), pFrom = pTo - sgn;
    D.to = idOf(clamp(pTo, 0, maxP)); D.from = idOf(clamp(pFrom, 0, maxP)); D.at = -1;
  }
}
function retractDragon(D, px) {
  const t = D.trail;
  if (t.length < 2 || px <= 0) return;
  px = Math.min(px, Math.max(0, D.sHead - t[0].s - (SEGMENTS - D.leader) * D.spacing - 10));
  if (px <= 0) return;
  const ns = D.sHead - px;
  while (t.length >= 2 && t[t.length - 2].s >= ns) t.pop();
  if (t.length >= 2) {
    const a = t[t.length - 2], tip = t[t.length - 1], f = (ns - a.s) / ((tip.s - a.s) || 1);
    // tip.s may already be reduced by pops; interpolate along the segment a->tip using original geometry
    tip.x = a.x + (tip.x - a.x) * clamp(f, 0, 1); tip.y = a.y + (tip.y - a.y) * clamp(f, 0, 1); tip.s = ns;
    const l = hyp(tip.x - a.x, tip.y - a.y);
    if (l > 0.01) D.dir = { x: Math.round((tip.x - a.x) / l), y: Math.round((tip.y - a.y) / l) };
  } else { t[0].s = Math.min(t[0].s, ns); }
  D.sHead = ns;
  resyncDriver(D);
}
function promoteHead(D) {
  let j = -1;
  for (let i = D.leader + 1; i < D.segs.length; i++) if (D.segs[i].alive) { j = i; break; }
  if (j < 0) return;
  // The tip must move back along the trail to where segment j sits.
  const px = (j - D.leader) * D.spacing;
  const t = D.trail; const ns = D.sHead - px;
  // Capture geometry before truncating (retractDragon interpolates along the last segment)
  while (t.length >= 2 && t[t.length - 2].s >= ns) t.pop();
  // after popping, the old tip may be far from ns: rebuild tip from trail geometry
  D.leader = j;
  const sg = D.segs[j];
  if (D.enrage <= 3) { sg.max = Math.max(sg.max, 100); sg.hp = Math.max(sg.hp, 100); } sg.r = HEAD_R; sg.dr = HEAD_R + 4;
  D.enrage++; D.roarT = 1.2; D.stunT = 0.9;
  D.sHead = ns;
  // tip position = where segment j currently is
  const tip = t[t.length - 1], a = t.length >= 2 ? t[t.length - 2] : null;
  tip.x = sg.x; tip.y = sg.y; tip.s = ns;
  if (a) { const l = hyp(tip.x - a.x, tip.y - a.y); if (l > 0.01) D.dir = { x: Math.round((tip.x - a.x) / l), y: Math.round((tip.y - a.y) / l) }; }
  resyncDriver(D);
  banner('The dragon is enraged!', 1.6); shake(7); sfx('roar');
}
function dragonSpeed(D) {
  let v = DRAGON_BASE_SPEED * (1 + Math.min(0.55, G.time * 0.0022)) * (1 + 0.04 * D.enrage);
  v = Math.min(DRAGON_MAX_SPEED, v);
  if (D.slowT > 0) v *= 1 - D.slowAmt;
  return v;
}
function updateDragon(dt) {
  const D = G.dragon;
  D.slowT = Math.max(0, D.slowT - dt); D.stunT = Math.max(0, D.stunT - dt); D.roarT = Math.max(0, D.roarT - dt);
  const sp = dragonSpeed(D); D.speedNow = sp;
  if (G.grace <= 0 && D.stunT <= 0) {
    if (D.kb > 0) {
      const r = Math.min(D.kb, sp * dt * 0.7);
      retractDragon(D, r); D.kb -= r;
    }
    advanceDragon(D, sp * dt);
  }
  if (D.kb > 0 && (G.grace > 0 || D.stunT > 0)) D.kb = 0;
  D.kb = Math.min(D.kb, 60);
  updateSegPositions(D, dt);
  if (D.trail.length > 400) { // trim old trail
    const keep = D.sHead - (SEGMENTS + 2) * D.spacing - 600; let n = 0;
    while (n < D.trail.length - 2 && D.trail[n + 1].s < keep) n++;
    if (n > 0) D.trail.splice(0, n);
  }
  // head facing
  const hd = Math.atan2(SKY * D.dir.y, D.dir.x + SKX * D.dir.y);
  let da = hd - D.ang; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
  D.ang += da * Math.min(1, dt * 10);
  // burning
  for (const sg of D.segs) {
    if (!sg.alive) continue;
    sg.flash = Math.max(0, sg.flash - dt);
    sg.orbCd = Math.max(0, sg.orbCd - dt);
    if (sg.burnT > 0) {
      sg.burnT -= dt;
      const dmg = sg.burnDps * dt * G.stats.dragonDamageMult;
      sg.burnAcc += dmg;
      if (Math.random() < dt * 8) G.parts.push({ x: sg.x, y: sg.y, z: 14 + Math.random() * 10, vx: rnd(-10, 10), vy: rnd(-8, 8), vz: rnd(40, 90), life: 0.4, max: 0.4, col: Math.random() < 0.5 ? '#ffb020' : '#ff5a10', size: 2.4, grav: -60 });
      if (sg.burnAcc >= Math.max(1, sg.max * 0.06) || sg.burnT <= 0) {
        const a = sg.burnAcc; sg.burnAcc = 0;
        if (a > 0.01) { addText(sg.x, sg.y - 6, String(Math.max(1, Math.round(a))), '#ff9a30', 11); }
      }
      sg.hp -= dmg; G.dmgDealt += dmg;
      if (sg.hp <= 0 && sg.alive) killSeg(sg);
    }
  }
}

// ------------------------------------------------------------ damage
function healPlayer(a) { const P = G.player; P.hp = Math.min(G.stats.maxHp, P.hp + a); }
function damageSeg(sg, amt, o) {
  if (!sg.alive || amt <= 0) return 0;
  o = o || {};
  const dealt = Math.min(sg.hp, amt);
  sg.hp -= amt; sg.flash = 0.12; G.dmgDealt += dealt;
  if (G.stats.lifestealPct > 0 && !o.noSteal) healPlayer(dealt * G.stats.lifestealPct);
  if (!o.quiet) addText(sg.x + rnd(-6, 6), sg.y - 8, (o.label ? o.label + ' ' : '') + Math.max(1, Math.round(amt)) + (o.crit ? '!' : ''), o.crit ? '#ffe033' : (o.col || '#fff'), o.crit ? 19 : 13);
  if (sg.hp <= 0) killSeg(sg);
  return dealt;
}
function killSeg(sg) {
  if (!sg.alive) return;
  sg.alive = false; sg.hp = 0;
  const D = G.dragon; D.aliveCount--; G.kills++;
  const cols = sg.col ? ['#ffc21a', '#ffe066', '#d98a00', '#e0301e'] : ['#e0301e', '#ff6a3a', '#a01a10', '#ffc21a'];
  burst(sg.x, sg.y, 14, sg.i === D.leader ? 36 : 16, cols, 190, 0.8, 3.4);
  shake(sg.i === D.leader ? 8 : 2.2); sfx('kill');
  G.rings.push({ x: sg.x, y: sg.y, r: 4, max: 34, life: 0.25, maxLife: 0.25, col: '255,170,60' });
  if (D.aliveCount <= 0) { winGame(); return; }
  if (sg.i === D.leader) promoteHead(D);
}
function damageChest(c, amt, o) {
  o = o || {};
  const d = amt * G.stats.chestDamageMult;
  c.hp -= d; c.flash = 0.12; G.dmgDealt += 0;
  addText(c.x + rnd(-6, 6), c.y - 18, String(Math.max(1, Math.round(d))) + (o.crit ? '!' : ''), o.crit ? '#ffe033' : '#ffd9a0', o.crit ? 18 : 13);
  burst(c.x, c.y, 16, 4, ['#a8702f', '#ffd23a'], 100, 0.4, 2);
  if (c.hp <= 0) openChest(c);
}
function hurtPlayer(amt, src) {
  const P = G.player, st = G.stats;
  if (P.dead || P.invul > 0 || G.state !== 'playing' || G.debug.god) return;
  if (Math.random() < st.dodge) { addText(P.x, P.y - 30, 'DODGE', '#9fffe0', 14); sfx('dodge'); P.invul = 0.35; return; }
  amt *= 1 - st.armor;
  P.lastHit = G.time; P.invul = 0.9; P.hurtT = 0.35;
  if (P.shield > 0) { const ab = Math.min(P.shield, amt); P.shield -= ab; amt -= ab; addText(P.x, P.y - 32, '-' + Math.round(ab), '#7fd0ff', 13); }
  if (amt > 0) { P.hp -= amt; addText(P.x, P.y - 32, '-' + Math.max(1, Math.round(amt)), '#ff5a4a', 16); }
  G.flash = 1; shake(6); sfx('hurt');
  burst(P.x, P.y, 14, 10, ['#54a8ff', '#ffffff', '#ff5a4a'], 150, 0.5, 2.6);
  if (P.hp <= 0) {
    if (st.reviveCharges > 0) {
      st.reviveCharges -= 1; P.hp = st.maxHp * 0.5; P.invul = 2.6;
      const D = G.dragon; retractDragon(D, 300); D.stunT = 1.6; D.kb = 0;
      addText(P.x, P.y - 44, 'REVIVED!', '#ffe066', 22); sfx('revive'); banner('Second Wind!', 1.4);
      G.rings.push({ x: P.x, y: P.y, r: 8, max: 160, life: 0.6, maxLife: 0.6, col: '255,240,140' });
      burst(P.x, P.y, 16, 40, ['#fff2a8', '#ffe066', '#ffffff'], 260, 0.9, 3.4);
    } else { P.hp = 0; P.dead = true; loseGame(); }
  }
}

// ------------------------------------------------------------ bullets & shooting
function allTargets() {
  const out = [];
  for (const s of G.dragon.segs) if (s.alive) out.push(s);
  for (const c of G.chests) out.push(c);
  return out;
}
function nearestTarget(x, y, maxD, exclude) {
  let best = null, bd = maxD;
  for (const s of G.dragon.segs) {
    if (!s.alive || (exclude && exclude.includes(s))) continue;
    const d = hyp(s.x - x, s.y - y) - s.r; if (d < bd) { bd = d; best = s; }
  }
  for (const c of G.chests) {
    if (exclude && exclude.includes(c)) continue;
    const d = hyp(c.x - x, c.y - y) - c.r; if (d < bd) { bd = d; best = c; }
  }
  return best;
}
function pickAutoTarget() {
  const P = G.player, st = G.stats; let best = null, bs = 1e9;
  for (const s of G.dragon.segs) {
    if (!s.alive) continue;
    const d = hyp(s.x - P.x, s.y - P.y) - s.r;
    if (d > st.range) continue;
    const sc = d * 0.85 - (s.i === G.dragon.leader ? 20 : 0);
    if (sc < bs) { bs = sc; best = s; }
  }
  for (const c of G.chests) {
    const d = hyp(c.x - P.x, c.y - P.y) - c.r;
    if (d > st.range) continue;
    if (d < bs) { bs = d; best = c; }
  }
  return best;
}
function spawnBullet(a) {
  const P = G.player, st = G.stats;
  const crit = Math.random() < st.critChance;
  G.bullets.push({
    x: P.x + Math.cos(a) * 12, y: P.y + Math.sin(a) * 12, a, spd: st.bulletSpeed,
    dmg: st.damage * (crit ? st.critMult : 1), crit, r: 4 * st.bulletSize, left: st.range + 24,
    pierce: st.pierce, bounce: st.bounces, hit: [], trail: [],
  });
}
function fireVolley(a) {
  const st = G.stats, n = st.multishot, step = (st.spreadDeg * PI) / 180;
  for (let k = 0; k < n; k++) spawnBullet(a + (k - (n - 1) / 2) * step);
  const m = st.rearShots;
  for (let k = 0; k < m; k++) spawnBullet(a + PI + (k - (m - 1) / 2) * step);
  G.player.muzzle = 0.06; sfx('shoot');
}
function steerBullet(b, dt) {
  const st = G.stats; let best = null, bd = 260;
  for (const s of G.dragon.segs) {
    if (!s.alive || b.hit.includes(s)) continue;
    const d = hyp(s.x - b.x, s.y - b.y); if (d < bd) { bd = d; best = s; }
  }
  for (const c of G.chests) {
    if (b.hit.includes(c)) continue;
    const d = hyp(c.x - b.x, c.y - b.y); if (d < bd) { bd = d; best = c; }
  }
  if (!best) return;
  let da = Math.atan2(best.y - b.y, best.x - b.x) - b.a;
  while (da > PI) da -= TAU; while (da < -PI) da += TAU;
  if (Math.abs(da) > 1.4) return; // only if roughly ahead
  const maxT = st.homing * 7 * dt;
  b.a += clamp(da, -maxT, maxT);
}
function findBulletHit(b) {
  let best = null, bd = 1e9, kind = '';
  for (const s of G.dragon.segs) {
    if (!s.alive || b.hit.includes(s)) continue;
    const d = hyp(s.x - b.x, s.y - b.y);
    if (d < s.r + b.r && d < bd) { bd = d; best = s; kind = 'seg'; }
  }
  for (const c of G.chests) {
    if (b.hit.includes(c)) continue;
    const d = hyp(c.x - b.x, c.y - b.y);
    if (d < c.r + b.r && d < bd) { bd = d; best = c; kind = 'chest'; }
  }
  return best ? { obj: best, kind } : null;
}
function chainFrom(sg, n, dmg) {
  const D = G.dragon, used = [sg]; let cur = sg;
  for (let k = 0; k < n; k++) {
    let best = null, bd = 150;
    for (const s of D.segs) {
      if (!s.alive || used.includes(s)) continue;
      const d = hyp(s.x - cur.x, s.y - cur.y); if (d < bd) { bd = d; best = s; }
    }
    if (!best) break;
    G.arcs.push({ x1: cur.x, y1: cur.y, x2: best.x, y2: best.y, life: 0.2, seed: Math.random() * 100 });
    used.push(best); damageSeg(best, dmg, { col: '#aee6ff' }); sfx('zap');
    cur = best;
  }
}
function explode(x, y, rad, dmg, except) {
  const D = G.dragon, st = G.stats;
  G.rings.push({ x, y, r: 4, max: rad, life: 0.3, maxLife: 0.3, col: '255,150,40' });
  burst(x, y, 12, 10, ['#ffb020', '#ff5a10', '#fff2a8'], 140, 0.4, 2.8);
  sfx('boom');
  for (const s of D.segs) {
    if (!s.alive || s === except) continue;
    if (hyp(s.x - x, s.y - y) <= rad + s.r) damageSeg(s, dmg * 0.5 * st.dragonDamageMult, { col: '#ffb060' });
  }
  for (const c of G.chests.slice()) {
    if (c === except) continue;
    if (hyp(c.x - x, c.y - y) <= rad + c.r) damageChest(c, dmg * 0.5);
  }
}
function onBulletHit(b, h) {
  const st = G.stats, D = G.dragon;
  b.hit.push(h.obj); sfx('hit');
  burst(b.x, b.y, 14, 5, ['#fff2a8', '#ffffff', '#ffb020'], 120, 0.3, 2);
  if (h.kind === 'seg') {
    const sg = h.obj, dmg = b.dmg * st.dragonDamageMult;
    damageSeg(sg, dmg, { crit: b.crit });
    if (sg.alive) {
      if (st.burnDps > 0) { sg.burnT = 3; sg.burnDps = st.burnDps; }
      if (st.executeThreshold > 0 && sg.hp / sg.max < st.executeThreshold) damageSeg(sg, sg.hp + 1, { label: '☠', col: '#ff9a9a', noSteal: false });
    }
    if (st.slowPct > 0) { D.slowT = 1.5; D.slowAmt = st.slowPct; }
    if (st.knockback > 0) D.kb = Math.min(60, D.kb + st.knockback);
    if (st.chainLightning > 0) chainFrom(sg, st.chainLightning, dmg * 0.5);
  } else {
    damageChest(h.obj, b.dmg, { crit: b.crit });
  }
  if (st.explosiveRadius > 0) explode(b.x, b.y, st.explosiveRadius, b.dmg, h.obj);
  if (b.pierce > 0) { b.pierce--; return false; }
  if (b.bounce > 0) {
    b.bounce--;
    const t = nearestTarget(b.x, b.y, 380, b.hit);
    if (t) b.a = Math.atan2(t.y - b.y, t.x - b.x); else b.a += PI + rnd(-0.6, 0.6);
    b.left = Math.max(b.left, 220);
    return false;
  }
  return true;
}
function updateBullets(dt) {
  const st = G.stats;
  for (let bi = G.bullets.length - 1; bi >= 0; bi--) {
    const b = G.bullets[bi];
    if (st.homing > 0) steerBullet(b, dt);
    const move = b.spd * dt, n = Math.max(1, Math.ceil(move / 10)), sm = move / n;
    let dead = false;
    for (let k = 0; k < n && !dead; k++) {
      b.x += Math.cos(b.a) * sm; b.y += Math.sin(b.a) * sm; b.left -= sm;
      const h = findBulletHit(b);
      if (h && onBulletHit(b, h)) dead = true;
      if (b.left <= 0) dead = true;
      if (G.state !== 'playing') break;
    }
    b.trail.push(b.x, b.y); if (b.trail.length > 14) b.trail.splice(0, 2);
    if (dead || b.x < -100 || b.y < -100 || b.x > G.M.W + 100 || b.y > G.M.H + 100) G.bullets.splice(bi, 1);
  }
}

// ------------------------------------------------------------ player update
function inputVector() {
  let ix = 0, iy = 0; const k = input.keys;
  if (k.a || k.arrowleft) ix -= 1; if (k.d || k.arrowright) ix += 1;
  if (k.w || k.arrowup) iy -= 1; if (k.s || k.arrowdown) iy += 1;
  if (input.joy) { ix += input.joy.vx; iy += input.joy.vy; }
  const l = hyp(ix, iy); if (l > 1) { ix /= l; iy /= l; }
  return [ix, iy];
}
function obstacleBlocked(x, y, ox, oy) {
  for (const c of G.chests) {
    const d = hyp(c.x - x, c.y - y), lim = c.r + PR;
    if (d < lim && d < hyp(c.x - ox, c.y - oy)) return true;
  }
  for (const s of G.dragon.segs) {
    if (!s.alive) continue;
    const d = hyp(s.x - x, s.y - y), lim = s.r + PR;
    if (d < lim && d < hyp(s.x - ox, s.y - oy)) return true;
  }
  return false;
}
function canStand(x, y, ox, oy) { return circleWalkable(G.M, x, y, PR) && !obstacleBlocked(x, y, ox, oy); }
function movePlayer(dt) {
  const P = G.player, st = G.stats, M = G.M;
  const [ix, iy] = inputVector();
  const sp = st.moveSpeed;
  const dx = ix * sp * dt, dy = iy * sp * dt;
  P.moving = hyp(ix, iy) > 0.1;
  if (P.moving) { P.walk += dt * 11; P.lastDirX = ix; P.lastDirY = iy; }
  const ox = P.x, oy = P.y;
  const tryAxis = (ax, amt) => {
    if (!amt) return true;
    const nx = ax === 0 ? P.x + amt : P.x, ny = ax === 1 ? P.y + amt : P.y;
    if (canStand(nx, ny, P.x, P.y)) { P.x = nx; P.y = ny; return true; }
    return false;
  };
  const okx = tryAxis(0, dx), oky = tryAxis(1, dy);
  // corner assist: blocked on one axis -> slide toward the nearest corridor centre line
  if (!okx && dx) {
    const yl = M.ny(0) + Math.round((P.y - M.ny(0)) / S) * S, off = yl - P.y;
    if (Math.abs(off) > 0.01 && Math.abs(off) <= HW) { tryAxis(1, Math.sign(off) * Math.min(Math.abs(off), Math.abs(dx))); tryAxis(0, dx); }
  }
  if (!oky && dy) {
    const xl = M.nx(0) + Math.round((P.x - M.nx(0)) / S) * S, off = xl - P.x;
    if (Math.abs(off) > 0.01 && Math.abs(off) <= HW) { tryAxis(0, Math.sign(off) * Math.min(Math.abs(off), Math.abs(dy))); tryAxis(1, dy); }
  }
  // push-out from obstacles (dragon moving into us)
  const push = (o) => {
    const d = hyp(P.x - o.x, P.y - o.y), lim = o.r + PR;
    if (d < lim && d > 0.001) {
      const nx = (P.x - o.x) / d, ny = (P.y - o.y) / d, ov = lim - d;
      for (const [mx, my] of [[nx * ov, ny * ov], [nx * ov, 0], [0, ny * ov]]) {
        if (circleWalkable(M, P.x + mx, P.y + my, PR)) { P.x += mx; P.y += my; return; }
      }
    }
  };
  for (const c of G.chests) push(c);
  for (const s of G.dragon.segs) if (s.alive) push(s);
  if (!circleWalkable(M, P.x, P.y, PR)) { // safety: never leave the paths
    if (circleWalkable(M, ox, oy, PR)) { P.x = ox; P.y = oy; }
    else { const nn = nearestNode(M, P.x, P.y); P.x = nodeX(M, nn); P.y = nodeY(M, nn); }
  }
}
function updatePlayer(dt) {
  const P = G.player, st = G.stats;
  P.invul = Math.max(0, P.invul - dt); P.hurtT = Math.max(0, P.hurtT - dt); P.muzzle = Math.max(0, P.muzzle - dt);
  movePlayer(dt);
  if (st.regen > 0) healPlayer(st.regen * dt);
  if (st.shieldMax > 0) {
    if (G.time - P.lastHit > 5) P.shield = Math.min(st.shieldMax, P.shield + (st.shieldMax / 3) * dt);
    P.shield = Math.min(P.shield, st.shieldMax);
  } else P.shield = 0;
  P.hp = Math.min(P.hp, st.maxHp);

  // aim & shoot
  let ang = null, hasTarget = false;
  if (input.mouseDown && input.mouseIn && !input.touchActive) {
    const w = screenToWorld(input.mx, input.my);
    ang = Math.atan2(w.y - P.y, w.x - P.x); hasTarget = true;
  } else {
    const t = pickAutoTarget();
    if (t) {
      let tx = t.x, ty = t.y;
      if (t.vx !== undefined) { // lead moving segments
        const tt = hyp(tx - P.x, ty - P.y) / st.bulletSpeed;
        tx += t.vx * tt * 0.9; ty += t.vy * tt * 0.9;
      }
      ang = Math.atan2(ty - P.y, tx - P.x); hasTarget = true;
    }
  }
  if (ang === null) ang = P.moving ? Math.atan2(P.lastDirY, P.lastDirX) : P.aim;
  let da = ang - P.aim; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
  P.aim += da * Math.min(1, dt * 18);
  P.fireCd -= dt;
  if (hasTarget && P.fireCd <= 0) {
    fireVolley(ang);
    P.fireCd = 1 / st.fireRate;
  } else if (P.fireCd < -0.2) P.fireCd = 0;

  // orbitals
  P.orbA += dt * 4.2;
  const no = st.orbitals;
  for (let k = 0; k < no; k++) {
    const a = P.orbA + (k * TAU) / no, ox = P.x + Math.cos(a) * 42, oy = P.y + Math.sin(a) * 42;
    for (const s of G.dragon.segs) {
      if (!s.alive || s.orbCd > 0) continue;
      if (hyp(s.x - ox, s.y - oy) < s.r + 9) { s.orbCd = 0.35; damageSeg(s, st.damage * 0.7 * st.dragonDamageMult, { col: '#d8f2ff' }); sfx('hit'); }
    }
    for (const c of G.chests.slice()) {
      if ((c.orbCd || 0) > G.time) continue;
      if (hyp(c.x - ox, c.y - oy) < c.r + 9) { c.orbCd = G.time + 0.35; damageChest(c, st.damage * 0.7); }
    }
  }

  // dragon contact
  if (!P.dead) {
    for (const s of G.dragon.segs) {
      if (!s.alive) continue;
      if (hyp(s.x - P.x, s.y - P.y) < s.r + PR + 2) { hurtPlayer(s.i === G.dragon.leader ? 18 : 10, s); if (P.invul > 0) break; }
    }
  }
}

// ============================================================ win / lose / upgrades UI
function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('on'));
  if (id) $(id).classList.add('on');
}
function setPlayingClass(on) { document.body.classList.toggle('playing', on); }
function fmtTime(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }
function statsLine() {
  return `⏱ ${fmtTime(G.time)} &nbsp;·&nbsp; 🐉 segments destroyed: ${G.kills}/${SEGMENTS} &nbsp;·&nbsp; 🧰 chests: ${G.opened} &nbsp;·&nbsp; ⬆ upgrades: ${Object.values(G.picks).reduce((a, b) => a + b, 0)}`;
}
function winGame() {
  if (G.state === 'ending' || G.state === 'win') return;
  G.state = 'ending'; G.endKind = 'win'; G.endT = 1.6; sfx('win'); shake(10);
  banner('DRAGON SLAIN!', 2);
}
function loseGame() {
  if (G.state === 'ending' || G.state === 'over') return;
  G.state = 'ending'; G.endKind = 'over'; G.endT = 1.1; sfx('lose'); shake(10);
  burst(G.player.x, G.player.y, 14, 40, ['#54a8ff', '#ffffff', '#2f6fd6'], 260, 1, 3.4);
}
function finishEnding() {
  if (G.endKind === 'win') { G.state = 'win'; $('winstats').innerHTML = statsLine(); $('winstats').className = 'stats'; showScreen('victory'); }
  else { G.state = 'over'; $('overstats').innerHTML = statsLine(); showScreen('gameover'); }
  $('banner').classList.remove('on');
}
function startGame() {
  newGame(); G.state = 'playing'; showScreen(null); setPlayingClass(true); updateHUD(true);
}
function drawCard() {
  const n = getUpgrades().length;
  if (!G.deck.length) { G.deck = []; for (let i = 0; i < n; i++) G.deck.push(i); for (let i = n - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = G.deck[i]; G.deck[i] = G.deck[j]; G.deck[j] = t; } }
  return G.deck.pop();
}
function showUpgrade() {
  const ups = getUpgrades();
  const a = drawCard(); let b = drawCard();
  if (b === a) { const alt = drawCard(); G.deck.unshift(b); b = alt; }
  G.offers = [a, b];
  const box = $('cards'); box.innerHTML = '';
  G.offers.forEach((ui, i) => {
    const u = ups[ui], have = G.picks[u.id] || 0;
    const el = document.createElement('button');
    el.className = 'card';
    el.innerHTML = `<span class="em"></span><span class="nm"></span><span class="ds"></span><span class="lv"></span><span class="ky">[${i + 1}]</span>`;
    el.querySelector('.em').textContent = u.emoji; el.querySelector('.nm').textContent = u.name; el.querySelector('.ds').textContent = u.desc;
    el.querySelector('.lv').textContent = have ? `Owned ×${have}` : '';
    el.addEventListener('click', () => pickUpgrade(i));
    box.appendChild(el);
  });
  G.modalT = performance.now(); G.state = 'upgrade'; showScreen('upmodal'); $('banner').classList.remove('on');
  input.mouseDown = false;
}
function applyUpgrade(up) {
  const st = G.stats, P = G.player, oldShield = st.shieldMax;
  try { up.apply(st, G); } catch (e) { console.warn('upgrade failed', up && up.id, e); }
  sanitizeStats(st);
  if (st.shieldMax > oldShield) P.shield += st.shieldMax - oldShield;
  P.hp = Math.min(P.hp, st.maxHp);
  G.picks[up.id] = (G.picks[up.id] || 0) + 1;
  renderUpgradeChips();
}
function pickUpgrade(i) {
  if (G.state !== 'upgrade' || !G.offers || performance.now() - G.modalT < 350) return;
  const up = getUpgrades()[G.offers[i]];
  applyUpgrade(up); G.pending = Math.max(0, G.pending - 1); sfx('pick');
  addText(G.player.x, G.player.y - 40, up.emoji + ' ' + up.name, '#ffe066', 15);
  G.offers = null; G.player.invul = Math.max(G.player.invul, 0.8);
  if (G.pending > 0) { showUpgrade(); return; }
  G.state = 'playing'; showScreen(null);
}
function renderUpgradeChips() {
  const box = $('upgrades'); box.innerHTML = '';
  const ups = getUpgrades();
  for (const id in G.picks) {
    const u = ups.find((x) => x.id === id); if (!u) continue;
    const el = document.createElement('div'); el.className = 'chip'; el.title = u.name + ' — ' + u.desc;
    el.textContent = u.emoji; const b = document.createElement('b'); b.textContent = '×' + G.picks[id]; el.appendChild(b);
    box.appendChild(el);
  }
}
function setTxt(el, v) { if (el._v !== v) { el._v = v; el.textContent = v; } }
function setW(el, p) { const v = Math.round(clamp(p, 0, 1) * 1000) / 10 + '%'; if (el._w !== v) { el._w = v; el.style.width = v; } }
function updateHUD(force) {
  const P = G.player, st = G.stats, D = G.dragon; if (!P || !D) return;
  setW($('hpfill'), P.hp / st.maxHp);
  setW($('shieldfill'), st.shieldMax > 0 ? P.shield / st.shieldMax : 0);
  setTxt($('hptext'), Math.ceil(P.hp) + ' / ' + Math.round(st.maxHp) + (P.shield > 0.5 ? '  🛡' + Math.ceil(P.shield) : ''));
  let sum = 0; for (const s of D.segs) if (s.alive) sum += s.hp;
  setW($('dfill'), sum / D.totalMax);
  setTxt($('dtext'), `${D.aliveCount}/${SEGMENTS} segments`);
  setTxt($('chestcount'), '🧰 ' + G.opened);
}
function togglePause() {
  if (G.state === 'playing') { G.state = 'paused'; showScreen('pause'); }
  else if (G.state === 'paused') { G.state = 'playing'; showScreen(null); }
}
function toggleMute() { muted = !muted; $('mutebtn').textContent = muted ? '🔇' : '🔊'; }

// ============================================================ debug helpers (used by verifiers)
G.debug = {
  god: false,
  killDragon() { for (const s of G.dragon.segs.slice().reverse()) if (s.alive) killSeg(s); },
  openAllChests() { for (const c of G.chests.slice()) openChest(c); },
  openNearestChest() { let b = null, bd = 1e9; for (const c of G.chests) { const d = hyp(c.x - G.player.x, c.y - G.player.y); if (d < bd) { bd = d; b = c; } } if (b) openChest(b); return !!b; },
  killHead() { const D = G.dragon; const s = D.segs[D.leader]; if (s && s.alive) damageSeg(s, 1e6); },
  setHp(n) { G.player.hp = n; },
  damagePlayer(n) { G.player.invul = 0; hurtPlayer(n); },
  teleportToNode(id) { const p = nodePos(id); G.player.x = p.x; G.player.y = p.y; },
  give(idx) { applyUpgrade(getUpgrades()[idx]); },
  skipGrace() { G.grace = 0; },
  pickOffer(i) { G.modalT = 0; pickUpgrade(i); },
  start() { startGame(); },
  input,
  sim(secs, fn) { const n = Math.round(secs * 60); for (let i = 0; i < n && G.state === 'playing'; i++) { if (fn) fn(G, i); update(1 / 60); if (G.state === 'upgrade') G.debug.pickOffer(0); } return G.state; },
};

G.fn = { fireVolley, spawnBullet, updateBullets, explode, chainFrom, hurtPlayer, damageSeg, damageChest, killSeg, updatePlayer, updateDragon, retractDragon, applyUpgrade, getUpgrades, sanitizeStats, dragonSpeed, pickAutoTarget, update, makeChest, openChest };

// ============================================================ update
function updateEmbers(dt) {
  if (!G.embers.length) for (let i = 0; i < 70; i++) G.embers.push({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, s: 1 + Math.random() * 2.2, p: Math.random() * 6, par: 0.3 + Math.random() * 0.7 });
  for (const e of G.embers) { e.y -= e.v * dt; if (e.y < -0.05) { e.y = 1.05; e.x = Math.random(); } e.p += dt * 1.5; }
}
function update(dt) {
  G.shake = Math.max(0, G.shake - 28 * dt); G.flash = Math.max(0, G.flash - dt * 2.2);
  updateEmbers(dt);
  const P = G.player;
  if (!P) return;
  // camera follow
  const tx = P.x + SKX * P.y, ty = SKY * P.y - 12;
  const f = Math.min(1, dt * 6); G.cam.x += (tx - G.cam.x) * f; G.cam.y += (ty - G.cam.y) * f;
  // banner timeout
  if (G.bannerT > 0) { G.bannerT -= dt; if (G.bannerT <= 0 && G.grace <= 0) $('banner').classList.remove('on'); }
  if (G.state === 'ending') {
    stepEffects(dt); G.endT -= dt; if (G.endT <= 0) finishEnding(); return;
  }
  if (G.state !== 'playing') return;
  G.time += dt;
  if (G.grace > 0) {
    G.grace -= dt;
    if (G.grace > 0) { G.bannerT = 1; const t = 'Dragon awakens in ' + Math.ceil(G.grace); const b = $('banner'); if (b.textContent !== t) b.textContent = t; b.classList.add('on'); }
    else { banner('🐉 The dragon is hunting you!', 2.2); sfx('roar'); }
  }
  updatePlayer(dt);
  if (G.state !== 'playing') return;
  updateDragon(dt);
  if (G.state !== 'playing') return;
  updateBullets(dt);
  for (const c of G.chests) c.flash = Math.max(0, c.flash - dt);
  G.chestTimer -= dt;
  const open = G.chests.length;
  if (open < 4) G.chestTimer = Math.min(G.chestTimer, 1.5);
  if (G.chestTimer <= 0) { if (open < 14) spawnChest(); G.chestTimer = open < 8 ? 7 : 13; }
  stepEffects(dt);
  if (G.pending > 0 && G.state === 'playing') showUpgrade();
  updateHUD();
}
function stepEffects(dt) {
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i]; p.life -= dt;
    if (p.life <= 0) { G.parts.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.grav * dt;
    if (p.z < 0 && p.grav > 0) { p.z = 0; p.vz *= -0.35; p.vx *= 0.7; p.vy *= 0.7; }
  }
  for (let i = G.texts.length - 1; i >= 0; i--) { const t = G.texts[i]; t.life -= dt; t.y += t.vy * dt * 0.5; if (t.life <= 0) G.texts.splice(i, 1); }
  for (let i = G.arcs.length - 1; i >= 0; i--) { G.arcs[i].life -= dt; if (G.arcs[i].life <= 0) G.arcs.splice(i, 1); }
  for (let i = G.rings.length - 1; i >= 0; i--) { G.rings[i].life -= dt; if (G.rings[i].life <= 0) G.rings.splice(i, 1); }
}

// ============================================================ rendering
function screenToWorld(mx, my) {
  const u = (mx - cw / 2) / zoom + G.cam.x, v = (my - ch / 2) / zoom + G.cam.y;
  const y = v / SKY; return { x: u - SKX * y, y };
}
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2); cw = window.innerWidth; ch = window.innerHeight;
  cv.width = Math.floor(cw * dpr); cv.height = Math.floor(ch * dpr);
  zoom = clamp(Math.min(cw / 760, ch / 470), 0.62, 1.9);
}
const FAR = [[0.08, 0.5, 60], [0.22, 0.7, 90], [0.37, 0.45, 50], [0.55, 0.65, 80], [0.7, 0.5, 55], [0.86, 0.72, 95], [0.97, 0.55, 60]];
function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, ch);
  g.addColorStop(0, '#ff9a3a'); g.addColorStop(0.45, '#f2701a'); g.addColorStop(1, '#bf3d08');
  ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
  const cx = G.cam.x, cy = G.cam.y;
  const rg = ctx.createRadialGradient(cw * 0.5 - cx * 0.04, ch * 0.28, 10, cw * 0.5 - cx * 0.04, ch * 0.28, Math.max(cw, ch) * 0.7);
  rg.addColorStop(0, 'rgba(255,230,120,0.55)'); rg.addColorStop(1, 'rgba(255,140,30,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, cw, ch);
  // far, faint pillars (parallax)
  ctx.fillStyle = 'rgba(150,50,5,0.22)';
  for (const [fx, fh, fw] of FAR) {
    const x = (((fx * cw * 1.6 - cx * 0.12) % (cw * 1.6)) + cw * 1.6) % (cw * 1.6) - cw * 0.3;
    ctx.fillRect(x, ch * (1 - fh) - cy * 0.05, fw * 0.5 * zoom, ch);
  }
  // embers
  for (const e of G.embers) {
    const x = (((e.x * cw - cx * e.par * 0.5) % cw) + cw) % cw, y = e.y * ch;
    ctx.globalAlpha = 0.45 + 0.4 * Math.sin(e.p);
    ctx.fillStyle = e.s > 2 ? '#fff2a8' : '#ffd23a';
    ctx.fillRect(x, y, e.s, e.s);
  }
  ctx.globalAlpha = 1;
}
const SEG_COL = [
  ['#d8281a', '#e8503a', '#8e140c'], // red: base, light, dark
  ['#ffc21a', '#ffe36a', '#c98200'], // yellow
];
function ell(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); }
function drawShadow(sx, sy, rx, ry, a) { ctx.fillStyle = `rgba(0,0,0,${a || 0.3})`; ell(sx, sy + 1, rx, ry); ctx.fill(); }
function hpBar(sx, sy, w, frac, col) {
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(sx - w / 2 - 1, sy - 1, w + 2, 5);
  ctx.fillStyle = col; ctx.fillRect(sx - w / 2, sy, w * clamp(frac, 0, 1), 3);
}
function drawSegment(sg) {
  const sx = sg.x + SKX * sg.y, sy = SKY * sg.y, r = sg.dr, c = SEG_COL[sg.col];
  drawShadow(sx, sy, r * 0.95, r * 0.45, 0.3);
  const cy = sy - r * 0.62;
  ctx.fillStyle = c[2]; ell(sx, cy + 2, r, r * 0.92); ctx.fill();
  ctx.fillStyle = c[0]; ell(sx, cy, r, r * 0.9); ctx.fill();
  ctx.fillStyle = c[1]; ell(sx - r * 0.1, cy - r * 0.2, r * 0.72, r * 0.5); ctx.fill();
  ctx.strokeStyle = c[2]; ctx.lineWidth = 1.5;
  for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.arc(sx, cy + r * (0.05 + k * 0.3), r * (0.62 - k * 0.14), 0.2 * PI, 0.8 * PI); ctx.stroke(); }
  if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, sg.flash * 8)})`; ell(sx, cy, r, r * 0.9); ctx.fill(); }
  if (sg.burnT > 0) { ctx.fillStyle = 'rgba(255,120,20,0.28)'; ell(sx, cy, r, r * 0.9); ctx.fill(); }
  if (sg.hp < sg.max) hpBar(sx, cy - r * 0.95 - 6, 22, sg.hp / sg.max, sg.hp / sg.max > 0.35 ? '#6bff6b' : '#ff6a4a');
}
function drawHead(sg, D) {
  const sx = sg.x + SKX * sg.y, sy = SKY * sg.y;
  drawShadow(sx, sy, 30, 14, 0.35);
  ctx.save(); ctx.translate(sx, sy - 17);
  const a = D.ang; ctx.rotate(a); if (Math.cos(a) < 0) ctx.scale(1, -1);
  ctx.scale(1, 0.9);
  const roar = D.roarT > 0 ? Math.sin(G.time * 40) * 1.2 : 0; ctx.translate(roar, 0);
  const red = '#d8281a', dk = '#7a0d08', hi = '#f2573a';
  // claws
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#ffc21a'; ell(10, sgn * 24, 10, 5.5); ctx.fill();
    ctx.fillStyle = '#fff4d0';
    for (let t = -1; t <= 1; t++) { ctx.beginPath(); ctx.moveTo(17, sgn * 24 + t * 3.5 - 1.5); ctx.lineTo(24, sgn * 24 + t * 4.5); ctx.lineTo(17, sgn * 24 + t * 3.5 + 1.5); ctx.fill(); }
  }
  // horns
  ctx.fillStyle = '#f3e2b8'; ctx.strokeStyle = '#8a7340'; ctx.lineWidth = 1;
  for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-4, sgn * 13); ctx.lineTo(-26, sgn * 30); ctx.lineTo(-10, sgn * 20); ctx.lineTo(2, sgn * 20); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  // back spikes
  ctx.fillStyle = '#ffc21a';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-14 - i * 6, -4); ctx.lineTo(-22 - i * 6, 0); ctx.lineTo(-14 - i * 6, 4); ctx.fill(); }
  // skull + snout
  ctx.fillStyle = dk; ell(0, 1.5, 28, 22); ctx.fill();
  ctx.fillStyle = red; ell(0, 0, 27, 21); ctx.fill();
  ctx.fillStyle = hi; ell(-3, -6, 17, 8); ctx.fill();
  ctx.fillStyle = '#e8452c'; ell(19, 0, 15, 12); ctx.fill();
  ctx.strokeStyle = dk; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(10, 0); ctx.quadraticCurveTo(24, 3, 33, 0); ctx.stroke();
  ctx.fillStyle = '#fff'; for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(26, sgn * 1); ctx.lineTo(28, sgn * 7); ctx.lineTo(30, sgn * 1); ctx.fill(); }
  ctx.fillStyle = dk; for (const sgn of [-1, 1]) { ell(29, sgn * 5.5, 1.8, 1.4); ctx.fill(); }
  // eyes
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#fff8d0'; ell(5, sgn * 11, 5.6, 5.2); ctx.fill();
    ctx.fillStyle = '#111'; ell(7, sgn * 11, 2.6, 3.4); ctx.fill();
    ctx.strokeStyle = dk; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-1, sgn * 18); ctx.lineTo(11, sgn * 7); ctx.stroke();
  }
  if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.8, sg.flash * 8)})`; ell(0, 0, 27, 21); ctx.fill(); }
  ctx.restore();
  hpBar(sx, sy - 52, 40, sg.hp / sg.max, '#ff5a3a');
}
function drawChest(c) {
  const sx = c.x + SKX * c.y, sy = SKY * c.y;
  const age = G.time - c.born, sc = age < 0.4 ? 0.3 + 0.7 * Math.min(1, age / 0.4) * (1 + 0.25 * Math.sin(age * 8)) : 1;
  drawShadow(sx, sy, 24, 10, 0.35);
  // glow
  const gl = 0.25 + 0.15 * Math.sin(G.time * 3 + c.phase);
  const rg = ctx.createRadialGradient(sx, sy - 14, 4, sx, sy - 14, 42); rg.addColorStop(0, `rgba(255,220,90,${gl})`); rg.addColorStop(1, 'rgba(255,220,90,0)');
  ctx.fillStyle = rg; ctx.fillRect(sx - 44, sy - 58, 88, 88);
  ctx.save(); ctx.translate(sx, sy); ctx.scale(sc, sc);
  const w = 22;
  ctx.fillStyle = '#7a4a1e'; ctx.strokeStyle = '#2e1808'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.rect(-w, -19, w * 2, 18); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#9a6228'; ctx.beginPath(); ctx.moveTo(-w, -19); ctx.quadraticCurveTo(0, -43, w, -19); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-w, -10); ctx.lineTo(w, -10); ctx.stroke();
  ctx.fillStyle = '#ffcc33'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 1;
  for (const bx of [-w + 3, w - 8]) { ctx.beginPath(); ctx.rect(bx, -31, 5, 30); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.rect(-4.5, -24, 9, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5a3a00'; ell(0, -19.5, 1.6, 2.2); ctx.fill();
  if (c.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.8, c.flash * 8)})`; ctx.fillRect(-w, -40, w * 2, 40); }
  ctx.restore();
  if (c.hp < c.max) hpBar(sx, sy - 48, 34, c.hp / c.max, '#ffd23a');
}
function drawPlayer(P) {
  const sx = P.x + SKX * P.y, sy = SKY * P.y;
  const st = G.stats;
  drawShadow(sx, sy, 10, 5, 0.35);
  if (P.invul > 0 && Math.floor(G.time * 14) % 2 === 0 && P.hurtT > 0) ctx.globalAlpha = 0.4;
  const ax0 = Math.cos(P.aim) + SKX * Math.sin(P.aim), ay0 = SKY * Math.sin(P.aim), al = hyp(ax0, ay0) || 1, ax = ax0 / al, ay = ay0 / al;
  const bob = P.moving ? Math.abs(Math.sin(P.walk)) * 1.6 : Math.sin(G.time * 3) * 0.5;
  // legs
  ctx.strokeStyle = '#1f5fc4'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  const lw = P.moving ? Math.sin(P.walk) * 4 : 0;
  ctx.beginPath(); ctx.moveTo(sx - 3, sy - 8); ctx.lineTo(sx - 3 + lw, sy - 0.5); ctx.moveTo(sx + 3, sy - 8); ctx.lineTo(sx + 3 - lw, sy - 0.5); ctx.stroke();
  const gunBehind = ay < -0.2;
  const drawGun = () => {
    const gy = sy - 15 - bob;
    ctx.strokeStyle = '#2a2a33'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(sx + ax * 2, gy + ay * 2); ctx.lineTo(sx + ax * 14, gy + ay * 14); ctx.stroke();
    ctx.strokeStyle = '#8a8a99'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx + ax * 10, gy + ay * 10); ctx.lineTo(sx + ax * 17, gy + ay * 17); ctx.stroke();
    ctx.fillStyle = '#7fbcff'; ctx.beginPath(); ctx.arc(sx + ax * 5, gy + ay * 5, 3, 0, TAU); ctx.fill();
    if (P.muzzle > 0) { ctx.fillStyle = '#fff2a8'; ctx.beginPath(); ctx.arc(sx + ax * 20, gy + ay * 20, 4.5, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,170,40,0.7)'; ctx.beginPath(); ctx.arc(sx + ax * 20, gy + ay * 20, 7, 0, TAU); ctx.fill(); }
  };
  if (gunBehind) drawGun();
  ctx.fillStyle = '#2f86f5'; ell(sx, sy - 14 - bob, 7.2, 8.5); ctx.fill();
  ctx.fillStyle = '#6bb5ff'; ell(sx - 1, sy - 16 - bob, 4, 4.5); ctx.fill();
  // head
  ctx.fillStyle = '#1f6fd6'; ctx.beginPath(); ctx.arc(sx, sy - 26 - bob, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = '#4aa0ff'; ctx.beginPath(); ctx.arc(sx - 0.5, sy - 26.8 - bob, 8.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff'; for (const e of [-3.4, 3.4]) { ctx.beginPath(); ctx.arc(sx + e + ax * 2.2, sy - 26 - bob + ay * 1.5, 2.4, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#111'; for (const e of [-3.4, 3.4]) { ctx.beginPath(); ctx.arc(sx + e + ax * 3, sy - 26 - bob + ay * 2, 1.3, 0, TAU); ctx.fill(); }
  if (!gunBehind) drawGun();
  ctx.globalAlpha = 1;
  if (P.shield > 0.5) {
    ctx.strokeStyle = `rgba(120,220,255,${0.35 + 0.4 * (P.shield / Math.max(1, st.shieldMax))})`; ctx.lineWidth = 2;
    ell(sx, sy - 16, 17, 21); ctx.stroke(); ctx.fillStyle = 'rgba(120,200,255,0.12)'; ctx.fill();
  }
  // orbitals
  for (let k = 0; k < st.orbitals; k++) {
    const a = P.orbA + (k * TAU) / st.orbitals, ox = P.x + Math.cos(a) * 42, oy = P.y + Math.sin(a) * 42;
    const osx = ox + SKX * oy, osy = SKY * oy - 12;
    ctx.save(); ctx.translate(osx, osy); ctx.rotate(P.orbA * 3);
    ctx.fillStyle = '#e8f6ff'; ctx.strokeStyle = '#5aa8d8'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(0, -4); ctx.lineTo(9, 0); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
}
function drawWorld() {
  const R = G.R, D = G.dragon, P = G.player;
  ctx.drawImage(R.canvas, -PADX, -PADY, R.w, R.h);
  // rings on the ground
  for (const r of G.rings) {
    const t = 1 - r.life / r.maxLife, rad = lerp(r.r, r.max, t), sx = r.x + SKX * r.y, sy = SKY * r.y;
    ctx.strokeStyle = `rgba(${r.col},${1 - t})`; ctx.lineWidth = 3 * (1 - t) + 1; ell(sx, sy - 6, rad, rad * 0.6); ctx.stroke();
  }
  const items = [];
  for (const c of G.chests) items.push([c.y, 0, c]);
  for (const s of D.segs) if (s.alive) items.push([s.y - s.i * 0.01, s.i === D.leader ? 2 : 1, s]);
  if (!P.dead) items.push([P.y, 3, P]);
  items.sort((a, b) => a[0] - b[0]);
  for (const it of items) {
    if (it[1] === 0) drawChest(it[2]); else if (it[1] === 1) drawSegment(it[2]); else if (it[1] === 2) drawHead(it[2], D); else drawPlayer(it[2]);
  }
  // bullets
  for (const b of G.bullets) {
    const n = b.trail.length;
    ctx.lineCap = 'round';
    for (let i = 2; i < n; i += 2) {
      const a = i / n;
      ctx.strokeStyle = b.crit ? `rgba(255,220,60,${a * 0.8})` : `rgba(255,245,190,${a * 0.7})`; ctx.lineWidth = b.r * 1.5 * a + 0.5;
      ctx.beginPath(); ctx.moveTo(b.trail[i - 2] + SKX * b.trail[i - 1], SKY * b.trail[i - 1] - 15); ctx.lineTo(b.trail[i] + SKX * b.trail[i + 1], SKY * b.trail[i + 1] - 15); ctx.stroke();
    }
    const bx = b.x + SKX * b.y, by = SKY * b.y - 15;
    ctx.fillStyle = b.crit ? '#ffd21a' : '#fffbe0'; ctx.beginPath(); ctx.arc(bx, by, b.r + 1, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,60,0.4)'; ctx.beginPath(); ctx.arc(bx, by, b.r + 4, 0, TAU); ctx.fill();
  }
  // lightning
  for (const a of G.arcs) {
    ctx.strokeStyle = `rgba(190,235,255,${a.life / 0.2})`; ctx.lineWidth = 2.5; ctx.beginPath();
    const x1 = a.x1 + SKX * a.y1, y1 = SKY * a.y1 - 14, x2 = a.x2 + SKX * a.y2, y2 = SKY * a.y2 - 14;
    ctx.moveTo(x1, y1);
    for (let i = 1; i < 6; i++) { const t = i / 6; ctx.lineTo(lerp(x1, x2, t) + (Math.random() - 0.5) * 12, lerp(y1, y2, t) + (Math.random() - 0.5) * 12); }
    ctx.lineTo(x2, y2); ctx.stroke();
  }
  // particles
  for (const p of G.parts) {
    const a = clamp(p.life / p.max, 0, 1), sx = p.x + SKX * p.y, sy = SKY * p.y - p.z;
    ctx.globalAlpha = a; ctx.fillStyle = p.col; ctx.fillRect(sx - p.size / 2, sy - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  // floating texts
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const t of G.texts) {
    const a = clamp(t.life / t.max * 1.6, 0, 1), sx = t.x + SKX * t.y, sy = SKY * t.y - 24 - (1 - t.life / t.max) * 22;
    ctx.globalAlpha = a; ctx.font = `900 ${t.size}px system-ui,sans-serif`;
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(40,10,0,0.85)'; ctx.strokeText(t.txt, sx, sy);
    ctx.fillStyle = t.col; ctx.fillText(t.txt, sx, sy);
  }
  ctx.globalAlpha = 1;
}
function drawOverlay() {
  const D = G.dragon, P = G.player;
  const toScr = (x, y) => ({ x: (x + SKX * y - G.cam.x) * zoom + cw / 2, y: (SKY * y - G.cam.y) * zoom + ch / 2 });
  // offscreen arrows: dragon head (red) & nearest chest (gold)
  const arrow = (x, y, col) => {
    const p = toScr(x, y), m = 34;
    if (p.x > m && p.x < cw - m && p.y > m + 20 && p.y < ch - m) return;
    const cx = cw / 2, cy = ch / 2, dx = p.x - cx, dy = p.y - cy;
    const k = Math.min((cw / 2 - m) / (Math.abs(dx) || 1), (ch / 2 - m) / (Math.abs(dy) || 1));
    const ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
    ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  };
  if (G.state === 'playing' || G.state === 'upgrade') {
    const h = D.segs[D.leader]; if (h && h.alive) arrow(h.x, h.y, '#ff3a22');
    let bc = null, bd = 1e9; for (const c of G.chests) { const d = hyp(c.x - P.x, c.y - P.y); if (d < bd) { bd = d; bc = c; } }
    if (bc) arrow(bc.x, bc.y, '#ffd23a');
  }
  // minimap
  const mm = G.R.mini, mw = Math.min(170, cw * 0.26), sc = mw / mm.width, mh = mm.height * sc;
  const mx = cw - mw - 10, my = 54;
  ctx.globalAlpha = 0.9; ctx.drawImage(mm, mx, my, mw, mh); ctx.globalAlpha = 1;
  const mp = (x, y) => [mx + ((x - MARGIN) / T) * 3 * sc, my + ((y - MARGIN) / T) * 3 * sc];
  for (const c of G.chests) { const [x, y] = mp(c.x, c.y); ctx.fillStyle = '#ffd23a'; ctx.fillRect(x - 1.5, y - 1.5, 3.5, 3.5); }
  for (const s of D.segs) if (s.alive) { const [x, y] = mp(s.x, s.y); ctx.fillStyle = s.i === D.leader ? '#ff2a10' : '#ff6a3a'; const z = s.i === D.leader ? 4.5 : 2.4; ctx.fillRect(x - z / 2, y - z / 2, z, z); }
  { const [x, y] = mp(P.x, P.y); ctx.fillStyle = '#6fd0ff'; ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke(); }
  // joystick
  if (input.joy) {
    const j = input.joy;
    ctx.globalAlpha = 0.45; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(j.bx, j.by, 56, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.8; ctx.fillStyle = '#ffd9a0'; ctx.beginPath(); ctx.arc(j.bx + j.vx * 40, j.by + j.vy * 40, 24, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  }
}
function render() {
  const k = dpr * zoom;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawBackground();
  if (!G.M || !G.player) return;
  const sh = G.shake, ox = (Math.random() - 0.5) * sh * 1.6, oy = (Math.random() - 0.5) * sh * 1.6;
  ctx.setTransform(k, 0, 0, k, (dpr * cw) / 2 - (G.cam.x + ox) * k, (dpr * ch) / 2 - (G.cam.y + oy) * k);
  drawWorld();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawOverlay();
  $('flash').style.opacity = G.flash > 0 ? String(Math.min(1, G.flash)) : '0';
}

// ============================================================ input wiring
function bindInput() {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    input.keys[k] = true;
    if (k === 'm') toggleMute();
    if (k === 'p' || k === 'escape') togglePause();
    if (G.state === 'upgrade' && (k === '1' || k === '2')) pickUpgrade(+k - 1);
    if (k === 'enter') {
      if (G.state === 'title' || G.state === 'over' || G.state === 'win') startGame();
      else if (G.state === 'paused') togglePause();
    }
    initAudio();
  });
  window.addEventListener('keyup', (e) => { delete input.keys[e.key.toLowerCase()]; });
  window.addEventListener('blur', () => { input.keys = {}; input.mouseDown = false; if (G.state === 'playing') togglePause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'playing') togglePause(); });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    initAudio();
    if (e.pointerType === 'mouse') { if (e.button === 0) input.mouseDown = true; input.mx = e.clientX; input.my = e.clientY; input.mouseIn = true; }
    else {
      input.touchActive = true;
      if (!input.joy) { input.joy = { id: e.pointerId, bx: e.clientX, by: e.clientY, vx: 0, vy: 0 }; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } }
    }
    e.preventDefault();
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { input.mx = e.clientX; input.my = e.clientY; input.mouseIn = true; return; }
    const j = input.joy;
    if (j && j.id === e.pointerId) {
      let dx = e.clientX - j.bx, dy = e.clientY - j.by; const l = hyp(dx, dy), R = 56;
      if (l > R) { j.bx += (dx / l) * (l - R); j.by += (dy / l) * (l - R); dx = e.clientX - j.bx; dy = e.clientY - j.by; }
      const l2 = hyp(dx, dy); j.vx = l2 < 8 ? 0 : dx / R; j.vy = l2 < 8 ? 0 : dy / R;
    }
  });
  const up = (e) => {
    if (e.pointerType === 'mouse') { if (e.button === 0) input.mouseDown = false; }
    else if (input.joy && input.joy.id === e.pointerId) input.joy = null;
  };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  document.addEventListener('mouseleave', () => { input.mouseIn = false; input.mouseDown = false; });
  window.addEventListener('resize', resize);
  $('startbtn').addEventListener('click', startGame);
  $('restartbtn').addEventListener('click', startGame);
  $('againbtn').addEventListener('click', startGame);
  $('resumebtn').addEventListener('click', togglePause);
  $('pausebtn').addEventListener('click', togglePause);
  $('mutebtn').addEventListener('click', toggleMute);
}

// ============================================================ main loop
let lastT = 0, errShown = false;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (t - lastT) / 1000) || 0); lastT = t;
  try { update(dt); render(); }
  catch (e) { if (!errShown) { errShown = true; console.error(e); } }
}
resize(); bindInput(); requestAnimationFrame(frame);
})();
