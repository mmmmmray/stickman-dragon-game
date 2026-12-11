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
const rnd = (a, b) => a + Math.random() * (b - a);

// ============================================================ geometry / projection
// World is a flat plane (x,y) with altitude z. Pseudo-3D oblique projection: screen = (x + SKX*y, SKY*y - z)
const T = 28, HW = 28, S = 112, DEPTH = 38, SKX = 0.3, SKY = 0.55, MARGIN = 10;
const PR = 9; // player radius
const SEG_R = 20, HEAD_R = 25, CHEST_R = 22;

// ============================================================ difficulty & level scaling
const DIFFICULTIES = {
  normal: {
    hpMult: 1.0, speedMult: 1.0, flightCdP2: 14.0, flightCdP3: 9.5,
    telegraphDur: 1.12, recoverDur: 1.05, fireballCd: 4.8, fireballSpd: 270,
    diveDmg: 28, fireballDmg: 17, contactHead: 24, contactBody: 15, hazardDmg: 14,
  },
  hard: {
    hpMult: 1.35, speedMult: 1.15, flightCdP2: 10.5, flightCdP3: 7.4,
    telegraphDur: 0.92, recoverDur: 0.82, fireballCd: 3.6, fireballSpd: 315,
    diveDmg: 34, fireballDmg: 22, contactHead: 30, contactBody: 19, hazardDmg: 18,
  },
};
const DASH_CD = 2.4, DASH_DUR = 0.24, DASH_INVUL = 0.44, DASH_MULT = 2.7;

const LEVEL_THEMES = [
  { name: 'VOLCANIC WYRM', headMain: '#e02418', headDark: '#6b0a06', headHi: '#ff6a46', snout: '#e84126', wing: '#cc2214' },
  { name: 'OBSIDIAN WYRM', headMain: '#38303d', headDark: '#17111a', headHi: '#746680', snout: '#4a3d52', wing: '#4a1d42' },
  { name: 'INFERNO ELDER', headMain: '#a6144a', headDark: '#47061e', headHi: '#ff4f8b', snout: '#c91c5a', wing: '#961042' },
];
function levelCfg(lvl) {
  const n = Math.max(1, lvl | 0);
  const k = n - 1;
  const theme = LEVEL_THEMES[k % LEVEL_THEMES.length];
  return {
    level: n,
    name: n <= 3 ? theme.name : `ABYSSAL WYRM ${n}`,
    paletteIdx: k % LEVEL_THEMES.length,
    theme,
    segs: Math.min(80, 49 + k * 7),
    hpMult: 1 + k * 0.62 + Math.max(0, k - 1) * 0.18,
    speedMult: Math.min(1.42, 1 + k * 0.11),
    dmgMult: 1 + k * 0.18,
    flightUnlock: Math.min(0.84, 0.72 + k * 0.05),
    flightCdMult: Math.max(0.62, 1 - k * 0.11),
    fireballCdMult: Math.max(0.58, 1 - k * 0.12),
    fireballCount: Math.min(4, 1 + Math.floor(k * 0.85)),
    frenzyFireballs: Math.min(6, 3 + k),
    doubleDive: n >= 3,
    scorchAlways: n >= 2,
    colsBonus: Math.min(3, k),
    rowsBonus: Math.min(2, Math.floor(k / 2)),
  };
}

// ============================================================ extensible active items registry
const ITEMS = {
  potion: { id: 'potion', name: 'Health Potion', emoji: '🧪', slot: 'potion', max: 3, col: '#5eff8c', glow: 'glowGreen', desc: 'Heal +45 HP' },
  bomb: { id: 'bomb', name: 'Magma Bomb', emoji: '💣', slot: 'tactical', max: 2, col: '#ff9632', glow: 'glowOrange', desc: 'AoE blast + clear fireballs' },
  frost_nova: { id: 'frost_nova', name: 'Frost Nova', emoji: '❄️', slot: 'tactical', max: 2, col: '#7ae8ff', glow: 'glowCyan', desc: 'Freeze dragon & cancel dives' },
  fury_elixir: { id: 'fury_elixir', name: 'Fury Elixir', emoji: '⚡', slot: 'tactical', max: 2, col: '#ffe34d', glow: 'glowGold', desc: '5s +55% fire rate & +40% dmg' },
};
const TACTICAL_IDS = ['bomb', 'frost_nova', 'fury_elixir'];

// ============================================================ stats
const DEFAULT_STATS = () => ({
  maxHp: 100, moveSpeed: 150, fireRate: 2.5, damage: 10, bulletSpeed: 520, range: 420,
  multishot: 1, spreadDeg: 10, pierce: 0, bounces: 0, critChance: 0.05, critMult: 2,
  homing: 0, explosiveRadius: 0, burnDps: 0, slowPct: 0, lifestealPct: 0, regen: 0,
  bulletSize: 1, chestDamageMult: 1, dragonDamageMult: 1, armor: 0, dodge: 0, shieldMax: 0,
  orbitals: 0, chainLightning: 0, rearShots: 0, executeThreshold: 0, knockback: 0, reviveCharges: 0,
});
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
  const minGap = { shoot: 65, hit: 42, kill: 55, hurt: 150, flap: 220 }[name] || 0;
  if (minGap && lastSfx[name] && now - lastSfx[name] < minGap) return;
  lastSfx[name] = now;
  switch (name) {
    case 'shoot': tone(740, 0.065, 'square', 0.022, 340); break;
    case 'hit': tone(250, 0.05, 'triangle', 0.048, 120); break;
    case 'kill': noise(0.18, 0.09); tone(170, 0.2, 'sawtooth', 0.06, 48); break;
    case 'chest': tone(520, 0.1, 'triangle', 0.07); tone(780, 0.12, 'triangle', 0.07, null, 0.08); tone(1040, 0.22, 'triangle', 0.075, null, 0.16); break;
    case 'hurt': tone(150, 0.25, 'sawtooth', 0.09, 58); noise(0.12, 0.06); break;
    case 'pick': tone(660, 0.08, 'square', 0.05); tone(990, 0.14, 'square', 0.05, null, 0.07); break;
    case 'potion': tone(520, 0.09, 'sine', 0.07, 760); tone(780, 0.15, 'sine', 0.07, 1180, 0.08); break;
    case 'frost': noise(0.2, 0.06); tone(1400, 0.28, 'sine', 0.06, 480); break;
    case 'fury': tone(440, 0.1, 'sawtooth', 0.06, 880); tone(660, 0.18, 'sawtooth', 0.06, 1320, 0.08); break;
    case 'pickup': tone(740, 0.07, 'triangle', 0.06, 1100); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.26, 'triangle', 0.08, null, i * 0.14)); break;
    case 'lose': [400, 320, 240, 160].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.07, null, i * 0.18)); break;
    case 'dodge': tone(900, 0.08, 'sine', 0.05, 1500); break;
    case 'dash': noise(0.11, 0.055); tone(420, 0.14, 'sine', 0.05, 980); break;
    case 'closecall': tone(880, 0.08, 'triangle', 0.07, 1320); tone(1320, 0.16, 'triangle', 0.07, 1760, 0.07); break;
    case 'revive': [330, 440, 660, 880].forEach((f, i) => tone(f, 0.2, 'triangle', 0.08, null, i * 0.08)); break;
    case 'zap': tone(1200, 0.06, 'sawtooth', 0.03, 300); break;
    case 'boom': noise(0.25, 0.1); tone(90, 0.25, 'sine', 0.1, 40); break;
    case 'roar': tone(115, 0.65, 'sawtooth', 0.085, 52); tone(92, 0.65, 'square', 0.045, 42); noise(0.35, 0.05); break;
    case 'flap': noise(0.16, 0.045); tone(110, 0.14, 'sine', 0.04, 65); break;
    case 'warn': tone(560, 0.12, 'sawtooth', 0.045, 780); tone(780, 0.15, 'sawtooth', 0.045, 960, 0.15); break;
    case 'slam': noise(0.38, 0.14); tone(75, 0.38, 'sawtooth', 0.12, 28); tone(120, 0.22, 'triangle', 0.08, 35); break;
    case 'fireball': noise(0.15, 0.06); tone(320, 0.18, 'sawtooth', 0.055, 130); break;
  }
}

// ============================================================ map generation
function genMap(seed, colsBonus, rowsBonus) {
  const rng = mulberry32(seed);
  const cols = 10 + ((rng() * 3) | 0) + (colsBonus || 0), rows = 7 + ((rng() * 2) | 0) + (rowsBonus || 0);
  const N = cols * rows;
  const hE = new Uint8Array(N), vE = new Uint8Array(N);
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
  const cand = [];
  for (let id = 0; id < N; id++) {
    const c = id % cols, r = (id / cols) | 0;
    if (c < cols - 1 && !hE[id]) cand.push([id, id + 1]);
    if (r < rows - 1 && !vE[id]) cand.push([id, id + cols]);
  }
  for (let i = cand.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = cand[i]; cand[i] = cand[j]; cand[j] = t; }
  const extra = Math.floor(cand.length * 0.22);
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
  // decorative braziers on outer corners of select 3/4-way junctions (non-blocking)
  const braziers = [];
  for (let id = 0; id < N; id++) {
    if (adj[id].length >= 3 && rng() < 0.42) {
      const c = id % cols, r = (id / cols) | 0;
      const bx = MARGIN + HW + c * S, by = MARGIN + HW + r * S;
      const offX = (rng() < 0.5 ? -1 : 1) * (HW - 5), offY = (rng() < 0.5 ? -1 : 1) * (HW - 5);
      braziers.push({ x: bx + offX, y: by + offY, phase: rng() * TAU });
    }
  }
  return {
    seed, cols, rows, N, hE, vE, adj, tw, th, solid, braziers,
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

// ---- prerendered 3D volcanic stone map (sculpted slabs, lava rim-glow, capitals & pillars)
const MAP_K = 1.25, PADX = 40, PADY = 80, PILLAR = 340;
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

  // sculpted pillars descending into volcanic mist
  const pill = [];
  for (let id = 0; id < M.N; id++) {
    const deg = M.adj[id].length;
    if (deg >= 3 || rng() < 0.55) pill.push([nodeX(M, id), nodeY(M, id) + 4, 17, 13]);
  }
  for (let id = 0; id < M.N; id++) {
    if (M.hE[id] && rng() < 0.2) pill.push([nodeX(M, id) + S / 2, nodeY(M, id) + 4, 14, 11]);
    if (M.vE[id] && rng() < 0.2) pill.push([nodeX(M, id), nodeY(M, id) + S / 2 + 4, 14, 11]);
  }
  pill.sort((a, b) => a[1] - b[1]);
  for (const [px, py, hx, hy] of pill) {
    const x0 = px - hx, x1 = px + hx, y0 = py - hy, y1 = py + hy, len = PILLAR - 30 + rng() * 35;
    const zt = -DEPTH + 2, zb = zt - len;
    // front face with lava bounce glow toward bottom
    const gradF = g.createLinearGradient(0, Y(y1, zt), 0, Y(y1, zb));
    gradF.addColorStop(0, '#46322b');
    gradF.addColorStop(0.14, '#5a3d31');
    gradF.addColorStop(0.5, 'rgba(138,68,36,0.82)');
    gradF.addColorStop(0.82, 'rgba(225,95,24,0.42)');
    gradF.addColorStop(1, 'rgba(245,120,25,0)');
    // side face
    const gradW = g.createLinearGradient(0, Y(y1, zt), 0, Y(y1, zb));
    gradW.addColorStop(0, '#2c1e1a');
    gradW.addColorStop(0.5, 'rgba(92,45,25,0.75)');
    gradW.addColorStop(1, 'rgba(235,105,25,0)');
    g.fillStyle = gradW; quad([X(x0, y0), Y(y0, zt)], [X(x0, y1), Y(y1, zt)], [X(x0, y1), Y(y1, zb)], [X(x0, y0), Y(y0, zb)]); g.fill();
    g.fillStyle = gradF; quad([X(x0, y1), Y(y1, zt)], [X(x1, y1), Y(y1, zt)], [X(x1, y1), Y(y1, zb)], [X(x0, y1), Y(y1, zb)]); g.fill();
    // sculpted stone capital collar just under slab
    const cx0 = x0 - 4, cx1 = x1 + 4, cy1 = y1 + 3, zc = zt - 16;
    g.fillStyle = '#382721'; quad([X(cx0, y0 - 2), Y(y0 - 2, zt)], [X(cx0, cy1), Y(cy1, zt)], [X(cx0, cy1), Y(cy1, zc)], [X(cx0, y0 - 2), Y(y0 - 2, zc)]); g.fill();
    g.fillStyle = '#5c4338'; quad([X(cx0, cy1), Y(cy1, zt)], [X(cx1, cy1), Y(cy1, zt)], [X(cx1, cy1), Y(cy1, zc)], [X(cx0, cy1), Y(cy1, zc)]); g.fill();
    g.strokeStyle = 'rgba(255,155,70,0.22)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(X(cx0, cy1), Y(cy1, zc)); g.lineTo(X(cx1, cy1), Y(cy1, zc)); g.stroke();
    // masonry seams & vertical highlight
    g.strokeStyle = 'rgba(0,0,0,0.24)'; g.lineWidth = 1;
    for (let z = zt - 34; z > zb + 75; z -= 26) {
      g.beginPath(); g.moveTo(X(x0, y1), Y(y1, z)); g.lineTo(X(x1, y1), Y(y1, z)); g.stroke();
    }
    g.strokeStyle = 'rgba(255,175,110,0.16)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(X(x1 - 1, y1), Y(y1, zt)); g.lineTo(X(x1 - 1, y1), Y(y1, zb + 90)); g.stroke();
  }

  // stone walkway tiles, north -> south
  const solid = (tx, ty) => isSolidTile(M, tx, ty);
  for (let ty = 0; ty < M.th; ty++) {
    for (let tx = 0; tx < M.tw; tx++) {
      if (!solid(tx, ty)) continue;
      const x0 = MARGIN + tx * T, x1 = x0 + T, y0 = MARGIN + ty * T, y1 = y0 + T;
      const hs = hash2(tx, ty, M.seed);
      // south wall with basalt layers + molten underglow
      if (!solid(tx, ty + 1)) {
        const wg = g.createLinearGradient(0, Y(y1, 0), 0, Y(y1, -DEPTH));
        wg.addColorStop(0, `hsl(18,16%,${21 + hs * 4}%)`);
        wg.addColorStop(0.52, `hsl(16,18%,${14 + hs * 3}%)`);
        wg.addColorStop(0.84, '#4d2214');
        wg.addColorStop(1, '#a84418');
        g.fillStyle = wg;
        quad([X(x0, y1) - 0.5, Y(y1, 0)], [X(x1, y1) + 0.5, Y(y1, 0)], [X(x1, y1) + 0.5, Y(y1, -DEPTH)], [X(x0, y1) - 0.5, Y(y1, -DEPTH)]); g.fill();
        // upper lip shadow & stone course seam
        g.fillStyle = 'rgba(0,0,0,0.34)';
        quad([X(x0, y1), Y(y1, -3)], [X(x1, y1), Y(y1, -3)], [X(x1, y1), Y(y1, -8)], [X(x0, y1), Y(y1, -8)]); g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(X(x0, y1), Y(y1, -DEPTH * 0.5)); g.lineTo(X(x1, y1), Y(y1, -DEPTH * 0.5));
        g.moveTo(X(x0 + T * (0.35 + hs * 0.3), y1), Y(y1, -3)); g.lineTo(X(x0 + T * (0.35 + hs * 0.3), y1), Y(y1, -DEPTH * 0.5)); g.stroke();
        // warm rim glow along bottom underside
        g.strokeStyle = 'rgba(255,148,56,0.45)'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(X(x0, y1), Y(y1, -DEPTH + 1)); g.lineTo(X(x1, y1), Y(y1, -DEPTH + 1)); g.stroke();
      }
      // west wall (darker side)
      if (!solid(tx - 1, ty)) {
        const sg = g.createLinearGradient(0, Y(y1, 0), 0, Y(y1, -DEPTH));
        sg.addColorStop(0, `hsl(16,15%,${13 + hs * 3}%)`);
        sg.addColorStop(0.75, '#2b140d');
        sg.addColorStop(1, '#7a3114');
        g.fillStyle = sg;
        quad([X(x0, y0), Y(y0, 0)], [X(x0, y1) + 0.5, Y(y1, 0)], [X(x0, y1) + 0.5, Y(y1, -DEPTH)], [X(x0, y0), Y(y0, -DEPTH)]); g.fill();
      }
      // top stone slab (beveled volcanic basalt)
      const isEdge = !solid(tx, ty - 1) || !solid(tx, ty + 1) || !solid(tx - 1, ty) || !solid(tx + 1, ty);
      const l = (isEdge ? 25 : 28) + hs * 5;
      g.fillStyle = `hsl(20,13%,${l}%)`;
      quad([X(x0, y0) - 0.5, Y(y0, 0) - 0.5], [X(x1, y0) + 0.5, Y(y0, 0) - 0.5], [X(x1, y1) + 0.5, Y(y1, 0) + 0.5], [X(x0, y1) - 0.5, Y(y1, 0) + 0.5]); g.fill();

      // subtle top-left sunlit stone highlight on alternating flagstones
      if (hs > 0.45) {
        g.fillStyle = 'rgba(255,220,185,0.06)';
        quad([X(x0 + 2, y0 + 2), Y(y0 + 2, 0)], [X(x1 - 2, y0 + 2), Y(y0 + 2, 0)], [X(x1 - 2, y1 - 2), Y(y1 - 2, 0)], [X(x0 + 2, y1 - 2), Y(y1 - 2, 0)]); g.fill();
      }
      // flagstone mortar grooves
      g.strokeStyle = 'rgba(15,6,2,0.28)'; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(X(x0, y1), Y(y1, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); g.moveTo(X(x1, y0), Y(y0, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); g.stroke();

      // carved stone cracks or glowing faint runes
      if (hs > 0.82) {
        g.strokeStyle = 'rgba(10,4,0,0.38)'; g.lineWidth = 1; g.beginPath();
        const cx = x0 + (hs * 20) % (T - 8) + 3, cy = y0 + 5;
        g.moveTo(X(cx, cy), Y(cy, 0)); g.lineTo(X(cx + 5, cy + 7), Y(cy + 7, 0)); g.lineTo(X(cx + 2, cy + 15), Y(cy + 15, 0)); g.stroke();
      } else if (hs < 0.08) {
        g.strokeStyle = 'rgba(255,145,55,0.16)'; g.lineWidth = 1;
        g.beginPath(); g.arc(X(x0 + T * 0.5, y0 + T * 0.5), Y(y0 + T * 0.5, 0), 5, 0, TAU); g.stroke();
      }

      // raised trim / bevel highlights along outer edges
      g.strokeStyle = 'rgba(255,205,155,0.44)'; g.lineWidth = 1.8; g.beginPath();
      if (!solid(tx, ty - 1)) { g.moveTo(X(x0, y0), Y(y0, 0)); g.lineTo(X(x1, y0), Y(y0, 0)); }
      if (!solid(tx, ty + 1)) { g.moveTo(X(x0, y1), Y(y1, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); }
      if (!solid(tx - 1, ty)) { g.moveTo(X(x0, y0), Y(y0, 0)); g.lineTo(X(x0, y1), Y(y1, 0)); }
      if (!solid(tx + 1, ty)) { g.moveTo(X(x1, y0), Y(y0, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); }
      g.stroke();
    }
  }

  // pre-bake brazier iron bowls onto map canvas
  if (M.braziers) {
    for (const br of M.braziers) {
      const bx = X(br.x, br.y), by = Y(br.y, 0);
      g.fillStyle = '#261812'; g.beginPath(); g.ellipse(bx, by - 2, 5.5, 3, 0, 0, TAU); g.fill();
      g.fillStyle = '#4a3329'; g.fillRect(bx - 4, by - 7, 8, 5);
    }
  }

  // minimap
  const mm = document.createElement('canvas'); mm.width = M.tw * 3; mm.height = M.th * 3;
  const mg = mm.getContext('2d');
  mg.fillStyle = 'rgba(18,7,4,0.72)'; mg.fillRect(0, 0, mm.width, mm.height);
  mg.strokeStyle = 'rgba(255,196,100,0.45)'; mg.lineWidth = 2; mg.strokeRect(0, 0, mm.width, mm.height);
  mg.fillStyle = '#c4a892';
  for (let ty = 0; ty < M.th; ty++) for (let tx = 0; tx < M.tw; tx++) if (solid(tx, ty)) mg.fillRect(tx * 3, ty * 3, 3, 3);
  return { canvas: cv, w, h, mini: mm };
}

// ============================================================ game state
const cv = $('game'), ctx = cv.getContext('2d', { alpha: false });
let cw = 800, ch = 600, dpr = 1, zoom = 1;
const G = {
  state: 'title', difficulty: 'normal', level: 1, bestLevel: 1, levelCfg: levelCfg(1),
  time: 0, M: null, R: null, player: null, stats: null, dragon: null,
  chests: [], pickups: [], bullets: [], fireballs: [], hazards: [], parts: [], texts: [], arcs: [], rings: [], embers: [],
  opened: 0, pending: 0, picks: {}, deck: [], offers: null, shake: 0, flash: 0,
  cam: { x: 0, y: 0 }, grace: 0, chestTimer: 0, pickupTimer: 10, segDropCounter: 0,
  kills: 0, dmgDealt: 0, seed: 0, banner: '', bannerT: 0,
  debug: {},
};
try { G.bestLevel = Math.max(1, parseInt(localStorage.getItem('dragon_run_best_lvl') || '1', 10) || 1); } catch (e) { /* ignore */ }
window.__game = G;
function diffCfg() { return DIFFICULTIES[G.difficulty] || DIFFICULTIES.normal; }
function curLvl() { return G.levelCfg || levelCfg(G.level); }

const input = { keys: {}, mx: 0, my: 0, mouseDown: false, mouseIn: false, joy: null, touchActive: false };

function addText(x, y, txt, col, size) {
  if (G.texts.length >= 20 && (size || 14) <= 13) return;
  G.texts.push({ x, y, txt, col: col || '#fff', size: size || 14, life: 0.78, max: 0.78, vy: -44 });
  if (G.texts.length > 22) G.texts.shift();
}
function burst(x, y, z, n, cols, spd, life, size, grav, glow) {
  const lim = Math.min(n, 160 - G.parts.length);
  for (let i = 0; i < lim; i++) {
    const a = Math.random() * TAU, v = spd * (0.3 + Math.random() * 0.7);
    G.parts.push({
      x, y, z: z || 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: Math.random() * spd * 0.85,
      life: life * (0.6 + Math.random() * 0.4), max: life, col: cols[(Math.random() * cols.length) | 0],
      size: size * (0.6 + Math.random() * 0.7), grav: grav == null ? 380 : grav, glow: !!glow,
    });
  }
}
function shake(a) { G.shake = Math.min(16, Math.max(G.shake, a)); }
function banner(txt, secs) { G.banner = txt; G.bannerT = secs || 2; const b = $('banner'); b.textContent = txt; b.classList.add('on'); }

// ------------------------------------------------------------ level setup
const SEGMENTS = 49, SEG_SPACING = 22, BODY_HP = 56, HEAD_HP = 340;
const DRAGON_BASE_SPEED = 94, DRAGON_MAX_SPEED = 152;

function nodePos(id) { return { x: nodeX(G.M, id), y: nodeY(G.M, id) }; }

function buildWalk(M, startNode, banned, needLen, rng) {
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

function newGame(isPreview, carryOver) {
  if (!isPreview) initAudio();
  if (!carryOver) G.level = 1;
  const lcfg = levelCfg(G.level);
  G.levelCfg = lcfg;
  const cfg = diffCfg();
  const prevP = carryOver ? G.player : null;
  const prevPicks = carryOver ? G.picks : null;
  const prevDeck = carryOver ? G.deck : null;

  const seed = ((Math.random() * 2147483647) | 0) ^ (Date.now() & 0xffff);
  const M = genMap(seed, lcfg.colsBonus, lcfg.rowsBonus), R = renderMap(M), rng = mulberry32(seed ^ 0x55aa);
  G.seed = seed; G.M = M; G.R = R;
  const pn = [];
  for (let i = 0; i < M.N; i++) if (M.adj[i].length >= 2) pn.push(i);
  const pStart = pn[(rng() * pn.length) | 0];
  const dP = bfsDist(M, pStart);
  let maxd = 0; for (let i = 0; i < M.N; i++) maxd = Math.max(maxd, dP[i]);
  const cands = [];
  for (let i = 0; i < M.N; i++) if (M.adj[i].length >= 2 && dP[i] >= Math.max(5, Math.floor(maxd * 0.7))) cands.push(i);
  if (!cands.length) for (let i = 0; i < M.N; i++) if (dP[i] >= 3) cands.push(i);
  for (let i = cands.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = cands[i]; cands[i] = cands[j]; cands[j] = t; }
  const segCount = lcfg.segs;
  const need = segCount * SEG_SPACING + 60;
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
  const stats = prevP ? prevP.stats : DEFAULT_STATS();
  const startHp = prevP ? Math.min(stats.maxHp, Math.max(prevP.hp + stats.maxHp * 0.35, stats.maxHp * 0.65)) : stats.maxHp;
  const P = {
    x: pp.x, y: pp.y, hp: startHp, shield: prevP ? stats.shieldMax : 0, stats, invul: 1.2, aim: 0,
    fireCd: 0.4, walk: 0, moving: false, face: 1, lastHit: -99, flash: 0, orbA: 0, hurtT: 0,
    dead: false, muzzle: 0, lastDirX: 1, lastDirY: 0,
    dashCd: 0, dashT: 0, dashInvul: 0, dashDirX: 1, dashDirY: 0, afterimages: [],
    adrenalineT: 0, furyT: 0, stepDustT: 0,
    potions: prevP ? Math.min(ITEMS.potion.max, prevP.potions + 1) : 1,
    itemId: prevP ? prevP.itemId : null,
    itemCount: prevP ? prevP.itemCount : 0,
  };
  G.player = P; G.stats = P.stats;
  G.time = 0; G.chests = []; G.pickups = []; G.bullets = []; G.fireballs = []; G.hazards = [];
  G.parts = []; G.texts = []; G.arcs = []; G.rings = [];
  G.opened = carryOver ? G.opened : 0; G.pending = 0;
  G.picks = prevPicks || {}; G.deck = prevDeck || []; G.offers = null; G.shake = 0; G.flash = 0;
  G.kills = 0; G.dmgDealt = 0; G.grace = carryOver ? 3.5 : 4.5;
  G.chestTimer = 11; G.pickupTimer = 9; G.segDropCounter = 0; G.won = false;

  const D = {
    segs: [], segCount, paletteIdx: lcfg.paletteIdx, theme: lcfg.theme,
    leader: 0, trail: [], sHead: 0, spacing: SEG_SPACING, x: 0, y: 0, z: 0, dir: { x: 1, y: 0 },
    at: hNode, from: walk.length > 1 ? walk[1] : -1, to: -1, slowT: 0, slowAmt: 0, stunT: 0, kb: 0,
    aliveCount: segCount, totalMax: 0, ang: 0, enrage: 0, speedNow: DRAGON_BASE_SPEED, roarT: 0,
    chargeT: 0, fireballCd: Math.max(3.0, cfg.fireballCd * lcfg.fireballCdMult),
    flight: {
      mode: 'ground', t: 0, dur: 0, cd: 3.0, unlocked: false, frenzyAnnounced: false,
      wingOpen: 0, flapPhase: 0, tx: 0, ty: 0, targetNode: -1, startX: 0, startY: 0, startZ: 0,
      soarAng: 0, scorchT: 0, count: 0, lastTrailS: 0, divesLeft: 0,
    },
  };
  const pts = walk.slice().reverse().map((id) => ({ x: nodeX(M, id), y: nodeY(M, id), z: 0, s: 0 }));
  for (let i = 1; i < pts.length; i++) pts[i].s = pts[i - 1].s + hyp(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (pts.length === 1) pts.unshift({ x: pts[0].x - 1, y: pts[0].y, z: 0, s: -1 });
  D.trail = pts; D.sHead = pts[pts.length - 1].s;
  const last = pts[pts.length - 1], prev = pts[pts.length - 2];
  D.x = last.x; D.y = last.y; D.z = 0;
  const dl = hyp(last.x - prev.x, last.y - prev.y) || 1;
  D.dir = { x: Math.round((last.x - prev.x) / dl), y: Math.round((last.y - prev.y) / dl) };
  const totalHpMult = cfg.hpMult * lcfg.hpMult;
  for (let i = 0; i < segCount; i++) {
    const head = i === 0;
    const hp = Math.round((head ? HEAD_HP : BODY_HP) * totalHpMult);
    D.segs.push({
      i, x: D.x, y: D.y, z: 0, vx: 0, vy: 0, hp, max: hp,
      r: head ? HEAD_R : SEG_R,
      dr: head ? HEAD_R + 4 : (i > segCount - 10 ? lerp(SEG_R + 1, SEG_R * 0.56, (i - (segCount - 10)) / 9) : SEG_R + 1.5),
      flash: 0, burnT: 0, burnDps: 0, burnAcc: 0, orbCd: 0, alive: true,
      col: head ? 0 : (Math.floor((i - 1) / 4) % 2 === 0 ? 1 : 0),
      ang: 0,
    });
    D.totalMax += hp;
  }
  G.dragon = D;
  updateSegPositions(D, 0.016, true);
  G.chestSpots = chestSpots(M);
  placeInitialChests(rng);
  placeInitialPickups(rng);
  G.cam.x = P.x + SKX * P.y; G.cam.y = SKY * P.y - 10;
  renderUpgradeChips();
  const tf = $('tick-flight');
  if (tf) tf.style.left = Math.round(lcfg.flightUnlock * 100) + '%';
  banner(carryOver ? `🔥 LEVEL ${G.level}: ${lcfg.name}!` : 'Dragon awakens soon... crack open chests!', 2.8);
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
  if (D) for (const s of D.segs) if (s.alive && s.z < 28 && hyp(s.x - x, s.y - y) < 80) return false;
  return true;
}
function makeChest(x, y) {
  const hp = Math.min(150, 42 + G.opened * 7);
  return { x, y, hp, max: hp, flash: 0, r: CHEST_R, born: G.time, phase: Math.random() * 6 };
}
function placeInitialChests(rng) {
  const spots = G.chestSpots.slice();
  for (let i = spots.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = spots[i]; spots[i] = spots[j]; spots[j] = t; }
  const P = G.player;
  let near = 0;
  for (const s of spots) {
    const d = hyp(s.x - P.x, s.y - P.y);
    if (near < 2 && d > 150 && d < 360 && spotFree(s.x, s.y, 140, 150)) { G.chests.push(makeChest(s.x, s.y)); near++; }
  }
  for (const s of spots) {
    if (G.chests.length >= 15) break;
    if (spotFree(s.x, s.y, 200, 190)) G.chests.push(makeChest(s.x, s.y));
  }
  for (const s of spots) {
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
        burst(c.x, c.y, 16, 16, ['#ffe066', '#fff2a8', '#ffad28'], 100, 0.7, 2.8, -30, true);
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
  burst(ch.x, ch.y, 18, 36, ['#ffd23a', '#fff6b8', '#ff9d1c', '#b3742d'], 240, 0.95, 3.6, 320, true);
  addText(ch.x, ch.y, '🧰 OPENED!', '#ffe46b', 18);
  G.rings.push({ x: ch.x, y: ch.y, r: 8, max: 82, life: 0.45, maxLife: 0.45, col: '255,224,100' });
  shake(4.5); sfx('chest');
  if (G.opened % 3 === 0) spawnPickup(ch.x, ch.y, Math.random() < 0.55 ? 'potion' : TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0]);
}

// ------------------------------------------------------------ pickups & active items
function spawnPickup(x, y, id) {
  if (!ITEMS[id] || G.pickups.length >= 10) return null;
  let px = x, py = y;
  if (!walkable(G.M, px, py)) { const nn = nearestNode(G.M, px, py); px = nodeX(G.M, nn); py = nodeY(G.M, nn); }
  const pk = { x: px, y: py, id, born: G.time, phase: Math.random() * TAU };
  G.pickups.push(pk);
  burst(px, py, 14, 10, [ITEMS[id].col, '#fff6c8'], 95, 0.55, 2.5, -20, true);
  return pk;
}
function placeInitialPickups(rng) {
  const spots = G.chestSpots.slice();
  for (let i = spots.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = spots[i]; spots[i] = spots[j]; spots[j] = t; }
  const plan = ['potion', 'potion', TACTICAL_IDS[(rng() * TACTICAL_IDS.length) | 0]];
  let idx = 0;
  for (const s of spots) {
    if (idx >= plan.length) break;
    if (spotFree(s.x, s.y, 170, 55)) { spawnPickup(s.x, s.y, plan[idx++]); }
  }
}
function spawnMapPickup() {
  const spots = G.chestSpots; if (!spots.length || G.pickups.length >= 6) return false;
  for (let t = 0; t < 24; t++) {
    const s = spots[(Math.random() * spots.length) | 0];
    if (spotFree(s.x, s.y, 200, 60)) {
      const id = Math.random() < 0.62 ? 'potion' : TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0];
      spawnPickup(s.x, s.y, id);
      return true;
    }
  }
  return false;
}
function giveItem(id) {
  const P = G.player, it = ITEMS[id];
  if (!P || !it) return false;
  if (it.slot === 'potion') {
    if (P.potions >= it.max) {
      // if already holding max potions and hurt, auto-sip a quick mini-heal so pickup never feels wasted!
      if (P.hp < G.stats.maxHp - 5) {
        healPlayer(25); addText(P.x, P.y - 34, '+25 HP 🧪', '#6bff95', 15); sfx('potion'); return true;
      }
      return false;
    }
    P.potions++;
    addText(P.x, P.y - 36, `+1 ${it.emoji} POTION`, '#7cff9f', 15);
    sfx('pickup'); updateHUD(true); return true;
  }
  if (P.itemId === id) {
    if (P.itemCount >= it.max) return false;
    P.itemCount++;
  } else {
    P.itemId = id; P.itemCount = 1;
  }
  addText(P.x, P.y - 36, `${it.emoji} ${it.name.toUpperCase()}`, it.col, 15);
  sfx('pickup'); updateHUD(true); return true;
}
function updatePickups(dt) {
  const P = G.player; if (!P || P.dead) return;
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const pk = G.pickups[i];
    const dx = P.x - pk.x, dy = P.y - pk.y, d = hyp(dx, dy);
    if (d < 56 && d > 1) {
      const pull = (1 - d / 56) * 210 * dt;
      pk.x += (dx / d) * pull; pk.y += (dy / d) * pull;
    }
    if (d < 26) {
      if (giveItem(pk.id)) {
        G.rings.push({ x: pk.x, y: pk.y, r: 4, max: 36, life: 0.28, maxLife: 0.28, col: '120,255,170' });
        G.pickups.splice(i, 1);
      }
    }
  }
}
function usePotion() {
  const P = G.player, st = G.stats;
  if (!P || P.dead || G.state !== 'playing') return false;
  if (P.potions <= 0) { addText(P.x, P.y - 34, 'NO POTIONS', '#ffb090', 13); return false; }
  if (P.hp >= st.maxHp - 0.5) { addText(P.x, P.y - 34, 'FULL HP', '#9fffe0', 13); return false; }
  P.potions--;
  const healAmt = Math.round(45 + st.maxHp * 0.15);
  healPlayer(healAmt);
  P.invul = Math.max(P.invul, 0.35);
  sfx('potion');
  addText(P.x, P.y - 40, `+${healAmt} HP 🧪`, '#6bff95', 18);
  G.rings.push({ x: P.x, y: P.y, r: 6, max: 66, life: 0.36, maxLife: 0.36, col: '100,255,150' });
  burst(P.x, P.y, 14, 20, ['#5eff8c', '#c8ffda', '#ffffff'], 160, 0.55, 3, -30, true);
  updateHUD(true);
  return true;
}
function useActiveItem() {
  const P = G.player, D = G.dragon, lcfg = curLvl();
  if (!P || P.dead || G.state !== 'playing') return false;
  if (!P.itemId || P.itemCount <= 0) { addText(P.x, P.y - 34, 'NO ITEM', '#ffb090', 13); return false; }
  const id = P.itemId;
  P.itemCount--;
  if (P.itemCount <= 0) P.itemId = null;

  if (id === 'bomb') {
    const rad = 185, dmg = (115 + lcfg.level * 35) * G.stats.dragonDamageMult;
    sfx('slam'); shake(10);
    G.rings.push({ x: P.x, y: P.y, r: 10, max: rad, life: 0.42, maxLife: 0.42, col: '255,140,40' });
    burst(P.x, P.y, 16, 40, ['#ff9a20', '#ffe066', '#ff3a10', '#ffffff'], 270, 0.75, 3.8, 220, true);
    addText(P.x, P.y - 44, '💣 MAGMA BOMB!', '#ffb84d', 19);
    for (const s of D.segs) {
      if (s.alive && hyp(s.x - P.x, s.y - P.y) <= rad + s.r) damageSeg(s, dmg, { col: '#ffae50' });
    }
    for (const c of G.chests.slice()) {
      if (hyp(c.x - P.x, c.y - P.y) <= rad + c.r) damageChest(c, dmg * 0.6);
    }
    // vaporize nearby enemy fireballs
    for (let i = G.fireballs.length - 1; i >= 0; i--) {
      if (hyp(G.fireballs[i].x - P.x, G.fireballs[i].y - P.y) <= rad + 40) G.fireballs.splice(i, 1);
    }
  } else if (id === 'frost_nova') {
    const rad = 260;
    sfx('frost'); shake(6);
    G.rings.push({ x: P.x, y: P.y, r: 10, max: rad, life: 0.48, maxLife: 0.48, col: '125,235,255' });
    burst(P.x, P.y, 14, 34, ['#9cf2ff', '#ffffff', '#3bbcff'], 240, 0.65, 3.4, 80, true);
    addText(P.x, P.y - 44, '❄️ FROST NOVA!', '#8cf0ff', 19);
    D.slowT = Math.max(D.slowT, 4.5); D.slowAmt = Math.max(D.slowAmt, 0.65);
    // extinguish fire hazards in range
    for (let i = G.hazards.length - 1; i >= 0; i--) {
      if (hyp(G.hazards[i].x - P.x, G.hazards[i].y - P.y) <= rad) G.hazards.splice(i, 1);
    }
    // interrupt dive telegraph into crash stagger!
    if (D.flight.mode === 'telegraph' || D.flight.mode === 'dive') {
      landDragonAt(D, nearestNode(G.M, D.x, D.y), true);
      D.flight.dur = 1.65;
    } else {
      D.stunT = Math.max(D.stunT, 1.35);
    }
  } else if (id === 'fury_elixir') {
    P.furyT = 5.5;
    sfx('fury'); shake(4);
    G.rings.push({ x: P.x, y: P.y, r: 8, max: 75, life: 0.38, maxLife: 0.38, col: '255,225,80' });
    burst(P.x, P.y, 14, 24, ['#ffe34d', '#fff6b8', '#ff9d1c'], 180, 0.55, 3.2, -30, true);
    addText(P.x, P.y - 44, '⚡ FURY OVERDRIVE!', '#ffe866', 19);
  }
  updateHUD(true);
  return true;
}

// ------------------------------------------------------------ dragon motion & flight
function dragonHpFrac(D) {
  let sum = 0;
  for (const s of D.segs) if (s.alive) sum += s.hp;
  return D.totalMax > 0 ? sum / D.totalMax : 0;
}
function trailAt(D, s, out) {
  const t = D.trail, n = t.length;
  if (s <= t[0].s) { out.x = t[0].x; out.y = t[0].y; out.z = t[0].z || 0; return; }
  if (s >= t[n - 1].s) { out.x = t[n - 1].x; out.y = t[n - 1].y; out.z = t[n - 1].z || 0; return; }
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m].s <= s) lo = m; else hi = m; }
  const a = t[lo], b = t[hi], f = (s - a.s) / ((b.s - a.s) || 1);
  out.x = a.x + (b.x - a.x) * f;
  out.y = a.y + (b.y - a.y) * f;
  out.z = (a.z || 0) + ((b.z || 0) - (a.z || 0)) * f;
}
const _tmp = { x: 0, y: 0, z: 0 };
function updateSegPositions(D, dt, snap) {
  let prev = null;
  for (const sg of D.segs) {
    if (!sg.alive) continue;
    trailAt(D, D.sHead - (sg.i - D.leader) * D.spacing, _tmp);
    if (!snap && dt > 0) { sg.vx = lerp(sg.vx, (_tmp.x - sg.x) / dt, 0.3); sg.vy = lerp(sg.vy, (_tmp.y - sg.y) / dt, 0.3); }
    sg.x = _tmp.x; sg.y = _tmp.y; sg.z = _tmp.z;
    if (prev) sg.ang = Math.atan2(SKY * (prev.y - sg.y), (prev.x - sg.x) + SKX * (prev.y - sg.y));
    else sg.ang = D.ang;
    prev = sg;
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
  if (d[D.at] <= 40) return false;
  let best = -1, bv = 1e18;
  for (const n of M.adj[D.at]) {
    const v = d[n] + (n === D.from ? S * 1.2 : 0) + Math.random() * 0.01;
    if (v < bv) { bv = v; best = n; }
  }
  if (best < 0) return false;
  const nx = nodeX(M, best) - D.x, ny = nodeY(M, best) - D.y;
  const dir = { x: Math.sign(nx) * (Math.abs(nx) > 0 ? 1 : 0), y: Math.sign(ny) * (Math.abs(ny) > 0 ? 1 : 0) };
  if (dir.x !== D.dir.x || dir.y !== D.dir.y) D.trail.push({ x: D.x, y: D.y, z: 0, s: D.sHead });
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
    const tip = D.trail[D.trail.length - 1]; tip.x = D.x; tip.y = D.y; tip.z = 0; tip.s = D.sHead;
    if (step >= dl - 1e-6) { D.x = tx; D.y = ty; tip.x = tx; tip.y = ty; tip.z = 0; D.at = D.to; D.to = -1; }
  }
}
function resyncDriver(D) {
  const M = G.M, tip = D.trail[D.trail.length - 1];
  D.x = tip.x; D.y = tip.y; D.z = tip.z || 0;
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
  if (D.flight && D.flight.mode !== 'ground') return;
  const t = D.trail;
  if (t.length < 2 || px <= 0) return;
  px = Math.min(px, Math.max(0, D.sHead - t[0].s - (SEGMENTS - D.leader) * D.spacing - 10));
  if (px <= 0) return;
  const ns = D.sHead - px;
  while (t.length >= 2 && t[t.length - 2].s >= ns) t.pop();
  if (t.length >= 2) {
    const a = t[t.length - 2], tip = t[t.length - 1], f = (ns - a.s) / ((tip.s - a.s) || 1);
    tip.x = a.x + (tip.x - a.x) * clamp(f, 0, 1); tip.y = a.y + (tip.y - a.y) * clamp(f, 0, 1);
    tip.z = (a.z || 0) + ((tip.z || 0) - (a.z || 0)) * clamp(f, 0, 1); tip.s = ns;
    const l = hyp(tip.x - a.x, tip.y - a.y);
    if (l > 0.01) D.dir = { x: Math.round((tip.x - a.x) / l), y: Math.round((tip.y - a.y) / l) };
  } else { t[0].s = Math.min(t[0].s, ns); }
  D.sHead = ns;
  resyncDriver(D);
}

// ---- flight state transitions
function startDragonFlight(D) {
  const F = D.flight, lcfg = curLvl();
  if (F.mode !== 'ground' || D.aliveCount <= 1) return false;
  F.mode = 'takeoff'; F.t = 0; F.dur = 1.0; F.count++;
  F.soarAng = Math.atan2(D.dir.y, D.dir.x);
  F.lastTrailS = D.sHead;
  const frenzy = dragonHpFrac(D) <= 0.35;
  F.divesLeft = (frenzy && (lcfg.doubleDive || G.difficulty === 'hard')) ? 1 : 0;
  D.roarT = 1.0; D.chargeT = 0; D.kb = 0;
  D.trail.push({ x: D.x, y: D.y, z: 0, s: D.sHead });
  banner(F.count === 1 ? '🪽 THE DRAGON TAKES FLIGHT!' : (F.divesLeft > 0 ? '🪽 DOUBLE DIVE INCOMING!' : '🪽 DRAGON AIRBORNE!'), 2.0);
  sfx('roar'); shake(6);
  burst(D.x, D.y, 16, 26, ['#ff8c20', '#ffe066', '#ff3a1a'], 200, 0.75, 3.4, -40, true);
  return true;
}

function landDragonAt(D, nodeId, shotDown) {
  const M = G.M, F = D.flight, cfg = diffCfg(), lcfg = curLvl();
  const lx = nodeX(M, nodeId), ly = nodeY(M, nodeId);
  const step = hyp(lx - D.x, ly - D.y);
  D.x = lx; D.y = ly; D.z = 0; D.sHead += Math.max(0.5, step);
  D.trail.push({ x: lx, y: ly, z: 0, s: D.sHead });
  D.at = nodeId; D.to = -1; D.from = -1;
  D.dir = { x: 1, y: 0 };

  shake(shotDown ? 11 : 10); sfx('slam');
  G.rings.push({ x: lx, y: ly, r: 10, max: 88, life: 0.45, maxLife: 0.45, col: '255,115,35' });
  G.rings.push({ x: lx, y: ly, r: 6, max: 56, life: 0.32, maxLife: 0.32, col: '255,230,120' });
  burst(lx, ly, 12, 42, ['#ff5a1a', '#ffd23a', '#fff4b8', '#a02010'], 270, 0.9, 3.8, 340, true);

  if (!shotDown) {
    const P = G.player;
    const dist = hyp(P.x - lx, P.y - ly);
    if (dist <= 76) {
      if (P.dashInvul > 0) {
        triggerCloseCall();
      } else {
        hurtPlayer(Math.round(cfg.diveDmg * lcfg.dmgMult), D.segs[D.leader]);
      }
    } else if (dist <= 125 && P.dashInvul > 0) {
      triggerCloseCall();
    }
    // Level 3+ / Hard Frenzy double-dive!
    if (F.divesLeft > 0 && D.aliveCount > 3) {
      F.divesLeft--;
      F.mode = 'takeoff'; F.t = 0; F.dur = 0.65;
      F.soarAng = Math.atan2(P.y - D.y, P.x - D.x);
      banner('⚠ SECOND DIVE!', 1.1);
      sfx('roar');
      return;
    }
  } else {
    F.divesLeft = 0;
    banner('💥 SHOT OUT OF THE SKY!', 1.8);
  }

  F.mode = 'recover'; F.t = 0; F.dur = shotDown ? 1.55 : cfg.recoverDur;
  const hpFrac = dragonHpFrac(D);
  F.cd = (hpFrac <= 0.35 ? cfg.flightCdP3 : cfg.flightCdP2) * lcfg.flightCdMult;
}

function triggerCloseCall() {
  const P = G.player;
  P.invul = Math.max(P.invul, 0.45);
  if (P.adrenalineT > 1.5) return;
  P.adrenalineT = 2.4;
  addText(P.x, P.y - 44, '⚡ CLOSE CALL!', '#7cf4ff', 18);
  G.rings.push({ x: P.x, y: P.y, r: 6, max: 55, life: 0.3, maxLife: 0.3, col: '100,235,255' });
  sfx('closecall');
}

function pushFlightTrail(D, minGap) {
  const tip = D.trail[D.trail.length - 1];
  if (D.sHead - D.flight.lastTrailS >= minGap) {
    D.trail.push({ x: D.x, y: D.y, z: D.z, s: D.sHead });
    D.flight.lastTrailS = D.sHead;
  } else {
    tip.x = D.x; tip.y = D.y; tip.z = D.z; tip.s = D.sHead;
  }
}

function updateDragonFlight(D, dt, sp) {
  const F = D.flight, P = G.player, M = G.M, cfg = diffCfg(), lcfg = curLvl();
  F.t += dt;
  F.flapPhase += dt * (F.mode === 'dive' ? 3 : 8.5);
  if (F.mode === 'soar' || F.mode === 'takeoff') {
    if (Math.sin(F.flapPhase) > 0.92 && Math.cos(F.flapPhase) > 0) sfx('flap');
  }

  if (F.mode === 'takeoff') {
    const p = clamp(F.t / F.dur, 0, 1);
    F.wingOpen = lerp(F.wingOpen, 1, Math.min(1, dt * 6));
    const step = sp * 0.55 * dt;
    D.x += Math.cos(F.soarAng) * step;
    D.y += Math.sin(F.soarAng) * step;
    D.z = lerp(0, 92, p * p * (3 - 2 * p));
    D.sHead += Math.max(0.2, step);
    pushFlightTrail(D, 14);
    if (Math.random() < dt * 22) burst(D.x, D.y, D.z, 1, ['#ff9a2a', '#ffe066'], 70, 0.4, 2.5, -50, true);
    if (F.t >= F.dur) {
      F.mode = 'soar'; F.t = 0; F.dur = F.dur < 0.8 ? 1.15 : (G.difficulty === 'hard' ? 2.0 : 2.45);
      F.scorchT = 0.5;
    }
    return;
  }

  if (F.mode === 'soar') {
    F.wingOpen = lerp(F.wingOpen, 1, Math.min(1, dt * 6));
    const desired = Math.atan2(P.y - D.y, P.x - D.x) + Math.sin(F.t * 2.1) * 0.45;
    let da = desired - F.soarAng; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
    F.soarAng += clamp(da, -2.5 * dt, 2.5 * dt);
    const flySpd = sp * 1.68;
    const step = flySpd * dt;
    D.x = clamp(D.x + Math.cos(F.soarAng) * step, MARGIN + 20, M.W - MARGIN - 20);
    D.y = clamp(D.y + Math.sin(F.soarAng) * step, MARGIN + 20, M.H - MARGIN - 20);
    D.z = 94 + Math.sin(F.flapPhase * 0.65) * 10;
    D.sHead += step;
    pushFlightTrail(D, 14);
    D.dir = { x: Math.cos(F.soarAng), y: Math.sin(F.soarAng) };

    const dropScorch = dragonHpFrac(D) <= 0.35 || lcfg.scorchAlways || G.difficulty === 'hard';
    if (dropScorch) {
      F.scorchT -= dt;
      if (F.scorchT <= 0 && walkable(M, D.x, D.y)) {
        F.scorchT = 0.62;
        G.hazards.push({ x: D.x, y: D.y, r: 34, warn: 0.7, life: 3.6, maxLife: 3.6 });
        burst(D.x, D.y, D.z - 10, 6, ['#ff8020', '#ffe066'], 70, 0.5, 2.8, 220, true);
      }
    }

    const distToP = hyp(P.x - D.x, P.y - D.y);
    if (F.t >= F.dur || (F.t > 1.15 && distToP < 155)) {
      const targetNode = nearestNode(M, P.x, P.y);
      F.targetNode = targetNode;
      F.tx = nodeX(M, targetNode); F.ty = nodeY(M, targetNode);
      F.mode = 'telegraph'; F.t = 0; F.dur = Math.max(0.82, cfg.telegraphDur - (lcfg.level - 1) * 0.05);
      sfx('warn');
      banner('⚠ DIVE INCOMING — DASH!', 1.1);
    }
    return;
  }

  if (F.mode === 'telegraph') {
    F.wingOpen = lerp(F.wingOpen, 1.1, Math.min(1, dt * 6));
    const p = clamp(F.t / F.dur, 0, 1);
    const orbitR = lerp(55, 10, p);
    const oa = F.soarAng + F.t * 3.8;
    const gx = F.tx + Math.cos(oa) * orbitR, gy = F.ty + Math.sin(oa) * orbitR;
    const step = hyp(gx - D.x, gy - D.y);
    D.x = gx; D.y = gy; D.z = lerp(96, 122, p);
    D.sHead += Math.max(0.4, step);
    pushFlightTrail(D, 12);
    D.dir = { x: Math.cos(oa + PI / 2), y: Math.sin(oa + PI / 2) };
    if (F.t >= F.dur) {
      F.mode = 'dive'; F.t = 0; F.dur = 0.34;
      F.startX = D.x; F.startY = D.y; F.startZ = D.z;
    }
    return;
  }

  if (F.mode === 'dive') {
    const p = clamp(F.t / F.dur, 0, 1);
    const e = p * p;
    F.wingOpen = lerp(F.wingOpen, 0.25, Math.min(1, dt * 12));
    const nx = lerp(F.startX, F.tx, e), ny = lerp(F.startY, F.ty, e);
    const step = hyp(nx - D.x, ny - D.y);
    D.x = nx; D.y = ny; D.z = lerp(F.startZ, 0, e);
    D.sHead += Math.max(0.8, step);
    pushFlightTrail(D, 12);
    if (Math.random() < 0.7) burst(D.x, D.y, D.z + 8, 2, ['#ff6010', '#ffe066'], 90, 0.3, 3, -20, true);
    if (F.t >= F.dur) landDragonAt(D, F.targetNode, false);
    return;
  }

  if (F.mode === 'recover') {
    F.wingOpen = lerp(F.wingOpen, 0, Math.min(1, dt * 6));
    D.z = 0;
    if (F.t >= F.dur) {
      F.mode = 'ground'; F.t = 0;
    }
  }
}

function promoteHead(D) {
  let j = -1;
  for (let i = D.leader + 1; i < D.segs.length; i++) if (D.segs[i].alive) { j = i; break; }
  if (j < 0) return;
  if (D.flight && D.flight.mode !== 'ground' && D.flight.mode !== 'recover') {
    const sg = D.segs[j];
    D.leader = j;
    if (D.enrage <= 3) { const b = Math.round(120 * curLvl().hpMult); sg.max = Math.max(sg.max, b); sg.hp = Math.max(sg.hp, b); }
    sg.r = HEAD_R; sg.dr = HEAD_R + 4;
    D.enrage++; D.roarT = 1.2;
    const nn = nearestNode(G.M, sg.x, sg.y);
    D.x = sg.x; D.y = sg.y; D.z = sg.z || 0;
    landDragonAt(D, nn, true);
    return;
  }
  const px = (j - D.leader) * D.spacing;
  const t = D.trail; const ns = D.sHead - px;
  while (t.length >= 2 && t[t.length - 2].s >= ns) t.pop();
  D.leader = j;
  const sg = D.segs[j];
  if (D.enrage <= 3) { const b = Math.round(120 * curLvl().hpMult); sg.max = Math.max(sg.max, b); sg.hp = Math.max(sg.hp, b); } sg.r = HEAD_R; sg.dr = HEAD_R + 4;
  D.enrage++; D.roarT = 1.2; D.stunT = 0.85;
  D.sHead = ns;
  const tip = t[t.length - 1], a = t.length >= 2 ? t[t.length - 2] : null;
  tip.x = sg.x; tip.y = sg.y; tip.z = sg.z || 0; tip.s = ns;
  if (a) { const l = hyp(tip.x - a.x, tip.y - a.y); if (l > 0.01) D.dir = { x: Math.round((tip.x - a.x) / l), y: Math.round((tip.y - a.y) / l) }; }
  resyncDriver(D);
  banner('🔥 The dragon is enraged!', 1.6); shake(7); sfx('roar');
}

function dragonSpeed(D) {
  const cfg = diffCfg(), lcfg = curLvl();
  const hpFrac = dragonHpFrac(D);
  const frenzyMult = hpFrac <= 0.35 ? 1.15 : (hpFrac <= lcfg.flightUnlock ? 1.07 : 1.0);
  let v = DRAGON_BASE_SPEED * cfg.speedMult * lcfg.speedMult * frenzyMult * (1 + Math.min(0.55, G.time * 0.0026)) * (1 + 0.045 * D.enrage);
  v = Math.min(DRAGON_MAX_SPEED * cfg.speedMult * lcfg.speedMult, v);
  if (D.slowT > 0) v *= 1 - D.slowAmt;
  return v;
}

function spawnDragonFireball(D) {
  const P = G.player, cfg = diffCfg(), lcfg = curLvl(), h = D.segs[D.leader];
  if (!h || !h.alive) return;
  const baseA = Math.atan2(P.y - h.y, P.x - h.x);
  const count = dragonHpFrac(D) <= 0.35 ? lcfg.frenzyFireballs : lcfg.fireballCount;
  const spd = cfg.fireballSpd * Math.min(1.3, 1 + (lcfg.level - 1) * 0.07);
  const dmg = Math.round(cfg.fireballDmg * lcfg.dmgMult);
  const step = 0.22;
  for (let k = 0; k < count; k++) {
    const a = baseA + (k - (count - 1) / 2) * step;
    G.fireballs.push({
      x: h.x + Math.cos(a) * 26, y: h.y + Math.sin(a) * 26,
      vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
      r: 10, life: 2.9, dmg, trail: [],
    });
  }
  sfx('fireball'); shake(3);
  burst(h.x, h.y, 18, 12, ['#ff9a20', '#ffe066', '#ff3a10'], 160, 0.4, 3, -20, true);
}

function updateDragon(dt) {
  const D = G.dragon, F = D.flight, cfg = diffCfg(), lcfg = curLvl(), P = G.player;
  D.slowT = Math.max(0, D.slowT - dt); D.stunT = Math.max(0, D.stunT - dt); D.roarT = Math.max(0, D.roarT - dt);
  const sp = dragonSpeed(D); D.speedNow = sp;

  const hpFrac = dragonHpFrac(D);
  if (G.grace <= 0) {
    if (!F.unlocked && hpFrac <= lcfg.flightUnlock) {
      F.unlocked = true; F.cd = 0;
    }
    if (!F.frenzyAnnounced && hpFrac <= 0.35 && D.aliveCount > 2) {
      F.frenzyAnnounced = true;
      banner('🔥 FRENZY PHASE — SCORCHING SKIES!', 2.2);
      sfx('roar'); shake(8);
    }
  }

  if (G.grace <= 0 && D.stunT <= 0) {
    if (F.mode !== 'ground') {
      updateDragonFlight(D, dt, sp);
    } else {
      F.wingOpen = lerp(F.wingOpen, 0, Math.min(1, dt * 6));
      if (F.unlocked) {
        F.cd -= dt;
        if (F.cd <= 0 && D.aliveCount > 3 && hyp(P.x - D.x, P.y - D.y) > 95) {
          startDragonFlight(D);
        }
      }
      if (F.mode === 'ground') {
        if (D.kb > 0) {
          const r = Math.min(D.kb, sp * dt * 0.7);
          retractDragon(D, r); D.kb -= r;
        }
        advanceDragon(D, sp * dt);

        // corridor fireball breath
        D.fireballCd -= dt;
        if (D.chargeT > 0) {
          D.chargeT -= dt;
          if (Math.random() < dt * 20) burst(D.x, D.y, 18, 1, ['#ffe066', '#ff6010'], 60, 0.25, 2.5, -20, true);
          if (D.chargeT <= 0) {
            spawnDragonFireball(D);
            const baseCd = cfg.fireballCd * lcfg.fireballCdMult;
            D.fireballCd = hpFrac <= 0.35 ? baseCd * 0.72 : baseCd;
          }
        } else if (D.fireballCd <= 0) {
          const dp = hyp(P.x - D.x, P.y - D.y);
          if (dp > 95 && dp < 420) {
            D.chargeT = 0.5; D.roarT = 0.5;
            tone(220, 0.35, 'sawtooth', 0.04, 420);
          } else {
            D.fireballCd = 0.9;
          }
        }
      }
    }
  }
  if (D.kb > 0 && (G.grace > 0 || D.stunT > 0 || F.mode !== 'ground')) D.kb = 0;
  D.kb = Math.min(D.kb, 60);
  updateSegPositions(D, dt);

  if (D.trail.length > 560) {
    const keep = D.sHead - ((D.segCount || SEGMENTS) + 3) * D.spacing - 650; let n = 0;
    while (n < D.trail.length - 2 && D.trail[n + 1].s < keep) n++;
    if (n > 0) D.trail.splice(0, n);
  }
  const hd = Math.atan2(SKY * D.dir.y, D.dir.x + SKX * D.dir.y);
  let da = hd - D.ang; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
  D.ang += da * Math.min(1, dt * 10);

  for (const sg of D.segs) {
    if (!sg.alive) continue;
    sg.flash = Math.max(0, sg.flash - dt);
    sg.orbCd = Math.max(0, sg.orbCd - dt);
    if (sg.hp < sg.max * 0.45 && Math.random() < dt * 3.5) {
      G.parts.push({ x: sg.x + rnd(-6, 6), y: sg.y + rnd(-4, 4), z: (sg.z || 0) + 16, vx: rnd(-8, 8), vy: rnd(-6, 6), vz: rnd(24, 52), life: 0.45, max: 0.45, col: '#2a1610', size: 3.2, grav: -20, glow: false });
    }
    if (sg.burnT > 0) {
      sg.burnT -= dt;
      const dmg = sg.burnDps * dt * G.stats.dragonDamageMult;
      sg.burnAcc += dmg;
      if (Math.random() < dt * 8) G.parts.push({ x: sg.x, y: sg.y, z: (sg.z || 0) + 14 + Math.random() * 10, vx: rnd(-10, 10), vy: rnd(-8, 8), vz: rnd(40, 90), life: 0.4, max: 0.4, col: Math.random() < 0.5 ? '#ffb020' : '#ff5a10', size: 2.6, grav: -60, glow: true });
      if (sg.burnAcc >= Math.max(1, sg.max * 0.06) || sg.burnT <= 0) {
        const a = sg.burnAcc; sg.burnAcc = 0;
        if (a > 0.01) addText(sg.x, sg.y - 6, String(Math.max(1, Math.round(a))), '#ff9a30', 11);
      }
      sg.hp -= dmg; G.dmgDealt += dmg;
      if (sg.hp <= 0 && sg.alive) killSeg(sg);
    }
  }
}

function updateFireballsAndHazards(dt) {
  const P = G.player, cfg = diffCfg(), lcfg = curLvl();
  for (let i = G.fireballs.length - 1; i >= 0; i--) {
    const f = G.fireballs[i];
    f.life -= dt;
    f.x += f.vx * dt; f.y += f.vy * dt;
    f.trail.push(f.x, f.y); if (f.trail.length > 16) f.trail.splice(0, 2);
    if (Math.random() < dt * 28) burst(f.x, f.y, 16, 1, ['#ffaa20', '#ff4010'], 35, 0.25, 2.4, -20, true);
    if (!P.dead && hyp(f.x - P.x, f.y - P.y) < f.r + PR) {
      if (P.dashInvul > 0) {
        triggerCloseCall();
      } else {
        hurtPlayer(f.dmg, f);
        burst(f.x, f.y, 14, 14, ['#ff9a20', '#ff3a10', '#ffe066'], 160, 0.45, 3, 220, true);
        G.fireballs.splice(i, 1);
        continue;
      }
    }
    if (f.life <= 0 || f.x < -80 || f.y < -80 || f.x > G.M.W + 80 || f.y > G.M.H + 80) G.fireballs.splice(i, 1);
  }
  const hazDmg = Math.round(cfg.hazardDmg * lcfg.dmgMult);
  for (let i = G.hazards.length - 1; i >= 0; i--) {
    const h = G.hazards[i];
    if (h.warn > 0) {
      h.warn -= dt;
      if (h.warn <= 0) {
        G.rings.push({ x: h.x, y: h.y, r: 4, max: h.r + 8, life: 0.28, maxLife: 0.28, col: '255,110,25' });
        burst(h.x, h.y, 6, 10, ['#ff7018', '#ffe066'], 110, 0.4, 2.6, -40, true);
      }
      continue;
    }
    h.life -= dt;
    if (Math.random() < dt * 10) G.parts.push({ x: h.x + rnd(-h.r * 0.6, h.r * 0.6), y: h.y + rnd(-h.r * 0.6, h.r * 0.6), z: 4, vx: rnd(-8, 8), vy: rnd(-6, 6), vz: rnd(38, 80), life: 0.38, max: 0.38, col: Math.random() < 0.5 ? '#ffaa20' : '#ff4210', size: 2.6, grav: -40, glow: true });
    if (!P.dead && P.dashInvul <= 0 && hyp(h.x - P.x, h.y - P.y) < h.r + PR - 4) {
      hurtPlayer(hazDmg, h);
    }
    if (h.life <= 0) G.hazards.splice(i, 1);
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
  if (!o.quiet) addText(sg.x + rnd(-6, 6), sg.y - 8 - (sg.z || 0) * 0.5, (o.label ? o.label + ' ' : '') + Math.max(1, Math.round(amt)) + (o.crit ? '!' : ''), o.crit ? '#ffe033' : (o.col || '#fff'), o.crit ? 19 : 13);
  if (sg.hp <= 0) killSeg(sg);
  return dealt;
}
function killSeg(sg) {
  if (!sg.alive) return;
  sg.alive = false; sg.hp = 0;
  const D = G.dragon; D.aliveCount--; G.kills++; G.segDropCounter++;
  const cols = sg.col ? ['#ffc21a', '#ffe066', '#d98a00', '#e0301e'] : ['#e0301e', '#ff6a3a', '#a01a10', '#ffc21a'];
  burst(sg.x, sg.y, (sg.z || 0) + 14, sg.i === D.leader ? 40 : 18, cols, 210, 0.85, 3.6, 360, true);
  shake(sg.i === D.leader ? 8.5 : 2.5); sfx('kill');
  G.rings.push({ x: sg.x, y: sg.y, r: 4, max: sg.i === D.leader ? 60 : 36, life: 0.28, maxLife: 0.28, col: '255,170,60' });
  // every 5th destroyed segment drops a glowing Potion or Tactical Item on the path!
  if (D.aliveCount > 0 && G.segDropCounter >= 5) {
    G.segDropCounter = 0;
    const dropId = Math.random() < 0.62 ? 'potion' : TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0];
    spawnPickup(sg.x, sg.y, dropId);
  }
  if (D.aliveCount <= 0) { winGame(); return; }
  if (sg.i === D.leader) promoteHead(D);
}
function damageChest(c, amt, o) {
  o = o || {};
  const d = amt * G.stats.chestDamageMult;
  c.hp -= d; c.flash = 0.12;
  addText(c.x + rnd(-6, 6), c.y - 18, String(Math.max(1, Math.round(d))) + (o.crit ? '!' : ''), o.crit ? '#ffe033' : '#ffd9a0', o.crit ? 18 : 13);
  burst(c.x, c.y, 16, 5, ['#b3742d', '#ffd23a', '#fff2a8'], 110, 0.4, 2.2, 320, true);
  if (c.hp <= 0) openChest(c);
}
function hurtPlayer(amt, src) {
  const P = G.player, st = G.stats;
  if (P.dead || P.invul > 0 || P.dashInvul > 0 || G.state !== 'playing' || G.debug.god) return;
  if (Math.random() < st.dodge) { addText(P.x, P.y - 30, 'DODGE', '#9fffe0', 14); sfx('dodge'); P.invul = 0.35; return; }
  amt *= 1 - st.armor;
  P.lastHit = G.time; P.invul = 0.68; P.hurtT = 0.32;
  if (P.shield > 0) { const ab = Math.min(P.shield, amt); P.shield -= ab; amt -= ab; addText(P.x, P.y - 32, '-' + Math.round(ab), '#7fd0ff', 13); }
  if (amt > 0) { P.hp -= amt; addText(P.x, P.y - 32, '-' + Math.max(1, Math.round(amt)), '#ff5a4a', 16); }
  G.flash = 1; shake(6.5); sfx('hurt');
  burst(P.x, P.y, 14, 12, ['#54a8ff', '#ffffff', '#ff5a4a'], 160, 0.5, 2.8, 340, true);
  if (P.hp <= 0) {
    if (st.reviveCharges > 0) {
      st.reviveCharges -= 1; P.hp = st.maxHp * 0.5; P.invul = 2.6;
      const D = G.dragon;
      if (D.flight.mode === 'ground') retractDragon(D, 300);
      else landDragonAt(D, nearestNode(G.M, D.x, D.y), true);
      D.stunT = 1.6; D.kb = 0; G.fireballs.length = 0;
      addText(P.x, P.y - 44, 'REVIVED!', '#ffe066', 22); sfx('revive'); banner('👼 Second Wind!', 1.5);
      G.rings.push({ x: P.x, y: P.y, r: 8, max: 170, life: 0.6, maxLife: 0.6, col: '255,240,140' });
      burst(P.x, P.y, 16, 44, ['#fff2a8', '#ffe066', '#ffffff'], 270, 0.9, 3.6, 260, true);
    } else { P.hp = 0; P.dead = true; loseGame(); }
  }
  updateHUD(true);
}

// ------------------------------------------------------------ bullets & shooting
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
    const sc = d * 0.85 - (s.i === G.dragon.leader ? 22 : 0);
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
  const furyMult = P.furyT > 0 ? 1.4 : 1;
  G.bullets.push({
    x: P.x + Math.cos(a) * 12, y: P.y + Math.sin(a) * 12, z: 15, a, spd: st.bulletSpeed,
    dmg: st.damage * furyMult * (crit ? st.critMult : 1), crit, r: 4 * st.bulletSize, left: st.range + 24,
    pierce: st.pierce, bounce: st.bounces, hit: [], trail: [],
  });
}
function fireVolley(a) {
  const st = G.stats, n = st.multishot, step = (st.spreadDeg * PI) / 180;
  for (let k = 0; k < n; k++) spawnBullet(a + (k - (n - 1) / 2) * step);
  const m = st.rearShots;
  for (let k = 0; k < m; k++) spawnBullet(a + PI + (k - (m - 1) / 2) * step);
  G.player.muzzle = 0.07; sfx('shoot');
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
  if (Math.abs(da) > 1.4) return;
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
    let best = null, bd = 155;
    for (const s of D.segs) {
      if (!s.alive || used.includes(s)) continue;
      const d = hyp(s.x - cur.x, s.y - cur.y); if (d < bd) { bd = d; best = s; }
    }
    if (!best) break;
    G.arcs.push({ x1: cur.x, y1: cur.y, z1: cur.z || 0, x2: best.x, y2: best.y, z2: best.z || 0, life: 0.22, seed: Math.random() * 100 });
    used.push(best); damageSeg(best, dmg, { col: '#aee6ff' }); sfx('zap');
    cur = best;
  }
}
function explode(x, y, rad, dmg, except) {
  const D = G.dragon, st = G.stats;
  G.rings.push({ x, y, r: 4, max: rad, life: 0.32, maxLife: 0.32, col: '255,150,40' });
  burst(x, y, 12, 12, ['#ffb020', '#ff5a10', '#fff2a8'], 155, 0.42, 3, 300, true);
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
  const hz = h.kind === 'seg' ? (h.obj.z || 0) + 14 : 14;
  burst(b.x, b.y, hz, 6, ['#fff2a8', '#ffffff', '#ffb020'], 130, 0.32, 2.2, 320, true);
  if (h.kind === 'seg') {
    const sg = h.obj, dmg = b.dmg * st.dragonDamageMult;
    damageSeg(sg, dmg, { crit: b.crit });
    if (sg.alive) {
      if (st.burnDps > 0) { sg.burnT = 3; sg.burnDps = st.burnDps; }
      if (st.executeThreshold > 0 && sg.hp / sg.max < st.executeThreshold) damageSeg(sg, sg.hp + 1, { label: '☠', col: '#ff9a9a', noSteal: false });
    }
    if (st.slowPct > 0) { D.slowT = 1.5; D.slowAmt = st.slowPct; }
    if (st.knockback > 0 && D.flight.mode === 'ground') D.kb = Math.min(60, D.kb + st.knockback);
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
  const flyZ = G.dragon && G.dragon.flight.mode !== 'ground' ? (G.dragon.z || 0) * 0.5 : 0;
  for (let bi = G.bullets.length - 1; bi >= 0; bi--) {
    const b = G.bullets[bi];
    if (st.homing > 0) steerBullet(b, dt);
    const move = b.spd * dt, n = Math.max(1, Math.ceil(move / 10)), sm = move / n;
    let dead = false;
    for (let k = 0; k < n && !dead; k++) {
      b.x += Math.cos(b.a) * sm; b.y += Math.sin(b.a) * sm; b.left -= sm;
      if (flyZ > 0) b.z = lerp(b.z, 15 + flyZ, 0.04);
      const h = findBulletHit(b);
      if (h && onBulletHit(b, h)) dead = true;
      if (b.left <= 0) dead = true;
      if (G.state !== 'playing') break;
    }
    b.trail.push(b.x, b.y, b.z); if (b.trail.length > 21) b.trail.splice(0, 3);
    if (dead || b.x < -100 || b.y < -100 || b.x > G.M.W + 100 || b.y > G.M.H + 100) G.bullets.splice(bi, 1);
  }
}

// ------------------------------------------------------------ player update & dash
function inputVector() {
  let ix = 0, iy = 0; const k = input.keys;
  if (k.a || k.arrowleft) ix -= 1; if (k.d || k.arrowright) ix += 1;
  if (k.w || k.arrowup) iy -= 1; if (k.s || k.arrowdown) iy += 1;
  if (input.joy) { ix += input.joy.vx; iy += input.joy.vy; }
  const l = hyp(ix, iy); if (l > 1) { ix /= l; iy /= l; }
  return [ix, iy];
}
function triggerDash() {
  const P = G.player;
  if (!P || P.dead || G.state !== 'playing' || P.dashCd > 0) return false;
  const [ix, iy] = inputVector();
  const l = hyp(ix, iy);
  if (l > 0.15) { P.dashDirX = ix / l; P.dashDirY = iy / l; }
  else {
    const fl = hyp(P.lastDirX, P.lastDirY) || 1;
    P.dashDirX = P.lastDirX / fl; P.dashDirY = P.lastDirY / fl;
  }
  P.dashT = DASH_DUR; P.dashInvul = DASH_INVUL; P.dashCd = DASH_CD;
  sfx('dash');
  burst(P.x, P.y, 10, 14, ['#7cf4ff', '#d8fcff', '#2ea4ff'], 160, 0.35, 2.8, 120, true);
  G.rings.push({ x: P.x, y: P.y, r: 4, max: 32, life: 0.22, maxLife: 0.22, col: '110,230,255' });
  return true;
}
function obstacleBlocked(x, y, ox, oy, ignoreDragon) {
  for (const c of G.chests) {
    const d = hyp(c.x - x, c.y - y), lim = c.r + PR;
    if (d < lim && d < hyp(c.x - ox, c.y - oy)) return true;
  }
  if (!ignoreDragon) {
    for (const s of G.dragon.segs) {
      if (!s.alive || (s.z || 0) >= 26) continue;
      const d = hyp(s.x - x, s.y - y), lim = s.r + PR;
      if (d < lim && d < hyp(s.x - ox, s.y - oy)) return true;
    }
  }
  return false;
}
function canStand(x, y, ox, oy, ignoreDragon) { return circleWalkable(G.M, x, y, PR) && !obstacleBlocked(x, y, ox, oy, ignoreDragon); }
function movePlayer(dt) {
  const P = G.player, st = G.stats, M = G.M;
  const dashing = P.dashT > 0;
  let ix, iy;
  if (dashing) { ix = P.dashDirX; iy = P.dashDirY; }
  else { [ix, iy] = inputVector(); }
  const boost = (dashing ? DASH_MULT : 1) * (P.adrenalineT > 0 ? 1.25 : 1);
  const sp = st.moveSpeed * boost;
  const dx = ix * sp * dt, dy = iy * sp * dt;
  P.moving = hyp(ix, iy) > 0.1;
  if (P.moving) { P.walk += dt * (dashing ? 20 : 12); P.lastDirX = ix; P.lastDirY = iy; }
  if (dashing && Math.random() < 0.75) {
    P.afterimages.push({ x: P.x, y: P.y, life: 0.24, max: 0.24 });
    if (P.afterimages.length > 10) P.afterimages.shift();
  } else if (P.moving) {
    P.stepDustT -= dt;
    if (P.stepDustT <= 0) {
      P.stepDustT = 0.16;
      G.parts.push({ x: P.x + rnd(-4, 4), y: P.y + rnd(-2, 2), z: 2, vx: -ix * 18 + rnd(-8, 8), vy: -iy * 12 + rnd(-6, 6), vz: rnd(12, 26), life: 0.32, max: 0.32, col: '#b8947a', size: 2.6, grav: 40, glow: false });
    }
  }
  const ox = P.x, oy = P.y;
  const tryAxis = (ax, amt) => {
    if (!amt) return true;
    const nx = ax === 0 ? P.x + amt : P.x, ny = ax === 1 ? P.y + amt : P.y;
    if (canStand(nx, ny, P.x, P.y, dashing)) { P.x = nx; P.y = ny; return true; }
    return false;
  };
  const okx = tryAxis(0, dx), oky = tryAxis(1, dy);
  if (!okx && dx) {
    const yl = M.ny(0) + Math.round((P.y - M.ny(0)) / S) * S, off = yl - P.y;
    if (Math.abs(off) > 0.01 && Math.abs(off) <= HW) { tryAxis(1, Math.sign(off) * Math.min(Math.abs(off), Math.abs(dx))); tryAxis(0, dx); }
  }
  if (!oky && dy) {
    const xl = M.nx(0) + Math.round((P.x - M.nx(0)) / S) * S, off = xl - P.x;
    if (Math.abs(off) > 0.01 && Math.abs(off) <= HW) { tryAxis(0, Math.sign(off) * Math.min(Math.abs(off), Math.abs(dy))); tryAxis(1, dy); }
  }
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
  if (!dashing) for (const s of G.dragon.segs) if (s.alive && (s.z || 0) < 26) push(s);
  if (!circleWalkable(M, P.x, P.y, PR)) {
    if (circleWalkable(M, ox, oy, PR)) { P.x = ox; P.y = oy; }
    else { const nn = nearestNode(M, P.x, P.y); P.x = nodeX(M, nn); P.y = nodeY(M, nn); }
  }
}
function updatePlayer(dt) {
  const P = G.player, st = G.stats, cfg = diffCfg(), lcfg = curLvl();
  P.invul = Math.max(0, P.invul - dt); P.hurtT = Math.max(0, P.hurtT - dt); P.muzzle = Math.max(0, P.muzzle - dt);
  P.dashT = Math.max(0, P.dashT - dt); P.dashInvul = Math.max(0, P.dashInvul - dt);
  P.dashCd = Math.max(0, P.dashCd - dt); P.adrenalineT = Math.max(0, P.adrenalineT - dt);
  P.furyT = Math.max(0, P.furyT - dt);
  for (let i = P.afterimages.length - 1; i >= 0; i--) {
    P.afterimages[i].life -= dt; if (P.afterimages[i].life <= 0) P.afterimages.splice(i, 1);
  }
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
      if (t.vx !== undefined) {
        const tt = hyp(tx - P.x, ty - P.y) / st.bulletSpeed;
        tx += t.vx * tt * 0.9; ty += t.vy * tt * 0.9;
      }
      ang = Math.atan2(ty - P.y, tx - P.x); hasTarget = true;
    }
  }
  if (ang === null) ang = P.moving ? Math.atan2(P.lastDirY, P.lastDirX) : P.aim;
  let da = ang - P.aim; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
  P.aim += da * Math.min(1, dt * 18);
  const frMult = (P.adrenalineT > 0 ? 1.3 : 1) * (P.furyT > 0 ? 1.55 : 1);
  P.fireCd -= dt;
  if (hasTarget && P.fireCd <= 0) {
    fireVolley(ang);
    P.fireCd = 1 / (st.fireRate * frMult);
  } else if (P.fireCd < -0.2) P.fireCd = 0;

  // orbitals
  P.orbA += dt * 4.5;
  const no = st.orbitals;
  for (let k = 0; k < no; k++) {
    const a = P.orbA + (k * TAU) / no, ox = P.x + Math.cos(a) * 44, oy = P.y + Math.sin(a) * 44;
    for (const s of G.dragon.segs) {
      if (!s.alive || s.orbCd > 0 || (s.z || 0) >= 34) continue;
      if (hyp(s.x - ox, s.y - oy) < s.r + 10) { s.orbCd = 0.35; damageSeg(s, st.damage * 0.7 * st.dragonDamageMult, { col: '#d8f2ff' }); sfx('hit'); }
    }
    for (const c of G.chests.slice()) {
      if ((c.orbCd || 0) > G.time) continue;
      if (hyp(c.x - ox, c.y - oy) < c.r + 10) { c.orbCd = G.time + 0.35; damageChest(c, st.damage * 0.7); }
    }
  }

  // grounded dragon contact (airborne segments overhead never unfairly hurt you!)
  if (!P.dead && P.dashInvul <= 0) {
    for (const s of G.dragon.segs) {
      if (!s.alive || (s.z || 0) >= 26) continue;
      if (hyp(s.x - P.x, s.y - P.y) < s.r + PR + 2) {
        const baseDmg = s.i === G.dragon.leader ? cfg.contactHead : cfg.contactBody;
        hurtPlayer(Math.round(baseDmg * lcfg.dmgMult), s);
        if (P.invul > 0) break;
      }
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
  const df = G.difficulty === 'hard' ? '💀 Hard' : '🔥 Normal';
  const sc = G.dragon ? G.dragon.segCount : SEGMENTS;
  return `LVL ${G.level} (Best ${G.bestLevel}) · ${df} &nbsp;·&nbsp; ⏱ ${fmtTime(G.time)} &nbsp;·&nbsp; 🐉 ${G.kills}/${sc} &nbsp;·&nbsp; 🧰 ${G.opened} &nbsp;·&nbsp; ⬆ ${Object.values(G.picks).reduce((a, b) => a + b, 0)}`;
}
function winGame() {
  if (G.state === 'ending' || G.state === 'win') return;
  if (G.level + 1 > G.bestLevel) {
    G.bestLevel = G.level + 1;
    try { localStorage.setItem('dragon_run_best_lvl', String(G.bestLevel)); } catch (e) { /* ignore */ }
  }
  G.state = 'ending'; G.endKind = 'win'; G.endT = 1.6; sfx('win'); shake(12);
  banner(`🏆 LEVEL ${G.level} CLEARED!`, 2);
}
function loseGame() {
  if (G.state === 'ending' || G.state === 'over') return;
  G.state = 'ending'; G.endKind = 'over'; G.endT = 1.1; sfx('lose'); shake(10);
  burst(G.player.x, G.player.y, 14, 42, ['#54a8ff', '#ffffff', '#2f6fd6'], 260, 1, 3.6, 300, true);
}
function finishEnding() {
  if (G.endKind === 'win') {
    G.state = 'win';
    const nextCfg = levelCfg(G.level + 1);
    const wt = $('wintitle'), ws = $('winsub'), nb = $('nextbtn');
    if (wt) wt.textContent = `🏆 LEVEL ${G.level} CLEARED!`;
    if (ws) ws.textContent = `Keep your upgrades & items (+35% HP & +1 🧪) to face Level ${G.level + 1}: ${nextCfg.name} (${nextCfg.segs} scales)!`;
    if (nb) nb.textContent = `▶ NEXT LEVEL (LVL ${G.level + 1})`;
    $('winstats').innerHTML = statsLine(); $('winstats').className = 'stats'; showScreen('victory');
  } else {
    G.state = 'over'; $('overstats').innerHTML = statsLine(); showScreen('gameover');
  }
  $('banner').classList.remove('on');
}
function startGame() {
  newGame(false, false); G.state = 'playing'; showScreen(null); setPlayingClass(true); updateHUD(true);
}
function nextLevel() {
  G.level = (G.level || 1) + 1;
  if (G.level > G.bestLevel) {
    G.bestLevel = G.level;
    try { localStorage.setItem('dragon_run_best_lvl', String(G.bestLevel)); } catch (e) { /* ignore */ }
  }
  newGame(false, true); G.state = 'playing'; showScreen(null); setPlayingClass(true); updateHUD(true);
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
    el.innerHTML = `<span class="em"></span><span class="nm"></span><span class="ds"></span><span class="lv"></span><span class="ky">KEY ${i + 1}</span>`;
    el.querySelector('.em').textContent = u.emoji; el.querySelector('.nm').textContent = u.name; el.querySelector('.ds').textContent = u.desc;
    el.querySelector('.lv').textContent = have ? `Stacked ×${have}` : 'New Relic';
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
  addText(G.player.x, G.player.y - 40, up.emoji + ' ' + up.name, '#ffe066', 16);
  G.offers = null; G.player.invul = Math.max(G.player.invul, 0.8);
  if (G.pending > 0) { showUpgrade(); return; }
  G.state = 'playing'; showScreen(null); updateHUD(true);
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
function setTxt(el, v) { if (el && el._v !== v) { el._v = v; el.textContent = v; } }
function setW(el, p) { if (!el) return; const v = Math.round(clamp(p, 0, 1) * 1000) / 10 + '%'; if (el._w !== v) { el._w = v; el.style.width = v; } }
let hudTick = 0;
function updateHUD(force) {
  if (!force && (++hudTick & 3) !== 0) return;
  const P = G.player, st = G.stats, D = G.dragon, lcfg = curLvl(); if (!P || !D) return;
  setW($('hpfill'), P.hp / st.maxHp);
  setW($('shieldfill'), st.shieldMax > 0 ? P.shield / st.shieldMax : 0);
  setTxt($('hptext'), Math.ceil(P.hp) + ' / ' + Math.round(st.maxHp) + (P.shield > 0.5 ? '  🛡' + Math.ceil(P.shield) : ''));

  const dashReady = P.dashCd <= 0;
  setW($('dashfill'), dashReady ? 1 : 1 - P.dashCd / DASH_CD);
  setTxt($('dashtext'), P.furyT > 0 ? `⚡ FURY ${P.furyT.toFixed(1)}s` : (dashReady ? '💨 DASH READY [SPACE]' : `DASH ${P.dashCd.toFixed(1)}s`));
  const db = $('dashbtn');
  if (db) db.classList.toggle('cd', !dashReady);

  // Potion & tactical item buttons
  const pb = $('potionbtn'), pc = $('potioncnt');
  if (pb) pb.classList.toggle('empty', P.potions <= 0);
  setTxt(pc, String(P.potions));
  const ib = $('itembtn'), ii = $('itemicon'), ic = $('itemcnt');
  const activeIt = P.itemId && ITEMS[P.itemId] ? ITEMS[P.itemId] : null;
  if (ib) {
    ib.classList.toggle('empty', !activeIt || P.itemCount <= 0);
    ib.title = activeIt ? `${activeIt.name}: ${activeIt.desc} [E]` : 'No Tactical Item [E]';
  }
  setTxt(ii, activeIt ? activeIt.emoji : '💣');
  setTxt(ic, String(P.itemCount || 0));

  setTxt($('dname'), `LVL ${G.level} · ${lcfg.name}`);
  let sum = 0; for (const s of D.segs) if (s.alive) sum += s.hp;
  setW($('dfill'), sum / D.totalMax);
  setTxt($('dtext'), `${D.aliveCount}/${D.segCount || SEGMENTS} scales`);
  setTxt($('chestcount'), '🧰 ' + G.opened);

  const ph = $('dphase');
  if (ph) {
    const m = D.flight.mode;
    let txt = 'GROUND', cls = '';
    if (m === 'takeoff' || m === 'soar') { txt = '🪽 AIRBORNE'; cls = 'air'; }
    else if (m === 'telegraph' || m === 'dive') { txt = '⚠ DIVE!'; cls = 'air'; }
    else if (m === 'recover') { txt = '💫 STAGGERED'; cls = 'stun'; }
    else if (sum / D.totalMax <= 0.35) { txt = '🔥 FRENZY'; cls = 'air'; }
    setTxt(ph, txt);
    if (ph._c !== cls) { ph._c = cls; ph.className = cls; }
  }
}
function togglePause() {
  if (G.state === 'playing') { G.state = 'paused'; showScreen('pause'); }
  else if (G.state === 'paused') { G.state = 'playing'; showScreen(null); }
}
function toggleMute() { muted = !muted; $('mutebtn').textContent = muted ? '🔇' : '🔊'; }
function setDifficulty(d) {
  G.difficulty = d === 'hard' ? 'hard' : 'normal';
  const bn = $('diff-normal'), bh = $('diff-hard');
  if (bn) bn.classList.toggle('active', G.difficulty === 'normal');
  if (bh) bh.classList.toggle('active', G.difficulty === 'hard');
}

// ============================================================ debug helpers
G.debug = {
  god: false,
  killDragon() { for (const s of G.dragon.segs.slice().reverse()) if (s.alive) killSeg(s); },
  openAllChests() { for (const c of G.chests.slice()) openChest(c); },
  openNearestChest() { let b = null, bd = 1e9; for (const c of G.chests) { const d = hyp(c.x - G.player.x, c.y - G.player.y); if (d < bd) { bd = d; b = c; } } if (b) openChest(b); return !!b; },
  killHead() { const D = G.dragon; const s = D.segs[D.leader]; if (s && s.alive) damageSeg(s, 1e6); },
  setHp(n) { G.player.hp = n; },
  damagePlayer(n) { G.player.invul = 0; G.player.dashInvul = 0; hurtPlayer(n); },
  teleportToNode(id) { const p = nodePos(id); G.player.x = p.x; G.player.y = p.y; },
  give(idx) { applyUpgrade(getUpgrades()[idx]); },
  giveItem(id) { return giveItem(id); },
  usePotion() { return usePotion(); },
  useItem() { return useActiveItem(); },
  nextLevel() { nextLevel(); },
  skipGrace() { G.grace = 0; },
  pickOffer(i) { G.modalT = 0; pickUpgrade(i); },
  start() { startGame(); },
  triggerFlight() { G.grace = 0; G.dragon.flight.unlocked = true; return startDragonFlight(G.dragon); },
  dash() { return triggerDash(); },
  setDifficulty(d) { setDifficulty(d); },
  input,
  sim(secs, fn) { const n = Math.round(secs * 60); for (let i = 0; i < n && (G.state === 'playing' || G.state === 'ending'); i++) { if (fn) fn(G, i); update(1 / 60); if (G.state === 'upgrade') G.debug.pickOffer(0); } return G.state; },
};

G.fn = {
  fireVolley, spawnBullet, updateBullets, explode, chainFrom, hurtPlayer, damageSeg, damageChest, killSeg,
  updatePlayer, updateDragon, retractDragon, applyUpgrade, getUpgrades, sanitizeStats, dragonSpeed,
  pickAutoTarget, update, makeChest, openChest, triggerDash, startDragonFlight, usePotion, useActiveItem, giveItem, nextLevel,
};

// ============================================================ update
function updateEmbers(dt) {
  if (!G.embers.length) {
    for (let i = 0; i < 38; i++) {
      G.embers.push({
        x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05,
        s: 1.5 + Math.random() * 2.5, p: Math.random() * 6, par: 0.25 + Math.random() * 0.75,
      });
    }
  }
  for (const e of G.embers) {
    e.y -= e.v * dt;
    e.x += Math.sin(e.p * 0.7) * 0.008 * dt;
    if (e.y < -0.06) { e.y = 1.06; e.x = Math.random(); }
    e.p += dt * 1.8;
  }
}
function update(dt) {
  G.shake = Math.max(0, G.shake - 28 * dt); G.flash = Math.max(0, G.flash - dt * 2.4);
  updateEmbers(dt);
  if (G.state === 'title') {
    G.time += dt;
    if (G.M) {
      const cx = (G.M.W * 0.5) + Math.cos(G.time * 0.25) * 130;
      const cy = (G.M.H * 0.5) + Math.sin(G.time * 0.19) * 85;
      G.cam.x = cx + SKX * cy; G.cam.y = SKY * cy - 10;
    }
    return;
  }
  const P = G.player;
  if (!P) return;
  const tx = P.x + SKX * P.y, ty = SKY * P.y - 12;
  const f = Math.min(1, dt * 6.5); G.cam.x += (tx - G.cam.x) * f; G.cam.y += (ty - G.cam.y) * f;
  if (G.bannerT > 0) { G.bannerT -= dt; if (G.bannerT <= 0 && G.grace <= 0) $('banner').classList.remove('on'); }
  if (G.state === 'ending') {
    stepEffects(dt); G.endT -= dt; if (G.endT <= 0) finishEnding(); return;
  }
  if (G.state !== 'playing') return;
  G.time += dt;
  if (G.grace > 0) {
    G.grace -= dt;
    if (G.grace > 0) { G.bannerT = 1; const t = `Level ${G.level} awakens in ` + Math.ceil(G.grace); const b = $('banner'); if (b.textContent !== t) b.textContent = t; b.classList.add('on'); }
    else { banner(`🐉 ${curLvl().name} hunts!`, 2.0); sfx('roar'); }
  }
  updatePlayer(dt);
  if (G.state !== 'playing') return;
  updatePickups(dt);
  updateDragon(dt);
  if (G.state !== 'playing') return;
  updateFireballsAndHazards(dt);
  if (G.state !== 'playing') return;
  updateBullets(dt);
  for (const c of G.chests) c.flash = Math.max(0, c.flash - dt);
  G.chestTimer -= dt;
  const open = G.chests.length;
  if (open < 4) G.chestTimer = Math.min(G.chestTimer, 1.5);
  if (G.chestTimer <= 0) { if (open < 14) spawnChest(); G.chestTimer = open < 8 ? 7.5 : 13; }
  G.pickupTimer -= dt;
  if (G.pickupTimer <= 0) {
    if (G.pickups.length < 3) spawnMapPickup();
    G.pickupTimer = 14;
  }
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

// ============================================================ pre-rendered sprite atlas (zero per-frame gradients!)
const SEG_PALETTES = [
  [ // Level 1: Volcanic Crimson & Gold
    ['#e02418', '#ff6446', '#7d0d08', '#ff9b52'],
    ['#ffc61a', '#fff082', '#b87200', '#ffe27a'],
  ],
  [ // Level 2: Obsidian Charcoal & Molten Gold
    ['#362f3d', '#6f627d', '#15101a', '#ff8c3a'],
    ['#ff9d1a', '#ffe36e', '#944a00', '#ffca52'],
  ],
  [ // Level 3+: Inferno Elder Violet-Crimson & White-Gold
    ['#a6144a', '#ff4f8b', '#4a0620', '#ff8c66'],
    ['#ffe066', '#fffbe0', '#b87a00', '#fff0a8'],
  ],
];
const SPR = {};
function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h); return c;
}
function buildSprites() {
  // 1) soft radial glow sprites
  const mkGlow = (c0, c1, c2) => makeCanvas(64, 64, (g, w, h) => {
    const rg = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    rg.addColorStop(0, c0); rg.addColorStop(0.5, c1); rg.addColorStop(1, c2);
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
  SPR.glowGold = mkGlow('rgba(255,236,120,0.65)', 'rgba(255,190,45,0.25)', 'rgba(255,160,20,0)');
  SPR.glowOrange = mkGlow('rgba(255,190,70,0.55)', 'rgba(255,95,20,0.22)', 'rgba(255,60,10,0)');
  SPR.glowGreen = mkGlow('rgba(120,255,165,0.75)', 'rgba(55,220,115,0.28)', 'rgba(20,180,80,0)');
  SPR.glowCyan = mkGlow('rgba(140,245,255,0.75)', 'rgba(60,200,255,0.28)', 'rgba(20,140,220,0)');
  SPR.glowFire = mkGlow('rgba(255,245,140,0.9)', 'rgba(255,90,15,0.55)', 'rgba(180,20,0,0)');
  SPR.glowBullet = mkGlow('rgba(255,252,210,0.95)', 'rgba(255,195,60,0.45)', 'rgba(255,140,20,0)');
  SPR.glowCrit = mkGlow('rgba(255,245,110,1)', 'rgba(255,195,30,0.55)', 'rgba(255,140,0,0)');
  SPR.shadow = mkGlow('rgba(16,4,0,0.5)', 'rgba(16,4,0,0.28)', 'rgba(16,4,0,0)');

  // 2) glossy 3D dragon scale spheres across all 3 level palettes
  const mkSeg = (palIdx, colIdx, spine) => makeCanvas(76, 84, (g) => {
    const c = SEG_PALETTES[palIdx][colIdx], cx = 38, cy = 46, r = 28;
    const gr = g.createRadialGradient(cx - r * 0.28, cy - r * 0.35, r * 0.12, cx, cy, r * 1.08);
    gr.addColorStop(0, c[1]); gr.addColorStop(0.58, c[0]); gr.addColorStop(0.88, c[2]); gr.addColorStop(1, c[3]);
    g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, r, r * 0.9, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(25,5,10,0.62)'; g.lineWidth = 1.6;
    g.beginPath(); g.ellipse(cx, cy, r, r * 0.9, 0, 0, TAU); g.stroke();
    g.strokeStyle = c[2]; g.lineWidth = 2.0;
    for (let k = 0; k < 2; k++) {
      g.beginPath(); g.arc(cx, cy + r * (0.04 + k * 0.3), r * (0.66 - k * 0.14), 0.18 * PI, 0.82 * PI); g.stroke();
    }
    g.fillStyle = 'rgba(255,255,245,0.34)';
    g.beginPath(); g.ellipse(cx - r * 0.28, cy - r * 0.36, r * 0.32, r * 0.18, 0, 0, TAU); g.fill();
    if (spine) {
      g.fillStyle = colIdx ? '#fff08a' : '#ffaa1a'; g.strokeStyle = '#4a0d08'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(cx - 5, cy - r * 0.72); g.lineTo(cx, cy - r * 1.2); g.lineTo(cx + 5, cy - r * 0.72);
      g.closePath(); g.fill(); g.stroke();
    }
  });
  SPR.segPal = SEG_PALETTES.map((_, p) => [mkSeg(p, 0, false), mkSeg(p, 1, false)]);
  SPR.segSpinePal = SEG_PALETTES.map((_, p) => [mkSeg(p, 0, true), mkSeg(p, 1, true)]);

  // 3) 3D ornate treasure chest
  SPR.chest = makeCanvas(72, 68, (g) => {
    g.translate(36, 62);
    const w = 22;
    const bg = g.createLinearGradient(-w, -20, w, 0);
    bg.addColorStop(0, '#8f5422'); bg.addColorStop(0.5, '#6b3b14'); bg.addColorStop(1, '#47240b');
    g.fillStyle = bg; g.strokeStyle = '#241004'; g.lineWidth = 1.6;
    g.beginPath(); g.rect(-w, -19, w * 2, 18); g.fill(); g.stroke();
    const lg = g.createLinearGradient(0, -40, 0, -18);
    lg.addColorStop(0, '#c48036'); lg.addColorStop(0.6, '#8f521e'); lg.addColorStop(1, '#5c300f');
    g.fillStyle = lg;
    g.beginPath(); g.moveTo(-w, -19); g.quadraticCurveTo(0, -44, w, -19); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,235,120,0.8)'; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(-w + 2, -19); g.lineTo(w - 2, -19); g.stroke();
    const gg = g.createLinearGradient(0, -34, 0, 0);
    gg.addColorStop(0, '#fff3a8'); gg.addColorStop(0.5, '#ffcc33'); gg.addColorStop(1, '#b57400');
    g.fillStyle = gg; g.strokeStyle = '#6e4200'; g.lineWidth = 1;
    for (const bx of [-w + 3, w - 8]) { g.beginPath(); g.rect(bx, -32, 5.5, 31); g.fill(); g.stroke(); }
    g.beginPath(); g.rect(-5, -25, 10, 11); g.fill(); g.stroke();
    g.fillStyle = '#3d2200'; g.beginPath(); g.ellipse(0, -19.8, 1.8, 2.4, 0, 0, TAU); g.fill();
  });

  // 4) glossy 3D cyan player body + head
  SPR.pBody = makeCanvas(28, 32, (g) => {
    const bg = g.createRadialGradient(11.5, 13, 1.5, 14, 16, 10);
    bg.addColorStop(0, '#8fe2ff'); bg.addColorStop(0.5, '#2596ff'); bg.addColorStop(1, '#124ab5');
    g.fillStyle = bg; g.beginPath(); g.ellipse(14, 16, 7.6, 8.8, 0, 0, TAU); g.fill();
  });
  SPR.pHead = makeCanvas(30, 30, (g) => {
    const hg = g.createRadialGradient(12, 11.5, 1.5, 15, 15, 10);
    hg.addColorStop(0, '#aef0ff'); hg.addColorStop(0.48, '#30a6ff'); hg.addColorStop(1, '#1352c4');
    g.fillStyle = hg; g.beginPath(); g.arc(15, 15, 9.4, 0, TAU); g.fill();
  });
}
buildSprites();

function buildBgCache() {
  const w = Math.max(1, cw), h = Math.max(1, ch);
  SPR.bg = makeCanvas(w, h, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#ff9c38'); gr.addColorStop(0.35, '#f06816');
    gr.addColorStop(0.72, '#c83b07'); gr.addColorStop(1, '#7a1704');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const rg = g.createRadialGradient(w * 0.5, h * 0.24, 12, w * 0.5, h * 0.24, Math.max(w, h) * 0.76);
    rg.addColorStop(0, 'rgba(255,240,145,0.58)');
    rg.addColorStop(0.45, 'rgba(255,155,40,0.22)');
    rg.addColorStop(1, 'rgba(255,90,10,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
    // subtle magma depth waves baked statically (zero per-frame blur/stroke cost!)
    g.fillStyle = 'rgba(255,195,55,0.11)';
    for (let i = 0; i < 4; i++) {
      const by = h * (0.36 + i * 0.17);
      g.beginPath(); g.moveTo(0, by + 22);
      for (let x = 0; x <= w; x += 80) g.lineTo(x, by + Math.sin(x * 0.009 + i * 1.4) * 20);
      g.lineTo(w, by + 40); g.lineTo(0, by + 40); g.closePath(); g.fill();
    }
  });
}

// ============================================================ rendering
let maxDpr = 1.25;
let viewL = 0, viewR = 0, viewT = 0, viewB = 0;
function inView(sx, sy, pad) { return sx >= viewL - pad && sx <= viewR + pad && sy >= viewT - pad && sy <= viewB + pad; }

function screenToWorld(mx, my) {
  const u = (mx - cw / 2) / zoom + G.cam.x, v = (my - ch / 2) / zoom + G.cam.y;
  const y = v / SKY; return { x: u - SKX * y, y };
}
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, maxDpr); cw = window.innerWidth; ch = window.innerHeight;
  cv.width = Math.floor(cw * dpr); cv.height = Math.floor(ch * dpr);
  zoom = clamp(Math.min(cw / 760, ch / 470), 0.62, 1.9);
  buildBgCache();
}

const FAR_ARCH = [[0.06, 0.56, 72], [0.21, 0.74, 96], [0.38, 0.48, 56], [0.54, 0.68, 86], [0.71, 0.54, 62], [0.87, 0.76, 102], [0.98, 0.58, 66]];
function drawBackground() {
  if (SPR.bg) ctx.drawImage(SPR.bg, 0, 0, cw, ch);
  const cx = G.cam.x, cy = G.cam.y;
  // distant volcanic monoliths (parallax, pure fillRect)
  ctx.fillStyle = 'rgba(115,32,6,0.22)';
  const span = cw * 1.6;
  for (const [fx, fh, fw] of FAR_ARCH) {
    const x = (((fx * span - cx * 0.11) % span) + span) % span - cw * 0.3;
    const yTop = ch * (1 - fh) - cy * 0.04;
    const w = fw * 0.55 * zoom;
    ctx.fillRect(x, yTop, w, ch - yTop + 40);
    ctx.fillRect(x - w * 0.2, yTop, w * 1.4, 8 * zoom);
  }
  // rising embers (crisp fillRect only, zero arc allocations)
  ctx.fillStyle = '#ffe588';
  for (const e of G.embers) {
    const x = (((e.x * cw - cx * e.par * 0.45) % cw) + cw) % cw, y = e.y * ch;
    ctx.globalAlpha = 0.35 + 0.4 * Math.sin(e.p);
    ctx.fillRect(x, y, e.s, e.s * 1.3);
  }
  ctx.globalAlpha = 1;
}

function ell(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); }
function drawShadow(sx, sy, rx, ry, a) {
  const rw = rx * 1.35, rh = ry * 1.35;
  if (a && a < 0.3) ctx.globalAlpha = a * 2.8;
  ctx.drawImage(SPR.shadow, sx - rw, sy + 1 - rh, rw * 2, rh * 2);
  if (a && a < 0.3) ctx.globalAlpha = 1;
}
function hpBar(sx, sy, w, frac, col) {
  const f = clamp(frac, 0, 1);
  ctx.fillStyle = 'rgba(15,4,0,0.75)'; ctx.fillRect(sx - w / 2 - 1, sy - 1, w + 2, 5.5);
  ctx.fillStyle = col; ctx.fillRect(sx - w / 2, sy, w * f, 3.5);
}

function drawBraziers(M) {
  if (!M || !M.braziers) return;
  for (const br of M.braziers) {
    const sx = br.x + SKX * br.y, sy = SKY * br.y;
    if (!inView(sx, sy, 40)) continue;
    const fl = 0.82 + 0.22 * Math.sin(G.time * 11 + br.phase);
    const gs = 54 * fl;
    ctx.drawImage(SPR.glowOrange, sx - gs / 2, sy - 6 - gs / 2, gs, gs);
    ctx.fillStyle = '#ff6a14'; ctx.beginPath(); ctx.moveTo(sx - 3.5, sy - 7); ctx.quadraticCurveTo(sx, sy - 18 * fl, sx + 3.5, sy - 7); ctx.fill();
    ctx.fillStyle = '#fff098'; ctx.beginPath(); ctx.moveTo(sx - 1.8, sy - 7); ctx.quadraticCurveTo(sx, sy - 13 * fl, sx + 1.8, sy - 7); ctx.fill();
  }
}

function drawWings(D) {
  const F = D.flight;
  if (!F || F.wingOpen <= 0.02) return;
  let anchor = D.segs[D.leader];
  for (let k = 2; k <= 5; k++) {
    const s = D.segs[D.leader + k];
    if (s && s.alive) { anchor = s; break; }
  }
  if (!anchor || !anchor.alive) return;
  const sx = anchor.x + SKX * anchor.y, sy = SKY * anchor.y - (anchor.z || 0) - 14;
  if (!inView(sx, sy, 130)) return;
  const open = F.wingOpen, flap = Math.sin(F.flapPhase) * 0.42;

  ctx.save(); ctx.translate(sx, sy); ctx.rotate(D.ang);
  for (const sgn of [-1, 1]) {
    ctx.save(); ctx.scale(1, sgn);
    const span = (76 + 16 * Math.sin(F.flapPhase)) * open;
    const sweep = (-28 + flap * 32) * open;
    const tipY = span * (0.95 - Math.abs(flap) * 0.25);
    ctx.fillStyle = (D.theme && D.theme.wing) || '#cc2214'; ctx.strokeStyle = '#3a0608'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 6);
    ctx.quadraticCurveTo(22 * open, tipY * 0.45, sweep + 14 * open, tipY);
    ctx.quadraticCurveTo(sweep - 4 * open, tipY * 0.72, sweep - 26 * open, tipY * 0.76);
    ctx.quadraticCurveTo(sweep - 28 * open, tipY * 0.45, -24 * open, tipY * 0.36);
    ctx.quadraticCurveTo(-14 * open, 12, -16, 4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(6, 5); ctx.lineTo(sweep + 14 * open, tipY);
    ctx.moveTo(0, 5); ctx.lineTo(sweep - 24 * open, tipY * 0.74);
    ctx.moveTo(-8, 5); ctx.lineTo(-22 * open, tipY * 0.35);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawSegment(sg, D) {
  const z = sg.z || 0;
  const sx = sg.x + SKX * sg.y, sy = SKY * sg.y, r = sg.dr;
  if (!inView(sx, sy - z * 0.5, r + 42 + z)) return;
  const hFrac = clamp(z / 120, 0, 1);
  drawShadow(sx, sy, r * (0.96 - hFrac * 0.42), r * (0.46 - hFrac * 0.2), 0.32 - hFrac * 0.16);

  const cy = sy - z - r * 0.62;
  const pal = (D && D.paletteIdx) || 0;
  const img = (sg.i % 2 === 1 && r > 13) ? SPR.segSpinePal[pal][sg.col] : SPR.segPal[pal][sg.col];
  const sc = r / 28;
  ctx.drawImage(img, sx - 38 * sc, cy - 46 * sc, 76 * sc, 84 * sc);

  if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, sg.flash * 8)})`; ell(sx, cy, r, r * 0.9); ctx.fill(); }
  if (sg.burnT > 0) { ctx.fillStyle = 'rgba(255,125,20,0.34)'; ell(sx, cy, r, r * 0.9); ctx.fill(); }
  if (sg.hp < sg.max) hpBar(sx, cy - r * 0.96 - 6, 24, sg.hp / sg.max, sg.hp / sg.max > 0.35 ? '#6bff6b' : '#ff6a4a');
}

function drawHead(sg, D) {
  const z = sg.z || 0;
  const sx = sg.x + SKX * sg.y, sy = SKY * sg.y;
  if (!inView(sx, sy - z * 0.5, 75 + z)) return;
  const hFrac = clamp(z / 120, 0, 1);
  drawShadow(sx, sy, 32 * (1 - hFrac * 0.4), 15 * (1 - hFrac * 0.4), 0.36 - hFrac * 0.18);

  const cy = sy - z - 18;
  ctx.save(); ctx.translate(sx, cy);
  const a = D.ang; ctx.rotate(a); if (Math.cos(a) < 0) ctx.scale(1, -1);
  ctx.scale(1.04, 0.94);
  const roar = (D.roarT > 0 || D.chargeT > 0) ? Math.sin(G.time * 42) * 1.4 : 0; ctx.translate(roar, 0);

  const th = D.theme || LEVEL_THEMES[0];
  const red = th.headMain, dk = th.headDark, hi = th.headHi;
  const clawOff = D.flight.mode !== 'ground' ? -5 : 10;
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#ffc61a'; ctx.strokeStyle = '#7a4500'; ctx.lineWidth = 1;
    ell(clawOff, sgn * 24, 10.5, 5.5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff6d8';
    for (let t = -1; t <= 1; t++) {
      ctx.beginPath(); ctx.moveTo(clawOff + 7, sgn * 24 + t * 3.5 - 1.6);
      ctx.lineTo(clawOff + 15, sgn * 24 + t * 4.5);
      ctx.lineTo(clawOff + 7, sgn * 24 + t * 3.5 + 1.6); ctx.fill();
    }
  }
  ctx.fillStyle = '#f5dfb0'; ctx.strokeStyle = '#6e4e1c'; ctx.lineWidth = 1.2;
  for (const sgn of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(-3, sgn * 13); ctx.quadraticCurveTo(-18, sgn * 26, -30, sgn * 33);
    ctx.quadraticCurveTo(-14, sgn * 22, 3, sgn * 20); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffd23a';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-14 - i * 6, -4.5); ctx.lineTo(-23 - i * 6, 0); ctx.lineTo(-14 - i * 6, 4.5); ctx.fill(); }

  ctx.fillStyle = dk; ell(0, 1.5, 28.5, 22.5); ctx.fill();
  ctx.fillStyle = red; ell(0, 0, 27.5, 21.5); ctx.fill();
  ctx.fillStyle = hi; ell(-4, -7, 16, 8); ctx.fill();
  ctx.fillStyle = th.snout; ell(20, 0, 16, 12.5); ctx.fill();
  ctx.strokeStyle = dk; ctx.lineWidth = 1.3; ell(20, 0, 16, 12.5); ctx.stroke();

  if (D.chargeT > 0 || D.roarT > 0 || D.flight.mode === 'dive') {
    ctx.fillStyle = `rgba(255,215,65,${0.55 + 0.45 * Math.sin(G.time * 25)})`;
    ell(26, 0, 10, 6.5); ctx.fill();
  }
  ctx.strokeStyle = dk; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(10, 0); ctx.quadraticCurveTo(24, 3, 34, 0); ctx.stroke();
  ctx.fillStyle = '#fff';
  for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(25, sgn * 1.5); ctx.lineTo(28, sgn * 8.5); ctx.lineTo(31, sgn * 1.5); ctx.fill(); }
  ctx.fillStyle = dk; for (const sgn of [-1, 1]) { ell(30, sgn * 5.5, 2, 1.5); ctx.fill(); }
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#fff59c'; ell(5, sgn * 11, 6, 5.2); ctx.fill();
    ctx.fillStyle = '#ff9d00'; ell(5.5, sgn * 11, 4.4, 3.8); ctx.fill();
    ctx.fillStyle = '#120300'; ell(7, sgn * 11, 2.0, 3.6); ctx.fill();
    ctx.strokeStyle = dk; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(-2, sgn * 18.5); ctx.lineTo(12, sgn * 7); ctx.stroke();
  }
  if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, sg.flash * 8)})`; ell(0, 0, 28, 22); ctx.fill(); }
  ctx.restore();

  if (D.flight.mode === 'recover') {
    ctx.fillStyle = '#ffe566';
    for (let k = 0; k < 3; k++) {
      const sa = G.time * 5 + (k * TAU) / 3;
      ctx.fillRect(sx + Math.cos(sa) * 20 - 3, cy - 28 + Math.sin(sa) * 7 - 3, 6, 6);
    }
  }
  hpBar(sx, cy - 36, 44, sg.hp / sg.max, '#ff5a3a');
}

function drawDiveTelegraph(D) {
  const F = D.flight;
  if (!F || (F.mode !== 'telegraph' && F.mode !== 'dive')) return;
  const sx = F.tx + SKX * F.ty, sy = SKY * F.ty;
  if (!inView(sx, sy, 90)) return;
  const p = F.mode === 'telegraph' ? clamp(F.t / F.dur, 0, 1) : 1;
  const rx = 74, ry = 74 * SKY;

  ctx.fillStyle = `rgba(255, 42, 18, ${0.14 + p * 0.24})`; ell(sx, sy, rx, ry); ctx.fill();
  ctx.fillStyle = `rgba(255, 110, 25, ${0.22 + p * 0.3})`; ell(sx, sy, rx * p, ry * p); ctx.fill();
  ctx.strokeStyle = F.mode === 'dive' ? '#fff3a8' : `rgba(255, 70, 30, ${0.7 + 0.3 * Math.sin(G.time * 22)})`;
  ctx.lineWidth = 3; ell(sx, sy, rx, ry); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,225,130,0.7)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(sx - 16, sy); ctx.lineTo(sx + 16, sy); ctx.moveTo(sx, sy - 9); ctx.lineTo(sx, sy + 9); ctx.stroke();
}

function drawHazards() {
  for (const h of G.hazards) {
    const sx = h.x + SKX * h.y, sy = SKY * h.y;
    if (!inView(sx, sy, h.r + 12)) continue;
    const rx = h.r, ry = h.r * SKY;
    if (h.warn > 0) {
      const p = 1 - h.warn / 0.72;
      ctx.fillStyle = `rgba(255, 120, 20, ${0.18 + p * 0.2})`; ell(sx, sy, rx, ry); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 200, 60, 0.8)'; ctx.lineWidth = 2; ell(sx, sy, rx * p, ry * p); ctx.stroke();
    } else {
      ctx.globalAlpha = clamp(h.life / 0.8, 0, 1);
      ctx.drawImage(SPR.glowFire, sx - rx, sy - ry, rx * 2, ry * 2);
      ctx.globalAlpha = 1;
    }
  }
}

function drawChest(c) {
  const sx = c.x + SKX * c.y, sy = SKY * c.y;
  if (!inView(sx, sy, 65)) return;
  const age = G.time - c.born, sc = age < 0.4 ? 0.3 + 0.7 * Math.min(1, age / 0.4) * (1 + 0.25 * Math.sin(age * 8)) : 1;
  drawShadow(sx, sy, 25, 11, 0.36);
  const gl = 0.42 + 0.22 * Math.sin(G.time * 3.5 + c.phase);
  ctx.globalAlpha = gl;
  ctx.drawImage(SPR.glowGold, sx - 44, sy - 58, 88, 88);
  ctx.globalAlpha = 1;

  if (sc === 1) {
    ctx.drawImage(SPR.chest, sx - 36, sy - 62);
  } else {
    ctx.drawImage(SPR.chest, sx - 36 * sc, sy - 62 * sc, 72 * sc, 68 * sc);
  }
  if (c.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.82, c.flash * 8)})`; ctx.fillRect(sx - 22, sy - 40, 44, 40); }

  const a = G.time * 2.4 + c.phase;
  ctx.fillStyle = '#fff5b8';
  ctx.fillRect(sx + Math.cos(a) * 24 - 1.2, sy - 18 + Math.sin(a * 1.3) * 10 - 1.2, 2.5, 2.5);
  ctx.fillRect(sx - Math.cos(a) * 24 - 1.2, sy - 18 - Math.sin(a * 1.3) * 10 - 1.2, 2.5, 2.5);
  if (c.hp < c.max) hpBar(sx, sy - 49, 36, c.hp / c.max, '#ffd23a');
}

function drawPlayer(P) {
  const sx = P.x + SKX * P.y, sy = SKY * P.y;
  const st = G.stats;

  for (const af of P.afterimages) {
    const ax = af.x + SKX * af.y, ay = SKY * af.y;
    ctx.globalAlpha = (af.life / af.max) * 0.42;
    ctx.fillStyle = '#5ee8ff';
    ctx.fillRect(ax - 7, ay - 34, 14, 26);
  }
  ctx.globalAlpha = 1;

  const dashFrac = P.dashCd <= 0 ? 1 : 1 - P.dashCd / DASH_CD;
  ctx.strokeStyle = dashFrac >= 1 ? 'rgba(110,240,255,0.58)' : 'rgba(110,200,255,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(sx, sy + 1, 14, 7.5, 0, -PI / 2, -PI / 2 + TAU * dashFrac); ctx.stroke();

  drawShadow(sx, sy, 10.5, 5.2, 0.36);
  if (P.invul > 0 && Math.floor(G.time * 14) % 2 === 0 && P.hurtT > 0) ctx.globalAlpha = 0.4;

  const ax0 = Math.cos(P.aim) + SKX * Math.sin(P.aim), ay0 = SKY * Math.sin(P.aim), al = hyp(ax0, ay0) || 1, ax = ax0 / al, ay = ay0 / al;
  const bob = P.moving ? Math.abs(Math.sin(P.walk)) * 2.0 : Math.sin(G.time * 3.2) * 0.6;
  const recoil = P.muzzle > 0 ? 2.5 : 0;

  ctx.strokeStyle = '#1854b8'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  const lw = P.moving ? Math.sin(P.walk) * 4.5 : 0;
  ctx.beginPath();
  ctx.moveTo(sx - 3, sy - 8); ctx.lineTo(sx - 3 + lw, sy - 0.5);
  ctx.moveTo(sx + 3, sy - 8); ctx.lineTo(sx + 3 - lw, sy - 0.5);
  ctx.stroke();

  const gunBehind = ay < -0.2;
  const drawGun = () => {
    const gy = sy - 15 - bob, gx0 = sx - ax * recoil, gy0 = gy - ay * recoil;
    const len = 16 + Math.min(6, (st.pierce + st.damage / 20));
    const barrelCol = st.chainLightning > 0 ? '#7ae8ff' : st.burnDps > 0 ? '#ff9632' : st.slowPct > 0 ? '#a8f0ff' : '#a8b0c4';
    ctx.strokeStyle = '#23242e'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(gx0 + ax * 2, gy0 + ay * 2); ctx.lineTo(gx0 + ax * (len - 2), gy0 + ay * (len - 2)); ctx.stroke();
    ctx.strokeStyle = barrelCol; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(gx0 + ax * 9, gy0 + ay * 9); ctx.lineTo(gx0 + ax * (len + 2), gy0 + ay * (len + 2)); ctx.stroke();
    ctx.fillStyle = '#5bb8ff'; ctx.beginPath(); ctx.arc(gx0 + ax * 5, gy0 + ay * 5, 3.2, 0, TAU); ctx.fill();
    if (P.muzzle > 0) {
      ctx.drawImage(SPR.glowBullet, gx0 + ax * (len + 4) - 12, gy0 + ay * (len + 4) - 12, 24, 24);
    }
  };
  if (gunBehind) drawGun();

  ctx.drawImage(SPR.pBody, sx - 14, sy - 30 - bob);
  ctx.drawImage(SPR.pHead, sx - 15, sy - 41.5 - bob);
  ctx.fillStyle = '#fff'; for (const e of [-3.4, 3.4]) { ctx.beginPath(); ctx.arc(sx + e + ax * 2.2, sy - 26.5 - bob + ay * 1.5, 2.5, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#0e1726'; for (const e of [-3.4, 3.4]) { ctx.beginPath(); ctx.arc(sx + e + ax * 3, sy - 26.5 - bob + ay * 2, 1.35, 0, TAU); ctx.fill(); }
  if (!gunBehind) drawGun();
  ctx.globalAlpha = 1;

  if (P.furyT > 0) {
    ctx.strokeStyle = '#ffe34d'; ctx.lineWidth = 2.4; ell(sx, sy - 15, 20, 24); ctx.stroke();
  }
  if (P.adrenalineT > 0) {
    ctx.strokeStyle = 'rgba(120,248,255,0.65)'; ctx.lineWidth = 2; ell(sx, sy - 15, 16, 20); ctx.stroke();
  }
  if (P.shield > 0.5) {
    ctx.strokeStyle = `rgba(130,225,255,${0.4 + 0.4 * (P.shield / Math.max(1, st.shieldMax))})`; ctx.lineWidth = 2.2;
    ell(sx, sy - 16, 18, 22); ctx.stroke(); ctx.fillStyle = 'rgba(110,200,255,0.14)'; ctx.fill();
  }
  for (let k = 0; k < st.orbitals; k++) {
    const a = P.orbA + (k * TAU) / st.orbitals, ox = P.x + Math.cos(a) * 44, oy = P.y + Math.sin(a) * 44;
    const osx = ox + SKX * oy, osy = SKY * oy - 13;
    ctx.save(); ctx.translate(osx, osy); ctx.rotate(P.orbA * 3.4);
    ctx.fillStyle = '#e8fbff'; ctx.strokeStyle = '#38b6ff'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(0, -4.5); ctx.lineTo(10, 0); ctx.lineTo(0, 4.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

function drawPickups() {
  if (!G.pickups.length) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '18px system-ui,sans-serif';
  for (const pk of G.pickups) {
    const it = ITEMS[pk.id]; if (!it) continue;
    const sx = pk.x + SKX * pk.y, sy = SKY * pk.y;
    if (!inView(sx, sy, 40)) continue;
    const bob = Math.sin(G.time * 4.5 + pk.phase) * 4;
    drawShadow(sx, sy, 12, 5.5, 0.34);
    const gl = SPR[it.glow] || SPR.glowGold;
    ctx.drawImage(gl, sx - 26, sy - 16 + bob - 26, 52, 52);
    ctx.fillStyle = 'rgba(18,8,5,0.82)'; ctx.strokeStyle = it.col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, sy - 15 + bob, 13, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillText(it.emoji, sx, sy - 14.5 + bob);
  }
  ctx.textBaseline = 'alphabetic';
}

function drawWorld() {
  const R = G.R, D = G.dragon, P = G.player;

  // viewport-cropped map blit (only draws visible slice of the huge pre-rendered map!)
  const mx0 = clamp(viewL + PADX - 4, 0, R.w);
  const my0 = clamp(viewT + PADY - 4, 0, R.h);
  const mx1 = clamp(viewR + PADX + 4, 0, R.w);
  const my1 = clamp(viewB + PADY + 4, 0, R.h);
  const mw = mx1 - mx0, mh = my1 - my0;
  if (mw > 1 && mh > 1) {
    ctx.drawImage(R.canvas, mx0 * MAP_K, my0 * MAP_K, mw * MAP_K, mh * MAP_K, mx0 - PADX, my0 - PADY, mw, mh);
  }

  drawBraziers(G.M);
  drawHazards();
  drawDiveTelegraph(D);
  drawPickups();

  // ground shockwave rings
  for (const r of G.rings) {
    const sx = r.x + SKX * r.y, sy = SKY * r.y;
    if (!inView(sx, sy, r.max + 10)) continue;
    const t = 1 - r.life / r.maxLife, rad = lerp(r.r, r.max, t);
    ctx.strokeStyle = `rgba(${r.col},${1 - t})`; ctx.lineWidth = 3 * (1 - t) + 1; ell(sx, sy - 5, rad, rad * SKY); ctx.stroke();
  }

  // depth-sorted visible entities
  const items = [];
  for (const c of G.chests) {
    const sx = c.x + SKX * c.y, sy = SKY * c.y;
    if (inView(sx, sy, 70)) items.push([c.y, 0, c]);
  }
  for (const s of D.segs) {
    if (!s.alive) continue;
    const sx = s.x + SKX * s.y, sy = SKY * s.y - (s.z || 0) * 0.5;
    if (inView(sx, sy, 85 + (s.z || 0))) items.push([s.y + (s.z || 0) * 6 - s.i * 0.01, s.i === D.leader ? 2 : 1, s]);
  }
  if (P && !P.dead) items.push([P.y, 3, P]);
  items.sort((a, b) => a[0] - b[0]);

  let wingsDrawn = false;
  const wingZ = D.flight.wingOpen > 0.02;
  for (const it of items) {
    if (wingZ && !wingsDrawn && (it[1] === 1 || it[1] === 2) && (it[2].z || 0) > 8) {
      drawWings(D); wingsDrawn = true;
    }
    if (it[1] === 0) drawChest(it[2]);
    else if (it[1] === 1) drawSegment(it[2], D);
    else if (it[1] === 2) drawHead(it[2], D);
    else drawPlayer(it[2]);
  }
  if (wingZ && !wingsDrawn) drawWings(D);

  // player bullets (1 single path per bullet + pre-rendered glow sprite, zero lighter state switch!)
  ctx.lineCap = 'round';
  for (const b of G.bullets) {
    const bx = b.x + SKX * b.y, by = SKY * b.y - b.z;
    if (!inView(bx, by, 40)) continue;
    const n = b.trail.length;
    if (n >= 6) {
      ctx.strokeStyle = b.crit ? 'rgba(255,220,60,0.72)' : 'rgba(255,240,175,0.62)';
      ctx.lineWidth = b.r * 1.15;
      ctx.beginPath();
      ctx.moveTo(b.trail[0] + SKX * b.trail[1], SKY * b.trail[1] - b.trail[2]);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    const gs = (b.r + 5) * 2.1;
    ctx.drawImage(b.crit ? SPR.glowCrit : SPR.glowBullet, bx - gs / 2, by - gs / 2, gs, gs);
  }

  // dragon fireballs
  for (const f of G.fireballs) {
    const fx = f.x + SKX * f.y, fy = SKY * f.y - 15;
    if (!inView(fx, fy, 40)) continue;
    if (f.trail.length >= 4) {
      ctx.strokeStyle = 'rgba(255,95,20,0.7)'; ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(f.trail[0] + SKX * f.trail[1], SKY * f.trail[1] - 15);
      ctx.lineTo(fx, fy); ctx.stroke();
    }
    const gs = (f.r + 7) * 2.2;
    ctx.drawImage(SPR.glowFire, fx - gs / 2, fy - gs / 2, gs, gs);
  }

  // chain lightning
  for (const a of G.arcs) {
    const x1 = a.x1 + SKX * a.y1, y1 = SKY * a.y1 - 14 - (a.z1 || 0);
    const x2 = a.x2 + SKX * a.y2, y2 = SKY * a.y2 - 14 - (a.z2 || 0);
    const al = a.life / 0.22;
    ctx.strokeStyle = `rgba(170,240,255,${al})`; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(x1, y1);
    for (let i = 1; i < 5; i++) { const t = i / 5; ctx.lineTo(lerp(x1, x2, t) + (Math.random() - 0.5) * 12, lerp(y1, y2, t) + (Math.random() - 0.5) * 12); }
    ctx.lineTo(x2, y2); ctx.stroke();
  }

  // particles (fast culled fillRect)
  for (const p of G.parts) {
    const sx = p.x + SKX * p.y, sy = SKY * p.y - p.z;
    if (!inView(sx, sy, 12)) continue;
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.col;
    ctx.fillRect(sx - p.size / 2, sy - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // floating texts (zero save/restore overhead!)
  if (G.texts.length) {
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(32,6,0,0.86)';
    let lastSz = -1;
    for (const t of G.texts) {
      const prog = 1 - t.life / t.max;
      const sx = t.x + SKX * t.y, sy = SKY * t.y - 24 - prog * 26;
      if (!inView(sx, sy, 45)) continue;
      if (t.size !== lastSz) { lastSz = t.size; ctx.font = `900 ${t.size}px system-ui,sans-serif`; }
      ctx.globalAlpha = clamp(t.life / t.max * 1.6, 0, 1);
      ctx.strokeText(t.txt, sx, sy);
      ctx.fillStyle = t.col; ctx.fillText(t.txt, sx, sy);
    }
    ctx.globalAlpha = 1;
  }
}

function drawOverlay() {
  if (G.state === 'title') return;
  const D = G.dragon, P = G.player;
  const toScr = (x, y) => ({ x: (x + SKX * y - G.cam.x) * zoom + cw / 2, y: (SKY * y - G.cam.y) * zoom + ch / 2 });
  const arrow = (x, y, col) => {
    const p = toScr(x, y), m = 34;
    if (p.x > m && p.x < cw - m && p.y > m + 20 && p.y < ch - m) return;
    const cx = cw / 2, cy = ch / 2, dx = p.x - cx, dy = p.y - cy;
    const k = Math.min((cw / 2 - m) / (Math.abs(dx) || 1), (ch / 2 - m) / (Math.abs(dy) || 1));
    const ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
    ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  };
  if (G.state === 'playing' || G.state === 'upgrade') {
    const h = D.segs[D.leader]; if (h && h.alive) arrow(h.x, h.y, D.flight.mode !== 'ground' ? '#ff9d2a' : '#ff3a22');
    let bc = null, bd = 1e9; for (const c of G.chests) { const d = hyp(c.x - P.x, c.y - P.y); if (d < bd) { bd = d; bc = c; } }
    if (bc) arrow(bc.x, bc.y, '#ffd23a');
  }
  const mm = G.R.mini, mw = Math.min(170, cw * 0.26), sc = mw / mm.width, mh = mm.height * sc;
  const mx = cw - mw - 12, my = 56;
  ctx.globalAlpha = 0.92; ctx.drawImage(mm, mx, my, mw, mh); ctx.globalAlpha = 1;
  const mp = (x, y) => [mx + ((x - MARGIN) / T) * 3 * sc, my + ((y - MARGIN) / T) * 3 * sc];
  ctx.fillStyle = '#ffd23a';
  for (const c of G.chests) { const [x, y] = mp(c.x, c.y); ctx.fillRect(x - 1.5, y - 1.5, 3.5, 3.5); }
  ctx.fillStyle = '#6bff95';
  for (const pk of G.pickups) { const [x, y] = mp(pk.x, pk.y); ctx.fillRect(x - 1.5, y - 1.5, 3, 3); }
  for (const s of D.segs) if (s.alive) {
    const [x, y] = mp(s.x, s.y);
    ctx.fillStyle = s.i === D.leader ? (D.flight.mode !== 'ground' ? '#fff066' : '#ff2a10') : '#ff6a3a';
    const z = s.i === D.leader ? 4.8 : 2.5; ctx.fillRect(x - z / 2, y - z / 2, z, z);
  }
  { const [x, y] = mp(P.x, P.y); ctx.fillStyle = '#6fd0ff'; ctx.fillRect(x - 3, y - 3, 6, 6); }

  if (input.joy) {
    const j = input.joy;
    ctx.globalAlpha = 0.42; ctx.fillStyle = '#140602'; ctx.beginPath(); ctx.arc(j.bx, j.by, 56, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,120,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.globalAlpha = 0.85; ctx.fillStyle = '#ffdf9a'; ctx.beginPath(); ctx.arc(j.bx + j.vx * 40, j.by + j.vy * 40, 24, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  }
}

let lastFlashStr = '0';
function render() {
  const k = dpr * zoom;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawBackground();
  if (!G.M) return;
  const sh = G.shake, ox = sh > 0.1 ? (Math.random() - 0.5) * sh * 1.6 : 0, oy = sh > 0.1 ? (Math.random() - 0.5) * sh * 1.6 : 0;
  const camX = G.cam.x + ox, camY = G.cam.y + oy;
  const halfW = cw / (2 * zoom), halfH = ch / (2 * zoom);
  viewL = camX - halfW; viewR = camX + halfW; viewT = camY - halfH; viewB = camY + halfH;
  ctx.setTransform(k, 0, 0, k, (dpr * cw) / 2 - camX * k, (dpr * ch) / 2 - camY * k);
  drawWorld();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawOverlay();
  const fl = $('flash');
  const fs = G.flash > 0.01 ? String(Math.round(Math.min(1, G.flash) * 50) / 50) : '0';
  if (fs !== lastFlashStr) {
    lastFlashStr = fs;
    fl.style.display = fs === '0' ? 'none' : 'block';
    fl.style.opacity = fs;
  }
}

// ============================================================ input wiring
function bindInput() {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    input.keys[k] = true;
    if (k === ' ' || k === 'shift') triggerDash();
    if (k === 'q') usePotion();
    if (k === 'e') useActiveItem();
    if (k === 'm') toggleMute();
    if (k === 'p' || k === 'escape') togglePause();
    if (G.state === 'upgrade' && (k === '1' || k === '2')) pickUpgrade(+k - 1);
    if (k === 'enter') {
      if (G.state === 'title' || G.state === 'over') startGame();
      else if (G.state === 'win') nextLevel();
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
  const nb = $('nextbtn'); if (nb) nb.addEventListener('click', nextLevel);
  $('resumebtn').addEventListener('click', togglePause);
  $('pausebtn').addEventListener('click', togglePause);
  $('mutebtn').addEventListener('click', toggleMute);
  const bindAct = (id, fn) => {
    const el = $(id); if (!el) return;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); initAudio(); fn(); });
    el.addEventListener('click', (e) => { e.stopPropagation(); initAudio(); fn(); });
  };
  bindAct('dashbtn', triggerDash);
  bindAct('potionbtn', usePotion);
  bindAct('itembtn', useActiveItem);
  const bn = $('diff-normal'), bh = $('diff-hard');
  if (bn) bn.addEventListener('click', () => setDifficulty('normal'));
  if (bh) bh.addEventListener('click', () => setDifficulty('hard'));
}

// ============================================================ main loop
let lastT = 0, errShown = false, avgFrameMs = 16, slowFrames = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const rawMs = lastT ? (t - lastT) : 16;
  const dt = Math.min(0.05, Math.max(0, rawMs / 1000)); lastT = t;
  if (rawMs < 200) {
    avgFrameMs = avgFrameMs * 0.92 + rawMs * 0.08;
    if (maxDpr > 1 && avgFrameMs > 26 && ++slowFrames > 24) { maxDpr = 1; resize(); }
  }
  try { update(dt); render(); }
  catch (e) { if (!errShown) { errShown = true; console.error(e); } }
}
resize();
bindInput();
// build an immediate live world backdrop for the title screen
newGame(true);
G.state = 'title';
setPlayingClass(false);
$('banner').classList.remove('on');
requestAnimationFrame(frame);
})();
