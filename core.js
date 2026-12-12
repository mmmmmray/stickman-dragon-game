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
  // Levels 1-3 match classic curve; Level 4+ scales exponentially so stacked builds still face a real boss!
  const hpMult = n <= 3
    ? (1 + k * 0.62 + Math.max(0, k - 1) * 0.18)
    : (2.42 * Math.pow(1.62, n - 3));
  return {
    level: n,
    name: n <= 3 ? theme.name : `ABYSSAL WYRM ${n}`,
    paletteIdx: k % LEVEL_THEMES.length,
    theme,
    segs: Math.min(84, 49 + k * 7),
    hpMult,
    speedMult: Math.min(1.62, 1 + k * 0.11),
    dmgMult: 1 + k * 0.2,
    flightUnlock: Math.min(0.88, 0.72 + k * 0.05),
    flightCdMult: Math.max(0.5, 1 - k * 0.11),
    fireballCdMult: Math.max(0.45, 1 - k * 0.12),
    fireballCount: Math.min(5, 1 + Math.floor(k * 0.85)),
    frenzyFireballs: Math.min(7, 3 + k),
    doubleDive: n >= 3,
    extraDives: n >= 6 ? 2 : (n >= 3 ? 1 : 0),
    scorchAlways: n >= 2,
    colsBonus: Math.min(3, k),
    rowsBonus: Math.min(2, Math.floor(k / 2)),
    // Shifting / Collapsing Lava Bridges ramp up from Level 2 through Level 7+
    bridgeFrac: n < 2 ? 0 : Math.min(0.6, 0.18 + (n - 2) * 0.1),
    bridgeSlideFrac: n < 3 ? 0 : Math.min(0.48, 0.28 + (n - 3) * 0.07),
    bridgeCycle: Math.max(4.8, 8.6 - (n - 2) * 0.72),
    bridgeWarn: Math.max(1.1, 2.0 - (n - 2) * 0.18),
    bridgeDown: Math.min(3.6, 2.7 + (n - 2) * 0.18),
  };
}

// ============================================================ extensible active items & key puzzle registry
const KEY_COLORS = {
  ruby: { id: 'ruby', name: 'Ruby', col: '#ff445c', dark: '#7a0b1a', hi: '#ff9ca8', glow: 'glowRuby' },
  cobalt: { id: 'cobalt', name: 'Cobalt', col: '#3cb8ff', dark: '#0b427a', hi: '#a8e4ff', glow: 'glowCyan' },
  emerald: { id: 'emerald', name: 'Emerald', col: '#42f584', dark: '#0b6b32', hi: '#b5ffd0', glow: 'glowGreen' },
};
const KEY_COLOR_IDS = ['ruby', 'cobalt', 'emerald'];
const ITEMS = {
  potion: { id: 'potion', name: 'Health Potion', emoji: '🧪', slot: 'potion', max: 3, col: '#5eff8c', glow: 'glowGreen', desc: 'Heal +45 HP' },
  bomb: { id: 'bomb', name: 'Magma Bomb', emoji: '💣', slot: 'tactical', max: 2, col: '#ff9632', glow: 'glowOrange', desc: 'AoE blast + clear fireballs' },
  frost_nova: { id: 'frost_nova', name: 'Frost Nova', emoji: '❄️', slot: 'tactical', max: 2, col: '#7ae8ff', glow: 'glowCyan', desc: 'Freeze dragon & cancel dives' },
  fury_elixir: { id: 'fury_elixir', name: 'Fury Elixir', emoji: '⚡', slot: 'tactical', max: 2, col: '#ffe34d', glow: 'glowGold', desc: '5s +55% fire rate & +40% dmg' },
  key_ruby: { id: 'key_ruby', name: 'Ruby Key', emoji: '🔑', slot: 'key', keyColor: 'ruby', col: '#ff445c', glow: 'glowRuby', desc: 'Unlocks Ruby Metal Vault (2× Relic!)' },
  key_cobalt: { id: 'key_cobalt', name: 'Cobalt Key', emoji: '🔑', slot: 'key', keyColor: 'cobalt', col: '#3cb8ff', glow: 'glowCyan', desc: 'Unlocks Cobalt Metal Vault (2× Relic!)' },
  key_emerald: { id: 'key_emerald', name: 'Emerald Key', emoji: '🔑', slot: 'key', keyColor: 'emerald', col: '#42f584', glow: 'glowGreen', desc: 'Unlocks Emerald Metal Vault (2× Relic!)' },
  fp_orb: { id: 'fp_orb', name: 'Eagle Eye Orb', emoji: '👁️', slot: 'view', minLvl: 1, col: '#d58cff', glow: 'glowPurple', desc: 'Toggle 3D First-Person View!' },
  chrono_orb: { id: 'chrono_orb', name: 'Chrono Prism', emoji: '⏳', slot: 'anomaly', minLvl: 1, col: '#60d8ff', glow: 'glowCyan', desc: '10s Bullet-Time (25% world speed!)' },
  clone_orb: { id: 'clone_orb', name: 'Shadow Clone', emoji: '👥', slot: 'anomaly', minLvl: 2, col: '#5ee8ff', glow: 'glowCyan', desc: '10s decoy clone baits the dragon!' },
  titan_orb: { id: 'titan_orb', name: 'Colossus Core', emoji: '🦖', slot: 'anomaly', minLvl: 2, col: '#ffaa38', glow: 'glowOrange', desc: '11s 3× Titan: stomp chests & bash dragon!' },
  grapple_orb: { id: 'grapple_orb', name: 'Lava Grapple', emoji: '🪝', slot: 'anomaly', minLvl: 3, col: '#7cf4ff', glow: 'glowCyan', desc: '14s Dash zips 280px across lava chasms!' },
  drone_orb: { id: 'drone_orb', name: 'Orbital Drone', emoji: '🛰️', slot: 'anomaly', minLvl: 4, col: '#5effb8', glow: 'glowGreen', desc: 'Satellite view: drop 3 Orbital Laser Strikes!' },
  mirror_orb: { id: 'mirror_orb', name: 'Mirror Rift', emoji: '🪞', slot: 'anomaly', minLvl: 4, col: '#d58cff', glow: 'glowPurple', desc: '12s flipped dimension + 2× damage!' },
  rider_orb: { id: 'rider_orb', name: 'Wyrm Saddle', emoji: '🐉', slot: 'anomaly', minLvl: 5, col: '#ff6a46', glow: 'glowRuby', desc: '11s ride the dragon & blast scales point-blank!' },
  swap_orb: { id: 'swap_orb', name: 'Soul-Swap Relic', emoji: '🔥', slot: 'anomaly', minLvl: 6, col: '#ffe04d', glow: 'glowGold', desc: '11s BE THE DRAGON & roast ⛩️ Shrines for relics!' },
};
const TACTICAL_IDS = ['bomb', 'frost_nova', 'fury_elixir'];
const ANOMALY_ORB_IDS = ['chrono_orb', 'clone_orb', 'titan_orb', 'grapple_orb', 'drone_orb', 'mirror_orb', 'rider_orb', 'swap_orb'];
function unlockedAnomalies(lvl) {
  const n = Math.max(1, lvl | 0);
  return ANOMALY_ORB_IDS.filter((id) => (ITEMS[id].minLvl || 1) <= n);
}
function signatureOrbForLevel(lvl) {
  const map = { 1: 'chrono_orb', 2: 'titan_orb', 3: 'grapple_orb', 4: 'drone_orb', 5: 'rider_orb' };
  return map[lvl] || 'swap_orb';
}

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
let AC = null, muted = false, lastSfx = {}, noiseBuf = null;
function initAudio() {
  try {
    if (!AC) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (C) {
        AC = new C();
        const n = Math.floor(AC.sampleRate * 0.38);
        noiseBuf = AC.createBuffer(1, n, AC.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      }
    }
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
    const sv = typeof SETTINGS !== 'undefined' ? SETTINGS.sfxVolume : 1;
    if (sv <= 0.001) return;
    g.gain.setValueAtTime((vol || 0.05) * sv, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(AC.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  } catch (e) { /* ignore */ }
}
function noise(dur, vol, delay) {
  if (muted || !AC || !noiseBuf) return;
  try {
    const sv = typeof SETTINGS !== 'undefined' ? SETTINGS.sfxVolume : 1;
    if (sv <= 0.001) return;
    const t0 = AC.currentTime + (delay || 0);
    const s = AC.createBufferSource(), g = AC.createGain();
    s.buffer = noiseBuf;
    g.gain.setValueAtTime((vol || 0.08) * sv, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(dur, 0.36));
    s.connect(g); g.connect(AC.destination);
    s.start(t0); s.stop(t0 + Math.min(dur, 0.36) + 0.02);
  } catch (e) { /* ignore */ }
}
function sfx(name) {
  if (muted || !AC) return;
  const now = performance.now();
  const minGap = { shoot: 75, hit: 55, kill: 70, hurt: 150, flap: 220, clang: 140, zap: 90, boom: 120, bridge: 280, fireball: 150 }[name] || 0;
  if (minGap && lastSfx[name] && now - lastSfx[name] < minGap) return;
  lastSfx[name] = now;
  switch (name) {
    case 'shoot': tone(740, 0.065, 'square', 0.022, 340); break;
    case 'hit': tone(250, 0.05, 'triangle', 0.048, 120); break;
    case 'kill': noise(0.18, 0.09); tone(170, 0.2, 'sawtooth', 0.06, 48); break;
    case 'chest': tone(520, 0.1, 'triangle', 0.07); tone(780, 0.12, 'triangle', 0.07, null, 0.08); tone(1040, 0.22, 'triangle', 0.075, null, 0.16); break;
    case 'clang': tone(1280, 0.08, 'triangle', 0.06, 940); tone(1860, 0.09, 'sine', 0.04, 1420, 0.02); break;
    case 'unlock': [440, 554, 659, 880, 1108].forEach((f, i) => tone(f, 0.16, 'triangle', 0.075, null, i * 0.06)); break;
    case 'fp': tone(320, 0.16, 'sine', 0.06, 880); tone(640, 0.24, 'triangle', 0.055, 1280, 0.06); break;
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
    case 'jump': tone(310, 0.12, 'sine', 0.06, 780); tone(520, 0.14, 'triangle', 0.045, 960, 0.03); break;
    case 'closecall': tone(880, 0.08, 'triangle', 0.07, 1320); tone(1320, 0.16, 'triangle', 0.07, 1760, 0.07); break;
    case 'revive': [330, 440, 660, 880].forEach((f, i) => tone(f, 0.2, 'triangle', 0.08, null, i * 0.08)); break;
    case 'zap': tone(1200, 0.06, 'sawtooth', 0.03, 300); break;
    case 'boom': noise(0.25, 0.1); tone(90, 0.25, 'sine', 0.1, 40); break;
    case 'roar': tone(115, 0.65, 'sawtooth', 0.085, 52); tone(92, 0.65, 'square', 0.045, 42); noise(0.35, 0.05); break;
    case 'flap': noise(0.16, 0.045); tone(110, 0.14, 'sine', 0.04, 65); break;
    case 'warn': tone(560, 0.12, 'sawtooth', 0.045, 780); tone(780, 0.15, 'sawtooth', 0.045, 960, 0.15); break;
    case 'slam': noise(0.38, 0.14); tone(75, 0.38, 'sawtooth', 0.12, 28); tone(120, 0.22, 'triangle', 0.08, 35); break;
    case 'fireball': noise(0.15, 0.06); tone(320, 0.18, 'sawtooth', 0.055, 130); break;
    case 'bridge': noise(0.22, 0.045); tone(95, 0.26, 'sawtooth', 0.045, 58); break;
    case 'chrono': tone(780, 0.34, 'sine', 0.075, 190); tone(520, 0.38, 'triangle', 0.05, 120, 0.05); break;
    case 'laser': noise(0.26, 0.11); tone(1400, 0.28, 'sawtooth', 0.08, 160); tone(220, 0.3, 'sine', 0.08, 55); break;
    case 'grapple': tone(920, 0.09, 'square', 0.05, 1520); tone(460, 0.15, 'triangle', 0.05, 1180, 0.04); break;
    case 'eclipse': tone(140, 0.55, 'sine', 0.08, 55); noise(0.32, 0.05); break;
    case 'titan': tone(110, 0.35, 'sawtooth', 0.09, 220); tone(75, 0.35, 'triangle', 0.08, 45, 0.06); break;
    case 'swap': [330, 495, 660, 990].forEach((f, i) => tone(f, 0.14, 'sawtooth', 0.06, null, i * 0.05)); break;
  }
}

// ============================================================ map generation
function genMap(seed, colsBonus, rowsBonus, lcfg) {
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

  // Shifting / Collapsing Lava Bridges (Levels 2+, denser & faster through Levels 6-7+)
  const bridgeMap = new Int16Array(tw * th).fill(-1);
  const bridges = [];
  if (lcfg && lcfg.bridgeFrac > 0) {
    const bcands = [];
    for (let id = 0; id < N; id++) {
      const c = id % cols, r = (id / cols) | 0;
      if (hE[id]) bcands.push({ orient: 'h', tx: 4 * c + 2, ty: 4 * r, a: id, b: id + 1 });
      if (vE[id]) bcands.push({ orient: 'v', tx: 4 * c, ty: 4 * r + 2, a: id, b: id + cols });
    }
    for (let i = bcands.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = bcands[i]; bcands[i] = bcands[j]; bcands[j] = t; }
    const count = Math.max(4, Math.floor(bcands.length * lcfg.bridgeFrac));
    for (let i = 0; i < Math.min(count, bcands.length); i++) {
      const bc = bcands[i];
      const bi = bridges.length;
      const x0 = MARGIN + bc.tx * T, y0 = MARGIN + bc.ty * T;
      const cycle = lcfg.bridgeCycle * (0.88 + rng() * 0.24);
      bridges.push({
        i: bi, orient: bc.orient, kind: rng() < (lcfg.bridgeSlideFrac || 0) ? 'slide' : 'sink',
        slideDir: rng() < 0.5 ? -1 : 1,
        tx: bc.tx, ty: bc.ty, a: bc.a, b: bc.b,
        x0, y0, cx: x0 + T, cy: y0 + T,
        cycle, warnDur: lcfg.bridgeWarn, downDur: lcfg.bridgeDown,
        phase: rng() * cycle,
        state: 'up', open: false, shift: 0, warnFrac: 0, warned: false,
      });
      for (let y = bc.ty; y < bc.ty + 2; y++) for (let x = bc.tx; x < bc.tx + 2; x++) bridgeMap[y * tw + x] = bi;
    }
    bridges.sort((a, b) => a.y0 - b.y0);
    // Keep bridgeMap indices synced after sorting north -> south
    bridgeMap.fill(-1);
    for (let bi = 0; bi < bridges.length; bi++) {
      const b = bridges[bi]; b.i = bi;
      for (let y = b.ty; y < b.ty + 2; y++) for (let x = b.tx; x < b.tx + 2; x++) bridgeMap[y * tw + x] = bi;
    }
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
    seed, cols, rows, N, hE, vE, adj, tw, th, solid, bridges, bridgeMap, braziers,
    W: MARGIN * 2 + tw * T, H: MARGIN * 2 + th * T,
    nx: (c) => MARGIN + HW + c * S, ny: (r) => MARGIN + HW + r * S,
  };
}
const nodeX = (M, id) => M.nx(id % M.cols);
const nodeY = (M, id) => M.ny((id / M.cols) | 0);
function isStaticSolid(M, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= M.tw || ty >= M.th) return false;
  const idx = ty * M.tw + tx;
  return M.solid[idx] === 1 && (!M.bridgeMap || M.bridgeMap[idx] < 0);
}
function isSolidTile(M, tx, ty, allowBridgeGap) {
  if (tx < 0 || ty < 0 || tx >= M.tw || ty >= M.th) return false;
  const idx = ty * M.tw + tx;
  if (M.solid[idx] !== 1) return false;
  if (!allowBridgeGap) {
    if (M.bridgeMap) {
      const bi = M.bridgeMap[idx];
      if (bi >= 0 && M.bridges[bi].open) return false;
    }
    // Rising Magma Flood: connecting corridors flood, only 2x2 main junctions stay dry islands!
    if (typeof G !== 'undefined' && G.fx && G.fx.floodT > 0 && ((tx & 3) >= 2 || (ty & 3) >= 2)) return false;
  }
  return true;
}
function walkable(M, x, y, allowBridgeGap) { return isSolidTile(M, Math.floor((x - MARGIN) / T), Math.floor((y - MARGIN) / T), allowBridgeGap); }
const CIRC = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.71, 0.71], [-0.71, 0.71], [0.71, -0.71], [-0.71, -0.71]];
function circleWalkable(M, x, y, r, allowBridgeGap) {
  if (!walkable(M, x, y, allowBridgeGap)) return false;
  for (let i = 0; i < 8; i++) if (!walkable(M, x + CIRC[i][0] * r, y + CIRC[i][1] * r, allowBridgeGap)) return false;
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

  // sculpted pillars descending into volcanic mist (never under dynamic shifting bridges!)
  const pill = [];
  for (let id = 0; id < M.N; id++) {
    const deg = M.adj[id].length;
    if (deg >= 3 || rng() < 0.55) pill.push([nodeX(M, id), nodeY(M, id) + 4, 17, 13]);
  }
  for (let id = 0; id < M.N; id++) {
    const c = id % M.cols, r = (id / M.cols) | 0;
    if (M.hE[id] && rng() < 0.2 && isStaticSolid(M, 4 * c + 2, 4 * r)) pill.push([nodeX(M, id) + S / 2, nodeY(M, id) + 4, 14, 11]);
    if (M.vE[id] && rng() < 0.2 && isStaticSolid(M, 4 * c, 4 * r + 2)) pill.push([nodeX(M, id), nodeY(M, id) + S / 2 + 4, 14, 11]);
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

  // permanent stone walkway tiles, north -> south (shifting bridges render dynamically!)
  const solid = (tx, ty) => isStaticSolid(M, tx, ty);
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
  for (let ty = 0; ty < M.th; ty++) for (let tx = 0; tx < M.tw; tx++) if (M.solid[ty * M.tw + tx] === 1) mg.fillRect(tx * 3, ty * 3, 3, 3);
  return { canvas: cv, w, h, mini: mm };
}

// ============================================================ game state
const cv = $('game'), ctx = cv.getContext('2d', { alpha: false });
let cw = 800, ch = 600, dpr = 1, zoom = 1;
function makeDefaultFx() {
  return {
    chronoT: 0, eclipseT: 0, titanT: 0, grappleT: 0, mirrorT: 0, riderT: 0,
    floodWarn: 0, floodT: 0, eclipseDone: false, floodDone: false,
    clone: null, grappleLine: null, stompCd: 0,
    drone: { active: false, t: 0, shots: 0, strikes: [], exitT: 0 },
    swap: { active: false, t: 0, totems: [], earned: 0, fireCd: 0 },
  };
}
// ============================================================ settings, history, characters & daily seed
const SETTINGS = { sfxVolume: 1.0, graphics: 'high', showMinimap: true, showCombo: true };
try { const rs = localStorage.getItem('dragon_run_settings'); if (rs) Object.assign(SETTINGS, JSON.parse(rs)); } catch (e) { /* ignore */ }
function saveSettings() { try { localStorage.setItem('dragon_run_settings', JSON.stringify(SETTINGS)); } catch (e) { /* ignore */ } }
let perfScale = 1, emaFrameMs = 16.6, tickCounter = 0;
function partLimit() {
  const base = SETTINGS.graphics === 'low' ? 22 : SETTINGS.graphics === 'medium' ? 42 : 68;
  return Math.max(12, Math.round(base * perfScale));
}
function arcLimit() { return Math.max(5, Math.round(14 * perfScale)); }
function ringLimit() { return Math.max(4, Math.round(8 * perfScale)); }

const HISTORY = {
  bestScore: 0, bestLevel: 1, deaths: 0, totalRuns: 0, totalKills: 0, totalChests: 0,
  unlockedChars: ['default'], activeChar: 'default',
};
try {
  const rh = localStorage.getItem('dragon_run_history');
  if (rh) Object.assign(HISTORY, JSON.parse(rh));
  if (!Array.isArray(HISTORY.unlockedChars) || !HISTORY.unlockedChars.includes('default')) HISTORY.unlockedChars = ['default'];
} catch (e) { /* ignore */ }
function saveHistory() { try { localStorage.setItem('dragon_run_history', JSON.stringify(HISTORY)); } catch (e) { /* ignore */ } }

const CHARACTERS = {
  default: { id: 'default', name: 'Stickman', emoji: '🧍', desc: 'Balanced', reqLvl: 0, tint: null, mod: {} },
  tanky: { id: 'tanky', name: 'Ironhide', emoji: '🛡️', desc: '+50% HP, +18% Armor', reqLvl: 2, tint: '#b8d4ff', mod: { maxHp: 1.5, armor: 0.18, moveSpeed: 0.88 } },
  speedster: { id: 'speedster', name: 'Dash Runner', emoji: '👟', desc: '+30% Spd, +10% Dodge', reqLvl: 4, tint: '#6cf4ff', mod: { moveSpeed: 1.3, dodge: 0.1, maxHp: 0.82 } },
  glass: { id: 'glass', name: 'Glass Cannon', emoji: '💎', desc: '+40% Dmg, +25% RoF', reqLvl: 6, tint: '#ffe066', mod: { damage: 1.4, fireRate: 1.25, maxHp: 0.65, dodge: 0.05 } },
};
const CHAR_IDS = ['default', 'tanky', 'speedster', 'glass'];
function isCharUnlocked(id) { return id === 'default' || HISTORY.unlockedChars.includes(id); }
function checkCharUnlocks(levelBeaten) {
  const unlocked = [];
  for (const id of CHAR_IDS) {
    const ch = CHARACTERS[id];
    if (ch.reqLvl > 0 && levelBeaten >= ch.reqLvl && !HISTORY.unlockedChars.includes(id)) {
      HISTORY.unlockedChars.push(id);
      unlocked.push(ch);
    }
  }
  if (unlocked.length) saveHistory();
  return unlocked;
}
function selectCharacter(id) {
  if (!CHARACTERS[id] || !isCharUnlocked(id)) return false;
  HISTORY.activeChar = id; saveHistory(); renderCharGrid(); return true;
}
function applyCharStats(P, charId) {
  const ch = CHARACTERS[charId] || CHARACTERS.default;
  const m = ch.mod || {}, st = P.stats;
  if (m.maxHp) { st.maxHp = Math.round(st.maxHp * m.maxHp); P.hp = st.maxHp; }
  if (m.moveSpeed) st.moveSpeed *= m.moveSpeed;
  if (m.damage) st.damage *= m.damage;
  if (m.fireRate) st.fireRate *= m.fireRate;
  if (m.dodge) st.dodge += m.dodge;
  if (m.armor) st.armor += m.armor;
  sanitizeStats(st);
  P.hp = Math.min(P.hp, st.maxHp);
}
function renderCharGrid() {
  const grid = $('chargrid'); if (!grid) return;
  grid.innerHTML = '';
  for (const id of CHAR_IDS) {
    const ch = CHARACTERS[id], ok = isCharUnlocked(id), act = HISTORY.activeChar === id;
    const btn = document.createElement('button');
    btn.className = 'charcard' + (act ? ' active' : '') + (ok ? '' : ' locked');
    btn.disabled = !ok;
    btn.innerHTML = `<span class="ce">${ok ? ch.emoji : '🔒'}</span><span class="cn">${ch.name}</span><span class="cd">${ok ? ch.desc : 'Beat Lvl ' + ch.reqLvl}</span>`;
    btn.addEventListener('click', () => selectCharacter(id));
    grid.appendChild(btn);
  }
}

function getDailyDateStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return (h % 2147483646) + 1;
}
function getDailySeed() { return hashSeed('dragon-run-' + getDailyDateStr()); }
function makeDefaultCombo() {
  return { count: 0, timer: 0, maxTimer: 3.2, mult: 1, meter: 0, text: '', textT: 0, col: '#7cf4ff' };
}

const G = {
  state: 'title', difficulty: 'normal', level: 1, bestLevel: 1, levelCfg: levelCfg(1),
  time: 0, M: null, R: null, player: null, stats: null, dragon: null,
  chests: [], pickups: [], bullets: [], fireballs: [], hazards: [], minions: [], dashTrail: [],
  parts: [], texts: [], arcs: [], rings: [], embers: [],
  opened: 0, pending: 0, pendingQueue: [], picks: {}, deck: [], vaultDeck: [], offers: null, shake: 0, flash: 0,
  cam: { x: 0, y: 0 }, grace: 0, chestTimer: 0, pickupTimer: 10, minionTimer: 8, segDropCounter: 0, farTimer: 0,
  kills: 0, dmgDealt: 0, score: 0, seed: 0, seedMode: 'random', customSeedStr: '', banner: '', bannerT: 0,
  bossPhase: 1, hitStopT: 0,
  combo: makeDefaultCombo(),
  fp: { active: false, t: 0, dur: 18, yaw: 0, bob: 0, target: null },
  fx: makeDefaultFx(),
  debug: {},
};
try {
  const bl = Math.max(1, parseInt(localStorage.getItem('dragon_run_best_lvl') || '1', 10) || 1);
  G.bestLevel = Math.max(bl, HISTORY.bestLevel || 1);
  HISTORY.bestLevel = G.bestLevel;
} catch (e) { /* ignore */ }
window.__game = G;
function diffCfg() { return DIFFICULTIES[G.difficulty] || DIFFICULTIES.normal; }
function curLvl() { return G.levelCfg || levelCfg(G.level); }

const input = { keys: {}, mx: 0, my: 0, mouseDown: false, mouseIn: false, joy: null, touchActive: false };

let lastSmallTextAt = 0, lastRingAt = 0;
function addText(x, y, txt, col, size) {
  const sz = size || 14;
  if (sz <= 16) {
    const now = performance.now();
    if (G.texts.length >= 4 && now - lastSmallTextAt < 90) return;
    lastSmallTextAt = now;
  }
  if (G.texts.length >= 6 && sz <= 16) return;
  G.texts.push({ x, y, txt, col: col || '#fff', size: sz, life: 0.65, max: 0.65, vy: -44 });
  if (G.texts.length > 7) G.texts.shift();
}
function addPart(p) {
  if (G.parts.length >= partLimit()) return;
  if (G.state === 'playing' && !G.fp.active && viewR > viewL) {
    const sx = p.x + SKX * p.y, sy = SKY * p.y - (p.z || 0);
    if (sx < viewL - 40 || sx > viewR + 40 || sy < viewT - 40 || sy > viewB + 40) return;
  }
  G.parts.push(p);
}
function addArc(x1, y1, z1, x2, y2, z2) {
  const lim = arcLimit();
  if (G.arcs.length >= lim) G.arcs.shift();
  G.arcs.push({ x1, y1, z1: z1 || 0, x2, y2, z2: z2 || 0, life: 0.18, seed: Math.random() * 100 });
}
function addRing(x, y, r, max, life, col, throttle) {
  if (throttle) {
    const now = performance.now();
    if (now - lastRingAt < 50 && G.rings.length >= 3) return;
    lastRingAt = now;
  }
  const lim = ringLimit();
  if (G.rings.length >= lim) G.rings.shift();
  G.rings.push({ x, y, r, max, life, maxLife: life, col });
}
function burst(x, y, z, n, cols, spd, life, size, grav, glow) {
  if (G.state === 'playing' && !G.fp.active && viewR > viewL) {
    const sx = x + SKX * y, sy = SKY * y - (z || 0);
    if (sx < viewL - 70 || sx > viewR + 70 || sy < viewT - 70 || sy > viewB + 70) return;
  }
  const scaled = perfScale < 0.9 ? Math.max(1, Math.round(n * perfScale)) : n;
  const lim = Math.min(scaled, Math.max(0, partLimit() - G.parts.length));
  for (let i = 0; i < lim; i++) {
    const a = Math.random() * TAU, v = spd * (0.3 + Math.random() * 0.7);
    G.parts.push({
      x, y, z: z || 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: Math.random() * spd * 0.85,
      life: life * (0.6 + Math.random() * 0.4), max: life, col: cols[(Math.random() * cols.length) | 0],
      size: size * (0.6 + Math.random() * 0.7), grav: grav == null ? 380 : grav, glow: !!glow,
    });
  }
}
function shake(a) { G.shake = Math.min(20, Math.max(G.shake, a)); }
function triggerHitStop(sec) { G.hitStopT = Math.max(G.hitStopT, sec || 0.045); }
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
  const prevVaultDeck = carryOver ? G.vaultDeck : null;

  let seed;
  if (G.seedMode === 'daily') seed = (getDailySeed() + G.level * 7919) & 0x7fffffff;
  else if (G.seedMode === 'custom' && G.customSeedStr) seed = (hashSeed(G.customSeedStr) + G.level * 7919) & 0x7fffffff;
  else seed = ((Math.random() * 2147483647) | 0) ^ (Date.now() & 0xffff);
  const M = genMap(seed, lcfg.colsBonus, lcfg.rowsBonus, lcfg), R = renderMap(M), rng = mulberry32(seed ^ 0x55aa);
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
    x: pp.x, y: pp.y, z: 0, vz: 0, jumpCd: [0, 0, 0],
    hp: startHp, shield: prevP ? stats.shieldMax : 0, stats, invul: 1.2, aim: 0,
    charId: prevP ? prevP.charId : (HISTORY.activeChar || 'default'),
    fireCd: 0.4, walk: 0, moving: false, face: 1, lastHit: -99, flash: 0, orbA: 0, hurtT: 0,
    dead: false, muzzle: 0, lastDirX: 1, lastDirY: 0,
    dashCd: 0, dashT: 0, dashInvul: 0, dashDirX: 1, dashDirY: 0, afterimages: [],
    adrenalineT: 0, furyT: 0, stepDustT: 0,
    potions: prevP ? Math.min(ITEMS.potion.max, prevP.potions + 1) : 1,
    itemId: prevP ? prevP.itemId : null,
    itemCount: prevP ? prevP.itemCount : 0,
    keys: { ruby: 0, cobalt: 0, emerald: 0 },
  };
  if (!prevP) applyCharStats(P, P.charId);
  G.player = P; G.stats = P.stats;
  G.time = 0; G.chests = []; G.pickups = []; G.bullets = []; G.fireballs = []; G.hazards = []; G.minions = []; G.dashTrail = [];
  G.parts = []; G.texts = []; G.arcs = []; G.rings = [];
  G.opened = carryOver ? G.opened : 0; G.score = carryOver ? G.score : 0; G.pending = 0; G.pendingQueue = [];
  G.picks = prevPicks || {}; G.deck = prevDeck || []; G.vaultDeck = prevVaultDeck || []; G.offers = null; G.shake = 0; G.flash = 0;
  G.kills = 0; G.dmgDealt = 0; G.grace = carryOver ? 3.5 : 4.5; G.bossPhase = 1; G.hitStopT = 0;
  G.chestTimer = 17; G.pickupTimer = 11; G.minionTimer = 8; G.segDropCounter = 0; G.farTimer = 0; G.won = false;
  G.combo = makeDefaultCombo();
  G.fp = { active: false, t: 0, dur: 18, yaw: 0, bob: 0, target: null };
  G.fx = makeDefaultFx();
  const fb = $('fpbadge'); if (fb) fb.classList.remove('on');
  const fxb = $('fxbadge'); if (fxb) fxb.classList.remove('on');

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
  renderKeyRing();
  const tf = $('tick-flight');
  if (tf) tf.style.left = Math.round(lcfg.flightUnlock * 100) + '%';
  const brNote = M.bridges && M.bridges.length ? ' · ⚠️ SHIFTING BRIDGES (DASH GAPS!)' : '';
  banner(carryOver ? `🔥 LEVEL ${G.level}: ${lcfg.name}${brNote}` : 'Find 🔑 keys for armored vaults — dragon awakens soon!', 3.0);
}

// ------------------------------------------------------------ chests & armored metal vaults
function chestSpots(M) {
  const s = [];
  for (let id = 0; id < M.N; id++) {
    const c = id % M.cols, r = (id / M.cols) | 0;
    const x = nodeX(M, id), y = nodeY(M, id);
    if (M.hE[id] && isStaticSolid(M, 4 * c + 2, 4 * r)) s.push({ x: x + S / 2, y });
    if (M.vE[id] && isStaticSolid(M, 4 * c, 4 * r + 2)) s.push({ x, y: y + S / 2 });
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
function makeChest(x, y, keyColor) {
  if (keyColor && KEY_COLORS[keyColor]) {
    const vhp = Math.min(420, 130 + G.opened * 18);
    return { x, y, hp: vhp, max: vhp, flash: 0, r: CHEST_R + 2, born: G.time, phase: Math.random() * 6, locked: true, keyColor, hintT: 0, smashCd: 0 };
  }
  const hp = Math.min(150, 42 + G.opened * 7);
  return { x, y, hp, max: hp, flash: 0, r: CHEST_R, born: G.time, phase: Math.random() * 6, locked: false, keyColor: null, hintT: 0 };
}
function spawnMatchingKey(chest, rng) {
  const spots = G.chestSpots, P = G.player, D = G.dragon;
  let best = null, bestScore = -1e9;
  for (const s of spots) {
    if (hyp(s.x - P.x, s.y - P.y) < 120) continue;
    let blocked = false;
    for (const c of G.chests) if (hyp(c.x - s.x, c.y - s.y) < 55) { blocked = true; break; }
    if (blocked) continue;
    for (const pk of G.pickups) if (hyp(pk.x - s.x, pk.y - s.y) < 60) { blocked = true; break; }
    if (blocked) continue;
    // Reward riskier spots: far from the vault itself, and leaning closer to dragon territory!
    const distVault = hyp(s.x - chest.x, s.y - chest.y);
    const distDragon = D ? hyp(s.x - D.x, s.y - D.y) : 400;
    const distPlayer = hyp(s.x - P.x, s.y - P.y);
    const score = Math.min(520, distVault) * 1.15 - distDragon * 0.42 + Math.min(340, distPlayer) * 0.25 + (rng ? rng() : Math.random()) * 75;
    if (score > bestScore) { bestScore = score; best = s; }
  }
  if (!best && spots.length) best = spots[(Math.random() * spots.length) | 0];
  if (best) spawnPickup(best.x, best.y, 'key_' + chest.keyColor, true);
}
function placeInitialChests(rng) {
  const spots = G.chestSpots.slice();
  for (let i = spots.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = spots[i]; spots[i] = spots[j]; spots[j] = t; }
  const P = G.player;
  // 1) Fewer shootable wooden chests (6 total) so players can't safely farm endlessly
  let wood = 0;
  for (const s of spots) {
    const d = hyp(s.x - P.x, s.y - P.y);
    if (wood < 1 && d > 150 && d < 360 && spotFree(s.x, s.y, 140, 150)) { G.chests.push(makeChest(s.x, s.y)); wood++; }
  }
  for (const s of spots) {
    if (wood >= 6) break;
    if (spotFree(s.x, s.y, 200, 185)) { G.chests.push(makeChest(s.x, s.y)); wood++; }
  }
  for (const s of spots) {
    if (wood >= 6) break;
    if (spotFree(s.x, s.y, 145, 115)) { G.chests.push(makeChest(s.x, s.y)); wood++; }
  }
  // 2) 4 Colored Locked Armored Metal Vaults blocking corridors (cannot be shot, unlock for 2x Relic Bonus!)
  const vaultColors = ['ruby', 'cobalt', 'emerald', KEY_COLOR_IDS[(rng() * 3) | 0]];
  const vaults = [];
  for (const col of vaultColors) {
    for (const s of spots) {
      if (spotFree(s.x, s.y, 175, 145)) {
        const v = makeChest(s.x, s.y, col);
        G.chests.push(v); vaults.push(v);
        break;
      }
    }
  }
  // 3) Spawn a matching colored key on riskier corridors for every locked metal vault
  for (const v of vaults) spawnMatchingKey(v, rng);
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
  G.opened++; G.pending++; G.pendingQueue.push(1);
  G.farTimer += 3.5;
  addCombo('chest', 60);
  burst(ch.x, ch.y, 18, 36, ['#ffd23a', '#fff6b8', '#ff9d1c', '#b3742d'], 240, 0.95, 3.6, 320, true);
  addText(ch.x, ch.y, '🧰 OPENED!', '#ffe46b', 18);
  G.rings.push({ x: ch.x, y: ch.y, r: 8, max: 82, life: 0.45, maxLife: 0.45, col: '255,224,100' });
  shake(4.5); sfx('chest');
  if (G.opened % 3 === 0) spawnPickup(ch.x, ch.y, Math.random() < 0.55 ? 'potion' : TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0]);
}
function unlockMetalChest(ch) {
  const i = G.chests.indexOf(ch); if (i < 0) return;
  const P = G.player, kc = KEY_COLORS[ch.keyColor] || KEY_COLORS.ruby;
  if (!P || !P.keys || (P.keys[ch.keyColor] || 0) <= 0) return false;
  P.keys[ch.keyColor]--;
  G.chests.splice(i, 1);
  G.opened++; G.pending++; G.pendingQueue.push(2);
  G.farTimer += 4.5;
  addCombo('vault', 180); triggerHitStop(0.04);
  renderKeyRing();
  burst(ch.x, ch.y, 20, 48, [kc.col, kc.hi, '#ffffff', '#ffe066'], 260, 1.0, 4.0, 300, true);
  addText(ch.x, ch.y, `👑 ${kc.name.toUpperCase()} VAULT! MYTHIC 2× RELIC`, kc.col, 19);
  G.rings.push({ x: ch.x, y: ch.y, r: 10, max: 110, life: 0.52, maxLife: 0.52, col: ch.keyColor === 'ruby' ? '255,70,95' : ch.keyColor === 'cobalt' ? '60,185,255' : '66,245,132' });
  shake(7); sfx('unlock');
  // Guaranteed bonus potion or tactical item drop from armored vault!
  spawnPickup(ch.x, ch.y, Math.random() < 0.55 ? 'potion' : TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0], true);
  return true;
}
function breakMetalChest(ch) {
  const i = G.chests.indexOf(ch); if (i < 0) return false;
  const kc = KEY_COLORS[ch.keyColor] || KEY_COLORS.ruby;
  G.chests.splice(i, 1);
  G.opened++; G.pending++; G.pendingQueue.push(2);
  G.farTimer += 4.5;
  addCombo('vault', 200); triggerHitStop(0.05);
  burst(ch.x, ch.y, 20, 52, [kc.col, kc.hi, '#ffffff', '#ffbe4a', '#ffe066'], 270, 1.0, 4.2, 300, true);
  addText(ch.x, ch.y, `🦖 ${kc.name.toUpperCase()} VAULT SMASHED! MYTHIC 2×`, '#ffe066', 19);
  G.rings.push({ x: ch.x, y: ch.y, r: 10, max: 118, life: 0.52, maxLife: 0.52, col: ch.keyColor === 'ruby' ? '255,70,95' : ch.keyColor === 'cobalt' ? '60,185,255' : '66,245,132' });
  shake(9); sfx('unlock');
  spawnPickup(ch.x, ch.y, Math.random() < 0.55 ? 'potion' : TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0], true);
  return true;
}

// ------------------------------------------------------------ combo/style, minions, boss phases, jump & dash trail
const COMBO_RANKS = ['SICK!', 'WICKED!', 'INSANE!', 'UNSTOPPABLE!', 'GODLIKE!'];
function addCombo(type, basePts) {
  const cb = G.combo; if (!cb) return;
  cb.count++;
  cb.timer = cb.maxTimer;
  cb.mult = 1 + Math.floor(cb.count / 4) * 0.25;
  const pts = Math.round((basePts || 25) * cb.mult);
  G.score += pts;
  cb.meter = Math.min(100, cb.meter + Math.min(35, (basePts || 25) * 0.28));
  if (cb.count >= 4) {
    const ri = Math.min(COMBO_RANKS.length - 1, Math.floor((cb.count - 4) / 3));
    cb.text = COMBO_RANKS[ri];
    cb.col = cb.count >= 12 ? '#f3b8ff' : cb.count >= 8 ? '#ffe066' : '#7cf4ff';
    cb.textT = 1.45;
  } else {
    const labels = { dash: 'DASH!', jump: 'LEAP!', dodge: 'CLOSE CALL!', chest: 'LOOT!', vault: 'MYTHIC VAULT!', kill: 'SHATTER!', minion: 'MINION DOWN!' };
    cb.text = labels[type] || 'STYLE!';
    cb.col = '#9ef5ff';
    cb.textT = 0.75;
  }
}
function updateCombo(dt) {
  const cb = G.combo; if (!cb) return;
  if (cb.timer > 0) {
    cb.timer -= dt;
    if (cb.timer <= 0) { cb.count = 0; cb.mult = 1; }
  }
  if (cb.meter > 0) cb.meter = Math.max(0, cb.meter - dt * 14);
  if (cb.textT > 0) cb.textT = Math.max(0, cb.textT - dt);
}

function addDashTrail(x, y, z, col) {
  G.dashTrail.push({ x, y, z: z || 0, life: 0.34, max: 0.34, col: col || '#7cf4ff' });
  if (G.dashTrail.length > 18) G.dashTrail.shift();
}
function updateDashTrail(dt) {
  for (let i = G.dashTrail.length - 1; i >= 0; i--) {
    G.dashTrail[i].life -= dt;
    if (G.dashTrail[i].life <= 0) G.dashTrail.splice(i, 1);
  }
}

function spawnMinion(type) {
  const P = G.player, M = G.M;
  if (!P || !M || G.minions.length >= 4) return null;
  const spots = G.chestSpots || [];
  let sx = null, sy = null;
  for (let tries = 0; tries < 20 && spots.length; tries++) {
    const s = spots[(Math.random() * spots.length) | 0];
    if (hyp(s.x - P.x, s.y - P.y) > 210) { sx = s.x; sy = s.y; break; }
  }
  if (sx === null) {
    const nid = (Math.random() * M.N) | 0;
    sx = nodeX(M, nid); sy = nodeY(M, nid);
    if (hyp(sx - P.x, sy - P.y) < 150) return null;
  }
  const kind = type || (Math.random() < 0.58 ? 'hatchling' : 'fire_imp');
  const maxHp = kind === 'hatchling' ? Math.round(38 + G.level * 14) : Math.round(24 + G.level * 10);
  const m = {
    type: kind, x: sx, y: sy, vx: 0, vy: 0, z: kind === 'fire_imp' ? 16 : 0,
    hp: maxHp, max: maxHp, r: kind === 'hatchling' ? 14 : 11,
    alive: true, flash: 0, burnT: 0, burnDps: 0, orbCd: 0,
    fireCd: kind === 'fire_imp' ? 2.2 : 0, phase: Math.random() * TAU,
  };
  G.minions.push(m);
  burst(sx, sy, 12, 10, kind === 'hatchling' ? ['#c43618', '#ff8c38'] : ['#ff5a18', '#ffe066'], 120, 0.45, 2.5, 160, true);
  return m;
}
function damageMinion(m, amt, o) {
  if (!m || !m.alive || amt <= 0) return 0;
  o = o || {};
  const dealt = Math.min(m.hp, amt);
  m.hp -= amt; m.flash = 0.14; G.dmgDealt += dealt;
  if (G.stats.lifestealPct > 0 && !o.noSteal) healPlayer(dealt * G.stats.lifestealPct);
  if (!o.quiet) addText(m.x + rnd(-5, 5), m.y - 16, String(Math.max(1, Math.round(amt))) + (o.crit ? '!' : ''), o.crit ? '#ffe033' : (o.col || '#ffb88a'), o.crit ? 17 : 12);
  if (m.hp <= 0) {
    m.alive = false;
    addCombo('minion', 85);
    sfx('kill');
    const cols = m.type === 'hatchling' ? ['#b82c16', '#ff8234', '#ffe066'] : ['#ff5418', '#ffad28', '#ffffff'];
    burst(m.x, m.y, 12, 18, cols, 175, 0.55, 2.8, 260, true);
    G.rings.push({ x: m.x, y: m.y, r: 4, max: 32, life: 0.25, maxLife: 0.25, col: '255,140,60' });
    if (Math.random() < 0.22 && G.player) healPlayer(6);
  }
  return dealt;
}
function updateMinions(dt) {
  const P = G.player, M = G.M, D = G.dragon, fx = G.fx, cfg = diffCfg(), lcfg = curLvl();
  if (!P || !M || !D) return;
  if (G.grace <= 0 && G.time > 5 && D.aliveCount > 2) {
    G.minionTimer -= dt;
    if (G.minionTimer <= 0) {
      if (G.minions.length < (G.level >= 3 ? 4 : 3)) spawnMinion();
      G.minionTimer = Math.max(5.5, 11.5 - G.level * 0.7);
    }
  }
  const tgt = (fx && fx.clone) ? fx.clone : P;
  const immuneContact = fx && (fx.titanT > 0 || fx.riderT > 0 || fx.swap.active || fx.drone.active);
  for (let i = G.minions.length - 1; i >= 0; i--) {
    const m = G.minions[i];
    if (!m.alive) { G.minions.splice(i, 1); continue; }
    m.flash = Math.max(0, m.flash - dt);
    m.orbCd = Math.max(0, m.orbCd - dt);
    if (m.burnT > 0) { m.burnT -= dt; damageMinion(m, (m.burnDps || 4) * dt, { quiet: true, noSteal: true }); if (!m.alive) { G.minions.splice(i, 1); continue; } }
    const dx = tgt.x - m.x, dy = tgt.y - m.y, dist = hyp(dx, dy) || 1;
    const baseSpd = (m.type === 'hatchling' ? 76 : 96) * (1 + (G.level - 1) * 0.05) * cfg.speedMult;
    const wantMove = m.type === 'hatchling' ? dist > 10 : dist > 135;
    if (wantMove) {
      const nx = (dx / dist) * baseSpd, ny = (dy / dist) * baseSpd;
      m.vx = nx; m.vy = ny;
      const candX = m.x + nx * dt, candY = m.y + ny * dt;
      if (m.type === 'fire_imp' || walkable(M, candX, candY, true)) { m.x = candX; m.y = candY; }
      else if (walkable(M, candX, m.y, true)) { m.x = candX; }
      else if (walkable(M, m.x, candY, true)) { m.y = candY; }
    } else { m.vx = 0; m.vy = 0; }
    if (m.type === 'fire_imp') {
      m.z = 16 + Math.sin(G.time * 5 + m.phase) * 4;
      m.fireCd -= dt;
      if (m.fireCd <= 0 && dist < 320 && G.grace <= 0) {
        m.fireCd = Math.max(2.1, 3.0 - G.level * 0.1);
        const a = Math.atan2(dy, dx);
        G.fireballs.push({
          x: m.x + Math.cos(a) * 12, y: m.y + Math.sin(a) * 12,
          vx: Math.cos(a) * 235, vy: Math.sin(a) * 235,
          r: 7.5, life: 2.0, dmg: Math.round(10 * lcfg.dmgMult), trail: [],
        });
        sfx('fireball');
      }
    }
    const pDist = hyp(P.x - m.x, P.y - m.y);
    if (fx && fx.titanT > 0 && pDist < m.r + PR * 2.5) {
      damageMinion(m, 999, { label: '🦖' });
      continue;
    }
    if (!P.dead && !immuneContact && P.dashInvul <= 0 && (P.z || 0) < 16 && pDist < m.r + PR) {
      hurtPlayer(Math.round((m.type === 'hatchling' ? 12 : 9) * lcfg.dmgMult), m);
      damageMinion(m, m.hp + 1, { quiet: true, noSteal: true });
    }
  }
}

function checkBossPhases() {
  const D = G.dragon;
  if (!D || !D.totalMax || G.grace > 0) return;
  let sum = 0;
  for (const s of D.segs) if (s.alive) sum += s.hp;
  const frac = sum / D.totalMax;
  if (G.bossPhase < 2 && frac <= 0.70) {
    G.bossPhase = 2;
    banner('🔥 PHASE 2 — THE WYRM ENRAGES!', 2.4);
    sfx('roar'); shake(9); triggerHitStop(0.05);
    D.fireballCd = Math.max(2.0, D.fireballCd * 0.8);
    spawnMinion('hatchling');
  } else if (G.bossPhase < 3 && frac <= 0.35) {
    G.bossPhase = 3;
    banner('💀 FINAL PHASE — DESPERATE FURY!', 2.5);
    sfx('roar'); shake(13); triggerHitStop(0.06);
    D.fireballCd = Math.max(1.5, D.fireballCd * 0.75);
    spawnMinion('hatchling');
    spawnMinion('fire_imp');
  }
}

const JUMP_CD = 5.0;
function triggerJump() {
  const P = G.player, fx = G.fx;
  if (!P || P.dead || G.state !== 'playing') return false;
  if (fx && (fx.riderT > 0 || fx.drone.active || fx.swap.active)) return false;
  const slot = P.jumpCd.findIndex((c) => c <= 0);
  if (slot < 0) return false;
  P.jumpCd[slot] = JUMP_CD;
  P.airJumps = (P.z > 1 ? (P.airJumps || 1) : 0) + 1;
  P.vz = 360;
  if (P.z < 2) P.z = 3;
  const left = P.jumpCd.filter((c) => c <= 0).length;
  sfx('jump');
  addCombo('jump', 14);
  addDashTrail(P.x, P.y, P.z, '#9cf4ff');
  burst(P.x, P.y, P.z + 4, 16, ['#9cf4ff', '#ffffff', '#38b8ff'], 155, 0.36, 2.8, 200, true);
  G.rings.push({ x: P.x, y: P.y, r: 4, max: 38, life: 0.26, maxLife: 0.26, col: '140,245,255' });
  const lbl = P.airJumps >= 3 ? '🦘 TRIPLE JUMP!' : P.airJumps === 2 ? `🦘 DOUBLE JUMP! (${left})` : `🦘 JUMP! (${left})`;
  addText(P.x, P.y - 34, lbl, P.airJumps >= 3 ? '#ffe066' : '#9cf4ff', P.airJumps >= 2 ? 16 : 14);
  updateHUD(true);
  return true;
}
function updateJump(dt) {
  const P = G.player, M = G.M; if (!P || !M) return;
  for (let i = 0; i < P.jumpCd.length; i++) if (P.jumpCd[i] > 0) P.jumpCd[i] = Math.max(0, P.jumpCd[i] - dt);
  if (P.z > 0 || P.vz > 0) {
    P.z += P.vz * dt;
    P.vz -= 820 * dt;
    if (Math.random() < 0.7) addDashTrail(P.x, P.y, P.z, '#9cf4ff');
    if (P.z <= 0) {
      P.z = 0; P.vz = 0; P.airJumps = 0;
      const fx = G.fx;
      const exempt = fx && (fx.riderT > 0 || fx.swap.active || fx.drone.active);
      if (!exempt && !circleWalkable(M, P.x, P.y, PR, false)) {
        // Forgiving ledge-grab: snap onto nearby solid stone within 24px!
        let grabbed = false;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.71, 0.71], [-0.71, 0.71], [0.71, -0.71], [-0.71, -0.71]];
        for (const r of [10, 18, 24]) {
          for (const [dx, dy] of dirs) {
            const tx = P.x + dx * r, ty = P.y + dy * r;
            if (circleWalkable(M, tx, ty, PR, false)) {
              P.x = tx; P.y = ty; grabbed = true;
              addText(P.x, P.y - 32, '🦘 LEDGE LAND!', '#8cf5ff', 14);
              break;
            }
          }
          if (grabbed) break;
        }
        if (!grabbed) {
          // Landed directly in molten lava chasm -> sear & vault safely back onto nearest stone junction
          const sx = P.x, sy = P.y;
          const nn = nearestNode(M, P.x, P.y);
          P.x = nodeX(M, nn); P.y = nodeY(M, nn);
          hurtPlayer(Math.round(20 * curLvl().dmgMult));
          burst(sx, sy, 6, 24, ['#ff6014', '#ffe066', '#ff2800'], 200, 0.58, 3.4, 220, true);
          addText(P.x, P.y - 38, '🌋 FELL IN LAVA!', '#ff8c3a', 17);
          return;
        }
      }
      burst(P.x, P.y, 2, 10, ['#d8c4a8', '#7cf4ff'], 95, 0.28, 2.4, 180, false);
    }
  }
}

// ------------------------------------------------------------ first-person & anomaly twists engine
function exitExclusiveModes(keep) {
  const fx = G.fx, P = G.player, M = G.M;
  if (keep !== 'fp' && G.fp.active) {
    G.fp.active = false; G.fp.t = 0; G.fp.target = null;
    const fb = $('fpbadge'); if (fb) fb.classList.remove('on');
  }
  if (keep !== 'drone' && fx.drone.active) {
    fx.drone.active = false; fx.drone.t = 0; fx.drone.shots = 0; fx.drone.exitT = 0;
  }
  if (keep !== 'rider' && fx.riderT > 0) {
    fx.riderT = 0;
    if (P && M) {
      const nn = nearestNode(M, P.x, P.y);
      P.x = nodeX(M, nn); P.y = nodeY(M, nn);
      P.invul = Math.max(P.invul, 1.4);
      G.rings.push({ x: P.x, y: P.y, r: 6, max: 62, life: 0.35, maxLife: 0.35, col: '255,150,90' });
    }
  }
  if (keep !== 'swap' && fx.swap.active) {
    fx.swap.active = false; fx.swap.t = 0; fx.swap.totems.length = 0;
    if (P) P.invul = Math.max(P.invul, 1.2);
  }
}

function toggleFirstPerson(force) {
  const P = G.player;
  const next = force === undefined ? !G.fp.active : !!force;
  if (next) {
    exitExclusiveModes('fp');
    G.fp.active = true;
    G.fp.t = G.fp.dur;
    G.fp.target = null;
    if (P) G.fp.yaw = P.aim || 0;
    sfx('fp');
    banner('👁️ FIRST-PERSON MODE! (18s · A/D Turn · W/S Move)', 2.2);
    // Ensure another Eagle Eye Orb exists on the map so grabbing it can also revert!
    if (!G.pickups.some((pk) => pk.id === 'fp_orb') && G.chestSpots && G.chestSpots.length) {
      for (let t = 0; t < 24; t++) {
        const s = G.chestSpots[(Math.random() * G.chestSpots.length) | 0];
        if (spotFree(s.x, s.y, 220, 55)) { spawnPickup(s.x, s.y, 'fp_orb', true); break; }
      }
    }
  } else {
    if (G.fp.active) {
      sfx('fp');
      banner('🗺️ ISOMETRIC VIEW RESTORED', 1.4);
    }
    G.fp.active = false;
    G.fp.t = 0;
    G.fp.target = null;
  }
  const fb = $('fpbadge');
  if (fb) {
    fb.classList.toggle('on', G.fp.active);
    if (G.fp.active) fb.textContent = `👁️ FIRST-PERSON · ${Math.ceil(G.fp.t)}s [V]`;
  }
  return G.fp.active;
}

function triggerAnomaly(id) {
  const fx = G.fx, P = G.player, D = G.dragon, M = G.M;
  if (!P || !D || !M) return false;
  const k = id.replace('_orb', '');
  if (k === 'chrono') {
    fx.chronoT = 10;
    sfx('chrono');
    banner('⏳ BULLET-TIME! (10s — WORLD AT 25% SPEED!)', 2.2);
    G.rings.push({ x: P.x, y: P.y, r: 8, max: 130, life: 0.45, maxLife: 0.45, col: '95,215,255' });
    return true;
  }
  if (k === 'clone') {
    const startN = nearestNode(M, P.x, P.y);
    const nb = M.adj[startN];
    const nextN = nb.length ? nb[(Math.random() * nb.length) | 0] : startN;
    fx.clone = { x: P.x, y: P.y, life: 10, max: 10, at: startN, to: nextN, fireCd: 0.25, walk: 0, aim: P.aim || 0 };
    sfx('fp');
    banner('👥 SHADOW CLONE DEPLOYED! (10s — BAITS THE DRAGON!)', 2.2);
    burst(P.x, P.y, 14, 22, ['#5ee8ff', '#d8fcff', '#2596ff'], 160, 0.55, 3, -20, true);
    return true;
  }
  if (k === 'titan') {
    fx.titanT = 11; fx.stompCd = 0;
    sfx('titan'); shake(7);
    banner('🦖 TITAN MODE! (11s — STOMP CHESTS · CRACK COLORED VAULTS!)', 2.4);
    G.rings.push({ x: P.x, y: P.y, r: 10, max: 110, life: 0.45, maxLife: 0.45, col: '255,175,55' });
    return true;
  }
  if (k === 'grapple') {
    fx.grappleT = 14; P.dashCd = 0;
    sfx('grapple');
    banner('🪝 LAVA GRAPPLE-HOOK! (14s — DASH ZIPS 280px ACROSS CHASMS!)', 2.3);
    G.rings.push({ x: P.x, y: P.y, r: 6, max: 76, life: 0.35, maxLife: 0.35, col: '125,245,255' });
    return true;
  }
  if (k === 'eclipse') {
    fx.eclipseT = 14; fx.eclipseDone = true;
    sfx('eclipse');
    banner('🔦 VOLCANIC ECLIPSE! (14s — WATCH FOR GLOWING EYES!)', 2.4);
    return true;
  }
  if (k === 'drone') {
    exitExclusiveModes('drone');
    fx.drone = { active: true, t: 10, shots: 3, strikes: [], exitT: 0 };
    sfx('fp');
    banner('🛰️ ORBITAL DRONE ONLINE! CLICK OR PRESS SPACE FOR 3 LASER STRIKES!', 2.8);
    return true;
  }
  if (k === 'mirror') {
    fx.mirrorT = 12;
    sfx('fp');
    banner('🪞 MIRROR DIMENSION! (12s — REVERSED CONTROLS · 2× DAMAGE!)', 2.4);
    G.rings.push({ x: P.x, y: P.y, r: 8, max: 120, life: 0.45, maxLife: 0.45, col: '215,140,255' });
    return true;
  }
  if (k === 'flood') {
    fx.floodWarn = 2.4; fx.floodDone = true;
    sfx('roar'); shake(6);
    banner('🌋 MAGMA FLOOD INCOMING — REACH A JUNCTION ISLAND!', 2.4);
    return true;
  }
  if (k === 'rider') {
    exitExclusiveModes('rider');
    fx.riderT = 11;
    sfx('roar'); shake(6);
    banner('🐉 DRAGON-RIDER! (11s — SURF THE WYRM & BLAST SCALES!)', 2.4);
    return true;
  }
  if (k === 'swap') {
    exitExclusiveModes('swap');
    const totems = [];
    const dNode = nearestNode(M, D.x, D.y);
    const dDist = bfsDist(M, dNode);
    const cands = [];
    for (let id = 0; id < M.N; id++) if (dDist[id] >= 3) cands.push(id);
    for (let i = cands.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = cands[i]; cands[i] = cands[j]; cands[j] = t; }
    for (const id of cands) {
      if (totems.length >= 3) break;
      const tx = nodeX(M, id), ty = nodeY(M, id);
      if (totems.every((o) => hyp(o.x - tx, o.y - ty) > 160)) totems.push({ x: tx, y: ty, alive: true, phase: Math.random() * TAU });
    }
    fx.swap = { active: true, t: 11, totems, earned: 0, fireCd: 0 };
    if (D.flight.mode !== 'ground') landDragonAt(D, nearestNode(M, D.x, D.y), true);
    D.stunT = 0; D.flight.mode = 'ground';
    sfx('swap'); shake(7);
    banner('🔥 SOUL-SWAP! YOU ARE THE DRAGON — ROAST ⛩️ SHRINES FOR RELICS!', 2.8);
    return true;
  }
  return false;
}

function fireDroneStrike(wx, wy) {
  const dr = G.fx.drone, D = G.dragon, lcfg = curLvl();
  if (!dr.active || dr.shots <= 0) return false;
  dr.shots--;
  const rad = 112;
  const dmg = (180 + lcfg.level * 55) * G.stats.dragonDamageMult * (G.fx.mirrorT > 0 ? 2 : 1);
  dr.strikes.push({ x: wx, y: wy, life: 0.65, max: 0.65, r: rad });
  sfx('laser'); shake(11);
  G.rings.push({ x: wx, y: wy, r: 10, max: rad + 20, life: 0.45, maxLife: 0.45, col: '115,255,220' });
  burst(wx, wy, 20, 38, ['#7affd4', '#ffffff', '#38d8ff', '#ffe066'], 260, 0.75, 3.8, 220, true);
  addText(wx, wy - 20, '🛰️ ORBITAL STRIKE!', '#8cffdf', 19);
  for (const s of D.segs) {
    if (s.alive && hyp(s.x - wx, s.y - wy) <= rad + s.r) damageSeg(s, dmg, { col: '#8cffdf' });
  }
  for (const m of G.minions.slice()) {
    if (m.alive && hyp(m.x - wx, m.y - wy) <= rad + m.r) damageMinion(m, dmg, { col: '#8cffdf' });
  }
  for (const c of G.chests.slice()) {
    if (!c.locked && hyp(c.x - wx, c.y - wy) <= rad + c.r) damageChest(c, dmg * 0.8);
  }
  for (let i = G.fireballs.length - 1; i >= 0; i--) {
    if (hyp(G.fireballs[i].x - wx, G.fireballs[i].y - wy) <= rad + 50) G.fireballs.splice(i, 1);
  }
  if (dr.shots <= 0) dr.exitT = 0.55;
  return true;
}

function spawnSwapFireball() {
  const D = G.dragon, sw = G.fx.swap;
  if (!sw.active || sw.fireCd > 0) return false;
  sw.fireCd = 0.35;
  const [ix, iy] = inputVector();
  const a = (hyp(ix, iy) > 0.1) ? Math.atan2(iy, ix) : Math.atan2(D.dir.y, D.dir.x);
  G.fireballs.push({
    x: D.x + Math.cos(a) * 26, y: D.y + Math.sin(a) * 26,
    vx: Math.cos(a) * 420, vy: Math.sin(a) * 420,
    r: 13, life: 1.6, dmg: 0, friendly: true, trail: [],
  });
  sfx('fireball'); shake(3);
  return true;
}

function roastShrine(totem) {
  if (!totem.alive) return;
  totem.alive = false;
  G.fx.swap.earned++;
  G.opened++; G.pending++; G.pendingQueue.push(1);
  addCombo('vault', 140);
  sfx('unlock'); shake(7);
  burst(totem.x, totem.y, 20, 40, ['#ffe04d', '#fff8c0', '#ff8c20', '#ffffff'], 250, 0.9, 3.8, 280, true);
  G.rings.push({ x: totem.x, y: totem.y, r: 8, max: 96, life: 0.45, maxLife: 0.45, col: '255,225,90' });
  addText(totem.x, totem.y - 18, '⛩️ SHRINE ROASTED! +1 RELIC', '#ffe866', 19);
}

function updateAnomalies(dt) {
  const fx = G.fx, P = G.player, D = G.dragon, M = G.M, lcfg = curLvl();
  if (!P || !D || !M) return;

  if (fx.chronoT > 0) fx.chronoT = Math.max(0, fx.chronoT - dt);
  if (fx.eclipseT > 0) fx.eclipseT = Math.max(0, fx.eclipseT - dt);
  if (fx.titanT > 0) fx.titanT = Math.max(0, fx.titanT - dt);
  if (fx.grappleT > 0) fx.grappleT = Math.max(0, fx.grappleT - dt);
  if (fx.mirrorT > 0) fx.mirrorT = Math.max(0, fx.mirrorT - dt);
  if (fx.stompCd > 0) fx.stompCd = Math.max(0, fx.stompCd - dt);
  if (fx.grappleLine) { fx.grappleLine.life -= dt; if (fx.grappleLine.life <= 0) fx.grappleLine = null; }

  // Automatic spaced mid-level Arena Events (Level 3+ Eclipse, Level 5+ Magma Flood)
  if (G.grace <= 0 && D.aliveCount > 6) {
    const hpFrac = dragonHpFrac(D);
    if (lcfg.level >= 3 && !fx.eclipseDone && hpFrac <= 0.58 && !fx.drone.active && !fx.swap.active) {
      triggerAnomaly('eclipse');
    }
    if (lcfg.level >= 5 && !fx.floodDone && hpFrac <= 0.50 && !fx.drone.active && !fx.swap.active) {
      triggerAnomaly('flood');
    }
  }

  // Rising Magma Flood warning -> active phase -> safe island bounce
  if (fx.floodWarn > 0) {
    fx.floodWarn -= dt;
    if (fx.floodWarn <= 0) {
      fx.floodT = 11;
      sfx('slam'); shake(9);
      banner('🌋 MAGMA FLOOD! DASH OR JUMP BETWEEN JUNCTION ISLANDS! (11s)', 2.4);
    }
  } else if (fx.floodT > 0) {
    fx.floodT = Math.max(0, fx.floodT - dt);
    if (!P.dead && P.dashT <= 0 && (P.z || 0) <= 6 && fx.riderT <= 0 && !fx.swap.active && !fx.drone.active && !walkable(M, P.x, P.y, false) && walkable(M, P.x, P.y, true)) {
      const nn = nearestNode(M, P.x, P.y);
      const sx = P.x, sy = P.y;
      P.x = nodeX(M, nn); P.y = nodeY(M, nn);
      if (P.dashInvul > 0) {
        addText(P.x, P.y - 36, '💨 ISLAND HOP!', '#7cf4ff', 15);
      } else {
        hurtPlayer(Math.round(18 * lcfg.dmgMult));
        burst(sx, sy, 6, 18, ['#ff6014', '#ffe066'], 170, 0.5, 3, 200, true);
        addText(P.x, P.y - 36, '🌋 LAVA SURGE!', '#ff8833', 16);
      }
    }
  }

  // Shadow Clone Decoy AI
  if (fx.clone) {
    const cl = fx.clone;
    cl.life -= dt; cl.walk += dt * 13; cl.fireCd -= dt;
    const tx = nodeX(M, cl.to), ty = nodeY(M, cl.to);
    const dx = tx - cl.x, dy = ty - cl.y, dist = hyp(dx, dy);
    const sp = G.stats.moveSpeed * 1.15;
    if (dist < sp * dt + 2) {
      cl.x = tx; cl.y = ty; cl.at = cl.to;
      const nb = M.adj[cl.at];
      if (nb.length) {
        // Pick corridor moving away from dragon head so the dragon gets kited on a wild goose chase!
        let best = nb[0], bd = -1;
        for (const n of nb) {
          const nd = hyp(nodeX(M, n) - D.x, nodeY(M, n) - D.y) + Math.random() * 40;
          if (nd > bd) { bd = nd; best = n; }
        }
        cl.to = best;
      }
    } else if (dist > 0.01) {
      cl.x += (dx / dist) * sp * dt; cl.y += (dy / dist) * sp * dt;
    }
    const h = D.segs[D.leader];
    if (h && h.alive) {
      cl.aim = Math.atan2(h.y - cl.y, h.x - cl.x);
      if (cl.fireCd <= 0 && hyp(h.x - cl.x, h.y - cl.y) < G.stats.range) {
        cl.fireCd = 0.42;
        G.bullets.push({
          x: cl.x + Math.cos(cl.aim) * 10, y: cl.y + Math.sin(cl.aim) * 10, z: 15, a: cl.aim,
          spd: G.stats.bulletSpeed, dmg: G.stats.damage * 0.75, crit: false, r: 4, left: G.stats.range,
          pierce: 0, bounce: 0, hit: [], trail: [],
        });
      }
    }
    if (cl.life <= 0) {
      burst(cl.x, cl.y, 14, 18, ['#5ee8ff', '#ffffff'], 150, 0.5, 2.8, 120, true);
      fx.clone = null;
    }
  }

  // Titan Mode: stomp wooden chests, hammer colored vaults, & shoulder-bash dragon segments!
  if (fx.titanT > 0 && !P.dead && !fx.swap.active && !fx.drone.active) {
    for (const c of G.chests.slice()) {
      const dist = hyp(c.x - P.x, c.y - P.y);
      if (!c.locked && dist < c.r + PR * 2.5) {
        shake(6); openChest(c);
      } else if (c.locked && dist < c.r + PR * 2.8 && G.time >= (c.smashCd || 0)) {
        c.smashCd = G.time + 0.34;
        shake(4.5);
        damageChest(c, 36 + lcfg.level * 10, { label: '🦖' });
      }
    }
    if (fx.stompCd <= 0) {
      for (const s of D.segs) {
        if (!s.alive || (s.z || 0) >= 30) continue;
        if (hyp(s.x - P.x, s.y - P.y) < s.r + PR * 2.4) {
          fx.stompCd = 0.28;
          const stompDmg = (65 + lcfg.level * 22) * G.stats.dragonDamageMult;
          damageSeg(s, stompDmg, { label: '🦖', col: '#ffbe4a' });
          if (D.flight.mode === 'ground') D.kb = Math.min(60, D.kb + 38);
          shake(8); sfx('slam');
          G.rings.push({ x: s.x, y: s.y, r: 6, max: 66, life: 0.3, maxLife: 0.3, col: '255,180,65' });
          break;
        }
      }
    }
  }

  // Dragon-Rider Saddle: surf the dragon's neck, smash nearby wooden chests, rapid point-blank blasts!
  if (fx.riderT > 0) {
    let mount = D.segs[Math.min(D.segs.length - 1, D.leader + 2)];
    if (!mount || !mount.alive) mount = D.segs[D.leader];
    if (mount && mount.alive) {
      P.x = mount.x; P.y = mount.y; P.invul = Math.max(P.invul, 0.2);
      for (const c of G.chests.slice()) {
        if (!c.locked && hyp(c.x - P.x, c.y - P.y) < 76) openChest(c);
      }
    }
    if (fx.riderT <= dt) {
      exitExclusiveModes();
      banner('🐉 VAULTED OFF THE WYRM!', 1.5);
    } else {
      fx.riderT -= dt;
    }
  }

  // Orbital Drone Strike view countdown & beam animations
  const dr = fx.drone;
  for (let i = dr.strikes.length - 1; i >= 0; i--) {
    dr.strikes[i].life -= dt;
    if (dr.strikes[i].life <= 0) dr.strikes.splice(i, 1);
  }
  if (dr.active) {
    dr.t -= dt;
    P.invul = Math.max(P.invul, 0.2);
    if (dr.exitT > 0) {
      dr.exitT -= dt;
      if (dr.exitT <= 0) { dr.active = false; banner('🛰️ ORBITAL UPLINK CLOSED', 1.4); }
    } else if (dr.t <= 0) {
      // Auto-fire any remaining shot onto dragon head before exiting so player never wastes it!
      if (dr.shots > 0 && D.segs[D.leader] && D.segs[D.leader].alive) fireDroneStrike(D.segs[D.leader].x, D.segs[D.leader].y);
      dr.active = false;
      banner('🛰️ ORBITAL UPLINK CLOSED', 1.4);
    }
  }

  // Soul-Swap ("Be the Dragon"): check dragon head & friendly fireballs roasting ⛩️ Golden Shrines
  const sw = fx.swap;
  if (sw.active) {
    sw.t -= dt;
    sw.fireCd = Math.max(0, sw.fireCd - dt);
    P.invul = Math.max(P.invul, 0.25);
    // Dragon head touching a Golden Shrine roasts it!
    for (const tm of sw.totems) {
      if (!tm.alive) continue;
      if (hyp(D.x - tm.x, D.y - tm.y) < HEAD_R + 24) roastShrine(tm);
    }
    // Auto-breathe fire if shrine is straight ahead
    if (sw.fireCd <= 0 && sw.totems.some((tm) => tm.alive && hyp(tm.x - D.x, tm.y - D.y) < 220)) {
      spawnSwapFireball();
    }
    const remaining = sw.totems.filter((tm) => tm.alive).length;
    if (sw.t <= 0 || remaining === 0) {
      const gained = sw.earned;
      exitExclusiveModes();
      banner(gained > 0 ? `🔥 BACK IN BODY! (+${gained} SHRINE RELIC${gained > 1 ? 'S' : ''}!)` : '🔥 SOUL-SWAP ENDED!', 2.2);
    }
  }
}

// ------------------------------------------------------------ pickups & active items
function spawnPickup(x, y, id, force) {
  if (!ITEMS[id] || (!force && G.pickups.length >= 16)) return null;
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
  const P = G.player;
  // 1) Guaranteed Eagle Eye Orb (1st-Person) reasonably close so players can always enjoy 3D FP!
  let orbPlaced = false;
  for (const s of spots) {
    const d = hyp(s.x - P.x, s.y - P.y);
    if (d > 170 && d < 390 && spotFree(s.x, s.y, 160, 55)) { spawnPickup(s.x, s.y, 'fp_orb', true); orbPlaced = true; break; }
  }
  if (!orbPlaced) {
    for (const s of spots) { if (spotFree(s.x, s.y, 140, 55)) { spawnPickup(s.x, s.y, 'fp_orb', true); break; } }
  }
  // 2) Guaranteed Signature Anomaly Orb for this level (spaced progression Levels 1..6+) + potions/tactical!
  const sigOrb = signatureOrbForLevel(G.level);
  const pool = unlockedAnomalies(G.level).filter((id) => id !== sigOrb);
  const extraOrb = pool.length && G.level >= 2 ? pool[(rng() * pool.length) | 0] : null;
  const plan = [sigOrb, 'potion', 'potion', TACTICAL_IDS[(rng() * TACTICAL_IDS.length) | 0]];
  if (extraOrb) plan.splice(1, 0, extraOrb);
  let idx = 0;
  for (const s of spots) {
    if (idx >= plan.length) break;
    if (spotFree(s.x, s.y, 170, 55) && !G.pickups.some((pk) => hyp(pk.x - s.x, pk.y - s.y) < 65)) {
      spawnPickup(s.x, s.y, plan[idx++], true);
    }
  }
}
function spawnMapPickup() {
  const spots = G.chestSpots; if (!spots.length) return false;
  const nonKeyCount = G.pickups.filter((pk) => ITEMS[pk.id] && ITEMS[pk.id].slot !== 'key').length;
  if (nonKeyCount >= 6) return false;
  const hasFp = G.pickups.some((pk) => pk.id === 'fp_orb');
  const hasAnom = G.pickups.some((pk) => ITEMS[pk.id] && ITEMS[pk.id].slot === 'anomaly');
  const pool = unlockedAnomalies(G.level);
  for (let t = 0; t < 24; t++) {
    const s = spots[(Math.random() * spots.length) | 0];
    if (spotFree(s.x, s.y, 200, 60)) {
      let id;
      const r = Math.random();
      if (!hasFp && r < 0.24) id = 'fp_orb';
      else if (!hasAnom && pool.length && r < 0.54) id = pool[(Math.random() * pool.length) | 0];
      else id = Math.random() < 0.58 ? 'potion' : TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0];
      spawnPickup(s.x, s.y, id, true);
      return true;
    }
  }
  return false;
}
function giveItem(id) {
  const P = G.player, it = ITEMS[id];
  if (!P || !it) return false;
  if (it.slot === 'key') {
    P.keys[it.keyColor] = (P.keys[it.keyColor] || 0) + 1;
    addText(P.x, P.y - 36, `🔑 ${it.name.toUpperCase()}`, it.col, 16);
    sfx('pickup'); renderKeyRing(); return true;
  }
  if (it.slot === 'view') {
    toggleFirstPerson();
    return true;
  }
  if (it.slot === 'anomaly') {
    return triggerAnomaly(id);
  }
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
  // Check locked Armored Metal Vault proximity: unlock if holding matching key, else show hint
  for (let i = G.chests.length - 1; i >= 0; i--) {
    const c = G.chests[i];
    if (!c.locked) continue;
    const d = hyp(P.x - c.x, P.y - c.y);
    if (d < c.r + PR + 16) {
      if (P.keys && (P.keys[c.keyColor] || 0) > 0) {
        unlockMetalChest(c);
      } else if (G.time > (c.hintT || 0)) {
        c.hintT = G.time + 1.5;
        const kc = KEY_COLORS[c.keyColor] || KEY_COLORS.ruby;
        addText(c.x, c.y - 26, `🔒 NEED ${kc.name.toUpperCase()} KEY`, kc.col, 15);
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
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  const tr = D.trail, tn = tr.length;
  let idx = tn - 2;
  for (let si = 0; si < D.segs.length; si++) {
    const sg = D.segs[si];
    if (!sg.alive) continue;
    const s = D.sHead - (sg.i - D.leader) * D.spacing;
    if (s <= tr[0].s) {
      _tmp.x = tr[0].x; _tmp.y = tr[0].y; _tmp.z = tr[0].z || 0;
    } else if (s >= tr[tn - 1].s) {
      _tmp.x = tr[tn - 1].x; _tmp.y = tr[tn - 1].y; _tmp.z = tr[tn - 1].z || 0;
    } else {
      while (idx > 0 && tr[idx].s > s) idx--;
      const a = tr[idx], b = tr[idx + 1], f = (s - a.s) / ((b.s - a.s) || 1);
      _tmp.x = a.x + (b.x - a.x) * f;
      _tmp.y = a.y + (b.y - a.y) * f;
      _tmp.z = (a.z || 0) + ((b.z || 0) - (a.z || 0)) * f;
    }
    if (!snap && dt > 0) { sg.vx = lerp(sg.vx, (_tmp.x - sg.x) / dt, 0.3); sg.vy = lerp(sg.vy, (_tmp.y - sg.y) / dt, 0.3); }
    sg.x = _tmp.x; sg.y = _tmp.y; sg.z = _tmp.z;
    if (sg.x < minX) minX = sg.x;
    if (sg.x > maxX) maxX = sg.x;
    if (sg.y < minY) minY = sg.y;
    if (sg.y > maxY) maxY = sg.y;
    if (prev) sg.ang = Math.atan2(SKY * (prev.y - sg.y), (prev.x - sg.x) + SKX * (prev.y - sg.y));
    else sg.ang = D.ang;
    prev = sg;
  }
  D.minX = minX; D.maxX = maxX; D.minY = minY; D.maxY = maxY; D.aabbTick = tickCounter;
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
  const M = G.M, P = G.player, fx = G.fx;
  // Soul-Swap ("Be the Dragon"): player's WASD directly steers the dragon at intersections!
  if (fx && fx.swap && fx.swap.active) {
    const [ix, iy] = inputVector();
    const hasIn = hyp(ix, iy) > 0.15;
    let best = -1, bv = -1e9;
    for (const n of M.adj[D.at]) {
      const dx = nodeX(M, n) - D.x, dy = nodeY(M, n) - D.y, l = hyp(dx, dy) || 1;
      const ux = dx / l, uy = dy / l;
      let sc;
      if (hasIn) sc = ux * ix + uy * iy + (n === D.from ? -0.35 : 0);
      else sc = ux * D.dir.x + uy * D.dir.y + (n === D.from ? -1.5 : 0);
      if (sc > bv) { bv = sc; best = n; }
    }
    if (best < 0) return false;
    const nx = nodeX(M, best) - D.x, ny = nodeY(M, best) - D.y;
    const dir = { x: Math.sign(nx) * (Math.abs(nx) > 0 ? 1 : 0), y: Math.sign(ny) * (Math.abs(ny) > 0 ? 1 : 0) };
    if (dir.x !== D.dir.x || dir.y !== D.dir.y) D.trail.push({ x: D.x, y: D.y, z: 0, s: D.sHead });
    D.dir = dir; D.from = D.at; D.to = best; D.at = -1;
    return true;
  }
  const tgt = (fx && fx.clone) ? fx.clone : P;
  const d = distField(M, playerSources(M, tgt.x, tgt.y));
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
  const ex = lcfg.extraDives != null ? lcfg.extraDives : (lcfg.doubleDive ? 1 : 0);
  F.divesLeft = frenzy ? Math.max(ex, G.difficulty === 'hard' ? 1 : 0) : 0;
  D.roarT = 1.0; D.chargeT = 0; D.kb = 0;
  D.trail.push({ x: D.x, y: D.y, z: 0, s: D.sHead });
  banner(F.count === 1 ? '🪽 THE DRAGON TAKES FLIGHT!' : (F.divesLeft >= 2 ? '🪽 TRIPLE DIVE INCOMING!' : F.divesLeft > 0 ? '🪽 DOUBLE DIVE INCOMING!' : '🪽 DRAGON AIRBORNE!'), 2.0);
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
  // Hunter's Surge: closes distance fast when you wander far away to farm, eases back to fair speed once close!
  if (G.player && D.flight && D.flight.mode === 'ground') {
    const dp = hyp(G.player.x - D.x, G.player.y - D.y);
    if (dp > 340) {
      const surge = clamp((dp - 340) / 360, 0, 1);
      v *= 1 + surge * 0.58;
    }
  }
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
      const dpNow = hyp(P.x - D.x, P.y - D.y);
      if (dpNow > 440) G.farTimer += dt;
      else if (dpNow < 280) G.farTimer = Math.max(0, G.farTimer - dt * 1.5);
      if (G.farTimer >= 18 && D.aliveCount > 3 && dpNow > 120) {
        G.farTimer = 0; F.unlocked = true; F.cd = 0;
        if (startDragonFlight(D)) banner('🪽 DRAGON SCENTS YOUR GREED!', 2.2);
      } else if (F.unlocked) {
        F.cd -= dt;
        if (F.cd <= 0 && D.aliveCount > 3 && dpNow > 95) {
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

  for (let si = 0; si < D.segs.length; si++) {
    const sg = D.segs[si];
    if (!sg.alive) continue;
    sg.flash = Math.max(0, sg.flash - dt);
    sg.orbCd = Math.max(0, sg.orbCd - dt);
    if ((si & 1) === 0 && sg.hp < sg.max * 0.45 && Math.random() < dt * 2.2) {
      addPart({ x: sg.x + rnd(-6, 6), y: sg.y + rnd(-4, 4), z: (sg.z || 0) + 16, vx: rnd(-8, 8), vy: rnd(-6, 6), vz: rnd(24, 52), life: 0.42, max: 0.42, col: '#2a1610', size: 3.2, grav: -20, glow: false });
    }
    if (sg.burnT > 0) {
      sg.burnT -= dt;
      const dmg = sg.burnDps * dt * G.stats.dragonDamageMult;
      sg.burnAcc += dmg;
      if ((si % 3) === 0 && Math.random() < dt * 4.5) addPart({ x: sg.x, y: sg.y, z: (sg.z || 0) + 14 + Math.random() * 10, vx: rnd(-10, 10), vy: rnd(-8, 8), vz: rnd(40, 90), life: 0.36, max: 0.36, col: Math.random() < 0.5 ? '#ffb020' : '#ff5a10', size: 2.6, grav: -60, glow: true });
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
    if (Math.random() < dt * 16) burst(f.x, f.y, 16, 1, ['#ffaa20', '#ff4010'], 35, 0.24, 2.4, -20, true);
    if (f.friendly) {
      let hit = false;
      if (G.fx && G.fx.swap && G.fx.swap.active) {
        for (const tm of G.fx.swap.totems) {
          if (!tm.alive) continue;
          const dx = f.x - tm.x, dy = f.y - tm.y, lim = f.r + 24;
          if (dx * dx + dy * dy < lim * lim) { roastShrine(tm); hit = true; break; }
        }
      }
      if (!hit) {
        for (let ci = G.chests.length - 1; ci >= 0; ci--) {
          const c = G.chests[ci];
          if (c.locked) continue;
          const dx = f.x - c.x, dy = f.y - c.y, lim = f.r + c.r;
          if (dx * dx + dy * dy < lim * lim) { openChest(c); hit = true; break; }
        }
      }
      if (hit) { G.fireballs.splice(i, 1); continue; }
    } else if (!P.dead) {
      const dx = f.x - P.x, dy = f.y - P.y, lim = f.r + PR;
      if (dx * dx + dy * dy < lim * lim) {
        if (P.dashInvul > 0) {
          triggerCloseCall();
        } else {
          hurtPlayer(f.dmg, f);
          burst(f.x, f.y, 14, 12, ['#ff9a20', '#ff3a10', '#ffe066'], 160, 0.42, 3, 220, true);
          G.fireballs.splice(i, 1);
          continue;
        }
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
        addRing(h.x, h.y, 4, h.r + 8, 0.28, '255,110,25', true);
        burst(h.x, h.y, 6, 8, ['#ff7018', '#ffe066'], 110, 0.36, 2.6, -40, true);
      }
      continue;
    }
    h.life -= dt;
    if (Math.random() < dt * 6) addPart({ x: h.x + rnd(-h.r * 0.6, h.r * 0.6), y: h.y + rnd(-h.r * 0.6, h.r * 0.6), z: 4, vx: rnd(-8, 8), vy: rnd(-6, 6), vz: rnd(38, 80), life: 0.35, max: 0.35, col: Math.random() < 0.5 ? '#ffaa20' : '#ff4210', size: 2.6, grav: -40, glow: true });
    if (!P.dead && P.dashInvul <= 0 && (P.z || 0) <= 10) {
      const dx = h.x - P.x, dy = h.y - P.y, lim = h.r + PR - 4;
      if (dx * dx + dy * dy < lim * lim) hurtPlayer(hazDmg, h);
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
  addCombo('kill', sg.i === D.leader ? 120 : 45);
  if (sg.i === D.leader) triggerHitStop(0.045);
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
function canDamageChest(c) {
  return !c.locked || (G.fx && G.fx.titanT > 0);
}
function damageChest(c, amt, o) {
  o = o || {};
  if (c.locked) {
    const kc = KEY_COLORS[c.keyColor] || KEY_COLORS.ruby;
    if (!(G.fx && G.fx.titanT > 0)) {
      c.flash = 0.14; sfx('clang');
      burst(c.x, c.y, 18, 6, ['#e8f2ff', '#ffffff', kc.col], 145, 0.3, 2.2, 260, true);
      if (G.time > (c.hintT || 0)) {
        c.hintT = G.time + 1.2;
        addText(c.x, c.y - 24, `🔒 NEED ${kc.name.toUpperCase()} KEY`, kc.col, 15);
      }
      return;
    }
    // Titan Mode breaches armored vaults at 0.42x damage against ~3x HP (decreases noticeably slower than normal chests!)
    const d = amt * G.stats.chestDamageMult * 0.42;
    c.hp -= d; c.flash = 0.14; sfx('clang');
    addText(c.x + rnd(-6, 6), c.y - 20, (o.label || '') + String(Math.max(1, Math.round(d))) + (o.crit ? '!' : ''), o.crit ? '#ffe033' : kc.hi, o.crit ? 17 : 13);
    burst(c.x, c.y, 18, 7, ['#e8f2ff', '#ffbe4a', kc.col], 150, 0.34, 2.4, 280, true);
    if (c.hp <= 0) breakMetalChest(c);
    return;
  }
  const d = amt * G.stats.chestDamageMult;
  c.hp -= d; c.flash = 0.12;
  addText(c.x + rnd(-6, 6), c.y - 18, String(Math.max(1, Math.round(d))) + (o.crit ? '!' : ''), o.crit ? '#ffe033' : '#ffd9a0', o.crit ? 18 : 13);
  burst(c.x, c.y, 16, 5, ['#b3742d', '#ffd23a', '#fff2a8'], 110, 0.4, 2.2, 320, true);
  if (c.hp <= 0) openChest(c);
}
function hurtPlayer(amt, src) {
  const P = G.player, st = G.stats;
  if (P.dead || P.invul > 0 || P.dashInvul > 0 || G.state !== 'playing' || G.debug.god) return;
  if (Math.random() < st.dodge) { addText(P.x, P.y - 30, 'DODGE', '#9fffe0', 14); sfx('dodge'); P.invul = 0.35; addCombo('dodge', 30); return; }
  amt *= 1 - st.armor;
  P.lastHit = G.time; P.invul = 0.68; P.hurtT = 0.32;
  if (P.shield > 0) { const ab = Math.min(P.shield, amt); P.shield -= ab; amt -= ab; addText(P.x, P.y - 32, '-' + Math.round(ab), '#7fd0ff', 13); }
  if (amt > 0) { P.hp -= amt; addText(P.x, P.y - 32, '-' + Math.max(1, Math.round(amt)), '#ff5a4a', 16); }
  G.flash = 1; shake(7.5); triggerHitStop(0.05); sfx('hurt');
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
  for (const m of G.minions) {
    if (!m.alive || (exclude && exclude.includes(m))) continue;
    const d = hyp(m.x - x, m.y - y) - m.r; if (d < bd) { bd = d; best = m; }
  }
  for (const c of G.chests) {
    if (!canDamageChest(c) || (exclude && exclude.includes(c))) continue;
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
  for (const m of G.minions) {
    if (!m.alive) continue;
    const d = hyp(m.x - P.x, m.y - P.y) - m.r;
    if (d > st.range) continue;
    const sc = d * 0.88 - 8;
    if (sc < bs) { bs = sc; best = m; }
  }
  for (const c of G.chests) {
    if (!canDamageChest(c)) continue;
    const d = hyp(c.x - P.x, c.y - P.y) - c.r;
    if (d > st.range) continue;
    if (d < bs) { bs = d; best = c; }
  }
  return best;
}
function pickFirstPersonTarget() {
  const P = G.player, st = G.stats;
  const fx = Math.cos(G.fp.yaw), fy = Math.sin(G.fp.yaw);
  let best = null, bs = 1e9;
  const consider = (obj, r, prio) => {
    const dx = obj.x - P.x, dy = obj.y - P.y, dist = hyp(dx, dy);
    if (dist - r > st.range || dist < 1) return;
    const dot = (dx * fx + dy * fy) / dist;
    if (dot < 0.52) return;
    const sc = dist * (1.35 - dot * 0.6) - prio;
    if (sc < bs) { bs = sc; best = obj; }
  };
  for (const s of G.dragon.segs) if (s.alive) consider(s, s.r, s.i === G.dragon.leader ? 28 : 10);
  for (const m of G.minions) if (m.alive) consider(m, m.r, 14);
  for (const c of G.chests) if (canDamageChest(c)) consider(c, c.r, 0);
  return best;
}
function spawnBullet(a) {
  const P = G.player, st = G.stats, fx = G.fx;
  if (G.bullets.length >= 72) G.bullets.shift();
  const crit = Math.random() < st.critChance;
  const furyMult = (P.furyT > 0 ? 1.4 : 1) * (fx && fx.mirrorT > 0 ? 2 : 1) * (fx && fx.titanT > 0 ? 1.5 : 1);
  G.bullets.push({
    x: P.x + Math.cos(a) * 12, y: P.y + Math.sin(a) * 12, z: 15 + (P.z || 0), a, spd: st.bulletSpeed,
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
  const st = G.stats, D = G.dragon;
  let best = null, bd2 = 260 * 260;
  if (D && b.x >= D.minX - 270 && b.x <= D.maxX + 270 && b.y >= D.minY - 270 && b.y <= D.maxY + 270) {
    const segs = D.segs;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (!s.alive || b.hit.includes(s)) continue;
      const dx = s.x - b.x, dy = s.y - b.y, d2 = dx * dx + dy * dy;
      if (d2 < bd2) { bd2 = d2; best = s; }
    }
  }
  for (let i = 0; i < G.minions.length; i++) {
    const m = G.minions[i];
    if (!m.alive || b.hit.includes(m)) continue;
    const dx = m.x - b.x, dy = m.y - b.y, d2 = dx * dx + dy * dy;
    if (d2 < bd2) { bd2 = d2; best = m; }
  }
  for (let i = 0; i < G.chests.length; i++) {
    const c = G.chests[i];
    if (!canDamageChest(c) || b.hit.includes(c)) continue;
    const dx = c.x - b.x, dy = c.y - b.y, d2 = dx * dx + dy * dy;
    if (d2 < bd2) { bd2 = d2; best = c; }
  }
  if (!best) return;
  let da = Math.atan2(best.y - b.y, best.x - b.x) - b.a;
  while (da > PI) da -= TAU; while (da < -PI) da += TAU;
  if (Math.abs(da) > 1.4) return;
  const maxT = st.homing * 7 * dt;
  b.a += clamp(da, -maxT, maxT);
}
function findBulletHit(b) {
  let best = null, bd2 = 1e18, kind = '';
  const D = G.dragon, br = b.r;
  if (D) {
    const pad = br + 34;
    if (b.x >= D.minX - pad && b.x <= D.maxX + pad && b.y >= D.minY - pad && b.y <= D.maxY + pad) {
      const segs = D.segs;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (!s.alive || b.hit.includes(s)) continue;
        const dx = s.x - b.x, dy = s.y - b.y, lim = s.r + br;
        const d2 = dx * dx + dy * dy;
        if (d2 < lim * lim && d2 < bd2) { bd2 = d2; best = s; kind = 'seg'; }
      }
    }
  }
  for (let i = 0; i < G.minions.length; i++) {
    const m = G.minions[i];
    if (!m.alive || b.hit.includes(m)) continue;
    const dx = m.x - b.x, dy = m.y - b.y, lim = m.r + br;
    const d2 = dx * dx + dy * dy;
    if (d2 < lim * lim && d2 < bd2) { bd2 = d2; best = m; kind = 'minion'; }
  }
  for (let i = 0; i < G.chests.length; i++) {
    const c = G.chests[i];
    if (b.hit.includes(c)) continue;
    const dx = c.x - b.x, dy = c.y - b.y, lim = c.r + br;
    const d2 = dx * dx + dy * dy;
    if (d2 < lim * lim && d2 < bd2) { bd2 = d2; best = c; kind = 'chest'; }
  }
  return best ? { obj: best, kind } : null;
}
function chainFrom(sg, n, dmg) {
  const D = G.dragon, used = [sg]; let cur = sg, zapped = false;
  const segs = D.segs;
  for (let k = 0; k < n; k++) {
    let best = null, bd2 = 155 * 155;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (!s.alive || used.includes(s)) continue;
      const dx = s.x - cur.x, dy = s.y - cur.y, d2 = dx * dx + dy * dy;
      if (d2 < bd2) { bd2 = d2; best = s; }
    }
    if (!best) break;
    addArc(cur.x, cur.y, cur.z || 0, best.x, best.y, best.z || 0);
    used.push(best); damageSeg(best, dmg, { col: '#aee6ff' });
    zapped = true;
    cur = best;
  }
  if (zapped) sfx('zap');
}
function explode(x, y, rad, dmg, except) {
  const D = G.dragon, st = G.stats;
  addRing(x, y, 4, rad, 0.28, '255,150,40', true);
  burst(x, y, 12, 7, ['#ffb020', '#ff5a10', '#fff2a8'], 155, 0.36, 3, 300, true);
  sfx('boom');
  if (D) {
    const segs = D.segs;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (!s.alive || s === except) continue;
      const dx = s.x - x, dy = s.y - y, lim = rad + s.r;
      if (dx * dx + dy * dy <= lim * lim) damageSeg(s, dmg * 0.5 * st.dragonDamageMult, { col: '#ffb060' });
    }
  }
  for (let i = G.minions.length - 1; i >= 0; i--) {
    const m = G.minions[i];
    if (!m || !m.alive || m === except) continue;
    const dx = m.x - x, dy = m.y - y, lim = rad + m.r;
    if (dx * dx + dy * dy <= lim * lim) damageMinion(m, dmg * 0.65, { col: '#ffb060' });
  }
  for (let i = G.chests.length - 1; i >= 0; i--) {
    const c = G.chests[i];
    if (!c || c === except) continue;
    const dx = c.x - x, dy = c.y - y, lim = rad + c.r;
    if (dx * dx + dy * dy <= lim * lim) damageChest(c, dmg * 0.5);
  }
}
function onBulletHit(b, h) {
  const st = G.stats, D = G.dragon;
  b.hit.push(h.obj); sfx('hit');
  const hz = h.kind === 'seg' ? (h.obj.z || 0) + 14 : 14;
  burst(b.x, b.y, hz, 4, ['#fff2a8', '#ffffff', '#ffb020'], 130, 0.28, 2.2, 320, true);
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
  } else if (h.kind === 'minion') {
    const m = h.obj;
    damageMinion(m, b.dmg, { crit: b.crit });
    if (m.alive && st.burnDps > 0) { m.burnT = 3; m.burnDps = st.burnDps; }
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
  if (!G.bullets.length) return;
  const st = G.stats, D = G.dragon;
  if (D && D.segs) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let i = 0; i < D.segs.length; i++) {
      const s = D.segs[i]; if (!s.alive) continue;
      if (s.x < minX) minX = s.x; if (s.x > maxX) maxX = s.x;
      if (s.y < minY) minY = s.y; if (s.y > maxY) maxY = s.y;
    }
    D.minX = minX; D.maxX = maxX; D.minY = minY; D.maxY = maxY;
  }
  const flyZ = D && D.flight.mode !== 'ground' ? (D.z || 0) * 0.5 : 0;
  for (let bi = G.bullets.length - 1; bi >= 0; bi--) {
    const b = G.bullets[bi];
    if (st.homing > 0 && (G.bullets.length <= 6 || (((tickCounter + bi) & 1) === 0))) steerBullet(b, G.bullets.length <= 6 ? dt : dt * 2);
    const move = b.spd * dt, n = Math.min(3, Math.max(1, Math.ceil(move / 16))), sm = move / n;
    let ca = Math.cos(b.a), sa = Math.sin(b.a);
    let dead = false;
    for (let k = 0; k < n && !dead; k++) {
      b.x += ca * sm; b.y += sa * sm; b.left -= sm;
      if (flyZ > 0) b.z = lerp(b.z, 15 + flyZ, 0.04);
      const h = findBulletHit(b);
      if (h) {
        const prevA = b.a;
        if (onBulletHit(b, h)) dead = true;
        else if (b.a !== prevA) { ca = Math.cos(b.a); sa = Math.sin(b.a); }
      }
      if (b.left <= 0) dead = true;
      if (G.state !== 'playing') break;
    }
    b.trail.push(b.x, b.y, b.z); if (b.trail.length > 15) b.trail.splice(0, 3);
    if (dead || b.x < -100 || b.y < -100 || b.x > G.M.W + 100 || b.y > G.M.H + 100) G.bullets.splice(bi, 1);
  }
}

// ------------------------------------------------------------ player update & dash
function inputVector() {
  let ix = 0, iy = 0; const k = input.keys;
  if (k.a || k.arrowleft) ix -= 1; if (k.d || k.arrowright) ix += 1;
  if (k.w || k.arrowup) iy -= 1; if (k.s || k.arrowdown) iy += 1;
  if (input.joy) { ix += input.joy.vx; iy += input.joy.vy; }
  if (G.fx && G.fx.mirrorT > 0 && !G.fx.drone.active) {
    // Iso canvas is horizontally mirrored (-x), so keeping ix reverses visual L/R while -iy reverses visual U/D; FP flips both!
    if (G.fp.active) { ix = -ix; iy = -iy; }
    else { iy = -iy; }
  }
  const l = hyp(ix, iy); if (l > 1) { ix /= l; iy /= l; }
  return [ix, iy];
}
function triggerDash() {
  const P = G.player, fx = G.fx;
  if (!P || P.dead || G.state !== 'playing') return false;
  if (fx && fx.drone.active) {
    const h = G.dragon && G.dragon.segs[G.dragon.leader];
    return h && h.alive ? fireDroneStrike(h.x, h.y) : false;
  }
  if (fx && fx.swap.active) return spawnSwapFireball();
  if (P.dashCd > 0) return false;
  const [ix, iy] = inputVector();
  if (G.fp.active) {
    const dir = iy > 0.35 ? -1 : 1;
    P.dashDirX = Math.cos(G.fp.yaw) * dir;
    P.dashDirY = Math.sin(G.fp.yaw) * dir;
  } else {
    const l = hyp(ix, iy);
    if (l > 0.15) { P.dashDirX = ix / l; P.dashDirY = iy / l; }
    else {
      const fl = hyp(P.lastDirX, P.lastDirY) || 1;
      P.dashDirX = P.lastDirX / fl; P.dashDirY = P.lastDirY / fl;
    }
  }
  // Lava Grapple-Hook: zip up to 280px straight across open lava chasms to a distant walkway!
  if (fx && fx.grappleT > 0 && fx.riderT <= 0) {
    let bestX = null, bestY = null;
    for (let dist = 280; dist >= 64; dist -= 12) {
      const tx = P.x + P.dashDirX * dist, ty = P.y + P.dashDirY * dist;
      if (circleWalkable(G.M, tx, ty, PR, false) && !obstacleBlocked(tx, ty, P.x, P.y, true)) {
        bestX = tx; bestY = ty; break;
      }
    }
    if (bestX !== null) {
      fx.grappleLine = { x1: P.x, y1: P.y, x2: bestX, y2: bestY, life: 0.36, max: 0.36 };
      P.afterimages.push({ x: P.x, y: P.y, life: 0.28, max: 0.28 }, { x: (P.x + bestX) * 0.5, y: (P.y + bestY) * 0.5, life: 0.24, max: 0.24 });
      P.x = bestX; P.y = bestY;
      P.dashInvul = 0.5; P.dashCd = 1.1;
      sfx('grapple');
      burst(P.x, P.y, 12, 18, ['#7cf4ff', '#ffffff', '#38b8ff'], 180, 0.4, 3, 120, true);
      G.rings.push({ x: P.x, y: P.y, r: 4, max: 46, life: 0.28, maxLife: 0.28, col: '125,245,255' });
      addText(P.x, P.y - 34, '🪝 GRAPPLE ZIP!', '#8cf5ff', 15);
      return true;
    }
  }
  P.dashT = DASH_DUR; P.dashInvul = DASH_INVUL; P.dashCd = DASH_CD;
  addCombo('dash', 15);
  addDashTrail(P.x, P.y, P.z || 0, '#7cf4ff');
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
function canStand(x, y, ox, oy, ignoreDragon) { return circleWalkable(G.M, x, y, PR, !!ignoreDragon) && !obstacleBlocked(x, y, ox, oy, ignoreDragon); }
function movePlayer(dt) {
  const P = G.player, st = G.stats, M = G.M, fx = G.fx;
  if (fx && (fx.riderT > 0 || fx.drone.active)) { P.moving = false; return; }
  const dashing = P.dashT > 0;
  const airborne = (P.z || 0) > 2;
  const highJump = (P.z || 0) > 14;
  let ix, iy;
  if (fx && fx.swap.active) {
    // During Soul-Swap, the blue stickman safely auto-kites away from the dragon head!
    const D = G.dragon;
    const dx = P.x - D.x, dy = P.y - D.y, l = hyp(dx, dy) || 1;
    ix = dx / l * 0.7; iy = dy / l * 0.7;
  } else if (dashing) {
    ix = P.dashDirX; iy = P.dashDirY;
  } else if (G.fp.active) {
    const [rx, ry] = inputVector();
    if (Math.abs(rx) > 0.05) G.fp.yaw += rx * 2.55 * dt;
    const fwd = -ry;
    ix = Math.cos(G.fp.yaw) * fwd;
    iy = Math.sin(G.fp.yaw) * fwd;
  } else {
    [ix, iy] = inputVector();
  }
  const boost = (dashing ? DASH_MULT : 1) * (P.adrenalineT > 0 ? 1.25 : 1) * (fx && fx.titanT > 0 ? 1.15 : 1) * (airborne ? 1.45 : 1);
  const sp = st.moveSpeed * boost;
  const dx = ix * sp * dt, dy = iy * sp * dt;
  P.moving = hyp(ix, iy) > 0.1;
  if (P.moving) {
    P.walk += dt * (dashing ? 20 : 12);
    P.lastDirX = ix; P.lastDirY = iy;
    if (G.fp.active) G.fp.bob += dt * (dashing ? 16 : 11);
  }
  if (dashing) {
    addDashTrail(P.x, P.y, P.z || 0, fx && fx.titanT > 0 ? '#ffbe4a' : '#7cf4ff');
    if (Math.random() < 0.75) {
      P.afterimages.push({ x: P.x, y: P.y, life: 0.24, max: 0.24 });
      if (P.afterimages.length > 10) P.afterimages.shift();
    }
  } else if (P.moving && !airborne) {
    P.stepDustT -= dt;
    if (P.stepDustT <= 0) {
      P.stepDustT = 0.16;
      if (fx && fx.titanT > 0) shake(1.6);
      G.parts.push({ x: P.x + rnd(-4, 4), y: P.y + rnd(-2, 2), z: 2, vx: -ix * 18 + rnd(-8, 8), vy: -iy * 12 + rnd(-6, 6), vz: rnd(12, 26), life: 0.32, max: 0.32, col: '#b8947a', size: fx && fx.titanT > 0 ? 4.5 : 2.6, grav: 40, glow: false });
    }
  }
  // While airborne from Jump [J], soar freely across open lava voids between ANY pathways on the map!
  if (airborne) {
    P.x = clamp(P.x + dx, MARGIN + PR, M.W - MARGIN - PR);
    P.y = clamp(P.y + dy, MARGIN + PR, M.H - MARGIN - PR);
    return;
  }
  const ox = P.x, oy = P.y;
  const gapPass = dashing;
  const ignoreObs = dashing || highJump || (fx && fx.titanT > 0);
  const tryAxis = (ax, amt) => {
    if (!amt) return true;
    const nx = ax === 0 ? P.x + amt : P.x, ny = ax === 1 ? P.y + amt : P.y;
    if (circleWalkable(M, nx, ny, PR, gapPass) && !obstacleBlocked(nx, ny, P.x, P.y, ignoreObs)) { P.x = nx; P.y = ny; return true; }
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
        if (circleWalkable(M, P.x + mx, P.y + my, PR, gapPass)) { P.x += mx; P.y += my; return; }
      }
    }
  };
  if (!highJump) for (const c of G.chests) if (!(fx && fx.titanT > 0 && !c.locked)) push(c);
  if (!ignoreObs) for (const s of G.dragon.segs) if (s.alive && (s.z || 0) < 26) push(s);
  if (!circleWalkable(M, P.x, P.y, PR, gapPass)) {
    if (circleWalkable(M, ox, oy, PR, gapPass)) { P.x = ox; P.y = oy; }
    else if (walkable(M, P.x, P.y, true)) {
      // Standing on a collapsed lava bridge or flooded corridor — handled smoothly by updateBridges/updateAnomalies!
    } else {
      const nn = nearestNode(M, P.x, P.y); P.x = nodeX(M, nn); P.y = nodeY(M, nn);
    }
  }
}
function updatePlayer(dt) {
  const P = G.player, st = G.stats, cfg = diffCfg(), lcfg = curLvl(), fx = G.fx;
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

  // aim & shoot (paused in Orbital Drone or Soul-Swap modes)
  if (!(fx && (fx.drone.active || fx.swap.active))) {
    let ang = null, hasTarget = false;
    if (G.fp.active) {
      const t = pickFirstPersonTarget();
      G.fp.target = t;
      if (t) {
        let tx = t.x, ty = t.y;
        if (t.vx !== undefined) {
          const tt = hyp(tx - P.x, ty - P.y) / st.bulletSpeed;
          tx += t.vx * tt * 0.7; ty += t.vy * tt * 0.7;
        }
        ang = Math.atan2(ty - P.y, tx - P.x); hasTarget = true;
      } else if (input.mouseDown && input.mouseIn && !input.touchActive) {
        ang = G.fp.yaw; hasTarget = true;
      } else {
        ang = G.fp.yaw;
      }
    } else if (input.mouseDown && input.mouseIn && !input.touchActive) {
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
    const frMult = (P.adrenalineT > 0 ? 1.3 : 1) * (P.furyT > 0 ? 1.55 : 1) * (fx && fx.riderT > 0 ? 1.6 : 1);
    P.fireCd -= dt;
    if (hasTarget && P.fireCd <= 0) {
      fireVolley(ang);
      P.fireCd = 1 / (st.fireRate * frMult);
    } else if (P.fireCd < -0.2) P.fireCd = 0;
  }

  // orbitals
  P.orbA += dt * 4.5;
  const no = st.orbitals;
  for (let k = 0; k < no; k++) {
    const a = P.orbA + (k * TAU) / no, ox = P.x + Math.cos(a) * 44, oy = P.y + Math.sin(a) * 44;
    for (const s of G.dragon.segs) {
      if (!s.alive || s.orbCd > 0 || (s.z || 0) >= 34) continue;
      if (hyp(s.x - ox, s.y - oy) < s.r + 10) { s.orbCd = 0.35; damageSeg(s, st.damage * 0.7 * st.dragonDamageMult, { col: '#d8f2ff' }); sfx('hit'); }
    }
    for (const m of G.minions.slice()) {
      if (!m.alive || m.orbCd > 0) continue;
      if (hyp(m.x - ox, m.y - oy) < m.r + 10) { m.orbCd = 0.35; damageMinion(m, st.damage * 0.8, { col: '#d8f2ff' }); sfx('hit'); }
    }
    for (const c of G.chests.slice()) {
      if (!canDamageChest(c) || (c.orbCd || 0) > G.time) continue;
      if (hyp(c.x - ox, c.y - oy) < c.r + 10) { c.orbCd = G.time + 0.35; damageChest(c, st.damage * 0.7); }
    }
  }

  // grounded dragon contact (skipped while jumping high, Titan stomping, Dragon-Riding, Drone or Soul-Swap!)
  const immuneContact = (P.z || 0) > 16 || (fx && (fx.titanT > 0 || fx.riderT > 0 || fx.swap.active || fx.drone.active));
  if (!P.dead && P.dashInvul <= 0 && !immuneContact) {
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
  return `LVL ${G.level} (Best ${G.bestLevel}) · ${df} &nbsp;·&nbsp; ⭐ ${Math.round(G.score).toLocaleString()} &nbsp;·&nbsp; ⏱ ${fmtTime(G.time)} &nbsp;·&nbsp; 🐉 ${G.kills}/${sc} &nbsp;·&nbsp; 🧰 ${G.opened}`;
}
function recordRunStats(isDeath) {
  HISTORY.totalRuns++;
  HISTORY.totalKills += G.kills;
  HISTORY.totalChests += G.opened;
  if (isDeath) HISTORY.deaths++;
  if (G.score > HISTORY.bestScore) HISTORY.bestScore = Math.round(G.score);
  if (G.bestLevel > HISTORY.bestLevel) HISTORY.bestLevel = G.bestLevel;
  saveHistory();
}
function winGame() {
  if (G.state === 'ending' || G.state === 'win') return;
  G.score += 500 * G.level;
  if (G.level + 1 > G.bestLevel) {
    G.bestLevel = G.level + 1;
    try { localStorage.setItem('dragon_run_best_lvl', String(G.bestLevel)); } catch (e) { /* ignore */ }
  }
  const newlyUnlocked = checkCharUnlocks(G.level);
  recordRunStats(false);
  renderCharGrid();
  G.state = 'ending'; G.endKind = 'win'; G.endT = 1.6; sfx('win'); shake(12);
  const unlockMsg = newlyUnlocked.length ? ` · UNLOCKED ${newlyUnlocked[0].emoji} ${newlyUnlocked[0].name.toUpperCase()}!` : '';
  banner(`🏆 LEVEL ${G.level} CLEARED!${unlockMsg}`, 2.4);
}
function loseGame() {
  if (G.state === 'ending' || G.state === 'over') return;
  recordRunStats(true);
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
    G.state = 'over'; $('overstats').innerHTML = statsLine();
    const bs = $('histBestScore'), bl = $('histBestLevel'), hd = $('histDeaths');
    if (bs) bs.textContent = Math.round(HISTORY.bestScore).toLocaleString();
    if (bl) bl.textContent = String(HISTORY.bestLevel);
    if (hd) hd.textContent = String(HISTORY.deaths);
    showScreen('gameover');
  }
  $('banner').classList.remove('on');
  try {
    window.dispatchEvent(new CustomEvent('dragonrun:runend', {
      detail: {
        kind: G.endKind,
        victory: G.endKind === 'win',
        score: Math.round(G.score || 0),
        level: G.level || 1,
        charId: (G.player && G.player.charId) || G.charId || 'default',
        opened: G.opened || 0,
        diff: G.difficulty || 'normal',
      },
    }));
  } catch (e) { /* ignore */ }
}
function startGame() {
  if (window.__onlineLocked) return;
  newGame(false, false); G.state = 'playing'; showScreen(null); setPlayingClass(true); updateHUD(true);
}
function nextLevel() {
  if (window.__onlineLocked) return;
  G.level = (G.level || 1) + 1;
  if (G.level > G.bestLevel) {
    G.bestLevel = G.level;
    try { localStorage.setItem('dragon_run_best_lvl', String(G.bestLevel)); } catch (e) { /* ignore */ }
  }
  newGame(false, true); G.state = 'playing'; showScreen(null); setPlayingClass(true); updateHUD(true);
}
function drawCard(isVault) {
  const ups = getUpgrades();
  const deckKey = isVault ? 'vaultDeck' : 'deck';
  let deck = G[deckKey];
  if (!deck || !deck.length) {
    deck = [];
    for (let i = 0; i < ups.length; i++) {
      const isMythic = ups[i].tier === 'mythic';
      if (isVault ? isMythic : !isMythic) deck.push(i);
    }
    if (!deck.length) for (let i = 0; i < ups.length; i++) deck.push(i);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    G[deckKey] = deck;
  }
  return deck.pop();
}
function tierLabel(tier) {
  if (tier === 'mythic') return '👑 MYTHIC · TOP 20%';
  if (tier === 'rare') return '★ RARE';
  return 'COMMON';
}
function showUpgrade() {
  const ups = getUpgrades();
  const mult = G.pendingQueue.length ? G.pendingQueue[0] : 1;
  const isVault = mult > 1;
  const a = drawCard(isVault); let b = drawCard(isVault);
  if (b === a) { const alt = drawCard(isVault); G[isVault ? 'vaultDeck' : 'deck'].unshift(b); b = alt; }
  G.offers = [a, b];
  const ut = $('upTitle'), us = $('upSub');
  if (ut) ut.textContent = isVault ? '🔐 Colored Vault Unlocked!' : '🧰 Treasure Found!';
  if (us) us.textContent = isVault ? 'Top 20% MYTHIC Relics — 2× POWER BONUS!' : 'Choose one relic upgrade (Common & Rare)';
  const box = $('cards'); box.innerHTML = '';
  G.offers.forEach((ui, i) => {
    const u = ups[ui], have = G.picks[u.id] || 0, tier = u.tier || 'common';
    const el = document.createElement('button');
    el.className = `card tier-${tier}`;
    el.innerHTML = `<span class="tier"></span><span class="em"></span><span class="nm"></span><span class="ds"></span><span class="lv"></span><span class="ky">KEY ${i + 1}</span>`;
    el.querySelector('.tier').textContent = tierLabel(tier);
    el.querySelector('.em').textContent = u.emoji;
    el.querySelector('.nm').textContent = (isVault ? '2× ' : '') + u.name;
    el.querySelector('.ds').textContent = u.desc;
    el.querySelector('.lv').textContent = isVault ? `Vault Bonus: Applies TWICE!` : (have ? `Stacked ×${have}` : 'New Relic');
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
  const mult = G.pendingQueue.length ? G.pendingQueue.shift() : 1;
  for (let k = 0; k < mult; k++) applyUpgrade(up);
  G.pending = Math.max(0, G.pending - 1); sfx('pick');
  addText(G.player.x, G.player.y - 40, (mult > 1 ? '2× ' : '') + up.emoji + ' ' + up.name, up.tier === 'mythic' ? '#f3b8ff' : '#ffe066', mult > 1 ? 18 : 16);
  G.offers = null; G.player.invul = Math.max(G.player.invul, 0.8);
  if (G.pending > 0) { showUpgrade(); return; }
  G.state = 'playing'; showScreen(null); updateHUD(true);
}
function renderUpgradeChips() {
  const box = $('upgrades');
  if (!box) return;
  box.innerHTML = '';
  const ups = getUpgrades();
  const tierRank = { mythic: 0, rare: 1, common: 2 };
  const active = [];
  let totalStacks = 0;
  for (const id in G.picks) {
    const cnt = G.picks[id] | 0;
    if (cnt <= 0) continue;
    const u = ups.find((x) => x.id === id);
    if (!u) continue;
    totalStacks += cnt;
    active.push({ u, cnt, r: tierRank[u.tier || 'common'] ?? 2 });
  }
  active.sort((a, b) => a.r - b.r || b.cnt - a.cnt);
  const expanded = !!G._upgradesExpanded;
  box.classList.toggle('expanded', expanded);
  const MAX_COMPACT = 4;
  const shown = expanded ? active : active.slice(0, MAX_COMPACT);
  for (let i = 0; i < shown.length; i++) {
    const { u, cnt } = shown[i];
    const el = document.createElement('div');
    el.className = `chip tier-${u.tier || 'common'}`;
    el.title = `[${(u.tier || 'common').toUpperCase()}] ${u.name} — ${u.desc}`;
    el.textContent = u.emoji;
    const b = document.createElement('b');
    b.textContent = '×' + cnt;
    el.appendChild(b);
    box.appendChild(el);
  }
  const hidden = active.length - shown.length;
  if (hidden > 0 || (expanded && active.length > MAX_COMPACT)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip chip-more';
    btn.title = expanded ? 'Collapse power-ups bar' : `Show all ${active.length} relics (${totalStacks} total stacks)`;
    btn.textContent = expanded ? '▲ Hide' : `⚡ +${hidden} (${totalStacks}×)`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      G._upgradesExpanded = !G._upgradesExpanded;
      renderUpgradeChips();
    });
    box.appendChild(btn);
  }
}
function renderKeyRing() {
  const box = $('keyring'), P = G.player;
  if (!box || !P || !P.keys) return;
  box.innerHTML = '';
  for (const k of KEY_COLOR_IDS) {
    const cnt = P.keys[k] || 0;
    if (cnt <= 0) continue;
    const kc = KEY_COLORS[k];
    const el = document.createElement('span');
    el.className = 'keypill';
    el.style.borderColor = kc.col;
    el.style.color = kc.hi;
    el.title = `${kc.name} Key — walk up to a ${kc.name} Metal Vault to unlock!`;
    el.textContent = `🔑${cnt > 1 ? '×' + cnt : ''}`;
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

  const fb = $('fpbadge');
  if (fb) {
    fb.classList.toggle('on', G.fp.active);
    if (G.fp.active) setTxt(fb, `👁️ FIRST-PERSON · ${Math.ceil(G.fp.t)}s [V]`);
  }
  const fxb = $('fxbadge');
  if (fxb && G.fx) {
    const fx = G.fx;
    let txt = '';
    if (fx.drone.active) txt = `🛰️ DRONE STRIKES: ${fx.drone.shots} · ${Math.ceil(fx.drone.t)}s [CLICK/SPACE]`;
    else if (fx.swap.active) txt = `🔥 BE THE DRAGON · ${Math.ceil(fx.swap.t)}s (⛩️ ${fx.swap.totems.filter((t) => t.alive).length} left)`;
    else if (fx.riderT > 0) txt = `🐉 DRAGON-RIDER · ${Math.ceil(fx.riderT)}s`;
    else if (fx.floodWarn > 0) txt = `🌋 MAGMA FLOOD IN ${Math.ceil(fx.floodWarn)}s!`;
    else if (fx.floodT > 0) txt = `🌋 MAGMA FLOOD · ${Math.ceil(fx.floodT)}s (DASH ISLANDS!)`;
    else if (fx.eclipseT > 0) txt = `🔦 VOLCANIC ECLIPSE · ${Math.ceil(fx.eclipseT)}s`;
    else if (fx.chronoT > 0) txt = `⏳ BULLET-TIME · ${Math.ceil(fx.chronoT)}s`;
    else if (fx.titanT > 0) txt = `🦖 TITAN MODE · ${Math.ceil(fx.titanT)}s`;
    else if (fx.mirrorT > 0) txt = `🪞 MIRROR (REVERSED · 2× DMG) · ${Math.ceil(fx.mirrorT)}s`;
    else if (fx.grappleT > 0) txt = `🪝 LAVA GRAPPLE · ${Math.ceil(fx.grappleT)}s [SPACE]`;
    else if (fx.clone) txt = `👥 SHADOW CLONE · ${Math.ceil(fx.clone.life)}s`;
    fxb.classList.toggle('on', !!txt);
    if (txt) setTxt(fxb, txt);
  }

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

  // Jump charge diamond pips (3 charges)
  const jp = $('jumpcharges'), jb = $('jumpbtn');
  if (jp && P.jumpCd) {
    let readyCnt = 0, sig = '';
    for (let i = 0; i < P.jumpCd.length; i++) {
      const r = P.jumpCd[i] <= 0;
      if (r) readyCnt++;
      sig += r ? '1' : '0';
    }
    if (jp._sig !== sig) {
      jp._sig = sig;
      jp.innerHTML = '';
      for (let i = 0; i < P.jumpCd.length; i++) {
        const d = document.createElement('span');
        d.className = 'jump-pip' + (P.jumpCd[i] <= 0 ? '' : ' cd');
        jp.appendChild(d);
      }
    }
    if (jb) jb.classList.toggle('empty', readyCnt === 0);
    setTxt($('jumpcnt'), String(readyCnt));
  }
}
function applyGraphicsSetting() {
  maxDpr = SETTINGS.graphics === 'low' ? 0.78 : SETTINGS.graphics === 'medium' ? 0.95 : 1.15;
  resize();
}
function syncSettingsUI() {
  const sv = $('sfxVol'), sl = $('sfxVal'), gq = $('graphicsQual'), sm = $('showMinimap'), sc = $('showCombo');
  if (sv) sv.value = String(SETTINGS.sfxVolume);
  if (sl) sl.textContent = Math.round(SETTINGS.sfxVolume * 100) + '%';
  if (gq) gq.value = SETTINGS.graphics;
  if (sm) sm.value = String(!!SETTINGS.showMinimap);
  if (sc) sc.value = String(!!SETTINGS.showCombo);
}
function openSettings() {
  syncSettingsUI();
  showScreen('settings');
}
function saveSettingsFromUI() {
  const sv = $('sfxVol'), gq = $('graphicsQual'), sm = $('showMinimap'), sc = $('showCombo');
  if (sv) SETTINGS.sfxVolume = clamp(parseFloat(sv.value) || 0, 0, 1);
  if (gq) SETTINGS.graphics = gq.value || 'high';
  if (sm) SETTINGS.showMinimap = sm.value === 'true';
  if (sc) SETTINGS.showCombo = sc.value === 'true';
  saveSettings();
  applyGraphicsSetting();
  showScreen(G.state === 'paused' ? 'pause' : null);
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
  setLevel(n) { G.level = Math.max(1, n | 0); newGame(false, true); G.state = 'playing'; showScreen(null); setPlayingClass(true); updateHUD(true); },
  toggleFP(force) { return toggleFirstPerson(force); },
  triggerAnomaly(id) { return triggerAnomaly(id); },
  fireDroneStrike(wx, wy) { return fireDroneStrike(wx, wy); },
  spawnKey(col) { const P = G.player; return spawnPickup(P.x + 56, P.y, 'key_' + (col || 'ruby'), true); },
  spawnMetalChest(col) { const P = G.player; const c = makeChest(P.x + 84, P.y, col || 'ruby'); G.chests.push(c); return c; },
  spawnMinion(type) { return spawnMinion(type); },
  jump() { return triggerJump(); },
  selectCharacter(id) { return selectCharacter(id); },
  unlockAllChars() { for (const id of CHAR_IDS) if (!HISTORY.unlockedChars.includes(id)) HISTORY.unlockedChars.push(id); saveHistory(); renderCharGrid(); },
  setSeedMode(mode, str) { G.seedMode = mode; G.customSeedStr = str || ''; },
  SETTINGS, HISTORY, CHARACTERS,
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
  pickAutoTarget, update, updateBridges, updateAnomalies, makeChest, openChest, unlockMetalChest, breakMetalChest,
  toggleFirstPerson, triggerAnomaly, fireDroneStrike, triggerDash, triggerJump, startDragonFlight,
  usePotion, useActiveItem, giveItem, nextLevel, spawnMinion, damageMinion, addCombo, checkBossPhases,
  isSolidTile, walkable,
};

// ============================================================ update
function updateBridges(dt) {
  const M = G.M, P = G.player;
  if (!M || !M.bridges || !M.bridges.length) return;
  const tr = 0.36;
  for (let i = 0; i < M.bridges.length; i++) {
    const b = M.bridges[i];
    const u = (G.time + b.phase) % b.cycle;
    const upDur = Math.max(1.2, b.cycle - b.warnDur - b.downDur);
    if (u < upDur) {
      b.state = 'up'; b.open = false; b.shift = 0; b.warnFrac = 0; b.warned = false;
    } else if (u < upDur + b.warnDur) {
      b.state = 'warn'; b.open = false; b.shift = 0;
      b.warnFrac = (u - upDur) / b.warnDur;
      if (!b.warned) {
        b.warned = true;
        if (P) {
          const dx = b.cx - P.x, dy = b.cy - P.y;
          if (dx * dx + dy * dy < 260 * 260) sfx('bridge');
        }
      }
      if (P && Math.random() < dt * 5) {
        const dx = b.cx - P.x, dy = b.cy - P.y;
        if (dx * dx + dy * dy < 320 * 320) {
          addPart({ x: b.cx + rnd(-22, 22), y: b.cy + rnd(-22, 22), z: 2, vx: rnd(-10, 10), vy: rnd(-10, 10), vz: rnd(26, 60), life: 0.35, max: 0.35, col: Math.random() < 0.5 ? '#ffaa22' : '#ff4d12', size: 2.5, grav: -30, glow: true });
        }
      }
    } else {
      const dT = u - (upDur + b.warnDur);
      b.state = 'down'; b.warnFrac = 0;
      b.shift = dT < tr ? dT / tr : (dT > b.downDur - tr ? Math.max(0, (b.downDur - dT) / tr) : 1);
      b.open = b.shift > 0.38;
    }
  }
  // If player isn't mid-dash or mid-jump and ends up over a retracted lava gap: clutch-land if dash-invul, else sear & bounce safely!
  const skipCollapse = (P && (P.z || 0) > 6) || (G.fx && (G.fx.riderT > 0 || G.fx.swap.active || G.fx.drone.active));
  if (P && !P.dead && !skipCollapse && P.dashT <= 0 && !walkable(M, P.x, P.y, false) && walkable(M, P.x, P.y, true)) {
    const tx = Math.floor((P.x - MARGIN) / T), ty = Math.floor((P.y - MARGIN) / T);
    const bi = M.bridgeMap[ty * M.tw + tx];
    const br = bi >= 0 ? M.bridges[bi] : null;
    if (br && br.open) {
      let targetId = nearestNode(M, P.x, P.y);
      const ax = nodeX(M, br.a), ay = nodeY(M, br.a), bx = nodeX(M, br.b), by = nodeY(M, br.b);
      if (P.dashInvul > 0) {
        const da = (ax - P.x) * P.dashDirX + (ay - P.y) * P.dashDirY;
        const db = (bx - P.x) * P.dashDirX + (by - P.y) * P.dashDirY;
        targetId = da >= db ? br.a : br.b;
        P.x = nodeX(M, targetId); P.y = nodeY(M, targetId);
        addText(P.x, P.y - 38, '💨 GAP LEAP!', '#7cf4ff', 16);
        G.rings.push({ x: P.x, y: P.y, r: 4, max: 36, life: 0.25, maxLife: 0.25, col: '110,235,255' });
        return;
      }
      targetId = hyp(ax - P.x, ay - P.y) <= hyp(bx - P.x, by - P.y) ? br.a : br.b;
      const sx = P.x, sy = P.y;
      P.x = nodeX(M, targetId); P.y = nodeY(M, targetId);
      hurtPlayer(Math.round(20 * curLvl().dmgMult));
      burst(sx, sy, 6, 22, ['#ff6014', '#ffe066', '#ff2800'], 190, 0.55, 3.2, 200, true);
      addText(P.x, P.y - 38, '🔥 BRIDGE COLLAPSED!', '#ff8c3a', 17);
    }
  }
}

function updateEmbers(dt) {
  const target = SETTINGS.graphics === 'low' ? 10 : SETTINGS.graphics === 'medium' ? 16 : 22;
  while (G.embers.length < target) {
    G.embers.push({
      x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05,
      s: 1.5 + Math.random() * 2.5, p: Math.random() * 6, par: 0.25 + Math.random() * 0.75,
    });
  }
  if (G.embers.length > target) G.embers.length = target;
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
  const P = G.player, D = G.dragon, fx = G.fx;
  if (!P) return;
  const focus = (fx && fx.swap.active && D) ? D : P;
  const tx = focus.x + SKX * focus.y, ty = SKY * focus.y - 12;
  const f = Math.min(1, dt * 6.5); G.cam.x += (tx - G.cam.x) * f; G.cam.y += (ty - G.cam.y) * f;
  if (G.bannerT > 0) { G.bannerT -= dt; if (G.bannerT <= 0 && G.grace <= 0) $('banner').classList.remove('on'); }
  if (G.state === 'ending') {
    stepEffects(dt); G.endT -= dt; if (G.endT <= 0) finishEnding(); return;
  }
  if (G.state !== 'playing') return;
  G.time += dt;
  if (G.fp.active) {
    G.fp.t -= dt;
    if (G.fp.t <= 0) toggleFirstPerson(false);
  }
  if (G.grace > 0) {
    G.grace -= dt;
    if (G.grace > 0) { G.bannerT = 1; const t = `Level ${G.level} awakens in ` + Math.ceil(G.grace); const b = $('banner'); if (b.textContent !== t) b.textContent = t; b.classList.add('on'); }
    else { banner(`🐉 ${curLvl().name} hunts!`, 2.0); sfx('roar'); }
  }
  const worldScale = (fx && fx.chronoT > 0) ? 0.25 : ((fx && fx.drone.active) ? 0.35 : 1);
  const worldDt = dt * worldScale;
  updateJump(dt);
  updateBridges(worldDt);
  if (G.state !== 'playing') return;
  updatePlayer(dt);
  if (G.state !== 'playing') return;
  updatePickups(dt);
  updateAnomalies(dt);
  if (G.state !== 'playing') return;
  updateDragon(fx && fx.swap.active ? dt * 1.45 : worldDt);
  if (G.state !== 'playing') return;
  checkBossPhases();
  updateMinions(worldDt);
  if (G.state !== 'playing') return;
  updateFireballsAndHazards(fx && fx.swap.active ? dt : worldDt);
  if (G.state !== 'playing') return;
  updateBullets(dt);
  updateCombo(dt);
  updateDashTrail(dt);
  for (const c of G.chests) c.flash = Math.max(0, c.flash - dt);
  G.chestTimer -= dt;
  let openWood = 0;
  for (const c of G.chests) if (!c.locked) openWood++;
  if (openWood < 2) G.chestTimer = Math.min(G.chestTimer, 3.0);
  if (G.chestTimer <= 0) { if (openWood < 6) spawnChest(); G.chestTimer = 17; }
  G.pickupTimer -= dt;
  if (G.pickupTimer <= 0) {
    spawnMapPickup();
    G.pickupTimer = 13;
  }
  stepEffects(dt);
  if (G.pending > 0 && G.state === 'playing' && !(fx && (fx.swap.active || fx.drone.active))) showUpgrade();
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
  SPR.glowRuby = mkGlow('rgba(255,95,120,0.8)', 'rgba(255,40,65,0.32)', 'rgba(180,10,30,0)');
  SPR.glowPurple = mkGlow('rgba(225,155,255,0.85)', 'rgba(165,70,255,0.34)', 'rgba(90,15,180,0)');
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

  // 3) 3D ornate wooden treasure chest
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

  // 3b) Heavy riveted Armored Metal Vault chests (color-coded for Ruby, Cobalt, Emerald keys!)
  SPR.metalChest = {};
  for (const keyId of KEY_COLOR_IDS) {
    const kc = KEY_COLORS[keyId];
    SPR.metalChest[keyId] = makeCanvas(76, 72, (g) => {
      g.translate(38, 65);
      const w = 24;
      // Brushed gunmetal steel body
      const bg = g.createLinearGradient(-w, -22, w, 0);
      bg.addColorStop(0, '#727e91'); bg.addColorStop(0.45, '#465061'); bg.addColorStop(1, '#262d38');
      g.fillStyle = bg; g.strokeStyle = '#141922'; g.lineWidth = 1.8;
      g.beginPath(); g.rect(-w, -21, w * 2, 20); g.fill(); g.stroke();
      // Armored angled steel lid
      const lg = g.createLinearGradient(0, -44, 0, -20);
      lg.addColorStop(0, '#9aa8bd'); lg.addColorStop(0.5, '#59667a'); lg.addColorStop(1, '#313a47');
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(-w, -21); g.lineTo(-w + 4, -39); g.lineTo(w - 4, -39); g.lineTo(w, -21); g.closePath(); g.fill(); g.stroke();
      // Glowing colored energy seam along lid
      g.strokeStyle = kc.col; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(-w + 2, -21); g.lineTo(w - 2, -21); g.stroke();
      // Heavy colored-trim reinforcement straps with steel rivets
      g.fillStyle = kc.dark; g.strokeStyle = kc.col; g.lineWidth = 1.3;
      for (const bx of [-w + 4, w - 10]) { g.beginPath(); g.rect(bx, -38, 6, 36); g.fill(); g.stroke(); }
      g.fillStyle = '#dce6f5';
      for (const rx of [-w + 7, w - 7]) for (const ry of [-33, -14, -5]) { g.beginPath(); g.arc(rx, ry, 1.4, 0, TAU); g.fill(); }
      // Central glowing colored armored padlock plate
      g.fillStyle = kc.dark; g.strokeStyle = kc.hi; g.lineWidth = 1.8;
      g.beginPath(); g.arc(0, -28, 5, PI, 0); g.stroke();
      g.fillStyle = kc.col; g.strokeStyle = '#180c10'; g.lineWidth = 1.3;
      g.beginPath(); g.rect(-7, -27, 14, 14); g.fill(); g.stroke();
      // Keyhole
      g.fillStyle = '#14090d';
      g.beginPath(); g.arc(0, -21.5, 2.3, 0, TAU); g.fill();
      g.fillRect(-1.3, -21, 2.6, 5.2);
    });
  }

  // 4) pre-rendered 3D Shifting / Collapsing Lava Bridge slabs (56x56 world -> 80x76 oblique sprite)
  const mkBridge = (warn) => makeCanvas(82, 78, (g) => {
    g.translate(4, 4);
    const W = T * 2, X = (x, y) => x + SKX * y, Y = (y, z) => SKY * y - z;
    const quad = (a, b, c, d) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); };
    // South cliff face
    const wg = g.createLinearGradient(0, Y(W, 0), 0, Y(W, -DEPTH));
    wg.addColorStop(0, warn ? '#853816' : '#4a352b');
    wg.addColorStop(0.55, warn ? '#b84812' : '#30201a');
    wg.addColorStop(1, warn ? '#ff9d28' : '#b84a18');
    g.fillStyle = wg;
    quad([X(0, W), Y(W, 0)], [X(W, W), Y(W, 0)], [X(W, W), Y(W, -DEPTH)], [X(0, W), Y(W, -DEPTH)]); g.fill();
    // West cliff face
    const sg = g.createLinearGradient(0, Y(W, 0), 0, Y(W, -DEPTH));
    sg.addColorStop(0, warn ? '#63260e' : '#31211b');
    sg.addColorStop(1, warn ? '#d96416' : '#853616');
    g.fillStyle = sg;
    quad([X(0, 0), Y(0, 0)], [X(0, W), Y(W, 0)], [X(0, W), Y(W, -DEPTH)], [X(0, 0), Y(0, -DEPTH)]); g.fill();
    // Top stone slab (distinct iron-rimmed volcanic drawbridge look!)
    g.fillStyle = warn ? '#7a3316' : '#4b3b34';
    quad([X(0, 0), Y(0, 0)], [X(W, 0), Y(0, 0)], [X(W, W), Y(W, 0)], [X(0, W), Y(W, 0)]); g.fill();
    // Cross-seams & glowing magma rune fissures
    g.strokeStyle = warn ? '#ffe366' : 'rgba(255,148,46,0.68)';
    g.lineWidth = warn ? 2.4 : 1.5;
    g.beginPath();
    g.moveTo(X(W * 0.5, 4), Y(4, 0)); g.lineTo(X(W * 0.5, W - 4), Y(W - 4, 0));
    g.moveTo(X(4, W * 0.5), Y(W * 0.5, 0)); g.lineTo(X(W - 4, W * 0.5), Y(W * 0.5, 0));
    g.stroke();
    // Glowing border trim & corner iron bolts
    g.strokeStyle = warn ? '#fff08a' : 'rgba(255,175,75,0.78)';
    g.lineWidth = warn ? 2.4 : 1.8;
    quad([X(1.5, 1.5), Y(1.5, 0)], [X(W - 1.5, 1.5), Y(1.5, 0)], [X(W - 1.5, W - 1.5), Y(W - 1.5, 0)], [X(1.5, W - 1.5), Y(W - 1.5, 0)]);
    g.stroke();
    g.fillStyle = warn ? '#fff8b8' : '#ffb44a';
    for (const [bx, by] of [[7, 7], [W - 7, 7], [7, W - 7], [W - 7, W - 7]]) {
      g.beginPath(); g.ellipse(X(bx, by), Y(by, 0), 2.8, 1.8, 0, 0, TAU); g.fill();
    }
  });
  SPR.bridgeIso = mkBridge(false);
  SPR.bridgeIsoWarn = mkBridge(true);

  // 5) glossy 3D cyan player body + head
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

  // 6) Volcanic Eclipse spotlight mask (baked once — zero per-frame gradient allocations!)
  SPR.eclipseMask = makeCanvas(512, 512, (g) => {
    const rg = g.createRadialGradient(256, 256, 48, 256, 256, 256);
    rg.addColorStop(0, 'rgba(6,2,10,0)');
    rg.addColorStop(0.42, 'rgba(6,2,10,0.08)');
    rg.addColorStop(0.74, 'rgba(6,2,10,0.78)');
    rg.addColorStop(1, 'rgba(6,2,10,0.95)');
    g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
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
  // First-person 3D volcanic cavern sky & molten chasm backdrop (baked once on resize!)
  SPR.fpBg = makeCanvas(w, h, (g) => {
    const hy = h * 0.46;
    const sky = g.createLinearGradient(0, 0, 0, hy);
    sky.addColorStop(0, '#140510');
    sky.addColorStop(0.42, '#4a1216');
    sky.addColorStop(0.78, '#b83a10');
    sky.addColorStop(1, '#ff9836');
    g.fillStyle = sky; g.fillRect(0, 0, w, hy + 2);
    const lava = g.createLinearGradient(0, hy, 0, h);
    lava.addColorStop(0, '#ff8e28');
    lava.addColorStop(0.28, '#c93808');
    lava.addColorStop(0.7, '#751806');
    lava.addColorStop(1, '#330804');
    g.fillStyle = lava; g.fillRect(0, hy, w, h - hy);
    // glowing volcanic caldera horizon bloom
    const sun = g.createRadialGradient(w * 0.5, hy, 8, w * 0.5, hy, w * 0.55);
    sun.addColorStop(0, 'rgba(255,235,145,0.55)');
    sun.addColorStop(0.45, 'rgba(255,130,35,0.2)');
    sun.addColorStop(1, 'rgba(255,80,10,0)');
    g.fillStyle = sun; g.fillRect(0, 0, w, h);
    // distant basalt spires along horizon
    g.fillStyle = 'rgba(38,10,8,0.62)';
    g.beginPath(); g.moveTo(0, hy + 4);
    const peaks = [0, 0.08, 0.17, 0.28, 0.39, 0.52, 0.64, 0.77, 0.89, 1.0];
    const hts = [0.06, 0.16, 0.09, 0.21, 0.08, 0.14, 0.23, 0.11, 0.18, 0.07];
    for (let i = 0; i < peaks.length; i++) g.lineTo(peaks[i] * w, hy - hts[i] * h);
    g.lineTo(w, hy + 4); g.closePath(); g.fill();
    // magma streaks below horizon
    g.fillStyle = 'rgba(255,210,85,0.14)';
    for (let i = 0; i < 5; i++) {
      const ly = hy + (h - hy) * (0.14 + i * 0.18);
      g.fillRect(0, ly, w, 3 + i * 2);
    }
  });
}

// ============================================================ rendering
let maxDpr = 1.25;
let viewL = 0, viewR = 0, viewT = 0, viewB = 0;
function inView(sx, sy, pad) { return sx >= viewL - pad && sx <= viewR + pad && sy >= viewT - pad && sy <= viewB + pad; }

function droneCam() {
  const M = G.M;
  if (!M) return { cx: G.cam.x, cy: G.cam.y, z: zoom };
  const mapW = M.W + SKX * M.H, mapH = SKY * M.H;
  const z = clamp(Math.min((cw - 44) / mapW, (ch - 92) / (mapH + 80)), 0.24, 0.95);
  return { cx: mapW * 0.5, cy: mapH * 0.5 + 14, z };
}

function screenToWorld(mx, my) {
  if (G.fx && G.fx.drone.active) {
    const dc = droneCam();
    const u = (mx - cw / 2) / dc.z + dc.cx, v = (my - ch / 2) / dc.z + dc.cy;
    const y = v / SKY; return { x: u - SKX * y, y };
  }
  const ex = (G.fx && G.fx.mirrorT > 0) ? (cw - mx) : mx;
  const u = (ex - cw / 2) / zoom + G.cam.x, v = (my - ch / 2) / zoom + G.cam.y;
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
  const showGlow = perfScale >= 0.82 && SETTINGS.graphics !== 'low';
  for (let i = 0; i < M.braziers.length; i++) {
    const br = M.braziers[i];
    const sx = br.x + SKX * br.y, sy = SKY * br.y;
    if (!inView(sx, sy, 40)) continue;
    const fl = 0.84 + 0.2 * Math.sin(G.time * 11 + br.phase);
    if (showGlow) {
      const gs = 48 * fl;
      ctx.drawImage(SPR.glowOrange, sx - gs * 0.5, sy - 6 - gs * 0.5, gs, gs);
    }
    const fh = 10 * fl;
    ctx.fillStyle = '#ff6a14'; ctx.fillRect(sx - 3, sy - 7 - fh, 6, fh);
    ctx.fillStyle = '#fff098'; ctx.fillRect(sx - 1.5, sy - 7 - fh * 0.65, 3, fh * 0.65);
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

let segBarsDrawn = 0;
function drawSegment(sg, D) {
  const z = sg.z || 0;
  const sx = sg.x + SKX * sg.y, sy = SKY * sg.y, r = sg.dr;
  if (!inView(sx, sy - z * 0.5, r + 42 + z)) return;
  // Adjacent shadows overlap ~75% at SEG_SPACING=22; thin shadow density on large/flying dragons
  const shStep = z > 18 ? 3 : (D.aliveCount > 30 ? 2 : 1);
  if (sg.i === D.leader || (sg.i % shStep) === 0) {
    const hFrac = clamp(z / 120, 0, 1);
    drawShadow(sx, sy, r * (0.96 - hFrac * 0.42), r * (0.46 - hFrac * 0.2), 0.32 - hFrac * 0.16);
  }

  const cy = sy - z - r * 0.62;
  const pal = (D && D.paletteIdx) || 0;
  const img = (sg.i % 2 === 1 && r > 13) ? SPR.segSpinePal[pal][sg.col] : SPR.segPal[pal][sg.col];
  const sc = r / 28;
  ctx.drawImage(img, sx - 38 * sc, cy - 46 * sc, 76 * sc, 84 * sc);

  if (sg.flash > 0) {
    const fs = r * 2.0;
    ctx.globalAlpha = Math.min(0.8, sg.flash * 7);
    ctx.drawImage(SPR.glowBullet, sx - fs * 0.5, cy - fs * 0.5, fs, fs);
    ctx.globalAlpha = 1;
  } else if (sg.burnT > 0 && (sg.i % 4) === 0) {
    ctx.fillStyle = '#ff9824';
    ctx.fillRect(sx - 4, cy - r * 0.5, 8, 5);
  }
  if (sg.hp < sg.max && segBarsDrawn < 6) {
    segBarsDrawn++;
    hpBar(sx, cy - r * 0.96 - 6, 24, sg.hp / sg.max, sg.hp / sg.max > 0.35 ? '#6bff6b' : '#ff6a4a');
  }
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
  if (!inView(sx, sy, 68)) return;
  const age = G.time - c.born, sc = age < 0.4 ? 0.3 + 0.7 * Math.min(1, age / 0.4) * (1 + 0.25 * Math.sin(age * 8)) : 1;
  drawShadow(sx, sy, c.locked ? 27 : 25, 11, 0.36);

  if (c.locked) {
    const kc = KEY_COLORS[c.keyColor] || KEY_COLORS.ruby;
    const hasKey = G.player && G.player.keys && (G.player.keys[c.keyColor] || 0) > 0;
    const gl = (hasKey ? 0.72 : 0.42) + 0.25 * Math.sin(G.time * (hasKey ? 7 : 3.5) + c.phase);
    ctx.globalAlpha = gl;
    ctx.drawImage(SPR[kc.glow] || SPR.glowRuby, sx - 48, sy - 60, 96, 96);
    ctx.globalAlpha = 1;
    const img = SPR.metalChest[c.keyColor] || SPR.metalChest.ruby;
    if (sc === 1) ctx.drawImage(img, sx - 38, sy - 65);
    else ctx.drawImage(img, sx - 38 * sc, sy - 65 * sc, 76 * sc, 72 * sc);
    if (c.flash > 0) { ctx.fillStyle = `rgba(220,240,255,${Math.min(0.82, c.flash * 6)})`; ctx.fillRect(sx - 24, sy - 42, 48, 42); }
    const a = G.time * 2.8 + c.phase;
    ctx.fillStyle = kc.hi;
    ctx.fillRect(sx + Math.cos(a) * 26 - 1.5, sy - 20 + Math.sin(a * 1.3) * 11 - 1.5, 3, 3);
    ctx.fillRect(sx - Math.cos(a) * 26 - 1.5, sy - 20 - Math.sin(a * 1.3) * 11 - 1.5, 3, 3);
    // Floating key badge + armored HP bar above locked metal vault
    const titan = G.fx && G.fx.titanT > 0;
    const bob = Math.sin(G.time * 4 + c.phase) * 2.5;
    ctx.textAlign = 'center';
    ctx.font = '900 10px system-ui,sans-serif';
    ctx.fillStyle = 'rgba(14,8,10,0.84)';
    const bw = hasKey ? 70 : (titan ? 82 : 62);
    ctx.fillRect(sx - bw / 2, sy - 58 + bob, bw, 14);
    ctx.strokeStyle = (!hasKey && titan) ? '#ffbe4a' : kc.col; ctx.lineWidth = 1.3;
    ctx.strokeRect(sx - bw / 2, sy - 58 + bob, bw, 14);
    ctx.fillStyle = hasKey ? '#fff6b8' : (titan ? '#ffe078' : kc.hi);
    ctx.fillText(hasKey ? '🔓 2× OPEN!' : (titan ? '🦖 BREAKABLE!' : `🔒 ${kc.name.toUpperCase()}`), sx, sy - 47.5 + bob);
    if (c.hp < c.max) hpBar(sx, sy - 65 + bob, 48, c.hp / c.max, kc.col);
    return;
  }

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
  const fx = G.fx;
  const riding = fx && fx.riderT > 0 && G.dragon;
  const titan = fx && fx.titanT > 0;
  let zOff = riding ? 0 : (P.z || 0);
  if (riding) {
    const D = G.dragon;
    const mSeg = D.segs[Math.min(D.leader + 2, D.segs.length - 1)] || D.segs[D.leader];
    zOff = (mSeg ? (mSeg.z || 0) : 0) + 26;
  }
  const sx = P.x + SKX * P.y, gy = SKY * P.y, sy = gy - zOff;
  const st = G.stats;

  // Glowing Dash & Jump trail orbs
  if (G.dashTrail.length) {
    for (let i = 0; i < G.dashTrail.length; i++) {
      const pt = G.dashTrail[i], a = pt.life / pt.max;
      const tx = pt.x + SKX * pt.y, ty = SKY * pt.y - 14 - (pt.z || 0);
      ctx.globalAlpha = a * 0.55;
      ctx.fillStyle = pt.col;
      ctx.beginPath(); ctx.arc(tx, ty, 6.5 * a + 1.5, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  if (!riding) {
    for (const af of P.afterimages) {
      const ax = af.x + SKX * af.y, ay = SKY * af.y;
      ctx.globalAlpha = (af.life / af.max) * 0.42;
      ctx.fillStyle = titan ? '#ffae38' : '#5ee8ff';
      ctx.fillRect(ax - 7, ay - 34, 14, 26);
    }
    ctx.globalAlpha = 1;

    const cdMax = (fx && fx.grappleT > 0) ? 1.1 : DASH_CD;
    const dashFrac = P.dashCd <= 0 ? 1 : clamp(1 - P.dashCd / cdMax, 0, 1);
    const shScale = clamp(1 - (P.z || 0) / 140, 0.45, 1);
    const ch = CHARACTERS[P.charId];
    const onSafe = (P.z || 0) <= 2 || walkable(G.M, P.x, P.y, false);
    ctx.strokeStyle = (P.z || 0) > 2
      ? (onSafe ? 'rgba(95,255,215,0.92)' : 'rgba(255,88,42,0.92)')
      : ((fx && fx.grappleT > 0)
        ? (dashFrac >= 1 ? 'rgba(65,255,235,0.85)' : 'rgba(65,220,255,0.38)')
        : (ch && ch.tint ? ch.tint : (dashFrac >= 1 ? 'rgba(110,240,255,0.58)' : 'rgba(110,200,255,0.28)')));
    ctx.lineWidth = (P.z || 0) > 2 ? 2.6 : ((fx && fx.grappleT > 0) ? 2.6 : 2);
    ctx.beginPath(); ctx.ellipse(sx, gy + 1, (titan ? 26 : 14) * shScale, (titan ? 13 : 7.5) * shScale, 0, -PI / 2, -PI / 2 + TAU * ((P.z || 0) > 2 ? 1 : dashFrac)); ctx.stroke();

    drawShadow(sx, gy, (titan ? 22 : 10.5) * shScale, (titan ? 11 : 5.2) * shScale, 0.38 * shScale);
  } else {
    // Glowing golden Dragon-Rider saddle harness atop the wyrm's neck
    ctx.drawImage(SPR.glowGold, sx - 26, sy - 22, 52, 44);
    ctx.strokeStyle = '#ffdf64'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, 16, 8.5, 0, 0, TAU); ctx.stroke();
  }

  if (titan) {
    ctx.drawImage(SPR.glowGold, sx - 58, sy - 92, 116, 116);
    ctx.save(); ctx.translate(sx, sy); ctx.scale(2.3, 2.3); ctx.translate(-sx, -sy);
  }

  if (P.invul > 0 && Math.floor(G.time * 14) % 2 === 0 && P.hurtT > 0) ctx.globalAlpha = 0.4;

  const ax0 = Math.cos(P.aim) + SKX * Math.sin(P.aim), ay0 = SKY * Math.sin(P.aim), al = hyp(ax0, ay0) || 1, ax = ax0 / al, ay = ay0 / al;
  const bob = riding ? Math.sin(G.time * 11) * 1.6 : (P.moving ? Math.abs(Math.sin(P.walk)) * 2.0 : Math.sin(G.time * 3.2) * 0.6);
  const recoil = P.muzzle > 0 ? 2.5 : 0;

  ctx.strokeStyle = '#1854b8'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  const lw = (P.moving && !riding) ? Math.sin(P.walk) * 4.5 : 0;
  ctx.beginPath();
  if (riding) {
    ctx.moveTo(sx - 4, sy - 8); ctx.lineTo(sx - 9, sy + 1);
    ctx.moveTo(sx + 4, sy - 8); ctx.lineTo(sx + 9, sy + 1);
  } else {
    ctx.moveTo(sx - 3, sy - 8); ctx.lineTo(sx - 3 + lw, sy - 0.5);
    ctx.moveTo(sx + 3, sy - 8); ctx.lineTo(sx + 3 - lw, sy - 0.5);
  }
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
  if (titan) ctx.restore();
  for (let k = 0; k < st.orbitals; k++) {
    const a = P.orbA + (k * TAU) / st.orbitals, ox = P.x + Math.cos(a) * (titan ? 68 : 44), oy = P.y + Math.sin(a) * (titan ? 68 : 44);
    const osx = ox + SKX * oy, osy = SKY * oy - 13 - zOff;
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

function drawBridges(M) {
  if (!M || !M.bridges || !M.bridges.length) return;
  const P = G.player;
  for (let i = 0; i < M.bridges.length; i++) {
    const b = M.bridges[i];
    const baseX = b.x0 + SKX * b.y0, baseY = SKY * b.y0;
    if (!inView(baseX + 36, baseY + 20, 96)) continue;
    // When gap is open, show molten magma glow nearby + subtle DASH hint if player is right at the ledge!
    if (b.open) {
      const dx = P ? b.cx - P.x : 999, dy = P ? b.cy - P.y : 999;
      const d2 = dx * dx + dy * dy;
      if (d2 < 320 * 320) {
        const gx = b.cx + SKX * b.cy, gy = SKY * b.cy;
        ctx.globalAlpha = 0.45 + 0.18 * Math.sin(G.time * 7 + b.phase);
        ctx.drawImage(SPR.glowFire, gx - 34, gy - 20, 68, 40);
        ctx.globalAlpha = 1;
        if (d2 < 108 * 108) {
          ctx.textAlign = 'center'; ctx.font = '900 10px system-ui,sans-serif';
          ctx.fillStyle = '#9cf6ff';
          ctx.fillText('💨 DASH GAP', gx, gy + 4);
        }
      }
      if (b.kind === 'sink' && b.shift >= 0.85) continue;
    }
    let wx = b.x0, wy = b.y0, dz = 0, alpha = 1;
    if (b.kind === 'sink') {
      dz = b.shift * 48;
      alpha = clamp(1 - b.shift * 0.85, 0.14, 1);
    } else {
      // Sliding drawbridge shifts perpendicular to its road!
      if (b.orient === 'h') wy += b.slideDir * b.shift * 54;
      else wx += b.slideDir * b.shift * 54;
      alpha = clamp(1 - b.shift * 0.28, 0.72, 1);
    }
    const jitter = b.state === 'warn' ? Math.sin(G.time * 52 + b.phase) * (1.2 + b.warnFrac * 1.8) : 0;
    const sx = wx + SKX * wy - 4 + jitter, sy = SKY * wy - 4 + dz;
    if (alpha < 0.99) ctx.globalAlpha = alpha;
    const useWarn = b.state === 'warn' && (Math.sin(G.time * (14 + b.warnFrac * 18) + b.phase) > -0.25);
    ctx.drawImage(useWarn ? SPR.bridgeIsoWarn : SPR.bridgeIso, sx, sy);
    if (alpha < 0.99) ctx.globalAlpha = 1;
  }
}

function drawMagmaFlood(M) {
  const fx = G.fx;
  if (!M || !fx || (fx.floodT <= 0 && fx.floodWarn <= 0)) return;
  const active = fx.floodT > 0;
  const pulse = 0.5 + 0.5 * Math.sin(G.time * (active ? 7 : 15));
  const fillCol = active ? `rgba(235,56,8,${0.80 + pulse * 0.14})` : `rgba(255,95,18,${0.26 + pulse * 0.28})`;
  const veinCol = active ? `rgba(255,222,78,${0.48 + pulse * 0.28})` : `rgba(255,205,70,${0.32 + pulse * 0.25})`;
  const tw = M.tw, th = M.th, solid = M.solid;
  ctx.fillStyle = fillCol;
  ctx.beginPath();
  for (let ty = 0; ty < th; ty++) {
    const wy = MARGIN + ty * T;
    if (SKY * (wy + T) < viewT - 30 || SKY * wy > viewB + 30) continue;
    const rowOff = ty * tw;
    for (let tx = 0; tx < tw; tx++) {
      if (solid[rowOff + tx] !== 1 || ((tx & 3) < 2 && (ty & 3) < 2)) continue;
      const wx = MARGIN + tx * T;
      const x0 = wx + SKX * wy, y0 = SKY * wy;
      if (x0 + T + SKX * T < viewL - 20 || x0 > viewR + 20) continue;
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + T, y0);
      ctx.lineTo(x0 + T + SKX * T, y0 + SKY * T);
      ctx.lineTo(x0 + SKX * T, y0 + SKY * T);
      ctx.closePath();
    }
  }
  ctx.fill();
  // Shimmering magma wave highlights along flooded corridors
  ctx.strokeStyle = veinCol; ctx.lineWidth = active ? 2.4 : 1.5;
  ctx.beginPath();
  for (let ty = 0; ty < th; ty++) {
    const wy = MARGIN + ty * T + T * 0.5;
    if (SKY * wy < viewT - 30 || SKY * wy > viewB + 30) continue;
    const rowOff = ty * tw;
    for (let tx = 0; tx < tw; tx++) {
      if (solid[rowOff + tx] !== 1 || ((tx & 3) < 2 && (ty & 3) < 2)) continue;
      const wx = MARGIN + tx * T;
      const sx = wx + SKX * wy, sy = SKY * wy;
      if (sx + T < viewL - 20 || sx > viewR + 20) continue;
      const wv = Math.sin(G.time * 5 + tx * 0.9 + ty * 1.1) * 4;
      ctx.moveTo(sx + 5, sy + wv);
      ctx.lineTo(sx + T - 5, sy - wv);
    }
  }
  ctx.stroke();
}

function drawShrines() {
  const sw = G.fx && G.fx.swap;
  if (!sw || !sw.active || !sw.totems.length) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '24px system-ui,sans-serif';
  for (const t of sw.totems) {
    if (!t.alive) continue;
    const sx = t.x + SKX * t.y, sy = SKY * t.y;
    if (!inView(sx, sy, 140)) continue;
    const bob = Math.sin(G.time * 5 + t.phase) * 5;
    // Golden sky beacon pillar
    ctx.fillStyle = 'rgba(255,220,70,0.16)';
    ctx.fillRect(sx - 18, sy - 260, 36, 260);
    ctx.fillStyle = 'rgba(255,245,165,0.28)';
    ctx.fillRect(sx - 6, sy - 260, 12, 260);
    ctx.drawImage(SPR.glowGold, sx - 44, sy - 58 + bob, 88, 88);
    ctx.strokeStyle = '#ffe566'; ctx.lineWidth = 2.6;
    ell(sx, sy - 2, 24, 12); ctx.stroke();
    ctx.fillText('⛩️', sx, sy - 20 + bob);
  }
}

function drawClone(cl) {
  if (!cl) return;
  const sx = cl.x + SKX * cl.y, sy = SKY * cl.y;
  if (!inView(sx, sy, 60)) return;
  const bob = Math.abs(Math.sin(cl.walk)) * 2;
  ctx.save();
  ctx.drawImage(SPR.glowCyan, sx - 32, sy - 46, 64, 64);
  ctx.globalAlpha = 0.64;
  ctx.strokeStyle = '#6cf4ff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  const lw = Math.sin(cl.walk) * 4.5;
  ctx.beginPath();
  ctx.moveTo(sx - 3, sy - 8); ctx.lineTo(sx - 3 + lw, sy - 0.5);
  ctx.moveTo(sx + 3, sy - 8); ctx.lineTo(sx + 3 - lw, sy - 0.5);
  ctx.stroke();
  ctx.drawImage(SPR.pBody, sx - 14, sy - 30 - bob);
  ctx.drawImage(SPR.pHead, sx - 15, sy - 41.5 - bob);
  ctx.globalAlpha = 0.92;
  ctx.textAlign = 'center'; ctx.font = '900 9px system-ui,sans-serif';
  ctx.fillStyle = '#a8f9ff';
  ctx.fillText('CLONE', sx, sy - 46 - bob);
  ctx.restore();
}

function drawGrappleLine() {
  const gl = G.fx && G.fx.grappleLine;
  if (!gl || gl.life <= 0) return;
  const a = clamp(gl.life / gl.max, 0, 1);
  const x1 = gl.x1 + SKX * gl.y1, y1 = SKY * gl.y1 - 14;
  const x2 = gl.x2 + SKX * gl.y2, y2 = SKY * gl.y2 - 14;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(60,245,255,${a * 0.72})`; ctx.lineWidth = 7 * a + 1.5;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = `rgba(235,255,255,${a})`; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.drawImage(SPR.glowCyan, x2 - 22, y2 - 22, 44, 44);
  ctx.restore();
}

function drawDroneStrikes() {
  const st = G.fx && G.fx.drone && G.fx.drone.strikes;
  if (!st || !st.length) return;
  for (const s of st) {
    const a = clamp(s.life / s.max, 0, 1);
    const sx = s.x + SKX * s.y, sy = SKY * s.y;
    const beamW = (18 + a * 34);
    ctx.save();
    // Tall sky-to-ground orbital laser pillar
    ctx.fillStyle = `rgba(60,255,215,${a * 0.42})`;
    ctx.fillRect(sx - beamW, sy - 900, beamW * 2, 900);
    ctx.fillStyle = `rgba(235,255,250,${a * 0.92})`;
    ctx.fillRect(sx - beamW * 0.34, sy - 900, beamW * 0.68, 900);
    // Ground blast crater ring + glow
    ctx.strokeStyle = `rgba(125,255,220,${a})`; ctx.lineWidth = 3.5;
    ell(sx, sy, s.r * (1.15 - a * 0.3), s.r * SKY * (1.15 - a * 0.3)); ctx.stroke();
    ctx.globalAlpha = a;
    ctx.drawImage(SPR.glowCyan, sx - s.r, sy - s.r * 0.7, s.r * 2, s.r * 1.4);
    ctx.restore();
  }
}

function drawMinion(m) {
  const sx = m.x + SKX * m.y, gy = SKY * m.y, sy = gy - (m.z || 0) - 10;
  if (!inView(sx, sy, 48)) return;
  drawShadow(sx, gy, m.r * 0.85, m.r * 0.42, 0.34);
  if (m.type === 'fire_imp') {
    ctx.drawImage(SPR.glowFire, sx - 22, sy - 22, 44, 44);
    ctx.fillStyle = m.flash > 0 ? '#fff' : '#ff5614';
    ctx.beginPath(); ctx.arc(sx, sy, m.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffe57a'; ctx.lineWidth = 1.6; ctx.stroke();
  } else {
    ctx.fillStyle = m.flash > 0 ? '#fff' : '#b82414';
    ctx.strokeStyle = '#380904'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(sx, sy, m.r * 1.1, m.r * 0.88, 0, 0, TAU); ctx.fill(); ctx.stroke();
    // Little dragon horns
    ctx.fillStyle = '#ffe099';
    ctx.beginPath(); ctx.moveTo(sx - 6, sy - 8); ctx.lineTo(sx - 10, sy - 16); ctx.lineTo(sx - 2, sy - 10); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx + 6, sy - 8); ctx.lineTo(sx + 10, sy - 16); ctx.lineTo(sx + 2, sy - 10); ctx.fill();
  }
  ctx.fillStyle = '#fff59d';
  ctx.beginPath(); ctx.arc(sx - 4, sy - 2, 2.3, 0, TAU); ctx.arc(sx + 4, sy - 2, 2.3, 0, TAU); ctx.fill();
  if (m.hp < m.max) hpBar(sx, sy - m.r - 10, 26, m.hp / m.max, '#ff7840');
}

const _drawItems = [];
let _drawCount = 0;
function pushDrawItem(y, kind, obj) {
  let slot = _drawItems[_drawCount];
  if (!slot) { slot = [0, 0, null]; _drawItems[_drawCount] = slot; }
  slot[0] = y; slot[1] = kind; slot[2] = obj;
  _drawCount++;
}

function drawWorld() {
  const R = G.R, D = G.dragon, P = G.player;
  segBarsDrawn = 0;

  // viewport-cropped map blit (only draws visible slice of the huge pre-rendered map!)
  const mx0 = clamp(viewL + PADX - 4, 0, R.w);
  const my0 = clamp(viewT + PADY - 4, 0, R.h);
  const mx1 = clamp(viewR + PADX + 4, 0, R.w);
  const my1 = clamp(viewB + PADY + 4, 0, R.h);
  const mw = mx1 - mx0, mh = my1 - my0;
  if (mw > 1 && mh > 1) {
    ctx.drawImage(R.canvas, mx0 * MAP_K, my0 * MAP_K, mw * MAP_K, mh * MAP_K, mx0 - PADX, my0 - PADY, mw, mh);
  }

  drawBridges(G.M);
  drawMagmaFlood(G.M);
  drawBraziers(G.M);
  drawHazards();
  drawDiveTelegraph(D);
  drawPickups();
  drawShrines();

  // ground shockwave rings (capped!)
  for (let i = 0; i < G.rings.length; i++) {
    const r = G.rings[i];
    const sx = r.x + SKX * r.y, sy = SKY * r.y;
    if (!inView(sx, sy, r.max + 10)) continue;
    const t = 1 - r.life / r.maxLife, rad = lerp(r.r, r.max, t);
    ctx.strokeStyle = `rgba(${r.col},${1 - t})`; ctx.lineWidth = 3 * (1 - t) + 1; ell(sx, sy - 5, rad, rad * SKY); ctx.stroke();
  }

  // depth-sorted visible entities (zero per-frame tuple allocations!)
  _drawCount = 0;
  for (let i = 0; i < G.chests.length; i++) {
    const c = G.chests[i];
    const sx = c.x + SKX * c.y, sy = SKY * c.y;
    if (inView(sx, sy, 70)) pushDrawItem(c.y, 0, c);
  }
  for (let i = 0; i < D.segs.length; i++) {
    const s = D.segs[i];
    if (!s.alive) continue;
    const sx = s.x + SKX * s.y, sy = SKY * s.y - (s.z || 0) * 0.5;
    if (inView(sx, sy, 85 + (s.z || 0))) pushDrawItem(s.y + (s.z || 0) * 6 - s.i * 0.01, s.i === D.leader ? 2 : 1, s);
  }
  for (let i = 0; i < G.minions.length; i++) {
    const m = G.minions[i];
    if (!m.alive) continue;
    const sx = m.x + SKX * m.y, sy = SKY * m.y;
    if (inView(sx, sy, 50)) pushDrawItem(m.y + (m.z || 0) * 2, 5, m);
  }
  if (G.fx && G.fx.clone) pushDrawItem(G.fx.clone.y, 4, G.fx.clone);
  if (P && !P.dead) pushDrawItem(G.fx && G.fx.riderT > 0 ? 1e9 : (P.y + (P.z || 0) * 2), 3, P);
  // Trim & sort active slice
  _drawItems.length = _drawCount;
  _drawItems.sort((a, b) => a[0] - b[0]);

  let wingsDrawn = false;
  const wingZ = D.flight.wingOpen > 0.02;
  for (let i = 0; i < _drawCount; i++) {
    const it = _drawItems[i];
    if (wingZ && !wingsDrawn && (it[1] === 1 || it[1] === 2) && (it[2].z || 0) > 8) {
      drawWings(D); wingsDrawn = true;
    }
    if (it[1] === 0) drawChest(it[2]);
    else if (it[1] === 1) drawSegment(it[2], D);
    else if (it[1] === 2) drawHead(it[2], D);
    else if (it[1] === 4) drawClone(it[2]);
    else if (it[1] === 5) drawMinion(it[2]);
    else drawPlayer(it[2]);
  }
  if (wingZ && !wingsDrawn) drawWings(D);
  drawGrappleLine();
  drawDroneStrikes();

  // player bullets: batch trails into 2 paths (normal + crit), then draw pre-rendered glow sprites
  if (G.bullets.length) {
    ctx.lineCap = 'round';
    const baseW = (G.bullets[0].r || 4) * 1.15;
    ctx.lineWidth = baseW;
    ctx.strokeStyle = 'rgba(255,240,175,0.58)';
    ctx.beginPath();
    let hasNorm = false, hasCrit = false;
    for (let i = 0; i < G.bullets.length; i++) {
      const b = G.bullets[i];
      const bx = b.x + SKX * b.y, by = SKY * b.y - b.z;
      if (!inView(bx, by, 40)) { b._vis = 0; continue; }
      b._vis = 1; b._bx = bx; b._by = by;
      if (b.trail.length >= 6) {
        if (b.crit) { hasCrit = true; }
        else {
          ctx.moveTo(b.trail[0] + SKX * b.trail[1], SKY * b.trail[1] - b.trail[2]);
          ctx.lineTo(bx, by);
          hasNorm = true;
        }
      }
    }
    if (hasNorm) ctx.stroke();
    if (hasCrit) {
      ctx.strokeStyle = 'rgba(255,220,60,0.72)';
      ctx.beginPath();
      for (let i = 0; i < G.bullets.length; i++) {
        const b = G.bullets[i];
        if (!b._vis || !b.crit || b.trail.length < 6) continue;
        ctx.moveTo(b.trail[0] + SKX * b.trail[1], SKY * b.trail[1] - b.trail[2]);
        ctx.lineTo(b._bx, b._by);
      }
      ctx.stroke();
    }
    for (let i = 0; i < G.bullets.length; i++) {
      const b = G.bullets[i];
      if (!b._vis) continue;
      const gs = (b.r + 5) * 2.1;
      ctx.drawImage(b.crit ? SPR.glowCrit : SPR.glowBullet, b._bx - gs * 0.5, b._by - gs * 0.5, gs, gs);
    }
  }

  // dragon fireballs (batched trails + pre-rendered glow sprite)
  if (G.fireballs.length) {
    ctx.strokeStyle = 'rgba(255,95,20,0.7)'; ctx.lineWidth = 8;
    ctx.beginPath();
    let hasFb = false;
    for (let i = 0; i < G.fireballs.length; i++) {
      const f = G.fireballs[i];
      const fx = f.x + SKX * f.y, fy = SKY * f.y - 15;
      if (!inView(fx, fy, 40)) { f._vis = 0; continue; }
      f._vis = 1; f._fx = fx; f._fy = fy;
      if (f.trail.length >= 4) {
        ctx.moveTo(f.trail[0] + SKX * f.trail[1], SKY * f.trail[1] - 15);
        ctx.lineTo(fx, fy);
        hasFb = true;
      }
    }
    if (hasFb) ctx.stroke();
    for (let i = 0; i < G.fireballs.length; i++) {
      const f = G.fireballs[i];
      if (!f._vis) continue;
      const gs = (f.r + 7) * 2.2;
      ctx.drawImage(SPR.glowFire, f._fx - gs * 0.5, f._fy - gs * 0.5, gs, gs);
    }
  }

  // chain lightning: ALL arcs batched into ONE single beginPath + ONE stroke!
  if (G.arcs.length) {
    ctx.strokeStyle = 'rgba(170,240,255,0.88)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    let anyArc = false;
    for (let ai = 0; ai < G.arcs.length; ai++) {
      const a = G.arcs[ai];
      const x1 = a.x1 + SKX * a.y1, y1 = SKY * a.y1 - 14 - (a.z1 || 0);
      const x2 = a.x2 + SKX * a.y2, y2 = SKY * a.y2 - 14 - (a.z2 || 0);
      if (!inView((x1 + x2) * 0.5, (y1 + y2) * 0.5, 180)) continue;
      anyArc = true;
      ctx.moveTo(x1, y1);
      const m1x = x1 + (x2 - x1) * 0.35 + (Math.random() - 0.5) * 11;
      const m1y = y1 + (y2 - y1) * 0.35 + (Math.random() - 0.5) * 11;
      const m2x = x1 + (x2 - x1) * 0.68 + (Math.random() - 0.5) * 11;
      const m2y = y1 + (y2 - y1) * 0.68 + (Math.random() - 0.5) * 11;
      ctx.lineTo(m1x, m1y);
      ctx.lineTo(m2x, m2y);
      ctx.lineTo(x2, y2);
    }
    if (anyArc) ctx.stroke();
  }

  // particles (fast culled fillRect)
  if (G.parts.length) {
    let lastCol = '';
    for (let i = 0; i < G.parts.length; i++) {
      const p = G.parts[i];
      const sx = p.x + SKX * p.y, sy = SKY * p.y - p.z;
      if (!inView(sx, sy, 12)) continue;
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      if (p.col !== lastCol) { lastCol = p.col; ctx.fillStyle = p.col; }
      ctx.fillRect(sx - p.size * 0.5, sy - p.size * 0.5, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  // floating texts (zero strokeText overhead — crisp drop-offset fillText!)
  if (G.texts.length) {
    ctx.textAlign = 'center';
    let lastSz = -1;
    for (let i = 0; i < G.texts.length; i++) {
      const t = G.texts[i];
      const prog = 1 - t.life / t.max;
      const sx = t.x + SKX * t.y, sy = SKY * t.y - 24 - prog * 26;
      if (!inView(sx, sy, 45)) continue;
      if (t.size !== lastSz) { lastSz = t.size; ctx.font = `900 ${t.size}px system-ui,sans-serif`; }
      ctx.globalAlpha = clamp(t.life / t.max * 1.6, 0, 1);
      ctx.fillStyle = 'rgba(24,5,0,0.85)'; ctx.fillText(t.txt, sx + 1.2, sy + 1.2);
      ctx.fillStyle = t.col; ctx.fillText(t.txt, sx, sy);
    }
    ctx.globalAlpha = 1;
  }
}

// ============================================================ 3D First-Person renderer (zero per-frame gradients!)
function clipPolyNear(pts, near) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const inA = a[1] >= near, inB = b[1] >= near;
    if (inA) out.push(a);
    if (inA !== inB) {
      const t = (near - a[1]) / ((b[1] - a[1]) || 1e-6);
      out.push([a[0] + (b[0] - a[0]) * t, near, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return out;
}

function drawFPHead(sx, sy, sc, D, sg) {
  const th = D.theme || LEVEL_THEMES[0];
  const r = 28 * sc;
  if (r < 3) return;
  ctx.save(); ctx.translate(sx, sy);
  // Sweeping wings if airborne!
  if (D.flight && D.flight.wingOpen > 0.05) {
    const op = D.flight.wingOpen, fl = Math.sin(D.flight.flapPhase) * 0.35;
    const span = r * (3.1 + fl * 0.6) * op;
    ctx.fillStyle = th.wing || '#cc2214'; ctx.strokeStyle = '#2e0506'; ctx.lineWidth = Math.max(1.2, 2 * sc);
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * r * 0.6, -r * 0.1);
      ctx.quadraticCurveTo(sgn * span * 0.55, -r * (1.2 + fl), sgn * span, -r * (0.4 + fl * 1.1));
      ctx.quadraticCurveTo(sgn * span * 0.65, r * 0.35, sgn * r * 0.65, r * 0.35);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  // Curved horns
  ctx.fillStyle = '#f5dfb0'; ctx.strokeStyle = '#5c3c12'; ctx.lineWidth = Math.max(1, 1.4 * sc);
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sgn * r * 0.55, -r * 0.52);
    ctx.quadraticCurveTo(sgn * r * 1.25, -r * 1.1, sgn * r * 1.38, -r * 1.55);
    ctx.quadraticCurveTo(sgn * r * 0.85, -r * 1.05, sgn * r * 0.25, -r * 0.72);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Main armored skull
  ctx.fillStyle = th.headDark; ell(0, r * 0.08, r * 1.06, r * 0.94); ctx.fill();
  ctx.fillStyle = th.headMain; ell(0, 0, r, r * 0.88); ctx.fill();
  ctx.fillStyle = th.headHi; ell(0, -r * 0.36, r * 0.58, r * 0.26); ctx.fill();
  // Snout + roaring fiery maw
  ctx.fillStyle = th.snout; ell(0, r * 0.34, r * 0.62, r * 0.44); ctx.fill();
  ctx.strokeStyle = th.headDark; ctx.lineWidth = Math.max(1, 1.5 * sc); ell(0, r * 0.34, r * 0.62, r * 0.44); ctx.stroke();
  if (D.chargeT > 0 || D.roarT > 0 || D.flight.mode === 'dive') {
    ctx.fillStyle = `rgba(255,210,60,${0.65 + 0.35 * Math.sin(G.time * 24)})`;
    ell(0, r * 0.44, r * 0.38, r * 0.22); ctx.fill();
  }
  // Fangs
  ctx.fillStyle = '#fff';
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sgn * r * 0.22, r * 0.5);
    ctx.lineTo(sgn * r * 0.32, r * 0.82);
    ctx.lineTo(sgn * r * 0.42, r * 0.48);
    ctx.closePath(); ctx.fill();
  }
  // Fierce glowing eyes
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#fff59c'; ell(sgn * r * 0.42, -r * 0.12, r * 0.22, r * 0.16); ctx.fill();
    ctx.fillStyle = '#ff9800'; ell(sgn * r * 0.42, -r * 0.12, r * 0.15, r * 0.12); ctx.fill();
    ctx.fillStyle = '#120300'; ell(sgn * r * 0.42, -r * 0.12, r * 0.06, r * 0.12); ctx.fill();
    ctx.strokeStyle = th.headDark; ctx.lineWidth = Math.max(1.2, 2.2 * sc);
    ctx.beginPath(); ctx.moveTo(sgn * r * 0.16, -r * 0.04); ctx.lineTo(sgn * r * 0.68, -r * 0.3); ctx.stroke();
  }
  if (sg.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, sg.flash * 8)})`;
    ell(0, 0, r * 1.04, r * 0.92); ctx.fill();
  }
  ctx.restore();
  if (sg.hp < sg.max && r > 8) hpBar(sx, sy - r * 1.15, Math.min(72, Math.max(26, r * 1.6)), sg.hp / sg.max, '#ff5a3a');
}

function renderFirstPerson(ox, oy) {
  const M = G.M, P = G.player, D = G.dragon, st = G.stats;
  if (!M || !P || !D) return;
  const yaw = G.fp.yaw;
  const fx = Math.cos(yaw), fy = Math.sin(yaw);
  const rx = -fy, ry = fx;
  const bob = Math.sin(G.fp.bob) * (P.moving ? 3.2 : 0);
  const EYE_Z = 34 + (P.z || 0) + bob * 0.45;
  const NEAR = 8;
  const FOCAL = Math.min(cw, ch) * 0.78;
  const CX = cw * 0.5 + ox * 1.5;
  const HY = ch * 0.46 + oy * 1.5 + bob * 0.8;
  const MAX_DIST = 430;

  // 1) Pre-rendered volcanic caldera sky + magma chasm horizon
  if (SPR.fpBg) ctx.drawImage(SPR.fpBg, 0, 0, cw, ch);
  // Turning parallax embers
  const yawFrac = ((yaw / TAU) % 1 + 1) % 1;
  ctx.fillStyle = '#ffe588';
  for (const e of G.embers) {
    const ex = (((e.x - yawFrac * (1.2 + e.par)) % 1 + 1) % 1) * cw;
    const ey = e.y * ch;
    ctx.globalAlpha = 0.32 + 0.38 * Math.sin(e.p);
    ctx.fillRect(ex, ey, e.s, e.s * 1.3);
  }
  ctx.globalAlpha = 1;

  const toCam = (wx, wy, wz) => {
    const dx = wx - P.x, dy = wy - P.y;
    return [dx * rx + dy * ry, dx * fx + dy * fy, wz - EYE_Z];
  };
  const proj = (c) => [CX + (c[0] / c[1]) * FOCAL, HY - (c[2] / c[1]) * FOCAL];
  const drawQuad3D = (c0, c1, c2, c3, fill, stroke, lw) => {
    if (c0[1] < NEAR && c1[1] < NEAR && c2[1] < NEAR && c3[1] < NEAR) return;
    let poly = [c0, c1, c2, c3];
    if (c0[1] < NEAR || c1[1] < NEAR || c2[1] < NEAR || c3[1] < NEAR) {
      poly = clipPolyNear(poly, NEAR);
      if (poly.length < 3) return;
    }
    ctx.beginPath();
    const p0 = proj(poly[0]);
    ctx.moveTo(p0[0], p0[1]);
    for (let i = 1; i < poly.length; i++) {
      const pi = proj(poly[i]);
      ctx.lineTo(pi[0], pi[1]);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  };
  const drawEdge3D = (a, b) => {
    if (a[1] < NEAR && b[1] < NEAR) return;
    let pA = a, pB = b;
    if (pA[1] < NEAR) { const t = (NEAR - pA[1]) / (pB[1] - pA[1]); pA = [pA[0] + (pB[0] - pA[0]) * t, NEAR, pA[2] + (pB[2] - pA[2]) * t]; }
    else if (pB[1] < NEAR) { const t = (NEAR - pB[1]) / (pA[1] - pB[1]); pB = [pB[0] + (pA[0] - pB[0]) * t, NEAR, pB[2] + (pA[2] - pB[2]) * t]; }
    const sA = proj(pA), sB = proj(pB);
    ctx.moveTo(sA[0], sA[1]); ctx.lineTo(sB[0], sB[1]);
  };

  // 2) Visible 3D volcanic stone walkway tiles (radius 13 tiles, back-to-front painter sort)
  const ptx = Math.floor((P.x - MARGIN) / T), pty = Math.floor((P.y - MARGIN) / T);
  const RAD = 13;
  const tiles = [];
  const xMin = Math.max(0, ptx - RAD), xMax = Math.min(M.tw - 1, ptx + RAD);
  const yMin = Math.max(0, pty - RAD), yMax = Math.min(M.th - 1, pty + RAD);
  for (let ty = yMin; ty <= yMax; ty++) {
    const wy = MARGIN + (ty + 0.5) * T;
    for (let tx = xMin; tx <= xMax; tx++) {
      if (M.solid[ty * M.tw + tx] !== 1) continue;
      const wx = MARGIN + (tx + 0.5) * T;
      const dx = wx - P.x, dy = wy - P.y;
      const d = dx * fx + dy * fy;
      if (d < -T || d > MAX_DIST) continue;
      const lat = dx * rx + dy * ry;
      if (Math.abs(lat) > Math.max(48, d * 1.25 + 48)) continue;
      tiles.push([d * d + lat * lat, tx, ty, d]);
    }
  }
  tiles.sort((a, b) => b[0] - a[0]);

  const solid = (tx, ty) => isSolidTile(M, tx, ty);
  for (let i = 0; i < tiles.length; i++) {
    const [, tx, ty, d] = tiles[i];
    const bi = M.bridgeMap ? M.bridgeMap[ty * M.tw + tx] : -1;
    const br = bi >= 0 ? M.bridges[bi] : null;
    if (br && br.kind === 'sink' && br.shift > 0.92) continue;

    let oxW = 0, oyW = 0, zTop = 0;
    if (br) {
      if (br.kind === 'sink') zTop = -br.shift * 40;
      else if (br.orient === 'h') oyW = br.slideDir * br.shift * 54;
      else oxW = br.slideDir * br.shift * 54;
    }
    const x0 = MARGIN + tx * T + oxW, x1 = x0 + T, y0 = MARGIN + ty * T + oyW, y1 = y0 + T;
    const c00 = toCam(x0, y0, zTop), c10 = toCam(x1, y0, zTop), c11 = toCam(x1, y1, zTop), c01 = toCam(x0, y1, zTop);
    const fog = clamp((d - 110) / 320, 0, 0.72);
    const alt = ((tx + ty) & 1) ? 3 : 0;

    // Exposed basalt cliff drop-offs facing the camera
    const wallFill = `rgb(${Math.round(52 + fog * 42)},${Math.round(30 + fog * 14)},${Math.round(22 + fog * 4)})`;
    const wallSide = `rgb(${Math.round(38 + fog * 36)},${Math.round(22 + fog * 12)},${Math.round(18 + fog * 4)})`;
    const isBridgeOpen = br ? br.open : false;
    const zBot = zTop - 36;
    if ((isBridgeOpen || !solid(tx, ty - 1)) && P.y < y0) {
      drawQuad3D(c00, c10, toCam(x1, y0, zBot), toCam(x0, y0, zBot), wallFill, 'rgba(255,140,45,0.28)', 1);
    }
    if ((isBridgeOpen || !solid(tx, ty + 1)) && P.y > y1) {
      drawQuad3D(c11, c01, toCam(x0, y1, zBot), toCam(x1, y1, zBot), wallFill, 'rgba(255,140,45,0.28)', 1);
    }
    if ((isBridgeOpen || !solid(tx - 1, ty)) && P.x < x0) {
      drawQuad3D(c01, c00, toCam(x0, y0, zBot), toCam(x0, y1, zBot), wallSide, 'rgba(255,120,40,0.24)', 1);
    }
    if ((isBridgeOpen || !solid(tx + 1, ty)) && P.x > x1) {
      drawQuad3D(c10, c11, toCam(x1, y1, zBot), toCam(x1, y0, zBot), wallSide, 'rgba(255,120,40,0.24)', 1);
    }

    // Top volcanic stone slab (shifting bridges glow warm amber, pulsing molten gold during warning!)
    let topFill;
    if (br) {
      const warnGlow = br.state === 'warn' && Math.sin(G.time * (14 + br.warnFrac * 18) + br.phase) > -0.25;
      if (warnGlow) topFill = `rgb(${Math.round(lerp(175, 195, fog))},${Math.round(lerp(82, 72, fog))},${Math.round(lerp(24, 24, fog))})`;
      else topFill = `rgb(${Math.round(lerp(92 + alt * 3, 138, fog))},${Math.round(lerp(66 + alt * 2, 58, fog))},${Math.round(lerp(48, 30, fog))})`;
    } else {
      const baseR = Math.round(lerp(76 + alt * 3, 128, fog));
      const baseG = Math.round(lerp(60 + alt * 2, 56, fog));
      const baseB = Math.round(lerp(52 + alt * 2, 30, fog));
      topFill = `rgb(${baseR},${baseG},${baseB})`;
    }
    drawQuad3D(c00, c10, c11, c01, topFill, br ? 'rgba(255,165,55,0.55)' : `rgba(22,8,4,${(0.35 - fog * 0.2).toFixed(2)})`, br ? 1.3 : 0.9);

    // Bright beveled walkway edges so corridors & turns read unmistakably in 3D!
    const eN = isBridgeOpen || !solid(tx, ty - 1), eS = isBridgeOpen || !solid(tx, ty + 1);
    const eW = isBridgeOpen || !solid(tx - 1, ty), eE = isBridgeOpen || !solid(tx + 1, ty);
    if (eN || eS || eW || eE) {
      ctx.strokeStyle = br ? `rgba(255,225,115,${(0.85 - fog * 0.4).toFixed(2)})` : `rgba(255,198,125,${(0.72 - fog * 0.45).toFixed(2)})`;
      ctx.lineWidth = Math.max(1.2, 2.2 - fog);
      ctx.beginPath();
      if (eN) drawEdge3D(c00, c10);
      if (eS) drawEdge3D(c01, c11);
      if (eW) drawEdge3D(c00, c01);
      if (eE) drawEdge3D(c10, c11);
      ctx.stroke();
    }
  }

  // 3) Ground rings (dive telegraph & scorch hazards)
  const drawGroundRing = (wx, wy, rad, fill, stroke, lw) => {
    const cc = toCam(wx, wy, 1.5);
    if (cc[1] < NEAR + 4 || cc[1] > MAX_DIST) return;
    const sp = proj(cc), sc = FOCAL / cc[1];
    const rxS = rad * sc, ryS = clamp(rad * sc * 0.34, 4, ch * 0.45);
    if (sp[0] + rxS < 0 || sp[0] - rxS > cw) return;
    if (fill) { ctx.fillStyle = fill; ell(sp[0], sp[1], rxS, ryS); ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ell(sp[0], sp[1], rxS, ryS); ctx.stroke(); }
  };
  for (const h of G.hazards) {
    if (h.warn > 0) drawGroundRing(h.x, h.y, h.r, 'rgba(255,120,20,0.28)', 'rgba(255,210,70,0.85)', 2);
    else drawGroundRing(h.x, h.y, h.r, 'rgba(255,95,20,0.45)', 'rgba(255,220,90,0.8)', 2.2);
  }
  if (D.flight && (D.flight.mode === 'telegraph' || D.flight.mode === 'dive')) {
    const p = D.flight.mode === 'telegraph' ? clamp(D.flight.t / D.flight.dur, 0, 1) : 1;
    drawGroundRing(D.flight.tx, D.flight.ty, 74, `rgba(255,40,18,${0.2 + p * 0.25})`, '#ff5828', 3);
    drawGroundRing(D.flight.tx, D.flight.ty, 74 * p, 'rgba(255,130,30,0.35)', '#ffe88a', 2);
  }

  // 4) Collect & depth-sort all 3D billboards (back-to-front)
  const objs = [];
  const pushObj = (wx, wy, wz, kind, ref) => {
    const c = toCam(wx, wy, wz);
    if (c[1] < NEAR + 2 || c[1] > MAX_DIST + 80) return;
    const sx = CX + (c[0] / c[1]) * FOCAL;
    if (sx < -160 || sx > cw + 160) return;
    const sy = HY - (c[2] / c[1]) * FOCAL;
    objs.push({ d: c[1], sx, sy, sc: FOCAL / c[1], kind, ref });
  };

  if (M.braziers) for (const br of M.braziers) pushObj(br.x, br.y, 10, 'brazier', br);
  for (const c of G.chests) pushObj(c.x, c.y, 0, 'chest', c);
  for (const pk of G.pickups) pushObj(pk.x, pk.y, 16 + Math.sin(G.time * 4.5 + pk.phase) * 4, 'pickup', pk);
  for (const m of G.minions) if (m.alive) pushObj(m.x, m.y, (m.z || 0) + 12, 'minion', m);
  for (const s of D.segs) if (s.alive) pushObj(s.x, s.y, (s.z || 0) + (s.i === D.leader ? 22 : s.dr * 0.78), s.i === D.leader ? 'head' : 'seg', s);
  for (const b of G.bullets) pushObj(b.x, b.y, b.z || 15, 'bullet', b);
  for (const f of G.fireballs) pushObj(f.x, f.y, 18, 'fireball', f);
  for (const p of G.parts) pushObj(p.x, p.y, p.z || 10, 'part', p);

  objs.sort((a, b) => b.d - a.d);

  const pal = D.paletteIdx || 0;
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i], sc = o.sc;
    if (o.kind === 'brazier') {
      const fl = 0.85 + 0.2 * Math.sin(G.time * 11 + o.ref.phase);
      const gs = 46 * sc * fl;
      ctx.drawImage(SPR.glowOrange, o.sx - gs * 0.5, o.sy - gs * 0.6, gs, gs);
      ctx.fillStyle = '#362119'; ctx.fillRect(o.sx - 5 * sc, o.sy, 10 * sc, 10 * sc);
    } else if (o.kind === 'minion') {
      const m = o.ref, r = clamp(m.r * sc * 1.15, 4, 48);
      if (m.type === 'fire_imp') ctx.drawImage(SPR.glowFire, o.sx - r * 2, o.sy - r * 2, r * 4, r * 4);
      ctx.fillStyle = m.flash > 0 ? '#fff' : (m.type === 'fire_imp' ? '#ff5614' : '#b82414');
      ctx.strokeStyle = '#ffe57a'; ctx.lineWidth = Math.max(1.2, 1.8 * sc);
      ctx.beginPath(); ctx.arc(o.sx, o.sy, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff59d';
      ctx.beginPath(); ctx.arc(o.sx - r * 0.3, o.sy - r * 0.15, Math.max(1.5, r * 0.18), 0, TAU);
      ctx.arc(o.sx + r * 0.3, o.sy - r * 0.15, Math.max(1.5, r * 0.18), 0, TAU); ctx.fill();
      if (m.hp < m.max && sc > 0.2) hpBar(o.sx, o.sy - r - 8, Math.min(48, 28 * sc), m.hp / m.max, '#ff7840');
    } else if (o.kind === 'chest') {
      const c = o.ref;
      const w = (c.locked ? 44 : 40) * sc, h = (c.locked ? 42 : 38) * sc;
      if (c.locked) {
        const kc = KEY_COLORS[c.keyColor] || KEY_COLORS.ruby;
        const hasKey = P.keys && (P.keys[c.keyColor] || 0) > 0;
        ctx.globalAlpha = hasKey ? 0.85 : 0.52;
        ctx.drawImage(SPR[kc.glow] || SPR.glowRuby, o.sx - w * 0.78, o.sy - h * 1.12, w * 1.56, w * 1.56);
        ctx.globalAlpha = 1;
        ctx.drawImage(SPR.metalChest[c.keyColor] || SPR.metalChest.ruby, o.sx - w * 0.5, o.sy - h * 0.9, w, h);
        if (sc > 0.25) {
          const titan = G.fx && G.fx.titanT > 0;
          ctx.textAlign = 'center'; ctx.font = `900 ${clamp(Math.round(11 * sc * 0.65), 10, 15)}px system-ui,sans-serif`;
          ctx.fillStyle = hasKey ? '#fff4a8' : (titan ? '#ffe078' : kc.hi);
          ctx.fillText(hasKey ? '🔓 WALK UP TO OPEN (2×)' : (titan ? '🦖 TITAN BREAKABLE!' : `🔒 ${kc.name.toUpperCase()} VAULT`), o.sx, o.sy - h * 0.94);
        }
        if (c.hp < c.max && sc > 0.2) hpBar(o.sx, o.sy - h * 1.08, Math.min(72, 40 * sc), c.hp / c.max, kc.col);
      } else {
        ctx.globalAlpha = 0.5;
        ctx.drawImage(SPR.glowGold, o.sx - w * 0.72, o.sy - h * 1.05, w * 1.44, w * 1.44);
        ctx.globalAlpha = 1;
        ctx.drawImage(SPR.chest, o.sx - w * 0.5, o.sy - h * 0.9, w, h);
        if (c.hp < c.max && sc > 0.2) hpBar(o.sx, o.sy - h, Math.min(64, 34 * sc), c.hp / c.max, '#ffd23a');
      }
    } else if (o.kind === 'pickup') {
      const it = ITEMS[o.ref.id]; if (!it) continue;
      const r = clamp(12 * sc, 5, 36);
      ctx.drawImage(SPR[it.glow] || SPR.glowGold, o.sx - r * 2.1, o.sy - r * 2.1, r * 4.2, r * 4.2);
      ctx.fillStyle = 'rgba(18,8,5,0.85)'; ctx.strokeStyle = it.col; ctx.lineWidth = clamp(2.0 * sc, 1.5, 4);
      ctx.beginPath(); ctx.arc(o.sx, o.sy, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `${Math.max(11, Math.round(r * 1.32))}px system-ui,sans-serif`;
      ctx.fillText(it.emoji, o.sx, o.sy + 1);
      ctx.textBaseline = 'alphabetic';
    } else if (o.kind === 'seg') {
      const sg = o.ref;
      const img = (sg.i % 2 === 1 && sg.dr > 13) ? SPR.segSpinePal[pal][sg.col] : SPR.segPal[pal][sg.col];
      const sScale = (sg.dr / 28) * sc * 0.95;
      const iw = 76 * sScale, ih = 84 * sScale;
      ctx.drawImage(img, o.sx - iw * 0.5, o.sy - ih * 0.55, iw, ih);
      if (sg.flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${Math.min(0.8, sg.flash * 8)})`;
        ell(o.sx, o.sy, sg.dr * sc * 0.85, sg.dr * sc * 0.76); ctx.fill();
      }
      if (sg.hp < sg.max && sc > 0.22) hpBar(o.sx, o.sy - ih * 0.58, Math.min(54, 28 * sc), sg.hp / sg.max, sg.hp / sg.max > 0.35 ? '#6bff6b' : '#ff6a4a');
    } else if (o.kind === 'head') {
      drawFPHead(o.sx, o.sy, sc * 0.95, D, o.ref);
    } else if (o.kind === 'bullet') {
      const gs = clamp((o.ref.r + 5) * 2.2 * sc, 6, 44);
      ctx.drawImage(o.ref.crit ? SPR.glowCrit : SPR.glowBullet, o.sx - gs * 0.5, o.sy - gs * 0.5, gs, gs);
    } else if (o.kind === 'fireball') {
      const gs = clamp((o.ref.r + 8) * 2.4 * sc, 10, 74);
      ctx.drawImage(SPR.glowFire, o.sx - gs * 0.5, o.sy - gs * 0.5, gs, gs);
    } else if (o.kind === 'part') {
      const sz = clamp(o.ref.size * sc * 1.1, 1.5, 14);
      ctx.globalAlpha = clamp(o.ref.life / o.ref.max, 0, 1);
      ctx.fillStyle = o.ref.col;
      ctx.fillRect(o.sx - sz * 0.5, o.sy - sz * 0.5, sz, sz);
      ctx.globalAlpha = 1;
    }
  }

  // 5) Floating 3D combat/pickup texts in front of camera
  if (G.texts.length) {
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,4,0,0.85)';
    for (const t of G.texts) {
      const prog = 1 - t.life / t.max;
      const cc = toCam(t.x, t.y, 26 + prog * 28);
      if (cc[1] < NEAR + 6 || cc[1] > MAX_DIST) continue;
      const sp = proj(cc);
      if (sp[0] < -40 || sp[0] > cw + 40) continue;
      const fsz = clamp(Math.round(t.size * (FOCAL / cc[1]) * 0.55), 11, 24);
      ctx.font = `900 ${fsz}px system-ui,sans-serif`;
      ctx.globalAlpha = clamp(t.life / t.max * 1.6, 0, 1);
      ctx.strokeText(t.txt, sp[0], sp[1]);
      ctx.fillStyle = t.col; ctx.fillText(t.txt, sp[0], sp[1]);
    }
    ctx.globalAlpha = 1;
  }

  // 6) 3D Auto-aim lock-on diamond + center crosshair
  if (G.fp.target) {
    const t = G.fp.target;
    const cc = toCam(t.x, t.y, (t.z || 0) + (t.dr ? t.dr * 0.8 : 16));
    if (cc[1] > NEAR + 4 && cc[1] < MAX_DIST + 80) {
      const sp = proj(cc);
      const sz = clamp(24 * (FOCAL / cc[1]), 14, 42);
      ctx.strokeStyle = '#ffe566'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sp[0], sp[1] - sz); ctx.lineTo(sp[0] + sz, sp[1]);
      ctx.lineTo(sp[0], sp[1] + sz); ctx.lineTo(sp[0] - sz, sp[1]);
      ctx.closePath(); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(255,245,215,0.72)'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(CX - 11, HY); ctx.lineTo(CX - 4, HY);
  ctx.moveTo(CX + 4, HY); ctx.lineTo(CX + 11, HY);
  ctx.moveTo(CX, HY - 11); ctx.lineTo(CX, HY - 4);
  ctx.moveTo(CX, HY + 4); ctx.lineTo(CX, HY + 11);
  ctx.stroke();
  ctx.fillStyle = '#fff3b8'; ctx.fillRect(CX - 1.5, HY - 1.5, 3, 3);

  // 7) First-Person Blaster Viewmodel (bottom-right aiming cleanly toward center crosshair!)
  const rec = P.muzzle > 0 ? 15 : 0;
  const gx = cw * 0.72 + Math.cos(G.fp.bob * 0.5) * (P.moving ? 6 : 0) + rec * 0.8;
  const gy = ch * 0.89 + Math.abs(Math.sin(G.fp.bob * 0.5)) * (P.moving ? 8 : 0) + rec;
  const barrelCol = st.chainLightning > 0 ? '#7ae8ff' : st.burnDps > 0 ? '#ff9632' : st.slowPct > 0 ? '#a8f0ff' : '#9ed4ff';
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(0.46);
  if (P.muzzle > 0) ctx.drawImage(SPR.glowBullet, -138, -46, 90, 90);
  // Weapon chassis pointing up-left toward reticle
  ctx.fillStyle = '#1f2330'; ctx.strokeStyle = '#0d0f17'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-98, -18); ctx.lineTo(52, -24); ctx.lineTo(64, 34); ctx.lineTo(-82, 22); ctx.closePath(); ctx.fill(); ctx.stroke();
  // Barrel tip
  ctx.fillStyle = '#3a4259'; ctx.fillRect(-108, -12, 16, 20); ctx.strokeRect(-108, -12, 16, 20);
  // Elemental energy rail
  ctx.fillStyle = barrelCol; ctx.fillRect(-86, -10, 120, 9);
  ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.48; ctx.fillRect(-82, -8, 104, 3); ctx.globalAlpha = 1;
  // Cyan stickman gloved hand gripping blaster
  ctx.fillStyle = '#2596ff'; ctx.strokeStyle = '#0f3c96'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.ellipse(24, 24, 34, 24, -0.2, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8fe2ff'; ctx.beginPath(); ctx.ellipse(16, 15, 14, 8, -0.2, 0, TAU); ctx.fill();
  ctx.restore();

  // Subtle Eagle-Eye purple visor corner brackets
  ctx.strokeStyle = 'rgba(213,140,255,0.45)'; ctx.lineWidth = 2.5;
  const m = 10, ln = 26;
  ctx.beginPath();
  ctx.moveTo(m, m + ln); ctx.lineTo(m, m); ctx.lineTo(m + ln, m);
  ctx.moveTo(cw - m - ln, m); ctx.lineTo(cw - m, m); ctx.lineTo(cw - m, m + ln);
  ctx.moveTo(m, ch - m - ln); ctx.lineTo(m, ch - m); ctx.lineTo(m + ln, ch - m);
  ctx.moveTo(cw - m - ln, ch - m); ctx.lineTo(cw - m, ch - m); ctx.lineTo(cw - m, ch - m - ln);
  ctx.stroke();
}

function drawAnomalyPostFx(camX, camY, curZoom, mirror, isFP) {
  const fx = G.fx;
  if (!fx || G.state === 'title') return;

  // 1) Chrono Bullet-Time cool cyan wash + edge glow
  if (fx.chronoT > 0) {
    ctx.fillStyle = 'rgba(35,155,255,0.12)';
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(95,235,255,0.58)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, cw - 4, ch - 4);
  }

  // 2) Mirror-Dimension Rift amethyst border & center axis glint
  if (fx.mirrorT > 0) {
    ctx.fillStyle = 'rgba(170,65,255,0.09)';
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(218,125,255,0.72)';
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, cw - 5, ch - 5);
    ctx.strokeStyle = 'rgba(235,180,255,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cw * 0.5, 0); ctx.lineTo(cw * 0.5, ch); ctx.stroke();
  }

  // 3) Volcanic Eclipse pitch-black spotlight + glowing dragon eyes shining through darkness!
  if (fx.eclipseT > 0 && SPR.eclipseMask && !fx.drone.active) {
    const P = G.player, D = G.dragon;
    let px = cw * 0.5, py = ch * 0.5, r = Math.min(cw, ch) * 0.44;
    if (!isFP && P) {
      let sx0 = (P.x + SKX * P.y - camX) * curZoom + cw * 0.5;
      if (mirror) sx0 = cw - sx0;
      px = sx0;
      py = (SKY * P.y - 16 - camY) * curZoom + ch * 0.5;
      r = clamp(215 * curZoom, 150, 295);
    }
    const x0 = Math.floor(px - r), y0 = Math.floor(py - r), sz = Math.ceil(r * 2);
    ctx.drawImage(SPR.eclipseMask, x0, y0, sz, sz);
    ctx.fillStyle = 'rgba(6,2,10,0.95)';
    if (y0 > 0) ctx.fillRect(0, 0, cw, y0);
    if (y0 + sz < ch) ctx.fillRect(0, y0 + sz, cw, ch - (y0 + sz));
    const midY = Math.max(0, y0), midH = Math.min(ch, y0 + sz) - midY;
    if (midH > 0) {
      if (x0 > 0) ctx.fillRect(0, midY, x0, midH);
      if (x0 + sz < cw) ctx.fillRect(x0 + sz, midY, cw - (x0 + sz), midH);
    }
    // Glowing predatory dragon eyes piercing the volcanic dark!
    if (D && D.segs[D.leader] && D.segs[D.leader].alive) {
      const h = D.segs[D.leader];
      let ex = -999, ey = -999, sep = 8;
      if (!isFP) {
        let hx = (h.x + SKX * h.y - camX) * curZoom + cw * 0.5;
        if (mirror) hx = cw - hx;
        ex = hx;
        ey = (SKY * h.y - 26 - (h.z || 0) - camY) * curZoom + ch * 0.5;
        sep = 7 * curZoom;
      } else if (P) {
        const dx = h.x - P.x, dy = h.y - P.y;
        const cY = Math.cos(G.fp.yaw), sY = Math.sin(G.fp.yaw);
        const fwd = dx * cY + dy * sY, right = -dx * sY + dy * cY;
        if (fwd > 22) {
          const focal = Math.min(cw, ch) * 0.72;
          ex = cw * 0.5 + (right / fwd) * focal;
          ey = ch * 0.46 - ((22 + (h.z || 0) - 34) / fwd) * focal;
          sep = clamp(2400 / fwd, 4, 24);
        }
      }
      if (ex > -40 && ex < cw + 40 && ey > -40 && ey < ch + 40) {
        ctx.drawImage(SPR.glowFire, ex - sep * 3, ey - sep * 2, sep * 6, sep * 4);
        ctx.fillStyle = '#fff89c';
        ctx.beginPath(); ctx.arc(ex - sep, ey, Math.max(2.6, sep * 0.45), 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(ex + sep, ey, Math.max(2.6, sep * 0.45), 0, TAU); ctx.fill();
      }
    }
  }

  // 4) Orbital Drone Satellite tactical radar overlay & targeting reticle
  if (fx.drone.active) {
    ctx.fillStyle = 'rgba(8,34,24,0.16)';
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(95,255,185,0.11)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 40; x < cw; x += 64) { ctx.moveTo(x, 0); ctx.lineTo(x, ch); }
    for (let y = 40; y < ch; y += 64) { ctx.moveTo(0, y); ctx.lineTo(cw, y); }
    ctx.stroke();
    // Targeting reticle at cursor (or dragon head if cursor not on canvas)
    let rx = input.mx, ry = input.my;
    if (!input.mouseIn && G.dragon && G.dragon.segs[G.dragon.leader]) {
      const h = G.dragon.segs[G.dragon.leader];
      rx = (h.x + SKX * h.y - camX) * curZoom + cw * 0.5;
      ry = (SKY * h.y - camY) * curZoom + ch * 0.5;
    }
    const rad = Math.max(24, 112 * curZoom);
    ctx.strokeStyle = 'rgba(115,255,215,0.88)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(rx, ry, rad, 0, TAU); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rx - rad - 12, ry); ctx.lineTo(rx - 10, ry);
    ctx.moveTo(rx + 10, ry); ctx.lineTo(rx + rad + 12, ry);
    ctx.moveTo(rx, ry - rad - 12); ctx.lineTo(rx, ry - 10);
    ctx.moveTo(rx, ry + 10); ctx.lineTo(rx, ry + rad + 12);
    ctx.stroke();
    ctx.fillStyle = 'rgba(6,28,22,0.84)';
    ctx.fillRect(cw * 0.5 - 238, ch - 46, 476, 28);
    ctx.strokeStyle = '#6bffc8'; ctx.lineWidth = 1.5;
    ctx.strokeRect(cw * 0.5 - 238, ch - 46, 476, 28);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 12px system-ui,sans-serif'; ctx.fillStyle = '#a8ffe2';
    ctx.fillText(`🛰️ CLICK / TAP TARGET OR PRESS SPACE FOR ORBITAL LASER (${fx.drone.shots} LEFT)`, cw * 0.5, ch - 32);
  }
}

function drawOverlay() {
  if (G.state === 'title') return;
  const D = G.dragon, P = G.player, fx = G.fx;
  const drone = fx && fx.drone.active;
  const mirror = fx && fx.mirrorT > 0 && !drone;
  if (!G.fp.active && !drone) {
    const toScr = (x, y) => {
      let sx = (x + SKX * y - G.cam.x) * zoom + cw / 2;
      if (mirror) sx = cw - sx;
      return { x: sx, y: (SKY * y - G.cam.y) * zoom + ch / 2 };
    };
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
      if (fx && fx.swap.active) {
        let bt = null, bd = 1e9;
        for (const t of fx.swap.totems) { if (!t.alive) continue; const d = hyp(t.x - D.x, t.y - D.y); if (d < bd) { bd = d; bt = t; } }
        if (bt) arrow(bt.x, bt.y, '#ffe552');
      } else {
        const h = D.segs[D.leader]; if (h && h.alive) arrow(h.x, h.y, D.flight.mode !== 'ground' ? '#ff9d2a' : '#ff3a22');
        let bc = null, bd = 1e9; for (const c of G.chests) { const d = hyp(c.x - P.x, c.y - P.y); if (d < bd) { bd = d; bc = c; } }
        if (bc) arrow(bc.x, bc.y, bc.locked ? KEY_COLORS[bc.keyColor].col : '#ffd23a');
      }
    }
  } else if (G.fp.active && G.state === 'playing') {
    // In First-Person mode, alert if dragon head is closing in behind you!
    const h = D.segs[D.leader];
    if (h && h.alive) {
      const dx = h.x - P.x, dy = h.y - P.y, dist = hyp(dx, dy);
      const fwd = dx * Math.cos(G.fp.yaw) + dy * Math.sin(G.fp.yaw);
      if (dist < 260 && fwd < 0) {
        const pulse = 0.65 + 0.35 * Math.sin(G.time * 16);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = 'rgba(180,22,12,0.88)';
        ctx.fillRect(cw * 0.5 - 108, ch - 52, 216, 26);
        ctx.strokeStyle = '#ff9966'; ctx.lineWidth = 1.6;
        ctx.strokeRect(cw * 0.5 - 108, ch - 52, 216, 26);
        ctx.textAlign = 'center'; ctx.font = '900 13px system-ui,sans-serif';
        ctx.fillStyle = '#fff2c8';
        ctx.fillText('⚠ DRAGON RIGHT BEHIND YOU!', cw * 0.5, ch - 34);
        ctx.globalAlpha = 1;
      }
    }
  }
  if (!drone && SETTINGS.showMinimap) {
    const mm = G.R.mini, mw = Math.min(170, cw * 0.26), sc = mw / mm.width, mh = mm.height * sc;
    const mx = cw - mw - 12, my = 56;
    if (!G.R.miniLive) {
      const ml = document.createElement('canvas');
      ml.width = mm.width; ml.height = mm.height;
      G.R.miniLive = ml;
      G.R.miniLiveCtx = ml.getContext('2d');
      G.R.miniTick = -99;
    }
    if (tickCounter - G.R.miniTick >= 4 || tickCounter < G.R.miniTick) {
      G.R.miniTick = tickCounter;
      const mg = G.R.miniLiveCtx;
      mg.clearRect(0, 0, mm.width, mm.height);
      mg.drawImage(mm, 0, 0);
      const invT = 3 / T;
      if (G.M && G.M.bridges && G.M.bridges.length) {
        for (let i = 0; i < G.M.bridges.length; i++) {
          const b = G.M.bridges[i];
          if (!b.open && b.state !== 'warn') continue;
          mg.fillStyle = b.open ? '#2c0904' : '#ffaa28';
          mg.fillRect((b.x0 - MARGIN) * invT, (b.y0 - MARGIN) * invT, 6, 6);
        }
      }
      for (let i = 0; i < G.chests.length; i++) {
        const c = G.chests[i];
        mg.fillStyle = c.locked ? KEY_COLORS[c.keyColor].col : '#ffd23a';
        const z = c.locked ? 4.5 / sc : 3.5 / sc;
        mg.fillRect((c.x - MARGIN) * invT - z * 0.5, (c.y - MARGIN) * invT - z * 0.5, z, z);
      }
      for (let i = 0; i < G.pickups.length; i++) {
        const pk = G.pickups[i], it = ITEMS[pk.id]; if (!it) continue;
        mg.fillStyle = it.col || '#6bff95';
        const z = ((it.slot === 'key' || it.slot === 'view' || it.slot === 'anomaly') ? 4.2 : 3) / sc;
        mg.fillRect((pk.x - MARGIN) * invT - z * 0.5, (pk.y - MARGIN) * invT - z * 0.5, z, z);
      }
      for (let i = 0; i < G.minions.length; i++) {
        const m = G.minions[i]; if (!m.alive) continue;
        mg.fillStyle = m.type === 'fire_imp' ? '#ffae38' : '#ff4d28';
        const z = 4 / sc;
        mg.fillRect((m.x - MARGIN) * invT - z * 0.5, (m.y - MARGIN) * invT - z * 0.5, z, z);
      }
      if (fx && fx.swap.active) {
        mg.fillStyle = '#fff066';
        const z = 7 / sc;
        for (let i = 0; i < fx.swap.totems.length; i++) {
          const t = fx.swap.totems[i]; if (!t.alive) continue;
          mg.fillRect((t.x - MARGIN) * invT - z * 0.5, (t.y - MARGIN) * invT - z * 0.5, z, z);
        }
      }
      if (fx && fx.clone) {
        mg.fillStyle = '#6cf4ff';
        const z = 5 / sc;
        mg.fillRect((fx.clone.x - MARGIN) * invT - z * 0.5, (fx.clone.y - MARGIN) * invT - z * 0.5, z, z);
      }
      const segStep = D.segs.length > 40 ? 2 : 1;
      for (let si = 0; si < D.segs.length; si++) {
        const s = D.segs[si];
        if (!s.alive) continue;
        const isHead = s.i === D.leader;
        if (!isHead && (si % segStep) !== 0) continue;
        mg.fillStyle = isHead ? (D.flight.mode !== 'ground' ? '#fff066' : '#ff2a10') : '#ff6a3a';
        const z = (isHead ? 4.8 : 2.6) / sc;
        mg.fillRect((s.x - MARGIN) * invT - z * 0.5, (s.y - MARGIN) * invT - z * 0.5, z, z);
      }
      {
        const px = (P.x - MARGIN) * invT, py = (P.y - MARGIN) * invT;
        if (G.fp.active) {
          mg.fillStyle = 'rgba(130,235,255,0.34)';
          mg.beginPath(); mg.moveTo(px, py);
          mg.arc(px, py, 22 / sc, G.fp.yaw - 0.55, G.fp.yaw + 0.55);
          mg.closePath(); mg.fill();
        }
        const pz = 6 / sc;
        mg.fillStyle = '#6fd0ff'; mg.fillRect(px - pz * 0.5, py - pz * 0.5, pz, pz);
      }
    }
    ctx.globalAlpha = 0.92; ctx.drawImage(G.R.miniLive, mx, my, mw, mh); ctx.globalAlpha = 1;
  }

  // Combo / Style Meter & Live Run Score (when enabled in Settings)
  if (SETTINGS.showCombo && G.state === 'playing') {
    const cb = G.combo;
    // Compact score badge bottom-left
    ctx.save();
    ctx.fillStyle = 'rgba(18,8,5,0.78)';
    ctx.strokeStyle = 'rgba(255,205,115,0.42)'; ctx.lineWidth = 1.4;
    ctx.fillRect(14, ch - 42, 134, 26);
    ctx.strokeRect(14, ch - 42, 134, 26);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 12px system-ui,sans-serif'; ctx.fillStyle = '#ffe588';
    ctx.fillText(`⭐ ${Math.round(G.score).toLocaleString()}`, 22, ch - 29);

    if (cb && (cb.count > 0 || cb.meter > 4)) {
      const bx = 14, by = ch - 68, bw = 134, bh = 18;
      ctx.fillStyle = 'rgba(12,6,18,0.82)'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = cb.col || '#7cf4ff';
      ctx.fillRect(bx + 1, by + 1, (bw - 2) * clamp(cb.meter / 100, 0, 1), bh - 2);
      ctx.strokeStyle = 'rgba(140,240,255,0.55)'; ctx.lineWidth = 1.2;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.textAlign = 'center'; ctx.font = '900 10.5px system-ui,sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(`${cb.count} HIT · ×${cb.mult.toFixed(2)}`, bx + bw * 0.5, by + bh * 0.5 + 0.5);
      if (cb.textT > 0 && cb.text) {
        ctx.globalAlpha = clamp(cb.textT / 0.45, 0, 1);
        ctx.font = '900 17px system-ui,sans-serif';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3.5;
        ctx.strokeText(cb.text, bx + bw * 0.5, by - 13);
        ctx.fillStyle = cb.col || '#ffe066';
        ctx.fillText(cb.text, bx + bw * 0.5, by - 13);
      }
    }
    ctx.restore();
  }

  if (input.joy) {
    const j = input.joy;
    ctx.globalAlpha = 0.42; ctx.fillStyle = '#140602'; ctx.beginPath(); ctx.arc(j.bx, j.by, 56, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,120,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.globalAlpha = 0.85; ctx.fillStyle = '#ffdf9a'; ctx.beginPath(); ctx.arc(j.bx + j.vx * 40, j.by + j.vy * 40, 24, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  }
}

let lastFlashStr = '0';
function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sh = G.shake, ox = sh > 0.1 ? (Math.random() - 0.5) * sh * 1.6 : 0, oy = sh > 0.1 ? (Math.random() - 0.5) * sh * 1.6 : 0;
  if (G.fp.active && G.state !== 'title' && G.M) {
    renderFirstPerson(ox, oy);
    drawAnomalyPostFx(0, 0, zoom, false, true);
    drawOverlay();
  } else {
    drawBackground();
    if (!G.M) return;
    const drone = G.fx && G.fx.drone.active && G.state !== 'title';
    const mirror = G.fx && G.fx.mirrorT > 0 && !drone && G.state !== 'title';
    let camX = G.cam.x + ox, camY = G.cam.y + oy, curZoom = zoom;
    if (drone) {
      const dc = droneCam();
      camX = dc.cx + ox; camY = dc.cy + oy; curZoom = dc.z;
    }
    const kk = dpr * curZoom;
    const halfW = cw / (2 * curZoom), halfH = ch / (2 * curZoom);
    viewL = camX - halfW; viewR = camX + halfW; viewT = camY - halfH; viewB = camY + halfH;
    if (mirror) {
      ctx.setTransform(-kk, 0, 0, kk, (dpr * cw) / 2 + camX * kk, (dpr * ch) / 2 - camY * kk);
    } else {
      ctx.setTransform(kk, 0, 0, kk, (dpr * cw) / 2 - camX * kk, (dpr * ch) / 2 - camY * kk);
    }
    drawWorld();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawAnomalyPostFx(camX, camY, curZoom, mirror, false);
    drawOverlay();
  }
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
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (window.__onlineLocked) return;
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    input.keys[k] = true;
    if (k === ' ' || k === 'shift') triggerDash();
    if (k === 'j') triggerJump();
    if (k === 'q') usePotion();
    if (k === 'e') useActiveItem();
    if (k === 'v' && G.state === 'playing') {
      if (G.fp.active) toggleFirstPerson(false);
      else if (G.fx && G.fx.drone.active) { G.fx.drone.active = false; G.fx.drone.t = 0; }
    }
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
    if (G.state === 'playing' && G.fx && G.fx.drone.active) {
      input.mx = e.clientX; input.my = e.clientY; input.mouseIn = true;
      const w = screenToWorld(e.clientX, e.clientY);
      fireDroneStrike(w.x, w.y);
      e.preventDefault();
      return;
    }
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
  const sb = $('settingsbtn'); if (sb) sb.addEventListener('click', openSettings);
  const svb = $('saveSettingsBtn'); if (svb) svb.addEventListener('click', saveSettingsFromUI);
  const svol = $('sfxVol'), sval = $('sfxVal');
  if (svol && sval) svol.addEventListener('input', () => { sval.textContent = Math.round((parseFloat(svol.value) || 0) * 100) + '%'; });
  const dsb = $('dailySeedBtn'), dsd = $('dailySeedDisplay'), sin = $('seedInput');
  if (dsd) dsd.textContent = getDailyDateStr();
  if (dsb) dsb.addEventListener('click', () => {
    G.seedMode = G.seedMode === 'daily' ? 'random' : 'daily';
    dsb.classList.toggle('active', G.seedMode === 'daily');
    if (sin && G.seedMode === 'daily') sin.value = '';
  });
  if (sin) sin.addEventListener('input', () => {
    G.customSeedStr = sin.value.trim();
    G.seedMode = G.customSeedStr ? 'custom' : 'random';
    if (dsb) dsb.classList.remove('active');
  });
  const bindAct = (id, fn) => {
    const el = $(id); if (!el) return;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); initAudio(); fn(); });
    el.addEventListener('click', (e) => { e.stopPropagation(); initAudio(); fn(); });
  };
  bindAct('dashbtn', triggerDash);
  bindAct('jumpbtn', triggerJump);
  bindAct('potionbtn', usePotion);
  bindAct('itembtn', useActiveItem);
  bindAct('fpbadge', () => { if (G.fp.active) toggleFirstPerson(false); });
  const bn = $('diff-normal'), bh = $('diff-hard');
  if (bn) bn.addEventListener('click', () => setDifficulty('normal'));
  if (bh) bh.addEventListener('click', () => setDifficulty('hard'));
}

// ============================================================ main loop
let lastT = 0, errShown = false, avgFrameMs = 16, slowFrames = 0;
function frame(t) {
  requestAnimationFrame(frame);
  tickCounter++;
  const rawMs = lastT ? (t - lastT) : 16;
  const dt = Math.min(0.05, Math.max(0, rawMs / 1000)); lastT = t;
  if (rawMs < 200) {
    avgFrameMs = avgFrameMs * 0.9 + rawMs * 0.1;
    if (avgFrameMs > 21) {
      perfScale = Math.max(0.42, perfScale - 0.04);
      if (++slowFrames > 14 && maxDpr > 0.8) {
        maxDpr = maxDpr > 1.0 ? 0.95 : 0.8;
        slowFrames = 0;
        resize();
      }
    } else if (avgFrameMs < 17.5) {
      slowFrames = Math.max(0, slowFrames - 1);
      if (perfScale < 1) perfScale = Math.min(1, perfScale + 0.01);
    }
  }
  try {
    if (G.hitStopT > 0 && G.state === 'playing') {
      G.hitStopT = Math.max(0, G.hitStopT - dt);
      G.shake = Math.max(0, G.shake - 28 * dt);
    } else {
      update(dt);
    }
    render();
  } catch (e) { if (!errShown) { errShown = true; console.error(e); } }
}
G.getSpectateSnapshot = function () {
  const M = G.M, P = G.player, D = G.dragon, fx = G.fx;
  if (!M || !P || !D) return null;
  let dHp = 0;
  const segs = [];
  for (let i = 0; i < D.segs.length; i++) {
    const s = D.segs[i];
    if (!s.alive) continue;
    dHp += s.hp;
    // Send every segment for smooth snake curve; compact 5-tuple
    segs.push([
      Math.round(s.x), Math.round(s.y), Math.round(s.z || 0),
      Math.round(s.r), s.i === D.leader ? 1 : 0,
    ]);
  }
  const anomList = [];
  if (G.fp && G.fp.active) anomList.push('3D FP');
  if (fx) {
    if (fx.titan && fx.titan.t > 0) anomList.push('TITAN');
    if (fx.mirror && fx.mirror.t > 0) anomList.push('MIRROR');
    if (fx.chrono && fx.chrono.t > 0) anomList.push('CHRONO');
    if (fx.rider && fx.rider.active) anomList.push('RIDER');
    if (fx.swap && fx.swap.active) anomList.push('SWAP');
    if (fx.drone && fx.drone.active) anomList.push('DRONE');
    if (fx.eclipse && fx.eclipse.t > 0) anomList.push('ECLIPSE');
    if (fx.flood && fx.flood.t > 0) anomList.push('FLOOD');
  }
  const anomaly = anomList.join(' · ');
  const bridges = [];
  if (M.bridges && M.bridges.length) {
    for (let i = 0; i < M.bridges.length; i++) {
      const b = M.bridges[i];
      bridges.push([Math.round(b.x0), Math.round(b.y0), b.open ? 2 : (b.state === 'warn' ? 1 : 0)]);
    }
  }
  const chests = [];
  for (let i = 0; i < G.chests.length; i++) {
    const c = G.chests[i];
    chests.push([Math.round(c.x), Math.round(c.y), c.locked ? 1 : 0, c.keyColor || '']);
  }
  const pickups = [];
  for (let i = 0; i < G.pickups.length && i < 18; i++) {
    const pk = G.pickups[i];
    const it = ITEMS[pk.id];
    pickups.push([Math.round(pk.x), Math.round(pk.y), (it && it.col) || '#6bff95', (it && it.slot) || '']);
  }
  const minions = [];
  for (let i = 0; i < G.minions.length; i++) {
    const m = G.minions[i];
    if (!m.alive) continue;
    minions.push([Math.round(m.x), Math.round(m.y), m.type === 'fire_imp' ? 1 : 0]);
  }
  const bullets = [];
  for (let i = 0; i < G.bullets.length && i < 24; i++) {
    bullets.push([Math.round(G.bullets[i].x), Math.round(G.bullets[i].y)]);
  }
  const fireballs = [];
  for (let i = 0; i < G.fireballs.length && i < 12; i++) {
    fireballs.push([Math.round(G.fireballs[i].x), Math.round(G.fireballs[i].y)]);
  }
  const stats = {
    state: G.state,
    charId: P.charId || G.charId || 'default',
    level: G.level || 1,
    score: Math.round(G.score || 0),
    hp: Math.round(P.hp || 0),
    maxHp: Math.round(P.maxHp || 100),
    dragonHp: Math.round(dHp),
    dragonMax: Math.round(D.totalMax || 1),
    combo: (G.combo && G.combo.count) || 0,
    anomaly,
  };
  const frame = {
    t: Date.now(),
    st: G.state,
    lv: G.level || 1,
    sc: stats.score,
    cb: stats.combo,
    an: anomaly,
    m: {
      cols: M.cols, rows: M.rows, margin: MARGIN, s: S, tile: T,
      hE: Array.from(M.hE, (v) => (v ? 1 : 0)),
      vE: Array.from(M.vE, (v) => (v ? 1 : 0)),
      br: bridges,
    },
    p: [
      Math.round(P.x), Math.round(P.y), Math.round(P.z || 0),
      Math.round(P.hp || 0), Math.round(P.maxHp || 100), Math.round(P.shield || 0),
      +(P.lastDirX || 1).toFixed(2), +(P.lastDirY || 0).toFixed(2),
      (fx && fx.titan && fx.titan.t > 0) ? 1 : 0,
      (G.fp && G.fp.active) ? 1 : 0,
    ],
    d: {
      hp: stats.dragonHp, max: stats.dragonMax,
      fly: D.flight && D.flight.mode !== 'ground' ? 1 : 0,
      segs,
    },
    c: chests,
    k: pickups,
    mi: minions,
    b: bullets,
    f: fireballs,
  };
  return { stats, frame };
};

applyGraphicsSetting();
bindInput();
renderCharGrid();
syncSettingsUI();
// build an immediate live world backdrop for the title screen
newGame(true);
G.state = 'title';
setPlayingClass(false);
$('banner').classList.remove('on');
requestAnimationFrame(frame);
})();
