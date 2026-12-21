/* Dragon Run — core game logic (canvas + vanilla JS). Upgrades live in upgrades.js (window.UPGRADES). */
(() => {
'use strict';

// ============================================================ utils & projection
const TAU = Math.PI * 2, PI = Math.PI, hyp = Math.hypot, $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + Math.random() * (b - a);
function mulberry32(a) {
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuf(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function fmtNum(n) {
  const v = Math.abs(n);
  if (v >= 1e12) return (n / 1e12).toFixed(1) + 'T';
  if (v >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (v >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (v >= 1e4) return (n / 1e3).toFixed(1) + 'K';
  return String(Math.round(n));
}

// World (x,y,z) -> pseudo-3D oblique screen (x + SKX*y, SKY*y - z)
const T = 28, HW = 28, S = 112, DEPTH = 38, SKX = 0.3, SKY = 0.55, MARGIN = 10, PR = 9, SEG_R = 20, HEAD_R = 25, CHEST_R = 22;
const DASH_CD = 2.4, DASH_DUR = 0.24, DASH_INVUL = 0.44, DASH_MULT = 2.7;

const DIFFICULTIES = {
  normal: { hpMult: 1, speedMult: 1, flightCdP2: 14, flightCdP3: 9.5, telegraphDur: 1.12, recoverDur: 1.05, fireballCd: 4.8, fireballSpd: 270, diveDmg: 28, fireballDmg: 17, contactHead: 24, contactBody: 15, hazardDmg: 14 },
  hard: { hpMult: 1.35, speedMult: 1.15, flightCdP2: 10.5, flightCdP3: 7.4, telegraphDur: 0.92, recoverDur: 0.82, fireballCd: 3.6, fireballSpd: 315, diveDmg: 34, fireballDmg: 22, contactHead: 30, contactBody: 19, hazardDmg: 18 },
};
const LEVEL_THEMES = [
  { name: 'VOLCANIC WYRM', headMain: '#e02418', headDark: '#6b0a06', headHi: '#ff6a46', snout: '#e84126', wing: '#cc2214' },
  { name: 'OBSIDIAN WYRM', headMain: '#38303d', headDark: '#17111a', headHi: '#746680', snout: '#4a3d52', wing: '#4a1d42' },
  { name: 'INFERNO ELDER', headMain: '#a6144a', headDark: '#47061e', headHi: '#ff4f8b', snout: '#c91c5a', wing: '#961042' },
];
function levelCfg(lvl) {
  const n = Math.max(1, lvl | 0), k = n - 1, theme = LEVEL_THEMES[k % LEVEL_THEMES.length];
  const hpMult = n <= 3 ? (1 + k * 0.62 + Math.max(0, k - 1) * 0.18)
    : (n <= 15 ? 2.42 * Math.pow(1.62, n - 3) : 2.42 * Math.pow(1.62, 12) * Math.pow(1.18, n - 15));
  return {
    level: n, name: n <= 3 ? theme.name : `ABYSSAL WYRM ${n}`, paletteIdx: k % LEVEL_THEMES.length, theme,
    segs: Math.min(84, 49 + k * 7), hpMult,
    speedMult: Math.min(1.62, 1 + k * 0.11), dmgMult: 1 + k * 0.2, flightUnlock: Math.min(0.88, 0.72 + k * 0.05),
    flightCdMult: Math.max(0.5, 1 - k * 0.11), fireballCdMult: Math.max(0.45, 1 - k * 0.12),
    fireballCount: Math.min(5, 1 + Math.floor(k * 0.85)), frenzyFireballs: Math.min(7, 3 + k),
    doubleDive: n >= 3, extraDives: n >= 6 ? 2 : (n >= 3 ? 1 : 0), scorchAlways: n >= 2,
    colsBonus: Math.min(3, k), rowsBonus: Math.min(2, Math.floor(k / 2)),
    bridgeFrac: n < 2 ? 0 : Math.min(0.6, 0.18 + (n - 2) * 0.1), bridgeSlideFrac: n < 3 ? 0 : Math.min(0.48, 0.28 + (n - 3) * 0.07),
    bridgeCycle: Math.max(4.8, 8.6 - (n - 2) * 0.72), bridgeWarn: Math.max(1.1, 2.0 - (n - 2) * 0.18), bridgeDown: Math.min(3.6, 2.7 + (n - 2) * 0.18),
  };
}

// ============================================================ active items & key puzzle registry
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
  poison_orb: { id: 'poison_orb', name: 'Venom Blight', emoji: '☠️', slot: 'hazard', minLvl: 1, col: '#7cff3a', glow: 'glowGreen', desc: 'AVOID! -30% dmg & -20% spd for 7.5s (shoot 3× to purify!)' },
  cursed_chalice: { id: 'cursed_chalice', name: 'Cursed Chalice', emoji: '🩸', slot: 'hazard', minLvl: 10, col: '#ff2b6e', glow: 'glowRuby', desc: 'RISK! Drains 35% HP for 10s of 2× damage!' },
};
const TACTICAL_IDS = ['bomb', 'frost_nova', 'fury_elixir'];
const ANOMALY_ORB_IDS = ['chrono_orb', 'clone_orb', 'titan_orb', 'grapple_orb', 'drone_orb', 'mirror_orb', 'swap_orb'];
const unlockedAnomalies = (lvl) => ANOMALY_ORB_IDS.filter((id) => (ITEMS[id].minLvl || 1) <= Math.max(1, lvl | 0));
const signatureOrbForLevel = (lvl) => ({ 1: 'chrono_orb', 2: 'titan_orb', 3: 'grapple_orb', 4: 'drone_orb', 5: 'mirror_orb' })[lvl] || 'swap_orb';

// ============================================================ stats & ascension state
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
    let v = (typeof st[k] === 'number' && isFinite(st[k])) ? st[k] : d[k];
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
const getUpgrades = () => (Array.isArray(window.UPGRADES) && window.UPGRADES.length >= 2 ? window.UPGRADES : FALLBACK_UPGRADES);
const getAscUpgrades = (lvl) => (Array.isArray(window.ASCENSION_UPGRADES) ? window.ASCENSION_UPGRADES.filter((u) => lvl >= u.minLvl) : []);
const getForbiddenRelics = () => (Array.isArray(window.FORBIDDEN_RELICS) ? window.FORBIDDEN_RELICS : []);
const findUpgradeById = (id) => getUpgrades().find((x) => x.id === id) || (Array.isArray(window.ASCENSION_UPGRADES) && window.ASCENSION_UPGRADES.find((x) => x.id === id)) || getForbiddenRelics().find((x) => x.id === id) || null;
function makeDefaultAsc() {
  return {
    tier: 0, mult: 1, pctHp: 0, execCap: 0, bonusCrit: 0, phantomBlades: 0, afterburner: 0, resonance: 0,
    cannons: 0, railOvd: 0, vaultMastery: 0, horizon: 0, endless: 0, infinity: 0,
    levelMult: 1, vaultBonus: 1, crimsonStack: 0, shotCount: 0, hitCount: 0, weakSeg: -1,
    ionCd: 4, swarmCd: 0.35, pulsarCd: 3, fracCd: 10, fracT: 0, apocCd: 0.45, cannonCd: 0.32, beamCd: 0, voidPhaseT: 0,
    chronosRewind: 0, worldSoulCd: 0.35, bossMorphCd: 0, mirrorArmyCd: 0.35, severCount: 0, portalCd: 0,
  };
}

// ============================================================ audio & gradients
let AC = null, muted = false, lastSfx = {}, noiseBuf = null;
function initAudio() {
  try {
    if (!AC) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (C) {
        AC = new C(); const n = Math.floor(AC.sampleRate * 0.38); noiseBuf = AC.createBuffer(1, n, AC.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      }
    }
    if (AC && AC.state === 'suspended') AC.resume();
  } catch (e) { AC = null; }
}
function tone(freq, dur, type, vol, slide, delay) {
  if (muted || !AC) return;
  try {
    const sv = typeof SETTINGS !== 'undefined' ? SETTINGS.sfxVolume : 1; if (sv <= 0.001) return;
    const t0 = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
    g.gain.setValueAtTime((vol || 0.05) * sv, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  } catch (e) { /* ignore */ }
}
function noise(dur, vol, delay) {
  if (muted || !AC || !noiseBuf) return;
  try {
    const sv = typeof SETTINGS !== 'undefined' ? SETTINGS.sfxVolume : 1; if (sv <= 0.001) return;
    const t0 = AC.currentTime + (delay || 0), s = AC.createBufferSource(), g = AC.createGain(), d = Math.min(dur, 0.36);
    s.buffer = noiseBuf; g.gain.setValueAtTime((vol || 0.08) * sv, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    s.connect(g); g.connect(AC.destination); s.start(t0); s.stop(t0 + d + 0.02);
  } catch (e) { /* ignore */ }
}
const lGrad = (g, x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); for (let i = 0; i < stops.length; i += 2) gr.addColorStop(stops[i], stops[i + 1]); return gr; };
const rGrad = (g, x0, y0, r0, x1, y1, r1, stops) => { const gr = g.createRadialGradient(x0, y0, r0, x1, y1, r1); for (let i = 0; i < stops.length; i += 2) gr.addColorStop(stops[i], stops[i + 1]); return gr; };

const SFX_GAP = { shoot: 75, hit: 55, kill: 70, hurt: 150, flap: 220, clang: 140, zap: 95, boom: 130, bridge: 280, fireball: 150, laser: 130, purify: 90, poison: 180, roar: 350, pick: 80 };
const SFX_SPEC = {
  shoot: () => tone(740, 0.065, 'square', 0.022, 340), hit: () => tone(250, 0.05, 'triangle', 0.048, 120),
  kill: () => { noise(0.18, 0.09); tone(170, 0.2, 'sawtooth', 0.06, 48); },
  chest: () => [520, 780, 1040].forEach((f, i) => tone(f, i < 2 ? 0.1 + i * 0.02 : 0.22, 'triangle', i < 2 ? 0.07 : 0.075, null, i * 0.08)),
  clang: () => { tone(1280, 0.08, 'triangle', 0.06, 940); tone(1860, 0.09, 'sine', 0.04, 1420, 0.02); },
  unlock: () => [440, 554, 659, 880, 1108].forEach((f, i) => tone(f, 0.16, 'triangle', 0.075, null, i * 0.06)),
  fp: () => { tone(320, 0.16, 'sine', 0.06, 880); tone(640, 0.24, 'triangle', 0.055, 1280, 0.06); },
  hurt: () => { tone(150, 0.25, 'sawtooth', 0.09, 58); noise(0.12, 0.06); },
  pick: () => { tone(660, 0.08, 'square', 0.05); tone(990, 0.14, 'square', 0.05, null, 0.07); },
  potion: () => { tone(520, 0.09, 'sine', 0.07, 760); tone(780, 0.15, 'sine', 0.07, 1180, 0.08); },
  frost: () => { noise(0.2, 0.06); tone(1400, 0.28, 'sine', 0.06, 480); },
  fury: () => { tone(440, 0.1, 'sawtooth', 0.06, 880); tone(660, 0.18, 'sawtooth', 0.06, 1320, 0.08); },
  pickup: () => tone(740, 0.07, 'triangle', 0.06, 1100), dodge: () => tone(900, 0.08, 'sine', 0.05, 1500), zap: () => tone(1200, 0.06, 'sawtooth', 0.03, 300),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.26, 'triangle', 0.08, null, i * 0.14)),
  lose: () => [400, 320, 240, 160].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.07, null, i * 0.18)),
  dash: () => { noise(0.11, 0.055); tone(420, 0.14, 'sine', 0.05, 980); },
  jump: () => { tone(310, 0.12, 'sine', 0.06, 780); tone(520, 0.14, 'triangle', 0.045, 960, 0.03); },
  closecall: () => { tone(880, 0.08, 'triangle', 0.07, 1320); tone(1320, 0.16, 'triangle', 0.07, 1760, 0.07); },
  revive: () => [330, 440, 660, 880].forEach((f, i) => tone(f, 0.2, 'triangle', 0.08, null, i * 0.08)),
  boom: () => { noise(0.25, 0.1); tone(90, 0.25, 'sine', 0.1, 40); },
  roar: () => { tone(115, 0.65, 'sawtooth', 0.085, 52); tone(92, 0.65, 'square', 0.045, 42); noise(0.35, 0.05); },
  flap: () => { noise(0.16, 0.045); tone(110, 0.14, 'sine', 0.04, 65); },
  warn: () => { tone(560, 0.12, 'sawtooth', 0.045, 780); tone(780, 0.15, 'sawtooth', 0.045, 960, 0.15); },
  slam: () => { noise(0.38, 0.14); tone(75, 0.38, 'sawtooth', 0.12, 28); tone(120, 0.22, 'triangle', 0.08, 35); },
  fireball: () => { noise(0.15, 0.06); tone(320, 0.18, 'sawtooth', 0.055, 130); },
  bridge: () => { noise(0.22, 0.045); tone(95, 0.26, 'sawtooth', 0.045, 58); },
  chrono: () => { tone(780, 0.34, 'sine', 0.075, 190); tone(520, 0.38, 'triangle', 0.05, 120, 0.05); },
  laser: () => { noise(0.26, 0.11); tone(1400, 0.28, 'sawtooth', 0.08, 160); tone(220, 0.3, 'sine', 0.08, 55); },
  grapple: () => { tone(920, 0.09, 'square', 0.05, 1520); tone(460, 0.15, 'triangle', 0.05, 1180, 0.04); },
  eclipse: () => { tone(140, 0.55, 'sine', 0.08, 55); noise(0.32, 0.05); },
  titan: () => { tone(110, 0.35, 'sawtooth', 0.09, 220); tone(75, 0.35, 'triangle', 0.08, 45, 0.06); },
  swap: () => [330, 495, 660, 990].forEach((f, i) => tone(f, 0.14, 'sawtooth', 0.06, null, i * 0.05)),
  poison: () => { tone(240, 0.22, 'sawtooth', 0.075, 95); tone(190, 0.28, 'triangle', 0.06, 72, 0.08); },
  purify: () => { tone(660, 0.1, 'sine', 0.06, 1320); tone(990, 0.14, 'triangle', 0.06, 1760, 0.05); },
};
function sfx(name) {
  if (muted || !AC || !SFX_SPEC[name]) return;
  const now = performance.now(), minGap = SFX_GAP[name] || 0;
  if (minGap && lastSfx[name] && now - lastSfx[name] < minGap) return;
  lastSfx[name] = now; SFX_SPEC[name]();
}

// ============================================================ map generation
function genMap(seed, colsBonus, rowsBonus, lcfg) {
  const rng = mulberry32(seed), cols = 10 + ((rng() * 3) | 0) + (colsBonus || 0), rows = 7 + ((rng() * 2) | 0) + (rowsBonus || 0), N = cols * rows;
  const hE = new Uint8Array(N), vE = new Uint8Array(N), vis = new Uint8Array(N);
  const link = (a, b) => { if (b === a + 1) hE[a] = 1; else if (b === a - 1) hE[b] = 1; else if (b === a + cols) vE[a] = 1; else vE[b] = 1; };
  const start = (rng() * N) | 0, stack = [start]; vis[start] = 1;
  while (stack.length) {
    const id = stack[stack.length - 1], c = id % cols, r = (id / cols) | 0, nb = [];
    if (c > 0 && !vis[id - 1]) nb.push(id - 1); if (c < cols - 1 && !vis[id + 1]) nb.push(id + 1);
    if (r > 0 && !vis[id - cols]) nb.push(id - cols); if (r < rows - 1 && !vis[id + cols]) nb.push(id + cols);
    if (!nb.length) { stack.pop(); continue; }
    const n = nb[(rng() * nb.length) | 0]; vis[n] = 1; link(id, n); stack.push(n);
  }
  const cand = [];
  for (let id = 0; id < N; id++) {
    const c = id % cols, r = (id / cols) | 0;
    if (c < cols - 1 && !hE[id]) cand.push([id, id + 1]); if (r < rows - 1 && !vE[id]) cand.push([id, id + cols]);
  }
  shuf(cand, rng);
  for (let i = 0, extra = Math.floor(cand.length * 0.22); i < extra; i++) link(cand[i][0], cand[i][1]);
  const adj = [], tw = (cols - 1) * 4 + 2, th = (rows - 1) * 4 + 2, solid = new Uint8Array(tw * th);
  const fill = (tx, ty) => { for (let y = ty; y < ty + 2; y++) for (let x = tx; x < tx + 2; x++) solid[y * tw + x] = 1; };
  for (let id = 0; id < N; id++) {
    const c = id % cols, r = (id / cols) | 0, a = [];
    if (c > 0 && hE[id - 1]) a.push(id - 1); if (c < cols - 1 && hE[id]) a.push(id + 1);
    if (r > 0 && vE[id - cols]) a.push(id - cols); if (r < rows - 1 && vE[id]) a.push(id + cols);
    adj.push(a); fill(4 * c, 4 * r);
    if (hE[id]) fill(4 * c + 2, 4 * r); if (vE[id]) fill(4 * c, 4 * r + 2);
  }
  const bridgeMap = new Int16Array(tw * th).fill(-1), bridges = [];
  if (lcfg && lcfg.bridgeFrac > 0) {
    const bcands = [];
    for (let id = 0; id < N; id++) {
      const c = id % cols, r = (id / cols) | 0;
      if (hE[id]) bcands.push({ orient: 'h', tx: 4 * c + 2, ty: 4 * r, a: id, b: id + 1 });
      if (vE[id]) bcands.push({ orient: 'v', tx: 4 * c, ty: 4 * r + 2, a: id, b: id + cols });
    }
    shuf(bcands, rng);
    const count = Math.min(bcands.length, Math.max(4, Math.floor(bcands.length * lcfg.bridgeFrac)));
    for (let i = 0; i < count; i++) {
      const bc = bcands[i], x0 = MARGIN + bc.tx * T, y0 = MARGIN + bc.ty * T, cycle = lcfg.bridgeCycle * (0.88 + rng() * 0.24);
      bridges.push({
        i, orient: bc.orient, kind: rng() < (lcfg.bridgeSlideFrac || 0) ? 'slide' : 'sink', slideDir: rng() < 0.5 ? -1 : 1,
        tx: bc.tx, ty: bc.ty, a: bc.a, b: bc.b, x0, y0, cx: x0 + T, cy: y0 + T,
        cycle, warnDur: lcfg.bridgeWarn, downDur: lcfg.bridgeDown, phase: rng() * cycle, state: 'up', open: false, shift: 0, warnFrac: 0, warned: false,
      });
    }
    bridges.sort((a, b) => a.y0 - b.y0);
    for (let bi = 0; bi < bridges.length; bi++) {
      const b = bridges[bi]; b.i = bi;
      for (let y = b.ty; y < b.ty + 2; y++) for (let x = b.tx; x < b.tx + 2; x++) bridgeMap[y * tw + x] = bi;
    }
  }
  const braziers = [];
  for (let id = 0; id < N; id++) if (adj[id].length >= 3 && rng() < 0.42) {
    const c = id % cols, r = (id / cols) | 0;
    braziers.push({ x: MARGIN + HW + c * S + (rng() < 0.5 ? -1 : 1) * (HW - 5), y: MARGIN + HW + r * S + (rng() < 0.5 ? -1 : 1) * (HW - 5), phase: rng() * TAU });
  }
  const mapW = MARGIN * 2 + tw * T, mapH = MARGIN * 2 + th * T;
  const secretIsland = {
    x: mapW * 0.5 + (rng() - 0.5) * Math.min(360, mapW * 0.44),
    y: MARGIN - 255,
    r: 104,
    visited: false,
    chests: shuf(['reset', 'forbidden', 'journal'], rng),
  };
  return {
    seed, cols, rows, N, hE, vE, adj, tw, th, solid, bridges, bridgeMap, braziers, secretIsland,
    W: mapW, H: mapH, nx: (c) => MARGIN + HW + c * S, ny: (r) => MARGIN + HW + r * S,
  };
}
const nodeX = (M, id) => M.nx(id % M.cols), nodeY = (M, id) => M.ny((id / M.cols) | 0);
const isStaticSolid = (M, tx, ty) => tx >= 0 && ty >= 0 && tx < M.tw && ty < M.th && M.solid[ty * M.tw + tx] === 1 && (!M.bridgeMap || M.bridgeMap[ty * M.tw + tx] < 0);
function isSolidTile(M, tx, ty, allowBridgeGap) {
  if (tx < 0 || ty < 0 || tx >= M.tw || ty >= M.th) return false;
  const idx = ty * M.tw + tx; if (M.solid[idx] !== 1) return false;
  if (!allowBridgeGap) {
    if (M.bridgeMap && M.bridgeMap[idx] >= 0 && M.bridges[M.bridgeMap[idx]].open) return false;
    if (typeof G !== 'undefined' && G.fx && G.fx.floodT > 0 && ((tx & 3) >= 2 || (ty & 3) >= 2)) return false;
  }
  return true;
}
const walkable = (M, x, y, allowBridgeGap) => isSolidTile(M, Math.floor((x - MARGIN) / T), Math.floor((y - MARGIN) / T), allowBridgeGap);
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
const nearestNode = (M, x, y) => clamp(Math.round((y - M.ny(0)) / S), 0, M.rows - 1) * M.cols + clamp(Math.round((x - M.nx(0)) / S), 0, M.cols - 1);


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
  const quad = (a, b, c, d, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill(); };
  const rng = mulberry32(M.seed ^ 0x9e3779b9), pill = [];
  for (let id = 0; id < M.N; id++) {
    const c = id % M.cols, r = (id / M.cols) | 0;
    if (M.adj[id].length >= 3 || rng() < 0.55) pill.push([nodeX(M, id), nodeY(M, id) + 4, 17, 13]);
    if (M.hE[id] && rng() < 0.2 && isStaticSolid(M, 4 * c + 2, 4 * r)) pill.push([nodeX(M, id) + S / 2, nodeY(M, id) + 4, 14, 11]);
    if (M.vE[id] && rng() < 0.2 && isStaticSolid(M, 4 * c, 4 * r + 2)) pill.push([nodeX(M, id), nodeY(M, id) + S / 2 + 4, 14, 11]);
  }
  pill.sort((a, b) => a[1] - b[1]);
  for (const [px, py, hx, hy] of pill) {
    const x0 = px - hx, x1 = px + hx, y0 = py - hy, y1 = py + hy, zt = -DEPTH + 2, zb = zt - (PILLAR - 30 + rng() * 35);
    const gradF = lGrad(g, 0, Y(y1, zt), 0, Y(y1, zb), [0, '#46322b', 0.14, '#5a3d31', 0.5, 'rgba(138,68,36,0.82)', 0.82, 'rgba(225,95,24,0.42)', 1, 'rgba(245,120,25,0)']);
    const gradW = lGrad(g, 0, Y(y1, zt), 0, Y(y1, zb), [0, '#2c1e1a', 0.5, 'rgba(92,45,25,0.75)', 1, 'rgba(235,105,25,0)']);
    quad([X(x0, y0), Y(y0, zt)], [X(x0, y1), Y(y1, zt)], [X(x0, y1), Y(y1, zb)], [X(x0, y0), Y(y0, zb)], gradW);
    quad([X(x0, y1), Y(y1, zt)], [X(x1, y1), Y(y1, zt)], [X(x1, y1), Y(y1, zb)], [X(x0, y1), Y(y1, zb)], gradF);
    const cx0 = x0 - 4, cx1 = x1 + 4, cy1 = y1 + 3, zc = zt - 16;
    quad([X(cx0, y0 - 2), Y(y0 - 2, zt)], [X(cx0, cy1), Y(cy1, zt)], [X(cx0, cy1), Y(cy1, zc)], [X(cx0, y0 - 2), Y(y0 - 2, zc)], '#382721');
    quad([X(cx0, cy1), Y(cy1, zt)], [X(cx1, cy1), Y(cy1, zt)], [X(cx1, cy1), Y(cy1, zc)], [X(cx0, cy1), Y(cy1, zc)], '#5c4338');
    g.strokeStyle = 'rgba(255,155,70,0.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(cx0, cy1), Y(cy1, zc)); g.lineTo(X(cx1, cy1), Y(cy1, zc)); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.24)'; g.beginPath();
    for (let z = zt - 34; z > zb + 75; z -= 26) { g.moveTo(X(x0, y1), Y(y1, z)); g.lineTo(X(x1, y1), Y(y1, z)); }
    g.stroke();
    g.strokeStyle = 'rgba(255,175,110,0.16)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(x1 - 1, y1), Y(y1, zt)); g.lineTo(X(x1 - 1, y1), Y(y1, zb + 90)); g.stroke();
  }
  const solid = (tx, ty) => isStaticSolid(M, tx, ty);
  for (let ty = 0; ty < M.th; ty++) for (let tx = 0; tx < M.tw; tx++) {
    if (!solid(tx, ty)) continue;
    const x0 = MARGIN + tx * T, x1 = x0 + T, y0 = MARGIN + ty * T, y1 = y0 + T, hs = hash2(tx, ty, M.seed);
    if (!solid(tx, ty + 1)) {
      quad([X(x0, y1) - 0.5, Y(y1, 0)], [X(x1, y1) + 0.5, Y(y1, 0)], [X(x1, y1) + 0.5, Y(y1, -DEPTH)], [X(x0, y1) - 0.5, Y(y1, -DEPTH)],
        lGrad(g, 0, Y(y1, 0), 0, Y(y1, -DEPTH), [0, `hsl(18,16%,${21 + hs * 4}%)`, 0.52, `hsl(16,18%,${14 + hs * 3}%)`, 0.84, '#4d2214', 1, '#a84418']));
      quad([X(x0, y1), Y(y1, -3)], [X(x1, y1), Y(y1, -3)], [X(x1, y1), Y(y1, -8)], [X(x0, y1), Y(y1, -8)], 'rgba(0,0,0,0.34)');
      g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1; g.beginPath();
      g.moveTo(X(x0, y1), Y(y1, -DEPTH * 0.5)); g.lineTo(X(x1, y1), Y(y1, -DEPTH * 0.5));
      g.moveTo(X(x0 + T * (0.35 + hs * 0.3), y1), Y(y1, -3)); g.lineTo(X(x0 + T * (0.35 + hs * 0.3), y1), Y(y1, -DEPTH * 0.5)); g.stroke();
      g.strokeStyle = 'rgba(255,148,56,0.45)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(X(x0, y1), Y(y1, -DEPTH + 1)); g.lineTo(X(x1, y1), Y(y1, -DEPTH + 1)); g.stroke();
    }
    if (!solid(tx - 1, ty)) quad([X(x0, y0), Y(y0, 0)], [X(x0, y1) + 0.5, Y(y1, 0)], [X(x0, y1) + 0.5, Y(y1, -DEPTH)], [X(x0, y0), Y(y0, -DEPTH)],
      lGrad(g, 0, Y(y1, 0), 0, Y(y1, -DEPTH), [0, `hsl(16,15%,${13 + hs * 3}%)`, 0.75, '#2b140d', 1, '#7a3114']));
    const isEdge = !solid(tx, ty - 1) || !solid(tx, ty + 1) || !solid(tx - 1, ty) || !solid(tx + 1, ty);
    quad([X(x0, y0) - 0.5, Y(y0, 0) - 0.5], [X(x1, y0) + 0.5, Y(y0, 0) - 0.5], [X(x1, y1) + 0.5, Y(y1, 0) + 0.5], [X(x0, y1) - 0.5, Y(y1, 0) + 0.5], `hsl(20,13%,${(isEdge ? 25 : 28) + hs * 5}%)`);
    if (hs > 0.45) quad([X(x0 + 2, y0 + 2), Y(y0 + 2, 0)], [X(x1 - 2, y0 + 2), Y(y0 + 2, 0)], [X(x1 - 2, y1 - 2), Y(y1 - 2, 0)], [X(x0 + 2, y1 - 2), Y(y1 - 2, 0)], 'rgba(255,220,185,0.06)');
    g.strokeStyle = 'rgba(15,6,2,0.28)'; g.lineWidth = 0.9; g.beginPath();
    g.moveTo(X(x0, y1), Y(y1, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); g.moveTo(X(x1, y0), Y(y0, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); g.stroke();
    if (hs > 0.82) {
      g.strokeStyle = 'rgba(10,4,0,0.38)'; g.lineWidth = 1; g.beginPath();
      const cx = x0 + (hs * 20) % (T - 8) + 3, cy = y0 + 5;
      g.moveTo(X(cx, cy), Y(cy, 0)); g.lineTo(X(cx + 5, cy + 7), Y(cy + 7, 0)); g.lineTo(X(cx + 2, cy + 15), Y(cy + 15, 0)); g.stroke();
    } else if (hs < 0.08) {
      g.strokeStyle = 'rgba(255,145,55,0.16)'; g.lineWidth = 1; g.beginPath(); g.arc(X(x0 + T * 0.5, y0 + T * 0.5), Y(y0 + T * 0.5, 0), 5, 0, TAU); g.stroke();
    }
    g.strokeStyle = 'rgba(255,205,155,0.44)'; g.lineWidth = 1.8; g.beginPath();
    if (!solid(tx, ty - 1)) { g.moveTo(X(x0, y0), Y(y0, 0)); g.lineTo(X(x1, y0), Y(y0, 0)); }
    if (!solid(tx, ty + 1)) { g.moveTo(X(x0, y1), Y(y1, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); }
    if (!solid(tx - 1, ty)) { g.moveTo(X(x0, y0), Y(y0, 0)); g.lineTo(X(x0, y1), Y(y1, 0)); }
    if (!solid(tx + 1, ty)) { g.moveTo(X(x1, y0), Y(y0, 0)); g.lineTo(X(x1, y1), Y(y1, 0)); }
    g.stroke();
  }
  if (M.braziers) for (const br of M.braziers) {
    const bx = X(br.x, br.y), by = Y(br.y, 0);
    g.fillStyle = '#261812'; g.beginPath(); g.ellipse(bx, by - 2, 5.5, 3, 0, 0, TAU); g.fill();
    g.fillStyle = '#4a3329'; g.fillRect(bx - 4, by - 7, 8, 5);
  }
  const mm = makeCanvas(M.tw * 3, M.th * 3, (mg, mw, mh) => {
    mg.fillStyle = 'rgba(18,7,4,0.72)'; mg.fillRect(0, 0, mw, mh);
    mg.strokeStyle = 'rgba(255,196,100,0.45)'; mg.lineWidth = 2; mg.strokeRect(0, 0, mw, mh);
    mg.fillStyle = '#c4a892';
    for (let ty = 0; ty < M.th; ty++) for (let tx = 0; tx < M.tw; tx++) if (M.solid[ty * M.tw + tx] === 1) mg.fillRect(tx * 3, ty * 3, 3, 3);
  });
  return { canvas: cv, w, h, mini: mm };
}

// ============================================================ game state
const cv = $('game'), ctx = cv.getContext('2d', { alpha: false });
let cw = 800, ch = 600, dpr = 1, zoom = 1;
function makeDefaultFx() {
  return {
    chronoT: 0, eclipseT: 0, titanT: 0, grappleT: 0, mirrorT: 0, riderT: 0,
    riderBreathCd: 0, riderBreath: null,
    floodWarn: 0, floodT: 0, eclipseDone: false, floodDone: false,
    clone: null, grappleLine: null, stompCd: 0,
    drone: { active: false, t: 0, shots: 0, strikes: [], exitT: 0 },
    swap: { active: false, t: 0, totems: [], earned: 0, fireCd: 0, crashCd: 0, crashed: false, jackpot: false },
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

const HISTORY = { bestScore: 0, bestLevel: 1, deaths: 0, totalRuns: 0, totalKills: 0, totalChests: 0, unlockedChars: ['default'], activeChar: 'default' };
try { const rh = localStorage.getItem('dragon_run_history'); if (rh) Object.assign(HISTORY, JSON.parse(rh)); if (!Array.isArray(HISTORY.unlockedChars) || !HISTORY.unlockedChars.includes('default')) HISTORY.unlockedChars = ['default']; } catch (e) { /* ignore */ }
function saveHistory() { try { localStorage.setItem('dragon_run_history', JSON.stringify(HISTORY)); } catch (e) { /* ignore */ } }

const CHARACTERS = {
  default: { id: 'default', name: 'Stickman', emoji: '🧍', desc: 'Balanced', reqLvl: 0, tint: null, mod: {} },
  tanky: { id: 'tanky', name: 'Ironhide', emoji: '🛡️', desc: '+50% HP, +18% Armor', reqLvl: 2, tint: '#b8d4ff', mod: { maxHp: 1.5, armor: 0.18, moveSpeed: 0.88 } },
  speedster: { id: 'speedster', name: 'Dash Runner', emoji: '👟', desc: '+30% Spd, +10% Dodge', reqLvl: 4, tint: '#6cf4ff', mod: { moveSpeed: 1.3, dodge: 0.1, maxHp: 0.82 } },
  glass: { id: 'glass', name: 'Glass Cannon', emoji: '💎', desc: '+40% Dmg, +25% RoF', reqLvl: 6, tint: '#ffe066', mod: { damage: 1.4, fireRate: 1.25, maxHp: 0.65, dodge: 0.05 } },
  dragonkin: { id: 'dragonkin', name: 'Dragon-Kin', emoji: '🐉', desc: 'Natural Wings · +15% Spd · +20% Wyrm Dmg', reqLvl: 0, reqLore: true, tint: '#ffe078', mod: { moveSpeed: 1.15, dragonDamageMult: 1.2 } },
};
const CHAR_IDS = ['default', 'tanky', 'speedster', 'glass', 'dragonkin'];
function isCharUnlocked(id) {
  if (id === 'default' || HISTORY.unlockedChars.includes(id)) return true;
  if (id === 'dragonkin' && window.DRAGON_META && window.DRAGON_META.getJournalMilestones().dragonKinUnlocked) return true;
  return false;
}
function checkCharUnlocks(lvl) {
  const unlocked = [];
  for (const id of CHAR_IDS) { const ch = CHARACTERS[id]; if (ch.reqLvl > 0 && lvl >= ch.reqLvl && !HISTORY.unlockedChars.includes(id)) { HISTORY.unlockedChars.push(id); unlocked.push(ch); } }
  if (unlocked.length) saveHistory(); return unlocked;
}
function selectCharacter(id) { if (!CHARACTERS[id] || !isCharUnlocked(id)) return false; HISTORY.activeChar = id; saveHistory(); renderCharGrid(); return true; }
function applyCharStats(P, charId) {
  const m = (CHARACTERS[charId] || CHARACTERS.default).mod || {}, st = P.stats;
  if (m.maxHp) { st.maxHp = Math.round(st.maxHp * m.maxHp); P.hp = st.maxHp; }
  if (m.moveSpeed) st.moveSpeed *= m.moveSpeed; if (m.damage) st.damage *= m.damage; if (m.fireRate) st.fireRate *= m.fireRate;
  if (m.dodge) st.dodge += m.dodge; if (m.armor) st.armor += m.armor;
  if (m.dragonDamageMult) st.dragonDamageMult *= m.dragonDamageMult;
  // Permanent Ember Workshop upgrades (zero-op when ranks are 0)
  if (window.DRAGON_META) {
    const ws = window.DRAGON_META.loadMeta().workshop || {};
    if (ws.vitality > 0) { st.maxHp += ws.vitality * 15; P.hp = st.maxHp; }
    if (ws.damage > 0) st.damage *= 1 + ws.damage * 0.08;
    if (ws.crit > 0) st.critChance += ws.crit * 0.03;
    if (ws.potions > 0) P.potions = Math.min(ITEMS.potion.max + ws.potions, P.potions + ws.potions);
    // Journal Story Arc Set Milestones (zero-op when 0 pages discovered)
    const ms = window.DRAGON_META.getJournalMilestones();
    if (ms.moveMult > 1) st.moveSpeed *= ms.moveMult;
    if (ms.bonusShield > 0) { st.shieldMax += ms.bonusShield; P.shield = st.shieldMax; }
    if (ms.vaultDmgMult > 1) st.chestDamageMult *= ms.vaultDmgMult;
    if (ms.dmgMult > 1) st.damage *= ms.dmgMult;
  }
  sanitizeStats(st); P.hp = Math.min(P.hp, st.maxHp);
}
function renderCharGrid() {
  const grid = $('chargrid'); if (!grid) return; grid.innerHTML = '';
  for (const id of CHAR_IDS) {
    const ch = CHARACTERS[id], ok = isCharUnlocked(id), btn = document.createElement('button');
    btn.className = 'charcard' + (HISTORY.activeChar === id ? ' active' : '') + (ok ? '' : ' locked'); btn.disabled = !ok;
    const lockTxt = ch.reqLore ? '9 Journal Arcs / L90' : ('Beat Lvl ' + ch.reqLvl);
    btn.innerHTML = `<span class="ce">${ok ? ch.emoji : '🔒'}</span><span class="cn">${ch.name}</span><span class="cd">${ok ? ch.desc : lockTxt}</span>`;
    btn.addEventListener('click', () => selectCharacter(id)); grid.appendChild(btn);
  }
}
function getDailyDateStr() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function hashSeed(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return (h % 2147483646) + 1; }
function getDailySeed() { return hashSeed('dragon-run-' + getDailyDateStr()); }
function makeDefaultCombo() { return { count: 0, timer: 0, maxTimer: 3.2, mult: 1, meter: 0, text: '', textT: 0, col: '#7cf4ff' }; }
function makeDefaultPowerBar() { return { pts: 0, rank: 1, prevPct: 0, curPct: 0, goldAlpha: 0, lastGain: 0, lastLabel: '' }; }
function makeDefaultDarkSide() { return { active: false, recipe: null, forage: [], animals: [], drops: [], merchant: null, merchantUsed: false, t: 0 }; }
function makeDefaultArchitect() { return { active: false, x: 0, y: 0, hp: 0, maxHp: 0, phase: 0, beamCd: 2.2, defeated: false }; }

const G = {
  state: 'title', difficulty: 'normal', level: 1, bestLevel: 1, levelCfg: levelCfg(1),
  time: 0, M: null, R: null, player: null, stats: null, dragon: null,
  chests: [], pickups: [], bullets: [], fireballs: [], hazards: [], minions: [], dashTrail: [],
  parts: [], texts: [], arcs: [], rings: [], beams: [], embers: [], chestReveals: [], chaosPickups: [], chaosBosses: [],
  opened: 0, pending: 0, pendingQueue: [], picks: {}, deck: [], vaultDeck: [], ascDeck: [], offers: null, shake: 0, flash: 0,
  cam: { x: 0, y: 0 }, grace: 0, chestTimer: 0, pickupTimer: 10, poisonTimer: 6.5, minionTimer: 8, chaosTimer: 11, segDropCounter: 0, farTimer: 0,
  kills: 0, dmgDealt: 0, score: 0, seed: 0, seedMode: 'random', customSeedStr: '', banner: '', bannerT: 0,
  bossPhase: 1, hitStopT: 0, combo: makeDefaultCombo(), powerBar: makeDefaultPowerBar(), darkSide: makeDefaultDarkSide(), architect: makeDefaultArchitect(), asc: makeDefaultAsc(),
  fp: { active: false, t: 0, dur: 18, yaw: 0, bob: 0, target: null }, fx: makeDefaultFx(), debug: {},
};
try { const bl = Math.max(1, parseInt(localStorage.getItem('dragon_run_best_lvl') || '1', 10) || 1); G.bestLevel = HISTORY.bestLevel = Math.max(bl, HISTORY.bestLevel || 1); } catch (e) { /* ignore */ }
window.__game = G;
function diffCfg() { return DIFFICULTIES[G.difficulty] || DIFFICULTIES.normal; }
function curLvl() { return G.levelCfg || levelCfg(G.level); }
const input = { keys: {}, mx: 0, my: 0, mouseDown: false, mouseIn: false, joy: null, touchActive: false };

let lastSmallTextAt = 0, lastRingAt = 0;
function addText(x, y, txt, col, size) {
  const sz = size || 14;
  if (sz <= 16) { const now = performance.now(); if (G.texts.length >= 6 || (G.texts.length >= 4 && now - lastSmallTextAt < 90)) return; lastSmallTextAt = now; }
  G.texts.push({ x, y, txt, col: col || '#fff', size: sz, life: 0.65, max: 0.65, vy: -44 });
  if (G.texts.length > 7) G.texts.shift();
}
function addPart(p) {
  if (G.parts.length >= partLimit()) return;
  if (G.state === 'playing' && !G.fp.active && viewR > viewL && !inView(p.x + SKX * p.y, SKY * p.y - (p.z || 0), 40)) return;
  G.parts.push(p);
}
function addArc(x1, y1, z1, x2, y2, z2) { if (G.arcs.length >= arcLimit()) G.arcs[0] = G.arcs[G.arcs.length - 1], G.arcs.pop(); G.arcs.push({ x1, y1, z1: z1 || 0, x2, y2, z2: z2 || 0, life: 0.16, seed: Math.random() * 100 }); }
function addBeam(x1, y1, x2, y2, col, w, life) { if (G.beams.length >= 4) G.beams[0] = G.beams[G.beams.length - 1], G.beams.pop(); G.beams.push({ x1, y1, x2, y2, col: col || '#9ef5ff', w: Math.min(10, w || 6), life: life || 0.2, max: life || 0.2 }); }
function addRing(x, y, r, max, life, col, throttle) {
  if (throttle) { const now = performance.now(); if (now - lastRingAt < 65 && G.rings.length >= 2) return; lastRingAt = now; }
  if (G.rings.length >= ringLimit()) G.rings[0] = G.rings[G.rings.length - 1], G.rings.pop();
  G.rings.push({ x, y, r, max, life, maxLife: life, col });
}
function burst(x, y, z, n, cols, spd, life, size, grav, glow) {
  if (G.state === 'playing' && !G.fp.active && viewR > viewL && !inView(x + SKX * y, SKY * y - (z || 0), 70)) return;
  const lim = Math.min(perfScale < 0.9 ? Math.max(1, Math.round(n * perfScale)) : n, Math.max(0, partLimit() - G.parts.length));
  for (let i = 0; i < lim; i++) {
    const a = Math.random() * TAU, v = spd * (0.3 + Math.random() * 0.7);
    G.parts.push({ x, y, z: z || 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: Math.random() * spd * 0.85, life: life * (0.6 + Math.random() * 0.4), max: life, col: cols[(Math.random() * cols.length) | 0], size: size * (0.6 + Math.random() * 0.7), grav: grav == null ? 380 : grav, glow: !!glow });
  }
}
function shake(a) { G.shake = Math.min(20, Math.max(G.shake, a)); }
function triggerHitStop(sec) { G.hitStopT = Math.max(G.hitStopT, sec || 0.045); }
function banner(txt, secs) { G.banner = txt; G.bannerT = secs || 2; const b = $('banner'); b.textContent = txt; b.classList.add('on'); }

const SEGMENTS = 49, SEG_SPACING = 22, BODY_HP = 56, HEAD_HP = 340, DRAGON_BASE_SPEED = 94, DRAGON_MAX_SPEED = 152;
function nodePos(id) { return { x: nodeX(G.M, id), y: nodeY(G.M, id) }; }
function buildWalk(M, startNode, banned, needLen, rng) {
  const need = Math.ceil(needLen / S) + 1, path = [startNode], used = new Set([startNode, ...banned]);
  let best = [startNode], budget = 5000;
  (function dfs(n) {
    if (path.length > best.length) best = path.slice();
    if (best.length >= need || budget-- <= 0) return;
    const nb = M.adj[n].filter((x) => !used.has(x));
    for (let i = nb.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0, t = nb[i]; nb[i] = nb[j]; nb[j] = t; }
    for (const x of nb) { used.add(x); path.push(x); dfs(x); if (best.length >= need || budget <= 0) return; path.pop(); used.delete(x); }
  })(startNode);
  return best;
}

function newGame(isPreview, carryOver) {
  if (!isPreview) initAudio();
  if (!carryOver) G.level = 1;
  const lcfg = G.levelCfg = levelCfg(G.level), cfg = diffCfg(), prevP = carryOver ? G.player : null;
  const seed = G.seedMode === 'daily' ? (getDailySeed() + G.level * 7919) & 0x7fffffff : (G.seedMode === 'custom' && G.customSeedStr) ? (hashSeed(G.customSeedStr) + G.level * 7919) & 0x7fffffff : ((Math.random() * 2147483647) | 0) ^ (Date.now() & 0xffff);
  const M = genMap(seed, lcfg.colsBonus, lcfg.rowsBonus, lcfg), R = renderMap(M), rng = mulberry32(seed ^ 0x55aa);
  G.seed = seed; G.M = M; G.R = R;
  const pn = []; for (let i = 0; i < M.N; i++) if (M.adj[i].length >= 2) pn.push(i);
  const pStart = pn[(rng() * pn.length) | 0], dP = bfsDist(M, pStart);
  let maxd = 0; for (let i = 0; i < M.N; i++) maxd = Math.max(maxd, dP[i]);
  const cands = []; for (let i = 0; i < M.N; i++) if (M.adj[i].length >= 2 && dP[i] >= Math.max(5, Math.floor(maxd * 0.7))) cands.push(i);
  if (!cands.length) for (let i = 0; i < M.N; i++) if (dP[i] >= 3) cands.push(i);
  for (let i = cands.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0, t = cands[i]; cands[i] = cands[j]; cands[j] = t; }
  const segCount = lcfg.segs, need = segCount * SEG_SPACING + 60;
  let hNode = cands[0], walk = null, bestWalk = null;
  for (const c of cands.slice(0, 12)) {
    const n1 = M.adj[c].find((n) => dP[n] < dP[c]) ?? -1, w = buildWalk(M, c, [n1, pStart], need, rng);
    if (!bestWalk || w.length > bestWalk.length) { bestWalk = w; hNode = c; }
    if (w.length >= Math.ceil(need / S) + 1) { walk = w; hNode = c; break; }
  }
  walk = walk || bestWalk;
  const stats = prevP ? prevP.stats : DEFAULT_STATS();
  const prevAsc = carryOver && G.asc ? G.asc : makeDefaultAsc();
  if (carryOver) {
    if (prevAsc.endless > 0) prevAsc.levelMult *= (1 + prevAsc.endless);
    if (prevAsc.infinity > 0 && G.level >= 90) prevAsc.levelMult *= (1 + prevAsc.infinity);
    if (prevAsc.anchor && G.level % 5 === 0) stats.reviveCharges = Math.min(6, Math.max(stats.reviveCharges, 1));
    if (prevAsc.forbChronos) prevAsc.chronosRewind = 1;
    prevAsc.weakSeg = -1; prevAsc.crimsonStack = 0;
  }
  const P = {
    x: nodeX(M, pStart), y: nodeY(M, pStart), z: 0, vz: 0, jumpCd: [0, 0, 0],
    hp: prevP ? Math.min(stats.maxHp, Math.max(prevP.hp + stats.maxHp * 0.35, stats.maxHp * 0.65)) : stats.maxHp,
    shield: prevP ? stats.shieldMax : 0, stats, invul: 1.2, aim: 0, charId: prevP ? prevP.charId : (HISTORY.activeChar || 'default'),
    fireCd: 0.4, walk: 0, moving: false, face: 1, lastHit: -99, flash: 0, orbA: 0, hurtT: 0, dead: false, muzzle: 0, lastDirX: 1, lastDirY: 0,
    dashCd: 0, dashT: 0, dashInvul: 0, dashDirX: 1, dashDirY: 0, afterimages: [], adrenalineT: 0, adrenalineChain: 0, furyT: 0, poisonT: 0, curseFuryT: 0, stepDustT: 0,
    dragonBlood: prevP ? (prevP.dragonBlood || 0) : 0, dragonBloodT: prevP ? (prevP.dragonBloodT || 0) : 0,
    potions: prevP ? Math.min(ITEMS.potion.max, prevP.potions + 1) : 1, itemId: prevP ? prevP.itemId : null, itemCount: prevP ? prevP.itemCount : 0,
    keys: { ruby: 0, cobalt: 0, emerald: 0 },
  };
  if (!prevP) applyCharStats(P, P.charId);
  Object.assign(G, {
    player: P, stats: P.stats, time: 0, chests: [], pickups: [], bullets: [], fireballs: [], hazards: [], minions: [], dashTrail: [],
    parts: [], texts: [], arcs: [], rings: [], beams: [], chestReveals: [], chaosPickups: [], chaosBosses: [], chaosTimer: 11, opened: carryOver ? G.opened : 0, score: carryOver ? G.score : 0, pending: 0, pendingQueue: [],
    powerBar: carryOver && G.powerBar ? G.powerBar : makeDefaultPowerBar(),
    darkSide: makeDefaultDarkSide(), architect: makeDefaultArchitect(), pet: makePetState(carryOver ? G.pet : null, P),
    picks: carryOver ? G.picks : {}, deck: carryOver ? G.deck : [], vaultDeck: carryOver ? G.vaultDeck : [], ascDeck: carryOver ? (G.ascDeck || []) : [], offers: null, shake: 0, flash: 0,
    dragonTamer: carryOver ? (G.dragonTamer || 0) : 0, forbidden: carryOver ? (G.forbidden || []) : [], wizard: { open: false, chests: [] }, journalPage: null,
    journalDrops: [], portals: null, miniWyrm: null, keylessVaults: 0, floodUnscathed: false, lastFoundJournal: null,
    gambleStreak: carryOver ? (G.gambleStreak || 0) : 0,
    bounties: carryOver && Array.isArray(G.bounties) && G.bounties.length ? G.bounties : (window.DRAGON_META ? window.DRAGON_META.rollRunBounties(mulberry32(seed ^ 0xbeef)) : []),
    ghostData: (!isPreview && window.DRAGON_META) ? window.DRAGON_META.loadGhostRun(G.level) : null,
    ghostPath: [[0, P.x, P.y]], ghostRecT: 0, ghostBeat: false,
    altar: null, activePacts: [], dailyMutator: null, mutLowGrav: false, noShieldRegen: false,
    maxChain: carryOver ? (G.maxChain || 0) : 0, lastShardsEarned: 0, horizonEnding: false,
    kills: 0, dmgDealt: 0, grace: carryOver ? 3.5 : 4.5, bossPhase: 1, hitStopT: 0, chestTimer: 17, pickupTimer: 11, poisonTimer: 6.5, minionTimer: 8,
    segDropCounter: 0, farTimer: 0, won: false, combo: makeDefaultCombo(), synergies: carryOver ? (G.synergies || {}) : {}, asc: prevAsc,
    fp: { active: false, t: 0, dur: 18, yaw: 0, bob: 0, target: null, locked: false }, fx: makeDefaultFx(),
  });
  if ($('fpbadge')) $('fpbadge').classList.remove('on'); if ($('fxbadge')) $('fxbadge').classList.remove('on');
  if ($('journal-toast')) $('journal-toast').classList.remove('on');
  if (prevAsc.forbChronos) { G.fx.floodDone = true; if (M.bridges) for (const b of M.bridges) { b.open = false; b.state = 'up'; b.shift = 0; } }
  _lastThermT = _lastAnnihT = _lastChainT = _lastExplT = -1;
  const D = {
    segs: [], segCount, paletteIdx: lcfg.paletteIdx, theme: lcfg.theme, leader: 0, trail: [], sHead: 0, spacing: SEG_SPACING, x: 0, y: 0, z: 0, dir: { x: 1, y: 0 },
    at: hNode, from: walk.length > 1 ? walk[1] : -1, to: -1, slowT: 0, slowAmt: 0, stunT: 0, kb: 0, aliveCount: segCount, totalMax: 0, ang: 0, enrage: 0,
    speedNow: DRAGON_BASE_SPEED, roarT: 0, chargeT: 0, fireballCd: Math.max(3, cfg.fireballCd * lcfg.fireballCdMult),
    flight: { mode: 'ground', t: 0, dur: 0, cd: 3, unlocked: false, frenzyAnnounced: false, wingOpen: 0, flapPhase: 0, tx: 0, ty: 0, targetNode: -1, startX: 0, startY: 0, startZ: 0, soarAng: 0, scorchT: 0, count: 0, lastTrailS: 0, divesLeft: 0 },
  };
  const pts = walk.slice().reverse().map((id) => ({ x: nodeX(M, id), y: nodeY(M, id), z: 0, s: 0 }));
  for (let i = 1; i < pts.length; i++) pts[i].s = pts[i - 1].s + hyp(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (pts.length === 1) pts.unshift({ x: pts[0].x - 1, y: pts[0].y, z: 0, s: -1 });
  D.trail = pts; D.sHead = pts[pts.length - 1].s;
  const last = pts[pts.length - 1], prev = pts[pts.length - 2], dl = hyp(last.x - prev.x, last.y - prev.y) || 1;
  D.x = last.x; D.y = last.y; D.dir = { x: Math.round((last.x - prev.x) / dl), y: Math.round((last.y - prev.y) / dl) };
  const totalHpMult = cfg.hpMult * lcfg.hpMult;
  for (let i = 0; i < segCount; i++) {
    const head = i === 0, hp = Math.round((head ? HEAD_HP : BODY_HP) * totalHpMult);
    D.segs.push({ i, x: D.x, y: D.y, z: 0, vx: 0, vy: 0, hp, max: hp, r: head ? HEAD_R : SEG_R, dr: head ? HEAD_R + 4 : (i > segCount - 10 ? lerp(SEG_R + 1, SEG_R * 0.56, (i - (segCount - 10)) / 9) : SEG_R + 1.5), flash: 0, burnT: 0, burnDps: 0, burnAcc: 0, orbCd: 0, hits: 0, alive: true, col: head ? 0 : (Math.floor((i - 1) / 4) % 2 === 0 ? 1 : 0), ang: 0 });
    D.totalMax += hp;
  }
  G.dragon = D; updateSegPositions(D, 0.016, true); G.chestSpots = chestSpots(M);
  placeInitialChests(rng); placeInitialPickups(rng); G.cam.x = P.x + SKX * P.y; G.cam.y = SKY * P.y - 10;
  // Discovery #1: Rim-Glide Floating Parchment tucked past an outer corner over the lava abyss!
  const rimSide = rng() < 0.5 ? -1 : 1, rimX = rimSide < 0 ? MARGIN - 46 : M.W - MARGIN + 46, rimY = M.ny(rng() < 0.5 ? 0 : M.rows - 1);
  G.journalDrops.push({ kind: 'rim_parchment', x: rimX, y: rimY, z: 22, emoji: '📜', label: 'RIM PARCHMENT', col: '#ffe48c', phase: rng() * TAU });
  // Discovery #9: Daily Seed Time Capsule shimmering on a shifting bridge only during warn phase!
  if (G.seedMode === 'daily' && M.bridges && M.bridges.length) {
    const db = M.bridges[(rng() * M.bridges.length) | 0];
    G.journalDrops.push({ kind: 'daily_capsule', x: db.cx, y: db.cy, z: 16, bridgeIdx: db.i, warnOnly: true, emoji: '⏳', label: 'DAILY CAPSULE', col: '#9ef5ff', phase: rng() * TAU });
  }
  // Cursed Pact Altar spawned on a distant junction!
  if (window.DRAGON_META) {
    const arng = mulberry32(seed ^ 0xa17a);
    let altarNode = -1;
    for (let i = 0; i < M.N; i++) if (dP[i] >= 3 && M.adj[i].length >= 2) {
      const ax = nodeX(M, i), ay = nodeY(M, i);
      if (spotFree(ax, ay, 240, 50)) { altarNode = i; break; }
    }
    if (altarNode >= 0) G.altar = { x: nodeX(M, altarNode), y: nodeY(M, altarNode), used: false, pact: window.DRAGON_META.rollCursedPact(arng), phase: arng() * TAU };
  }
  // Daily Challenge Mutator (active on non-preview daily runs)
  if (!isPreview && G.seedMode === 'daily' && window.DRAGON_META) {
    const mut = G.dailyMutator = window.DRAGON_META.getDailyMutator(getDailyDateStr());
    if (mut.id === 'mirror_turbo') { G.fx.mirrorT = 9999; P.stats.moveSpeed = Math.min(330, P.stats.moveSpeed * 1.25); }
    else if (mut.id === 'first_person_hell') { G.fp.active = true; G.fp.t = 9999; G.fp.locked = true; }
    else if (mut.id === 'all_vaults') {
      for (const col of ['ruby', 'cobalt']) {
        const sp = G.chestSpots.find((s) => spotFree(s.x, s.y, 170, 95));
        if (sp) { const v = makeChest(sp.x, sp.y, col); G.chests.push(v); spawnMatchingKey(v, rng); }
      }
    } else if (mut.id === 'low_grav') { G.mutLowGrav = true; }
    else if (mut.id === 'glass_frenzy') { G.asc.mult *= 2.5; }
    else if (mut.id === 'titan_clash') { G.fx.titanT = 18; for (const sg of D.segs) { sg.hp = Math.round(sg.hp * 1.25); sg.max = sg.hp; } D.totalMax = Math.round(D.totalMax * 1.25); }
  }
  renderUpgradeChips(); renderKeyRing(); renderBountyBar(); syncMetaUI();
  if ($('tick-flight')) $('tick-flight').style.left = Math.round(lcfg.flightUnlock * 100) + '%';
  const ascTier = G.level >= 15 && G.level % 15 === 0 && G.level <= 90 ? G.level / 15 : 0;
  const ascInfo = ascTier && window.ASCENSION_TIERS && window.ASCENSION_TIERS[ascTier];
  if (ascInfo && carryOver) { G.pending++; G.pendingQueue.push(3); }
  const mutBanner = G.dailyMutator ? `📅 DAILY MUTATOR: ${G.dailyMutator.emoji} ${G.dailyMutator.name} — ${G.dailyMutator.desc}` : null;
  const gambleBanner = G.gambleStreak > 0 ? `🎲 DOUBLE-OR-NOTHING ×${Math.pow(2, G.gambleStreak)}! Faster Dragon — 2× CHEST REWARDS & 2× SCORE!` : null;
  banner(gambleBanner || mutBanner || (ascInfo ? `✨ ASCENSION TIER ${ascTier} UNLOCKED: ${ascInfo.name}!` : (carryOver ? `🔥 LEVEL ${G.level}: ${lcfg.name}${M.bridges && M.bridges.length ? ' · ⚠️ SHIFTING BRIDGES (DASH GAPS!)' : ''}` : 'Find 🔑 keys for armored vaults — avoid ☠️ Poison Orbs!')), 3.4);
}

function chestSpots(M) {
  const s = [];
  for (let id = 0; id < M.N; id++) {
    const c = id % M.cols, r = (id / M.cols) | 0, x = nodeX(M, id), y = nodeY(M, id);
    if (M.hE[id] && isStaticSolid(M, 4 * c + 2, 4 * r)) s.push({ x: x + S / 2, y });
    if (M.vE[id] && isStaticSolid(M, 4 * c, 4 * r + 2)) s.push({ x, y: y + S / 2 });
    if (M.adj[id].length >= 3) s.push({ x, y });
  }
  return s;
}
function spotFree(x, y, minP, minC) {
  if (hyp(x - G.player.x, y - G.player.y) < minP) return false;
  for (const c of G.chests) if (hyp(c.x - x, c.y - y) < minC) return false;
  if (G.dragon) for (const s of G.dragon.segs) if (s.alive && s.z < 28 && hyp(s.x - x, s.y - y) < 80) return false;
  return true;
}
function makeChest(x, y, keyColor) {
  const locked = !!(keyColor && KEY_COLORS[keyColor]), hp = locked ? Math.min(420, 130 + G.opened * 18) : Math.min(150, 42 + G.opened * 7);
  return { x, y, hp, max: hp, flash: 0, r: CHEST_R + (locked ? 2 : 0), born: G.time, phase: Math.random() * 6, locked, keyColor: locked ? keyColor : null, hintT: 0, smashCd: 0 };
}
function spawnMatchingKey(chest, rng) {
  const spots = G.chestSpots, P = G.player, D = G.dragon; let best = null, bestSc = -1e9;
  for (const s of spots) {
    if (hyp(s.x - P.x, s.y - P.y) < 120 || G.chests.some((c) => hyp(c.x - s.x, c.y - s.y) < 55) || G.pickups.some((pk) => hyp(pk.x - s.x, pk.y - s.y) < 60)) continue;
    const sc = Math.min(520, hyp(s.x - chest.x, s.y - chest.y)) * 1.15 - (D ? hyp(s.x - D.x, s.y - D.y) : 400) * 0.42 + Math.min(340, hyp(s.x - P.x, s.y - P.y)) * 0.25 + (rng ? rng() : Math.random()) * 75;
    if (sc > bestSc) { bestSc = sc; best = s; }
  }
  if (!best && spots.length) best = spots[(Math.random() * spots.length) | 0];
  if (best) spawnPickup(best.x, best.y, 'key_' + chest.keyColor, true);
}
function placeInitialChests(rng) {
  const spots = G.chestSpots.slice(), P = G.player;
  for (let i = spots.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0, t = spots[i]; spots[i] = spots[j]; spots[j] = t; }
  let wood = 0;
  for (const s of spots) { const d = hyp(s.x - P.x, s.y - P.y); if (wood < 1 && d > 150 && d < 360 && spotFree(s.x, s.y, 140, 150)) { G.chests.push(makeChest(s.x, s.y)); wood++; } }
  for (const [mp, mc] of [[200, 185], [145, 115]]) for (const s of spots) { if (wood >= 6) break; if (spotFree(s.x, s.y, mp, mc)) { G.chests.push(makeChest(s.x, s.y)); wood++; } }
  const vaults = [];
  for (const col of ['ruby', 'cobalt', 'emerald', KEY_COLOR_IDS[(rng() * 3) | 0]]) for (const s of spots) if (spotFree(s.x, s.y, 175, 145)) { const v = makeChest(s.x, s.y, col); G.chests.push(v); vaults.push(v); break; }
  for (const v of vaults) spawnMatchingKey(v, rng);
}
function spawnChest() {
  const spots = G.chestSpots; if (!spots.length) return false;
  for (const [mp, mc] of [[300, 170], [220, 130], [140, 90]]) for (let t = 0; t < 40; t++) {
    const s = spots[(Math.random() * spots.length) | 0];
    if (spotFree(s.x, s.y, mp, mc)) { const c = makeChest(s.x, s.y); G.chests.push(c); burst(c.x, c.y, 16, 16, ['#ffe066', '#fff2a8', '#ffad28'], 100, 0.7, 2.8, -30, true); return true; }
  }
  return false;
}
function openChest(ch) {
  const i = G.chests.indexOf(ch); if (i < 0) return;
  G.chests.splice(i, 1); G.opened++; G.pending++; G.pendingQueue.push({ mode: 1, x: ch.x, y: ch.y });
  if (G.gambleStreak > 0) { G.pending++; G.pendingQueue.push({ mode: 1, x: ch.x, y: ch.y }); }
  G.farTimer += 3.5; addCombo('chest', 60); trackBounty('chests', 1);
  if (G.asc && G.asc.vaultMastery > 0) G.asc.vaultBonus *= (1 + G.asc.vaultMastery);
  burst(ch.x, ch.y, 18, 36, ['#ffd23a', '#fff6b8', '#ff9d1c', '#b3742d'], 240, 0.95, 3.6, 320, true);
  addText(ch.x, ch.y, G.gambleStreak > 0 ? '🎲 2× CHEST!' : '🧰 OPENED!', '#ffe46b', 18); addRing(ch.x, ch.y, 8, 82, 0.45, '255,224,100'); shake(4.5); sfx('chest');
  if (G.opened % 3 === 0) spawnPickup(ch.x, ch.y, Math.random() < 0.55 ? 'potion' : TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0]);
  tryPetDiscovery('trembling_chest', 0.45);
}
function crackVault(ch, smashed) {
  const i = G.chests.indexOf(ch); if (i < 0) return false;
  const kc = KEY_COLORS[ch.keyColor] || KEY_COLORS.ruby;
  if (!smashed) { if (!G.player || !G.player.keys || (G.player.keys[ch.keyColor] || 0) <= 0) return false; G.player.keys[ch.keyColor]--; renderKeyRing(); }
  G.chests.splice(i, 1); G.opened++; G.pending++; G.pendingQueue.push({ mode: 2, x: ch.x, y: ch.y });
  if (G.gambleStreak > 0) { G.pending++; G.pendingQueue.push({ mode: 2, x: ch.x, y: ch.y }); }
  G.farTimer += 4.5;
  if (G.asc && G.asc.vaultMastery > 0) G.asc.vaultBonus *= (1 + G.asc.vaultMastery);
  addCombo('vault', smashed ? 200 : 180); trackBounty('chests', 1); triggerHitStop(smashed ? 0.05 : 0.04);
  burst(ch.x, ch.y, 20, smashed ? 52 : 48, [kc.col, kc.hi, '#fff', ...(smashed ? ['#ffbe4a'] : []), '#ffe066'], smashed ? 270 : 260, 1, smashed ? 4.2 : 4, 300, true);
  addText(ch.x, ch.y, smashed ? `🦖 ${kc.name.toUpperCase()} VAULT SMASHED! MYTHIC 2×` : `👑 ${kc.name.toUpperCase()} VAULT! MYTHIC 2× RELIC`, smashed ? '#ffe066' : kc.col, 19);
  addRing(ch.x, ch.y, 10, smashed ? 118 : 110, 0.52, ch.keyColor === 'ruby' ? '255,70,95' : ch.keyColor === 'cobalt' ? '60,185,255' : '66,245,132');
  shake(smashed ? 9 : 7); sfx('unlock');
  spawnPickup(ch.x, ch.y, Math.random() < 0.55 ? 'potion' : TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0], true);
  if (smashed) {
    G.keylessVaults = (G.keylessVaults || 0) + 1;
    if (G.keylessVaults === 3) awardFieldJournal('VAULT SECRET DRAWER (3 KEYLESS VAULTS)', ch.x, ch.y);
  }
  return true;
}
function unlockMetalChest(ch) { return crackVault(ch, false); }
function breakMetalChest(ch) { return crackVault(ch, true); }

const COMBO_RANKS = ['SICK!', 'WICKED!', 'INSANE!', 'UNSTOPPABLE!', 'GODLIKE!'];
function addCombo(type, basePts) {
  const cb = G.combo; if (!cb) return;
  cb.count++; cb.timer = cb.maxTimer; cb.mult = 1 + Math.floor(cb.count / 4) * 0.25;
  let bonus = 1;
  if (G.gambleStreak > 0) bonus *= Math.pow(2, G.gambleStreak);
  if (G.player && G.player.adrenalineChain > 0) bonus *= 1 + G.player.adrenalineChain * 0.4;
  if (G.dailyMutator && G.dailyMutator.id === 'first_person_hell') bonus *= 1.4;
  if (window.DRAGON_META) {
    const ws = window.DRAGON_META.loadMeta().workshop || {};
    if (ws.lucky > 0) bonus *= 1 + ws.lucky * 0.08;
    const ms = window.DRAGON_META.getJournalMilestones();
    if (ms.scoreMult > 1) bonus *= ms.scoreMult;
  }
  G.score += Math.round((basePts || 25) * cb.mult * bonus); cb.meter = Math.min(100, cb.meter + Math.min(35, (basePts || 25) * 0.28));
  trackBounty('combo', cb.count, true);
  if (cb.count >= 4) { cb.text = COMBO_RANKS[Math.min(4, Math.floor((cb.count - 4) / 3))]; cb.col = cb.count >= 12 ? '#f3b8ff' : cb.count >= 8 ? '#ffe066' : '#7cf4ff'; cb.textT = 1.45; }
  else { cb.text = { dash: 'DASH!', jump: 'LEAP!', dodge: 'CLOSE CALL!', chest: 'LOOT!', vault: 'MYTHIC VAULT!', kill: 'SHATTER!', minion: 'MINION DOWN!' }[type] || 'STYLE!'; cb.col = '#9ef5ff'; cb.textT = 0.75; }
}
function updateCombo(dt) {
  const cb = G.combo; if (!cb) return;
  if (cb.timer > 0 && (cb.timer -= dt) <= 0) { cb.count = 0; cb.mult = 1; }
  if (cb.meter > 0) cb.meter = Math.max(0, cb.meter - dt * 14);
  if (cb.textT > 0) cb.textT = Math.max(0, cb.textT - dt);
}
function addDashTrail(x, y, z, col) { G.dashTrail.push({ x, y, z: z || 0, life: 0.34, max: 0.34, col: col || '#7cf4ff' }); if (G.dashTrail.length > 18) G.dashTrail.shift(); }
function updateDashTrail(dt) { for (let i = G.dashTrail.length - 1; i >= 0; i--) if ((G.dashTrail[i].life -= dt) <= 0) G.dashTrail.splice(i, 1); }

function spawnMinion(type) {
  const P = G.player, M = G.M; if (!P || !M || G.minions.length >= 4) return null;
  const spots = G.chestSpots || []; let sx = null, sy = null;
  for (let t = 0; t < 20 && spots.length; t++) { const s = spots[(Math.random() * spots.length) | 0]; if (hyp(s.x - P.x, s.y - P.y) > 210) { sx = s.x; sy = s.y; break; } }
  if (sx === null) { const nid = (Math.random() * M.N) | 0; sx = nodeX(M, nid); sy = nodeY(M, nid); if (hyp(sx - P.x, sy - P.y) < 150) return null; }
  const kind = type || (Math.random() < 0.58 ? 'hatchling' : 'fire_imp'), maxHp = kind === 'hatchling' ? Math.round(38 + G.level * 14) : Math.round(24 + G.level * 10);
  const m = { type: kind, x: sx, y: sy, vx: 0, vy: 0, z: kind === 'fire_imp' ? 16 : 0, hp: maxHp, max: maxHp, r: kind === 'hatchling' ? 14 : 11, alive: true, flash: 0, burnT: 0, burnDps: 0, orbCd: 0, fireCd: kind === 'fire_imp' ? 2.2 : 0, phase: Math.random() * TAU, sparedT: 0 };
  G.minions.push(m); burst(sx, sy, 12, 10, kind === 'hatchling' ? ['#c43618', '#ff8c38'] : ['#ff5a18', '#ffe066'], 120, 0.45, 2.5, 160, true); return m;
}
function damageMinion(m, amt, o) {
  if (!m || !m.alive || amt <= 0) return 0; o = o || {};
  const dealt = Math.min(m.hp, amt); m.hp -= amt; m.flash = 0.14; G.dmgDealt += dealt;
  if (G.stats.lifestealPct > 0 && !o.noSteal) healPlayer(dealt * G.stats.lifestealPct);
  if (!o.quiet) addText(m.x + rnd(-5, 5), m.y - 16, String(Math.max(1, Math.round(amt))) + (o.crit ? '!' : ''), o.crit ? '#ffe033' : (o.col || '#ffb88a'), o.crit ? 17 : 12);
  if (m.hp <= 0) {
    m.alive = false; addCombo('minion', 85); sfx('kill');
    burst(m.x, m.y, 12, 18, m.type === 'hatchling' ? ['#b82c16', '#ff8234', '#ffe066'] : ['#ff5418', '#ffad28', '#fff'], 175, 0.55, 2.8, 260, true);
    addRing(m.x, m.y, 4, 32, 0.25, '255,140,60'); if (Math.random() < 0.22 && G.player) healPlayer(6);
  }
  return dealt;
}
function updateMinions(dt) {
  const P = G.player, M = G.M, D = G.dragon, fx = G.fx, cfg = diffCfg(), lcfg = curLvl(); if (!P || !M || !D) return;
  if (G.grace <= 0 && G.time > 5 && D.aliveCount > 2 && (G.minionTimer -= dt) <= 0) { if (G.minions.length < (G.level >= 3 ? 4 : 3)) spawnMinion(); G.minionTimer = Math.max(5.5, 11.5 - G.level * 0.7); }
  const tgt = (fx && fx.clone) ? fx.clone : P, immune = fx && (fx.titanT > 0 || fx.riderT > 0 || fx.swap.active || fx.drone.active);
  for (let i = G.minions.length - 1; i >= 0; i--) {
    const m = G.minions[i]; if (!m.alive) { G.minions.splice(i, 1); continue; }
    m.flash = Math.max(0, m.flash - dt); m.orbCd = Math.max(0, m.orbCd - dt);
    if (m.type === 'hatchling' && m.hp >= m.max - 0.01) {
      m.sparedT = (m.sparedT || 0) + dt;
      if (m.sparedT >= 25) {
        m.alive = false; G.minions.splice(i, 1);
        G.journalDrops.push({ kind: 'spared_minion', x: m.x, y: m.y, z: 14, emoji: '📜', label: 'HATCHLING GIFT', col: '#ffd27a', phase: Math.random() * TAU });
        addText(m.x, m.y - 26, '🦎 SPARED HATCHLING DROPPED A PAGE!', '#ffe48c', 16);
        addRing(m.x, m.y, 6, 56, 0.35, '255,220,115');
        continue;
      }
    }
    if (m.burnT > 0) { m.burnT -= dt; damageMinion(m, (m.burnDps || 4) * dt, { quiet: true, noSteal: true }); if (!m.alive) { G.minions.splice(i, 1); continue; } }
    const dx = tgt.x - m.x, dy = tgt.y - m.y, dist = hyp(dx, dy) || 1, spd = (m.type === 'hatchling' ? 76 : 96) * (1 + (G.level - 1) * 0.05) * cfg.speedMult;
    if (dist > (m.type === 'hatchling' ? 10 : 135)) {
      m.vx = (dx / dist) * spd; m.vy = (dy / dist) * spd; const cx = m.x + m.vx * dt, cy = m.y + m.vy * dt;
      if (m.type === 'fire_imp' || walkable(M, cx, cy, true)) { m.x = cx; m.y = cy; } else if (walkable(M, cx, m.y, true)) m.x = cx; else if (walkable(M, m.x, cy, true)) m.y = cy;
    } else { m.vx = 0; m.vy = 0; }
    if (m.type === 'fire_imp') {
      m.z = 16 + Math.sin(G.time * 5 + m.phase) * 4;
      if ((m.fireCd -= dt) <= 0 && dist < 320 && G.grace <= 0) {
        m.fireCd = Math.max(2.1, 3 - G.level * 0.1); const a = Math.atan2(dy, dx);
        G.fireballs.push({ x: m.x + Math.cos(a) * 12, y: m.y + Math.sin(a) * 12, vx: Math.cos(a) * 235, vy: Math.sin(a) * 235, r: 7.5, life: 2, dmg: Math.round(10 * lcfg.dmgMult), trail: [] }); sfx('fireball');
      }
    }
    const pDist = hyp(P.x - m.x, P.y - m.y);
    if (fx && fx.titanT > 0 && pDist < m.r + PR * 2.5) { damageMinion(m, 999, { label: '🦖' }); continue; }
    if (!P.dead && !immune && P.dashInvul <= 0 && (P.z || 0) < 16 && pDist < m.r + PR) { hurtPlayer(Math.round((m.type === 'hatchling' ? 12 : 9) * lcfg.dmgMult), m); damageMinion(m, m.hp + 1, { quiet: true, noSteal: true }); }
  }
}

function checkBossPhases() {
  const D = G.dragon; if (!D || !D.totalMax || G.grace > 0) return;
  let sum = 0; for (const s of D.segs) if (s.alive) sum += s.hp;
  const frac = sum / D.totalMax;
  const doCollapse = () => {
    if (!G.asc || !G.asc.dimCollapse) return;
    addRing(D.x, D.y, 16, 220, 0.65, '230,115,255');
    for (const s of D.segs) if (s.alive) damageSeg(s, s.max * 0.15, { col: '#e68aff', quiet: true, noSteal: true });
    addText(D.x, D.y - 36, '🌋 DIMENSIONAL COLLAPSE -15%!', '#e68aff', 18);
  };
  if (G.bossPhase < 2 && frac <= 0.7) {
    G.bossPhase = 2; banner('🔥 PHASE 2 — THE WYRM ENRAGES!', 2.4); sfx('roar'); shake(9); triggerHitStop(0.05);
    addRing(D.x, D.y, 12, 165, 0.55, '255,190,65'); D.fireballCd = Math.max(2, D.fireballCd * 0.8); spawnMinion('hatchling'); doCollapse();
  } else if (G.bossPhase < 3 && frac <= 0.35) {
    G.bossPhase = 3; banner('💀 FINAL PHASE — DESPERATE FURY!', 2.5); sfx('roar'); shake(13); triggerHitStop(0.06);
    addRing(D.x, D.y, 14, 195, 0.62, '255,90,45'); D.fireballCd = Math.max(1.5, D.fireballCd * 0.75); spawnMinion('hatchling'); spawnMinion('fire_imp'); doCollapse();
  }
}

const JUMP_CD = 5.0;
function triggerJump() {
  const P = G.player, fx = G.fx; if (!P || P.dead || G.state !== 'playing' || (fx && (fx.riderT > 0 || fx.drone.active || fx.swap.active))) return false;
  const slot = P.jumpCd.findIndex((c) => c <= 0); if (slot < 0) return false;
  const jcd = JUMP_CD * (G.mutLowGrav ? 0.5 : 1) * (P.charId === 'dragonkin' ? 0.72 : 1);
  P.jumpCd[slot] = jcd; P.airJumps = (P.z > 1 ? (P.airJumps || 1) : 0) + 1; P.vz = G.mutLowGrav ? 425 : (P.charId === 'dragonkin' ? 395 : 360); if (P.z < 2) P.z = 3;
  if (P.airJumps >= 3 && G.asc && G.asc.voidPhase) { P.invul = Math.max(P.invul, 1.5); G.asc.voidPhaseT = 1.5; addRing(P.x, P.y, 8, 95, 0.4, '195,115,255'); }
  const left = P.jumpCd.filter((c) => c <= 0).length;
  sfx('jump'); addCombo('jump', 14); addDashTrail(P.x, P.y, P.z, '#9cf4ff');
  burst(P.x, P.y, P.z + 4, 16, ['#9cf4ff', '#fff', '#38b8ff'], 155, 0.36, 2.8, 200, true); addRing(P.x, P.y, 4, 38, 0.26, '140,245,255');
  addText(P.x, P.y - 34, P.airJumps >= 3 ? (G.asc && G.asc.voidPhase ? '🛡️ VOID PHASE 3×!' : '🦘 TRIPLE JUMP!') : P.airJumps === 2 ? `🦘 DOUBLE JUMP! (${left})` : `🦘 JUMP! (${left})`, P.airJumps >= 3 ? '#ffe066' : '#9cf4ff', P.airJumps >= 2 ? 16 : 14);
  updateHUD(true); return true;
}
function updateJump(dt) {
  const P = G.player, M = G.M; if (!P || !M) return;
  for (let i = 0; i < P.jumpCd.length; i++) if (P.jumpCd[i] > 0) P.jumpCd[i] = Math.max(0, P.jumpCd[i] - dt);
  if (P.z <= 0 && P.vz <= 0) return;
  P.z += P.vz * dt; P.vz -= 820 * dt;
  if (Math.random() < 0.7) addDashTrail(P.x, P.y, P.z, '#9cf4ff');
  if (P.z > 0) return;
  P.z = 0; P.vz = 0; P.airJumps = 0;
  const fx = G.fx, exempt = (fx && (fx.riderT > 0 || fx.swap.active || fx.drone.active)) || (G.asc && G.asc.forbWings);
  if (G.asc && G.asc.forbWings) { P.z = 16; return; }
  if (!exempt && !circleWalkable(M, P.x, P.y, PR, false)) {
    let grabbed = false;
    for (const r of [10, 18, 24]) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.71, 0.71], [-0.71, 0.71], [0.71, -0.71], [-0.71, -0.71]]) {
        if (circleWalkable(M, P.x + dx * r, P.y + dy * r, PR, false)) { P.x += dx * r; P.y += dy * r; grabbed = true; addText(P.x, P.y - 32, '🦘 LEDGE LAND!', '#8cf5ff', 14); break; }
      }
      if (grabbed) break;
    }
    if (!grabbed) {
      const sx = P.x, sy = P.y;
      triggerScorch(sx, sy);
      return;
    }
  }
  burst(P.x, P.y, 2, 10, ['#d8c4a8', '#7cf4ff'], 95, 0.28, 2.4, 180, false);
  if (G.asc && G.asc.tectonic && G.dragon) {
    addRing(P.x, P.y, 10, 150, 0.42, '255,140,40'); shake(5); sfx('boom');
    for (const s of G.dragon.segs) if (s.alive && (s.x - P.x) ** 2 + (s.y - P.y) ** 2 <= 165 * 165) damageSeg(s, s.max * 0.08, { col: '#ff9a38', label: '🌋' });
  }
}

function tamerStats() {
  const lv = G.dragonTamer || 0;
  return {
    lv,
    durMult: Math.min(2.5, 1 + Math.max(0, lv - 1) * 0.15),
    dmgMult: 1 + Math.max(0, lv - 1) * 0.25,
    radMult: Math.min(2.2, 1 + Math.max(0, lv - 1) * 0.2),
    twinHead: lv >= 3,
  };
}

function devourMinion(m) {
  if (!m || !m.alive) return false;
  const P = G.player, fx = G.fx;
  damageMinion(m, 1e9, { label: '🩸', col: '#ff6a4a' });
  if (P && !P.dead) {
    healPlayer(G.stats.maxHp * 0.1);
    P.dragonBlood = Math.min(8, (P.dragonBlood || 0) + 1);
    P.dragonBloodT = 18;
  }
  if (fx) {
    if (fx.riderT > 0) fx.riderT = Math.min(35, fx.riderT + 2.0);
    if (fx.swap && fx.swap.active) fx.swap.t = Math.min(35, fx.swap.t + 2.0);
  }
  addText(m.x, m.y - 22, `🩸 DEVOUR! +10% HP · +2s (${P ? P.dragonBlood * 15 : 15}% FURY)`, '#ff8a5c', 15);
  addRing(m.x, m.y, 4, 48, 0.28, '255,90,60');
  sfx('pick');
  return true;
}

function crushVaultWithDragon(c) {
  if (!c || !c.locked) return false;
  addText(c.x, c.y - 30, '🐉 VAULT CRUSHED!', '#ffe478', 18);
  shake(7);
  return breakMetalChest(c);
}

function triggerSwapSelfCrash(reason, pct) {
  const D = G.dragon, sw = G.fx && G.fx.swap;
  if (!D || !sw || !sw.active || sw.crashCd > 0) return false;
  sw.crashCd = 0.85; sw.crashed = true;
  const frac = pct || 0.10;
  let any = false;
  for (let i = D.leader; i < D.segs.length; i++) {
    const s = D.segs[i];
    if (!s.alive) continue;
    any = true;
    damageSeg(s, Math.min(s.hp * 0.92, s.max * frac), { label: '💥', col: '#ff6a3a', direct: true, quiet: i !== D.leader, noSteal: true });
  }
  if (!any) return false;
  shake(9); sfx('slam');
  addRing(D.x, D.y, 10, 92, 0.4, '255,95,40');
  addText(D.x, D.y - 32, `💥 ${reason}! -${Math.round(frac * 100)}% HP`, '#ff8844', 18);
  return true;
}

function fireRiderBreath() {
  const fx = G.fx, D = G.dragon, P = G.player, lcfg = curLvl();
  if (!fx || fx.riderT <= 0 || fx.riderBreathCd > 0 || !D) return false;
  const tm = tamerStats();
  fx.riderBreathCd = 0.42;
  const [ix, iy] = inputVector();
  const a = hyp(ix, iy) > 0.15 ? Math.atan2(iy, ix) : (D.flight && D.flight.mode === 'ride_fly' ? D.flight.soarAng : Math.atan2(D.dir.y, D.dir.x));
  const range = 210 * tm.radMult, coneCos = Math.cos(0.56);
  const dmg = (110 + lcfg.level * 36) * G.stats.dragonDamageMult * ascPowerMult() * tm.dmgMult;
  fx.riderBreath = { x: D.x, y: D.y, z: D.z || 14, a, life: 0.34, max: 0.34, range };
  sfx('fireball'); shake(5);
  burst(D.x + Math.cos(a) * 30, D.y + Math.sin(a) * 30, (D.z || 0) + 18, 16, ['#ffaa22', '#ff4510', '#fff299'], 220, 0.42, 3.2, -30, true);
  for (let i = G.minions.length - 1; i >= 0; i--) {
    const m = G.minions[i]; if (!m || !m.alive) continue;
    const dx = m.x - D.x, dy = m.y - D.y, d = hyp(dx, dy);
    if (d <= range + m.r && (d < 28 || (dx * Math.cos(a) + dy * Math.sin(a)) / d >= coneCos)) devourMinion(m);
  }
  for (let i = G.chests.length - 1; i >= 0; i--) {
    const c = G.chests[i]; if (!c) continue;
    const dx = c.x - D.x, dy = c.y - D.y, d = hyp(dx, dy);
    if (d <= range + c.r && (d < 36 || (dx * Math.cos(a) + dy * Math.sin(a)) / d >= coneCos)) {
      if (c.locked) crushVaultWithDragon(c); else openChest(c);
    }
  }
  for (let i = D.leader; i < D.segs.length && i < D.leader + 6; i++) {
    const s = D.segs[i]; if (s && s.alive) damageSeg(s, dmg * 0.45, { col: '#ffae38', direct: true, quiet: i !== D.leader });
  }
  if (tm.twinHead) {
    for (const off of [-0.26, 0.26]) {
      const ba = a + off;
      G.fireballs.push({ x: D.x + Math.cos(ba) * 26, y: D.y + Math.sin(ba) * 26, vx: Math.cos(ba) * 460, vy: Math.sin(ba) * 460, r: 13, life: 1.5, dmg: 0, friendly: true, bossDmg: dmg * 0.65, trail: [] });
    }
  }
  return true;
}

function exitExclusiveModes(keep) {
  const fx = G.fx, P = G.player, M = G.M, D = G.dragon;
  if (keep !== 'fp' && G.fp.active) { G.fp.active = false; G.fp.t = 0; G.fp.target = null; if ($('fpbadge')) $('fpbadge').classList.remove('on'); }
  if (keep !== 'drone' && fx.drone.active) { fx.drone.active = false; fx.drone.t = 0; fx.drone.shots = 0; fx.drone.exitT = 0; }
  if (keep !== 'rider' && fx.riderT > 0) {
    fx.riderT = 0; fx.riderBreath = null;
    if (D && M && D.flight && D.flight.mode === 'ride_fly') {
      const dn = nearestNode(M, clamp(D.x, MARGIN + T, M.W - MARGIN - T), clamp(D.y, MARGIN + T, M.H - MARGIN - T));
      D.x = nodeX(M, dn); D.y = nodeY(M, dn); D.z = 0; D.at = dn; D.to = -1; D.from = -1;
      D.flight.mode = 'ground'; D.flight.wingOpen = 0; D.trail.push({ x: D.x, y: D.y, z: 0, s: D.sHead + 1 }); D.sHead += 1;
    }
    if (P && M) {
      const nn = nearestNode(M, clamp(P.x, MARGIN + T, M.W - MARGIN - T), clamp(P.y, MARGIN + T, M.H - MARGIN - T));
      P.x = nodeX(M, nn); P.y = nodeY(M, nn); P.invul = Math.max(P.invul, 1.4);
      addRing(P.x, P.y, 6, 62, 0.35, '255,150,90');
    }
  }
  if (keep !== 'swap' && fx.swap.active) {
    const crashed = !!fx.swap.crashed;
    fx.swap.active = false; fx.swap.t = 0; fx.swap.totems.length = 0; fx.swap.crashed = false;
    if (P) P.invul = Math.max(P.invul, 1.2);
    if (crashed && D) { D.stunT = Math.max(D.stunT, 2.4); addText(D.x, D.y - 36, '💫 WYRM STAGGERED!', '#ffe066', 18); }
  }
}

function applyForbiddenRelic(forcedId) {
  const P = G.player, st = G.stats;
  if (!G.forbidden) G.forbidden = [];
  const pool = getForbiddenRelics();
  let relic = forcedId ? pool.find((r) => r.id === forcedId) : null;
  if (!relic && pool.length) {
    const unowned = pool.filter((r) => !(G.picks && G.picks[r.id]));
    const src = unowned.length ? unowned : pool;
    relic = src[(Math.random() * src.length) | 0];
  }
  if (!relic) relic = { id: 'unbound_sky_crown', name: 'Crown of the Unbound Sky', emoji: '👑', tier: 'forbidden', desc: '×5 All Damage · +100 Max HP', apply: (s, a) => { a.mult = (a.mult || 1) * 2.5; } };
  G.forbidden.push(relic);
  const oldS = st.shieldMax;
  st.maxHp += 100; P.hp = st.maxHp;
  G.asc.mult = (G.asc.mult || 1) * 2;
  try { relic.apply(st, G.asc, G); } catch (e) { console.warn('forbidden relic failed', relic.id, e); }
  sanitizeStats(st);
  if (st.shieldMax > oldS) P.shield += st.shieldMax - oldS;
  P.hp = st.maxHp;
  G.picks[relic.id] = (G.picks[relic.id] || 0) + 1;
  renderUpgradeChips(); updateHUD(true);
  sfx('ascend'); shake(10);
  banner(`🌌 FORBIDDEN RELIC: ${relic.emoji} ${relic.name} — ${relic.desc}`, 4.0);
  return relic;
}

function awardFieldJournal(source, x, y, forcedPageId) {
  const J = window.DRAGON_JOURNAL; if (!J) return null;
  const page = forcedPageId ? J.getPage(forcedPageId) : J.rollRandomPage();
  if (!page) return null;
  J.savePageId(page.id);
  G.lastFoundJournal = page;
  G.journalToastT = 8.5;
  const toast = $('journal-toast');
  if (toast) {
    toast.textContent = `📜 FOUND ${page.code} (${source}) — PRESS [B] OR CLICK TO READ!`;
    toast.classList.add('on');
  }
  const px = x !== undefined ? x : (G.player ? G.player.x : 0);
  const py = y !== undefined ? y : (G.player ? G.player.y : 0);
  addRing(px, py, 8, 92, 0.5, '255,225,115');
  burst(px, py, 18, 22, ['#ffe88a', '#fff6d8', '#d89eff'], 180, 0.7, 3.2, -30, true);
  addText(px, py - 34, `📜 ${page.code} DISCOVERED!`, '#ffe88a', 18);
  sfx('unlock');
  banner(`📜 0.01% JOURNAL PAGE ${page.code} FOUND (${source}) — Press [B] to read!`, 3.6);
  return page;
}

function spawnWindJournalPage(windEvent) {
  if (!G.M || !G.player) return null;
  const P = G.player, M = G.M;
  const ang = Math.random() * TAU, dist = 125;
  let wx = clamp(P.x + Math.cos(ang) * dist, MARGIN + T, M.W - MARGIN - T);
  let wy = clamp(P.y + Math.sin(ang) * dist, MARGIN + T, M.H - MARGIN - T);
  if (!walkable(M, wx, wy, true)) { const nn = nearestNode(M, wx, wy); wx = nodeX(M, nn); wy = nodeY(M, nn); }
  const by = (windEvent && windEvent.by) || 'Another Runner';
  const lv = (windEvent && windEvent.level) || 15;
  const drop = { kind: 'wind_page', x: wx, y: wy, z: 18, emoji: '🍃', label: `WIND FROM ${by.toUpperCase()}`, col: '#8cffd8', phase: Math.random() * TAU, life: 35, source: `WIND FROM ${by}'s LVL ${lv} VICTORY` };
  if (!G.journalDrops) G.journalDrops = [];
  G.journalDrops.push(drop);
  banner(`🍃 A JOURNAL PAGE BLEW IN FROM ${by}'s LEVEL ${lv} VICTORY!`, 3.4);
  addRing(wx, wy, 6, 78, 0.45, '140,255,216');
  return drop;
}

function updateJournalDrops(dt) {
  if (G.journalToastT > 0) {
    G.journalToastT = Math.max(0, G.journalToastT - dt);
    if (G.journalToastT <= 0 && $('journal-toast')) $('journal-toast').classList.remove('on');
  }
  const drops = G.journalDrops; if (!drops || !drops.length) return;
  const P = G.player, D = G.dragon, M = G.M, fx = G.fx;
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    if (d.life !== undefined && (d.life -= dt) <= 0) { drops.splice(i, 1); continue; }
    if (d.eclipseOnly && (!fx || fx.eclipseT <= 0)) { drops.splice(i, 1); continue; }
    if (d.mirrorOnly && (!fx || fx.mirrorT <= 0)) { drops.splice(i, 1); continue; }
    let active = true;
    if (d.warnOnly && M && M.bridges) {
      const br = M.bridges[d.bridgeIdx];
      active = !!(br && br.state === 'warn');
    }
    if (!active) continue;
    // Gravity Crown or Mini-Wyrm gently pulls nearby drops
    if (P && G.asc && G.asc.forbGravityCrown) {
      const dx = P.x - d.x, dy = P.y - d.y, dist = hyp(dx, dy);
      if (dist > 1 && dist < 520) { const pull = 280 * dt; d.x += (dx / dist) * pull; d.y += (dy / dist) * pull; }
    }
    const nearP = P && !P.dead && hyp(P.x - d.x, P.y - d.y) < 38;
    const nearD = fx && (fx.riderT > 0 || fx.swap.active) && D && hyp(D.x - d.x, D.y - d.y) < 46;
    const nearW = G.miniWyrm && hyp(G.miniWyrm.x - d.x, G.miniWyrm.y - d.y) < 38;
    if (nearP || nearD || nearW) {
      drops.splice(i, 1);
      awardFieldJournal(d.source || d.label || d.kind.toUpperCase(), d.x, d.y);
    }
  }
}

function showJournalPage(page, fromCodex) {
  if (!page) return false;
  G.journalPage = page;
  G._journalFromCodex = !!fromCodex;
  const J = window.DRAGON_JOURNAL;
  if (J) J.savePageId(page.id);
  const col = J ? J.loadCollection() : [], tot = J ? J.TOTAL_PAGES : 250, done = J && J.isPuzzleComplete();
  const b = $('jBadge'), t = $('jTitle'), m = $('jMeta'), bd = $('jBody'), ps = $('jPs'), prog = $('puzzleProg'), ab = $('puzzleArchitectBtn');
  if (b) b.textContent = `🧩 SKY-MAP PUZZLE · ${page.code}`;
  if (t) t.textContent = page.title;
  if (m) m.textContent = `${page.eraTitle} (${page.years})  •  ${page.date}  •  Mood: ${page.mood}`;
  if (bd) bd.innerHTML = page.body.map((p) => `<p>${p}</p>`).join('');
  if (ps) ps.textContent = page.postscript || '';
  if (prog) prog.innerHTML = done
    ? `✨ <b>SKY-MAP PUZZLE COMPLETE (${col.length}/${tot})!</b> The mural reveals the hidden northern coordinate of <b>THE ARCHITECT OF THE SKY</b>!`
    : `🧩 <b>PUZZLE PROGRESS: ${col.length} / ${tot}</b> — Combine all ${tot} pieces to reveal the hidden secret of the Northern Sky!`;
  if (ab) ab.style.display = done ? 'inline-block' : 'none';
  tryPetDiscovery('puzzle_spirit', 0.55);
  G.state = 'journal';
  showScreen('journalmodal');
  return true;
}

function closeJournalModal() {
  showScreen(null);
  if (G._journalFromCodex) { openJournalCodex(); return; }
  G.state = 'playing';
  setPlayingClass(true);
  updateHUD(true);
}

function openJournalCodex() {
  const J = window.DRAGON_JOURNAL; if (!J) return;
  const col = J.loadCollection(), tot = J.TOTAL_PAGES, done = J.isPuzzleComplete();
  const cnt = $('codexCount'), list = $('codexList'), mural = $('puzzleMural'), ab = $('codexArchitectBtn');
  if (cnt) cnt.textContent = done
    ? `✨ ${col.length} / ${tot} PUZZLE COMPLETE! The Architect of the Sky awaits!`
    : `${col.length} / ${tot} puzzle pieces combined`;
  if (ab) ab.style.display = done ? 'inline-block' : 'none';
  if (mural) {
    const set = new Set(col);
    let html = '';
    for (let i = 1; i <= tot; i++) {
      const on = set.has(i);
      html += `<div title="Piece #${i}" style="height:12px;border-radius:3px;background:${on ? 'linear-gradient(135deg,#ffe26a,#b86bff)' : 'rgba(255,255,255,0.08)'};box-shadow:${on ? '0 0 6px rgba(255,216,90,0.65)' : 'none'}"></div>`;
    }
    mural.innerHTML = html;
  }
  if (list) {
    if (!col.length) {
      list.innerHTML = '<div style="padding:16px;color:#d6b28f;font-size:13px;text-align:center;">No puzzle pieces found yet!<br>Discover pieces across the arena, visit the North Island Wizard, or trade with the <b>Shadow Merchant</b> on the Dark Side of the maze!</div>';
    } else {
      list.innerHTML = col.slice().reverse().map((id) => {
        const p = J.getPage(id);
        return `<div class="codex-item" data-jpid="${id}"><div><b>${p.code}</b> · ${p.title}<div style="font-size:11px;color:#d9b88e;">${p.eraTitle}</div></div><span>🧩 View</span></div>`;
      }).join('');
      list.querySelectorAll('.codex-item').forEach((el) => {
        el.onclick = () => showJournalPage(J.getPage(Number(el.dataset.jpid)), true);
      });
    }
  }
  showScreen('codexmodal');
}

// ============================================================ DARK SIDE OF THE MAZE + SHADOW MERCHANT + ARCHITECT BOSS
const DARK_SIDE_TWISTS = [
  { id: 'dragon_shadow', emoji: '🐉', name: "Dragon's Shadow Overhead", desc: 'Molten embers drip from the Dragon above!' },
  { id: 'lantern', emoji: '🏮', name: 'Lantern Vision', desc: 'Tight lantern light — touch braziers to brighten!' },
  { id: 'stalkers', emoji: '👤', name: 'Shadow Stalkers', desc: 'Mirror stalkers patrol the gloom — out-dash them!' },
  { id: 'obsidian_chests', emoji: '🖤', name: 'Obsidian Shadow Chests', desc: 'High-risk dark chests hold bonus relics!' },
  { id: 'merchant', emoji: '🧙‍♂️', name: 'The Shadow Merchant', desc: 'Trade HP for a Puzzle Piece, Mythic, or Ingredient!' },
  { id: 'phantom_walls', emoji: '🟪', name: 'Phasing Phantom Barriers', desc: 'Violet barriers pulse open & closed!' },
  { id: 'dread', emoji: '💓', name: 'Escalating Dread', desc: 'Darkness closes in — grab Soul Wisps for time!' },
  { id: 'dark_puzzle', emoji: '🧩', name: 'Dark-Side Puzzle Cache', desc: 'An exclusive Puzzle Piece hides down here!' },
  { id: 'footprints', emoji: '👣', name: 'Ghostly Footprints', desc: 'Glowing footprints guide you to ingredients!' },
  { id: 'shadow_fury', emoji: '⚡', name: 'Shadow-Touched Fury', desc: 'Reviving grants 10s of 2× Shadow Fury!' },
];
function getDarkSideTwist(lvl) { return DARK_SIDE_TWISTS[(Math.max(1, lvl || 1) - 1) % DARK_SIDE_TWISTS.length]; }
function renderForageBar() {
  const fb = $('forage-bar'), ds = G.darkSide;
  if (!fb) return;
  if (!ds || !ds.active || !ds.recipe) { fb.classList.remove('on'); return; }
  const r = ds.recipe, tw = ds.twist || getDarkSideTwist(G.level);
  const pill = (em, lbl, it) => `<span class="fg-item${it.have >= it.need ? ' done' : ''}">${em} ${lbl}: ${Math.min(it.have, it.need)}/${it.need}</span>`;
  fb.innerHTML = `<span style="color:#ffe28a;">${tw.emoji} LVL ${G.level}: ${tw.name}</span><span>🧪</span>${pill('🍄', 'Shroom', r.mushroom)}${pill('🌿', 'Herb', r.plant)}${pill('🦴', 'Part', r.part)}`;
  fb.classList.add('on');
}
function checkConcoctionReady() {
  const ds = G.darkSide; if (!ds || !ds.active || !ds.recipe) return false;
  const r = ds.recipe;
  if (r.mushroom.have >= r.mushroom.need && r.plant.have >= r.plant.need && r.part.have >= r.part.need) {
    exitDarkSide();
    return true;
  }
  return false;
}
function triggerScorch(sx, sy) {
  const P = G.player; if (!P || P.dead || (P.scorchT || 0) > 0) return false;
  P.scorchT = 1.5;
  P.z = Math.max(P.z || 0, 24);
  P.vz = 90;
  hurtPlayer(Math.round(10 * curLvl().dmgMult));
  burst(sx ?? P.x, sy ?? P.y, 8, 22, ['#ff5514', '#ffe066', '#ff2200'], 190, 0.55, 3.2, 220, true);
  addRing(sx ?? P.x, sy ?? P.y, 8, 64, 0.4, '255,110,30');
  addText(P.x, P.y - 38, '🔥 SCORCHED! 1.5s TO STEER!', '#ff8438', 17);
  banner('🔥 SCORCHED BY LAVA! Steer back onto solid ground within 1.5s or fall into the Dark Side!', 1.8);
  shake(5); sfx('hurt');
  tryPetDiscovery('saved_brink', 0.5);
  return true;
}
function updateScorch(dt) {
  const P = G.player, M = G.M; if (!P || !M || !(P.scorchT > 0)) return;
  P.scorchT = Math.max(0, P.scorchT - dt);
  P.z = Math.max(14, P.z || 14);
  if (P.scorchT <= 0) {
    P.z = 0; P.vz = 0;
    if (circleWalkable(M, P.x, P.y, PR, false)) {
      addText(P.x, P.y - 34, '✓ RECOVERED!', '#72ffaa', 16);
      sfx('pick');
    } else {
      enterDarkSide(P.x, P.y);
    }
  }
}
function enterDarkSide(fromX, fromY) {
  const M = G.M, P = G.player; if (!M || !P) return;
  const ds = G.darkSide || (G.darkSide = makeDefaultDarkSide());
  const nn = nearestNode(M, fromX ?? P.x, fromY ?? P.y);
  P.x = nodeX(M, nn); P.y = nodeY(M, nn);
  if (ds.active) { addText(P.x, P.y - 36, '🌑 SHADOW SLIP!', '#c28bff', 15); return; }
  const tw = getDarkSideTwist(G.level);
  ds.active = true; ds.twist = tw; ds.merchantUsed = false; ds.t = 0; ds.dread = 0; ds.lanternR = 165;
  ds.forage = []; ds.animals = []; ds.drops = []; ds.stalkers = []; ds.wisps = []; ds.obsidian = []; ds.darkPuzzle = null;
  ds.recipe = { mushroom: { need: 2, have: 0 }, plant: { need: 2, have: 0 }, part: { need: 2, have: 0 } };
  const nodes = [];
  for (let i = 0; i < M.N; i++) if (i !== nn) nodes.push(i);
  shuf(nodes, Math.random);
  let ni = 0;
  const pickPos = () => { const id = nodes[ni++ % Math.max(1, nodes.length)] ?? nn; return { x: nodeX(M, id), y: nodeY(M, id) }; };
  for (let k = 0; k < 4; k++) { const pos = pickPos(); ds.forage.push({ kind: 'mushroom', emoji: '🍄', x: pos.x, y: pos.y }); }
  for (let k = 0; k < 4; k++) { const pos = pickPos(); ds.forage.push({ kind: 'plant', emoji: '🌿', x: pos.x, y: pos.y }); }
  const species = [{ emoji: '🦌', name: 'Shadow Stag', spd: 115, hp: 35 }, { emoji: '🐗', name: 'Shadow Boar', spd: 100, hp: 45 }, { emoji: '🐇', name: 'Shadow Hare', spd: 140, hp: 25 }];
  for (let k = 0; k < 4; k++) {
    const pos = pickPos(), sp = species[k % species.length], ang = Math.random() * TAU;
    ds.animals.push({ emoji: sp.emoji, name: sp.name, x: pos.x, y: pos.y, vx: Math.cos(ang) * sp.spd, vy: Math.sin(ang) * sp.spd, spd: sp.spd, hp: sp.hp, maxHp: sp.hp, turnT: 1 + Math.random() * 1.5 });
  }
  // Level-specific twist spawns
  ds.merchant = tw.id === 'merchant' ? pickPos() : null;
  if (tw.id === 'stalkers') for (let k = 0; k < 2; k++) { const pos = pickPos(); ds.stalkers.push({ x: pos.x, y: pos.y, spd: 88 }); }
  if (tw.id === 'obsidian_chests') for (let k = 0; k < 2; k++) ds.obsidian.push(pickPos());
  if (tw.id === 'dread') for (let k = 0; k < 4; k++) ds.wisps.push(pickPos());
  if (tw.id === 'dark_puzzle') ds.darkPuzzle = pickPos();
  renderForageBar();
  burst(P.x, P.y, 12, 26, ['#8c38ff', '#d6a4ff', '#2a0845'], 190, 0.7, 3.4, 200, true);
  addRing(P.x, P.y, 10, 95, 0.5, '165,90,255');
  addText(P.x, P.y - 40, `🌑 ${tw.name.toUpperCase()}!`, '#d6a4ff', 17);
  banner(`🌑 DARK SIDE (${tw.emoji} ${tw.name}): ${tw.desc}`, 4.0);
  sfx('bridge');
}
function exitDarkSide() {
  const ds = G.darkSide, P = G.player; if (!ds || !ds.active || !P) return;
  const furyBonus = ds.twist && ds.twist.id === 'shadow_fury';
  ds.active = false; ds.forage = []; ds.animals = []; ds.drops = []; ds.merchant = null; ds.recipe = null; ds.stalkers = []; ds.wisps = []; ds.obsidian = []; ds.darkPuzzle = null;
  renderForageBar();
  P.invul = Math.max(P.invul, 1.8);
  if (furyBonus) P.furyT = Math.max(P.furyT || 0, 10);
  burst(P.x, P.y, 18, 36, ['#ffe878', '#72ffaa', '#7cf4ff', '#ffffff'], 240, 0.85, 3.6, 210, true);
  addRing(P.x, P.y, 10, 115, 0.55, '114,255,170');
  addText(P.x, P.y - 42, furyBonus ? '⚡ SHADOW-TOUCHED FURY (10s)!' : '🧪 CONCOCTION BREWED! REVIVED!', '#72ffaa', 18);
  banner(furyBonus ? '⚡ SHADOW-TOUCHED FURY! Returned to the Right Side with 10s 2× Fury!' : '🧪 REVIVAL CONCOCTION COMPLETE! You returned to the Right Side — Dragon vulnerable again!', 2.8);
  sfx('unlock');
}
function openMerchantModal() {
  const ds = G.darkSide; if (!ds || !ds.active || ds.merchantUsed) return;
  G.state = 'merchant';
  showScreen('merchantmodal');
}
function closeMerchantModal() {
  showScreen(null);
  if (G.state === 'merchant') G.state = 'playing';
  setPlayingClass(true);
}
function merchantTrade(kind) {
  const ds = G.darkSide, P = G.player; if (!ds || !ds.active || !P) return false;
  ds.merchantUsed = true;
  const costFrac = kind === 'compass' ? 0.15 : 0.20;
  P.hp = Math.max(1, Math.round(P.hp - G.stats.maxHp * costFrac));
  if (kind === 'puzzle') {
    const J = window.DRAGON_JOURNAL;
    if (J) {
      const page = J.rollRandomPage();
      J.savePageId(page.id);
      G.lastFoundJournal = page;
      const jt = $('journal-toast');
      if (jt) { jt.textContent = `🧩 ${page.code} Found — Click or Press [B] to View`; jt.classList.add('on'); }
      banner(`🧙‍♂️ SHADOW MERCHANT: Received ${page.code}!`, 2.8);
    }
  } else if (kind === 'mythic') {
    G.pending++; G.pendingQueue.push({ mode: 2, x: P.x, y: P.y });
    banner('🧙‍♂️ SHADOW MERCHANT: Granted 2× Mythic Relic!', 2.6);
  } else if (kind === 'compass' && ds.recipe) {
    const r = ds.recipe;
    if (r.part.have < r.part.need) r.part.have++;
    else if (r.mushroom.have < r.mushroom.need) r.mushroom.have++;
    else if (r.plant.have < r.plant.need) r.plant.have++;
    renderForageBar();
    banner('🧪 SHADOW MERCHANT: Added +1 Concoction Ingredient!', 2.6);
  }
  sfx('pick');
  closeMerchantModal();
  checkConcoctionReady();
  updateHUD(true);
  return true;
}
function updateDarkSide(dt) {
  const ds = G.darkSide, P = G.player, M = G.M; if (!ds || !ds.active || !P || !M || G.state !== 'playing') return;
  ds.t += dt;
  // 1) Forage mushrooms & shadow herbs by walking over them
  for (let i = ds.forage.length - 1; i >= 0; i--) {
    const f = ds.forage[i];
    if (hyp(P.x - f.x, P.y - f.y) < 36) {
      ds.forage.splice(i, 1);
      if (ds.recipe && ds.recipe[f.kind]) ds.recipe[f.kind].have++;
      burst(f.x, f.y, 10, 14, [f.kind === 'mushroom' ? '#d6a4ff' : '#72ffaa', '#fff'], 140, 0.5, 2.8, 160, true);
      addText(f.x, f.y - 26, `+1 ${f.emoji}`, f.kind === 'mushroom' ? '#e6c2ff' : '#72ffaa', 15);
      sfx('pick');
      renderForageBar();
      tryPetDiscovery('stray_dark', 0.6);
      if (checkConcoctionReady()) return;
    }
  }
  // 2) Oregon-Trail style roaming Shadow Animals (aim & shoot to hunt for Animal Parts!)
  for (let i = ds.animals.length - 1; i >= 0; i--) {
    const a = ds.animals[i];
    if ((a.turnT -= dt) <= 0) {
      const ang = Math.random() * TAU;
      a.vx = Math.cos(ang) * a.spd; a.vy = Math.sin(ang) * a.spd; a.turnT = 1.2 + Math.random() * 1.6;
    }
    const nx = a.x + a.vx * dt, ny = a.y + a.vy * dt;
    if (circleWalkable(M, nx, ny, 14, true)) { a.x = nx; a.y = ny; }
    else { a.vx = -a.vx; a.vy = -a.vy; a.turnT = 0.4; }
    // Check player bullets hitting this animal
    for (let bi = G.bullets.length - 1; bi >= 0; bi--) {
      const b = G.bullets[bi];
      if (hyp(b.x - a.x, b.y - a.y) < 26 + b.r) {
        a.hp -= b.dmg;
        burst(b.x, b.y, 12, 6, ['#ffe878', '#ff9466'], 120, 0.35, 2.4, 150, true);
        swapPop(G.bullets, bi);
        if (a.hp <= 0) {
          ds.animals.splice(i, 1);
          ds.drops.push({ emoji: '🦴', x: a.x, y: a.y });
          burst(a.x, a.y, 14, 18, ['#ffe878', '#ffad48', '#ffffff'], 170, 0.6, 3, 180, true);
          addText(a.x, a.y - 28, `🎯 ${a.name} HUNTED! +🦴`, '#ffe878', 15);
          sfx('kill');
          break;
        }
      }
    }
  }
  // 3) Collect dropped Animal Parts
  for (let i = ds.drops.length - 1; i >= 0; i--) {
    const d = ds.drops[i];
    if (hyp(P.x - d.x, P.y - d.y) < 40) {
      ds.drops.splice(i, 1);
      if (ds.recipe) ds.recipe.part.have++;
      burst(d.x, d.y, 10, 14, ['#ffe878', '#ffffff'], 140, 0.5, 2.8, 160, true);
      addText(d.x, d.y - 26, '+1 🦴 ANIMAL PART', '#ffe878', 15);
      sfx('pick');
      renderForageBar();
      if (checkConcoctionReady()) return;
    }
  }
  if (ds.merchant && !ds.merchantUsed && hyp(P.x - ds.merchant.x, P.y - ds.merchant.y) < 46) openMerchantModal();
  // 4) Per-level twist mechanics
  if (ds.stalkers && ds.stalkers.length) {
    for (const s of ds.stalkers) {
      const dx = P.x - s.x, dy = P.y - s.y, dist = hyp(dx, dy) || 1;
      const nx = s.x + (dx / dist) * s.spd * dt, ny = s.y + (dy / dist) * s.spd * dt;
      if (circleWalkable(M, nx, ny, 14, true)) { s.x = nx; s.y = ny; }
      if (dist < 26 && P.invul <= 0 && P.dashT <= 0) { hurtPlayer(10); P.invul = 0.9; addText(P.x, P.y - 30, '👤 SHADOW STALKER!', '#c28bff', 15); }
    }
  }
  if (ds.obsidian && ds.obsidian.length) {
    for (let i = ds.obsidian.length - 1; i >= 0; i--) {
      const o = ds.obsidian[i];
      if (hyp(P.x - o.x, P.y - o.y) < 38) {
        ds.obsidian.splice(i, 1);
        G.pending++; G.pendingQueue.push({ mode: 2, x: o.x, y: o.y });
        addText(o.x, o.y - 28, '🖤 OBSIDIAN RELIC!', '#f3b8ff', 16); sfx('chest');
      }
    }
  }
  if (ds.wisps && ds.wisps.length) {
    ds.dread = Math.min(1, (ds.dread || 0) + dt * 0.045);
    for (let i = ds.wisps.length - 1; i >= 0; i--) {
      const w = ds.wisps[i];
      if (hyp(P.x - w.x, P.y - w.y) < 36) {
        ds.wisps.splice(i, 1); ds.dread = Math.max(0, ds.dread - 0.35);
        addText(w.x, w.y - 26, '👻 SOUL WISP! DREAD RESET', '#7cf4ff', 14); sfx('pick');
      }
    }
  }
  if (ds.darkPuzzle && hyp(P.x - ds.darkPuzzle.x, P.y - ds.darkPuzzle.y) < 38) {
    const dp = ds.darkPuzzle; ds.darkPuzzle = null;
    const J = window.DRAGON_JOURNAL;
    if (J) {
      const page = J.rollRandomPage(); J.savePageId(page.id); G.lastFoundJournal = page;
      const jt = $('journal-toast'); if (jt) { jt.textContent = `🧩 ${page.code} Found — Click or Press [B] to View`; jt.classList.add('on'); }
      addText(dp.x, dp.y - 30, `🧩 ${page.code}!`, '#ffe878', 16); sfx('unlock');
    }
  }
}
function startArchitectBoss() {
  const J = window.DRAGON_JOURNAL;
  if (!J || !J.isPuzzleComplete()) return false;
  if (G.state !== 'playing') { showScreen(null); G.state = 'playing'; setPlayingClass(true); }
  const M = G.M, P = G.player; if (!M || !P) return false;
  if (G.darkSide) G.darkSide.active = false;
  const ar = G.architect || (G.architect = makeDefaultArchitect());
  ar.active = true; ar.defeated = false; ar.phase = 0; ar.beamCd = 2.0;
  ar.maxHp = Math.max(1800, Math.round(600 + G.level * 180));
  ar.hp = ar.maxHp;
  ar.x = P.x; ar.y = P.y - 220;
  banner('⚡ THE ARCHITECT OF THE SKY DESCENDS! Shatter the prison of the Small World!', 3.6);
  addRing(ar.x, ar.y, 14, 140, 0.7, '210,150,255');
  sfx('roar');
  return true;
}
function updateArchitect(dt) {
  const ar = G.architect, P = G.player; if (!ar || !ar.active || !P || G.state !== 'playing') return;
  ar.phase += dt;
  const tx = P.x + Math.cos(ar.phase * 0.9) * 190, ty = P.y - 160 + Math.sin(ar.phase * 1.3) * 90;
  ar.x += (tx - ar.x) * Math.min(1, dt * 2.4);
  ar.y += (ty - ar.y) * Math.min(1, dt * 2.4);
  // Player bullets hit the Architect
  for (let i = G.bullets.length - 1; i >= 0; i--) {
    const b = G.bullets[i];
    if (hyp(b.x - ar.x, b.y - ar.y) < 48 + b.r) {
      ar.hp -= b.dmg;
      burst(b.x, b.y, 26, 6, ['#e8c8ff', '#ffe878'], 130, 0.35, 2.5, 160, true);
      swapPop(G.bullets, i);
      if (ar.hp <= 0) {
        ar.active = false; ar.defeated = true;
        burst(ar.x, ar.y, 34, 48, ['#ffe878', '#d6a4ff', '#7cf4ff', '#ffffff'], 290, 1.2, 4.2, 220, true);
        addRing(ar.x, ar.y, 16, 220, 0.9, '255,232,120');
        banner('🌌 TRUE ENDING UNLOCKED! THE ARCHITECT OF THE SKY IS DEFEATED — THE SMALL WORLD BORDER SHATTERS!', 5.0);
        sfx('unlock');
        return;
      }
    }
  }
}

// ============================================================ 14 CHAOS / BOSS-MUTATOR PICKUPS
const CHAOS_PICKUPS = [
  { id: 'chaos_buff_dragon', emoji: '🩸', name: 'Dragon Steroid', desc: 'Optimizes Dragon (+35% speed, +30% HP)!' },
  { id: 'chaos_spawn_dragon', emoji: '🐉', name: 'Twin-Wyrm Egg', desc: 'Spawns an extra Mini-Dragon into the maze!' },
  { id: 'chaos_teleport_boss', emoji: '👁️‍🗨️', name: 'Blink-Lord Sigil', desc: 'Spawns a Teleporting Boss that blinks near you!' },
  { id: 'chaos_fast_ghosts', emoji: '👻', name: 'Phantom Bell', desc: 'Summons 3 fast accelerating Shadow Ghosts!' },
  { id: 'chaos_golem', emoji: '🗿', name: 'Magma Golem Core', desc: 'Spawns a stomping Magma Juggernaut Boss!' },
  { id: 'chaos_doppel', emoji: '🥷', name: 'Mirror Doppelganger', desc: 'Spawns a Dark Clone that hunts & shoots you!' },
  { id: 'chaos_meteors', emoji: '☄️', name: 'Meteor Beacon', desc: 'Calls a fiery Meteor Barrage across the maze!' },
  { id: 'chaos_vortex', emoji: '🌀', name: 'Gravity Singularity', desc: 'Spawns a Black-Hole Vortex pulling you inward!' },
  { id: 'chaos_swarm', emoji: '💀', name: 'Necro Horn', desc: 'Summons 5 rushing Skull Imps!' },
  { id: 'chaos_fire_frenzy', emoji: '🔥', name: 'Dragon Overdrive', desc: 'Triggers Dragon Inferno Frenzy (+50% speed)!' },
  { id: 'chaos_haste_foes', emoji: '⏳', name: 'Time Fracture', desc: 'Supercharges all bosses & ghosts (+45% speed)!' },
  { id: 'chaos_lightning_boss', emoji: '🌩️', name: 'Storm Totem', desc: 'Spawns a teleporting Thunder Sentinel Boss!' },
  { id: 'chaos_spider_boss', emoji: '🕷️', name: 'Broodmother Egg', desc: 'Spawns a Web-Weaving Broodmother Boss!' },
  { id: 'chaos_apocalypse', emoji: '👑', name: 'Blood Crown', desc: 'Buffs Dragon + Blink Boss + 2 Ghosts + 2× Mythic!' },
];
function spawnChaosBoss(kind, x, y, opts) {
  if (!G.chaosBosses) G.chaosBosses = [];
  if (G.chaosBosses.length >= 10) return null;
  const o = opts || {};
  const b = {
    kind, emoji: o.emoji || '👹', name: o.name || 'Chaos Boss', x, y,
    hp: o.hp || 180, maxHp: o.hp || 180, spd: o.spd || 110, accel: o.accel || 0,
    teleportCd: o.teleportCd || 0, tpTimer: o.teleportCd || 0, fireCd: o.fireCd || 0, fTimer: 1.4,
    phase: Math.random() * TAU, col: o.col || '#ff4a78', life: o.life || 35,
  };
  G.chaosBosses.push(b);
  return b;
}
function spawnChaosPickup(forcedId) {
  const M = G.M; if (!M || !G.chaosPickups || G.chaosPickups.length >= 3) return null;
  const def = forcedId ? CHAOS_PICKUPS.find((c) => c.id === forcedId) : CHAOS_PICKUPS[(Math.random() * CHAOS_PICKUPS.length) | 0];
  if (!def) return null;
  const id = (Math.random() * M.N) | 0;
  const cp = { id: def.id, emoji: def.emoji, name: def.name, desc: def.desc, x: nodeX(M, id), y: nodeY(M, id), phase: Math.random() * TAU };
  G.chaosPickups.push(cp);
  return cp;
}
function triggerChaosPickup(cp) {
  const P = G.player, D = G.dragon, M = G.M; if (!P || !M) return false;
  const id = typeof cp === 'string' ? cp : cp.id;
  const def = CHAOS_PICKUPS.find((c) => c.id === id) || CHAOS_PICKUPS[0];
  const rx = (cp && Number.isFinite(cp.x)) ? cp.x : P.x + 120;
  const ry = (cp && Number.isFinite(cp.y)) ? cp.y : P.y;
  G.score += 400;
  if (id === 'chaos_buff_dragon' && D) {
    D.baseSpeed = (D.baseSpeed || 130) * 1.35;
    for (const s of D.segs) if (s.alive) { s.max = Math.round(s.max * 1.3); s.hp = Math.min(s.max, Math.round(s.hp * 1.3)); }
  } else if (id === 'chaos_spawn_dragon') {
    spawnChaosBoss('mini_dragon', rx, ry, { emoji: '🐉', name: 'Twin Wyrm', hp: 260, spd: 135, fireCd: 2.2, col: '#ff7a2a' });
  } else if (id === 'chaos_teleport_boss') {
    spawnChaosBoss('teleport_boss', rx, ry, { emoji: '👁️‍🗨️', name: 'Blink Warden', hp: 320, spd: 95, teleportCd: 3.2, fireCd: 2.0, col: '#d66bff' });
  } else if (id === 'chaos_fast_ghosts') {
    for (let k = 0; k < 3; k++) spawnChaosBoss('fast_ghost', rx + (k - 1) * 45, ry - 40, { emoji: '👻', name: 'Phantom', hp: 85, spd: 125, accel: 16, col: '#8cf4ff' });
  } else if (id === 'chaos_golem') {
    spawnChaosBoss('golem', rx, ry, { emoji: '🗿', name: 'Magma Golem', hp: 420, spd: 72, fireCd: 2.4, col: '#ff5a1f' });
  } else if (id === 'chaos_doppel') {
    spawnChaosBoss('doppel', rx, ry, { emoji: '🥷', name: 'Dark Clone', hp: 220, spd: 155, fireCd: 1.6, col: '#c28bff' });
  } else if (id === 'chaos_meteors') {
    for (let k = 0; k < 6; k++) G.fireballs.push({ x: P.x + rnd(-220, 220), y: P.y + rnd(-220, 220), vx: rnd(-90, 90), vy: rnd(-90, 90), r: 11, dmg: 16, life: 3.2, max: 3.2 });
  } else if (id === 'chaos_vortex') {
    spawnChaosBoss('vortex', rx, ry, { emoji: '🌀', name: 'Singularity', hp: 240, spd: 40, col: '#a86bff', life: 14 });
  } else if (id === 'chaos_swarm') {
    for (let k = 0; k < 5; k++) spawnChaosBoss('imp', rx + rnd(-70, 70), ry + rnd(-70, 70), { emoji: '💀', name: 'Skull Imp', hp: 55, spd: 145, col: '#ff6688' });
  } else if (id === 'chaos_fire_frenzy' && D) {
    D.baseSpeed = (D.baseSpeed || 130) * 1.5;
  } else if (id === 'chaos_haste_foes') {
    if (D) D.baseSpeed = (D.baseSpeed || 130) * 1.25;
    for (const b of G.chaosBosses) b.spd *= 1.45;
  } else if (id === 'chaos_lightning_boss') {
    spawnChaosBoss('storm_boss', rx, ry, { emoji: '🌩️', name: 'Thunder Sentinel', hp: 300, spd: 90, teleportCd: 3.8, fireCd: 1.8, col: '#7cf4ff' });
  } else if (id === 'chaos_spider_boss') {
    spawnChaosBoss('spider_boss', rx, ry, { emoji: '🕷️', name: 'Broodmother', hp: 340, spd: 105, fireCd: 2.3, col: '#b86bff' });
  } else if (id === 'chaos_apocalypse') {
    if (D) D.baseSpeed = (D.baseSpeed || 130) * 1.25;
    spawnChaosBoss('teleport_boss', rx, ry, { emoji: '👁️‍🗨️', name: 'Blink Warden', hp: 320, spd: 100, teleportCd: 3.0, fireCd: 2.0, col: '#ff3b7a' });
    for (let k = 0; k < 2; k++) spawnChaosBoss('fast_ghost', rx + k * 40, ry - 40, { emoji: '👻', name: 'Phantom', hp: 85, spd: 130, accel: 18, col: '#8cf4ff' });
    G.pending++; G.pendingQueue.push({ mode: 2, x: P.x, y: P.y });
  }
  burst(rx, ry, 18, 28, ['#ff3b7a', '#d66bff', '#ffe878'], 210, 0.7, 3.4, 200, true);
  addRing(rx, ry, 10, 95, 0.5, '255,60,120');
  banner(`⚠️ ${def.emoji} ${def.name.toUpperCase()}: ${def.desc} (+400 PTS)`, 3.0);
  sfx('roar');
  return true;
}
function updateChaos(dt) {
  const P = G.player, M = G.M; if (!P || !M || G.state !== 'playing') return;
  if (G.grace <= 0 && (G.chaosTimer -= dt) <= 0) { spawnChaosPickup(); G.chaosTimer = 15; }
  for (let i = G.chaosPickups.length - 1; i >= 0; i--) {
    const cp = G.chaosPickups[i]; cp.phase += dt * 3;
    if (hyp(P.x - cp.x, P.y - cp.y) < 34) { G.chaosPickups.splice(i, 1); triggerChaosPickup(cp); }
  }
  for (let i = G.chaosBosses.length - 1; i >= 0; i--) {
    const b = G.chaosBosses[i]; b.phase += dt;
    if ((b.life -= dt) <= 0) { G.chaosBosses.splice(i, 1); continue; }
    if (b.accel) b.spd = Math.min(260, b.spd + b.accel * dt);
    if (b.teleportCd > 0 && (b.tpTimer -= dt) <= 0) {
      b.tpTimer = b.teleportCd;
      const ang = Math.random() * TAU;
      b.x = P.x + Math.cos(ang) * 145; b.y = P.y + Math.sin(ang) * 145;
      addRing(b.x, b.y, 6, 56, 0.38, '214,107,255'); sfx('zap');
    }
    const dx = P.x - b.x, dy = P.y - b.y, dist = hyp(dx, dy) || 1;
    b.x += (dx / dist) * b.spd * dt; b.y += (dy / dist) * b.spd * dt;
    if (b.kind === 'vortex' && dist < 240 && dist > 18) { P.x -= (dx / dist) * 65 * dt; P.y -= (dy / dist) * 65 * dt; }
    if (b.fireCd > 0 && (b.fTimer -= dt) <= 0) {
      b.fTimer = b.fireCd;
      G.fireballs.push({ x: b.x, y: b.y, vx: (dx / dist) * 210, vy: (dy / dist) * 210, r: 9, dmg: 12, life: 2.6, max: 2.6 });
    }
    if (dist < 28 && P.invul <= 0 && P.dashT <= 0) { hurtPlayer(12); P.invul = 0.8; }
    for (let bi = G.bullets.length - 1; bi >= 0; bi--) {
      const bl = G.bullets[bi];
      if (hyp(bl.x - b.x, bl.y - b.y) < 28 + bl.r) {
        b.hp -= bl.dmg; swapPop(G.bullets, bi);
        if (b.hp <= 0) {
          G.chaosBosses.splice(i, 1); G.score += 350;
          burst(b.x, b.y, 18, 22, [b.col, '#ffe878', '#fff'], 190, 0.65, 3, 180, true);
          addText(b.x, b.y - 26, `💀 ${b.name} SLAIN! +350`, '#ffe878', 15); sfx('kill');
          break;
        }
      }
    }
  }
}

// ============================================================ COMPANION PET SYSTEM (10 PETS + 100 UNIQUE POWER-UPS)
const PET_DISCOVERY_EVENTS = {
  trembling_chest: { emoji: '🧰', title: 'THE TREMBLING CHEST', msg: (p) => `💖 ${p.emoji} ${p.name} was hiding inside the trembling chest, shivering from the dragon's fire—and chose to follow you!` },
  saved_brink: { emoji: '🔥', title: 'SAVED FROM THE BRINK', msg: (p) => `💖 ${p.emoji} ${p.name} leaped off the ledge mid-scorch and pulled you back from the lava! Bond forged in fire!` },
  stray_dark: { emoji: '🌑', title: 'THE STRAY IN THE DARK', msg: (p) => `💖 You shared your foraged herb with a frightened ${p.emoji} ${p.name} in the gloom—it refuses to leave your side!` },
  warm_egg: { emoji: '🥚', title: 'THE WARM EGG IN THE EMBERS', msg: (p) => `💖 A glowing egg rolled out of the dragon's ashes and hatched into ${p.emoji} ${p.name}—it imprinted on you!` },
  fatal_block: { emoji: '🛡️', title: 'BLOCKED THE FATAL BLOW', msg: (p) => `💖 ${p.emoji} ${p.name} darted out of the shadows to take the lethal hit for you—never fighting alone again!` },
  clinging_bridge: { emoji: '🌉', title: 'THE CLINGING SURVIVOR', msg: (p) => `💖 You rescued ${p.emoji} ${p.name} clinging to a crumbling bridge stone—winning its lifelong loyalty!` },
  spark_ashes: { emoji: '✨', title: 'THE SPARK IN THE ASHES', msg: (p) => `💖 ${p.emoji} ${p.name} nudged your hand in the quiet ashes until a spark reignited, leading you back into battle!` },
  puzzle_spirit: { emoji: '🧩', title: 'BORN FROM THE SKY-MAP', msg: (p) => `💖 A kindred spirit—${p.emoji} ${p.name}—stepped out of the glowing puzzle piece, eager to see the big world with you!` },
  lantern_alcove: { emoji: '🏮', title: 'THE QUIET LANTERN ALCOVE', msg: (p) => `💖 In the quiet lantern alcove between levels, ${p.emoji} ${p.name} trotted over, nuzzled your hand, and joined you!` },
  sanctuary_waiter: { emoji: '🧙', title: 'THE WAITER AT THE SANCTUARY', msg: (p) => `💖 ${p.emoji} ${p.name} waited decades at the Wizard's Sanctuary for someone brave enough to return—and chose you!` },
};
function discoverPet(eventId) {
  const pet = G.pet, P = G.player; if (!pet || pet.discovered || !P) return false;
  pet.discovered = true;
  pet.discoveryEvent = eventId;
  pet.x = P.x - 28; pet.y = P.y + 14;
  const ev = PET_DISCOVERY_EVENTS[eventId] || PET_DISCOVERY_EVENTS.trembling_chest;
  burst(pet.x, pet.y, 16, 30, ['#ff8ab8', '#ffe878', pet.col, '#ffffff'], 200, 0.9, 3.4, 190, true);
  addRing(pet.x, pet.y, 8, 92, 0.55, '255,150,200');
  addText(pet.x, pet.y - 34, `💖 ${pet.emoji} ${pet.name.toUpperCase()} JOINED!`, '#ffb8d8', 17);
  banner(ev.msg(pet), 4.2);
  sfx('unlock');
  return true;
}
function tryPetDiscovery(eventId, chance) {
  const pet = G.pet; if (!pet || pet.discovered) return false;
  if (Math.random() < (chance ?? 0.5)) return discoverPet(eventId);
  return false;
}
function makePetState(prev, P) {
  const DP = window.DRAGON_PETS;
  const def = DP ? DP.getPetById(DP.loadSelectedPet()) : { id: 'ember_fox', emoji: '🦊', name: 'Ember Fox', col: '#ff7a2a' };
  if (prev && prev.id === def.id) {
    prev.x = P ? P.x - 32 : prev.x; prev.y = P ? P.y + 18 : prev.y;
    return prev;
  }
  const mods = DP ? DP.makeDefaultPetMods() : { dmgMult: 1, rofMult: 1, spdMult: 1, bossMult: 1, range: 280, magnetR: 60, echoes: 0, scale: 1 };
  if (def.id === 'magma_hound' || def.id === 'obsidian_tortoise') mods.interceptCd = 8;
  if (def.id === 'shadow_cat') mods.magnetR += 120;
  if (def.id === 'vampire_bat') mods.lifesteal += 0.08;
  if (def.id === 'storm_falcon') mods.chain += 2;
  if (def.id === 'astral_kirin') mods.pierce += 2;
  return { id: def.id, emoji: def.emoji, name: def.name, col: def.col, discovered: false, discoveryEvent: null, x: P ? P.x - 32 : 0, y: P ? P.y + 18 : 0, ang: 0, atkCd: 0.4, interceptT: 0, novaT: 6, upgrades: [], mods };
}
function renderPetPicker() {
  const box = $('petgrid'), DP = window.DRAGON_PETS; if (!box || !DP) return;
  const sel = DP.loadSelectedPet();
  box.innerHTML = DP.PETS.map((p) => {
    const on = p.id === sel;
    return `<button type="button" class="cos-btn${on ? ' active' : ''}" data-petid="${p.id}" title="${p.name} (${p.role}): ${p.desc}" style="padding:4px 8px;font-size:11.5px;">${p.emoji} ${p.name}</button>`;
  }).join('');
  box.querySelectorAll('[data-petid]').forEach((btn) => {
    btn.onclick = () => { DP.saveSelectedPet(btn.dataset.petid); renderPetPicker(); };
  });
}
function grantPetPowerUp() {
  const DP = window.DRAGON_PETS, pet = G.pet; if (!DP || !pet || !pet.discovered) return null;
  const owned = new Set(pet.upgrades);
  const pool = DP.PET_UPGRADES.filter((u) => !owned.has(u.id));
  const up = pool.length ? pool[(Math.random() * pool.length) | 0] : DP.PET_UPGRADES[(Math.random() * DP.PET_UPGRADES.length) | 0];
  if (!up) return null;
  try { up.apply(pet.mods); } catch (e) { /* ignore */ }
  pet.upgrades.push(up.id);
  if (pet.upgrades.length % 5 === 0) pet.mods.scale = Math.min(1.8, (pet.mods.scale || 1) + 0.08);
  addText(pet.x, pet.y - 26, `+🐾 ${up.emoji} ${up.name}`, pet.col, 13);
  return up;
}
function updatePet(dt) {
  const pet = G.pet, P = G.player, M = G.M; if (!pet || !pet.discovered || !P || P.dead || G.state !== 'playing') return;
  const m = pet.mods;
  pet.ang += dt * 2.2 * (m.spdMult || 1);
  const tx = P.x + Math.cos(pet.ang) * 44, ty = P.y + Math.sin(pet.ang) * 38;
  const ox = pet.x, oy = pet.y;
  pet.x += (tx - pet.x) * Math.min(1, dt * 6.5 * (m.spdMult || 1));
  pet.y += (ty - pet.y) * Math.min(1, dt * 6.5 * (m.spdMult || 1));
  pet.vx = (pet.x - ox) / Math.max(0.001, dt);
  pet.vy = (pet.y - oy) / Math.max(0.001, dt);
  // Pet jump mechanics (hops excitedly when hero jumps or when crossing a lava gap!)
  pet.z = pet.z || 0; pet.vz = pet.vz || 0; pet.hurtT = Math.max(0, (pet.hurtT || 0) - dt);
  const overGap = M && !walkable(M, pet.x, pet.y, false);
  if (pet.z <= 0 && ((P.z || 0) > 12 || overGap)) {
    pet.vz = 230;
    burst(pet.x, pet.y, 2, 6, [pet.col, '#ffffff'], 70, 0.25, 2, 160, false);
  }
  if (pet.z > 0 || pet.vz > 0) {
    pet.z += pet.vz * dt;
    pet.vz -= 680 * dt;
    if (pet.z <= 0) { pet.z = 0; pet.vz = 0; }
  }
  if (m.hpRegen > 0 && P.hp < G.stats.maxHp) P.hp = Math.min(G.stats.maxHp, P.hp + m.hpRegen * dt);
  // Pet damage sprite & fireball parry/hit reaction
  if (G.fireballs.length) {
    pet.interceptT = Math.max(0, (pet.interceptT || 0) - dt);
    for (let i = G.fireballs.length - 1; i >= 0; i--) {
      const fb = G.fireballs[i];
      if (m.interceptCd > 0 && pet.interceptT <= 0 && hyp(fb.x - P.x, fb.y - P.y) < 95) {
        swapPop(G.fireballs, i); pet.interceptT = m.interceptCd; pet.hurtT = 0.42; pet.vz = 150;
        addRing(pet.x, pet.y, 6, 48, 0.35, '255,232,120'); addText(pet.x, pet.y - 24, '🛡️ PARRIED!', '#ffe878', 13); break;
      } else if (pet.hurtT <= 0 && hyp(fb.x - pet.x, fb.y - pet.y) < 22) {
        pet.hurtT = 0.45; pet.vz = 160;
        burst(pet.x, pet.y, 12, 8, ['#ff425a', '#ffe878'], 110, 0.3, 2.2, 160, true);
      }
    }
  }
  // Auto-attack nearest valid target (Dragon on Right Side, Chaos Bosses, Architect, or Dark-Side Animals)
  pet.atkCd -= dt;
  if (pet.atkCd <= 0) {
    const range = m.range || 280;
    let best = null, bestD = range, kind = '';
    if (G.architect && G.architect.active && hyp(G.architect.x - pet.x, G.architect.y - pet.y) < bestD) { best = G.architect; bestD = hyp(G.architect.x - pet.x, G.architect.y - pet.y); kind = 'arch'; }
    if (!best && G.chaosBosses) for (const b of G.chaosBosses) { const d = hyp(b.x - pet.x, b.y - pet.y); if (d < bestD) { best = b; bestD = d; kind = 'boss'; } }
    if (!best && G.darkSide && G.darkSide.active && G.darkSide.animals) {
      for (const a of G.darkSide.animals) { const d = hyp(a.x - pet.x, a.y - pet.y); if (d < bestD) { best = a; bestD = d; kind = 'animal'; } }
    }
    if (!best && !(G.darkSide && G.darkSide.active) && G.dragon) {
      for (const s of G.dragon.segs) if (s.alive) { const d = hyp(s.x - pet.x, s.y - pet.y); if (d < bestD) { best = s; bestD = d; kind = 'seg'; } }
    }
    if (best) {
      pet.atkCd = Math.max(0.18, 0.72 / (m.rofMult || 1));
      const baseDmg = (12 + G.stats.damage * (0.35 + (m.mirrorSynergy || 0))) * (m.dmgMult || 1) * (1 + (m.echoes || 0) * 0.6);
      const isCrit = Math.random() < (m.crit || 0.08);
      const dmg = Math.round(baseDmg * (isCrit ? (m.critDmg || 1.6) : 1) * (kind === 'boss' || kind === 'arch' ? (m.bossMult || 1) : (kind === 'animal' ? (m.animalMult || 1) : 1)));
      if (kind === 'seg') damageSeg(best, dmg, { col: pet.col, label: pet.emoji });
      else best.hp -= dmg;
      if (m.lifesteal > 0 && P.hp < G.stats.maxHp) P.hp = Math.min(G.stats.maxHp, P.hp + Math.min(8, dmg * m.lifesteal));
      G.arcs.push({ x1: pet.x, y1: pet.y, x2: best.x, y2: best.y, col: pet.col, life: 0.14, max: 0.14 });
    }
  }
}

function activeCosmetic() {
  return window.DRAGON_META ? window.DRAGON_META.getActiveCosmetic() : { id: 'classic', trail: '#7cf4ff', gun: '#9ed4ff' };
}

function syncMetaUI() {
  const DM = window.DRAGON_META; if (!DM) return;
  const m = DM.loadMeta();
  setTxt($('title-shards'), String(m.shards || 0));
  const dsd = $('dailySeedDisplay');
  if (dsd) {
    const mut = DM.getDailyMutator(getDailyDateStr());
    dsd.textContent = `${getDailyDateStr()} · ${mut.emoji} ${mut.name}`;
  }
}

function renderBountyBar() {
  const bar = $('bounty-bar'); if (!bar) return;
  const bs = G.bounties || [];
  if (!bs.length) { bar.innerHTML = ''; return; }
  bar.innerHTML = bs.map((b) => `<div class="b-pill${b.done ? ' done' : ''}"><span>${b.emoji} ${b.label}</span><b>${b.cur}/${b.goal}</b></div>`).join('');
}

function trackBounty(key, val, absolute) {
  if (!window.DRAGON_META || !G.bounties || !G.bounties.length) return [];
  const done = window.DRAGON_META.progressBounty(G.bounties, key, val, absolute);
  renderBountyBar();
  if (done.length) {
    for (const b of done) {
      G.score += b.score;
      if (G.player) {
        G.player.potions = Math.min(ITEMS.potion.max + 3, (G.player.potions || 0) + 1);
        addRing(G.player.x, G.player.y, 10, 110, 0.45, '107,255,149');
        addText(G.player.x, G.player.y - 44, `📜 BOUNTY DONE! +${b.shards}🔥 +1🧪`, '#8cffb8', 18);
      }
      sfx('ascend');
      banner(`📜 BOUNTY COMPLETE: ${b.emoji} ${b.label} (+${b.shards} 🔥 Shards · +${b.score} pts · +1 🧪!)`, 3.2);
    }
    syncMetaUI(); updateHUD(true);
  }
  return done;
}

function boostAdrenalineChain(reason) {
  const P = G.player; if (!P || P.dead) return 0;
  P.adrenalineChain = Math.min(10, (P.adrenalineChain || 0) + 1);
  if (P.adrenalineChain > (G.maxChain || 0)) G.maxChain = P.adrenalineChain;
  const mult = (1 + P.adrenalineChain * 0.4).toFixed(1);
  tone(520 + P.adrenalineChain * 75, 0.14, 'triangle', 0.06, 780 + P.adrenalineChain * 95);
  if (P.adrenalineChain >= 2) addText(P.x, P.y - 56, `⚡ ${reason || 'CHAIN'} ×${P.adrenalineChain} (${mult}× PTS!)`, '#ffe878', 16);
  return P.adrenalineChain;
}

function openWorkshopModal(returnScreen) {
  const DM = window.DRAGON_META; if (!DM) return false;
  G._wsReturn = returnScreen || (G.state === 'paused' ? 'pause' : G.state === 'win' ? 'victory' : G.state === 'over' ? 'gameover' : 'title');
  renderWorkshopModal();
  showScreen('workshopmodal');
  return true;
}

function closeWorkshopModal() {
  syncMetaUI(); renderCharGrid();
  showScreen(G._wsReturn || 'title');
}

function renderWorkshopModal() {
  const DM = window.DRAGON_META; if (!DM) return;
  const m = DM.loadMeta(), ms = DM.getJournalMilestones();
  setTxt($('wsShardCount'), String(m.shards || 0));
  setTxt($('wsBountyCount'), String(m.bountiesCompleted || 0));
  setTxt($('wsArcCount'), String(ms.arcCount || 0));
  const grid = $('wsGrid');
  if (grid) {
    grid.innerHTML = DM.WORKSHOP_NODES.map((n) => {
      const rk = m.workshop[n.id] || 0, maxed = rk >= n.max, cost = DM.nodeCost(n, rk);
      return `<button class="ws-node" data-ws="${n.id}" ${maxed || m.shards < cost ? 'disabled' : ''}><span class="wn-top"><span>${n.emoji} ${n.name}</span><span>${rk}/${n.max}</span></span><span class="wn-desc">${n.desc}</span><span class="wn-cost">${maxed ? '✅ MAXED' : `🔥 ${cost} Shards`}</span></button>`;
    }).join('');
    grid.querySelectorAll('[data-ws]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = DM.buyWorkshopNode(btn.dataset.ws);
        if (r.ok) { sfx('unlock'); renderWorkshopModal(); syncMetaUI(); }
      });
    });
  }
  const cos = $('wsCosmetics');
  if (cos) {
    cos.innerHTML = DM.COSMETICS.map((c) => {
      const unlocked = (m.bountiesCompleted || 0) >= c.needBounties;
      const active = (m.selectedCosmetic || 'classic') === c.id;
      return `<button class="cos-btn${active ? ' active' : ''}${unlocked ? '' : ' locked'}" data-cos="${c.id}" ${unlocked ? '' : 'disabled'}>${unlocked ? c.emoji : '🔒'} ${c.name}${unlocked ? '' : ` (${c.needBounties} Bounties)`}</button>`;
    }).join('');
    cos.querySelectorAll('[data-cos]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = DM.selectCosmetic(btn.dataset.cos);
        if (r.ok) { sfx('pick'); renderWorkshopModal(); }
      });
    });
  }
  const lore = $('wsLoreRow');
  if (lore) {
    const sets = [
      [ms.arcCount >= 1, '1+ Arc: +10% Shards · +5% Score'],
      [ms.arcCount >= 3, '3+ Arcs: +10% Move · +15% Flight'],
      [ms.arcCount >= 5, '5+ Arcs: +15 Shield · +10% Vault Dmg'],
      [ms.arcCount >= 7, '7+ Arcs: +25% All Damage'],
      [ms.dragonKinUnlocked, '9 Arcs / L90: 🐉 Dragon-Kin Hero!'],
    ];
    lore.innerHTML = sets.map(([on, txt]) => `<span class="lore-pill${on ? ' on' : ''}">${on ? '✨ ' : '🔒 '}${txt}</span>`).join('');
  }
}

function openAltarModal() {
  const al = G.altar; if (!al || al.used || !al.pact) return false;
  al.used = true;
  G.state = 'altar';
  setTxt($('altarTitle'), `${al.pact.emoji} Cursed Pact: ${al.pact.name}`);
  setTxt($('altarDesc'), al.pact.desc);
  setTxt($('altarRisk'), `⚠️ CURSE COST: ${al.pact.risk}`);
  sfx('eclipse');
  showScreen('altarmodal');
  return true;
}

function acceptCursedPact() {
  const al = G.altar, P = G.player, st = G.stats, D = G.dragon;
  if (!al || !al.pact || !P) return false;
  const id = al.pact.id;
  G.activePacts.push(id);
  if (id === 'blood_pact') {
    G.asc.mult = (G.asc.mult || 1) * 2.2;
    st.maxHp = Math.max(30, Math.round(st.maxHp * 0.5));
    P.hp = Math.min(P.hp, st.maxHp);
    banner('🩸 BLOOD OATH SEALED! +120% DAMAGE · MAX HP HALVED!', 3.2);
  } else if (id === 'forbidden_bargain') {
    applyForbiddenRelic();
    for (let k = 0; k < 3; k++) spawnMinion('fire_imp');
    if (D) D.enrage += 2;
    banner('🌌 FORBIDDEN BARGAIN SEALED! +1 FORBIDDEN RELIC · 3 FIRE IMPS UNLEASHED!', 3.4);
  } else if (id === 'skeleton_curse') {
    const vaults = G.chests.filter((c) => c.locked);
    for (const v of vaults) breakMetalChest(v);
    triggerAnomaly('eclipse');
    banner('🗝️ SKELETON KEY CURSE! ALL VAULTS SHATTERED — VOLCANIC ECLIPSE BEGINS!', 3.4);
  } else if (id === 'glass_oath') {
    st.critChance = Math.min(1, st.critChance + 0.4);
    st.critMult = Math.min(12, st.critMult * 3);
    P.shield = 0; G.noShieldRegen = true;
    banner('⚡ GLASS CANNON OATH SEALED! +40% CRIT & 3× CRIT DMG · NO SHIELD REGEN!', 3.2);
  }
  G.state = 'playing';
  showScreen(null);
  setPlayingClass(true);
  sfx('ascend'); shake(9);
  updateHUD(true);
  return true;
}

function leaveAltar() {
  G.state = 'playing';
  showScreen(null);
  setPlayingClass(true);
  banner('🕊️ You resisted the Cursed Altar…', 2.0);
  updateHUD(true);
  return true;
}

function buildRunCardSummary() {
  const ch = CHARACTERS[(G.player && G.player.charId) || 'default'] || CHARACTERS.default;
  const build = [];
  for (const id in G.picks) {
    const cnt = G.picks[id] | 0; if (cnt <= 0) continue;
    const u = findUpgradeById(id); if (u) build.push(`${u.emoji}×${cnt}`);
  }
  const evos = SYNERGIES.filter((s) => G.synergies && G.synergies[s.id]).map((s) => s.name);
  const forbs = (G.forbidden || []).map((f) => `${f.emoji || '🌌'} ${f.name}`);
  const col = window.DRAGON_JOURNAL ? window.DRAGON_JOURNAL.loadCollection() : [];
  const lastP = G.lastFoundJournal || (col.length && window.DRAGON_JOURNAL ? window.DRAGON_JOURNAL.getPage(col[col.length - 1]) : null);
  return {
    victory: G.endKind === 'win',
    horizonEnding: !!G.horizonEnding,
    level: G.level || 1,
    score: Math.round(G.score || 0),
    timeStr: fmtTime(G.time || 0),
    kills: G.kills || 0,
    maxChain: G.maxChain || 0,
    shardsEarned: G.lastShardsEarned || 0,
    charName: `${ch.emoji} ${ch.name}`,
    difficulty: G.difficulty || 'normal',
    dailyMutator: G.dailyMutator ? `${G.dailyMutator.emoji} ${G.dailyMutator.name}` : '',
    gambleStreak: G.gambleStreak || 0,
    buildSummary: build,
    evolutions: evos,
    forbiddens: forbs,
    journalSummary: lastP ? `${lastP.code} · "${lastP.title}" (${col.length}/10,000 collected)` : `${col.length}/10,000 pages collected`,
    seedLabel: G.seedMode === 'daily' ? `DAILY ${getDailyDateStr()}` : (G.seedMode === 'custom' && G.customSeedStr ? G.customSeedStr : String(G.seed || 'RANDOM')),
  };
}

function downloadRunCard() {
  if (!window.DRAGON_META) return { ok: false };
  const res = window.DRAGON_META.exportRunCardPng(buildRunCardSummary());
  if (res.ok) banner('📸 RUN POSTER PNG SAVED — SHARE YOUR BUILD!', 2.6);
  return res;
}

function openWizardModal() {
  const M = G.M; if (!M || !M.secretIsland) return false;
  M.secretIsland.visited = true;
  trackBounty('island', 1);
  exitExclusiveModes();
  G.wizard = { open: true, chests: M.secretIsland.chests.slice() };
  G.state = 'wizard';
  sfx('fp');
  showScreen('wizardmodal');
  return true;
}

function leaveWizardIsland() {
  if (!G.wizard || !G.wizard.open) return false;
  G.wizard.open = false;
  const P = G.player, M = G.M;
  if (P && M) {
    const topNode = Math.floor(M.cols / 2);
    P.x = nodeX(M, topNode); P.y = nodeY(M, topNode); P.invul = Math.max(P.invul, 2.5);
  }
  G.state = 'playing';
  showScreen(null);
  setPlayingClass(true);
  banner('🧙‍♂️ "Wise restraint, rider…" Safely returned to the battlefield!', 2.6);
  updateHUD(true);
  return true;
}

function pickWizardChest(idx, forcedKind, forcedRelicId) {
  if (!G.wizard || !G.wizard.open) return null;
  const kind = forcedKind || G.wizard.chests[clamp(idx | 0, 0, 2)] || 'journal';
  G.wizard.open = false;
  const P = G.player, M = G.M;
  if (P && M) {
    const topNode = Math.floor(M.cols / 2);
    P.x = nodeX(M, topNode); P.y = nodeY(M, topNode); P.invul = Math.max(P.invul, 2.5);
  }
  if (kind === 'reset') {
    G.level = 1;
    newGame(false, false);
    G.state = 'playing';
    showScreen(null);
    setPlayingClass(true);
    sfx('poison'); shake(12);
    banner('⏳ WIZARD CURSE! THE CHEST REWOUND YOUR RUN BACK TO LEVEL 1!', 3.8);
    updateHUD(true);
    return { kind: 'reset', level: G.level };
  }
  if (kind === 'forbidden') {
    const relic = applyForbiddenRelic(forcedRelicId);
    G.state = 'playing';
    showScreen(null);
    setPlayingClass(true);
    return { kind: 'forbidden', relic };
  }
  const page = window.DRAGON_JOURNAL ? window.DRAGON_JOURNAL.rollRandomPage() : null;
  showScreen(null);
  if (page) showJournalPage(page, false);
  else { G.state = 'playing'; setPlayingClass(true); }
  return { kind: 'journal', page };
}

function toggleFirstPerson(force) {
  const P = G.player, next = force === undefined ? !G.fp.active : !!force;
  if (!next && G.fp.locked) {
    banner('👁️ 3D GAUNTLET MUTATOR — FIRST-PERSON LOCKED!', 1.8);
    return true;
  }
  if (next) {
    exitExclusiveModes('fp'); G.fp.active = true; G.fp.t = G.fp.dur; G.fp.target = null; if (P) G.fp.yaw = P.aim || 0;
    sfx('fp'); banner('👁️ FIRST-PERSON MODE! (18s · A/D Turn · W/S Move)', 2.2);
    if (!G.pickups.some((pk) => pk.id === 'fp_orb') && G.chestSpots && G.chestSpots.length) {
      for (let t = 0; t < 24; t++) { const s = G.chestSpots[(Math.random() * G.chestSpots.length) | 0]; if (spotFree(s.x, s.y, 220, 55)) { spawnPickup(s.x, s.y, 'fp_orb', true); break; } }
    }
  } else {
    if (G.fp.active) { sfx('fp'); banner('🗺️ ISOMETRIC VIEW RESTORED', 1.4); }
    G.fp.active = false; G.fp.t = 0; G.fp.target = null;
  }
  const fb = $('fpbadge'); if (fb) { fb.classList.toggle('on', G.fp.active); if (G.fp.active) fb.textContent = G.fp.locked ? '👁️ 3D GAUNTLET (LOCKED)' : `👁️ FIRST-PERSON · ${Math.ceil(G.fp.t)}s [V]`; }
  return G.fp.active;
}

function triggerAnomaly(id) {
  const fx = G.fx, P = G.player, D = G.dragon, M = G.M; if (!P || !D || !M) return false;
  const k = id.replace('_orb', ''), dm = (G.asc && G.asc.eternalDom) ? 2 : 1;
  if (k === 'chrono') { fx.chronoT = 10 * dm; sfx('chrono'); banner(`⏳ BULLET-TIME! (${10 * dm}s — WORLD AT 25% SPEED!)`, 2.2); addRing(P.x, P.y, 8, 130, 0.45, '95,215,255'); return true; }
  if (k === 'clone') {
    const startN = nearestNode(M, P.x, P.y), nb = M.adj[startN];
    fx.clone = { x: P.x, y: P.y, life: 10 * dm, max: 10 * dm, at: startN, to: nb.length ? nb[(Math.random() * nb.length) | 0] : startN, fireCd: 0.25, walk: 0, aim: P.aim || 0 };
    sfx('fp'); banner(`👥 SHADOW CLONE DEPLOYED! (${10 * dm}s — BAITS THE DRAGON!)`, 2.2); burst(P.x, P.y, 14, 22, ['#5ee8ff', '#d8fcff', '#2596ff'], 160, 0.55, 3, -20, true); return true;
  }
  if (k === 'titan') { fx.titanT = 11 * dm; fx.stompCd = 0; sfx('titan'); shake(7); banner(`🦖 TITAN MODE! (${11 * dm}s — STOMP CHESTS · CRACK COLORED VAULTS!)`, 2.4); addRing(P.x, P.y, 10, 110, 0.45, '255,175,55'); return true; }
  if (k === 'grapple') { fx.grappleT = 14 * dm; P.dashCd = 0; sfx('grapple'); banner(`🪝 LAVA GRAPPLE-HOOK! (${14 * dm}s — DASH ZIPS 280px ACROSS CHASMS!)`, 2.3); addRing(P.x, P.y, 6, 76, 0.35, '125,245,255'); return true; }
  if (k === 'eclipse') {
    fx.eclipseT = 14; fx.eclipseDone = true; sfx('eclipse'); banner('🔦 VOLCANIC ECLIPSE! (14s — WATCH FOR GLOWING EYES & SHADOW PAGES!)', 2.4);
    // Discovery #3: Eclipse Shadow Page spawned outside the flashlight ring!
    if (G.chestSpots && G.chestSpots.length && !G.journalDrops.some((d) => d.kind === 'eclipse_page')) {
      const far = G.chestSpots.find((s) => hyp(s.x - P.x, s.y - P.y) > 260) || G.chestSpots[0];
      if (far) G.journalDrops.push({ kind: 'eclipse_page', x: far.x, y: far.y, z: 16, eclipseOnly: true, emoji: '🌑', label: 'ECLIPSE SHADOW PAGE', col: '#d89eff', phase: Math.random() * TAU });
    }
    return true;
  }
  if (k === 'drone') { exitExclusiveModes('drone'); fx.drone = { active: true, t: 10 * dm, shots: 3, strikes: [], exitT: 0 }; sfx('fp'); banner('🛰️ ORBITAL DRONE ONLINE! CLICK OR PRESS SPACE FOR 3 LASER STRIKES!', 2.8); return true; }
  if (k === 'mirror') {
    fx.mirrorT = 12 * dm; sfx('fp'); banner(`🪞 MIRROR DIMENSION! (${12 * dm}s — REVERSED CONTROLS · 2× DAMAGE!)`, 2.4); addRing(P.x, P.y, 8, 120, 0.45, '215,140,255');
    // Discovery #5: Upside-Down Mirror Mailbox at center junction!
    if (!G.journalDrops.some((d) => d.kind === 'mirror_mailbox')) {
      G.journalDrops.push({ kind: 'mirror_mailbox', x: M.nx(Math.floor(M.cols / 2)), y: M.ny(Math.floor(M.rows / 2)), z: 18, mirrorOnly: true, emoji: '📮', label: 'MIRROR MAILBOX', col: '#e6a8ff', phase: Math.random() * TAU });
    }
    return true;
  }
  if (k === 'flood') {
    if (G.asc && G.asc.forbChronos) { fx.floodDone = true; banner('⏳ CHRONOS ERASER HALTED THE MAGMA FLOOD!', 2.4); return false; }
    fx.floodWarn = 2.4; fx.floodDone = true; G.floodUnscathed = true; sfx('roar'); shake(6); banner('🌋 MAGMA FLOOD INCOMING — REACH A JUNCTION ISLAND!', 2.4); return true;
  }
  if (k === 'rider') return false;
  if (k === 'swap') {
    exitExclusiveModes('swap');
    G.dragonTamer = (G.dragonTamer || 0) + 1;
    const tm = tamerStats(), dur = +(11 * dm * tm.durMult).toFixed(1);
    const totems = [], dDist = bfsDist(M, nearestNode(M, D.x, D.y)), cands = [];
    for (let id0 = 0; id0 < M.N; id0++) if (dDist[id0] >= 3) cands.push(id0);
    for (let i = cands.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0, t = cands[i]; cands[i] = cands[j]; cands[j] = t; }
    for (const id0 of cands) { if (totems.length >= 3) break; const tx = nodeX(M, id0), ty = nodeY(M, id0); if (totems.every((o) => hyp(o.x - tx, o.y - ty) > 160)) totems.push({ x: tx, y: ty, alive: true, phase: Math.random() * TAU }); }
    fx.swap = { active: true, t: dur, totems, earned: 0, fireCd: 0, crashCd: 0.4, crashed: false, jackpot: false };
    if (D.flight.mode !== 'ground') landDragonAt(D, nearestNode(M, D.x, D.y), true);
    D.stunT = 0; D.flight.mode = 'ground'; sfx('swap'); shake(7);
    banner(`🔥 SOUL-SWAP [TAMER LV.${tm.lv}]! ROAST ⛩️ MYTHIC SHRINES, CRUSH VAULTS & CRASH HAZARDS!`, 3.0);
    return true;
  }
  return false;
}

function fireDroneStrike(wx, wy) {
  const dr = G.fx.drone, D = G.dragon, lcfg = curLvl(); if (!dr.active || dr.shots <= 0) return false;
  dr.shots--; const rad = 112, ed = (G.asc && G.asc.eternalDom) ? 3 : 1;
  const dmg = (180 + lcfg.level * 55) * G.stats.dragonDamageMult * (G.fx.mirrorT > 0 ? 2 : 1) * ed * (G.asc ? G.asc.mult : 1);
  dr.strikes.push({ x: wx, y: wy, life: 0.65, max: 0.65, r: rad });
  sfx('laser'); shake(11); addRing(wx, wy, 10, rad + 20, 0.45, '115,255,220');
  burst(wx, wy, 20, 38, ['#7affd4', '#fff', '#38d8ff', '#ffe066'], 260, 0.75, 3.8, 220, true); addText(wx, wy - 20, '🛰️ ORBITAL STRIKE!', '#8cffdf', 19);
  for (const s of D.segs) if (s.alive && hyp(s.x - wx, s.y - wy) <= rad + s.r) damageSeg(s, dmg, { col: '#8cffdf' });
  for (const m of G.minions.slice()) if (m.alive && hyp(m.x - wx, m.y - wy) <= rad + m.r) damageMinion(m, dmg, { col: '#8cffdf' });
  for (const c of G.chests.slice()) if (!c.locked && hyp(c.x - wx, c.y - wy) <= rad + c.r) damageChest(c, dmg * 0.8);
  for (let i = G.fireballs.length - 1; i >= 0; i--) if (hyp(G.fireballs[i].x - wx, G.fireballs[i].y - wy) <= rad + 50) G.fireballs.splice(i, 1);
  if (dr.shots <= 0) dr.exitT = 0.55;
  return true;
}

function spawnSwapFireball() {
  const D = G.dragon, sw = G.fx.swap; if (!sw.active || sw.fireCd > 0) return false;
  const tm = tamerStats();
  sw.fireCd = 0.35; const [ix, iy] = inputVector(), a = hyp(ix, iy) > 0.1 ? Math.atan2(iy, ix) : Math.atan2(D.dir.y, D.dir.x);
  const angles = tm.twinHead ? [a - 0.18, a + 0.18] : [a];
  for (const ba of angles) {
    G.fireballs.push({ x: D.x + Math.cos(ba) * 26, y: D.y + Math.sin(ba) * 26, vx: Math.cos(ba) * 440, vy: Math.sin(ba) * 440, r: 13 * Math.min(1.5, tm.radMult), life: 1.6, dmg: 0, friendly: true, trail: [] });
  }
  sfx('fireball'); shake(3); return true;
}

function roastShrine(totem) {
  if (!totem.alive) return;
  const sw = G.fx.swap;
  totem.alive = false; sw.earned++; G.opened++; G.pending++; G.pendingQueue.push(2);
  addCombo('vault', 180); sfx('unlock'); shake(7);
  burst(totem.x, totem.y, 20, 40, ['#ffe04d', '#fff8c0', '#ff8c20', '#fff'], 250, 0.9, 3.8, 280, true);
  addRing(totem.x, totem.y, 8, 96, 0.45, '255,225,90'); addText(totem.x, totem.y - 18, '⛩️ MYTHIC SHRINE! +1 2× RELIC', '#ffe866', 19);
  if (sw.earned >= 3 && !sw.jackpot) {
    sw.jackpot = true; G.pending += 2; G.pendingQueue.push(2, 2);
    banner('🔥 ALL 3 SHRINES ROASTED! TRIPLE MYTHIC JACKPOT (+2 BONUS RELICS)!', 2.8);
    sfx('ascend');
  }
}

function updateAnomalies(dt) {
  const fx = G.fx, P = G.player, D = G.dragon, M = G.M, lcfg = curLvl(); if (!P || !D || !M) return;
  for (const k of ['chronoT', 'eclipseT', 'titanT', 'grappleT', 'mirrorT', 'stompCd', 'riderBreathCd']) if (fx[k] > 0) fx[k] = Math.max(0, fx[k] - dt);
  if (fx.riderBreath) { fx.riderBreath.life -= dt; if (fx.riderBreath.life <= 0) fx.riderBreath = null; }
  if (P.dragonBloodT > 0) { P.dragonBloodT = Math.max(0, P.dragonBloodT - dt); if (P.dragonBloodT <= 0) P.dragonBlood = 0; }
  if (fx.grappleLine) { fx.grappleLine.life -= dt; if (fx.grappleLine.life <= 0) fx.grappleLine = null; }
  // Permanent Wings direct landing on Secret Northern Island!
  if (G.asc && G.asc.forbWings && M.secretIsland && !M.secretIsland.visited && hyp(P.x - M.secretIsland.x, P.y - M.secretIsland.y) < M.secretIsland.r + 22) {
    openWizardModal();
    return;
  }
  updateJournalDrops(dt);
  if (G.grace <= 0 && D.aliveCount > 6 && !fx.drone.active && !fx.swap.active) {
    const hpFrac = dragonHpFrac(D);
    if (lcfg.level >= 3 && !fx.eclipseDone && hpFrac <= 0.58) triggerAnomaly('eclipse');
    if (lcfg.level >= 5 && !fx.floodDone && hpFrac <= 0.50) triggerAnomaly('flood');
  }
  if (fx.floodWarn > 0) {
    if ((fx.floodWarn -= dt) <= 0) { fx.floodT = 11; sfx('slam'); shake(9); banner('🌋 MAGMA FLOOD! DASH OR JUMP BETWEEN JUNCTION ISLANDS! (11s)', 2.4); }
  } else if (fx.floodT > 0) {
    const ending = fx.floodT <= dt;
    fx.floodT = Math.max(0, fx.floodT - dt);
    if (!P.dead && P.dashT <= 0 && (P.z || 0) <= 6 && fx.riderT <= 0 && !fx.swap.active && !fx.drone.active && !walkable(M, P.x, P.y, false) && walkable(M, P.x, P.y, true)) {
      const nn = nearestNode(M, P.x, P.y), sx = P.x, sy = P.y; P.x = nodeX(M, nn); P.y = nodeY(M, nn);
      if (P.dashInvul > 0) addText(P.x, P.y - 36, '💨 ISLAND HOP!', '#7cf4ff', 15);
      else { G.floodUnscathed = false; hurtPlayer(Math.round(18 * lcfg.dmgMult)); burst(sx, sy, 6, 18, ['#ff6014', '#ffe066'], 170, 0.5, 3, 200, true); addText(P.x, P.y - 36, '🌋 LAVA SURGE!', '#ff8833', 16); }
    }
    // Discovery #6: Surviving a full Magma Flood unscathed washes up a Bottle in the Magma!
    if (ending && G.floodUnscathed && !P.dead) {
      G.floodUnscathed = false;
      G.journalDrops.push({ kind: 'flood_bottle', x: P.x + 28, y: P.y, z: 14, emoji: '🍾', label: 'BOTTLE IN THE MAGMA', col: '#ffbe66', phase: Math.random() * TAU });
      banner('🍾 FLOOD SURVIVED UNSCATHED! A BOTTLE IN THE MAGMA WASHED ASHORE!', 3.2);
    }
  }
  if (fx.clone) {
    const cl = fx.clone, tx = nodeX(M, cl.to), ty = nodeY(M, cl.to), dx = tx - cl.x, dy = ty - cl.y, dist = hyp(dx, dy), sp = G.stats.moveSpeed * 1.15;
    cl.life -= dt; cl.walk += dt * 13; cl.fireCd -= dt;
    if (dist < sp * dt + 2) {
      cl.x = tx; cl.y = ty; cl.at = cl.to; const nb = M.adj[cl.at];
      if (nb.length) { let best = nb[0], bd = -1; for (const n of nb) { const nd = hyp(nodeX(M, n) - D.x, nodeY(M, n) - D.y) + Math.random() * 40; if (nd > bd) { bd = nd; best = n; } } cl.to = best; }
    } else if (dist > 0.01) { cl.x += (dx / dist) * sp * dt; cl.y += (dy / dist) * sp * dt; }
    const h = D.segs[D.leader];
    if (h && h.alive) {
      cl.aim = Math.atan2(h.y - cl.y, h.x - cl.x);
      if (cl.fireCd <= 0 && hyp(h.x - cl.x, h.y - cl.y) < G.stats.range) {
        cl.fireCd = 0.42;
        if (G.bullets.length < 36) {
          const cbx = cl.x + Math.cos(cl.aim) * 10, cby = cl.y + Math.sin(cl.aim) * 10;
          G.bullets.push({ x: cbx, y: cby, z: 15, px: cbx, py: cby, pz: 15, prev: 0, weight: 1, a: cl.aim, spd: G.stats.bulletSpeed, dmg: G.stats.damage * 0.75 * ((G.asc && G.asc.eternalDom) ? 3 : 1), crit: false, r: 4, left: G.stats.range, pierce: 0, bounce: 0, hit: [] });
        }
      }
    }
    if (cl.life <= 0) { burst(cl.x, cl.y, 14, 18, ['#5ee8ff', '#fff'], 150, 0.5, 2.8, 120, true); fx.clone = null; }
  }
  if (fx.titanT > 0 && !P.dead && !fx.swap.active && !fx.drone.active) {
    for (const c of G.chests.slice()) {
      const dist = hyp(c.x - P.x, c.y - P.y);
      if (!c.locked && dist < c.r + PR * 2.5) { shake(6); openChest(c); }
      else if (c.locked && dist < c.r + PR * 2.8 && G.time >= (c.smashCd || 0)) { c.smashCd = G.time + 0.34; shake(4.5); damageChest(c, 36 + lcfg.level * 10, { label: '🦖' }); }
    }
    if (fx.stompCd <= 0) for (const s of D.segs) {
      if (!s.alive || (s.z || 0) >= 30 || hyp(s.x - P.x, s.y - P.y) >= s.r + PR * 2.4) continue;
      fx.stompCd = 0.28; damageSeg(s, (65 + lcfg.level * 22) * G.stats.dragonDamageMult * ((G.asc && G.asc.eternalDom) ? 3 : 1), { label: '🦖', col: '#ffbe4a' });
      if (D.flight.mode === 'ground') D.kb = Math.min(60, D.kb + 38);
      shake(8); sfx('slam'); addRing(s.x, s.y, 6, 66, 0.3, '255,180,65'); break;
    }
  }
  if (fx.riderT > 0) {
    let mount = D.segs[Math.min(D.segs.length - 1, D.leader + 2)]; if (!mount || !mount.alive) mount = D.segs[D.leader];
    if (mount && mount.alive) {
      P.x = mount.x; P.y = mount.y; P.invul = Math.max(P.invul, 0.2);
      // #7 Vault-Crusher Jaws + chest opening
      for (const c of G.chests.slice()) {
        if (hyp(c.x - D.x, c.y - D.y) < c.r + HEAD_R + 30 || hyp(c.x - P.x, c.y - P.y) < 76) {
          if (c.locked) crushVaultWithDragon(c); else openChest(c);
        }
      }
      // #8 Minion Devour (Heal +2s + Dragonblood Fury)
      for (let i = G.minions.length - 1; i >= 0; i--) {
        const m = G.minions[i];
        if (m && m.alive && (hyp(m.x - D.x, m.y - D.y) < HEAD_R + m.r + 36 || hyp(m.x - P.x, m.y - P.y) < 52)) devourMinion(m);
      }
      // Secret Northern Island landing encounter!
      if (M.secretIsland && !M.secretIsland.visited && hyp(D.x - M.secretIsland.x, D.y - M.secretIsland.y) < M.secretIsland.r + 22) {
        openWizardModal();
        return;
      }
    }
    if (fx.riderT <= dt) { exitExclusiveModes(); banner('🐉 VAULTED OFF THE WYRM!', 1.5); } else fx.riderT -= dt;
  }
  const dr = fx.drone;
  for (let i = dr.strikes.length - 1; i >= 0; i--) if ((dr.strikes[i].life -= dt) <= 0) dr.strikes.splice(i, 1);
  if (dr.active) {
    dr.t -= dt; P.invul = Math.max(P.invul, 0.2);
    if (dr.exitT > 0) { if ((dr.exitT -= dt) <= 0) { dr.active = false; banner('🛰️ ORBITAL UPLINK CLOSED', 1.4); } }
    else if (dr.t <= 0) { if (dr.shots > 0 && D.segs[D.leader] && D.segs[D.leader].alive) fireDroneStrike(D.segs[D.leader].x, D.segs[D.leader].y); dr.active = false; banner('🛰️ ORBITAL UPLINK CLOSED', 1.4); }
  }
  const sw = fx.swap;
  if (sw.active) {
    const tm = tamerStats();
    sw.t -= dt; sw.fireCd = Math.max(0, sw.fireCd - dt); sw.crashCd = Math.max(0, (sw.crashCd || 0) - dt); P.invul = Math.max(P.invul, 0.25);
    const roastR = (HEAD_R + 28) * tm.radMult;
    for (const t0 of sw.totems) if (t0.alive && hyp(D.x - t0.x, D.y - t0.y) < roastR) roastShrine(t0);
    // #7 Vault-Crusher Jaws in Soul-Swap
    for (const c of G.chests.slice()) if (hyp(c.x - D.x, c.y - D.y) < c.r + HEAD_R + 26) { if (c.locked) crushVaultWithDragon(c); else openChest(c); }
    // #8 Minion Devour in Soul-Swap
    for (let i = G.minions.length - 1; i >= 0; i--) { const m = G.minions[i]; if (m && m.alive && hyp(m.x - D.x, m.y - D.y) < HEAD_R + m.r + 32) devourMinion(m); }
    // #2 Self-Crash into open lava gaps, poison orbs, or dragon's own coiled tail!
    if (sw.crashCd <= 0) {
      let crashedNow = false;
      if (M.bridges) for (const b of M.bridges) if (b.open && hyp(D.x - b.cx, D.y - b.cy) < 42) { crashedNow = triggerSwapSelfCrash('LAVA GAP CRASH', 0.10); break; }
      if (!crashedNow) for (let i = G.pickups.length - 1; i >= 0; i--) {
        const pk = G.pickups[i];
        if (pk.id === 'poison_orb' && hyp(D.x - pk.x, D.y - pk.y) < HEAD_R + 20) { G.pickups.splice(i, 1); crashedNow = triggerSwapSelfCrash('VENOM SELF-CRASH', 0.12); break; }
      }
      if (!crashedNow) for (let i = D.leader + 6; i < D.segs.length; i++) {
        const s = D.segs[i];
        if (s.alive && hyp(D.x - s.x, D.y - s.y) < HEAD_R + s.r * 0.82) { crashedNow = triggerSwapSelfCrash('TAIL COLLISION', 0.10); break; }
      }
    }
    if (sw.fireCd <= 0 && sw.totems.some((t0) => t0.alive && hyp(t0.x - D.x, t0.y - D.y) < 220 * tm.radMult)) spawnSwapFireball();
    if (sw.t <= 0 || !sw.totems.some((t0) => t0.alive)) { const g = sw.earned; exitExclusiveModes(); banner(g > 0 ? `🔥 BACK IN BODY! (+${g} MYTHIC SHRINE RELIC${g > 1 ? 'S' : ''}!)` : '🔥 SOUL-SWAP ENDED!', 2.2); }
  }
}

function spawnPickup(x, y, id, force) {
  if (!ITEMS[id] || (!force && G.pickups.length >= 18)) return null;
  let px = x, py = y; if (!walkable(G.M, px, py)) { const nn = nearestNode(G.M, px, py); px = nodeX(G.M, nn); py = nodeY(G.M, nn); }
  const pk = { x: px, y: py, id, born: G.time, phase: Math.random() * TAU, r: 15, hp: id === 'poison_orb' ? 3 : 0, flash: 0 };
  G.pickups.push(pk);
  burst(px, py, 14, 10, [ITEMS[id].col, '#fff6c8'], 95, 0.55, 2.5, -20, true); return pk;
}
function spawnPoisonPickup() {
  const spots = G.chestSpots; if (!spots || !spots.length) return false;
  const hazCount = G.pickups.filter((pk) => ITEMS[pk.id] && ITEMS[pk.id].slot === 'hazard').length;
  if (hazCount >= 3) return false;
  for (let t = 0; t < 24; t++) {
    const s = spots[(Math.random() * spots.length) | 0];
    if (spotFree(s.x, s.y, 180, 55) && !G.pickups.some((pk) => hyp(pk.x - s.x, pk.y - s.y) < 60)) {
      const id = (G.level >= 10 && Math.random() < 0.32) ? 'cursed_chalice' : 'poison_orb';
      const pk = spawnPickup(s.x, s.y, id, true);
      if (pk && id === 'poison_orb' && Math.random() < 0.25) pk.golden = true;
      return true;
    }
  }
  return false;
}
function hitPoisonOrb(pk) {
  pk.hp--; pk.flash = 0.14;
  if (pk.hp > 0) { sfx('hit'); burst(pk.x, pk.y, 14, 6, pk.golden ? ['#ffe46b', '#fff6b8'] : ['#8cff44', '#d8ffa8'], 110, 0.25, 2.4, 180, true); return; }
  const idx = G.pickups.indexOf(pk); if (idx >= 0) G.pickups.splice(idx, 1);
  addCombo('purify', pk.golden ? 120 : 50); trackBounty('purify', 1); sfx('purify');
  addText(pk.x, pk.y - 26, pk.golden ? '✨ GOLDEN VENOM PURIFIED! +120' : '✨ PURIFIED! +50', pk.golden ? '#ffe866' : '#b8ff7a', 16);
  addRing(pk.x, pk.y, 6, 56, 0.34, pk.golden ? '255,225,90' : '140,255,120');
  burst(pk.x, pk.y, 14, 18, pk.golden ? ['#ffe46b', '#fff', '#ffae38'] : ['#8cff44', '#fff', '#d2ff9a'], 155, 0.45, 2.8, 120, true);
  // Discovery #2: Purifying a Golden Poison Orb yields a 0.01% Journal Page!
  if (pk.golden) awardFieldJournal('GOLDEN VENOM PURIFIED', pk.x, pk.y);
}
function placeInitialPickups(rng) {
  const spots = G.chestSpots.slice(), P = G.player;
  for (let i = spots.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0, t = spots[i]; spots[i] = spots[j]; spots[j] = t; }
  const fpSpot = spots.find((s) => { const d = hyp(s.x - P.x, s.y - P.y); return d > 170 && d < 390 && spotFree(s.x, s.y, 160, 55); }) || spots.find((s) => spotFree(s.x, s.y, 140, 55));
  if (fpSpot) spawnPickup(fpSpot.x, fpSpot.y, 'fp_orb', true);
  const sigOrb = signatureOrbForLevel(G.level), pool = unlockedAnomalies(G.level).filter((id) => id !== sigOrb);
  const plan = [sigOrb, ...(pool.length && G.level >= 2 ? [pool[(rng() * pool.length) | 0]] : []), 'potion', 'potion', TACTICAL_IDS[(rng() * TACTICAL_IDS.length) | 0]];
  let idx = 0;
  for (const s of spots) { if (idx >= plan.length) break; if (spotFree(s.x, s.y, 170, 55) && !G.pickups.some((pk) => hyp(pk.x - s.x, pk.y - s.y) < 65)) spawnPickup(s.x, s.y, plan[idx++], true); }
}
function spawnMapPickup() {
  const spots = G.chestSpots; if (!spots.length || G.pickups.filter((pk) => ITEMS[pk.id] && ITEMS[pk.id].slot !== 'key' && ITEMS[pk.id].slot !== 'hazard').length >= 6) return false;
  const hasFp = G.pickups.some((pk) => pk.id === 'fp_orb'), hasAnom = G.pickups.some((pk) => ITEMS[pk.id] && ITEMS[pk.id].slot === 'anomaly'), pool = unlockedAnomalies(G.level);
  for (let t = 0; t < 24; t++) {
    const s = spots[(Math.random() * spots.length) | 0];
    if (spotFree(s.x, s.y, 200, 60)) {
      const r = Math.random();
      const id = (!hasFp && r < 0.24) ? 'fp_orb' : (!hasAnom && pool.length && r < 0.54) ? pool[(Math.random() * pool.length) | 0] : (Math.random() < 0.58 ? 'potion' : TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0]);
      spawnPickup(s.x, s.y, id, true); return true;
    }
  }
  return false;
}
function giveItem(id) {
  const P = G.player, it = ITEMS[id]; if (!P || !it) return false;
  if (id === 'poison_orb') {
    P.poisonT = 7.5; sfx('poison'); shake(4);
    addText(P.x, P.y - 38, '☠️ VENOM BLIGHT! (-30% DMG)', '#88ff44', 17);
    addRing(P.x, P.y, 6, 72, 0.36, '120,255,55');
    burst(P.x, P.y, 14, 18, ['#7cff3a', '#48aa22', '#b8ff8a'], 140, 0.5, 2.8, 120, true);
    banner('☠️ POISONED! -30% DMG & -20% SPD (7.5s) — JUMP OR SHOOT ☠️ ORBS!', 2.3);
    return true;
  }
  if (id === 'cursed_chalice') {
    const drain = Math.floor(P.hp * 0.35);
    P.hp = Math.max(1, P.hp - drain); P.curseFuryT = 10; sfx('fury'); shake(6);
    addText(P.x, P.y - 38, `🩸 CURSED FURY! (-${drain} HP · 2× DMG!)`, '#ff4878', 18);
    addRing(P.x, P.y, 8, 92, 0.42, '255,40,105');
    banner('🩸 CURSED CHALICE! -35% HP → 2× DAMAGE FOR 10s!', 2.4);
    updateHUD(true); return true;
  }
  if (it.slot === 'key') { P.keys[it.keyColor] = (P.keys[it.keyColor] || 0) + 1; addText(P.x, P.y - 36, `🔑 ${it.name.toUpperCase()}`, it.col, 16); sfx('pickup'); renderKeyRing(); return true; }
  if (it.slot === 'view') { toggleFirstPerson(); return true; }
  if (it.slot === 'anomaly') return triggerAnomaly(id);
  if (it.slot === 'potion') {
    if (P.potions >= it.max) { if (P.hp < G.stats.maxHp - 5) { healPlayer(25); addText(P.x, P.y - 34, '+25 HP 🧪', '#6bff95', 15); sfx('potion'); return true; } return false; }
    P.potions++; addText(P.x, P.y - 36, `+1 ${it.emoji} POTION`, '#7cff9f', 15); sfx('pickup'); updateHUD(true); return true;
  }
  if (P.itemId === id) { if (P.itemCount >= it.max) return false; P.itemCount++; } else { P.itemId = id; P.itemCount = 1; }
  addText(P.x, P.y - 36, `${it.emoji} ${it.name.toUpperCase()}`, it.col, 15); sfx('pickup'); updateHUD(true); return true;
}
function updatePickups(dt) {
  const P = G.player, gravCrown = !!(G.asc && G.asc.forbGravityCrown); if (!P || P.dead) return;
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const pk = G.pickups[i], it = ITEMS[pk.id], isHaz = it && it.slot === 'hazard';
    if (pk.flash > 0) pk.flash = Math.max(0, pk.flash - dt);
    const dx = P.x - pk.x, dy = P.y - pk.y, d = hyp(dx, dy);
    if (!isHaz && d > 1) {
      if (gravCrown && d < 900) { const pull = 360 * dt; pk.x += (dx / d) * pull; pk.y += (dy / d) * pull; }
      else if (d < 56) { const pull = (1 - d / 56) * 210 * dt; pk.x += (dx / d) * pull; pk.y += (dy / d) * pull; }
    }
    if (isHaz && ((P.z || 0) > 12 || P.dashT > 0)) continue; // Jump or dash cleanly over Poison/Curse orbs!
    if (d < (isHaz ? 22 : 26) && giveItem(pk.id)) { addRing(pk.x, pk.y, 4, 36, 0.28, isHaz ? '125,255,60' : '120,255,170'); G.pickups.splice(i, 1); }
  }
  for (let i = G.chests.length - 1; i >= 0; i--) {
    const c = G.chests[i]; if (!c.locked || hyp(P.x - c.x, P.y - c.y) >= c.r + PR + 16) continue;
    if (P.keys && (P.keys[c.keyColor] || 0) > 0) unlockMetalChest(c);
    else if (G.time > (c.hintT || 0)) { c.hintT = G.time + 1.5; const kc = KEY_COLORS[c.keyColor] || KEY_COLORS.ruby; addText(c.x, c.y - 26, `🔒 NEED ${kc.name.toUpperCase()} KEY`, kc.col, 15); }
  }
}
function usePotion() {
  const P = G.player, st = G.stats; if (!P || P.dead || G.state !== 'playing') return false;
  if (P.potions <= 0) { addText(P.x, P.y - 34, 'NO POTIONS', '#ffb090', 13); return false; }
  if (P.hp >= st.maxHp - 0.5) { addText(P.x, P.y - 34, 'FULL HP', '#9fffe0', 13); return false; }
  P.potions--; const healAmt = Math.round(45 + st.maxHp * 0.15); healPlayer(healAmt); P.invul = Math.max(P.invul, 0.35);
  sfx('potion'); addText(P.x, P.y - 40, `+${healAmt} HP 🧪`, '#6bff95', 18); addRing(P.x, P.y, 6, 66, 0.36, '100,255,150');
  burst(P.x, P.y, 14, 20, ['#5eff8c', '#c8ffda', '#fff'], 160, 0.55, 3, -30, true); updateHUD(true); return true;
}
function useActiveItem() {
  const P = G.player, D = G.dragon, lcfg = curLvl(); if (!P || P.dead || G.state !== 'playing') return false;
  if (!P.itemId || P.itemCount <= 0) {
    if (G.asc && G.asc.forbBossMorph) {
      if ((G.asc.bossMorphCd || 0) <= 0) {
        G.asc.bossMorphCd = 25;
        triggerAnomaly('rider');
        if (G.fx) G.fx.riderT = Math.max(G.fx.riderT, 8);
        banner('👑 BOSS-SWAP CROWN: GOLDEN DRAGON MORPH (8s · ON-DEMAND FLIGHT)!', 3.0);
        updateHUD(true);
        return true;
      }
      addText(P.x, P.y - 34, `👑 MORPH ${Math.ceil(G.asc.bossMorphCd)}s`, '#ffe48c', 13);
      return false;
    }
    addText(P.x, P.y - 34, 'NO ITEM', '#ffb090', 13); return false;
  }
  const id = P.itemId; if (--P.itemCount <= 0) P.itemId = null;
  if (id === 'bomb') {
    const rad = 185, dmg = (115 + lcfg.level * 35) * G.stats.dragonDamageMult;
    sfx('slam'); shake(10); addRing(P.x, P.y, 10, rad, 0.42, '255,140,40');
    burst(P.x, P.y, 16, 40, ['#ff9a20', '#ffe066', '#ff3a10', '#fff'], 270, 0.75, 3.8, 220, true); addText(P.x, P.y - 44, '💣 MAGMA BOMB!', '#ffb84d', 19);
    for (const s of D.segs) if (s.alive && hyp(s.x - P.x, s.y - P.y) <= rad + s.r) damageSeg(s, dmg, { col: '#ffae50' });
    for (const c of G.chests.slice()) if (hyp(c.x - P.x, c.y - P.y) <= rad + c.r) damageChest(c, dmg * 0.6);
    for (let i = G.fireballs.length - 1; i >= 0; i--) if (hyp(G.fireballs[i].x - P.x, G.fireballs[i].y - P.y) <= rad + 40) G.fireballs.splice(i, 1);
  } else if (id === 'frost_nova') {
    const rad = 260; sfx('frost'); shake(6); addRing(P.x, P.y, 10, rad, 0.48, '125,235,255');
    burst(P.x, P.y, 14, 34, ['#9cf2ff', '#fff', '#3bbcff'], 240, 0.65, 3.4, 80, true); addText(P.x, P.y - 44, '❄️ FROST NOVA!', '#8cf0ff', 19);
    D.slowT = Math.max(D.slowT, 4.5); D.slowAmt = Math.max(D.slowAmt, 0.65);
    for (let i = G.hazards.length - 1; i >= 0; i--) if (hyp(G.hazards[i].x - P.x, G.hazards[i].y - P.y) <= rad) G.hazards.splice(i, 1);
    if (D.flight.mode === 'telegraph' || D.flight.mode === 'dive') { landDragonAt(D, nearestNode(G.M, D.x, D.y), true); D.flight.dur = 1.65; } else D.stunT = Math.max(D.stunT, 1.35);
  } else if (id === 'fury_elixir') {
    P.furyT = 5.5; sfx('fury'); shake(4); addRing(P.x, P.y, 8, 75, 0.38, '255,225,80');
    burst(P.x, P.y, 14, 24, ['#ffe34d', '#fff6b8', '#ff9d1c'], 180, 0.55, 3.2, -30, true); addText(P.x, P.y - 44, '⚡ FURY OVERDRIVE!', '#ffe866', 19);
  }
  updateHUD(true); return true;
}

// ------------------------------------------------------------ dragon motion & flight
function dragonHpFrac(D) {
  let sum = 0;
  for (const s of D.segs) if (s.alive) sum += s.hp;
  return D.totalMax > 0 ? sum / D.totalMax : 0;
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
let _bfsDist = new Float32Array(256), _bfsQ = new Int16Array(256), _bfsKey = '';
function distField(M, srcs) {
  const N = M.N;
  if (_bfsDist.length < N) { _bfsDist = new Float32Array(N + 64); _bfsQ = new Int16Array(N + 64); }
  const key = `${M.seed}|${srcs.length === 1 ? srcs[0][0] + ':' + (srcs[0][1] | 0) : srcs[0][0] + ':' + (srcs[0][1] | 0) + ',' + srcs[1][0] + ':' + (srcs[1][1] | 0)}`;
  if (key === _bfsKey) return _bfsDist;
  _bfsKey = key;
  _bfsDist.fill(1e9, 0, N);
  let head = 0, tail = 0;
  const ordered = srcs.length === 2 && srcs[1][1] < srcs[0][1] ? [srcs[1], srcs[0]] : srcs;
  for (let i = 0; i < ordered.length; i++) {
    const id = ordered[i][0], c = ordered[i][1];
    if (c < _bfsDist[id]) { _bfsDist[id] = c; _bfsQ[tail++] = id; }
  }
  while (head < tail) {
    const b = _bfsQ[head++], nd = _bfsDist[b] + S, nb = M.adj[b];
    for (let i = 0; i < nb.length; i++) {
      const n = nb[i];
      if (nd < _bfsDist[n]) { _bfsDist[n] = nd; _bfsQ[tail++] = n; }
    }
  }
  return _bfsDist;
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
  addRing(lx, ly, 10, 88, 0.45, '255,115,35');
  addRing(lx, ly, 6, 56, 0.32, '255,230,120');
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
  const P = G.player; P.invul = Math.max(P.invul, 0.45); if (P.adrenalineT > 1.5) return;
  P.adrenalineT = 2.4; addText(P.x, P.y - 44, '⚡ CLOSE CALL!', '#7cf4ff', 18); addRing(P.x, P.y, 6, 55, 0.3, '100,235,255'); sfx('closecall');
  trackBounty('dodges', 1); boostAdrenalineChain('CLOSE CALL');
}
function pushFlightTrail(D, minGap) {
  const tip = D.trail[D.trail.length - 1];
  if (D.sHead - D.flight.lastTrailS >= minGap) { D.trail.push({ x: D.x, y: D.y, z: D.z, s: D.sHead }); D.flight.lastTrailS = D.sHead; }
  else { tip.x = D.x; tip.y = D.y; tip.z = D.z; tip.s = D.sHead; }
}
function updateDragonFlight(D, dt, sp) {
  const F = D.flight, P = G.player, M = G.M, cfg = diffCfg(), lcfg = curLvl();
  F.t += dt; F.flapPhase += dt * (F.mode === 'dive' ? 3 : 8.5);
  if ((F.mode === 'soar' || F.mode === 'takeoff' || F.mode === 'ride_fly') && Math.sin(F.flapPhase) > 0.92 && Math.cos(F.flapPhase) > 0) sfx('flap');
  if (F.mode === 'ride_fly') {
    F.wingOpen = lerp(F.wingOpen, 1, Math.min(1, dt * 6));
    const [ix, iy] = inputVector();
    if (hyp(ix, iy) > 0.12) {
      let da = Math.atan2(iy, ix) - F.soarAng;
      while (da > PI) da -= TAU; while (da < -PI) da += TAU;
      F.soarAng += clamp(da, -5.5 * dt, 5.5 * dt);
    }
    const fMult = window.DRAGON_META ? window.DRAGON_META.getJournalMilestones().flightMult : 1;
    const step = Math.max(210, sp * 1.55) * fMult * dt;
    const minY = M.secretIsland ? M.secretIsland.y - 75 : MARGIN - 280;
    D.x = clamp(D.x + Math.cos(F.soarAng) * step, MARGIN - 60, M.W - MARGIN + 60);
    D.y = clamp(D.y + Math.sin(F.soarAng) * step, minY, M.H - MARGIN + 40);
    D.z = lerp(D.z || 0, 62 + Math.sin(F.flapPhase * 0.65) * 8, Math.min(1, dt * 6));
    D.sHead += step; pushFlightTrail(D, 14);
    D.dir = { x: Math.cos(F.soarAng), y: Math.sin(F.soarAng) };
    return;
  }
  if (F.mode === 'takeoff') {
    const p = clamp(F.t / F.dur, 0, 1), step = sp * 0.55 * dt;
    F.wingOpen = lerp(F.wingOpen, 1, Math.min(1, dt * 6));
    D.x += Math.cos(F.soarAng) * step; D.y += Math.sin(F.soarAng) * step; D.z = lerp(0, 92, p * p * (3 - 2 * p));
    D.sHead += Math.max(0.2, step); pushFlightTrail(D, 14);
    if (Math.random() < dt * 22) burst(D.x, D.y, D.z, 1, ['#ff9a2a', '#ffe066'], 70, 0.4, 2.5, -50, true);
    if (F.t >= F.dur) { F.mode = 'soar'; F.t = 0; F.dur = F.dur < 0.8 ? 1.15 : (G.difficulty === 'hard' ? 2 : 2.45); F.scorchT = 0.5; }
  } else if (F.mode === 'soar') {
    F.wingOpen = lerp(F.wingOpen, 1, Math.min(1, dt * 6));
    let da = Math.atan2(P.y - D.y, P.x - D.x) + Math.sin(F.t * 2.1) * 0.45 - F.soarAng;
    while (da > PI) da -= TAU; while (da < -PI) da += TAU;
    F.soarAng += clamp(da, -2.5 * dt, 2.5 * dt);
    const step = sp * 1.68 * dt;
    D.x = clamp(D.x + Math.cos(F.soarAng) * step, MARGIN + 20, M.W - MARGIN - 20);
    D.y = clamp(D.y + Math.sin(F.soarAng) * step, MARGIN + 20, M.H - MARGIN - 20);
    D.z = 94 + Math.sin(F.flapPhase * 0.65) * 10; D.sHead += step; pushFlightTrail(D, 14);
    D.dir = { x: Math.cos(F.soarAng), y: Math.sin(F.soarAng) };
    if ((dragonHpFrac(D) <= 0.35 || lcfg.scorchAlways || G.difficulty === 'hard') && (F.scorchT -= dt) <= 0 && walkable(M, D.x, D.y)) {
      F.scorchT = 0.62; G.hazards.push({ x: D.x, y: D.y, r: 34, warn: 0.7, life: 3.6, maxLife: 3.6 });
      burst(D.x, D.y, D.z - 10, 6, ['#ff8020', '#ffe066'], 70, 0.5, 2.8, 220, true);
    }
    if (F.t >= F.dur || (F.t > 1.15 && hyp(P.x - D.x, P.y - D.y) < 155)) {
      const tn = nearestNode(M, P.x, P.y); F.targetNode = tn; F.tx = nodeX(M, tn); F.ty = nodeY(M, tn);
      F.mode = 'telegraph'; F.t = 0; F.dur = Math.max(0.82, cfg.telegraphDur - (lcfg.level - 1) * 0.05); sfx('warn'); banner('⚠ DIVE INCOMING — DASH!', 1.1);
    }
  } else if (F.mode === 'telegraph') {
    F.wingOpen = lerp(F.wingOpen, 1.1, Math.min(1, dt * 6));
    const p = clamp(F.t / F.dur, 0, 1), oa = F.soarAng + F.t * 3.8, gx = F.tx + Math.cos(oa) * lerp(55, 10, p), gy = F.ty + Math.sin(oa) * lerp(55, 10, p);
    D.sHead += Math.max(0.4, hyp(gx - D.x, gy - D.y)); D.x = gx; D.y = gy; D.z = lerp(96, 122, p); pushFlightTrail(D, 12);
    D.dir = { x: Math.cos(oa + PI / 2), y: Math.sin(oa + PI / 2) };
    if (F.t >= F.dur) { F.mode = 'dive'; F.t = 0; F.dur = 0.34; F.startX = D.x; F.startY = D.y; F.startZ = D.z; }
  } else if (F.mode === 'dive') {
    const p = clamp(F.t / F.dur, 0, 1), e = p * p, nx = lerp(F.startX, F.tx, e), ny = lerp(F.startY, F.ty, e);
    F.wingOpen = lerp(F.wingOpen, 0.25, Math.min(1, dt * 12));
    D.sHead += Math.max(0.8, hyp(nx - D.x, ny - D.y)); D.x = nx; D.y = ny; D.z = lerp(F.startZ, 0, e); pushFlightTrail(D, 12);
    if (Math.random() < 0.7) burst(D.x, D.y, D.z + 8, 2, ['#ff6010', '#ffe066'], 90, 0.3, 3, -20, true);
    if (F.t >= F.dur) landDragonAt(D, F.targetNode, false);
  } else if (F.mode === 'recover') {
    F.wingOpen = lerp(F.wingOpen, 0, Math.min(1, dt * 6)); D.z = 0;
    if (F.t >= F.dur) { F.mode = 'ground'; F.t = 0; }
  }
}

function promoteHead(D) {
  let j = -1; for (let i = D.leader + 1; i < D.segs.length; i++) if (D.segs[i].alive) { j = i; break; }
  if (j < 0) return;
  const sg = D.segs[j], airborne = D.flight && D.flight.mode !== 'ground' && D.flight.mode !== 'recover';
  if (D.enrage <= 3) { const b = Math.round(120 * curLvl().hpMult); sg.max = Math.max(sg.max, b); sg.hp = Math.max(sg.hp, b); }
  sg.r = HEAD_R; sg.dr = HEAD_R + 4; D.enrage++; D.roarT = 1.2;
  if (airborne) { D.leader = j; D.x = sg.x; D.y = sg.y; D.z = sg.z || 0; landDragonAt(D, nearestNode(G.M, sg.x, sg.y), true); return; }
  const ns = D.sHead - (j - D.leader) * D.spacing, t = D.trail;
  while (t.length >= 2 && t[t.length - 2].s >= ns) t.pop();
  D.leader = j; D.stunT = 0.85; D.sHead = ns;
  const tip = t[t.length - 1], a = t.length >= 2 ? t[t.length - 2] : null;
  tip.x = sg.x; tip.y = sg.y; tip.z = sg.z || 0; tip.s = ns;
  if (a) { const l = hyp(tip.x - a.x, tip.y - a.y); if (l > 0.01) D.dir = { x: Math.round((tip.x - a.x) / l), y: Math.round((tip.y - a.y) / l) }; }
  resyncDriver(D); banner('🔥 The dragon is enraged!', 1.6); shake(7); sfx('roar');
}

function dragonSpeed(D) {
  const cfg = diffCfg(), lcfg = curLvl(), hpFrac = dragonHpFrac(D);
  const fMult = hpFrac <= 0.35 ? 1.15 : (hpFrac <= lcfg.flightUnlock ? 1.07 : 1);
  let v = Math.min(DRAGON_MAX_SPEED * cfg.speedMult * lcfg.speedMult, DRAGON_BASE_SPEED * cfg.speedMult * lcfg.speedMult * fMult * (1 + Math.min(0.55, G.time * 0.0026)) * (1 + 0.045 * D.enrage));
  if (G.player && D.flight && D.flight.mode === 'ground') { const dp = hyp(G.player.x - D.x, G.player.y - D.y); if (dp > 340) v *= 1 + clamp((dp - 340) / 360, 0, 1) * 0.58; }
  if (G.gambleStreak > 0) v *= 1 + 0.25 * Math.min(3, G.gambleStreak);
  if (G.dailyMutator && G.dailyMutator.id === 'glass_frenzy') v *= 1.35;
  if (G.asc && G.asc.chronoStrike && G.combo && G.combo.count >= 15) v *= 0.85;
  return D.slowT > 0 ? v * (1 - D.slowAmt) : v;
}

function spawnDragonFireball(D) {
  const P = G.player, cfg = diffCfg(), lcfg = curLvl(), h = D.segs[D.leader]; if (!h || !h.alive) return;
  const baseA = Math.atan2(P.y - h.y, P.x - h.x), count = (dragonHpFrac(D) <= 0.35 ? lcfg.frenzyFireballs : lcfg.fireballCount) + (G.gambleStreak > 0 ? 1 : 0);
  const spd = cfg.fireballSpd * Math.min(1.3, 1 + (lcfg.level - 1) * 0.07), dmg = Math.round(cfg.fireballDmg * lcfg.dmgMult);
  for (let k = 0; k < count; k++) {
    const a = baseA + (k - (count - 1) / 2) * 0.22;
    G.fireballs.push({ x: h.x + Math.cos(a) * 26, y: h.y + Math.sin(a) * 26, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 10, life: 2.9, dmg, trail: [] });
  }
  sfx('fireball'); shake(3); burst(h.x, h.y, 18, 12, ['#ff9a20', '#ffe066', '#ff3a10'], 160, 0.4, 3, -20, true);
}

function updateDragon(dt) {
  const D = G.dragon, F = D.flight, cfg = diffCfg(), lcfg = curLvl(), P = G.player, asc = G.asc;
  D.slowT = Math.max(0, D.slowT - dt); D.stunT = Math.max(0, D.stunT - dt); D.roarT = Math.max(0, D.roarT - dt);
  const sp = D.speedNow = dragonSpeed(D), hpFrac = dragonHpFrac(D);
  if (G.grace <= 0) {
    if (!F.unlocked && hpFrac <= lcfg.flightUnlock) { F.unlocked = true; F.cd = 0; }
    if (!F.frenzyAnnounced && hpFrac <= 0.35 && D.aliveCount > 2) { F.frenzyAnnounced = true; banner('🔥 FRENZY PHASE — SCORCHING SKIES!', 2.2); sfx('roar'); shake(8); }
  }
  if (F.mode === 'ride_fly') {
    updateDragonFlight(D, dt, sp);
  } else if (G.grace <= 0 && D.stunT <= 0) {
    if (F.mode !== 'ground') updateDragonFlight(D, dt, sp);
    else {
      F.wingOpen = lerp(F.wingOpen, 0, Math.min(1, dt * 6));
      const dpNow = hyp(P.x - D.x, P.y - D.y);
      if (dpNow > 440) G.farTimer += dt; else if (dpNow < 280) G.farTimer = Math.max(0, G.farTimer - dt * 1.5);
      if (G.farTimer >= 18 && D.aliveCount > 3 && dpNow > 120) { G.farTimer = 0; F.unlocked = true; F.cd = 0; if (startDragonFlight(D)) banner('🪽 DRAGON SCENTS YOUR GREED!', 2.2); }
      else if (F.unlocked && (F.cd -= dt) <= 0 && D.aliveCount > 3 && dpNow > 95) startDragonFlight(D);
      if (F.mode === 'ground') {
        if (D.kb > 0) { const r = Math.min(D.kb, sp * dt * 0.7); retractDragon(D, r); D.kb -= r; }
        advanceDragon(D, sp * dt);
        D.fireballCd -= dt;
        if (D.chargeT > 0) {
          D.chargeT -= dt;
          if (Math.random() < dt * 20) burst(D.x, D.y, 18, 1, ['#ffe066', '#ff6010'], 60, 0.25, 2.5, -20, true);
          if (D.chargeT <= 0) { spawnDragonFireball(D); const b = cfg.fireballCd * lcfg.fireballCdMult; D.fireballCd = hpFrac <= 0.35 ? b * 0.72 : b; }
        } else if (D.fireballCd <= 0) {
          if (dpNow > 95 && dpNow < 420) { D.chargeT = 0.5; D.roarT = 0.5; tone(220, 0.35, 'sawtooth', 0.04, 420); } else D.fireballCd = 0.9;
        }
      }
    }
  }
  if (D.kb > 0 && (G.grace > 0 || D.stunT > 0 || F.mode !== 'ground')) D.kb = 0;
  D.kb = Math.min(D.kb, 60); updateSegPositions(D, dt);
  if (D.trail.length > 560) { const keep = D.sHead - ((D.segCount || SEGMENTS) + 3) * D.spacing - 650; let n = 0; while (n < D.trail.length - 2 && D.trail[n + 1].s < keep) n++; if (n > 0) D.trail.splice(0, n); }
  let da = Math.atan2(SKY * D.dir.y, D.dir.x + SKX * D.dir.y) - D.ang; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
  D.ang += da * Math.min(1, dt * 10);
  for (let si = 0; si < D.segs.length; si++) {
    const sg = D.segs[si]; if (!sg.alive) continue;
    sg.flash = Math.max(0, sg.flash - dt); sg.orbCd = Math.max(0, sg.orbCd - dt);
    if ((si & 1) === 0 && sg.hp < sg.max * 0.45 && Math.random() < dt * 2.2) addPart({ x: sg.x + rnd(-6, 6), y: sg.y + rnd(-4, 4), z: (sg.z || 0) + 16, vx: rnd(-8, 8), vy: rnd(-6, 6), vz: rnd(24, 52), life: 0.42, max: 0.42, col: '#2a1610', size: 3.2, grav: -20, glow: false });
    if (sg.burnT > 0) {
      if (!(asc && asc.infIgnite)) sg.burnT -= dt;
      if (asc && asc.supernova) {
        sg.burnDps = Math.min(sg.burnDps * (1 + dt), sg.max * 0.25 + G.stats.burnDps * 12);
        for (const adj of [D.segs[si - 1], D.segs[si + 1]]) if (adj && adj.alive && adj.burnT <= 0) { adj.burnT = 2.5; adj.burnDps = sg.burnDps * 0.8; }
      } else if (asc && asc.infIgnite) sg.burnDps = Math.min(sg.burnDps * (1 + dt * 0.1), sg.max * 0.25 + G.stats.burnDps * 20);
      const dmg = sg.burnDps * dt * G.stats.dragonDamageMult * (asc && asc.mult > 1 ? asc.mult : 1); sg.burnAcc += dmg;
      if ((si % 3) === 0 && Math.random() < dt * 4.5) addPart({ x: sg.x, y: sg.y, z: (sg.z || 0) + 14 + Math.random() * 10, vx: rnd(-10, 10), vy: rnd(-8, 8), vz: rnd(40, 90), life: 0.36, max: 0.36, col: Math.random() < 0.5 ? '#ffb020' : '#ff5a10', size: 2.6, grav: -60, glow: true });
      if (sg.burnAcc >= Math.max(1, sg.max * 0.06) || sg.burnT <= 0) { const a = sg.burnAcc; sg.burnAcc = 0; if (a > 0.01) addText(sg.x, sg.y - 6, fmtNum(Math.max(1, a)), '#ff9a30', 11); }
      sg.hp -= dmg; G.dmgDealt += dmg; if (sg.hp <= 0 && sg.alive) killSeg(sg);
    }
  }
}

function updateFireballsAndHazards(dt) {
  const P = G.player, D = G.dragon, cfg = diffCfg(), lcfg = curLvl(), asc = G.asc, frozen = asc && asc.fracT > 0;
  for (let i = G.fireballs.length - 1; i >= 0; i--) {
    const f = G.fireballs[i]; f.life -= dt;
    if (f.friendly || !frozen) {
      if (f.homing && D) {
        const h = D.segs[D.leader];
        if (h && h.alive) { const ang = Math.atan2(h.y - f.y, h.x - f.x), sp = hyp(f.vx, f.vy) || 440; f.vx = lerp(f.vx, Math.cos(ang) * sp, dt * 8); f.vy = lerp(f.vy, Math.sin(ang) * sp, dt * 8); }
      }
      f.x += f.vx * dt; f.y += f.vy * dt;
    }
    // Pocket Rift Gun: enemy fireballs entering Portal A exit Portal B at 15x homing boss damage!
    if (!f.friendly && G.portals && (f.x - G.portals.ax) ** 2 + (f.y - G.portals.ay) ** 2 < 36 * 36) {
      f.x = G.portals.bx; f.y = G.portals.by; f.friendly = true; f.homing = true; f.life = 2.6;
      const h = D && D.segs[D.leader];
      const ang = h && h.alive ? Math.atan2(h.y - f.y, h.x - f.x) : Math.atan2(-f.vy, -f.vx);
      const sp = Math.max(460, hyp(f.vx, f.vy) * 1.4);
      f.vx = Math.cos(ang) * sp; f.vy = Math.sin(ang) * sp;
      f.bossDmg = G.stats.damage * ascPowerMult() * 15 * G.stats.dragonDamageMult;
      addRing(G.portals.bx, G.portals.by, 8, 56, 0.3, '190,115,255');
      addText(G.portals.bx, G.portals.by - 20, '🕳️ RIFT 15×!', '#d89eff', 17);
      sfx('fp');
    }
    // Gravity Crown: radially orbits/deflects incoming enemy fireballs away from player!
    if (!f.friendly && asc && asc.forbGravityCrown && P && !P.dead) {
      const dx = f.x - P.x, dy = f.y - P.y, d2 = dx * dx + dy * dy;
      if (d2 < 115 * 115 && d2 > 1) {
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, sp = Math.max(320, hyp(f.vx, f.vy));
        f.vx = nx * sp; f.vy = ny * sp;
        f.x = P.x + nx * 118; f.y = P.y + ny * 118;
        addRing(f.x, f.y, 4, 28, 0.2, '180,140,255', true);
      }
    }
    f.trail.push(f.x, f.y); if (f.trail.length > 16) f.trail.splice(0, 2);
    if (Math.random() < dt * 16) burst(f.x, f.y, 16, 1, f.friendly ? ['#7cf4ff', '#ffe066'] : ['#ffaa20', '#ff4010'], 35, 0.24, 2.4, -20, true);
    if (f.friendly) {
      let hit = false;
      if (f.bossDmg && D) for (const s of D.segs) if (s.alive && (f.x - s.x) ** 2 + (f.y - s.y) ** 2 < (f.r + s.r) ** 2) { damageSeg(s, f.bossDmg, { label: '🛡️', col: '#7cf4ff' }); hit = true; break; }
      if (!hit && G.fx && G.fx.swap && G.fx.swap.active) for (const tm of G.fx.swap.totems) if (tm.alive && (f.x - tm.x) ** 2 + (f.y - tm.y) ** 2 < (f.r + 24) ** 2) { roastShrine(tm); hit = true; break; }
      if (!hit) for (let mi = G.minions.length - 1; mi >= 0; mi--) { const m = G.minions[mi]; if (m && m.alive && (f.x - m.x) ** 2 + (f.y - m.y) ** 2 < (f.r + m.r + 8) ** 2) { devourMinion(m); hit = true; break; } }
      if (!hit) for (let ci = G.chests.length - 1; ci >= 0; ci--) { const c = G.chests[ci]; if ((f.x - c.x) ** 2 + (f.y - c.y) ** 2 < (f.r + c.r) ** 2) { if (c.locked) crushVaultWithDragon(c); else openChest(c); hit = true; break; } }
      if (hit) { G.fireballs.splice(i, 1); continue; }
    } else if (!P.dead && (f.x - P.x) ** 2 + (f.y - P.y) ** 2 < (f.r + PR + (asc && asc.reflect && P.dashInvul > 0 ? 18 : 0)) ** 2) {
      if (P.dashInvul > 0 && asc && asc.reflect) {
        f.friendly = true; f.homing = true; f.life = 2.4; f.vx = -f.vx * 1.5; f.vy = -f.vy * 1.5;
        f.bossDmg = G.stats.damage * ascPowerMult() * 10 * G.stats.dragonDamageMult;
        triggerCloseCall(); addCombo('dodge', 65); addText(P.x, P.y - 34, '🛡️ REFLECT 10×!', '#8cf5ff', 17);
      } else if (P.dashInvul > 0 || (P.z || 0) > 12) { triggerCloseCall(); addCombo('dodge', 45); }
      else { hurtPlayer(f.dmg, f); burst(f.x, f.y, 14, 12, ['#ff9a20', '#ff3a10', '#ffe066'], 160, 0.42, 3, 220, true); G.fireballs.splice(i, 1); continue; }
    }
    if (f.life <= 0 || f.x < -80 || f.y < -360 || f.x > G.M.W + 80 || f.y > G.M.H + 80) G.fireballs.splice(i, 1);
  }
  const hazDmg = Math.round(cfg.hazardDmg * lcfg.dmgMult);
  P.nearLava = false;
  for (let i = G.hazards.length - 1; i >= 0; i--) {
    const h = G.hazards[i];
    if (h.warn > 0) { if ((h.warn -= dt) <= 0) { addRing(h.x, h.y, 4, h.r + 8, 0.28, '255,110,25', true); burst(h.x, h.y, 6, 8, ['#ff7018', '#ffe066'], 110, 0.36, 2.6, -40, true); } continue; }
    h.life -= dt;
    const d2 = (h.x - P.x) ** 2 + (h.y - P.y) ** 2;
    if (d2 < (h.r + 95) ** 2) P.nearLava = true;
    if (Math.random() < dt * 6) addPart({ x: h.x + rnd(-h.r * 0.6, h.r * 0.6), y: h.y + rnd(-h.r * 0.6, h.r * 0.6), z: 4, vx: rnd(-8, 8), vy: rnd(-6, 6), vz: rnd(38, 80), life: 0.35, max: 0.35, col: Math.random() < 0.5 ? '#ffaa20' : '#ff4210', size: 2.6, grav: -40, glow: true });
    if (!P.dead && P.dashInvul <= 0 && (P.z || 0) <= 10 && d2 < (h.r + PR - 4) ** 2) hurtPlayer(hazDmg, h);
    if (h.life <= 0) G.hazards.splice(i, 1);
  }
}

const SYNERGIES = [
  { id: 'storm', name: '⚡ STORM RAILGUN', test: (s) => s.multishot >= 2 && s.chainLightning >= 1, col: '#80f4ff' },
  { id: 'hellfire', name: '🌋 HELLFIRE CATACLYSM', test: (s) => s.explosiveRadius > 0 && s.burnDps > 0, col: '#ff8a38' },
  { id: 'rail', name: '🎯 QUANTUM RAIL-SEEKER', test: (s) => s.pierce >= 1 && s.homing > 0, col: '#ffe066' },
  { id: 'vanguard', name: '🧛 IMMORTAL VANGUARD', test: (s) => s.lifestealPct > 0 && s.shieldMax > 0, col: '#d59bff' },
  { id: 'shatter_ice', name: '❄️ SHATTER-ICE NOVA', test: (s) => s.slowPct > 0 && s.explosiveRadius > 0, col: '#9ef5ff' },
  { id: 'plasma_blades', name: '🔥 PLASMA SAWBLADES', test: (s) => s.orbitals >= 2 && s.burnDps > 0, col: '#ffae42' },
  { id: 'rico_tempest', name: '⚡ RICOCHET TEMPEST', test: (s) => s.bounces >= 1 && s.chainLightning >= 1, col: '#6cf4ff' },
  { id: 'phantom_exec', name: '💀 PHANTOM EXECUTIONER', test: (s) => s.executeThreshold > 0 && s.critChance >= 0.25, col: '#ff7098' },
  { id: 'vel_barrage', name: '💨 VELOCITY BARRAGE', test: (s) => s.moveSpeed >= 210 && s.fireRate >= 5, col: '#8cffb8' },
  { id: 'bastion', name: '🛡️ BASTION REFLECTOR', test: (s) => s.armor >= 0.15 && s.shieldMax >= 35, col: '#80c8ff' },
  { id: 'kinetic', name: '🌀 KINETIC PINBALL', test: (s) => s.knockback > 0 && s.bounces >= 1, col: '#d89eff' },
  { id: 'hyper_vault', name: '👑 HYPER-VAULT BREAKER', test: (s) => s.chestDamageMult >= 1.5 && s.dragonDamageMult >= 1.2, col: '#ffe46b' },
];
function checkSynergies() {
  if (!G.synergies) G.synergies = {};
  for (const syn of SYNERGIES) if (!G.synergies[syn.id] && syn.test(G.stats)) {
    G.synergies[syn.id] = true; banner(`✨ EVOLUTION UNLOCKED: ${syn.name}!`, 2.5);
    if (G.player) addRing(G.player.x, G.player.y, 10, 120, 0.45, '255,220,90'); sfx('unlock');
  }
}
function styleRank(cnt) {
  if (G.asc && G.asc.godFlow && cnt >= 45) return { r: 'GOD', col: '#fff27a', flow: 1.35, rof: 1.5, dmg: 2 };
  return cnt >= 32 ? { r: 'SSS', col: '#e68aff', flow: 1.18 } : cnt >= 22 ? { r: 'SS', col: '#ff5268', flow: 1.12 } : cnt >= 15 ? { r: 'S', col: '#ff9832', flow: 1.06 }
    : cnt >= 10 ? { r: 'A', col: '#ffd84a', flow: 1 } : cnt >= 6 ? { r: 'B', col: '#6bff95', flow: 1 } : cnt >= 3 ? { r: 'C', col: '#6cd8ff', flow: 1 } : { r: 'D', col: '#b8c8d8', flow: 1 };
}
function ascPowerMult() {
  const a = G.asc, P = G.player; if (!a) return 1;
  let m = (a.mult || 1) * (a.levelMult || 1) * (a.vaultBonus || 1);
  if (a.resonance > 0) { let tot = 0; for (const k in G.picks) tot += G.picks[k] | 0; m *= 1 + tot * a.resonance; }
  if (a.crimsonStack > 0) m *= 1 + a.crimsonStack;
  if (P && P.moving && a.afterburner > 0) m *= 1 + a.afterburner;
  if (a.fracT > 0) m *= 3;
  if (a.voidPhaseT > 0 && P && (P.z || 0) > 4) m *= 2;
  if (P && P.poisonT > 0) m *= 0.7;
  if (P && P.curseFuryT > 0) m *= 2;
  if (P && P.dragonBlood > 0) m *= 1 + P.dragonBlood * 0.15;
  if (G.combo) { const rk = styleRank(G.combo.count); if (rk.dmg) m *= rk.dmg; }
  return m;
}
function pickWeakpoint() {
  const D = G.dragon; if (!D || !G.asc || !G.asc.weakpoint) return;
  const alive = D.segs.filter((s) => s.alive && s.i !== G.asc.weakSeg);
  G.asc.weakSeg = alive.length ? alive[(Math.random() * alive.length) | 0].i : D.leader;
}
function healPlayer(a) {
  const P = G.player, st = G.stats, over = Math.max(0, P.hp + a - st.maxHp);
  P.hp = Math.min(st.maxHp, P.hp + a);
  if (over > 0 && st.lifestealPct > 0 && st.shieldMax > 0) P.shield = Math.min(st.shieldMax, P.shield + over * 0.65);
  if (over > 0 && G.asc && G.asc.crimsonOvl) G.asc.crimsonStack = Math.min(3, (G.asc.crimsonStack || 0) + 0.03);
}
let _lastThermT = -1, _lastAnnihT = -1, _lastChainT = -1, _lastExplT = -1;
function damageSeg(sg, amt, o) {
  if (G.darkSide && G.darkSide.active) return;
  if (!sg.alive || amt <= 0) return 0; o = o || {};
  const asc = G.asc, D = G.dragon;
  if (asc && !o.direct) {
    const w = o.w || 1, wi = Math.max(1, Math.round(w));
    if (asc.pctHp > 0) amt += sg.max * asc.pctHp * w;
    if (asc.permafrost && D && D.slowT > 0) amt *= 2.2;
    if (asc.weakpoint) {
      if (asc.weakSeg < 0 || !D.segs[asc.weakSeg] || !D.segs[asc.weakSeg].alive) pickWeakpoint();
      if (sg.i === asc.weakSeg) { amt *= 6; o.label = '🎯6×'; o.col = '#ffe866'; pickWeakpoint(); }
    }
    const prevH = sg.hits || 0; sg.hits = prevH + wi;
    if (asc.thermal && Math.floor(sg.hits / 5) > Math.floor(prevH / 5)) {
      amt *= 2.2;
      if (G.time - _lastThermT > 0.04) {
        _lastThermT = G.time; addRing(sg.x, sg.y, 8, 95, 0.3, '255,110,25', true);
        for (let i = 0; i < D.segs.length; i++) { const s2 = D.segs[i]; if (s2.alive && s2 !== sg && (s2.x - sg.x) ** 2 + (s2.y - sg.y) ** 2 < 105 * 105) damageSeg(s2, amt * 1.4, { col: '#ff8a28', direct: true, quiet: true }); }
      }
    }
    const prevA = asc.hitCount || 0; asc.hitCount = prevA + wi;
    if (asc.annihilation && Math.floor(asc.hitCount / 15) > Math.floor(prevA / 15) && D && G.time - _lastAnnihT > 0.07) {
      _lastAnnihT = G.time; addRing(D.x, D.y, 16, 200, 0.45, '255,235,120', true); sfx('laser');
      for (let i = 0; i < D.segs.length; i++) { const s2 = D.segs[i]; if (s2.alive && s2 !== sg) damageSeg(s2, s2.hp * 0.08, { col: '#ffe878', direct: true, quiet: true, noSteal: true }); }
      addText(sg.x, sg.y - 32, '🌌 ANNIHILATION -8%!', '#ffe878', 19);
    }
    // Reality Sever: every 20 hits severs back 40% of alive scales & rains 3 free chests!
    if (asc.forbRealitySever && D) {
      const prevS = asc.severCount || 0; asc.severCount = prevS + wi;
      if (Math.floor(asc.severCount / 20) > Math.floor(prevS / 20) && D.aliveCount > 8) {
        let toCut = Math.max(2, Math.floor(D.aliveCount * 0.4)), cutX = sg.x, cutY = sg.y;
        for (let i = D.segs.length - 1; i > D.leader && toCut > 0; i--) {
          const s2 = D.segs[i];
          if (s2 && s2.alive && s2 !== sg) {
            s2.alive = false; s2.hp = 0; D.aliveCount--; G.kills++; toCut--;
            cutX = s2.x; cutY = s2.y;
          }
        }
        addRing(cutX, cutY, 12, 160, 0.48, '230,130,255');
        burst(cutX, cutY, 16, 24, ['#e68aff', '#ffe866', '#fff'], 220, 0.65, 3.4, 240, true);
        addText(cutX, cutY - 34, '⚡ REALITY SEVERED! +3 CHESTS!', '#f3b8ff', 20);
        sfx('laser'); shake(9);
        const kc = KEY_COLOR_IDS[(Math.random() * KEY_COLOR_IDS.length) | 0];
        const offsets = [[-36, 0, null], [36, 0, null], [0, 34, kc]];
        for (const [ox, oy, col] of offsets) {
          const nx = clamp(cutX + ox, MARGIN + T, G.M.W - MARGIN - T), ny = clamp(cutY + oy, MARGIN + T, G.M.H - MARGIN - T);
          const nn = nearestNode(G.M, nx, ny);
          const cx = walkable(G.M, nx, ny, true) ? nx : nodeX(G.M, nn), cy = walkable(G.M, nx, ny, true) ? ny : nodeY(G.M, nn);
          G.chests.push(makeChest(cx, cy, col));
        }
      }
    }
  }
  const dealt = Math.min(sg.hp, amt); sg.hp -= amt; if (!o.quiet) sg.flash = 0.11; G.dmgDealt += dealt;
  if (G.stats.lifestealPct > 0 && !o.noSteal) healPlayer(dealt * G.stats.lifestealPct);
  if (!o.quiet) addText(sg.x + rnd(-6, 6), sg.y - 8 - (sg.z || 0) * 0.5, (o.label ? o.label + ' ' : '') + fmtNum(Math.max(1, amt)) + (o.crit ? '!' : ''), o.crit ? '#ffe033' : (o.col || '#fff'), o.crit ? 19 : 13);
  if (sg.hp <= 0) killSeg(sg); return dealt;
}
function killSeg(sg) {
  if (!sg.alive) return; sg.alive = false; sg.hp = 0;
  const D = G.dragon, isH = sg.i === D.leader; D.aliveCount--; G.kills++; G.segDropCounter++;
  trackBounty('kills', 1);
  // Discovery #4: Shattering the exact Heart Segment in First-Person awards a 0.01% Journal Page!
  if (G.fp && G.fp.active && sg.i === Math.floor((D.segCount || SEGMENTS) / 2)) {
    awardFieldJournal('FIRST-PERSON HEART SHATTER', sg.x, sg.y);
  }
  addCombo('kill', isH ? 120 : 45); if (isH) triggerHitStop(0.045);
  burst(sg.x, sg.y, (sg.z || 0) + 14, isH ? 40 : 18, sg.col ? ['#ffc21a', '#ffe066', '#d98a00', '#e0301e'] : ['#e0301e', '#ff6a3a', '#a01a10', '#ffc21a'], 210, 0.85, 3.6, 360, true);
  shake(isH ? 8.5 : 2.5); sfx('kill'); addRing(sg.x, sg.y, 4, isH ? 60 : 36, 0.28, '255,170,60');
  if (G.asc && G.asc.extinction && D.aliveCount > 0) {
    for (const ni of [sg.i - 1, sg.i + 1]) { const nb = D.segs[ni]; if (nb && nb.alive) damageSeg(nb, sg.max * 0.5, { col: '#d48cff', direct: true, quiet: true }); }
  }
  if (D.aliveCount > 0 && G.segDropCounter >= 5) { G.segDropCounter = 0; spawnPickup(sg.x, sg.y, Math.random() < 0.62 ? 'potion' : TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0]); }
  if (D.aliveCount <= 0) { winGame(); return; }
  if (isH) promoteHead(D);
}
function canDamageChest(c) { return !c.locked || (G.fx && G.fx.titanT > 0); }
function damageChest(c, amt, o) {
  o = o || {};
  if (c.locked) {
    const kc = KEY_COLORS[c.keyColor] || KEY_COLORS.ruby;
    if (!(G.fx && G.fx.titanT > 0)) {
      c.flash = 0.14; sfx('clang'); burst(c.x, c.y, 18, 6, ['#e8f2ff', '#fff', kc.col], 145, 0.3, 2.2, 260, true);
      if (G.time > (c.hintT || 0)) { c.hintT = G.time + 1.2; addText(c.x, c.y - 24, `🔒 NEED ${kc.name.toUpperCase()} KEY`, kc.col, 15); }
      return;
    }
    const hvMult = G.synergies && G.synergies.hyper_vault ? 1.35 : 1;
    const d = amt * G.stats.chestDamageMult * 0.42 * hvMult; c.hp -= d; c.flash = 0.14; sfx('clang');
    addText(c.x + rnd(-6, 6), c.y - 20, (o.label || '') + fmtNum(Math.max(1, d)) + (o.crit ? '!' : ''), o.crit ? '#ffe033' : kc.hi, o.crit ? 17 : 13);
    burst(c.x, c.y, 18, 7, ['#e8f2ff', '#ffbe4a', kc.col], 150, 0.34, 2.4, 280, true);
    if (c.hp <= 0) breakMetalChest(c); return;
  }
  const d = amt * G.stats.chestDamageMult; c.hp -= d; c.flash = 0.12;
  addText(c.x + rnd(-6, 6), c.y - 18, fmtNum(Math.max(1, d)) + (o.crit ? '!' : ''), o.crit ? '#ffe033' : '#ffd9a0', o.crit ? 18 : 13);
  burst(c.x, c.y, 16, 5, ['#b3742d', '#ffd23a', '#fff2a8'], 110, 0.4, 2.2, 320, true);
  if (c.hp <= 0) openChest(c);
}
function hurtPlayer(amt, src) {
  const P = G.player, st = G.stats, asc = G.asc, D = G.dragon;
  if (P.dead || P.invul > 0 || P.dashInvul > 0 || G.state !== 'playing' || G.debug.god) return;
  if (Math.random() < st.dodge) { addText(P.x, P.y - 30, 'DODGE', '#9fffe0', 14); sfx('dodge'); P.invul = 0.35; addCombo('dodge', 30); return; }
  amt *= (1 - st.armor) * (asc && asc.fortress ? 0.65 : 1); P.lastHit = G.time; P.invul = 0.68; P.hurtT = 0.32;
  const hadShield = P.shield > 0.5;
  if (P.shield > 0) {
    const ab = Math.min(P.shield, amt); P.shield -= ab; amt -= ab; addText(P.x, P.y - 32, '-' + Math.round(ab), '#7fd0ff', 13);
    if (asc && asc.divinity && D && D.segs[D.leader] && D.segs[D.leader].alive) {
      const h = D.segs[D.leader]; addBeam(P.x, P.y, h.x, h.y, '#ffe878', 10, 0.32); sfx('laser');
      damageSeg(h, st.damage * ascPowerMult() * 5 * st.dragonDamageMult, { label: '🛡️5×', col: '#ffe878', direct: true });
    }
    if (hadShield && P.shield <= 0.01 && asc && asc.aegisNova && D) {
      addRing(P.x, P.y, 12, 260, 0.55, '120,225,255'); sfx('boom'); shake(10);
      for (const s of D.segs) if (s.alive) damageSeg(s, s.hp * 0.12, { col: '#8cf0ff', direct: true, quiet: true, noSteal: true });
      addText(P.x, P.y - 46, '🛡️ AEGIS NOVA -12%!', '#8cf0ff', 19);
    }
  }
  if (G.synergies && G.synergies.bastion && D) {
    const refl = st.damage * ascPowerMult() * 4 * st.dragonDamageMult;
    addRing(P.x, P.y, 8, 210, 0.4, '128,200,255');
    for (const s of D.segs) if (s.alive && (s.x - P.x) ** 2 + (s.y - P.y) ** 2 < 220 * 220) damageSeg(s, refl, { label: '🛡️', col: '#80c8ff', direct: true, quiet: true });
  }
  if (amt > 0) { P.hp -= amt; P.adrenalineChain = 0; addText(P.x, P.y - 32, '-' + Math.max(1, Math.round(amt)), '#ff5a4a', 16); }
  G.flash = 1; shake(7.5); triggerHitStop(0.05); sfx('hurt');
  burst(P.x, P.y, 14, 12, ['#54a8ff', '#fff', '#ff5a4a'], 160, 0.5, 2.8, 340, true);
  if (P.hp <= 0) {
    if (asc && asc.chronosRewind > 0) {
      asc.chronosRewind = 0; P.hp = st.maxHp; P.invul = 3.0;
      if (D.flight.mode === 'ground') retractDragon(D, 320); else landDragonAt(D, nearestNode(G.M, D.x, D.y), true);
      D.stunT = 2.0; D.kb = 0; G.fireballs.length = 0;
      addText(P.x, P.y - 44, '⏳ CHRONOS REWIND!', '#9ef5ff', 22); sfx('chrono'); banner('⏳ CHRONOS ERASER REWOUND YOUR DEATH!', 3.0);
      addRing(P.x, P.y, 8, 190, 0.6, '135,245,255'); burst(P.x, P.y, 16, 36, ['#9ef5ff', '#fff', '#d89eff'], 250, 0.8, 3.4, 220, true);
    } else if (st.reviveCharges > 0) {
      st.reviveCharges--; P.hp = st.maxHp * 0.5; P.invul = (asc && asc.anchor) ? 4.0 : 2.6;
      if (D.flight.mode === 'ground') retractDragon(D, 300); else landDragonAt(D, nearestNode(G.M, D.x, D.y), true);
      D.stunT = 1.6; D.kb = 0; G.fireballs.length = 0;
      addText(P.x, P.y - 44, 'REVIVED!', '#ffe066', 22); sfx('revive'); banner('👼 Second Wind!', 1.5);
      addRing(P.x, P.y, 8, 170, 0.6, '255,240,140'); burst(P.x, P.y, 16, 44, ['#fff2a8', '#ffe066', '#fff'], 270, 0.9, 3.6, 260, true);
    } else { P.hp = 0; P.dead = true; loseGame(); }
  }
  updateHUD(true);
}

// ------------------------------------------------------------ bullets & shooting
function nearestTarget(x, y, maxD, exclude) {
  let best = null, bd = maxD;
  const check = (list, ok) => { for (const o of list) { if (!ok(o) || (exclude && exclude.includes(o))) continue; const d = hyp(o.x - x, o.y - y) - o.r; if (d < bd) { bd = d; best = o; } } };
  check(G.dragon.segs, (s) => s.alive); check(G.minions, (m) => m.alive); check(G.chests, canDamageChest);
  return best;
}
function pickAutoTarget() {
  const P = G.player, st = G.stats; let best = null, bs = 1e9;
  const check = (list, ok, mult, bias) => { for (const o of list) { if (!ok(o)) continue; const d = hyp(o.x - P.x, o.y - P.y) - o.r; if (d > st.range) continue; const sc = d * mult - (typeof bias === 'function' ? bias(o) : bias); if (sc < bs) { bs = sc; best = o; } } };
  check(G.dragon.segs, (s) => s.alive, 0.85, (s) => (s.i === G.dragon.leader ? 22 : 0));
  check(G.minions, (m) => m.alive, 0.88, 8);
  check(G.chests, canDamageChest, 1, 0);
  return best;
}
function pickFirstPersonTarget() {
  const P = G.player, st = G.stats, fx = Math.cos(G.fp.yaw), fy = Math.sin(G.fp.yaw); let best = null, bs = 1e9;
  const consider = (o, prio) => {
    const dx = o.x - P.x, dy = o.y - P.y, dist = hyp(dx, dy); if (dist - o.r > st.range || dist < 1) return;
    const dot = (dx * fx + dy * fy) / dist; if (dot < 0.52) return;
    const sc = dist * (1.35 - dot * 0.6) - prio; if (sc < bs) { bs = sc; best = o; }
  };
  for (const s of G.dragon.segs) if (s.alive) consider(s, s.i === G.dragon.leader ? 28 : 10);
  for (const m of G.minions) if (m.alive) consider(m, 14);
  for (const c of G.chests) if (canDamageChest(c)) consider(c, 0);
  return best;
}
function spawnBullet(a, ox, oy, dmgScale) {
  const P = G.player, st = G.stats, fx = G.fx, asc = G.asc;
  const cChance = st.critChance + (asc ? asc.bonusCrit : 0);
  const crit = Math.random() < cChance;
  const superCrit = crit && asc && asc.hyperCrit && cChance > 1 && Math.random() < (cChance - 1);
  let critMult = (st.pierce >= 1 && st.homing > 0) ? st.critMult * 1.3 : st.critMult;
  if (superCrit) critMult = asc.quasar ? Math.max(critMult, 10) : Math.max(critMult, 4);
  const mult = (P.furyT > 0 ? 1.4 : 1) * (fx && fx.mirrorT > 0 ? 2 : 1) * (fx && fx.titanT > 0 ? 1.5 : 1) * ascPowerMult() * (dmgScale || 1);
  const sx = (ox !== undefined ? ox : P.x) + Math.cos(a) * 12, sy = (oy !== undefined ? oy : P.y) + Math.sin(a) * 12, sz = 15 + (P.z || 0);
  const b = { x: sx, y: sy, z: sz, px: sx, py: sy, pz: sz, prev: 0, weight: dmgScale || 1, a, spd: st.bulletSpeed, dmg: st.damage * mult * (crit ? critMult : 1), crit, superCrit, r: 4 * st.bulletSize, left: st.range + 24, pierce: st.pierce, bounce: st.bounces, qWrap: asc && asc.quantumPierce ? 1 : 0, hit: [] };
  if (G.bullets.length >= 36) G.bullets[tickCounter % 36] = b;
  else G.bullets.push(b);
}
function fireVolley(a) {
  const P = G.player, st = G.stats, asc = G.asc, D = G.dragon, step = (st.spreadDeg * PI) / 180;
  // At extreme L15-L90 stacked multishot + high live bullet count, merge streams into beefier super-bolts (exact same DPS, 1/3 bullet overdraw!)
  const merge = G.bullets.length >= 20 && (st.multishot + st.rearShots) > 8;
  const mCnt = merge ? Math.min(5, st.multishot) : st.multishot, mScale = st.multishot / mCnt;
  const rCnt = merge ? Math.min(2, st.rearShots) : st.rearShots, rScale = rCnt > 0 ? st.rearShots / rCnt : 1;
  for (let k = 0; k < mCnt; k++) spawnBullet(a + (k - (mCnt - 1) / 2) * step, undefined, undefined, mScale);
  for (let k = 0; k < rCnt; k++) spawnBullet(a + PI + (k - (rCnt - 1) / 2) * step, undefined, undefined, rScale);
  if (asc) {
    asc.shotCount = (asc.shotCount || 0) + 1;
    // Pocket Rift Gun: every 5th shot opens paired A<->B portals on walkable stone!
    if (asc.forbPocketRift && asc.shotCount % 5 === 0 && G.M) {
      const M = G.M, h = D && D.segs[D.leader];
      let ax = clamp(P.x + Math.cos(a) * 58, MARGIN + T, M.W - MARGIN - T);
      let ay = clamp(P.y + Math.sin(a) * 58, MARGIN + T, M.H - MARGIN - T);
      if (!walkable(M, ax, ay, true)) { const nA = nearestNode(M, ax, ay); ax = nodeX(M, nA); ay = nodeY(M, nA); }
      const rawBx = h && h.alive ? (h.x - Math.cos(a) * 60) : (P.x + Math.cos(a) * 230);
      const rawBy = h && h.alive ? (h.y - Math.sin(a) * 60) : (P.y + Math.sin(a) * 230);
      let bx = clamp(rawBx, MARGIN + T, M.W - MARGIN - T), by = clamp(rawBy, MARGIN + T, M.H - MARGIN - T);
      if (!walkable(M, bx, by, true)) { const nB = nearestNode(M, bx, by); bx = nodeX(M, nB); by = nodeY(M, nB); }
      G.portals = { ax, ay, bx, by, life: 9, cd: 0 };
      addRing(ax, ay, 4, 34, 0.25, '100,235,255', true);
      addRing(bx, by, 4, 34, 0.25, '215,130,255', true);
    }
    if (asc.echo && (!merge || (asc.shotCount & 1) === 0)) spawnBullet(a, P.x - Math.cos(a) * 32, P.y - Math.sin(a) * 32, merge ? 1.5 : 0.75);
    if (asc.mirrorLegion && D && D.segs[D.leader] && D.segs[D.leader].alive) {
      const h = D.segs[D.leader];
      if ((asc.shotCount & 1) === 0) for (const sgn of [-1, 1]) addBeam(P.x - Math.sin(a) * 34 * sgn, P.y + Math.cos(a) * 34 * sgn, h.x, h.y, '#ff88ee', 4, 0.12);
      damageSeg(h, st.damage * ascPowerMult() * 1.3 * st.dragonDamageMult, { col: '#ff99f0', direct: true, quiet: true });
    }
    if (asc.meteor && asc.shotCount % 8 === 0 && D && D.segs[D.leader] && D.segs[D.leader].alive) {
      const h = D.segs[D.leader], md = st.damage * ascPowerMult() * 15 * st.dragonDamageMult;
      addBeam(h.x - 45, h.y - 240, h.x, h.y, '#ff9838', 9, 0.26); addRing(h.x, h.y, 12, 120, 0.36, '255,150,45', true); sfx('boom');
      for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (s.alive && (s.x - h.x) ** 2 + (s.y - h.y) ** 2 < 120 * 120) damageSeg(s, md, { label: '☄️', col: '#ffbe4a', direct: true, quiet: i !== D.leader }); }
    }
    if (asc.gravity && asc.shotCount % 6 === 0 && D && D.segs[D.leader] && D.segs[D.leader].alive) {
      const h = D.segs[D.leader], gd = st.damage * ascPowerMult() * 3 * st.dragonDamageMult;
      addRing(h.x, h.y, 90, 10, 0.3, '165,115,255', true);
      for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (s.alive && (s.x - h.x) ** 2 + (s.y - h.y) ** 2 < 115 * 115) damageSeg(s, gd, { col: '#c699ff', direct: true, quiet: true }); }
    }
    if (asc.omniscient && D) {
      let struck = 0;
      for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (s.alive && (s.i === D.leader || struck < 3)) {
        if ((asc.shotCount & 1) === 0) addArc(P.x, P.y, 16, s.x, s.y, s.z || 0);
        damageSeg(s, st.damage * ascPowerMult() * 1.1 * st.dragonDamageMult, { col: '#ffe878', direct: true, quiet: true });
        if (++struck >= 3) break;
      } }
    }
    if (asc.worldEnder && D && D.segs[D.leader] && D.segs[D.leader].alive) {
      const ca = Math.cos(a), sa = Math.sin(a);
      if ((asc.shotCount & 1) === 0) addBeam(P.x, P.y, P.x + ca * (st.range + 120), P.y + sa * (st.range + 120), '#fff299', 9, 0.14);
      const wd = st.damage * ascPowerMult() * 1.6 * st.dragonDamageMult;
      for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (!s.alive) continue;
        const dx = s.x - P.x, dy = s.y - P.y, proj = dx * ca + dy * sa;
        if (proj > 0 && proj < st.range + 140 && Math.abs(dx * -sa + dy * ca) < s.r + 22) damageSeg(s, wd, { col: '#fff08a', direct: true, quiet: true });
      }
    }
  }
  P.muzzle = 0.07; sfx('shoot');
}
function steerBullet(b, dt) {
  const st = G.stats, D = G.dragon; let best = null, bd2 = 260 * 260;
  const scan = (list, ok) => { for (let i = 0; i < list.length; i++) { const o = list[i]; if (!ok(o) || b.hit.includes(o)) continue; const d2 = (o.x - b.x) ** 2 + (o.y - b.y) ** 2; if (d2 < bd2) { bd2 = d2; best = o; } } };
  if (D && b.x >= D.minX - 270 && b.x <= D.maxX + 270 && b.y >= D.minY - 270 && b.y <= D.maxY + 270) scan(D.segs, (s) => s.alive);
  scan(G.minions, (m) => m.alive); scan(G.chests, canDamageChest);
  if (!best) return;
  let da = Math.atan2(best.y - b.y, best.x - b.x) - b.a; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
  if (Math.abs(da) <= 1.4) b.a += clamp(da, -st.homing * 7 * dt, st.homing * 7 * dt);
}
function findBulletHit(b) {
  let best = null, bd2 = 1e18, kind = ''; const D = G.dragon, br = b.r, pad = br + 34, hasHit = b.hit.length > 0;
  const scan = (list, k, ok) => {
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if ((ok && !ok(o)) || (hasHit && b.hit.includes(o))) continue;
      const d2 = (o.x - b.x) ** 2 + (o.y - b.y) ** 2, lim = (o.r || 15) + br;
      if (d2 < lim * lim && d2 < bd2) { bd2 = d2; best = o; kind = k; }
    }
  };
  if (D && b.x >= D.minX - pad && b.x <= D.maxX + pad && b.y >= D.minY - pad && b.y <= D.maxY + pad) scan(D.segs, 'seg', (s) => s.alive);
  if (G.minions.length) scan(G.minions, 'minion', (m) => m.alive);
  if (G.chests.length) scan(G.chests, 'chest');
  if (G.pickups.length) scan(G.pickups, 'poison', (pk) => pk.id === 'poison_orb' && pk.hp > 0);
  return best ? { obj: best, kind } : null;
}
function chainFrom(sg, n, dmg) {
  const segs = G.dragon.segs, asc = G.asc, stormDmg = (G.stats.multishot >= 2 && G.stats.chainLightning >= 1) ? dmg * 1.25 : dmg;
  let zapped = false;
  if (asc && (asc.lSingularity || asc.stormConduit)) {
    if (G.time - _lastChainT < 0.025) return; // Coalesce mass-chain scans so 25 simultaneous hits never lag!
    _lastChainT = G.time;
    if (asc.lSingularity) {
      let prev = null;
      for (let i = 0; i < segs.length; i++) { const s = segs[i]; if (!s.alive) continue;
        if (prev && (i & 3) === 0 && G.arcs.length < arcLimit()) addArc(prev.x, prev.y, prev.z || 0, s.x, s.y, s.z || 0);
        if (s !== sg) damageSeg(s, stormDmg * 1.35, { col: '#e8a8ff', direct: true, quiet: true });
        prev = s; zapped = true;
      }
    } else {
      for (let i = 0; i < segs.length; i++) { const s = segs[i]; if (s.alive && s !== sg && (s.x - sg.x) ** 2 + (s.y - sg.y) ** 2 <= 180 * 180) {
        if ((i & 1) === 0) addArc(sg.x, sg.y, sg.z || 0, s.x, s.y, s.z || 0);
        damageSeg(s, stormDmg * 2.4, { col: '#9ef5ff', direct: true, quiet: true }); zapped = true;
      } }
    }
    if (zapped) sfx('zap'); return;
  }
  const used = [sg]; let cur = sg;
  for (let k = 0; k < n; k++) {
    let best = null, bd2 = 155 * 155;
    for (let i = 0; i < segs.length; i++) { const s = segs[i]; if (!s.alive || used.includes(s)) continue; const d2 = (s.x - cur.x) ** 2 + (s.y - cur.y) ** 2; if (d2 < bd2) { bd2 = d2; best = s; } }
    if (!best) break;
    addArc(cur.x, cur.y, cur.z || 0, best.x, best.y, best.z || 0); used.push(best); damageSeg(best, stormDmg, { col: '#aee6ff' }); zapped = true; cur = best;
  }
  if (zapped) sfx('zap');
}
function explode(x, y, rad, dmg, except) {
  const D = G.dragon, st = G.stats, asc = G.asc, syn = G.synergies || {}, hellfire = st.explosiveRadius > 0 && st.burnDps > 0, am = asc && asc.antimatter ? 2 : 1;
  const iceBonus = syn.shatter_ice && D && D.slowT > 0 ? 1.45 : 1;
  // Coalesce rapid-fire Level 90 explosions (keeps classic single-shot tests 100% exact since G.time resets/advances!)
  if (G.bullets.length >= 16 && G.time - _lastExplT < 0.032) return;
  _lastExplT = G.time;
  addRing(x, y, 4, rad, 0.24, asc && asc.antimatter ? '190,115,255' : (iceBonus > 1 ? '140,245,255' : (hellfire ? '255,95,25' : '255,150,40')), true);
  burst(x, y, 12, 5, ['#ffb020', '#ff5a10', '#fff2a8'], 155, 0.32, 2.8, 300, true); sfx('boom');
  if (asc && asc.antimatter) for (let i = G.fireballs.length - 1; i >= 0; i--) if (!G.fireballs[i].friendly && (G.fireballs[i].x - x) ** 2 + (G.fireballs[i].y - y) ** 2 <= (rad + 24) ** 2) swapPop(G.fireballs, i);
  if (D && x >= D.minX - rad - 30 && x <= D.maxX + rad + 30 && y >= D.minY - rad - 30 && y <= D.maxY + rad + 30) {
    for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (s.alive && s !== except && (s.x - x) ** 2 + (s.y - y) ** 2 <= (rad + s.r) ** 2) { damageSeg(s, dmg * 0.5 * am * iceBonus * st.dragonDamageMult, { col: iceBonus > 1 ? '#9ef5ff' : '#ffb060', quiet: G.bullets.length >= 16 }); if (hellfire && s.alive) { s.burnT = 3; s.burnDps = st.burnDps; } } }
  }
  for (let i = G.minions.length - 1; i >= 0; i--) { const m = G.minions[i]; if (m && m.alive && m !== except && (m.x - x) ** 2 + (m.y - y) ** 2 <= (rad + m.r) ** 2) { damageMinion(m, dmg * 0.65 * am, { col: '#ffb060' }); if (hellfire && m.alive) { m.burnT = 3; m.burnDps = st.burnDps; } } }
  for (let i = G.chests.length - 1; i >= 0; i--) { const c = G.chests[i]; if (c && c !== except && (c.x - x) ** 2 + (c.y - y) ** 2 <= (rad + c.r) ** 2) damageChest(c, dmg * 0.5); }
}
function onBulletHit(b, h) {
  const st = G.stats, D = G.dragon, asc = G.asc, P = G.player, syn = G.synergies || {}; b.hit.push(h.obj); sfx('hit');
  if (h.kind === 'poison') { hitPoisonOrb(h.obj); return true; }
  if (G.parts.length < partLimit()) burst(b.x, b.y, h.kind === 'seg' ? (h.obj.z || 0) + 14 : 14, 3, ['#fff2a8', '#fff', '#ffb020'], 130, 0.25, 2.2, 320, true);
  if (h.kind === 'seg') {
    const sg = h.obj, pBonus = asc && asc.railOvd > 0 ? 1 + (b.hit.length - 1) * asc.railOvd : 1;
    const headMult = syn.hyper_vault && sg.i === D.leader ? 1.35 : 1;
    const pinballMult = syn.kinetic && b._bounced ? 1.25 : 1;
    const dmg = b.dmg * st.dragonDamageMult * pBonus * headMult * pinballMult;
    damageSeg(sg, dmg, { crit: b.crit, label: b.superCrit ? '🌠' : '', w: b.weight });
    if (b.crit && asc && asc.starCrit) addRing(sg.x, sg.y, 6, 70, 0.24, '135,235,255', true);
    if (asc && asc.voidBurst) addRing(sg.x, sg.y, 4, 54, 0.22, '195,115,255', true);
    if (sg.alive) {
      if (st.burnDps > 0) { sg.burnT = 3; sg.burnDps = st.burnDps * (asc && asc.fireAbsorb && P && P.nearLava ? 3 : 1); }
      const exThr = Math.max(st.executeThreshold, asc ? asc.execCap : 0, (syn.phantom_exec && b.crit) ? 0.28 : 0);
      if (exThr > 0 && sg.hp / sg.max < exThr) {
        const rem = sg.hp; damageSeg(sg, rem + 1, { label: '☠', col: '#ff9a9a', noSteal: false, direct: true });
        if (asc && asc.cataclysm && D.segs[D.leader] && D.segs[D.leader].alive && D.segs[D.leader] !== sg) damageSeg(D.segs[D.leader], rem * 0.2, { col: '#ff88ee', direct: true, quiet: true });
      }
    }
    if (st.slowPct > 0) { D.slowT = 1.5; D.slowAmt = st.slowPct; }
    if (st.knockback > 0 && D.flight.mode === 'ground') D.kb = Math.min(60, D.kb + st.knockback * (syn.kinetic ? 1.5 : 1));
    if (st.chainLightning > 0 || (asc && asc.lSingularity) || (syn.rico_tempest && b._bounced)) chainFrom(sg, Math.max(1, st.chainLightning + (syn.rico_tempest && b._bounced ? 1 : 0)), dmg * 0.5);
  } else if (h.kind === 'minion') { damageMinion(h.obj, b.dmg, { crit: b.crit }); if (h.obj.alive && st.burnDps > 0) { h.obj.burnT = 3; h.obj.burnDps = st.burnDps; } }
  else damageChest(h.obj, b.dmg, { crit: b.crit });
  if (st.explosiveRadius > 0) explode(b.x, b.y, st.explosiveRadius, b.dmg, h.obj);
  if (b.pierce > 0) { b.pierce--; return false; }
  if (b.qWrap > 0) { b.qWrap--; b.a += PI; b.dmg *= 2; b.hit.length = 0; b.left = Math.max(b.left, 260); return false; }
  if (b.bounce > 0) { b.bounce--; b._bounced = true; const t = nearestTarget(b.x, b.y, 380, b.hit); b.a = t ? Math.atan2(t.y - b.y, t.x - b.x) : b.a + PI + rnd(-0.6, 0.6); b.left = Math.max(b.left, 220); return false; }
  return true;
}
function updateBullets(dt) {
  if (!G.bullets.length) return;
  const st = G.stats, D = G.dragon;
  if (D && D.segs) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (!s.alive) continue; if (s.x < minX) minX = s.x; if (s.x > maxX) maxX = s.x; if (s.y < minY) minY = s.y; if (s.y > maxY) maxY = s.y; }
    D.minX = minX; D.maxX = maxX; D.minY = minY; D.maxY = maxY;
  }
  const flyZ = D && D.flight.mode !== 'ground' ? (D.z || 0) * 0.5 : 0;
  for (let bi = G.bullets.length - 1; bi >= 0; bi--) {
    const b = G.bullets[bi];
    b.px = b.x; b.py = b.y; b.pz = b.z;
    if (st.homing > 0 && (G.bullets.length <= 6 || ((tickCounter + bi) & 1) === 0)) steerBullet(b, G.bullets.length <= 6 ? dt : dt * 2);
    const move = b.spd * dt, n = Math.min(3, Math.max(1, Math.ceil(move / 16))), sm = move / n;
    let ca = Math.cos(b.a), sa = Math.sin(b.a), dead = false;
    for (let k = 0; k < n && !dead; k++) {
      b.x += ca * sm; b.y += sa * sm; b.left -= sm;
      if (flyZ > 0) b.z = lerp(b.z, 15 + flyZ, 0.04);
      const h = findBulletHit(b);
      if (h) { const prevA = b.a; if (onBulletHit(b, h)) dead = true; else if (b.a !== prevA) { ca = Math.cos(b.a); sa = Math.sin(b.a); } }
      if (b.left <= 0 || G.state !== 'playing') { if (b.left <= 0) dead = true; break; }
    }
    if (dead || b.x < -100 || b.y < -100 || b.x > G.M.W + 100 || b.y > G.M.H + 100) swapPop(G.bullets, bi);
  }
}

function inputVector() {
  let ix = 0, iy = 0; const k = input.keys;
  if (k.a || k.arrowleft) ix -= 1; if (k.d || k.arrowright) ix += 1;
  if (k.w || k.arrowup) iy -= 1; if (k.s || k.arrowdown) iy += 1;
  if (input.joy) { ix += input.joy.vx; iy += input.joy.vy; }
  if (G.fx && G.fx.mirrorT > 0 && !G.fx.drone.active) { if (G.fp.active) ix = -ix; iy = -iy; }
  const l = hyp(ix, iy); return l > 1 ? [ix / l, iy / l] : [ix, iy];
}
function triggerDash() {
  const P = G.player, fx = G.fx; if (!P || P.dead || G.state !== 'playing') return false;
  if (fx && fx.drone.active) { const h = G.dragon && G.dragon.segs[G.dragon.leader]; return h && h.alive ? fireDroneStrike(h.x, h.y) : false; }
  if (fx && fx.swap.active) return spawnSwapFireball();
  if (fx && fx.riderT > 0) return fireRiderBreath();
  if (P.dashCd > 0) return false;
  const [ix, iy] = inputVector();
  if (G.fp.active) { const dir = iy > 0.35 ? -1 : 1; P.dashDirX = Math.cos(G.fp.yaw) * dir; P.dashDirY = Math.sin(G.fp.yaw) * dir; }
  else { const l = hyp(ix, iy), fl = hyp(P.lastDirX, P.lastDirY) || 1; P.dashDirX = l > 0.15 ? ix / l : P.lastDirX / fl; P.dashDirY = l > 0.15 ? iy / l : P.lastDirY / fl; }
  if (fx && fx.grappleT > 0 && fx.riderT <= 0) {
    for (let dist = 280; dist >= 64; dist -= 12) {
      const tx = P.x + P.dashDirX * dist, ty = P.y + P.dashDirY * dist;
      if (circleWalkable(G.M, tx, ty, PR, false) && !obstacleBlocked(tx, ty, P.x, P.y, true)) {
        fx.grappleLine = { x1: P.x, y1: P.y, x2: tx, y2: ty, life: 0.36, max: 0.36 };
        P.afterimages.push({ x: P.x, y: P.y, life: 0.28, max: 0.28 }, { x: (P.x + tx) * 0.5, y: (P.y + ty) * 0.5, life: 0.24, max: 0.24 });
        P.x = tx; P.y = ty; P.dashInvul = 0.5; P.dashCd = 1.1; sfx('grapple');
        burst(P.x, P.y, 12, 18, ['#7cf4ff', '#fff', '#38b8ff'], 180, 0.4, 3, 120, true); addRing(P.x, P.y, 4, 46, 0.28, '125,245,255'); addText(P.x, P.y - 34, '🪝 GRAPPLE ZIP!', '#8cf5ff', 15); return true;
      }
    }
  }
  const wsDash = window.DRAGON_META ? (window.DRAGON_META.loadMeta().workshop.dash || 0) : 0;
  const cosTrail = activeCosmetic().trail || '#7cf4ff';
  P.dashT = DASH_DUR; P.dashInvul = DASH_INVUL; P.dashCd = DASH_CD * (1 - 0.08 * wsDash); addCombo('dash', 15); addDashTrail(P.x, P.y, P.z || 0, cosTrail); sfx('dash');
  burst(P.x, P.y, 10, 14, [cosTrail, '#d8fcff', '#2ea4ff'], 160, 0.35, 2.8, 120, true); addRing(P.x, P.y, 4, 32, 0.22, '110,230,255'); return true;
}
function obstacleBlocked(x, y, ox, oy, ignoreDragon) {
  for (const c of G.chests) { const d = hyp(c.x - x, c.y - y); if (d < c.r + PR && d < hyp(c.x - ox, c.y - oy)) return true; }
  if (!ignoreDragon) for (const s of G.dragon.segs) if (s.alive && (s.z || 0) < 26) { const d = hyp(s.x - x, s.y - y); if (d < s.r + PR && d < hyp(s.x - ox, s.y - oy)) return true; }
  return false;
}
function movePlayer(dt) {
  const P = G.player, st = G.stats, M = G.M, fx = G.fx;
  if (fx && (fx.riderT > 0 || fx.drone.active)) { P.moving = false; return; }
  const wings = !!(G.asc && G.asc.forbWings);
  const dashing = P.dashT > 0, airborne = (P.z || 0) > 2 || wings, highJump = (P.z || 0) > 14 || wings;
  let ix, iy;
  if (fx && fx.swap.active) { const dx = P.x - G.dragon.x, dy = P.y - G.dragon.y, l = hyp(dx, dy) || 1; ix = dx / l * 0.7; iy = dy / l * 0.7; }
  else if (dashing) { ix = P.dashDirX; iy = P.dashDirY; }
  else if (G.fp.active) { const [rx, ry] = inputVector(); if (Math.abs(rx) > 0.05) G.fp.yaw += rx * 2.55 * dt; ix = Math.cos(G.fp.yaw) * -ry; iy = Math.sin(G.fp.yaw) * -ry; }
  else [ix, iy] = inputVector();
  const rk = G.combo ? styleRank(G.combo.count) : { flow: 1 };
  const boost = (dashing ? DASH_MULT : 1) * (P.adrenalineT > 0 ? 1.25 : 1) * (fx && fx.titanT > 0 ? 1.15 : 1) * (airborne ? 1.45 : 1) * rk.flow * (P.poisonT > 0 ? 0.8 : 1);
  const sp = st.moveSpeed * boost, dx = ix * sp * dt, dy = iy * sp * dt;
  P.moving = hyp(ix, iy) > 0.1;
  if (P.moving) { P.walk += dt * (dashing ? 20 : 12); P.lastDirX = ix; P.lastDirY = iy; if (G.fp.active) G.fp.bob += dt * (dashing ? 16 : 11); }
  if (dashing) {
    addDashTrail(P.x, P.y, P.z || 0, fx && fx.titanT > 0 ? '#ffbe4a' : (G.asc && G.asc.cometDash ? '#66f0ff' : activeCosmetic().trail));
    if (Math.random() < 0.75) { P.afterimages.push({ x: P.x, y: P.y, life: 0.24, max: 0.24 }); if (P.afterimages.length > 10) P.afterimages.shift(); }
    if (G.asc && G.asc.cometDash && G.dragon) {
      for (const s of G.dragon.segs) if (s.alive && s.orbCd <= 0 && (s.x - P.x) ** 2 + (s.y - P.y) ** 2 < (s.r + 36) ** 2) {
        s.orbCd = 0.25; damageSeg(s, st.damage * ascPowerMult() * 3.5 * st.dragonDamageMult, { col: '#66f0ff', label: '☄️', direct: true });
      }
    }
  } else if (P.moving && !airborne && (P.stepDustT -= dt) <= 0) {
    P.stepDustT = 0.16; if (fx && fx.titanT > 0) shake(1.6);
    addPart({ x: P.x + rnd(-4, 4), y: P.y + rnd(-2, 2), z: 2, vx: -ix * 18 + rnd(-8, 8), vy: -iy * 12 + rnd(-6, 6), vz: rnd(12, 26), life: 0.32, max: 0.32, col: '#b8947a', size: fx && fx.titanT > 0 ? 4.5 : 2.6, grav: 40, glow: false });
  }
  if (wings) {
    const minY = M.secretIsland ? M.secretIsland.y - 60 : MARGIN - 280;
    P.x = clamp(P.x + dx, MARGIN - 80, M.W - MARGIN + 80);
    P.y = clamp(P.y + dy, minY, M.H - MARGIN + 60);
    if ((P.vz || 0) <= 0) P.z = 18 + Math.sin(G.time * 6) * 3;
  } else if (airborne) {
    P.x = clamp(P.x + dx, MARGIN - 64, M.W - MARGIN + 64);
    P.y = clamp(P.y + dy, MARGIN - 24, M.H - MARGIN + 24);
  } else {
    const ox = P.x, oy = P.y, gapPass = dashing, ignoreObs = dashing || highJump || (fx && fx.titanT > 0);
    const tryAxis = (ax, amt) => { if (!amt) return true; const nx = ax === 0 ? P.x + amt : P.x, ny = ax === 1 ? P.y + amt : P.y; if (circleWalkable(M, nx, ny, PR, gapPass) && !obstacleBlocked(nx, ny, P.x, P.y, ignoreObs)) { P.x = nx; P.y = ny; return true; } return false; };
    const okx = tryAxis(0, dx), oky = tryAxis(1, dy);
    if (!okx && dx) { const off = M.ny(0) + Math.round((P.y - M.ny(0)) / S) * S - P.y; if (Math.abs(off) > 0.01 && Math.abs(off) <= HW) { tryAxis(1, Math.sign(off) * Math.min(Math.abs(off), Math.abs(dx))); tryAxis(0, dx); } }
    if (!oky && dy) { const off = M.nx(0) + Math.round((P.x - M.nx(0)) / S) * S - P.x; if (Math.abs(off) > 0.01 && Math.abs(off) <= HW) { tryAxis(0, Math.sign(off) * Math.min(Math.abs(off), Math.abs(dy))); tryAxis(1, dy); } }
    const push = (o) => {
      const d = hyp(P.x - o.x, P.y - o.y), lim = o.r + PR; if (d >= lim || d <= 0.001) return;
      const nx = (P.x - o.x) / d, ny = (P.y - o.y) / d, ov = lim - d;
      for (const [mx, my] of [[nx * ov, ny * ov], [nx * ov, 0], [0, ny * ov]]) if (circleWalkable(M, P.x + mx, P.y + my, PR, gapPass)) { P.x += mx; P.y += my; return; }
    };
    if (!highJump) for (const c of G.chests) if (!(fx && fx.titanT > 0 && !c.locked)) push(c);
    if (!ignoreObs) for (const s of G.dragon.segs) if (s.alive && (s.z || 0) < 26) push(s);
    if (!circleWalkable(M, P.x, P.y, PR, gapPass)) {
      if (circleWalkable(M, ox, oy, PR, gapPass)) { P.x = ox; P.y = oy; }
      else if (!walkable(M, P.x, P.y, true)) { const nn = nearestNode(M, P.x, P.y); P.x = nodeX(M, nn); P.y = nodeY(M, nn); }
    }
  }
  // Pocket Rift Portal A<->B player teleport!
  if (G.portals && (G.portals.cd || 0) <= 0) {
    const pt = G.portals;
    if (hyp(P.x - pt.ax, P.y - pt.ay) < 26) {
      P.x = pt.bx; P.y = pt.by; pt.cd = 1.2; P.invul = Math.max(P.invul, 0.6);
      addRing(pt.bx, pt.by, 6, 48, 0.3, '215,130,255'); addText(P.x, P.y - 32, '🕳️ RIFT WARP!', '#d89eff', 15); sfx('fp');
    } else if (hyp(P.x - pt.bx, P.y - pt.by) < 26) {
      P.x = pt.ax; P.y = pt.ay; pt.cd = 1.2; P.invul = Math.max(P.invul, 0.6);
      addRing(pt.ax, pt.ay, 6, 48, 0.3, '100,235,255'); addText(P.x, P.y - 32, '🕳️ RIFT WARP!', '#8cf5ff', 15); sfx('fp');
    }
  }
}
function updatePlayer(dt) {
  const P = G.player, st = G.stats, cfg = diffCfg(), lcfg = curLvl(), fx = G.fx, asc = G.asc, syn = G.synergies || {};
  for (const k of ['invul', 'hurtT', 'muzzle', 'dashT', 'dashInvul', 'dashCd', 'adrenalineT', 'furyT', 'poisonT', 'curseFuryT']) P[k] = Math.max(0, (P[k] || 0) - dt);
  for (let i = P.afterimages.length - 1; i >= 0; i--) if ((P.afterimages[i].life -= dt) <= 0) P.afterimages.splice(i, 1);
  movePlayer(dt);
  if (G.altar && !G.altar.used && !P.dead && !(fx && (fx.riderT > 0 || fx.swap.active || fx.drone.active)) && hyp(P.x - G.altar.x, P.y - G.altar.y) < 34) {
    openAltarModal();
    return;
  }
  if (st.regen > 0) healPlayer(st.regen * dt);
  const shDelay = asc && asc.divinity ? 0.5 : 5, shRate = asc && asc.divinity ? (st.shieldMax / 2) : (st.shieldMax / 3) * (asc && asc.fortress ? 2 : 1);
  P.shield = (st.shieldMax > 0 && !G.noShieldRegen) ? Math.min(st.shieldMax, P.shield + (G.time - P.lastHit > shDelay ? shRate * dt : 0)) : 0;
  P.hp = Math.min(P.hp, st.maxHp);
  if (!(fx && (fx.drone.active || fx.swap.active))) {
    let ang = null, hasTarget = false;
    const lead = (t, k) => { let tx = t.x, ty = t.y; if (t.vx !== undefined) { const tt = hyp(tx - P.x, ty - P.y) / st.bulletSpeed; tx += t.vx * tt * k; ty += t.vy * tt * k; } return Math.atan2(ty - P.y, tx - P.x); };
    if (G.fp.active) {
      const t = G.fp.target = pickFirstPersonTarget();
      if (t) { ang = lead(t, 0.7); hasTarget = true; } else { ang = G.fp.yaw; hasTarget = !!(input.mouseDown && input.mouseIn && !input.touchActive); }
    } else if (input.mouseDown && input.mouseIn && !input.touchActive) { const w = screenToWorld(input.mx, input.my); ang = Math.atan2(w.y - P.y, w.x - P.x); hasTarget = true; }
    else { const t = pickAutoTarget(); if (t) { ang = lead(t, 0.9); hasTarget = true; } }
    if (ang === null) ang = P.moving ? Math.atan2(P.lastDirY, P.lastDirX) : P.aim;
    let da = ang - P.aim; while (da > PI) da -= TAU; while (da < -PI) da += TAU; P.aim += da * Math.min(1, dt * 18);
    const rk = G.combo ? styleRank(G.combo.count) : { flow: 1 };
    const chainRof = 1 + (P.adrenalineChain || 0) * 0.04;
    const velRof = syn.vel_barrage && P.moving ? 1.3 : 1;
    const frMult = (P.adrenalineT > 0 ? 1.3 : 1) * (P.furyT > 0 ? 1.55 : 1) * (fx && fx.riderT > 0 ? 1.6 : 1) * (rk.rof || rk.flow) * (asc && asc.chronoStrike && G.combo && G.combo.count >= 15 ? 1.5 : 1) * chainRof * velRof;
    if ((P.fireCd -= dt) <= 0 && hasTarget) { fireVolley(ang); P.fireCd = 1 / (st.fireRate * frMult); } else if (P.fireCd < -0.2) P.fireCd = 0;
  }
  P.orbA += dt * 4.5;
  const D = G.dragon;
  if (D && D.segs) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (!s.alive) continue; if (s.x < minX) minX = s.x; if (s.x > maxX) maxX = s.x; if (s.y < minY) minY = s.y; if (s.y > maxY) maxY = s.y; }
    D.minX = minX; D.maxX = maxX; D.minY = minY; D.maxY = maxY;
  }
  const nearD = D && P.x >= D.minX - 140 && P.x <= D.maxX + 140 && P.y >= D.minY - 140 && P.y <= D.maxY + 140;
  if (st.orbitals > 0) {
    const plasmaMult = syn.plasma_blades ? 1.6 : 1;
    const oDmg = st.damage * ascPowerMult() * plasmaMult;
    for (let k = 0; k < st.orbitals; k++) {
      const a = P.orbA + (k * TAU) / st.orbitals, ox = P.x + Math.cos(a) * 44, oy = P.y + Math.sin(a) * 44;
      if (nearD) for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (s.alive && s.orbCd <= 0 && (s.z || 0) < 34 && (s.x - ox) ** 2 + (s.y - oy) ** 2 < (s.r + 10) ** 2) { s.orbCd = 0.35; damageSeg(s, oDmg * 0.7 * st.dragonDamageMult, { col: syn.plasma_blades ? '#ffae42' : '#d8f2ff' }); if (syn.plasma_blades && s.alive) { s.burnT = 3; s.burnDps = Math.max(s.burnDps || 0, st.burnDps); } sfx('hit'); } }
      for (let i = G.minions.length - 1; i >= 0; i--) { const m = G.minions[i]; if (m && m.alive && m.orbCd <= 0 && (m.x - ox) ** 2 + (m.y - oy) ** 2 < (m.r + 10) ** 2) { m.orbCd = 0.35; damageMinion(m, oDmg * 0.8, { col: syn.plasma_blades ? '#ffae42' : '#d8f2ff' }); sfx('hit'); } }
      for (let i = G.chests.length - 1; i >= 0; i--) { const c = G.chests[i]; if (c && canDamageChest(c) && (c.orbCd || 0) <= G.time && (c.x - ox) ** 2 + (c.y - oy) ** 2 < (c.r + 10) ** 2) { c.orbCd = G.time + 0.35; damageChest(c, st.damage * 0.7 * plasmaMult); } }
    }
  }
  updateAscension(dt, nearD);
  const immuneContact = (P.z || 0) > 16 || (fx && (fx.titanT > 0 || fx.riderT > 0 || fx.swap.active || fx.drone.active));
  if (!P.dead && P.dashInvul <= 0 && !immuneContact && nearD) for (let i = 0; i < D.segs.length; i++) {
    const s = D.segs[i]; if (!s.alive || (s.z || 0) >= 26 || (s.x - P.x) ** 2 + (s.y - P.y) ** 2 >= (s.r + PR + 2) ** 2) continue;
    hurtPlayer(Math.round((s.i === D.leader ? cfg.contactHead : cfg.contactBody) * lcfg.dmgMult), s); if (P.invul > 0) break;
  }
}

function updateAscension(dt, nearD) {
  const asc = G.asc, P = G.player, D = G.dragon, st = G.stats; if (!asc || !P || P.dead || !D) return;
  if (asc.voidPhaseT > 0) asc.voidPhaseT = Math.max(0, asc.voidPhaseT - dt);
  if (asc.fracT > 0) asc.fracT = Math.max(0, asc.fracT - dt);
  if (asc.bossMorphCd > 0) asc.bossMorphCd = Math.max(0, asc.bossMorphCd - dt);
  if (G.portals) {
    G.portals.life -= dt;
    G.portals.cd = Math.max(0, (G.portals.cd || 0) - dt);
    if (G.portals.life <= 0) G.portals = null;
  }
  const head = D.segs[D.leader], baseD = st.damage * ascPowerMult() * st.dragonDamageMult;
  if (asc.phantomBlades > 0 && nearD) {
    for (let k = 0; k < asc.phantomBlades; k++) {
      const a = -P.orbA * 1.35 + (k * TAU) / asc.phantomBlades, ox = P.x + Math.cos(a) * 76, oy = P.y + Math.sin(a) * 76;
      for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (s.alive && s.orbCd <= 0 && (s.x - ox) ** 2 + (s.y - oy) ** 2 < (s.r + 16) ** 2) { s.orbCd = 0.3; damageSeg(s, baseD * 3, { col: '#ffae52', direct: true, quiet: true }); } }
    }
  }
  if (asc.binaryStars) {
    for (let k = 0; k < 2; k++) {
      const a = P.orbA * 0.9 + k * PI, ox = P.x + Math.cos(a) * 98, oy = P.y + Math.sin(a) * 98;
      if (nearD) for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (s.alive && s.orbCd <= 0 && (s.x - ox) ** 2 + (s.y - oy) ** 2 < (s.r + 22) ** 2) { s.orbCd = 0.28; damageSeg(s, baseD * 4.5, { col: '#ffe878', direct: true, quiet: true }); } }
      for (let i = G.minions.length - 1; i >= 0; i--) { const m = G.minions[i]; if (m && m.alive && (m.x - ox) ** 2 + (m.y - oy) ** 2 < (m.r + 24) ** 2) damageMinion(m, baseD * 3, { col: '#ffe878' }); }
    }
  }
  if (asc.pantheon) {
    for (let k = 0; k < 6; k++) {
      const a = P.orbA * 1.7 + (k * TAU) / 6, ox = P.x + Math.cos(a) * 62, oy = P.y + Math.sin(a) * 62;
      for (let i = G.fireballs.length - 1; i >= 0; i--) if (!G.fireballs[i].friendly && (G.fireballs[i].x - ox) ** 2 + (G.fireballs[i].y - oy) ** 2 < 28 * 28) swapPop(G.fireballs, i);
      if (nearD) for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (s.alive && s.orbCd <= 0 && (s.x - ox) ** 2 + (s.y - oy) ** 2 < (s.r + 16) ** 2) { s.orbCd = 0.25; damageSeg(s, baseD * 4, { col: '#fff088', direct: true, quiet: true }); } }
    }
  }
  if (asc.primordial && G.fireballs.length) {
    for (let i = 0; i < G.fireballs.length; i++) { const f = G.fireballs[i]; if (!f.friendly && (f.x - P.x) ** 2 + (f.y - P.y) ** 2 < 145 * 145) {
      f.friendly = true; f.homing = true; f.life = 2.6; f.bossDmg = baseD * 6;
      addRing(f.x, f.y, 4, 34, 0.22, '255,230,90', true);
    } }
  }
  if (asc.horizon > 0 && G.grace <= 0 && (tickCounter & 3) === 0) {
    const hd = asc.horizon * dt * 4;
    for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (s.alive && (s.x - P.x) ** 2 + (s.y - P.y) ** 2 <= 220 * 220) damageSeg(s, s.max * hd, { col: '#c874ff', direct: true, quiet: true, noSteal: true }); }
  }
  if (asc.cannons > 0 && head && head.alive && (asc.cannonCd -= dt) <= 0) {
    asc.cannonCd = 0.45; const ang = Math.atan2(head.y - P.y, head.x - P.x);
    for (let k = 0; k < Math.min(2, asc.cannons); k++) {
      const sgn = k === 0 ? -1 : 1; spawnBullet(ang, P.x - Math.sin(ang) * 26 * sgn, P.y + Math.cos(ang) * 26 * sgn, 0.75);
    }
  }
  if (asc.ionRail && head && head.alive && (asc.ionCd -= dt) <= 0) {
    asc.ionCd = 4; addBeam(head.x, head.y - 260, head.x, head.y, '#66f0ff', 9, 0.28); addRing(head.x, head.y, 10, 105, 0.34, '100,240,255', true); sfx('laser');
    for (let i = 0; i < D.segs.length; i++) { const s = D.segs[i]; if (s.alive && (s.x - head.x) ** 2 + (s.y - head.y) ** 2 < 110 * 110) damageSeg(s, baseD * 14, { label: '⚡ION', col: '#8cf5ff', direct: true, quiet: i !== D.leader }); }
  }
  if (asc.swarm && head && head.alive && (asc.swarmCd -= dt) <= 0) {
    asc.swarmCd = 0.36; addArc(P.x, P.y, 20, head.x, head.y, head.z || 0);
    damageSeg(head, baseD * 1.4, { col: '#9ef5ff', direct: true, quiet: true });
  }
  if (asc.pulsar && head && head.alive && (asc.pulsarCd -= dt) <= 0) {
    asc.pulsarCd = 3; let tail = head;
    for (let i = D.segs.length - 1; i >= 0; i--) if (D.segs[i].alive) { tail = D.segs[i]; break; }
    addBeam(P.x, P.y, head.x, head.y, '#c874ff', 9, 0.26); addBeam(head.x, head.y, tail.x, tail.y, '#e89eff', 7, 0.22); sfx('laser');
    for (let i = 0; i < D.segs.length; i++) if (D.segs[i].alive) damageSeg(D.segs[i], baseD * 5.5, { col: '#d898ff', direct: true, quiet: true });
    addText(head.x, head.y - 32, '⚡ PULSAR BEAM!', '#d898ff', 18);
  }
  if (asc.timeFracture && (asc.fracCd -= dt) <= 0) {
    asc.fracCd = 10; asc.fracT = 2; sfx('chrono'); addRing(P.x, P.y, 12, 200, 0.45, '230,130,255', true);
    addText(P.x, P.y - 42, '⏳ TIME FRACTURE · 3× DMG!', '#e89eff', 18);
  }
  if (asc.apocalypse && P.moving && head && head.alive && (asc.apocCd -= dt) <= 0) {
    asc.apocCd = 0.45; let tg = head;
    for (let tries = 0; tries < 6; tries++) { const s = D.segs[(Math.random() * D.segs.length) | 0]; if (s && s.alive) { tg = s; break; } }
    addBeam(tg.x - 28, tg.y - 220, tg.x, tg.y, '#ffe878', 8, 0.22); addRing(tg.x, tg.y, 8, 80, 0.28, '255,230,115', true);
    damageSeg(tg, baseD * 7, { label: '☄️', col: '#ffe878', direct: true });
  }
  if (asc.skyfireNova > 0 && head && head.alive) {
    asc.skyNovaCd = (asc.skyNovaCd || 0) - dt;
    if (asc.skyNovaCd <= 0) {
      asc.skyNovaCd = 4.0;
      addRing(P.x, P.y, 16, 220, 0.48, '215,140,255', true); sfx('laser');
      for (let i = 0; i < D.segs.length; i++) if (D.segs[i].alive) damageSeg(D.segs[i], baseD * 2.4 * asc.skyfireNova, { col: '#e2a8ff', direct: true, quiet: i !== D.leader });
      addText(P.x, P.y - 44, '👑 SKYFIRE NOVA!', '#e8b8ff', 19);
    }
  }
  // Bloodline Pact: 12-segment Friendly Golden Mini-Wyrm fetches loot & breathes fire on the boss!
  if (asc.forbMiniWyrm) {
    if (!G.miniWyrm) {
      const segs = [];
      for (let i = 0; i < 12; i++) segs.push({ x: P.x - i * 10, y: P.y });
      G.miniWyrm = { x: P.x, y: P.y, segs, fireCd: 0.25, ang: 0 };
    }
    const mw = G.miniWyrm;
    let tx = P.x + Math.cos(G.time * 2.4) * 90, ty = P.y + Math.sin(G.time * 2.4) * 90;
    let loot = null, bestD = 360;
    for (let i = 0; i < G.pickups.length; i++) {
      const pk = G.pickups[i], it = ITEMS[pk.id];
      if (!it || it.slot === 'hazard') continue;
      const d = hyp(pk.x - mw.x, pk.y - mw.y);
      if (d < bestD) { bestD = d; loot = pk; }
    }
    if (loot) { tx = loot.x; ty = loot.y; }
    else if (head && head.alive && hyp(head.x - P.x, head.y - P.y) < 360) { tx = head.x + Math.cos(G.time * 3.5) * 65; ty = head.y + Math.sin(G.time * 3.5) * 65; }
    const dx = tx - mw.x, dy = ty - mw.y, d = hyp(dx, dy) || 1;
    const step = Math.min(d, 310 * dt);
    mw.x += (dx / d) * step; mw.y += (dy / d) * step; mw.ang = Math.atan2(dy, dx);
    mw.segs[0].x = mw.x; mw.segs[0].y = mw.y;
    for (let i = 1; i < mw.segs.length; i++) {
      const prev = mw.segs[i - 1], cur = mw.segs[i], sx = prev.x - cur.x, sy = prev.y - cur.y, sd = hyp(sx, sy) || 1;
      if (sd > 9) { cur.x = prev.x - (sx / sd) * 9; cur.y = prev.y - (sy / sd) * 9; }
    }
    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const pk = G.pickups[i], it = ITEMS[pk.id];
      if (it && it.slot !== 'hazard' && hyp(pk.x - mw.x, pk.y - mw.y) < 30 && giveItem(pk.id)) {
        addRing(pk.x, pk.y, 4, 34, 0.25, '255,225,90', true); G.pickups.splice(i, 1);
      }
    }
    if (head && head.alive && (mw.fireCd -= dt) <= 0 && hyp(head.x - mw.x, head.y - mw.y) < 280) {
      mw.fireCd = 0.45;
      addBeam(mw.x, mw.y, head.x, head.y, '#ffe46b', 6, 0.16);
      damageSeg(head, baseD * 2.2, { label: '🐉', col: '#ffe878', direct: true, quiet: true });
    }
  }
  // Mirror Army (4x Squad): 4 holographic stickmen fire synced bolts in diamond formation!
  if (asc.forbMirrorArmy && head && head.alive) {
    asc.mirrorArmyCd = (asc.mirrorArmyCd || 0) - dt;
    if (asc.mirrorArmyCd <= 0) {
      asc.mirrorArmyCd = 0.38;
      const offs = [[-36, 0], [36, 0], [0, -28], [0, 28]];
      for (const [ox, oy] of offs) {
        const ax = P.x + ox, ay = P.y + oy, ang = Math.atan2(head.y - ay, head.x - ax);
        spawnBullet(ang, ax, ay, 0.9);
      }
    }
  }
  // World-Soul Overdrive: continuous Aimed Orbital Sun-Beam scaling with Level^2 & melting Metal Vaults!
  if (asc.forbWorldSoul) {
    asc.worldSoulCd = (asc.worldSoulCd || 0) - dt;
    if (asc.worldSoulCd <= 0) {
      asc.worldSoulCd = 0.35;
      const lvScale = 1 + (G.level * G.level) * 0.06;
      const beamDmg = baseD * 1.4 * lvScale;
      if (head && head.alive) {
        addBeam(P.x, P.y, head.x, head.y, '#ffd84a', 11, 0.18);
        damageSeg(head, beamDmg, { label: '🔥SUN', col: '#ffe866', direct: true, quiet: true });
      }
      // Melt locked Metal Vaults within 320px!
      for (let i = G.chests.length - 1; i >= 0; i--) {
        const c = G.chests[i];
        if (c && c.locked && hyp(c.x - P.x, c.y - P.y) < 320) {
          addBeam(P.x, P.y, c.x, c.y, '#ffae38', 8, 0.18);
          c.hp -= Math.max(85, beamDmg * 0.25); c.flash = 0.15;
          if (c.hp <= 0) breakMetalChest(c);
          break;
        }
      }
    }
  }
}

// ============================================================ win / lose / upgrades UI
function showScreen(id) { document.querySelectorAll('.screen').forEach((s) => s.classList.remove('on')); if (id) $(id).classList.add('on'); }
function setPlayingClass(on) { document.body.classList.toggle('playing', on); }
function fmtTime(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }
function statsLine() { return `LVL ${G.level} (Best ${G.bestLevel}) · ${G.difficulty === 'hard' ? '💀 Hard' : '🔥 Normal'} &nbsp;·&nbsp; ⭐ ${Math.round(G.score).toLocaleString()} &nbsp;·&nbsp; ⏱ ${fmtTime(G.time)} &nbsp;·&nbsp; 🐉 ${G.kills}/${G.dragon ? G.dragon.segCount : SEGMENTS} &nbsp;·&nbsp; 🧰 ${G.opened}`; }
function recordRunStats(isDeath) {
  HISTORY.totalRuns++; HISTORY.totalKills += G.kills; HISTORY.totalChests += G.opened; if (isDeath) HISTORY.deaths++;
  if (G.score > HISTORY.bestScore) HISTORY.bestScore = Math.round(G.score);
  if (G.bestLevel > HISTORY.bestLevel) HISTORY.bestLevel = G.bestLevel; saveHistory();
}
function winGame() {
  if (G.state === 'ending' || G.state === 'win') return;
  G.score += 500 * G.level * Math.pow(2, G.gambleStreak || 0);
  if (G.level + 1 > G.bestLevel) { G.bestLevel = G.level + 1; try { localStorage.setItem('dragon_run_best_lvl', String(G.bestLevel)); } catch (e) { /* ignore */ } }
  const DM = window.DRAGON_META;
  G.ghostBeat = false;
  if (DM) {
    let sh = DM.calcRunShards(G, true);
    if (G.ghostPath && G.ghostPath.length >= 2) {
      G.ghostPath.push([G.time, G.player ? G.player.x : 0, G.player ? G.player.y : 0]);
      const gr = DM.saveGhostRun(G.level, G.time, G.ghostPath);
      if (gr && gr.beatPrev) { G.ghostBeat = true; sh += 75; }
    }
    G.lastShardsEarned = sh;
    DM.addShards(sh);
  }
  const hasJournal = window.DRAGON_JOURNAL && window.DRAGON_JOURNAL.loadCollection().length > 0;
  if (G.level >= 90 && hasJournal && DM) DM.markHorizonUnlocked();
  const nu = checkCharUnlocks(G.level); recordRunStats(false); renderCharGrid(); syncMetaUI();
  G.state = 'ending'; G.endKind = 'win'; G.endT = 1.6; sfx('win'); shake(12);
  banner(`🏆 LEVEL ${G.level} CLEARED!${G.ghostBeat ? ' · 👻 GHOST BEATEN (+75🔥)!' : ''}${nu.length ? ` · UNLOCKED ${nu[0].emoji} ${nu[0].name.toUpperCase()}!` : ''}`, 2.5);
}
function loseGame() {
  if (G.state === 'ending' || G.state === 'over') return;
  const DM = window.DRAGON_META;
  if (DM) {
    G.lastShardsEarned = DM.calcRunShards(G, false);
    DM.addShards(G.lastShardsEarned);
  }
  recordRunStats(true); syncMetaUI(); G.state = 'ending'; G.endKind = 'over'; G.endT = 1.1; sfx('lose'); shake(10);
  burst(G.player.x, G.player.y, 14, 42, ['#54a8ff', '#fff', '#2f6fd6'], 260, 1, 3.6, 300, true);
}
function finishEnding() {
  if (G.endKind === 'win') {
    G.state = 'win'; const nc = levelCfg(G.level + 1);
    const hasJournal = window.DRAGON_JOURNAL && window.DRAGON_JOURNAL.loadCollection().length > 0;
    if (G.level >= 90 && hasJournal) {
      G.horizonEnding = true;
      if (window.DRAGON_META) window.DRAGON_META.markHorizonUnlocked();
      const horizonId = 8001 + ((Math.random() * 1000) | 0);
      const hp = window.DRAGON_JOURNAL.getPage(horizonId);
      if (hp) { window.DRAGON_JOURNAL.savePageId(hp.id); G.lastFoundJournal = hp; }
      setTxt($('wintitle'), '🌅 THE HORIZON ENDING — FREE BEYOND LEVEL 90!');
      setTxt($('winsub'), `The 84 shackles shatter into sunlight! You & the Wyrm soar past the northern caldera rim over the Seven Seas. (Unlocked Horizon Journal ${hp ? hp.code : '#8001'} & 🐉 Dragon-Kin Hero!)`);
      setTxt($('nextbtn'), `▶ FLY BEYOND (ENDLESS LVL ${G.level + 1})`);
    } else {
      setTxt($('wintitle'), `🏆 LEVEL ${G.level} CLEARED!`);
      setTxt($('winsub'), `Keep your upgrades & items (+35% HP & +1 🧪) to face Level ${G.level + 1}: ${nc.name} (${nc.segs} scales)!`);
      setTxt($('nextbtn'), `▶ NEXT LEVEL (LVL ${G.level + 1})`);
    }
    const nextMult = Math.pow(2, (G.gambleStreak || 0) + 1);
    setTxt($('gamblebtn'), `🎲 DOUBLE OR NOTHING! (×${nextMult} REWARDS · +25% WYRM SPD)`);
    setTxt($('win-shards'), `🔥 +${G.lastShardsEarned || 0} Ember Shards earned${G.ghostBeat ? ' (incl. +75 👻 Ghost Rival Bonus!)' : ''}`);
    $('winstats').innerHTML = statsLine(); $('winstats').className = 'stats'; showScreen('victory');
  } else {
    G.state = 'over'; $('overstats').innerHTML = statsLine();
    setTxt($('over-shards'), `🔥 +${G.lastShardsEarned || 0} Ember Shards kept for Workshop!`);
    setTxt($('histBestScore'), Math.round(HISTORY.bestScore).toLocaleString()); setTxt($('histBestLevel'), String(HISTORY.bestLevel)); setTxt($('histDeaths'), String(HISTORY.deaths));
    showScreen('gameover');
  }
  syncMetaUI(); renderCharGrid();
  $('banner').classList.remove('on');
  try { window.dispatchEvent(new CustomEvent('dragonrun:runend', { detail: { kind: G.endKind, victory: G.endKind === 'win', score: Math.round(G.score || 0), level: G.level || 1, charId: (G.player && G.player.charId) || G.charId || 'default', opened: G.opened || 0, diff: G.difficulty || 'normal', daily: G.seedMode === 'daily' } })); } catch (e) { /* ignore */ }
}
function startGame() { if (window.__onlineLocked) return; newGame(false, false); G.state = 'playing'; showScreen(null); setPlayingClass(true); updateHUD(true); }
function nextLevel(isGamble) {
  if (window.__onlineLocked) return; G.level = (G.level || 1) + 1;
  G.gambleStreak = isGamble === true ? (G.gambleStreak || 0) + 1 : 0;
  if (G.level > G.bestLevel) { G.bestLevel = G.level; try { localStorage.setItem('dragon_run_best_lvl', String(G.bestLevel)); } catch (e) { /* ignore */ } }
  newGame(false, true); G.state = 'playing'; showScreen(null); setPlayingClass(true); updateHUD(true);
  if (G.gambleStreak > 0) banner(`🎲 GAMBLE SHRINE ACTIVE! ×${Math.pow(2, G.gambleStreak)} CHESTS & SHARDS · FASTER DRAGON!`, 3.0);
}
function drawCard(isVault) {
  const ups = getUpgrades(), key = isVault ? 'vaultDeck' : 'deck'; let deck = G[key];
  if (!deck || !deck.length) {
    deck = []; for (let i = 0; i < ups.length; i++) if (isVault ? ups[i].tier === 'mythic' : ups[i].tier !== 'mythic') deck.push(i);
    if (!deck.length) for (let i = 0; i < ups.length; i++) deck.push(i);
    shuf(deck, Math.random); G[key] = deck;
  }
  return deck.pop();
}
function drawAscCard(topOnly) {
  const pool = getAscUpgrades(G.level); if (!pool.length) return null;
  const maxTier = Math.min(6, Math.floor(G.level / 15));
  const sub = topOnly ? pool.filter((u) => u.ascTier === maxTier) : pool;
  if (!G.ascDeck || !G.ascDeck.length || topOnly) {
    const ids = (sub.length ? sub : pool).map((u) => u.id);
    shuf(ids, Math.random);
    if (topOnly) return findUpgradeById(ids[0]);
    G.ascDeck = ids;
  }
  return findUpgradeById(G.ascDeck.pop()) || pool[0];
}
function tierLabel(tier) {
  if (tier === 'forbidden') return '🌌 FORBIDDEN RELIC';
  if (tier && tier.startsWith('asc')) { const n = Number(tier.slice(3)); return (window.ASCENSION_TIERS && window.ASCENSION_TIERS[n] && window.ASCENSION_TIERS[n].badge) || `✨ TIER ${n}`; }
  return tier === 'mythic' ? '👑 MYTHIC · TOP 20%' : tier === 'rare' ? '★ RARE' : 'COMMON';
}
function showUpgrade() {
  const ups = getUpgrades(), mode = G.pendingQueue.length ? G.pendingQueue[0] : 1;
  const isMilestone = mode === 3, isVault = mode === 2, ascAvail = G.level >= 15 && getAscUpgrades(G.level).length >= 2;
  const fateDice = !!(G.asc && G.asc.forbFateDice);
  let pair = null;
  if (isMilestone && ascAvail) {
    const maxTier = Math.min(6, Math.floor(G.level / 15)), top = shuf(getAscUpgrades(G.level).filter((u) => u.ascTier === maxTier), Math.random);
    pair = fateDice && top.length >= 3 ? [top[0], top[1], top[2]] : [top[0], top[1] || top[0]];
    G.offers = pair.map((_, idx) => idx);
  } else if (ascAvail && (isVault || Math.random() < 0.72)) {
    const a = drawAscCard(isVault); let b = drawAscCard(isVault);
    if (!b || b.id === a.id) b = getAscUpgrades(G.level).find((u) => u.id !== a.id) || a;
    pair = [a, b];
    if (fateDice) {
      let c = drawAscCard(isVault);
      if (!c || c.id === a.id || c.id === b.id) c = getAscUpgrades(G.level).find((u) => u.id !== a.id && u.id !== b.id) || a;
      pair.push(c);
    }
    G.offers = pair.map((_, idx) => idx);
  } else {
    const a = drawCard(isVault); let b = drawCard(isVault);
    if (b === a) { const alt = drawCard(isVault); G[isVault ? 'vaultDeck' : 'deck'].unshift(b); b = alt; }
    G.offers = [a, b]; pair = [ups[a], ups[b]];
    if (fateDice) {
      let c = drawCard(isVault);
      if (c === a || c === b) { const alt = drawCard(isVault); if (alt !== a && alt !== b) c = alt; }
      G.offers.push(c); pair.push(ups[c]);
    }
  }
  G.offerObjs = pair;
  const maxTier = Math.min(6, Math.floor(G.level / 15)), tInfo = window.ASCENSION_TIERS && window.ASCENSION_TIERS[maxTier];
  setTxt($('upTitle'), isMilestone ? `✨ Ascension Tier ${maxTier} Unlocked!` : (isVault ? '🔐 Colored Vault Unlocked!' : (pair[0].ascTier ? '⚡ Ascended Relic Found!' : '🧰 Treasure Found!')));
  setTxt($('upSub'), fateDice ? '🎲 Fate-Breaker Dice: Choose 1 & automatically claim a BONUS 2nd relic!' : (isMilestone && tInfo ? `${tInfo.name} — Choose your Ascension Power!` : (isVault ? (pair[0].ascTier ? 'Ascension Vault — 2× POWER BONUS!' : 'Top 20% MYTHIC Relics — 2× POWER BONUS!') : (pair[0].ascTier ? 'High-Level Ascension Relics (Levels 15–90+)' : 'Choose one relic upgrade (Common & Rare)'))));
  const box = $('cards'); box.innerHTML = '';
  pair.forEach((u, i) => {
    const have = G.picks[u.id] || 0, tier = u.tier || 'common', el = document.createElement('button');
    el.className = `card tier-${tier}`;
    el.innerHTML = `<span class="tier"></span><span class="em"></span><span class="nm"></span><span class="ds"></span><span class="lv"></span><span class="ky">KEY ${i + 1}</span>`;
    el.querySelector('.tier').textContent = tierLabel(tier); el.querySelector('.em').textContent = u.emoji;
    el.querySelector('.nm').textContent = (isVault ? '2× ' : '') + u.name; el.querySelector('.ds').textContent = u.desc;
    el.querySelector('.lv').textContent = isVault ? 'Vault Bonus: Applies TWICE!' : (have ? `Stacked ×${have}` : (u.ascTier ? `Tier ${u.ascTier} Ascension` : 'New Relic'));
    el.addEventListener('click', () => pickUpgrade(i)); box.appendChild(el);
  });
  G.modalT = performance.now(); G.state = 'upgrade'; showScreen('upmodal'); $('banner').classList.remove('on'); input.mouseDown = false;
}
function applyUpgrade(up) {
  const st = G.stats, P = G.player, oldS = st.shieldMax;
  try { up.apply(st, G); } catch (e) { console.warn('upgrade failed', up && up.id, e); }
  sanitizeStats(st); if (st.shieldMax > oldS) P.shield += st.shieldMax - oldS;
  P.hp = Math.min(P.hp, st.maxHp); G.picks[up.id] = (G.picks[up.id] || 0) + 1; checkSynergies(); renderUpgradeChips();
}
function drawSingleUpgrade(mode) {
  const ups = getUpgrades(), isMilestone = mode === 3, isVault = mode === 2, ascAvail = G.level >= 15 && getAscUpgrades(G.level).length >= 2;
  if (isMilestone && ascAvail) {
    const maxTier = Math.min(6, Math.floor(G.level / 15)), top = shuf(getAscUpgrades(G.level).filter((u) => u.ascTier === maxTier), Math.random);
    return top[0] || drawAscCard(true);
  }
  if (ascAvail && (isVault || Math.random() < 0.72)) return drawAscCard(isVault);
  return ups[drawCard(isVault)];
}
function boostPowerBar(up, mult) {
  const pb = G.powerBar || (G.powerBar = makeDefaultPowerBar());
  const w = up.ascTier ? 3.5 : (up.tier === 'mythic' ? 2.5 : (up.tier === 'rare' ? 1.5 : 1));
  const gain = Math.round(w * mult * 10) / 10;
  const perRank = 12;
  const oldRank = Math.floor(pb.pts / perRank) + 1;
  const oldPct = (pb.pts % perRank) / perRank * 100;
  pb.pts += gain;
  const newRank = Math.floor(pb.pts / perRank) + 1;
  const newPct = (pb.pts % perRank) / perRank * 100;
  pb.rank = newRank;
  pb.prevPct = newRank > oldRank ? 0 : oldPct;
  pb.curPct = Math.max(pb.prevPct + 2, newPct || (newRank > oldRank ? 100 : 0));
  if (pb.curPct > 100) pb.curPct = 100;
  pb.goldAlpha = 1;
  pb.lastGain = gain;
  pb.lastLabel = `${mult > 1 ? '2× ' : ''}${up.emoji} ${up.name}`;
}
function spawnChestReveal(x, y, up, mult) {
  if (!G.chestReveals) G.chestReveals = [];
  const col = up.ascTier ? '#ffe878' : (up.tier === 'mythic' ? '#f3b8ff' : (up.tier === 'rare' ? '#6de8ff' : '#ffd858'));
  G.chestReveals.push({ x, y, emoji: up.emoji, name: (mult > 1 ? '2× ' : '') + up.name, col, mult, t: 0, dur: 1.55 });
  if (G.chestReveals.length > 6) G.chestReveals.shift();
  addRing(x, y, 6, 68, 0.55, up.tier === 'mythic' ? '243,184,255' : '255,220,90');
  burst(x, y, 24, 18, ['#fff8c8', '#ffd84a', col], 170, 0.85, 3.2, 220, true);
}
function claimPendingUpgrade() {
  while (G.pending > 0 && G.state === 'playing') {
    const raw = G.pendingQueue.length ? G.pendingQueue.shift() : 1;
    const isObj = raw && typeof raw === 'object';
    const mode = isObj ? (raw.mode || 1) : raw, mult = mode === 2 ? 2 : 1;
    const rx = isObj && Number.isFinite(raw.x) ? raw.x : G.player.x;
    const ry = isObj && Number.isFinite(raw.y) ? raw.y : G.player.y;
    const up = drawSingleUpgrade(mode);
    if (!up) { G.pending = Math.max(0, G.pending - 1); continue; }
    for (let k = 0; k < mult; k++) applyUpgrade(up);
    boostPowerBar(up, mult);
    spawnChestReveal(rx, ry, up, mult);
    grantPetPowerUp();
    let bonusUp = null;
    if (G.asc && G.asc.forbFateDice) {
      bonusUp = drawSingleUpgrade(mode);
      if (bonusUp) {
        for (let k = 0; k < mult; k++) applyUpgrade(bonusUp);
        boostPowerBar(bonusUp, mult);
        spawnChestReveal(rx + 26, ry - 10, bonusUp, mult);
      }
    }
    G.pending = Math.max(0, G.pending - 1);
    G.lastClaimed = { id: up.id, name: up.name, tier: up.tier || 'common', ascTier: up.ascTier || 0, mode, mult, bonusId: bonusUp ? bonusUp.id : null };
    sfx('pick');
    const prefix = mult > 1 ? '2× ' : '';
    addText(G.player.x, G.player.y - 40, prefix + up.emoji + ' ' + up.name + (bonusUp ? ` + 🎲 ${bonusUp.emoji}` : ''), up.ascTier ? '#ffe878' : (up.tier === 'mythic' ? '#f3b8ff' : '#ffe066'), mult > 1 ? 18 : 16);
    banner(`${prefix}${up.emoji} ${up.name} — ${up.desc}${bonusUp ? ` (+🎲 ${bonusUp.emoji} ${bonusUp.name})` : ''}`, 2.1);
  }
  updateHUD(true);
}
function pickUpgrade(i) {
  if (G.state !== 'upgrade' || !G.offers || performance.now() - G.modalT < 350) return;
  const offers = G.offerObjs || [];
  const up = offers[i] || getUpgrades()[G.offers[i]], mode = G.pendingQueue.length ? G.pendingQueue.shift() : 1, mult = mode === 2 ? 2 : 1;
  for (let k = 0; k < mult; k++) applyUpgrade(up);
  // Fate-Breaker Dice: automatically claim the next unpicked offer as a bonus 2nd upgrade!
  let bonusUp = null;
  if (G.asc && G.asc.forbFateDice && offers.length >= 2) {
    bonusUp = offers[(i + 1) % offers.length];
    if (bonusUp) for (let k = 0; k < mult; k++) applyUpgrade(bonusUp);
  }
  G.pending = Math.max(0, G.pending - 1); sfx('pick');
  addText(G.player.x, G.player.y - 40, (mult > 1 ? '2× ' : '') + up.emoji + ' ' + up.name + (bonusUp ? ` + 🎲 ${bonusUp.emoji}` : ''), up.ascTier ? '#ffe878' : (up.tier === 'mythic' ? '#f3b8ff' : '#ffe066'), mult > 1 ? 18 : 16);
  G.offers = null; G.offerObjs = null; G.player.invul = Math.max(G.player.invul, 0.8);
  if (G.pending > 0) { showUpgrade(); return; }
  G.state = 'playing'; showScreen(null); updateHUD(true);
}
function renderUpgradeChips() {
  const box = $('upgrades'); if (!box) return; box.innerHTML = '';
  const rk = { forbidden: -10, asc6: -6, asc5: -5, asc4: -4, asc3: -3, asc2: -2, asc1: -1, mythic: 0, rare: 1, common: 2 }, active = []; let total = 0;
  for (const id in G.picks) { const cnt = G.picks[id] | 0; if (cnt <= 0) continue; const u = findUpgradeById(id); if (u) { total += cnt; active.push({ u, cnt, r: rk[u.tier || 'common'] ?? 2 }); } }
  active.sort((a, b) => a.r - b.r || b.cnt - a.cnt);
  const exp = !!G._upgradesExpanded, shown = exp ? active : active.slice(0, 4);
  box.classList.toggle('expanded', exp);
  for (const { u, cnt } of shown) {
    const el = document.createElement('div'); el.className = `chip tier-${u.tier || 'common'}`; el.title = `[${(u.tier || 'common').toUpperCase()}] ${u.name} — ${u.desc}`;
    el.textContent = u.emoji; const b = document.createElement('b'); b.textContent = '×' + cnt; el.appendChild(b); box.appendChild(el);
  }
  const hidden = active.length - shown.length;
  if (hidden > 0 || (exp && active.length > 4)) {
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'chip chip-more';
    btn.title = exp ? 'Collapse power-ups bar' : `Show all ${active.length} relics (${total} total stacks)`;
    btn.textContent = exp ? '▲ Hide' : `⚡ +${hidden} (${total}×)`;
    btn.addEventListener('click', (e) => { e.stopPropagation(); G._upgradesExpanded = !G._upgradesExpanded; renderUpgradeChips(); });
    box.appendChild(btn);
  }
}
function renderKeyRing() {
  const box = $('keyring'), P = G.player; if (!box || !P || !P.keys) return; box.innerHTML = '';
  for (const k of KEY_COLOR_IDS) {
    const cnt = P.keys[k] || 0; if (cnt <= 0) continue; const kc = KEY_COLORS[k], el = document.createElement('span');
    el.className = 'keypill'; el.style.borderColor = kc.col; el.style.color = kc.hi;
    el.title = `${kc.name} Key — walk up to a ${kc.name} Metal Vault to unlock!`; el.textContent = `🔑${cnt > 1 ? '×' + cnt : ''}`; box.appendChild(el);
  }
}
function setTxt(el, v) { if (el && el._v !== v) { el._v = v; el.textContent = v; } }
function setW(el, p) { if (!el) return; const v = Math.round(clamp(p, 0, 1) * 1000) / 10 + '%'; if (el._w !== v) { el._w = v; el.style.width = v; } }
let hudTick = 0;
function updateHUD(force) {
  if (!force && (++hudTick & 3) !== 0) return;
  const P = G.player, st = G.stats, D = G.dragon, lcfg = curLvl(); if (!P || !D) return;
  setW($('hpfill'), P.hp / st.maxHp); setW($('shieldfill'), st.shieldMax > 0 ? P.shield / st.shieldMax : 0);
  setTxt($('hptext'), Math.ceil(P.hp) + ' / ' + Math.round(st.maxHp) + (P.shield > 0.5 ? '  🛡' + Math.ceil(P.shield) : ''));
  const dashReady = P.dashCd <= 0;
  setW($('dashfill'), dashReady ? 1 : 1 - P.dashCd / DASH_CD);
  setTxt($('dashtext'), P.poisonT > 0 ? `☠️ POISON ${P.poisonT.toFixed(1)}s` : (P.curseFuryT > 0 ? `🩸 2× CURSE ${P.curseFuryT.toFixed(1)}s` : (P.furyT > 0 ? `⚡ FURY ${P.furyT.toFixed(1)}s` : (dashReady ? '💨 DASH READY [SPACE]' : `DASH ${P.dashCd.toFixed(1)}s`))));
  const pb = G.powerBar;
  if (pb && $('powerfill')) {
    setW($('powerfill'), pb.curPct / 100);
    const pg = $('powergold');
    if (pg) {
      pg.style.left = pb.prevPct.toFixed(1) + '%';
      pg.style.width = Math.max(0, pb.curPct - pb.prevPct).toFixed(1) + '%';
      pg.style.opacity = pb.goldAlpha.toFixed(3);
    }
    if ($('powerbar')) $('powerbar').classList.toggle('glow', pb.goldAlpha > 0.08);
    let totalPicks = 0; for (const k in G.picks) totalPicks += G.picks[k] | 0;
    setTxt($('powertext'), pb.goldAlpha > 0.35 && pb.lastLabel ? `⚡ +${pb.lastGain} · ${pb.lastLabel}` : `⚡ POWER LV ${pb.rank} · ${totalPicks} RELICS`);
  }
  if ($('dashbtn')) $('dashbtn').classList.toggle('cd', !dashReady);
  if ($('potionbtn')) $('potionbtn').classList.toggle('empty', P.potions <= 0); setTxt($('potioncnt'), String(P.potions));
  const ib = $('itembtn'), activeIt = P.itemId && ITEMS[P.itemId] ? ITEMS[P.itemId] : null;
  const bossMorphAvail = !activeIt && G.asc && G.asc.forbBossMorph;
  const bossMorphReady = bossMorphAvail && (G.asc.bossMorphCd || 0) <= 0;
  if (ib) {
    ib.classList.toggle('empty', (!activeIt || P.itemCount <= 0) && !bossMorphReady);
    ib.title = activeIt ? `${activeIt.name}: ${activeIt.desc} [E]` : (bossMorphAvail ? `👑 Boss-Swap Crown: Golden Dragon Morph [E]${bossMorphReady ? ' (READY)' : ` (${Math.ceil(G.asc.bossMorphCd)}s)`}` : 'No Tactical Item [E]');
  }
  setTxt($('itemicon'), activeIt ? activeIt.emoji : (bossMorphAvail ? '👑' : '💣'));
  setTxt($('itemcnt'), activeIt ? String(P.itemCount || 0) : (bossMorphAvail ? (bossMorphReady ? 'GO' : `${Math.ceil(G.asc.bossMorphCd)}s`) : '0'));
  setTxt($('dname'), `LVL ${G.level} · ${lcfg.name}`);
  let sum = 0; for (const s of D.segs) if (s.alive) sum += s.hp;
  setW($('dfill'), sum / D.totalMax); setTxt($('dtext'), `${D.aliveCount}/${D.segCount || SEGMENTS} · ${fmtNum(sum)} HP`); setTxt($('chestcount'), '🧰 ' + G.opened);
  const fb = $('fpbadge'); if (fb) { fb.classList.toggle('on', G.fp.active); if (G.fp.active) setTxt(fb, G.fp.locked ? '👁️ 3D GAUNTLET (LOCKED)' : `👁️ FIRST-PERSON · ${Math.ceil(G.fp.t)}s [V]`); }
  const fxb = $('fxbadge'), fx = G.fx;
  if (fxb && fx) {
    const tlv = G.dragonTamer ? ` · LV.${G.dragonTamer}` : '';
    const txt = fx.drone.active ? `🛰️ DRONE STRIKES: ${fx.drone.shots} · ${Math.ceil(fx.drone.t)}s [CLICK/SPACE]`
      : fx.swap.active ? `🔥 BE THE DRAGON${tlv} · ${Math.ceil(fx.swap.t)}s (⛩️ ${fx.swap.totems.filter((t) => t.alive).length} MYTHIC)`
      : fx.riderT > 0 ? `🐉 DRAGON-RIDER${tlv} · ${Math.ceil(fx.riderT)}s [SPACE BREATH · FLY NORTH 🧭]` : fx.floodWarn > 0 ? `🌋 MAGMA FLOOD IN ${Math.ceil(fx.floodWarn)}s!`
      : fx.floodT > 0 ? `🌋 MAGMA FLOOD · ${Math.ceil(fx.floodT)}s (DASH ISLANDS!)` : fx.eclipseT > 0 ? `🔦 VOLCANIC ECLIPSE · ${Math.ceil(fx.eclipseT)}s`
      : fx.chronoT > 0 ? `⏳ BULLET-TIME · ${Math.ceil(fx.chronoT)}s` : fx.titanT > 0 ? `🦖 TITAN MODE · ${Math.ceil(fx.titanT)}s`
      : fx.mirrorT > 0 ? `🪞 MIRROR (REVERSED · 2× DMG) · ${Math.ceil(fx.mirrorT)}s` : fx.grappleT > 0 ? `🪝 LAVA GRAPPLE · ${Math.ceil(fx.grappleT)}s [SPACE]`
      : fx.clone ? `👥 SHADOW CLONE · ${Math.ceil(fx.clone.life)}s`
      : (P.dragonBlood > 0 && P.dragonBloodT > 0) ? `🩸 DRAGONBLOOD FURY +${P.dragonBlood * 15}% DMG · ${Math.ceil(P.dragonBloodT)}s` : '';
    fxb.classList.toggle('on', !!txt); if (txt) setTxt(fxb, txt);
  }
  const ph = $('dphase');
  if (ph) {
    const m = D.flight.mode;
    const [txt, cls] = (m === 'takeoff' || m === 'soar' || m === 'ride_fly') ? ['🪽 AIRBORNE', 'air'] : (m === 'telegraph' || m === 'dive') ? ['⚠ DIVE!', 'air'] : m === 'recover' ? ['💫 STAGGERED', 'stun'] : sum / D.totalMax <= 0.35 ? ['🔥 FRENZY', 'air'] : ['GROUND', ''];
    setTxt(ph, txt); if (ph._c !== cls) { ph._c = cls; ph.className = cls; }
  }
  const jp = $('jumpcharges'), jb = $('jumpbtn');
  if (jp && P.jumpCd) {
    const readyCnt = P.jumpCd.filter((c) => c <= 0).length, sig = P.jumpCd.map((c) => (c <= 0 ? '1' : '0')).join('');
    if (jp._sig !== sig) { jp._sig = sig; jp.innerHTML = P.jumpCd.map((c) => `<span class="jump-pip${c <= 0 ? '' : ' cd'}"></span>`).join(''); }
    if (jb) jb.classList.toggle('empty', readyCnt === 0); setTxt($('jumpcnt'), String(readyCnt));
  }
}
function applyGraphicsSetting() { maxDpr = SETTINGS.graphics === 'low' ? 0.78 : SETTINGS.graphics === 'medium' ? 0.95 : 1.15; resize(); }
function syncSettingsUI() {
  if ($('sfxVol')) $('sfxVol').value = String(SETTINGS.sfxVolume); if ($('sfxVal')) $('sfxVal').textContent = Math.round(SETTINGS.sfxVolume * 100) + '%';
  if ($('graphicsQual')) $('graphicsQual').value = SETTINGS.graphics; if ($('showMinimap')) $('showMinimap').value = String(!!SETTINGS.showMinimap);
  if ($('showCombo')) $('showCombo').value = String(!!SETTINGS.showCombo);
}
function openSettings() { syncSettingsUI(); showScreen('settings'); }
function saveSettingsFromUI() {
  if ($('sfxVol')) SETTINGS.sfxVolume = clamp(parseFloat($('sfxVol').value) || 0, 0, 1);
  if ($('graphicsQual')) SETTINGS.graphics = $('graphicsQual').value || 'high';
  if ($('showMinimap')) SETTINGS.showMinimap = $('showMinimap').value === 'true';
  if ($('showCombo')) SETTINGS.showCombo = $('showCombo').value === 'true';
  saveSettings(); applyGraphicsSetting(); showScreen(G.state === 'paused' ? 'pause' : null);
}
function togglePause() { if (G.state === 'playing') { G.state = 'paused'; showScreen('pause'); } else if (G.state === 'paused') { G.state = 'playing'; showScreen(null); } }
function toggleMute() { muted = !muted; $('mutebtn').textContent = muted ? '🔇' : '🔊'; }
function setDifficulty(d) {
  G.difficulty = d === 'hard' ? 'hard' : 'normal';
  if ($('diff-normal')) $('diff-normal').classList.toggle('active', G.difficulty === 'normal');
  if ($('diff-hard')) $('diff-hard').classList.toggle('active', G.difficulty === 'hard');
}

G.debug = {
  god: false,
  killDragon() { for (const s of G.dragon.segs.slice().reverse()) if (s.alive) killSeg(s); },
  openAllChests() { for (const c of G.chests.slice()) openChest(c); },
  openNearestChest() { let b = null, bd = 1e9; for (const c of G.chests) { const d = hyp(c.x - G.player.x, c.y - G.player.y); if (d < bd) { bd = d; b = c; } } if (b) openChest(b); return !!b; },
  killHead() { const s = G.dragon.segs[G.dragon.leader]; if (s && s.alive) damageSeg(s, 1e6); },
  setHp(n) { G.player.hp = n; },
  damagePlayer(n) { G.player.invul = 0; G.player.dashInvul = 0; hurtPlayer(n); },
  teleportToNode(id) { const p = nodePos(id); G.player.x = p.x; G.player.y = p.y; },
  give(idx) { applyUpgrade(getUpgrades()[idx]); },
  giveAsc(id) { const u = findUpgradeById(id); if (u) applyUpgrade(u); return !!u; },
  giveForbidden(id) { return applyForbiddenRelic(id); },
  giveItem(id) { return giveItem(id); }, usePotion() { return usePotion(); }, useItem() { return useActiveItem(); },
  nextLevel(gamble) { nextLevel(gamble === true); },
  nextLevelGamble() { nextLevel(true); },
  setLevel(n) { G.level = Math.max(1, n | 0); newGame(false, true); G.state = 'playing'; showScreen(null); setPlayingClass(true); updateHUD(true); },
  toggleFP(force) { return toggleFirstPerson(force); }, triggerAnomaly(id) { return triggerAnomaly(id); }, fireDroneStrike(wx, wy) { return fireDroneStrike(wx, wy); },
  openWizard() { return openWizardModal(); }, pickWizardChest(i, k, r) { return pickWizardChest(i, k, r); }, leaveWizard() { return leaveWizardIsland(); },
  openWorkshop(ret) { return openWorkshopModal(ret); }, closeWorkshop() { return closeWorkshopModal(); },
  openAltar() { return openAltarModal(); }, acceptAltar() { return acceptCursedPact(); }, leaveAltar() { return leaveAltar(); },
  downloadRunCard() { return downloadRunCard(); }, boostAdrenalineChain(r) { return boostAdrenalineChain(r); }, trackBounty(k, v, a) { return trackBounty(k, v, a); },
  showJournal(id) { return window.DRAGON_JOURNAL ? showJournalPage(window.DRAGON_JOURNAL.getPage(id), false) : false; },
  spawnWindPage(ev) { return spawnWindJournalPage(ev); },
  spawnKey(col) { return spawnPickup(G.player.x + 56, G.player.y, 'key_' + (col || 'ruby'), true); },
  spawnMetalChest(col) { const c = makeChest(G.player.x + 84, G.player.y, col || 'ruby'); G.chests.push(c); return c; },
  spawnMinion(type) { return spawnMinion(type); }, jump() { return triggerJump(); }, selectCharacter(id) { return selectCharacter(id); },
  unlockAllChars() { for (const id of CHAR_IDS) if (!HISTORY.unlockedChars.includes(id)) HISTORY.unlockedChars.push(id); saveHistory(); renderCharGrid(); },
  setSeedMode(mode, str) { G.seedMode = mode; G.customSeedStr = str || ''; },
  SETTINGS, HISTORY, CHARACTERS, skipGrace() { G.grace = 0; }, pickOffer(i) { G.modalT = 0; pickUpgrade(i); }, start() { startGame(); },
  enterDarkSide() { enterDarkSide(); }, exitDarkSide() { exitDarkSide(); }, merchantTrade(k) { return merchantTrade(k); },
  setPuzzleTotal(n) { return window.DRAGON_JOURNAL ? window.DRAGON_JOURNAL.setPuzzleTotal(n) : 0; }, startArchitect() { return startArchitectBoss(); },
  triggerFlight() { G.grace = 0; G.dragon.flight.unlocked = true; return startDragonFlight(G.dragon); },
  dash() { return triggerDash(); }, setDifficulty(d) { setDifficulty(d); }, input,
  sim(secs, fn) { const n = Math.round(secs * 60); for (let i = 0; i < n && (G.state === 'playing' || G.state === 'ending'); i++) { if (fn) fn(G, i); update(1 / 60); if (G.state === 'upgrade') G.debug.pickOffer(0); } return G.state; },
};

G.fn = {
  fireVolley, spawnBullet, updateBullets, explode, chainFrom, hurtPlayer, damageSeg, damageChest, killSeg,
  updatePlayer, updateDragon, retractDragon, applyUpgrade, getUpgrades, getAscUpgrades, getForbiddenRelics, applyForbiddenRelic, findUpgradeById, sanitizeStats, dragonSpeed,
  pickAutoTarget, update, updateBridges, updateAnomalies, makeChest, openChest, unlockMetalChest, breakMetalChest,
  toggleFirstPerson, triggerAnomaly, fireDroneStrike, triggerDash, triggerJump, startDragonFlight,
  usePotion, useActiveItem, giveItem, nextLevel, spawnMinion, damageMinion, addCombo, checkBossPhases, isSolidTile, walkable,
  checkSynergies, styleRank, distField, ascPowerMult, spawnPickup, spawnPoisonPickup, hitPoisonOrb, updatePickups, fmtNum,
  tamerStats, devourMinion, crushVaultWithDragon, triggerSwapSelfCrash, fireRiderBreath, openWizardModal, pickWizardChest, leaveWizardIsland, showJournalPage, closeJournalModal, openJournalCodex,
  awardFieldJournal, spawnWindJournalPage, updateJournalDrops,
  openWorkshopModal, closeWorkshopModal, openAltarModal, acceptCursedPact, leaveAltar, downloadRunCard, buildRunCardSummary, boostAdrenalineChain, trackBounty, activeCosmetic, SYNERGIES,
};

function updateBridges(dt) {
  const M = G.M, P = G.player; if (!M || !M.bridges || !M.bridges.length) return;
  // Chronos Eraser freezes all shifting bridges permanently solid!
  if (G.asc && G.asc.forbChronos) {
    for (const b of M.bridges) { b.state = 'up'; b.open = false; b.shift = 0; b.warnFrac = 0; }
    return;
  }
  const tr = 0.36;
  for (const b of M.bridges) {
    const u = (G.time + b.phase) % b.cycle, upDur = Math.max(1.2, b.cycle - b.warnDur - b.downDur);
    if (u < upDur) { b.state = 'up'; b.open = false; b.shift = 0; b.warnFrac = 0; b.warned = false; }
    else if (u < upDur + b.warnDur) {
      b.state = 'warn'; b.open = false; b.shift = 0; b.warnFrac = (u - upDur) / b.warnDur;
      if (!b.warned) { b.warned = true; if (P && (b.cx - P.x) ** 2 + (b.cy - P.y) ** 2 < 260 * 260) sfx('bridge'); }
      if (P && Math.random() < dt * 5 && (b.cx - P.x) ** 2 + (b.cy - P.y) ** 2 < 320 * 320) addPart({ x: b.cx + rnd(-22, 22), y: b.cy + rnd(-22, 22), z: 2, vx: rnd(-10, 10), vy: rnd(-10, 10), vz: rnd(26, 60), life: 0.35, max: 0.35, col: Math.random() < 0.5 ? '#ffaa22' : '#ff4d12', size: 2.5, grav: -30, glow: true });
    } else {
      const dT = u - (upDur + b.warnDur); b.state = 'down'; b.warnFrac = 0;
      b.shift = dT < tr ? dT / tr : (dT > b.downDur - tr ? Math.max(0, (b.downDur - dT) / tr) : 1); b.open = b.shift > 0.38;
    }
  }
  const skip = (P && (P.z || 0) > 6) || (G.fx && (G.fx.riderT > 0 || G.fx.swap.active || G.fx.drone.active));
  if (P && !P.dead && !skip && P.dashT <= 0 && !walkable(M, P.x, P.y, false) && walkable(M, P.x, P.y, true)) {
    const bi = M.bridgeMap[Math.floor((P.y - MARGIN) / T) * M.tw + Math.floor((P.x - MARGIN) / T)], br = bi >= 0 ? M.bridges[bi] : null;
    if (br && br.open) {
      const ax = nodeX(M, br.a), ay = nodeY(M, br.a), bx = nodeX(M, br.b), by = nodeY(M, br.b);
      if (P.dashInvul > 0) {
        const tid = (ax - P.x) * P.dashDirX + (ay - P.y) * P.dashDirY >= (bx - P.x) * P.dashDirX + (by - P.y) * P.dashDirY ? br.a : br.b;
        P.x = nodeX(M, tid); P.y = nodeY(M, tid); addText(P.x, P.y - 38, '💨 GAP LEAP!', '#7cf4ff', 16); addRing(P.x, P.y, 4, 36, 0.25, '110,235,255'); boostAdrenalineChain('GAP LEAP'); return;
      }
      const tid = hyp(ax - P.x, ay - P.y) <= hyp(bx - P.x, by - P.y) ? br.a : br.b, sx = P.x, sy = P.y;
      P.x = nodeX(M, tid); P.y = nodeY(M, tid); hurtPlayer(Math.round(20 * curLvl().dmgMult));
      burst(sx, sy, 6, 22, ['#ff6014', '#ffe066', '#ff2800'], 190, 0.55, 3.2, 200, true); addText(P.x, P.y - 38, '🔥 BRIDGE COLLAPSED!', '#ff8c3a', 17);
    }
  }
}

function updateEmbers(dt) {
  const target = SETTINGS.graphics === 'low' ? 10 : SETTINGS.graphics === 'medium' ? 16 : 22;
  while (G.embers.length < target) G.embers.push({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, s: 1.5 + Math.random() * 2.5, p: Math.random() * 6, par: 0.25 + Math.random() * 0.75 });
  if (G.embers.length > target) G.embers.length = target;
  for (const e of G.embers) { e.y -= e.v * dt; e.x += Math.sin(e.p * 0.7) * 0.008 * dt; if (e.y < -0.06) { e.y = 1.06; e.x = Math.random(); } e.p += dt * 1.8; }
}
function update(dt) {
  G.shake = Math.max(0, G.shake - 28 * dt); G.flash = Math.max(0, G.flash - dt * 2.4); updateEmbers(dt);
  if (G.state === 'title') { G.time += dt; if (G.M) { const cx = G.M.W * 0.5 + Math.cos(G.time * 0.25) * 130, cy = G.M.H * 0.5 + Math.sin(G.time * 0.19) * 85; G.cam.x = cx + SKX * cy; G.cam.y = SKY * cy - 10; } return; }
  const P = G.player, D = G.dragon, fx = G.fx; if (!P) return;
  const focus = (fx && fx.swap.active && D) ? D : P, f = Math.min(1, dt * 6.5);
  G.cam.x += (focus.x + SKX * focus.y - G.cam.x) * f; G.cam.y += (SKY * focus.y - 12 - G.cam.y) * f;
  if (G.bannerT > 0 && (G.bannerT -= dt) <= 0 && G.grace <= 0) $('banner').classList.remove('on');
  if (G.state === 'ending') { stepEffects(dt); if ((G.endT -= dt) <= 0) finishEnding(); return; }
  if (G.state !== 'playing') return;
  G.time += dt;
  G.ghostRecT = (G.ghostRecT || 0) + dt;
  if (G.ghostRecT >= 0.5 && G.ghostPath && G.ghostPath.length < 258) {
    G.ghostRecT = 0;
    G.ghostPath.push([G.time, P.x, P.y]);
  }
  if (G.fp.active && !G.fp.locked && (G.fp.t -= dt) <= 0) toggleFirstPerson(false);
  if (G.grace > 0) {
    if ((G.grace -= dt) > 0) { G.bannerT = 1; const t = `Level ${G.level} awakens in ` + Math.ceil(G.grace), b = $('banner'); if (b.textContent !== t) b.textContent = t; b.classList.add('on'); }
    else { banner(`🐉 ${curLvl().name} hunts!`, 2); sfx('roar'); }
  }
  const worldDt = dt * ((fx && fx.chronoT > 0) ? 0.25 : ((fx && fx.drone.active) ? 0.35 : 1));
  updateJump(dt); updateBridges(worldDt); if (G.state !== 'playing') return;
  updatePlayer(dt); if (G.state !== 'playing') return;
  updatePickups(dt); updateAnomalies(dt); if (G.state !== 'playing') return;
  updateDragon(fx && fx.swap.active ? dt * 1.45 : worldDt); if (G.state !== 'playing') return;
  checkBossPhases(); updateMinions(worldDt); if (G.state !== 'playing') return;
  updateFireballsAndHazards(fx && fx.swap.active ? dt : worldDt); if (G.state !== 'playing') return;
  updateBullets(dt); updateCombo(dt); updateDashTrail(dt);
  for (const c of G.chests) c.flash = Math.max(0, c.flash - dt);
  let openWood = 0; for (const c of G.chests) if (!c.locked) openWood++;
  if (openWood < 2) G.chestTimer = Math.min(G.chestTimer, 3);
  if ((G.chestTimer -= dt) <= 0) { if (openWood < 6) spawnChest(); G.chestTimer = 17; }
  if ((G.pickupTimer -= dt) <= 0) { spawnMapPickup(); G.pickupTimer = 13; }
  if (G.grace <= 0 && (G.poisonTimer -= dt) <= 0) { spawnPoisonPickup(); G.poisonTimer = 14; }
  updateScorch(dt);
  updateDarkSide(dt);
  updateArchitect(dt);
  updateChaos(dt);
  updatePet(dt);
  stepEffects(dt);
  if (G.pending > 0 && G.state === 'playing' && !(fx && (fx.swap.active || fx.drone.active || fx.riderT > 0))) claimPendingUpgrade();
  updateHUD();
}
function swapPop(arr, i) { const last = arr.pop(); if (i < arr.length) arr[i] = last; }
function stepEffects(dt) {
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i]; if ((p.life -= dt) <= 0) { swapPop(G.parts, i); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.grav * dt;
    if (p.z < 0 && p.grav > 0) { p.z = 0; p.vz *= -0.35; p.vx *= 0.7; p.vy *= 0.7; }
  }
  for (let i = G.texts.length - 1; i >= 0; i--) { const t = G.texts[i]; t.y += t.vy * dt * 0.5; if ((t.life -= dt) <= 0) swapPop(G.texts, i); }
  if (G.chestReveals && G.chestReveals.length) {
    for (let i = G.chestReveals.length - 1; i >= 0; i--) { if ((G.chestReveals[i].t += dt) >= G.chestReveals[i].dur) swapPop(G.chestReveals, i); }
  }
  if (G.powerBar && G.powerBar.goldAlpha > 0) G.powerBar.goldAlpha = Math.max(0, G.powerBar.goldAlpha - dt / 1.65);
  for (let i = G.arcs.length - 1; i >= 0; i--) if ((G.arcs[i].life -= dt) <= 0) swapPop(G.arcs, i);
  for (let i = G.rings.length - 1; i >= 0; i--) if ((G.rings[i].life -= dt) <= 0) swapPop(G.rings, i);
  for (let i = G.beams.length - 1; i >= 0; i--) if ((G.beams[i].life -= dt) <= 0) swapPop(G.beams, i);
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
  const mkGlow = (c0, c1, c2) => makeCanvas(64, 64, (g, w, h) => { g.fillStyle = rGrad(g, w / 2, h / 2, 2, w / 2, h / 2, w / 2, [0, c0, 0.5, c1, 1, c2]); g.fillRect(0, 0, w, h); });
  const GLOWS = {
    glowGold: ['rgba(255,236,120,0.65)', 'rgba(255,190,45,0.25)', 'rgba(255,160,20,0)'],
    glowOrange: ['rgba(255,190,70,0.55)', 'rgba(255,95,20,0.22)', 'rgba(255,60,10,0)'],
    glowGreen: ['rgba(120,255,165,0.75)', 'rgba(55,220,115,0.28)', 'rgba(20,180,80,0)'],
    glowCyan: ['rgba(140,245,255,0.75)', 'rgba(60,200,255,0.28)', 'rgba(20,140,220,0)'],
    glowRuby: ['rgba(255,95,120,0.8)', 'rgba(255,40,65,0.32)', 'rgba(180,10,30,0)'],
    glowPurple: ['rgba(225,155,255,0.85)', 'rgba(165,70,255,0.34)', 'rgba(90,15,180,0)'],
    glowFire: ['rgba(255,245,140,0.9)', 'rgba(255,90,15,0.55)', 'rgba(180,20,0,0)'],
    glowBullet: ['rgba(255,252,210,0.95)', 'rgba(255,195,60,0.45)', 'rgba(255,140,20,0)'],
    glowCrit: ['rgba(255,245,110,1)', 'rgba(255,195,30,0.55)', 'rgba(255,140,0,0)'],
    shadow: ['rgba(16,4,0,0.5)', 'rgba(16,4,0,0.28)', 'rgba(16,4,0,0)'],
  };
  for (const [k, v] of Object.entries(GLOWS)) SPR[k] = mkGlow(...v);
  const mkSeg = (p, ci, spine) => makeCanvas(76, 84, (g) => {
    const c = SEG_PALETTES[p][ci], cx = 38, cy = 46, r = 28;
    g.fillStyle = rGrad(g, cx - r * 0.28, cy - r * 0.35, r * 0.12, cx, cy, r * 1.08, [0, c[1], 0.58, c[0], 0.88, c[2], 1, c[3]]);
    g.strokeStyle = 'rgba(25,5,10,0.62)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(cx, cy, r, r * 0.9, 0, 0, TAU); g.fill(); g.stroke();
    g.strokeStyle = c[2]; g.lineWidth = 2;
    for (let k = 0; k < 2; k++) { g.beginPath(); g.arc(cx, cy + r * (0.04 + k * 0.3), r * (0.66 - k * 0.14), 0.18 * PI, 0.82 * PI); g.stroke(); }
    g.fillStyle = 'rgba(255,255,245,0.34)'; g.beginPath(); g.ellipse(cx - r * 0.28, cy - r * 0.36, r * 0.32, r * 0.18, 0, 0, TAU); g.fill();
    if (spine) { g.fillStyle = ci ? '#fff08a' : '#ffaa1a'; g.strokeStyle = '#4a0d08'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - 5, cy - r * 0.72); g.lineTo(cx, cy - r * 1.2); g.lineTo(cx + 5, cy - r * 0.72); g.closePath(); g.fill(); g.stroke(); }
  });
  SPR.segPal = SEG_PALETTES.map((_, p) => [mkSeg(p, 0, false), mkSeg(p, 1, false)]);
  SPR.segSpinePal = SEG_PALETTES.map((_, p) => [mkSeg(p, 0, true), mkSeg(p, 1, true)]);
  SPR.chest = makeCanvas(72, 68, (g) => {
    g.translate(36, 62); const w = 22;
    g.fillStyle = lGrad(g, -w, -20, w, 0, [0, '#8f5422', 0.5, '#6b3b14', 1, '#47240b']); g.strokeStyle = '#241004'; g.lineWidth = 1.6;
    g.beginPath(); g.rect(-w, -19, w * 2, 18); g.fill(); g.stroke();
    g.fillStyle = lGrad(g, 0, -40, 0, -18, [0, '#c48036', 0.6, '#8f521e', 1, '#5c300f']);
    g.beginPath(); g.moveTo(-w, -19); g.quadraticCurveTo(0, -44, w, -19); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,235,120,0.8)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-w + 2, -19); g.lineTo(w - 2, -19); g.stroke();
    g.fillStyle = lGrad(g, 0, -34, 0, 0, [0, '#fff3a8', 0.5, '#ffcc33', 1, '#b57400']); g.strokeStyle = '#6e4200'; g.lineWidth = 1;
    for (const bx of [-w + 3, w - 8]) { g.beginPath(); g.rect(bx, -32, 5.5, 31); g.fill(); g.stroke(); }
    g.beginPath(); g.rect(-5, -25, 10, 11); g.fill(); g.stroke();
    g.fillStyle = '#3d2200'; g.beginPath(); g.ellipse(0, -19.8, 1.8, 2.4, 0, 0, TAU); g.fill();
  });
  SPR.metalChest = {};
  for (const keyId of KEY_COLOR_IDS) {
    const kc = KEY_COLORS[keyId];
    SPR.metalChest[keyId] = makeCanvas(76, 72, (g) => {
      g.translate(38, 65); const w = 24;
      g.fillStyle = lGrad(g, -w, -22, w, 0, [0, '#727e91', 0.45, '#465061', 1, '#262d38']); g.strokeStyle = '#141922'; g.lineWidth = 1.8;
      g.beginPath(); g.rect(-w, -21, w * 2, 20); g.fill(); g.stroke();
      g.fillStyle = lGrad(g, 0, -44, 0, -20, [0, '#9aa8bd', 0.5, '#59667a', 1, '#313a47']);
      g.beginPath(); g.moveTo(-w, -21); g.lineTo(-w + 4, -39); g.lineTo(w - 4, -39); g.lineTo(w, -21); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = kc.col; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-w + 2, -21); g.lineTo(w - 2, -21); g.stroke();
      g.fillStyle = kc.dark; g.strokeStyle = kc.col; g.lineWidth = 1.3;
      for (const bx of [-w + 4, w - 10]) { g.beginPath(); g.rect(bx, -38, 6, 36); g.fill(); g.stroke(); }
      g.fillStyle = '#dce6f5';
      for (const rx of [-w + 7, w - 7]) for (const ry of [-33, -14, -5]) { g.beginPath(); g.arc(rx, ry, 1.4, 0, TAU); g.fill(); }
      g.strokeStyle = kc.hi; g.lineWidth = 1.8; g.beginPath(); g.arc(0, -28, 5, PI, 0); g.stroke();
      g.fillStyle = kc.col; g.strokeStyle = '#180c10'; g.lineWidth = 1.3; g.beginPath(); g.rect(-7, -27, 14, 14); g.fill(); g.stroke();
      g.fillStyle = '#14090d'; g.beginPath(); g.arc(0, -21.5, 2.3, 0, TAU); g.fill(); g.fillRect(-1.3, -21, 2.6, 5.2);
    });
  }
  const mkBridge = (warn) => makeCanvas(82, 78, (g) => {
    g.translate(4, 4);
    const W = T * 2, X = (x, y) => x + SKX * y, Y = (y, z) => SKY * y - z;
    const quad = (a, b, c, d) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); };
    g.fillStyle = lGrad(g, 0, Y(W, 0), 0, Y(W, -DEPTH), [0, warn ? '#853816' : '#4a352b', 0.55, warn ? '#b84812' : '#30201a', 1, warn ? '#ff9d28' : '#b84a18']);
    quad([X(0, W), Y(W, 0)], [X(W, W), Y(W, 0)], [X(W, W), Y(W, -DEPTH)], [X(0, W), Y(W, -DEPTH)]); g.fill();
    g.fillStyle = lGrad(g, 0, Y(W, 0), 0, Y(W, -DEPTH), [0, warn ? '#63260e' : '#31211b', 1, warn ? '#d96416' : '#853616']);
    quad([X(0, 0), Y(0, 0)], [X(0, W), Y(W, 0)], [X(0, W), Y(W, -DEPTH)], [X(0, 0), Y(0, -DEPTH)]); g.fill();
    g.fillStyle = warn ? '#7a3316' : '#4b3b34';
    quad([X(0, 0), Y(0, 0)], [X(W, 0), Y(0, 0)], [X(W, W), Y(W, 0)], [X(0, W), Y(W, 0)]); g.fill();
    g.strokeStyle = warn ? '#ffe366' : 'rgba(255,148,46,0.68)'; g.lineWidth = warn ? 2.4 : 1.5; g.beginPath();
    g.moveTo(X(W * 0.5, 4), Y(4, 0)); g.lineTo(X(W * 0.5, W - 4), Y(W - 4, 0)); g.moveTo(X(4, W * 0.5), Y(W * 0.5, 0)); g.lineTo(X(W - 4, W * 0.5), Y(W * 0.5, 0)); g.stroke();
    g.strokeStyle = warn ? '#fff08a' : 'rgba(255,175,75,0.78)'; g.lineWidth = warn ? 2.4 : 1.8;
    quad([X(1.5, 1.5), Y(1.5, 0)], [X(W - 1.5, 1.5), Y(1.5, 0)], [X(W - 1.5, W - 1.5), Y(W - 1.5, 0)], [X(1.5, W - 1.5), Y(W - 1.5, 0)]); g.stroke();
    g.fillStyle = warn ? '#fff8b8' : '#ffb44a';
    for (const [bx, by] of [[7, 7], [W - 7, 7], [7, W - 7], [W - 7, W - 7]]) { g.beginPath(); g.ellipse(X(bx, by), Y(by, 0), 2.8, 1.8, 0, 0, TAU); g.fill(); }
  });
  SPR.bridgeIso = mkBridge(false); SPR.bridgeIsoWarn = mkBridge(true);
  SPR.pBody = makeCanvas(28, 32, (g) => { g.fillStyle = rGrad(g, 11.5, 13, 1.5, 14, 16, 10, [0, '#8fe2ff', 0.5, '#2596ff', 1, '#124ab5']); g.beginPath(); g.ellipse(14, 16, 7.6, 8.8, 0, 0, TAU); g.fill(); });
  SPR.pHead = makeCanvas(30, 30, (g) => { g.fillStyle = rGrad(g, 12, 11.5, 1.5, 15, 15, 10, [0, '#aef0ff', 0.48, '#30a6ff', 1, '#1352c4']); g.beginPath(); g.arc(15, 15, 9.4, 0, TAU); g.fill(); });
  SPR.eclipseMask = makeCanvas(512, 512, (g) => { g.fillStyle = rGrad(g, 256, 256, 48, 256, 256, 256, [0, 'rgba(6,2,10,0)', 0.42, 'rgba(6,2,10,0.08)', 0.74, 'rgba(6,2,10,0.78)', 1, 'rgba(6,2,10,0.95)']); g.fillRect(0, 0, 512, 512); });
  SPR.pickup = {};
  for (const id of Object.keys(ITEMS)) {
    const it = ITEMS[id], isHaz = it.slot === 'hazard';
    SPR.pickup[id] = makeCanvas(56, 56, (g) => {
      g.drawImage(SPR[it.glow] || SPR.glowGold, 2, 2, 52, 52);
      g.fillStyle = isHaz ? 'rgba(18,30,8,0.92)' : 'rgba(18,8,5,0.84)';
      g.strokeStyle = it.col; g.lineWidth = isHaz ? 2.5 : 2;
      g.beginPath(); g.arc(28, 28, 13, 0, TAU); g.fill(); g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '18px system-ui,sans-serif';
      g.fillText(it.emoji, 28, 28.5);
    });
  }
}
buildSprites();

// Pre-rendered 3D Blender 5.3 Cycles PBR sprites (built via Baku) — async non-blocking with instant Canvas fallback
const SPR3D = {
  ready: 0, total: 0,
  head: [null, null, null], headFp: [null, null, null],
  segPal: [[null, null], [null, null], [null, null]],
  segSpinePal: [[null, null], [null, null], [null, null]],
  chest: null, vault: {}, altar: null, sanctuary: null, hero: null, heroDK: null,
};
function imgOk(im) { return !!(im && im.complete && im.naturalWidth > 0); }
function loadBaku3DAssets() {
  const V = '?v=20261219';
  const load = (path, assign) => {
    SPR3D.total++;
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { SPR3D.ready++; assign(im); };
    im.src = 'assets/' + path + V;
  };
  load('chest_wood.png', (im) => { SPR3D.chest = im; });
  for (const k of KEY_COLOR_IDS) load(`vault_${k}.png`, (im) => { SPR3D.vault[k] = im; });
  load('cursed_altar.png', (im) => { SPR3D.altar = im; });
  load('wizard_sanctuary.png', (im) => { SPR3D.sanctuary = im; });
  load('hero_default.png', (im) => { SPR3D.hero = im; });
  load('hero_dragonkin.png', (im) => { SPR3D.heroDK = im; });
  for (let p = 0; p < 3; p++) {
    load(`dragon_head_${p}.png`, (im) => { SPR3D.head[p] = im; });
    load(`dragon_head_fp_${p}.png`, (im) => { SPR3D.headFp[p] = im; });
    for (let c = 0; c < 2; c++) {
      load(`seg_p${p}_c${c}_s0.png`, (im) => { SPR3D.segPal[p][c] = im; });
      load(`seg_p${p}_c${c}_s1.png`, (im) => { SPR3D.segSpinePal[p][c] = im; });
    }
  }
  G.spr3d = SPR3D;
}
loadBaku3DAssets();

function buildBgCache() {
  const w = Math.max(1, cw), h = Math.max(1, ch);
  SPR.bg = makeCanvas(w, h, (g) => {
    g.fillStyle = lGrad(g, 0, 0, 0, h, [0, '#ff9c38', 0.35, '#f06816', 0.72, '#c83b07', 1, '#7a1704']); g.fillRect(0, 0, w, h);
    g.fillStyle = rGrad(g, w * 0.5, h * 0.24, 12, w * 0.5, h * 0.24, Math.max(w, h) * 0.76, [0, 'rgba(255,240,145,0.58)', 0.45, 'rgba(255,155,40,0.22)', 1, 'rgba(255,90,10,0)']); g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,195,55,0.11)';
    for (let i = 0; i < 4; i++) {
      const by = h * (0.36 + i * 0.17); g.beginPath(); g.moveTo(0, by + 22);
      for (let x = 0; x <= w; x += 80) g.lineTo(x, by + Math.sin(x * 0.009 + i * 1.4) * 20);
      g.lineTo(w, by + 40); g.lineTo(0, by + 40); g.closePath(); g.fill();
    }
  });
  SPR.fpBg = makeCanvas(w, h, (g) => {
    const hy = h * 0.46;
    g.fillStyle = lGrad(g, 0, 0, 0, hy, [0, '#140510', 0.42, '#4a1216', 0.78, '#b83a10', 1, '#ff9836']); g.fillRect(0, 0, w, hy + 2);
    g.fillStyle = lGrad(g, 0, hy, 0, h, [0, '#ff8e28', 0.28, '#c93808', 0.7, '#751806', 1, '#330804']); g.fillRect(0, hy, w, h - hy);
    g.fillStyle = rGrad(g, w * 0.5, hy, 8, w * 0.5, hy, w * 0.55, [0, 'rgba(255,235,145,0.55)', 0.45, 'rgba(255,130,35,0.2)', 1, 'rgba(255,80,10,0)']); g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(38,10,8,0.62)'; g.beginPath(); g.moveTo(0, hy + 4);
    const peaks = [0, 0.08, 0.17, 0.28, 0.39, 0.52, 0.64, 0.77, 0.89, 1], hts = [0.06, 0.16, 0.09, 0.21, 0.08, 0.14, 0.23, 0.11, 0.18, 0.07];
    for (let i = 0; i < peaks.length; i++) g.lineTo(peaks[i] * w, hy - hts[i] * h);
    g.lineTo(w, hy + 4); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,210,85,0.14)';
    for (let i = 0; i < 5; i++) g.fillRect(0, hy + (h - hy) * (0.14 + i * 0.18), w, 3 + i * 2);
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
  let glows = 0;
  for (let i = 0; i < M.braziers.length; i++) {
    const br = M.braziers[i];
    const sx = br.x + SKX * br.y, sy = SKY * br.y;
    if (!inView(sx, sy, 40)) continue;
    const fl = 0.84 + 0.2 * Math.sin(G.time * 11 + br.phase);
    if (showGlow && glows < 10) {
      glows++;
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

let segBarsDrawn = 0, segFlashDrawn = 0;
function drawSegment(sg, D) {
  const z = sg.z || 0;
  const sx = sg.x + SKX * sg.y, sy = SKY * sg.y, r = sg.dr;
  if (!inView(sx, sy - z * 0.5, r + 42 + z)) return;
  // Adjacent shadows overlap ~75% at SEG_SPACING=22; thin shadow density on large/flying dragons
  const shStep = z > 18 ? 4 : (D.aliveCount > 45 ? 3 : (D.aliveCount > 24 ? 2 : 1));
  if (sg.i === D.leader || (sg.i % shStep) === 0) {
    const hFrac = clamp(z / 120, 0, 1);
    drawShadow(sx, sy, r * (0.96 - hFrac * 0.42), r * (0.46 - hFrac * 0.2), 0.32 - hFrac * 0.16);
  }

  const cy = sy - z - r * 0.62;
  const pal = (D && D.paletteIdx) || 0;
  const spined = sg.i % 2 === 1 && r > 13;
  const img3d = spined ? SPR3D.segSpinePal[pal][sg.col] : SPR3D.segPal[pal][sg.col];
  if (imgOk(img3d)) {
    const sz = r * 2.75;
    ctx.drawImage(img3d, sx - sz * 0.5, cy - sz * 0.56, sz, sz);
  } else {
    const img = spined ? SPR.segSpinePal[pal][sg.col] : SPR.segPal[pal][sg.col];
    const sc = r / 28;
    ctx.drawImage(img, sx - 38 * sc, cy - 46 * sc, 76 * sc, 84 * sc);
  }

  if (sg.flash > 0 && segFlashDrawn < 10) {
    segFlashDrawn++;
    const fs = r * 1.15;
    ctx.fillStyle = sg.flash > 0.055 ? 'rgba(255,252,220,0.68)' : 'rgba(255,240,180,0.36)';
    ctx.fillRect(sx - fs * 0.5, cy - fs * 0.45, fs, fs * 0.85);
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
  const z = sg.z || 0, sx = sg.x + SKX * sg.y, sy = SKY * sg.y;
  if (!inView(sx, sy - z * 0.5, 84 + z)) return;
  const hf = clamp(z / 120, 0, 1), cy = sy - z - 18, pal = (D && D.paletteIdx) || 0, th = D.theme || LEVEL_THEMES[0], dk = th.headDark;
  drawShadow(sx, sy, 34 * (1 - hf * 0.4), 16 * (1 - hf * 0.4), 0.38 - hf * 0.18);
  ctx.save(); ctx.translate(sx, cy);
  const a = D.ang; ctx.rotate(a); if (Math.cos(a) < 0) ctx.scale(1, -1);
  ctx.scale(1.04, 0.94);
  if (D.roarT > 0 || D.chargeT > 0) ctx.translate(Math.sin(G.time * 42) * 1.4, 0);
  const head3d = SPR3D.head[pal];
  if (imgOk(head3d)) {
    const hs = 98;
    ctx.drawImage(head3d, -hs * 0.5, -hs * 0.5, hs, hs);
    if (D.chargeT > 0 || D.roarT > 0 || D.flight.mode === 'dive') {
      ctx.fillStyle = `rgba(255,215,65,${0.55 + 0.45 * Math.sin(G.time * 25)})`;
      ell(28, 0, 12, 7.5); ctx.fill();
    }
    if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.8, sg.flash * 7)})`; ell(0, 0, 30, 24); ctx.fill(); }
    ctx.restore();
    if (D.flight.mode === 'recover') {
      ctx.fillStyle = '#ffe566';
      for (let k = 0; k < 3; k++) { const sa = G.time * 5 + (k * TAU) / 3; ctx.fillRect(sx + Math.cos(sa) * 20 - 3, cy - 28 + Math.sin(sa) * 7 - 3, 6, 6); }
    }
    hpBar(sx, cy - 38, 46, sg.hp / sg.max, '#ff5a3a');
    return;
  }
  const clawOff = D.flight.mode !== 'ground' ? -5 : 10;
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#ffc61a'; ctx.strokeStyle = '#7a4500'; ctx.lineWidth = 1; ell(clawOff, sgn * 24, 10.5, 5.5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff6d8';
    for (let t = -1; t <= 1; t++) { ctx.beginPath(); ctx.moveTo(clawOff + 7, sgn * 24 + t * 3.5 - 1.6); ctx.lineTo(clawOff + 15, sgn * 24 + t * 4.5); ctx.lineTo(clawOff + 7, sgn * 24 + t * 3.5 + 1.6); ctx.fill(); }
    ctx.fillStyle = '#f5dfb0'; ctx.strokeStyle = '#6e4e1c'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-3, sgn * 13); ctx.quadraticCurveTo(-18, sgn * 26, -30, sgn * 33); ctx.quadraticCurveTo(-14, sgn * 22, 3, sgn * 20); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffd23a';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-14 - i * 6, -4.5); ctx.lineTo(-23 - i * 6, 0); ctx.lineTo(-14 - i * 6, 4.5); ctx.fill(); }
  ctx.fillStyle = dk; ell(0, 1.5, 28.5, 22.5); ctx.fill();
  ctx.fillStyle = th.headMain; ell(0, 0, 27.5, 21.5); ctx.fill();
  ctx.fillStyle = th.headHi; ell(-4, -7, 16, 8); ctx.fill();
  ctx.fillStyle = th.snout; ctx.strokeStyle = dk; ctx.lineWidth = 1.3; ell(20, 0, 16, 12.5); ctx.fill(); ctx.stroke();
  if (D.chargeT > 0 || D.roarT > 0 || D.flight.mode === 'dive') { ctx.fillStyle = `rgba(255,215,65,${0.55 + 0.45 * Math.sin(G.time * 25)})`; ell(26, 0, 10, 6.5); ctx.fill(); }
  ctx.strokeStyle = dk; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(10, 0); ctx.quadraticCurveTo(24, 3, 34, 0); ctx.stroke();
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(25, sgn * 1.5); ctx.lineTo(28, sgn * 8.5); ctx.lineTo(31, sgn * 1.5); ctx.fill();
    ctx.fillStyle = dk; ell(30, sgn * 5.5, 2, 1.5); ctx.fill();
    ctx.fillStyle = '#fff59c'; ell(5, sgn * 11, 6, 5.2); ctx.fill();
    ctx.fillStyle = '#ff9d00'; ell(5.5, sgn * 11, 4.4, 3.8); ctx.fill();
    ctx.fillStyle = '#120300'; ell(7, sgn * 11, 2, 3.6); ctx.fill();
    ctx.strokeStyle = dk; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(-2, sgn * 18.5); ctx.lineTo(12, sgn * 7); ctx.stroke();
  }
  if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, sg.flash * 8)})`; ell(0, 0, 28, 22); ctx.fill(); }
  ctx.restore();
  if (D.flight.mode === 'recover') {
    ctx.fillStyle = '#ffe566';
    for (let k = 0; k < 3; k++) { const sa = G.time * 5 + (k * TAU) / 3; ctx.fillRect(sx + Math.cos(sa) * 20 - 3, cy - 28 + Math.sin(sa) * 7 - 3, 6, 6); }
  }
  hpBar(sx, cy - 36, 44, sg.hp / sg.max, '#ff5a3a');
}

function drawDiveTelegraph(D) {
  const F = D.flight; if (!F || (F.mode !== 'telegraph' && F.mode !== 'dive')) return;
  const sx = F.tx + SKX * F.ty, sy = SKY * F.ty; if (!inView(sx, sy, 90)) return;
  const p = F.mode === 'telegraph' ? clamp(F.t / F.dur, 0, 1) : 1, rx = 74, ry = 74 * SKY;
  ctx.fillStyle = `rgba(255,42,18,${0.14 + p * 0.24})`; ell(sx, sy, rx, ry); ctx.fill();
  ctx.fillStyle = `rgba(255,110,25,${0.22 + p * 0.3})`; ell(sx, sy, rx * p, ry * p); ctx.fill();
  ctx.strokeStyle = F.mode === 'dive' ? '#fff3a8' : `rgba(255,70,30,${0.7 + 0.3 * Math.sin(G.time * 22)})`; ctx.lineWidth = 3; ell(sx, sy, rx, ry); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,225,130,0.7)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(sx - 16, sy); ctx.lineTo(sx + 16, sy); ctx.moveTo(sx, sy - 9); ctx.lineTo(sx, sy + 9); ctx.stroke();
}

function drawHazards() {
  for (const h of G.hazards) {
    const sx = h.x + SKX * h.y, sy = SKY * h.y; if (!inView(sx, sy, h.r + 12)) continue;
    const rx = h.r, ry = h.r * SKY;
    if (h.warn > 0) {
      const p = 1 - h.warn / 0.72;
      ctx.fillStyle = `rgba(255,120,20,${0.18 + p * 0.2})`; ell(sx, sy, rx, ry); ctx.fill();
      ctx.strokeStyle = 'rgba(255,200,60,0.8)'; ctx.lineWidth = 2; ell(sx, sy, rx * p, ry * p); ctx.stroke();
    } else { ctx.globalAlpha = clamp(h.life / 0.8, 0, 1); ctx.drawImage(SPR.glowFire, sx - rx, sy - ry, rx * 2, ry * 2); ctx.globalAlpha = 1; }
  }
}

function drawChest(c) {
  const sx = c.x + SKX * c.y, sy = SKY * c.y; if (!inView(sx, sy, 68)) return;
  const age = G.time - c.born, sc = age < 0.4 ? 0.3 + 0.7 * Math.min(1, age / 0.4) * (1 + 0.25 * Math.sin(age * 8)) : 1;
  drawShadow(sx, sy, c.locked ? 27 : 25, 11, 0.36);
  const kc = c.locked ? (KEY_COLORS[c.keyColor] || KEY_COLORS.ruby) : null;
  const hasKey = !!(c.locked && G.player && G.player.keys && (G.player.keys[c.keyColor] || 0) > 0);
  const gl = (c.locked && hasKey ? 0.72 : 0.42) + 0.24 * Math.sin(G.time * (hasKey ? 7 : 3.5) + c.phase);
  ctx.globalAlpha = gl;
  ctx.drawImage(c.locked ? (SPR[kc.glow] || SPR.glowRuby) : SPR.glowGold, sx - (c.locked ? 48 : 44), sy - (c.locked ? 60 : 58), c.locked ? 96 : 88, c.locked ? 96 : 88);
  ctx.globalAlpha = 1;
  const img3d = c.locked ? (SPR3D.vault[c.keyColor] || SPR3D.vault.ruby) : SPR3D.chest;
  if (imgOk(img3d)) {
    const sz = (c.locked ? 76 : 68) * sc;
    ctx.drawImage(img3d, sx - sz * 0.5, sy - sz * 0.78, sz, sz);
  } else {
    const img = c.locked ? (SPR.metalChest[c.keyColor] || SPR.metalChest.ruby) : SPR.chest;
    const iw = c.locked ? 76 : 72, ih = c.locked ? 72 : 68, ox = c.locked ? 38 : 36, oy = c.locked ? 65 : 62;
    if (sc === 1) ctx.drawImage(img, sx - ox, sy - oy); else ctx.drawImage(img, sx - ox * sc, sy - oy * sc, iw * sc, ih * sc);
  }
  if (c.flash > 0) { const fw = c.locked ? 24 : 22, fh = c.locked ? 42 : 40; ctx.fillStyle = c.locked ? `rgba(220,240,255,${Math.min(0.82, c.flash * 6)})` : `rgba(255,255,255,${Math.min(0.82, c.flash * 8)})`; ctx.fillRect(sx - fw, sy - fh, fw * 2, fh); }
  const a = G.time * (c.locked ? 2.8 : 2.4) + c.phase, sp = c.locked ? 26 : 24, ps = c.locked ? 3 : 2.5;
  ctx.fillStyle = c.locked ? kc.hi : '#fff5b8';
  ctx.fillRect(sx + Math.cos(a) * sp - ps / 2, sy - 19 + Math.sin(a * 1.3) * 10.5 - ps / 2, ps, ps);
  ctx.fillRect(sx - Math.cos(a) * sp - ps / 2, sy - 19 - Math.sin(a * 1.3) * 10.5 - ps / 2, ps, ps);
  if (c.locked) {
    const titan = G.fx && G.fx.titanT > 0, bob = Math.sin(G.time * 4 + c.phase) * 2.5, bw = hasKey ? 70 : (titan ? 82 : 62);
    ctx.textAlign = 'center'; ctx.font = '900 10px system-ui,sans-serif';
    ctx.fillStyle = 'rgba(14,8,10,0.84)'; ctx.fillRect(sx - bw / 2, sy - 58 + bob, bw, 14);
    ctx.strokeStyle = (!hasKey && titan) ? '#ffbe4a' : kc.col; ctx.lineWidth = 1.3; ctx.strokeRect(sx - bw / 2, sy - 58 + bob, bw, 14);
    ctx.fillStyle = hasKey ? '#fff6b8' : (titan ? '#ffe078' : kc.hi);
    ctx.fillText(hasKey ? '🔓 2× OPEN!' : (titan ? '🦖 BREAKABLE!' : `🔒 ${kc.name.toUpperCase()}`), sx, sy - 47.5 + bob);
    if (c.hp < c.max) hpBar(sx, sy - 65 + bob, 48, c.hp / c.max, kc.col);
  } else if (c.hp < c.max) hpBar(sx, sy - 49, 36, c.hp / c.max, '#ffd23a');
}

function drawPlayer(P) {
  const fx = G.fx, riding = fx && fx.riderT > 0 && G.dragon, titan = fx && fx.titanT > 0, st = G.stats;
  let zOff = riding ? 0 : (P.z || 0);
  if (riding) { const D = G.dragon, mSeg = D.segs[Math.min(D.leader + 2, D.segs.length - 1)] || D.segs[D.leader]; zOff = (mSeg ? (mSeg.z || 0) : 0) + 26; }
  const sx = P.x + SKX * P.y, gy = SKY * P.y, sy = gy - zOff;
  if (G.dashTrail.length) {
    for (const pt of G.dashTrail) {
      const a = pt.life / pt.max; ctx.globalAlpha = a * 0.55; ctx.fillStyle = pt.col;
      ctx.beginPath(); ctx.arc(pt.x + SKX * pt.y, SKY * pt.y - 14 - (pt.z || 0), 6.5 * a + 1.5, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (!riding) {
    for (const af of P.afterimages) { ctx.globalAlpha = (af.life / af.max) * 0.42; ctx.fillStyle = titan ? '#ffae38' : '#5ee8ff'; ctx.fillRect(af.x + SKX * af.y - 7, SKY * af.y - 34, 14, 26); }
    ctx.globalAlpha = 1;
    const cdMax = (fx && fx.grappleT > 0) ? 1.1 : DASH_CD, dashFrac = P.dashCd <= 0 ? 1 : clamp(1 - P.dashCd / cdMax, 0, 1);
    const shScale = clamp(1 - (P.z || 0) / 140, 0.45, 1), ch = CHARACTERS[P.charId], air = (P.z || 0) > 2;
    ctx.strokeStyle = air ? (walkable(G.M, P.x, P.y, false) ? 'rgba(95,255,215,0.92)' : 'rgba(255,88,42,0.92)')
      : ((fx && fx.grappleT > 0) ? (dashFrac >= 1 ? 'rgba(65,255,235,0.85)' : 'rgba(65,220,255,0.38)')
        : (ch && ch.tint ? ch.tint : (dashFrac >= 1 ? 'rgba(110,240,255,0.58)' : 'rgba(110,200,255,0.28)')));
    ctx.lineWidth = (air || (fx && fx.grappleT > 0)) ? 2.6 : 2;
    ctx.beginPath(); ctx.ellipse(sx, gy + 1, (titan ? 26 : 14) * shScale, (titan ? 13 : 7.5) * shScale, 0, -PI / 2, -PI / 2 + TAU * (air ? 1 : dashFrac)); ctx.stroke();
    drawShadow(sx, gy, (titan ? 22 : 10.5) * shScale, (titan ? 11 : 5.2) * shScale, 0.38 * shScale);
  } else {
    ctx.drawImage(SPR.glowGold, sx - 26, sy - 22, 52, 44); ctx.strokeStyle = '#ffdf64'; ctx.lineWidth = 2.6; ell(sx, sy + 2, 16, 8.5); ctx.stroke();
  }
  if (titan) { ctx.drawImage(SPR.glowGold, sx - 58, sy - 92, 116, 116); ctx.save(); ctx.translate(sx, sy); ctx.scale(2.3, 2.3); ctx.translate(-sx, -sy); }
  if (P.invul > 0 && Math.floor(G.time * 14) % 2 === 0 && P.hurtT > 0) ctx.globalAlpha = 0.4;
  const ax0 = Math.cos(P.aim) + SKX * Math.sin(P.aim), ay0 = SKY * Math.sin(P.aim), al = hyp(ax0, ay0) || 1, ax = ax0 / al, ay = ay0 / al;
  const bob = riding ? Math.sin(G.time * 11) * 1.6 : (P.moving ? Math.abs(Math.sin(P.walk)) * 2 : Math.sin(G.time * 3.2) * 0.6), recoil = P.muzzle > 0 ? 2.5 : 0;
  ctx.strokeStyle = '#1854b8'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  const lw = (P.moving && !riding) ? Math.sin(P.walk) * 4.5 : 0;
  ctx.beginPath();
  if (riding) { ctx.moveTo(sx - 4, sy - 8); ctx.lineTo(sx - 9, sy + 1); ctx.moveTo(sx + 4, sy - 8); ctx.lineTo(sx + 9, sy + 1); }
  else { ctx.moveTo(sx - 3, sy - 8); ctx.lineTo(sx - 3 + lw, sy - 0.5); ctx.moveTo(sx + 3, sy - 8); ctx.lineTo(sx + 3 - lw, sy - 0.5); }
  ctx.stroke();
  const drawGun = () => {
    const gy0 = sy - 15 - bob - ay * recoil, gx0 = sx - ax * recoil, len = 16 + Math.min(6, st.pierce + st.damage / 20);
    ctx.strokeStyle = '#23242e'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(gx0 + ax * 2, gy0 + ay * 2); ctx.lineTo(gx0 + ax * (len - 2), gy0 + ay * (len - 2)); ctx.stroke();
    ctx.strokeStyle = st.chainLightning > 0 ? '#7ae8ff' : st.burnDps > 0 ? '#ff9632' : st.slowPct > 0 ? '#a8f0ff' : (activeCosmetic().gun || '#a8b0c4');
    ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(gx0 + ax * 9, gy0 + ay * 9); ctx.lineTo(gx0 + ax * (len + 2), gy0 + ay * (len + 2)); ctx.stroke();
    ctx.fillStyle = '#5bb8ff'; ctx.beginPath(); ctx.arc(gx0 + ax * 5, gy0 + ay * 5, 3.2, 0, TAU); ctx.fill();
    if (P.muzzle > 0) ctx.drawImage(SPR.glowBullet, gx0 + ax * (len + 4) - 12, gy0 + ay * (len + 4) - 12, 24, 24);
  };
  const asc = G.asc, ascT = Math.max(asc ? asc.tier : 0, Math.min(6, Math.floor(G.level / 15)));
  const isDK = P.charId === 'dragonkin';
  if (ascT >= 1 || isDK) {
    const aCols = ['', 'glowOrange', 'glowGold', 'glowCyan', 'glowPurple', 'glowPurple', 'glowGold'];
    ctx.globalAlpha = 0.34 + 0.16 * Math.sin(G.time * 6);
    const gs = 46 + Math.max(1, ascT) * 8; ctx.drawImage(SPR[isDK && ascT < 2 ? 'glowGold' : (aCols[ascT] || 'glowGold')], sx - gs * 0.5, sy - gs * 0.68, gs, gs); ctx.globalAlpha = 1;
  }
  if (ascT >= 2 || isDK) {
    // Flowing Ascended Warlord cape + energy wings (or Dragon-Kin golden wings!)
    const wingSpan = (P.z > 2 || ascT >= 5) ? 24 + Math.max(2, ascT) * 3 : 14 + Math.max(2, ascT) * 1.5;
    const flap = Math.sin(G.time * 10) * 5, wCol = isDK && ascT < 2 ? 'rgba(255,212,72,0.78)' : ascT >= 6 ? 'rgba(255,240,128,0.82)' : ascT >= 5 ? 'rgba(255,120,235,0.75)' : ascT >= 4 ? 'rgba(195,115,255,0.7)' : ascT >= 3 ? 'rgba(105,240,255,0.68)' : 'rgba(255,195,70,0.68)';
    ctx.fillStyle = wCol; ctx.beginPath();
    ctx.moveTo(sx - 4, sy - 20 - bob); ctx.lineTo(sx - wingSpan, sy - 32 - bob + flap); ctx.lineTo(sx - wingSpan * 0.72, sy - 11 - bob); ctx.closePath();
    ctx.moveTo(sx + 4, sy - 20 - bob); ctx.lineTo(sx + wingSpan, sy - 32 - bob + flap); ctx.lineTo(sx + wingSpan * 0.72, sy - 11 - bob); ctx.closePath(); ctx.fill();
  }
  if (ay < -0.2) drawGun();
  const hImg = isDK ? SPR3D.heroDK : SPR3D.hero;
  if (imgOk(hImg)) {
    const hs = isDK ? 54 : 44;
    ctx.drawImage(hImg, sx - hs * 0.5, sy - hs * 0.94 - bob, hs, hs);
  } else {
    ctx.drawImage(SPR.pBody, sx - 14, sy - 30 - bob); ctx.drawImage(SPR.pHead, sx - 15, sy - 41.5 - bob);
    if (isDK) {
      ctx.fillStyle = '#ffe46b'; ctx.strokeStyle = '#7a3a00'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(sx - 5, sy - 35 - bob); ctx.lineTo(sx - 11, sy - 46 - bob); ctx.lineTo(sx - 1, sy - 37 - bob); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx + 5, sy - 35 - bob); ctx.lineTo(sx + 11, sy - 46 - bob); ctx.lineTo(sx + 1, sy - 37 - bob); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = ascT >= 6 ? '#fff49c' : ascT >= 4 ? '#e8a8ff' : '#fff'; for (const e of [-3.4, 3.4]) { ctx.beginPath(); ctx.arc(sx + e + ax * 2.2, sy - 26.5 - bob + ay * 1.5, 2.5, 0, TAU); ctx.fill(); }
    ctx.fillStyle = ascT >= 5 ? '#ff2a9d' : '#0e1726'; for (const e of [-3.4, 3.4]) { ctx.beginPath(); ctx.arc(sx + e + ax * 3, sy - 26.5 - bob + ay * 2, 1.35, 0, TAU); ctx.fill(); }
  }
  if (ascT >= 2) {
    // Crown / Halo / Horns scaling with Ascension Tier 2 -> 6
    ctx.strokeStyle = ascT >= 6 ? '#fff6a6' : ascT >= 5 ? '#ff78e8' : ascT >= 4 ? '#c874ff' : ascT >= 3 ? '#66f0ff' : '#ffd84a';
    ctx.lineWidth = ascT >= 4 ? 2.4 : 1.9;
    ell(sx, sy - 41 - bob, 11 + ascT, 3.8 + ascT * 0.4); ctx.stroke();
    if (ascT >= 4) { ctx.strokeStyle = 'rgba(255,245,160,0.75)'; ctx.lineWidth = 1.5; ell(sx, sy - 16 - bob, 22 + ascT * 1.5, 9 + ascT * 0.8); ctx.stroke(); }
    if (ascT >= 5) {
      ctx.strokeStyle = ascT >= 6 ? '#ffe878' : '#ff78e8'; ctx.lineWidth = 1.6;
      const ra = G.time * 2.4; ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a0 = ra + (i * TAU) / 6; ctx.moveTo(sx + Math.cos(a0) * 20, sy - 16 + Math.sin(a0) * 10); ctx.lineTo(sx + Math.cos(a0 + 0.35) * 24, sy - 16 + Math.sin(a0 + 0.35) * 12); }
      ctx.stroke();
    }
  }
  if (ay >= -0.2) drawGun();
  ctx.globalAlpha = 1;
  if (P.poisonT > 0) { ctx.strokeStyle = '#7cff3a'; ctx.lineWidth = 2.6; ell(sx, sy - 16, 21, 25); ctx.stroke(); }
  if (P.curseFuryT > 0) { ctx.strokeStyle = '#ff2b6e'; ctx.lineWidth = 2.6; ell(sx, sy - 16, 23, 27); ctx.stroke(); }
  if (P.furyT > 0) { ctx.strokeStyle = '#ffe34d'; ctx.lineWidth = 2.4; ell(sx, sy - 15, 20, 24); ctx.stroke(); }
  if (P.adrenalineT > 0) { ctx.strokeStyle = 'rgba(120,248,255,0.65)'; ctx.lineWidth = 2; ell(sx, sy - 15, 16, 20); ctx.stroke(); }
  if (P.shield > 0.5) { ctx.strokeStyle = `rgba(130,225,255,${0.4 + 0.4 * (P.shield / Math.max(1, st.shieldMax))})`; ctx.lineWidth = 2.2; ell(sx, sy - 16, 18, 22); ctx.stroke(); ctx.fillStyle = 'rgba(110,200,255,0.14)'; ctx.fill(); }
  if (titan) ctx.restore();
  if (st.orbitals > 0) {
    const rad = titan ? 68 : 44, c = Math.cos(P.orbA * 3.4), s = Math.sin(P.orbA * 3.4);
    const lx = 10 * c, ly = 10 * s, wx = 4.5 * s, wy = -4.5 * c;
    const plasma = !!(G.synergies && G.synergies.plasma_blades);
    ctx.fillStyle = plasma ? '#ffdf88' : '#e8fbff'; ctx.strokeStyle = plasma ? '#ff5a10' : '#38b6ff'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let k = 0; k < st.orbitals; k++) {
      const a = P.orbA + (k * TAU) / st.orbitals, ox = P.x + Math.cos(a) * rad, oy = P.y + Math.sin(a) * rad;
      const bx = ox + SKX * oy, by = SKY * oy - 13 - zOff;
      ctx.moveTo(bx - lx, by - ly); ctx.lineTo(bx + wx, by + wy); ctx.lineTo(bx + lx, by + ly); ctx.lineTo(bx - wx, by - wy); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
  }
  if (asc && asc.phantomBlades > 0) {
    const c = Math.cos(-P.orbA * 4), s = Math.sin(-P.orbA * 4);
    const lx = 14 * c, ly = 14 * s, wx = 5.5 * s, wy = -5.5 * c;
    ctx.fillStyle = '#ffcb6b'; ctx.strokeStyle = '#ff5a10'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let k = 0; k < asc.phantomBlades; k++) {
      const a = -P.orbA * 1.35 + (k * TAU) / asc.phantomBlades, ox = P.x + Math.cos(a) * 76, oy = P.y + Math.sin(a) * 76;
      const bx = ox + SKX * oy, by = SKY * oy - 16 - zOff;
      ctx.moveTo(bx - lx, by - ly); ctx.lineTo(bx + wx, by + wy); ctx.lineTo(bx + lx, by + ly); ctx.lineTo(bx - wx, by - wy); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
  }
  if (asc && asc.cannons > 0) {
    ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#6b2c06'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let k = 0; k < Math.min(2, asc.cannons); k++) {
      const sgn = k === 0 ? -1 : 1, cx = P.x - Math.sin(P.aim) * 26 * sgn, cy = P.y + Math.cos(P.aim) * 26 * sgn;
      const csx = cx + SKX * cy, csy = SKY * cy - 22 - zOff + Math.sin(G.time * 7 + k) * 3;
      ctx.moveTo(csx + 5.5, csy); ctx.arc(csx, csy, 5.5, 0, TAU);
    }
    ctx.fill(); ctx.stroke();
  }
  if (asc && asc.binaryStars) {
    for (let k = 0; k < 2; k++) {
      const a = P.orbA * 0.9 + k * PI, ox = P.x + Math.cos(a) * 98, oy = P.y + Math.sin(a) * 98, bsx = ox + SKX * oy, bsy = SKY * oy - 18 - zOff;
      ctx.drawImage(SPR.glowGold, bsx - 22, bsy - 22, 44, 44);
      ctx.fillStyle = '#fff5a8'; ctx.beginPath(); ctx.arc(bsx, bsy, 7, 0, TAU); ctx.fill();
    }
  }
  if (asc && asc.pantheon) {
    ctx.fillStyle = '#fff399'; ctx.strokeStyle = '#ff9820'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = P.orbA * 1.7 + (k * TAU) / 6, ca = Math.cos(a), sa = Math.sin(a), ox = P.x + ca * 62, oy = P.y + sa * 62;
      const bx = ox + SKX * oy, by = SKY * oy - 16 - zOff, c = -sa, s = ca;
      ctx.moveTo(bx + 13 * s, by - 13 * c); ctx.lineTo(bx + 4 * c - 2 * s, by + 4 * s + 2 * c);
      ctx.lineTo(bx - 7 * s, by + 7 * c); ctx.lineTo(bx - 4 * c - 2 * s, by - 4 * s + 2 * c); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
  }
}

function drawPickups() {
  if (!G.pickups.length) return;
  for (const pk of G.pickups) {
    const it = ITEMS[pk.id]; if (!it) continue;
    const sx = pk.x + SKX * pk.y, sy = SKY * pk.y; if (!inView(sx, sy, 48)) continue;
    const bob = Math.sin(G.time * 4.5 + pk.phase) * 4, isHaz = it.slot === 'hazard';
    drawShadow(sx, sy, 12, 5.5, 0.34);
    if (isHaz) {
      const pulse = 18 + Math.sin(G.time * 9 + pk.phase) * 4;
      ctx.strokeStyle = pk.golden ? 'rgba(255,222,72,0.92)' : (pk.id === 'poison_orb' ? 'rgba(124,255,58,0.75)' : 'rgba(255,43,110,0.82)');
      ctx.lineWidth = pk.golden ? 2.8 : 2; ell(sx, sy, pulse, pulse * SKY); ctx.stroke();
      if (pk.golden) ctx.drawImage(SPR.glowGold, sx - 26, sy - 40 + bob, 52, 52);
    }
    const sp = SPR.pickup[pk.id];
    if (sp) ctx.drawImage(sp, sx - 28, sy - 43 + bob);
    if (pk.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.beginPath(); ctx.arc(sx, sy - 15 + bob, 13, 0, TAU); ctx.fill();
    }
    if (pk.id === 'poison_orb' && pk.hp > 0 && pk.hp < 3) hpBar(sx, sy - 33 + bob, 24, pk.hp / 3, pk.golden ? '#ffe46b' : '#7cff3a');
  }
}

function drawBridges(M) {
  if (!M || !M.bridges || !M.bridges.length) return;
  const P = G.player;
  for (const b of M.bridges) {
    if (!inView(b.x0 + SKX * b.y0 + 36, SKY * b.y0 + 20, 96)) continue;
    if (b.open) {
      const dx = P ? b.cx - P.x : 999, dy = P ? b.cy - P.y : 999, d2 = dx * dx + dy * dy;
      if (d2 < 320 * 320) {
        const gx = b.cx + SKX * b.cy, gy = SKY * b.cy;
        ctx.globalAlpha = 0.45 + 0.18 * Math.sin(G.time * 7 + b.phase); ctx.drawImage(SPR.glowFire, gx - 34, gy - 20, 68, 40); ctx.globalAlpha = 1;
        if (d2 < 108 * 108) { ctx.textAlign = 'center'; ctx.font = '900 10px system-ui,sans-serif'; ctx.fillStyle = '#9cf6ff'; ctx.fillText('💨 DASH GAP', gx, gy + 4); }
      }
      if (b.kind === 'sink' && b.shift >= 0.85) continue;
    }
    let wx = b.x0, wy = b.y0, dz = 0, alpha = 1;
    if (b.kind === 'sink') { dz = b.shift * 48; alpha = clamp(1 - b.shift * 0.85, 0.14, 1); }
    else { if (b.orient === 'h') wy += b.slideDir * b.shift * 54; else wx += b.slideDir * b.shift * 54; alpha = clamp(1 - b.shift * 0.28, 0.72, 1); }
    const jitter = b.state === 'warn' ? Math.sin(G.time * 52 + b.phase) * (1.2 + b.warnFrac * 1.8) : 0;
    if (alpha < 0.99) ctx.globalAlpha = alpha;
    const useWarn = b.state === 'warn' && Math.sin(G.time * (14 + b.warnFrac * 18) + b.phase) > -0.25;
    ctx.drawImage(useWarn ? SPR.bridgeIsoWarn : SPR.bridgeIso, wx + SKX * wy - 4 + jitter, SKY * wy - 4 + dz);
    if (alpha < 0.99) ctx.globalAlpha = 1;
  }
}

function drawMagmaFlood(M) {
  const fx = G.fx; if (!M || !fx || (fx.floodT <= 0 && fx.floodWarn <= 0)) return;
  const active = fx.floodT > 0, pulse = 0.5 + 0.5 * Math.sin(G.time * (active ? 7 : 15)), tw = M.tw, th = M.th, solid = M.solid;
  ctx.fillStyle = active ? `rgba(235,56,8,${0.8 + pulse * 0.14})` : `rgba(255,95,18,${0.26 + pulse * 0.28})`;
  ctx.beginPath();
  for (let ty = 0; ty < th; ty++) {
    const wy = MARGIN + ty * T; if (SKY * (wy + T) < viewT - 30 || SKY * wy > viewB + 30) continue;
    for (let tx = 0; tx < tw; tx++) {
      if (solid[ty * tw + tx] !== 1 || ((tx & 3) < 2 && (ty & 3) < 2)) continue;
      const x0 = MARGIN + tx * T + SKX * wy, y0 = SKY * wy;
      if (x0 + T + SKX * T < viewL - 20 || x0 > viewR + 20) continue;
      ctx.moveTo(x0, y0); ctx.lineTo(x0 + T, y0); ctx.lineTo(x0 + T + SKX * T, y0 + SKY * T); ctx.lineTo(x0 + SKX * T, y0 + SKY * T); ctx.closePath();
    }
  }
  ctx.fill();
  ctx.strokeStyle = active ? `rgba(255,222,78,${0.48 + pulse * 0.28})` : `rgba(255,205,70,${0.32 + pulse * 0.25})`; ctx.lineWidth = active ? 2.4 : 1.5; ctx.beginPath();
  for (let ty = 0; ty < th; ty++) {
    const wy = MARGIN + ty * T + T * 0.5; if (SKY * wy < viewT - 30 || SKY * wy > viewB + 30) continue;
    for (let tx = 0; tx < tw; tx++) {
      if (solid[ty * tw + tx] !== 1 || ((tx & 3) < 2 && (ty & 3) < 2)) continue;
      const sx = MARGIN + tx * T + SKX * wy, sy = SKY * wy; if (sx + T < viewL - 20 || sx > viewR + 20) continue;
      const wv = Math.sin(G.time * 5 + tx * 0.9 + ty * 1.1) * 4; ctx.moveTo(sx + 5, sy + wv); ctx.lineTo(sx + T - 5, sy - wv);
    }
  }
  ctx.stroke();
}

function drawShrines() {
  const sw = G.fx && G.fx.swap; if (!sw || !sw.active || !sw.totems.length) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '24px system-ui,sans-serif';
  for (const t of sw.totems) {
    if (!t.alive) continue;
    const sx = t.x + SKX * t.y, sy = SKY * t.y; if (!inView(sx, sy, 140)) continue;
    const bob = Math.sin(G.time * 5 + t.phase) * 5;
    ctx.fillStyle = 'rgba(255,220,70,0.16)'; ctx.fillRect(sx - 18, sy - 260, 36, 260);
    ctx.fillStyle = 'rgba(255,245,165,0.28)'; ctx.fillRect(sx - 6, sy - 260, 12, 260);
    ctx.drawImage(SPR.glowGold, sx - 44, sy - 58 + bob, 88, 88);
    ctx.strokeStyle = '#ffe566'; ctx.lineWidth = 2.6; ell(sx, sy - 2, 24, 12); ctx.stroke();
    ctx.fillText('⛩️', sx, sy - 20 + bob);
  }
}

function drawClone(cl) {
  if (!cl) return;
  const sx = cl.x + SKX * cl.y, sy = SKY * cl.y; if (!inView(sx, sy, 60)) return;
  const bob = Math.abs(Math.sin(cl.walk)) * 2, lw = Math.sin(cl.walk) * 4.5;
  ctx.save(); ctx.drawImage(SPR.glowCyan, sx - 32, sy - 46, 64, 64); ctx.globalAlpha = 0.64;
  ctx.strokeStyle = '#6cf4ff'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
  ctx.moveTo(sx - 3, sy - 8); ctx.lineTo(sx - 3 + lw, sy - 0.5); ctx.moveTo(sx + 3, sy - 8); ctx.lineTo(sx + 3 - lw, sy - 0.5); ctx.stroke();
  ctx.drawImage(SPR.pBody, sx - 14, sy - 30 - bob); ctx.drawImage(SPR.pHead, sx - 15, sy - 41.5 - bob);
  ctx.globalAlpha = 0.92; ctx.textAlign = 'center'; ctx.font = '900 9px system-ui,sans-serif'; ctx.fillStyle = '#a8f9ff'; ctx.fillText('CLONE', sx, sy - 46 - bob); ctx.restore();
}

function drawGrappleLine() {
  const gl = G.fx && G.fx.grappleLine; if (!gl || gl.life <= 0) return;
  const a = clamp(gl.life / gl.max, 0, 1), x1 = gl.x1 + SKX * gl.y1, y1 = SKY * gl.y1 - 14, x2 = gl.x2 + SKX * gl.y2, y2 = SKY * gl.y2 - 14;
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(60,245,255,${a * 0.72})`; ctx.lineWidth = 7 * a + 1.5; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = `rgba(235,255,255,${a})`; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.drawImage(SPR.glowCyan, x2 - 22, y2 - 22, 44, 44); ctx.restore();
}

function drawDroneStrikes() {
  const st = G.fx && G.fx.drone && G.fx.drone.strikes; if (!st || !st.length) return;
  for (const s of st) {
    const a = clamp(s.life / s.max, 0, 1), sx = s.x + SKX * s.y, sy = SKY * s.y, bw = 18 + a * 34;
    ctx.save();
    ctx.fillStyle = `rgba(60,255,215,${a * 0.42})`; ctx.fillRect(sx - bw, sy - 900, bw * 2, 900);
    ctx.fillStyle = `rgba(235,255,250,${a * 0.92})`; ctx.fillRect(sx - bw * 0.34, sy - 900, bw * 0.68, 900);
    ctx.strokeStyle = `rgba(125,255,220,${a})`; ctx.lineWidth = 3.5; ell(sx, sy, s.r * (1.15 - a * 0.3), s.r * SKY * (1.15 - a * 0.3)); ctx.stroke();
    ctx.globalAlpha = a; ctx.drawImage(SPR.glowCyan, sx - s.r, sy - s.r * 0.7, s.r * 2, s.r * 1.4); ctx.restore();
  }
}

function drawMinion(m) {
  const sx = m.x + SKX * m.y, gy = SKY * m.y, sy = gy - (m.z || 0) - 10; if (!inView(sx, sy, 48)) return;
  drawShadow(sx, gy, m.r * 0.85, m.r * 0.42, 0.34);
  if (m.type === 'fire_imp') {
    ctx.drawImage(SPR.glowFire, sx - 22, sy - 22, 44, 44);
    ctx.fillStyle = m.flash > 0 ? '#fff' : '#ff5614'; ctx.strokeStyle = '#ffe57a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(sx, sy, m.r, 0, TAU); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = m.flash > 0 ? '#fff' : '#b82414'; ctx.strokeStyle = '#380904'; ctx.lineWidth = 1.8; ell(sx, sy, m.r * 1.1, m.r * 0.88); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe099';
    for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx + sgn * 6, sy - 8); ctx.lineTo(sx + sgn * 10, sy - 16); ctx.lineTo(sx + sgn * 2, sy - 10); ctx.fill(); }
  }
  ctx.fillStyle = '#fff59d'; ctx.beginPath(); ctx.arc(sx - 4, sy - 2, 2.3, 0, TAU); ctx.arc(sx + 4, sy - 2, 2.3, 0, TAU); ctx.fill();
  if (m.hp < m.max) hpBar(sx, sy - m.r - 10, 26, m.hp / m.max, '#ff7840');
}

const _drawItems = [];
let _drawCount = 0;
function pushDrawItem(y, kind, obj) {
  let slot = _drawItems[_drawCount]; if (!slot) slot = _drawItems[_drawCount] = [0, 0, null];
  slot[0] = y; slot[1] = kind; slot[2] = obj; _drawCount++;
}

function drawSecretIsland(M) {
  const isl = M && M.secretIsland; if (!isl) return;
  const sx = isl.x + SKX * isl.y, sy = SKY * isl.y;
  if (!inView(sx, sy, isl.r + 90)) return;
  const r = isl.r, pulse = 0.65 + 0.35 * Math.sin(G.time * 3.2), bob = Math.sin(G.time * 4) * 3;
  ctx.fillStyle = '#2d1c42'; ell(sx, sy + 18, r * 0.96, r * SKY * 0.96); ctx.fill();
  ctx.fillStyle = '#4c3468'; ell(sx, sy, r, r * SKY); ctx.fill();
  ctx.strokeStyle = `rgba(210,155,255,${0.55 + pulse * 0.35})`; ctx.lineWidth = 3; ell(sx, sy, r - 4, (r - 4) * SKY); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,224,115,0.48)'; ctx.lineWidth = 1.6; ell(sx, sy, r * 0.62, r * 0.62 * SKY); ctx.stroke();
  ctx.drawImage(SPR.glowPurple, sx - 76, sy - 76, 152, 152);
  if (imgOk(SPR3D.sanctuary)) ctx.drawImage(SPR3D.sanctuary, sx - 58, sy - 86 + bob, 116, 116);
  // 3 Arcane Chests arrayed around the sanctuary
  const cImg = imgOk(SPR3D.chest) ? SPR3D.chest : SPR.chest;
  for (const off of [[-46, 14], [0, 26], [46, 14]]) {
    const cx = sx + off[0], cy = sy + off[1];
    ctx.drawImage(SPR.glowGold, cx - 26, cy - 38, 52, 52);
    ctx.drawImage(cImg, cx - 24, cy - 42, 48, 48);
  }
  // Mysterious Wizard greeting the rider
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '26px system-ui,sans-serif';
  ctx.fillText('🧙‍♂️', sx, sy - 20 + bob);
  ctx.font = '900 11px system-ui,sans-serif'; ctx.fillStyle = '#f3d5ff';
  ctx.fillText(isl.visited ? '✨ NORTH SANCTUARY' : '🧙‍♂️ SECRET NORTH ISLAND (LAND HERE!)', sx, sy - 66 + bob);
  ctx.textBaseline = 'alphabetic';
}

function drawRiderBreath() {
  const br = G.fx && G.fx.riderBreath; if (!br || br.life <= 0) return;
  const a = clamp(br.life / br.max, 0, 1);
  const sx = br.x + SKX * br.y, sy = SKY * br.y - (br.z || 14);
  const x1 = br.x + Math.cos(br.a - 0.45) * br.range, y1 = br.y + Math.sin(br.a - 0.45) * br.range;
  const x2 = br.x + Math.cos(br.a + 0.45) * br.range, y2 = br.y + Math.sin(br.a + 0.45) * br.range;
  ctx.globalAlpha = a * 0.55; ctx.fillStyle = '#ff6a18';
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(x1 + SKX * y1, SKY * y1 - (br.z || 14)); ctx.lineTo(x2 + SKX * y2, SKY * y2 - (br.z || 14)); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = a * 0.72; ctx.fillStyle = '#fff088';
  ctx.beginPath(); ctx.moveTo(sx, sy);
  const mx1 = br.x + Math.cos(br.a - 0.2) * br.range * 0.78, my1 = br.y + Math.sin(br.a - 0.2) * br.range * 0.78;
  const mx2 = br.x + Math.cos(br.a + 0.2) * br.range * 0.78, my2 = br.y + Math.sin(br.a + 0.2) * br.range * 0.78;
  ctx.lineTo(mx1 + SKX * my1, SKY * my1 - (br.z || 14)); ctx.lineTo(mx2 + SKX * my2, SKY * my2 - (br.z || 14)); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawJournalDrops() {
  const drops = G.journalDrops; if (!drops || !drops.length) return;
  const M = G.M;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const d of drops) {
    if (d.warnOnly && M && M.bridges) { const br = M.bridges[d.bridgeIdx]; if (!br || br.state !== 'warn') continue; }
    const sx = d.x + SKX * d.y, sy = SKY * d.y - (d.z || 14);
    if (!inView(sx, sy, 64)) continue;
    const bob = Math.sin(G.time * 5 + (d.phase || 0)) * 5;
    ctx.drawImage(SPR.glowGold, sx - 28, sy - 28 + bob, 56, 56);
    ctx.strokeStyle = d.col || '#ffe48c'; ctx.lineWidth = 2; ell(sx, SKY * d.y, 18, 18 * SKY); ctx.stroke();
    ctx.font = '20px system-ui,sans-serif'; ctx.fillText(d.emoji || '📜', sx, sy + bob);
    ctx.font = '900 9px system-ui,sans-serif'; ctx.fillStyle = d.col || '#ffe88a';
    ctx.fillText(d.label || 'JOURNAL', sx, sy - 20 + bob);
  }
  ctx.textBaseline = 'alphabetic';
}

function drawPortals() {
  const pt = G.portals; if (!pt) return;
  const pulse = 1 + 0.14 * Math.sin(G.time * 9);
  for (const [x, y, col, lbl] of [[pt.ax, pt.ay, '#5ee8ff', 'A'], [pt.bx, pt.by, '#e078ff', 'B']]) {
    const sx = x + SKX * y, sy = SKY * y; if (!inView(sx, sy, 56)) continue;
    ctx.drawImage(lbl === 'A' ? SPR.glowCyan : SPR.glowPurple, sx - 32, sy - 32, 64, 64);
    ctx.strokeStyle = col; ctx.lineWidth = 3; ell(sx, sy - 8, 22 * pulse, 15 * pulse); ctx.stroke();
    ctx.fillStyle = 'rgba(20,8,40,0.65)'; ell(sx, sy - 8, 15 * pulse, 10 * pulse); ctx.fill();
  }
}

function drawMiniWyrm() {
  const mw = G.miniWyrm; if (!mw || !mw.segs) return;
  ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#7a3c06'; ctx.lineWidth = 1.4;
  for (let i = mw.segs.length - 1; i >= 0; i--) {
    const s = mw.segs[i], sx = s.x + SKX * s.y, sy = SKY * s.y - 18 - Math.sin(G.time * 7 + i * 0.5) * 3;
    if (!inView(sx, sy, 28)) continue;
    const r = i === 0 ? 8.5 : Math.max(3.5, 7.2 - i * 0.35);
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill(); ctx.stroke();
  }
}

function drawMirrorArmy() {
  const P = G.player; if (!P || P.dead || !(G.asc && G.asc.forbMirrorArmy)) return;
  ctx.save(); ctx.globalAlpha = 0.55;
  for (const [ox, oy] of [[-36, 0], [36, 0], [0, -28], [0, 28]]) {
    const sx = (P.x + ox) + SKX * (P.y + oy), sy = SKY * (P.y + oy) - (P.z || 0);
    if (!inView(sx, sy, 48)) continue;
    ctx.drawImage(SPR.glowCyan, sx - 20, sy - 34, 40, 40);
    if (imgOk(SPR3D.hero)) ctx.drawImage(SPR3D.hero, sx - 22, sy - 41, 44, 44);
    else { ctx.drawImage(SPR.pBody, sx - 14, sy - 30); ctx.drawImage(SPR.pHead, sx - 15, sy - 41.5); }
  }
  ctx.restore();
}

function drawAltar() {
  const al = G.altar; if (!al || al.used) return;
  const sx = al.x + SKX * al.y, sy = SKY * al.y; if (!inView(sx, sy, 68)) return;
  const pulse = 0.72 + 0.28 * Math.sin(G.time * 5 + (al.phase || 0)), bob = Math.sin(G.time * 4) * 3;
  drawShadow(sx, sy, 24, 11, 0.38);
  ctx.globalAlpha = 0.65 * pulse; ctx.drawImage(SPR.glowRuby, sx - 48, sy - 58, 96, 96); ctx.globalAlpha = 1;
  if (imgOk(SPR3D.altar)) {
    ctx.drawImage(SPR3D.altar, sx - 38, sy - 64 + bob * 0.5, 76, 76);
  } else {
    ctx.fillStyle = '#380914'; ctx.strokeStyle = '#ff3868'; ctx.lineWidth = 2.2;
    ell(sx, sy - 2, 22, 11); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '24px system-ui,sans-serif';
    ctx.fillText('🩸', sx, sy - 22 + bob);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 10px system-ui,sans-serif'; ctx.fillStyle = '#ff9bb4';
  ctx.fillText('🩸 CURSED ALTAR', sx, sy - 54 + bob * 0.5);
  ctx.textBaseline = 'alphabetic';
}

function drawGhostRival() {
  if (!G.ghostData || !window.DRAGON_META || G.state !== 'playing') return;
  const pt = window.DRAGON_META.sampleGhostAt(G.ghostData, G.time);
  if (!pt) return;
  const sx = pt.x + SKX * pt.y, sy = SKY * pt.y; if (!inView(sx, sy, 60)) return;
  const bob = Math.sin(G.time * 9) * 2;
  ctx.save(); ctx.globalAlpha = 0.45;
  ctx.drawImage(SPR.glowCyan, sx - 26, sy - 42, 52, 52);
  ctx.drawImage(SPR.pBody, sx - 14, sy - 30 - bob); ctx.drawImage(SPR.pHead, sx - 15, sy - 41.5 - bob);
  ctx.globalAlpha = 0.85; ctx.textAlign = 'center'; ctx.font = '900 9.5px system-ui,sans-serif'; ctx.fillStyle = '#c8f8ff';
  ctx.fillText('👻 GHOST', sx, sy - 46 - bob);
  ctx.restore();
}

function drawWorld() {
  const R = G.R, D = G.dragon, P = G.player; segBarsDrawn = 0; segFlashDrawn = 0;
  const mx0 = clamp(viewL + PADX - 4, 0, R.w), my0 = clamp(viewT + PADY - 4, 0, R.h), mx1 = clamp(viewR + PADX + 4, 0, R.w), my1 = clamp(viewB + PADY + 4, 0, R.h);
  if (mx1 - mx0 > 1 && my1 - my0 > 1) ctx.drawImage(R.canvas, mx0 * MAP_K, my0 * MAP_K, (mx1 - mx0) * MAP_K, (my1 - my0) * MAP_K, mx0 - PADX, my0 - PADY, mx1 - mx0, my1 - my0);
  drawSecretIsland(G.M); drawBridges(G.M); drawMagmaFlood(G.M); drawBraziers(G.M); drawHazards(); drawDiveTelegraph(D); drawPortals(); drawAltar(); drawPickups(); drawJournalDrops(); drawShrines(); drawRiderBreath(); drawMirrorArmy(); drawMiniWyrm(); drawGhostRival();
  for (const r of G.rings) {
    const sx = r.x + SKX * r.y, sy = SKY * r.y; if (!inView(sx, sy, r.max + 10)) continue;
    const t = 1 - r.life / r.maxLife, rad = lerp(r.r, r.max, t);
    ctx.strokeStyle = `rgba(${r.col},${1 - t})`; ctx.lineWidth = 3 * (1 - t) + 1; ell(sx, sy - 5, rad, rad * SKY); ctx.stroke();
  }
  _drawCount = 0;
  for (const c of G.chests) if (inView(c.x + SKX * c.y, SKY * c.y, 70)) pushDrawItem(c.y, 0, c);
  for (const s of D.segs) if (s.alive && inView(s.x + SKX * s.y, SKY * s.y - (s.z || 0) * 0.5, 85 + (s.z || 0))) pushDrawItem(s.y + (s.z || 0) * 6 - s.i * 0.01, s.i === D.leader ? 2 : 1, s);
  for (const m of G.minions) if (m.alive && inView(m.x + SKX * m.y, SKY * m.y, 50)) pushDrawItem(m.y + (m.z || 0) * 2, 5, m);
  if (G.fx && G.fx.clone) pushDrawItem(G.fx.clone.y, 4, G.fx.clone);
  if (P && !P.dead) pushDrawItem(G.fx && G.fx.riderT > 0 ? 1e9 : (P.y + (P.z || 0) * 2), 3, P);
  _drawItems.length = _drawCount; _drawItems.sort((a, b) => a[0] - b[0]);
  let wingsDrawn = false; const wingZ = D.flight.wingOpen > 0.02;
  for (let i = 0; i < _drawCount; i++) {
    const it = _drawItems[i];
    if (wingZ && !wingsDrawn && (it[1] === 1 || it[1] === 2) && (it[2].z || 0) > 8) { drawWings(D); wingsDrawn = true; }
    if (it[1] === 0) drawChest(it[2]);
    else if (it[1] === 1 || it[1] === 2) {
      const dsOn = G.darkSide && G.darkSide.active;
      if (dsOn) { ctx.save(); ctx.globalAlpha = 0.28; }
      if (it[1] === 1) drawSegment(it[2], D); else drawHead(it[2], D);
      if (dsOn) ctx.restore();
    }
    else if (it[1] === 4) drawClone(it[2]); else if (it[1] === 5) drawMinion(it[2]); else drawPlayer(it[2]);
  }
  if (wingZ && !wingsDrawn) drawWings(D);
  drawGrappleLine(); drawDroneStrikes();
  if (G.bullets.length) {
    ctx.lineCap = 'round'; ctx.lineWidth = (G.bullets[0].r || 4) * 1.1; ctx.strokeStyle = 'rgba(255,240,175,0.56)'; ctx.beginPath();
    let hasNorm = false, hasCrit = false, anyNormVis = false, anyCritVis = false;
    for (const b of G.bullets) {
      const bx = b.x + SKX * b.y, by = SKY * b.y - b.z;
      if (!inView(bx, by, 40)) { b._vis = 0; continue; }
      b._vis = 1; b._bx = bx; b._by = by;
      if (b.crit) anyCritVis = true; else anyNormVis = true;
      if (b.prev) {
        if (b.crit) hasCrit = true;
        else { ctx.moveTo(b.px + SKX * b.py, SKY * b.py - b.pz); ctx.lineTo(bx, by); hasNorm = true; }
      }
    }
    if (hasNorm) ctx.stroke();
    if (hasCrit) {
      ctx.strokeStyle = 'rgba(255,220,60,0.72)'; ctx.beginPath();
      for (const b of G.bullets) if (b._vis && b.crit && b.prev) { ctx.moveTo(b.px + SKX * b.py, SKY * b.py - b.pz); ctx.lineTo(b._bx, b._by); }
      ctx.stroke();
    }
    if (anyNormVis) {
      ctx.fillStyle = 'rgba(255,212,95,0.44)'; ctx.beginPath();
      for (const b of G.bullets) if (b._vis && !b.crit) { const r = b.r + 3.2; ctx.moveTo(b._bx + r, b._by); ctx.arc(b._bx, b._by, r, 0, TAU); }
      ctx.fill();
      ctx.fillStyle = '#fffef2'; ctx.beginPath();
      for (const b of G.bullets) if (b._vis && !b.crit) { const r = b.r + 0.5; ctx.moveTo(b._bx + r, b._by); ctx.arc(b._bx, b._by, r, 0, TAU); }
      ctx.fill();
    }
    if (anyCritVis) {
      let critSprites = 0, extraCrit = false;
      for (const b of G.bullets) if (b._vis && b.crit) {
        if (critSprites < 8) { critSprites++; const gs = (b.r + 5) * 2.0; ctx.drawImage(SPR.glowCrit, b._bx - gs * 0.5, b._by - gs * 0.5, gs, gs); }
        else extraCrit = true;
      }
      if (extraCrit) {
        ctx.fillStyle = '#ffe34d'; ctx.beginPath();
        let skip = 8;
        for (const b of G.bullets) if (b._vis && b.crit) {
          if (skip > 0) { skip--; continue; }
          const r = b.r + 2.4; ctx.moveTo(b._bx + r, b._by); ctx.arc(b._bx, b._by, r, 0, TAU);
        }
        ctx.fill();
      }
    }
  }
  if (G.fireballs.length) {
    ctx.strokeStyle = 'rgba(255,95,20,0.7)'; ctx.lineWidth = 8; ctx.beginPath(); let hasFb = false;
    for (const f of G.fireballs) {
      const fx = f.x + SKX * f.y, fy = SKY * f.y - 15; if (!inView(fx, fy, 40)) { f._vis = 0; continue; }
      f._vis = 1; f._fx = fx; f._fy = fy;
      if (f.trail.length >= 4) { ctx.moveTo(f.trail[0] + SKX * f.trail[1], SKY * f.trail[1] - 15); ctx.lineTo(fx, fy); hasFb = true; }
    }
    if (hasFb) ctx.stroke();
    for (const f of G.fireballs) if (f._vis) { const gs = (f.r + 7) * 2.2; ctx.drawImage(SPR.glowFire, f._fx - gs * 0.5, f._fy - gs * 0.5, gs, gs); }
  }
  if (G.arcs.length) {
    ctx.strokeStyle = 'rgba(170,240,255,0.88)'; ctx.lineWidth = 2.4; ctx.beginPath(); let anyArc = false;
    for (const a of G.arcs) {
      const x1 = a.x1 + SKX * a.y1, y1 = SKY * a.y1 - 14 - (a.z1 || 0), x2 = a.x2 + SKX * a.y2, y2 = SKY * a.y2 - 14 - (a.z2 || 0);
      if (!inView((x1 + x2) * 0.5, (y1 + y2) * 0.5, 180)) continue;
      anyArc = true; ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + (x2 - x1) * 0.35 + (Math.random() - 0.5) * 11, y1 + (y2 - y1) * 0.35 + (Math.random() - 0.5) * 11);
      ctx.lineTo(x1 + (x2 - x1) * 0.68 + (Math.random() - 0.5) * 11, y1 + (y2 - y1) * 0.68 + (Math.random() - 0.5) * 11);
      ctx.lineTo(x2, y2);
    }
    if (anyArc) ctx.stroke();
  }
  if (G.beams && G.beams.length) {
    ctx.lineCap = 'round';
    for (const bm of G.beams) {
      const a = clamp(bm.life / bm.max, 0, 1);
      const x1 = bm.x1 + SKX * bm.y1, y1 = SKY * bm.y1 - 16, x2 = bm.x2 + SKX * bm.y2, y2 = SKY * bm.y2 - 16;
      ctx.globalAlpha = a * 0.45; ctx.strokeStyle = bm.col; ctx.lineWidth = bm.w * 1.35 * a; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.globalAlpha = a; ctx.strokeStyle = '#fff'; ctx.lineWidth = bm.w * 0.52 * a; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (G.asc && G.asc.weakpoint && D && G.asc.weakSeg >= 0 && D.segs[G.asc.weakSeg] && D.segs[G.asc.weakSeg].alive) {
    const ws = D.segs[G.asc.weakSeg], wx = ws.x + SKX * ws.y, wy = SKY * ws.y - 16 - (ws.z || 0);
    ctx.strokeStyle = '#ffe866'; ctx.lineWidth = 2.6; ell(wx, wy, ws.dr + 6, (ws.dr + 6) * 0.72); ctx.stroke();
  }
  if (G.parts.length) {
    let lastCol = '', lastA = -1;
    for (const p of G.parts) {
      const sx = p.x + SKX * p.y, sy = SKY * p.y - p.z; if (!inView(sx, sy, 12)) continue;
      const qa = Math.round(clamp(p.life / p.max, 0, 1) * 8) / 8;
      if (qa !== lastA) { lastA = qa; ctx.globalAlpha = qa; }
      if (p.col !== lastCol) { lastCol = p.col; ctx.fillStyle = p.col; }
      ctx.fillRect(sx - p.size * 0.5, sy - p.size * 0.5, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
  if (G.darkSide && G.darkSide.active) {
    const ds = G.darkSide;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(14, 5, 32, 0.44)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    ctx.textAlign = 'center';
    // Glowing Mushrooms & Shadow Herbs
    for (const f of ds.forage) {
      const sx = f.x + SKX * f.y, sy = SKY * f.y;
      const col = f.kind === 'mushroom' ? '#d6a4ff' : '#72ffaa';
      ctx.fillStyle = f.kind === 'mushroom' ? 'rgba(180,110,255,0.22)' : 'rgba(90,255,160,0.22)';
      ctx.beginPath(); ctx.arc(sx, sy, 18 + Math.sin(ds.t * 4) * 2, 0, TAU); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.font = '900 20px system-ui,sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(f.emoji, sx, sy + 7);
    }
    // Roaming Shadow Animals (Oregon-Trail hunting targets)
    for (const a of ds.animals) {
      const sx = a.x + SKX * a.y, sy = SKY * a.y;
      ctx.fillStyle = 'rgba(255,180,90,0.22)';
      ctx.beginPath(); ctx.arc(sx, sy, 20, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffbe66'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.font = '900 22px system-ui,sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(a.emoji, sx, sy + 7);
      if (a.hp < a.maxHp) hpBar(sx, sy - 22, 34, a.hp / a.maxHp, '#ffbe66');
    }
    // Dropped Animal Parts
    for (const d of ds.drops) {
      const sx = d.x + SKX * d.y, sy = SKY * d.y;
      ctx.fillStyle = 'rgba(255,232,120,0.28)';
      ctx.beginPath(); ctx.arc(sx, sy, 18 + Math.sin(ds.t * 6) * 2.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffe878'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '900 20px system-ui,sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(d.emoji, sx, sy + 7);
    }
    // Shadow Merchant
    if (ds.merchant && !ds.merchantUsed) {
      const mx = ds.merchant.x + SKX * ds.merchant.y, my = SKY * ds.merchant.y;
      const pulse = 1 + Math.sin(ds.t * 4 + 1) * 0.12;
      ctx.save();
      ctx.fillStyle = 'rgba(170, 90, 255, 0.24)';
      ctx.beginPath(); ctx.arc(mx, my, 30 * pulse, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#d6a4ff'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.textAlign = 'center'; ctx.font = '900 24px system-ui,sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText('🧙‍♂️', mx, my + 8);
      ctx.font = '900 11px system-ui,sans-serif'; ctx.fillStyle = '#e6c2ff';
      ctx.fillText('SHADOW MERCHANT', mx, my - 24);
      ctx.restore();
    }
    if (ds.stalkers) for (const s of ds.stalkers) {
      const sx = s.x + SKX * s.y, sy = SKY * s.y;
      ctx.fillStyle = 'rgba(20,5,35,0.85)'; ctx.beginPath(); ctx.arc(sx, sy, 18, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ff4a8a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '900 20px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('👤', sx, sy + 7);
    }
    if (ds.obsidian) for (const o of ds.obsidian) {
      const sx = o.x + SKX * o.y, sy = SKY * o.y;
      ctx.fillStyle = 'rgba(30,10,50,0.85)'; ctx.beginPath(); ctx.arc(sx, sy, 20, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#f3b8ff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '900 20px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('🖤', sx, sy + 7);
    }
    if (ds.wisps) for (const w of ds.wisps) {
      const sx = w.x + SKX * w.y, sy = SKY * w.y;
      ctx.fillStyle = 'rgba(110,240,255,0.28)'; ctx.beginPath(); ctx.arc(sx, sy, 16, 0, TAU); ctx.fill();
      ctx.font = '900 18px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('👻', sx, sy + 6);
    }
    if (ds.darkPuzzle) {
      const sx = ds.darkPuzzle.x + SKX * ds.darkPuzzle.y, sy = SKY * ds.darkPuzzle.y;
      ctx.fillStyle = 'rgba(255,232,120,0.28)'; ctx.beginPath(); ctx.arc(sx, sy, 22, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffe878'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.font = '900 22px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('🧩', sx, sy + 8);
    }
  }
  if (G.architect && G.architect.active) {
    const ar = G.architect, sx = ar.x + SKX * ar.y, sy = SKY * ar.y - 36;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ar.phase * 1.4);
    ctx.fillStyle = 'rgba(185, 110, 255, 0.28)';
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffe878'; ctx.lineWidth = 3;
    ctx.strokeRect(-26, -26, 52, 52);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#7cf4ff'; ctx.strokeRect(-26, -26, 52, 52);
    ctx.restore();
    ctx.textAlign = 'center'; ctx.font = '900 30px system-ui,sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText('👁️', sx, sy + 10);
    hpBar(sx, sy - 46, 96, ar.hp / ar.maxHp, '#d6a4ff');
    ctx.font = '900 12px system-ui,sans-serif'; ctx.fillStyle = '#ffe878';
    ctx.fillText('⚡ ARCHITECT OF THE SKY', sx, sy - 54);
  }
  if (G.chaosPickups && G.chaosPickups.length) {
    ctx.textAlign = 'center';
    for (const cp of G.chaosPickups) {
      const sx = cp.x + SKX * cp.y, sy = SKY * cp.y - 6 - Math.sin(cp.phase) * 4;
      ctx.fillStyle = 'rgba(255,45,110,0.24)'; ctx.beginPath(); ctx.arc(sx, sy, 20, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ff4a8a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '900 20px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(cp.emoji, sx, sy + 7);
      ctx.font = '900 10px system-ui,sans-serif'; ctx.fillStyle = '#ff9ec2'; ctx.fillText(cp.name, sx, sy - 22);
    }
  }
  if (G.chaosBosses && G.chaosBosses.length) {
    ctx.textAlign = 'center';
    for (const b of G.chaosBosses) {
      const sx = b.x + SKX * b.y, sy = SKY * b.y - 12;
      ctx.fillStyle = 'rgba(25,6,32,0.72)'; ctx.beginPath(); ctx.arc(sx, sy, 24, 0, TAU); ctx.fill();
      ctx.strokeStyle = b.col; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.font = '900 24px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(b.emoji, sx, sy + 8);
      hpBar(sx, sy - 28, 42, b.hp / b.maxHp, b.col);
    }
  }
  if (G.pet && G.pet.discovered && G.player && !G.player.dead) {
    const pet = G.pet, sc = pet.mods ? (pet.mods.scale || 1) : 1;
    const sx = pet.x + SKX * pet.y, sy = SKY * pet.y;
    if (window.DRAGON_PETS && window.DRAGON_PETS.drawPet) window.DRAGON_PETS.drawPet(ctx, pet, sx, sy, sc, G.time);
  }
  if (G.chestReveals && G.chestReveals.length) {
    ctx.textAlign = 'center';
    for (const r of G.chestReveals) {
      const p = clamp(r.t / r.dur, 0, 1);
      const sx = r.x + SKX * r.y, sy = SKY * r.y;
      if (!inView(sx, sy - 50, 90)) continue;
      const fade = p > 0.72 ? clamp(1 - (p - 0.72) / 0.28, 0, 1) : 1;
      const pop = p < 0.35 ? (1 + 0.35 * Math.sin((p / 0.35) * Math.PI)) * (p / 0.35) : 1;
      const lift = 22 + 54 * Math.min(1, p / 0.36) + (p > 0.36 ? Math.sin(p * 14) * 3.5 + (p - 0.36) * 18 : 0);
      // 1) Golden light pillar rising from broken chest
      if (p < 0.78) {
        const ba = (1 - p / 0.78) * 0.52;
        const bw = (28 - p * 18) * (r.mult > 1 ? 1.25 : 1);
        ctx.globalAlpha = ba;
        ctx.fillStyle = r.col;
        ctx.fillRect(sx - bw * 0.5, sy - 115, bw, 118);
        ctx.fillStyle = '#fff9d6';
        ctx.fillRect(sx - bw * 0.22, sy - 110, bw * 0.44, 112);
      }
      // 2) Rotating golden sunburst & glowing medallion behind revealed item
      const iy = sy - lift;
      ctx.save();
      ctx.translate(sx, iy);
      ctx.globalAlpha = fade * 0.85;
      ctx.rotate(r.t * 2.8);
      ctx.fillStyle = r.col;
      const rayR = (24 + Math.sin(r.t * 10) * 3) * pop;
      for (let k = 0; k < 8; k++) {
        ctx.rotate(TAU / 8);
        ctx.beginPath(); ctx.moveTo(0, -rayR); ctx.lineTo(3.5, -6); ctx.lineTo(-3.5, -6); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = fade * 0.92;
      ctx.fillStyle = 'rgba(20,8,4,0.78)';
      ctx.beginPath(); ctx.arc(sx, iy, 18 * pop, 0, TAU); ctx.fill();
      ctx.strokeStyle = r.col; ctx.lineWidth = 2.4; ctx.stroke();
      // 3) Revealed item emoji + floating name pill
      ctx.globalAlpha = fade;
      ctx.font = `900 ${Math.max(12, Math.round(22 * pop))}px system-ui,sans-serif`;
      ctx.fillStyle = '#fff';
      ctx.fillText(r.emoji, sx, iy + 7 * pop);
      ctx.font = '900 12px system-ui,sans-serif';
      ctx.fillStyle = 'rgba(16,6,2,0.88)';
      ctx.fillText(r.name, sx + 1, iy + 27);
      ctx.fillStyle = r.col;
      ctx.fillText(r.name, sx, iy + 26);
    }
    ctx.globalAlpha = 1;
  }
  if (G.texts.length) {
    ctx.textAlign = 'center'; let lastSz = -1;
    for (const t of G.texts) {
      const sx = t.x + SKX * t.y, sy = SKY * t.y - 24 - (1 - t.life / t.max) * 26; if (!inView(sx, sy, 45)) continue;
      if (t.size !== lastSz) { lastSz = t.size; ctx.font = `900 ${t.size}px system-ui,sans-serif`; }
      ctx.globalAlpha = clamp(t.life / t.max * 1.6, 0, 1);
      ctx.fillStyle = 'rgba(24,5,0,0.85)'; ctx.fillText(t.txt, sx + 1.2, sy + 1.2); ctx.fillStyle = t.col; ctx.fillText(t.txt, sx, sy);
    }
    ctx.globalAlpha = 1;
  }
}

// ============================================================ 3D First-Person renderer (zero per-frame gradients!)
function clipPolyNear(pts, near) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], inA = a[1] >= near;
    if (inA) out.push(a);
    if (inA !== (b[1] >= near)) { const t = (near - a[1]) / ((b[1] - a[1]) || 1e-6); out.push([a[0] + (b[0] - a[0]) * t, near, a[2] + (b[2] - a[2]) * t]); }
  }
  return out;
}

function drawFPHead(sx, sy, sc, D, sg) {
  const th = D.theme || LEVEL_THEMES[0], pal = (D && D.paletteIdx) || 0, r = 28 * sc; if (r < 3) return;
  ctx.save(); ctx.translate(sx, sy);
  if (D.flight && D.flight.wingOpen > 0.05) {
    const fl = Math.sin(D.flight.flapPhase) * 0.35, span = r * (3.1 + fl * 0.6) * D.flight.wingOpen;
    ctx.fillStyle = th.wing || '#cc2214'; ctx.strokeStyle = '#2e0506'; ctx.lineWidth = Math.max(1.2, 2 * sc);
    for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sgn * r * 0.6, -r * 0.1); ctx.quadraticCurveTo(sgn * span * 0.55, -r * (1.2 + fl), sgn * span, -r * (0.4 + fl * 1.1)); ctx.quadraticCurveTo(sgn * span * 0.65, r * 0.35, sgn * r * 0.65, r * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  }
  const fp3d = SPR3D.headFp[pal];
  if (imgOk(fp3d)) {
    const sz = r * 3.45;
    ctx.drawImage(fp3d, -sz * 0.5, -sz * 0.56, sz, sz);
    if (D.chargeT > 0 || D.roarT > 0 || D.flight.mode === 'dive') { ctx.fillStyle = `rgba(255,210,60,${0.65 + 0.35 * Math.sin(G.time * 24)})`; ell(0, r * 0.42, r * 0.42, r * 0.24); ctx.fill(); }
    if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, sg.flash * 8)})`; ell(0, 0, r * 1.1, r * 0.96); ctx.fill(); }
    ctx.restore();
    if (sg.hp < sg.max && r > 8) hpBar(sx, sy - r * 1.25, Math.min(72, Math.max(26, r * 1.6)), sg.hp / sg.max, '#ff5a3a');
    return;
  }
  ctx.fillStyle = '#f5dfb0'; ctx.strokeStyle = '#5c3c12'; ctx.lineWidth = Math.max(1, 1.4 * sc);
  for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sgn * r * 0.55, -r * 0.52); ctx.quadraticCurveTo(sgn * r * 1.25, -r * 1.1, sgn * r * 1.38, -r * 1.55); ctx.quadraticCurveTo(sgn * r * 0.85, -r * 1.05, sgn * r * 0.25, -r * 0.72); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = th.headDark; ell(0, r * 0.08, r * 1.06, r * 0.94); ctx.fill();
  ctx.fillStyle = th.headMain; ell(0, 0, r, r * 0.88); ctx.fill();
  ctx.fillStyle = th.headHi; ell(0, -r * 0.36, r * 0.58, r * 0.26); ctx.fill();
  ctx.fillStyle = th.snout; ctx.strokeStyle = th.headDark; ctx.lineWidth = Math.max(1, 1.5 * sc); ell(0, r * 0.34, r * 0.62, r * 0.44); ctx.fill(); ctx.stroke();
  if (D.chargeT > 0 || D.roarT > 0 || D.flight.mode === 'dive') { ctx.fillStyle = `rgba(255,210,60,${0.65 + 0.35 * Math.sin(G.time * 24)})`; ell(0, r * 0.44, r * 0.38, r * 0.22); ctx.fill(); }
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(sgn * r * 0.22, r * 0.5); ctx.lineTo(sgn * r * 0.32, r * 0.82); ctx.lineTo(sgn * r * 0.42, r * 0.48); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff59c'; ell(sgn * r * 0.42, -r * 0.12, r * 0.22, r * 0.16); ctx.fill();
    ctx.fillStyle = '#ff9800'; ell(sgn * r * 0.42, -r * 0.12, r * 0.15, r * 0.12); ctx.fill();
    ctx.fillStyle = '#120300'; ell(sgn * r * 0.42, -r * 0.12, r * 0.06, r * 0.12); ctx.fill();
    ctx.strokeStyle = th.headDark; ctx.lineWidth = Math.max(1.2, 2.2 * sc); ctx.beginPath(); ctx.moveTo(sgn * r * 0.16, -r * 0.04); ctx.lineTo(sgn * r * 0.68, -r * 0.3); ctx.stroke();
  }
  if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, sg.flash * 8)})`; ell(0, 0, r * 1.04, r * 0.92); ctx.fill(); }
  ctx.restore();
  if (sg.hp < sg.max && r > 8) hpBar(sx, sy - r * 1.15, Math.min(72, Math.max(26, r * 1.6)), sg.hp / sg.max, '#ff5a3a');
}

function renderFirstPerson(ox, oy) {
  const M = G.M, P = G.player, D = G.dragon, st = G.stats; if (!M || !P || !D) return;
  const yaw = G.fp.yaw, fx = Math.cos(yaw), fy = Math.sin(yaw), rx = -fy, ry = fx;
  const bob = Math.sin(G.fp.bob) * (P.moving ? 3.2 : 0), EYE_Z = 34 + (P.z || 0) + bob * 0.45, NEAR = 8, FOCAL = Math.min(cw, ch) * 0.78;
  const CX = cw * 0.5 + ox * 1.5, HY = ch * 0.46 + oy * 1.5 + bob * 0.8, MAX_DIST = 430;
  if (SPR.fpBg) ctx.drawImage(SPR.fpBg, 0, 0, cw, ch);
  const yawFrac = ((yaw / TAU) % 1 + 1) % 1; ctx.fillStyle = '#ffe588';
  for (const e of G.embers) { ctx.globalAlpha = 0.32 + 0.38 * Math.sin(e.p); ctx.fillRect((((e.x - yawFrac * (1.2 + e.par)) % 1 + 1) % 1) * cw, e.y * ch, e.s, e.s * 1.3); }
  ctx.globalAlpha = 1;
  const toCam = (wx, wy, wz) => { const dx = wx - P.x, dy = wy - P.y; return [dx * rx + dy * ry, dx * fx + dy * fy, wz - EYE_Z]; };
  const proj = (c) => [CX + (c[0] / c[1]) * FOCAL, HY - (c[2] / c[1]) * FOCAL];
  const addQuadPath = (c0, c1, c2, c3) => {
    if (c0[1] < NEAR && c1[1] < NEAR && c2[1] < NEAR && c3[1] < NEAR) return;
    let poly = [c0, c1, c2, c3];
    if (c0[1] < NEAR || c1[1] < NEAR || c2[1] < NEAR || c3[1] < NEAR) { poly = clipPolyNear(poly, NEAR); if (poly.length < 3) return; }
    const p0 = proj(poly[0]); ctx.moveTo(p0[0], p0[1]);
    for (let i = 1; i < poly.length; i++) { const pi = proj(poly[i]); ctx.lineTo(pi[0], pi[1]); }
    ctx.closePath();
  };
  const drawEdge3D = (a, b) => {
    if (a[1] < NEAR && b[1] < NEAR) return;
    let pA = a, pB = b;
    if (pA[1] < NEAR) { const t = (NEAR - pA[1]) / (pB[1] - pA[1]); pA = [pA[0] + (pB[0] - pA[0]) * t, NEAR, pA[2] + (pB[2] - pA[2]) * t]; }
    else if (pB[1] < NEAR) { const t = (NEAR - pB[1]) / (pA[1] - pB[1]); pB = [pB[0] + (pA[0] - pB[0]) * t, NEAR, pB[2] + (pA[2] - pB[2]) * t]; }
    const sA = proj(pA), sB = proj(pB); ctx.moveTo(sA[0], sA[1]); ctx.lineTo(sB[0], sB[1]);
  };
  const ptx = Math.floor((P.x - MARGIN) / T), pty = Math.floor((P.y - MARGIN) / T), RAD = 12;
  const bands = [[], [], [], []];
  const solid = (tx, ty) => isSolidTile(M, tx, ty);
  for (let ty = Math.max(0, pty - RAD), yMax = Math.min(M.th - 1, pty + RAD); ty <= yMax; ty++) {
    const wy = MARGIN + (ty + 0.5) * T;
    for (let tx = Math.max(0, ptx - RAD), xMax = Math.min(M.tw - 1, ptx + RAD); tx <= xMax; tx++) {
      if (M.solid[ty * M.tw + tx] !== 1) continue;
      const dx = MARGIN + (tx + 0.5) * T - P.x, dy = wy - P.y, d = dx * fx + dy * fy;
      if (d < -T || d > MAX_DIST) continue;
      const lat = dx * rx + dy * ry; if (Math.abs(lat) > Math.max(48, d * 1.25 + 48)) continue;
      const bi = M.bridgeMap ? M.bridgeMap[ty * M.tw + tx] : -1, br = bi >= 0 ? M.bridges[bi] : null;
      if (br && br.kind === 'sink' && br.shift > 0.92) continue;
      let oxW = 0, oyW = 0, zTop = 0;
      if (br) { if (br.kind === 'sink') zTop = -br.shift * 40; else if (br.orient === 'h') oyW = br.slideDir * br.shift * 54; else oxW = br.slideDir * br.shift * 54; }
      const x0 = MARGIN + tx * T + oxW, x1 = x0 + T, y0 = MARGIN + ty * T + oyW, y1 = y0 + T, zBot = zTop - 36;
      const c00 = toCam(x0, y0, zTop), c10 = toCam(x1, y0, zTop), c11 = toCam(x1, y1, zTop), c01 = toCam(x0, y1, zTop);
      const isBO = !!(br && br.open), band = clamp(Math.floor(((d - 80) / 340) * 4), 0, 3);
      const eN = isBO || !solid(tx, ty - 1), eS = isBO || !solid(tx, ty + 1), eW = isBO || !solid(tx - 1, ty), eE = isBO || !solid(tx + 1, ty);
      const wGlow = !!(br && br.state === 'warn' && Math.sin(G.time * (14 + br.warnFrac * 18) + br.phase) > -0.25);
      bands[band].push({ x0, x1, y0, y1, zBot, c00, c10, c11, c01, alt: (tx + ty) & 1, br: !!br, wGlow, eN, eS, eW, eE });
    }
  }
  const WALL_F = ['rgb(55,31,22)', 'rgb(67,35,23)', 'rgb(78,39,24)', 'rgb(88,42,25)'];
  const WALL_S = ['rgb(40,23,18)', 'rgb(50,26,19)', 'rgb(60,30,20)', 'rgb(68,32,21)'];
  const FL_0 = ['rgb(80,60,50)', 'rgb(94,59,44)', 'rgb(108,58,39)', 'rgb(120,57,34)'];
  const FL_1 = ['rgb(88,65,55)', 'rgb(100,63,48)', 'rgb(112,61,42)', 'rgb(123,59,36)'];
  const BR_C = ['rgb(96,68,46)', 'rgb(108,65,42)', 'rgb(120,62,38)', 'rgb(131,60,34)'];
  for (let b = 3; b >= 0; b--) {
    const list = bands[b]; if (!list.length) continue;
    ctx.fillStyle = WALL_F[b]; ctx.beginPath(); let anyWF = false;
    for (const t of list) {
      if (t.eN && P.y < t.y0) { addQuadPath(t.c00, t.c10, toCam(t.x1, t.y0, t.zBot), toCam(t.x0, t.y0, t.zBot)); anyWF = true; }
      if (t.eS && P.y > t.y1) { addQuadPath(t.c11, t.c01, toCam(t.x0, t.y1, t.zBot), toCam(t.x1, t.y1, t.zBot)); anyWF = true; }
    }
    if (anyWF) ctx.fill();
    ctx.fillStyle = WALL_S[b]; ctx.beginPath(); let anyWS = false;
    for (const t of list) {
      if (t.eW && P.x < t.x0) { addQuadPath(t.c01, t.c00, toCam(t.x0, t.y0, t.zBot), toCam(t.x0, t.y1, t.zBot)); anyWS = true; }
      if (t.eE && P.x > t.x1) { addQuadPath(t.c10, t.c11, toCam(t.x1, t.y1, t.zBot), toCam(t.x1, t.y0, t.zBot)); anyWS = true; }
    }
    if (anyWS) ctx.fill();
    let anyF0 = false, anyF1 = false, anyBr = false, anyW = false;
    ctx.fillStyle = FL_0[b]; ctx.beginPath();
    for (const t of list) {
      if (t.br) { if (t.wGlow) anyW = true; else anyBr = true; continue; }
      if (t.alt) { anyF1 = true; continue; }
      addQuadPath(t.c00, t.c10, t.c11, t.c01); anyF0 = true;
    }
    if (anyF0) ctx.fill();
    if (anyF1) { ctx.fillStyle = FL_1[b]; ctx.beginPath(); for (const t of list) if (!t.br && t.alt) addQuadPath(t.c00, t.c10, t.c11, t.c01); ctx.fill(); }
    if (anyBr) { ctx.fillStyle = BR_C[b]; ctx.beginPath(); for (const t of list) if (t.br && !t.wGlow) addQuadPath(t.c00, t.c10, t.c11, t.c01); ctx.fill(); }
    if (anyW) { ctx.fillStyle = '#c45218'; ctx.beginPath(); for (const t of list) if (t.wGlow) addQuadPath(t.c00, t.c10, t.c11, t.c01); ctx.fill(); }
  }
  ctx.strokeStyle = 'rgba(255,198,125,0.62)'; ctx.lineWidth = 1.8; ctx.beginPath(); let anyE = false, anyBE = false;
  for (let b = 0; b < 4; b++) for (const t of bands[b]) {
    if (!t.eN && !t.eS && !t.eW && !t.eE) continue;
    if (t.br) { anyBE = true; continue; }
    anyE = true; if (t.eN) drawEdge3D(t.c00, t.c10); if (t.eS) drawEdge3D(t.c01, t.c11); if (t.eW) drawEdge3D(t.c00, t.c01); if (t.eE) drawEdge3D(t.c10, t.c11);
  }
  if (anyE) ctx.stroke();
  if (anyBE) {
    ctx.strokeStyle = 'rgba(255,225,115,0.82)'; ctx.lineWidth = 2.0; ctx.beginPath();
    for (let b = 0; b < 4; b++) for (const t of bands[b]) if (t.br && (t.eN || t.eS || t.eW || t.eE)) {
      if (t.eN) drawEdge3D(t.c00, t.c10); if (t.eS) drawEdge3D(t.c01, t.c11); if (t.eW) drawEdge3D(t.c00, t.c01); if (t.eE) drawEdge3D(t.c10, t.c11);
    }
    ctx.stroke();
  }
  const drawGroundRing = (wx, wy, rad, fill, stroke, lw) => {
    const cc = toCam(wx, wy, 1.5); if (cc[1] < NEAR + 4 || cc[1] > MAX_DIST) return;
    const sp = proj(cc), sc = FOCAL / cc[1], rxS = rad * sc, ryS = clamp(rad * sc * 0.34, 4, ch * 0.45);
    if (sp[0] + rxS < 0 || sp[0] - rxS > cw) return;
    if (fill) { ctx.fillStyle = fill; ell(sp[0], sp[1], rxS, ryS); ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ell(sp[0], sp[1], rxS, ryS); ctx.stroke(); }
  };
  for (const h of G.hazards) drawGroundRing(h.x, h.y, h.r, h.warn > 0 ? 'rgba(255,120,20,0.28)' : 'rgba(255,95,20,0.45)', h.warn > 0 ? 'rgba(255,210,70,0.85)' : 'rgba(255,220,90,0.8)', h.warn > 0 ? 2 : 2.2);
  if (D.flight && (D.flight.mode === 'telegraph' || D.flight.mode === 'dive')) {
    const p = D.flight.mode === 'telegraph' ? clamp(D.flight.t / D.flight.dur, 0, 1) : 1;
    drawGroundRing(D.flight.tx, D.flight.ty, 74, `rgba(255,40,18,${0.2 + p * 0.25})`, '#ff5828', 3);
    drawGroundRing(D.flight.tx, D.flight.ty, 74 * p, 'rgba(255,130,30,0.35)', '#ffe88a', 2);
  }
  const objs = [];
  const pushObj = (wx, wy, wz, kind, ref) => {
    const c = toCam(wx, wy, wz); if (c[1] < NEAR + 2 || c[1] > MAX_DIST + 80) return;
    const sx = CX + (c[0] / c[1]) * FOCAL; if (sx < -160 || sx > cw + 160) return;
    objs.push({ d: c[1], sx, sy: HY - (c[2] / c[1]) * FOCAL, sc: FOCAL / c[1], kind, ref });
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
  let fpSegBars = 0, fpSegFlashes = 0, fpCritSprites = 0;
  for (const o of objs) {
    const sc = o.sc;
    if (o.kind === 'brazier') {
      const gs = 46 * sc * (0.85 + 0.2 * Math.sin(G.time * 11 + o.ref.phase));
      ctx.drawImage(SPR.glowOrange, o.sx - gs * 0.5, o.sy - gs * 0.6, gs, gs); ctx.fillStyle = '#362119'; ctx.fillRect(o.sx - 5 * sc, o.sy, 10 * sc, 10 * sc);
    } else if (o.kind === 'minion') {
      const m = o.ref, r = clamp(m.r * sc * 1.15, 4, 48);
      if (m.type === 'fire_imp') ctx.drawImage(SPR.glowFire, o.sx - r * 2, o.sy - r * 2, r * 4, r * 4);
      ctx.fillStyle = m.flash > 0 ? '#fff' : (m.type === 'fire_imp' ? '#ff5614' : '#b82414'); ctx.strokeStyle = '#ffe57a'; ctx.lineWidth = Math.max(1.2, 1.8 * sc);
      ctx.beginPath(); ctx.arc(o.sx, o.sy, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff59d'; ctx.beginPath(); ctx.arc(o.sx - r * 0.3, o.sy - r * 0.15, Math.max(1.5, r * 0.18), 0, TAU); ctx.arc(o.sx + r * 0.3, o.sy - r * 0.15, Math.max(1.5, r * 0.18), 0, TAU); ctx.fill();
      if (m.hp < m.max && sc > 0.2) hpBar(o.sx, o.sy - r - 8, Math.min(48, 28 * sc), m.hp / m.max, '#ff7840');
    } else if (o.kind === 'chest') {
      const c = o.ref, w = (c.locked ? 48 : 44) * sc, h = (c.locked ? 48 : 44) * sc;
      if (c.locked) {
        const kc = KEY_COLORS[c.keyColor] || KEY_COLORS.ruby, hasKey = P.keys && (P.keys[c.keyColor] || 0) > 0;
        ctx.globalAlpha = hasKey ? 0.85 : 0.52; ctx.drawImage(SPR[kc.glow] || SPR.glowRuby, o.sx - w * 0.78, o.sy - h * 1.12, w * 1.56, w * 1.56); ctx.globalAlpha = 1;
        const v3d = SPR3D.vault[c.keyColor] || SPR3D.vault.ruby;
        ctx.drawImage(imgOk(v3d) ? v3d : (SPR.metalChest[c.keyColor] || SPR.metalChest.ruby), o.sx - w * 0.5, o.sy - h * 0.9, w, h);
        if (sc > 0.25) {
          const titan = G.fx && G.fx.titanT > 0; ctx.textAlign = 'center'; ctx.font = `900 ${clamp(Math.round(11 * sc * 0.65), 10, 15)}px system-ui,sans-serif`;
          ctx.fillStyle = hasKey ? '#fff4a8' : (titan ? '#ffe078' : kc.hi);
          ctx.fillText(hasKey ? '🔓 WALK UP TO OPEN (2×)' : (titan ? '🦖 TITAN BREAKABLE!' : `🔒 ${kc.name.toUpperCase()} VAULT`), o.sx, o.sy - h * 0.94);
        }
        if (c.hp < c.max && sc > 0.2) hpBar(o.sx, o.sy - h * 1.08, Math.min(72, 40 * sc), c.hp / c.max, kc.col);
      } else {
        ctx.globalAlpha = 0.5; ctx.drawImage(SPR.glowGold, o.sx - w * 0.72, o.sy - h * 1.05, w * 1.44, w * 1.44); ctx.globalAlpha = 1;
        ctx.drawImage(imgOk(SPR3D.chest) ? SPR3D.chest : SPR.chest, o.sx - w * 0.5, o.sy - h * 0.9, w, h);
        if (c.hp < c.max && sc > 0.2) hpBar(o.sx, o.sy - h, Math.min(64, 34 * sc), c.hp / c.max, '#ffd23a');
      }
    } else if (o.kind === 'pickup') {
      const sp = SPR.pickup[o.ref.id]; if (!sp) continue;
      const sz = clamp(52 * sc, 20, 128);
      ctx.drawImage(sp, o.sx - sz * 0.5, o.sy - sz * 0.5, sz, sz);
    } else if (o.kind === 'seg') {
      const sg = o.ref, spined = sg.i % 2 === 1 && sg.dr > 13, img3d = spined ? SPR3D.segSpinePal[pal][sg.col] : SPR3D.segPal[pal][sg.col];
      const sScale = (sg.dr / 28) * sc * 0.95;
      const iw = imgOk(img3d) ? 80 * sScale : 76 * sScale, ih = imgOk(img3d) ? 80 * sScale : 84 * sScale;
      ctx.drawImage(imgOk(img3d) ? img3d : (spined ? SPR.segSpinePal[pal][sg.col] : SPR.segPal[pal][sg.col]), o.sx - iw * 0.5, o.sy - ih * 0.55, iw, ih);
      if (sg.flash > 0 && fpSegFlashes < 10) { fpSegFlashes++; ctx.fillStyle = sg.flash > 0.055 ? 'rgba(255,252,220,0.62)' : 'rgba(255,240,180,0.34)'; ctx.fillRect(o.sx - iw * 0.28, o.sy - ih * 0.25, iw * 0.56, ih * 0.5); }
      if (sg.hp < sg.max && sc > 0.22 && fpSegBars < 6) { fpSegBars++; hpBar(o.sx, o.sy - ih * 0.58, Math.min(54, 28 * sc), sg.hp / sg.max, sg.hp / sg.max > 0.35 ? '#6bff6b' : '#ff6a4a'); }
    } else if (o.kind === 'head') drawFPHead(o.sx, o.sy, sc * 0.95, D, o.ref);
    else if (o.kind === 'bullet') {
      if (o.ref.crit && fpCritSprites < 8) { fpCritSprites++; const gs = clamp((o.ref.r + 5) * 2.1 * sc, 8, 40); ctx.drawImage(SPR.glowCrit, o.sx - gs * 0.5, o.sy - gs * 0.5, gs, gs); }
      else { const r = clamp((o.ref.r + 1.5) * sc, 2.2, 14); ctx.fillStyle = o.ref.crit ? '#ffe34d' : '#fff8d6'; ctx.beginPath(); ctx.arc(o.sx, o.sy, r, 0, TAU); ctx.fill(); }
    }
    else if (o.kind === 'fireball') { const gs = clamp((o.ref.r + 8) * 2.4 * sc, 10, 74); ctx.drawImage(SPR.glowFire, o.sx - gs * 0.5, o.sy - gs * 0.5, gs, gs); }
    else if (o.kind === 'part') { const sz = clamp(o.ref.size * sc * 1.1, 1.5, 14); ctx.globalAlpha = clamp(o.ref.life / o.ref.max, 0, 1); ctx.fillStyle = o.ref.col; ctx.fillRect(o.sx - sz * 0.5, o.sy - sz * 0.5, sz, sz); ctx.globalAlpha = 1; }
  }
  if (G.texts.length) {
    ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,4,0,0.85)';
    for (const t of G.texts) {
      const cc = toCam(t.x, t.y, 26 + (1 - t.life / t.max) * 28); if (cc[1] < NEAR + 6 || cc[1] > MAX_DIST) continue;
      const sp = proj(cc); if (sp[0] < -40 || sp[0] > cw + 40) continue;
      ctx.font = `900 ${clamp(Math.round(t.size * (FOCAL / cc[1]) * 0.55), 11, 24)}px system-ui,sans-serif`;
      ctx.globalAlpha = clamp(t.life / t.max * 1.6, 0, 1); ctx.strokeText(t.txt, sp[0], sp[1]); ctx.fillStyle = t.col; ctx.fillText(t.txt, sp[0], sp[1]);
    }
    ctx.globalAlpha = 1;
  }
  if (G.fp.target) {
    const t = G.fp.target, cc = toCam(t.x, t.y, (t.z || 0) + (t.dr ? t.dr * 0.8 : 16));
    if (cc[1] > NEAR + 4 && cc[1] < MAX_DIST + 80) {
      const sp = proj(cc), sz = clamp(24 * (FOCAL / cc[1]), 14, 42);
      ctx.strokeStyle = '#ffe566'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(sp[0], sp[1] - sz); ctx.lineTo(sp[0] + sz, sp[1]); ctx.lineTo(sp[0], sp[1] + sz); ctx.lineTo(sp[0] - sz, sp[1]); ctx.closePath(); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(255,245,215,0.72)'; ctx.lineWidth = 1.8; ctx.beginPath();
  ctx.moveTo(CX - 11, HY); ctx.lineTo(CX - 4, HY); ctx.moveTo(CX + 4, HY); ctx.lineTo(CX + 11, HY); ctx.moveTo(CX, HY - 11); ctx.lineTo(CX, HY - 4); ctx.moveTo(CX, HY + 4); ctx.lineTo(CX, HY + 11); ctx.stroke();
  ctx.fillStyle = '#fff3b8'; ctx.fillRect(CX - 1.5, HY - 1.5, 3, 3);
  const rec = P.muzzle > 0 ? 15 : 0, gx = cw * 0.72 + Math.cos(G.fp.bob * 0.5) * (P.moving ? 6 : 0) + rec * 0.8, gy = ch * 0.89 + Math.abs(Math.sin(G.fp.bob * 0.5)) * (P.moving ? 8 : 0) + rec;
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(0.46);
  if (P.muzzle > 0) ctx.drawImage(SPR.glowBullet, -138, -46, 90, 90);
  ctx.fillStyle = '#1f2330'; ctx.strokeStyle = '#0d0f17'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-98, -18); ctx.lineTo(52, -24); ctx.lineTo(64, 34); ctx.lineTo(-82, 22); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#3a4259'; ctx.fillRect(-108, -12, 16, 20); ctx.strokeRect(-108, -12, 16, 20);
  ctx.fillStyle = st.chainLightning > 0 ? '#7ae8ff' : st.burnDps > 0 ? '#ff9632' : st.slowPct > 0 ? '#a8f0ff' : '#9ed4ff'; ctx.fillRect(-86, -10, 120, 9);
  ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.48; ctx.fillRect(-82, -8, 104, 3); ctx.globalAlpha = 1;
  ctx.fillStyle = '#2596ff'; ctx.strokeStyle = '#0f3c96'; ctx.lineWidth = 2.2; ell(24, 24, 34, 24); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8fe2ff'; ell(16, 15, 14, 8); ctx.fill(); ctx.restore();
  ctx.strokeStyle = 'rgba(213,140,255,0.45)'; ctx.lineWidth = 2.5; const m = 10, ln = 26; ctx.beginPath();
  ctx.moveTo(m, m + ln); ctx.lineTo(m, m); ctx.lineTo(m + ln, m); ctx.moveTo(cw - m - ln, m); ctx.lineTo(cw - m, m); ctx.lineTo(cw - m, m + ln);
  ctx.moveTo(m, ch - m - ln); ctx.lineTo(m, ch - m); ctx.lineTo(m + ln, ch - m); ctx.moveTo(cw - m - ln, ch - m); ctx.lineTo(cw - m, ch - m); ctx.lineTo(cw - m, ch - m - ln); ctx.stroke();
}

function drawAnomalyPostFx(camX, camY, curZoom, mirror, isFP) {
  const fx = G.fx, P = G.player; if (!fx || G.state === 'title') return;
  if (P && P.poisonT > 0) { ctx.fillStyle = 'rgba(72,210,36,0.1)'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = 'rgba(124,255,58,0.68)'; ctx.lineWidth = 5; ctx.strokeRect(2.5, 2.5, cw - 5, ch - 5); }
  if (P && P.curseFuryT > 0) { ctx.strokeStyle = 'rgba(255,43,110,0.65)'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, cw - 4, ch - 4); }
  if (fx.chronoT > 0) { ctx.fillStyle = 'rgba(35,155,255,0.12)'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = 'rgba(95,235,255,0.58)'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, cw - 4, ch - 4); }
  if (fx.mirrorT > 0) {
    ctx.fillStyle = 'rgba(170,65,255,0.09)'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = 'rgba(218,125,255,0.72)'; ctx.lineWidth = 5; ctx.strokeRect(2.5, 2.5, cw - 5, ch - 5);
    ctx.strokeStyle = 'rgba(235,180,255,0.18)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cw * 0.5, 0); ctx.lineTo(cw * 0.5, ch); ctx.stroke();
  }
  if (fx.eclipseT > 0 && SPR.eclipseMask && !fx.drone.active) {
    const P = G.player, D = G.dragon; let px = cw * 0.5, py = ch * 0.5, r = Math.min(cw, ch) * 0.44;
    if (!isFP && P) { let sx0 = (P.x + SKX * P.y - camX) * curZoom + cw * 0.5; px = mirror ? cw - sx0 : sx0; py = (SKY * P.y - 16 - camY) * curZoom + ch * 0.5; r = clamp(215 * curZoom, 150, 295); }
    const x0 = Math.floor(px - r), y0 = Math.floor(py - r), sz = Math.ceil(r * 2);
    ctx.drawImage(SPR.eclipseMask, x0, y0, sz, sz); ctx.fillStyle = 'rgba(6,2,10,0.95)';
    if (y0 > 0) ctx.fillRect(0, 0, cw, y0); if (y0 + sz < ch) ctx.fillRect(0, y0 + sz, cw, ch - (y0 + sz));
    const midY = Math.max(0, y0), midH = Math.min(ch, y0 + sz) - midY;
    if (midH > 0) { if (x0 > 0) ctx.fillRect(0, midY, x0, midH); if (x0 + sz < cw) ctx.fillRect(x0 + sz, midY, cw - (x0 + sz), midH); }
    if (D && D.segs[D.leader] && D.segs[D.leader].alive) {
      const h = D.segs[D.leader]; let ex = -999, ey = -999, sep = 8;
      if (!isFP) { let hx = (h.x + SKX * h.y - camX) * curZoom + cw * 0.5; ex = mirror ? cw - hx : hx; ey = (SKY * h.y - 26 - (h.z || 0) - camY) * curZoom + ch * 0.5; sep = 7 * curZoom; }
      else if (P) {
        const dx = h.x - P.x, dy = h.y - P.y, fwd = dx * Math.cos(G.fp.yaw) + dy * Math.sin(G.fp.yaw), right = -dx * Math.sin(G.fp.yaw) + dy * Math.cos(G.fp.yaw);
        if (fwd > 22) { const f = Math.min(cw, ch) * 0.72; ex = cw * 0.5 + (right / fwd) * f; ey = ch * 0.46 - ((22 + (h.z || 0) - 34) / fwd) * f; sep = clamp(2400 / fwd, 4, 24); }
      }
      if (ex > -40 && ex < cw + 40 && ey > -40 && ey < ch + 40) {
        ctx.drawImage(SPR.glowFire, ex - sep * 3, ey - sep * 2, sep * 6, sep * 4); ctx.fillStyle = '#fff89c';
        ctx.beginPath(); ctx.arc(ex - sep, ey, Math.max(2.6, sep * 0.45), 0, TAU); ctx.arc(ex + sep, ey, Math.max(2.6, sep * 0.45), 0, TAU); ctx.fill();
      }
    }
    if (!isFP && G.journalDrops && G.journalDrops.length) {
      for (const jd of G.journalDrops) {
        if (!jd.eclipseOnly) continue;
        let jx = (jd.x + SKX * jd.y - camX) * curZoom + cw * 0.5;
        if (mirror) jx = cw - jx;
        const jy = (SKY * jd.y - 16 - camY) * curZoom + ch * 0.5;
        if (jx > -40 && jx < cw + 40 && jy > -40 && jy < ch + 40) {
          ctx.drawImage(SPR.glowPurple, jx - 28, jy - 28, 56, 56);
          ctx.fillStyle = '#f3d5ff'; ctx.beginPath(); ctx.arc(jx, jy, 4.5, 0, TAU); ctx.fill();
        }
      }
    }
  }
  if (fx.drone.active) {
    ctx.fillStyle = 'rgba(8,34,24,0.16)'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = 'rgba(95,255,185,0.11)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 40; x < cw; x += 64) { ctx.moveTo(x, 0); ctx.lineTo(x, ch); } for (let y = 40; y < ch; y += 64) { ctx.moveTo(0, y); ctx.lineTo(cw, y); } ctx.stroke();
    let rx = input.mx, ry = input.my;
    if (!input.mouseIn && G.dragon && G.dragon.segs[G.dragon.leader]) { const h = G.dragon.segs[G.dragon.leader]; rx = (h.x + SKX * h.y - camX) * curZoom + cw * 0.5; ry = (SKY * h.y - camY) * curZoom + ch * 0.5; }
    const rad = Math.max(24, 112 * curZoom); ctx.strokeStyle = 'rgba(115,255,215,0.88)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(rx, ry, rad, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(rx - rad - 12, ry); ctx.lineTo(rx - 10, ry); ctx.moveTo(rx + 10, ry); ctx.lineTo(rx + rad + 12, ry); ctx.moveTo(rx, ry - rad - 12); ctx.lineTo(rx, ry - 10); ctx.moveTo(rx, ry + 10); ctx.lineTo(rx, ry + rad + 12); ctx.stroke();
    ctx.fillStyle = 'rgba(6,28,22,0.84)'; ctx.fillRect(cw * 0.5 - 238, ch - 46, 476, 28); ctx.strokeStyle = '#6bffc8'; ctx.lineWidth = 1.5; ctx.strokeRect(cw * 0.5 - 238, ch - 46, 476, 28);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 12px system-ui,sans-serif'; ctx.fillStyle = '#a8ffe2';
    ctx.fillText(`🛰️ CLICK / TAP TARGET OR PRESS SPACE FOR ORBITAL LASER (${fx.drone.shots} LEFT)`, cw * 0.5, ch - 32);
  }
}

function drawOverlay() {
  if (G.state === 'title') return;
  const D = G.dragon, P = G.player, fx = G.fx, drone = fx && fx.drone.active, mirror = fx && fx.mirrorT > 0 && !drone;
  if (!G.fp.active && !drone) {
    const arrow = (x, y, col) => {
      let px = (x + SKX * y - G.cam.x) * zoom + cw / 2; if (mirror) px = cw - px; const py = (SKY * y - G.cam.y) * zoom + ch / 2, m = 34;
      if (px > m && px < cw - m && py > m + 20 && py < ch - m) return;
      const cx = cw / 2, cy = ch / 2, dx = px - cx, dy = py - cy, k = Math.min((cw / 2 - m) / (Math.abs(dx) || 1), (ch / 2 - m) / (Math.abs(dy) || 1));
      ctx.save(); ctx.translate(cx + dx * k, cy + dy * k); ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    };
    if (G.state === 'playing' || G.state === 'upgrade') {
      if (fx && fx.swap.active) {
        let bt = null, bd = 1e9; for (const t of fx.swap.totems) if (t.alive) { const d = hyp(t.x - D.x, t.y - D.y); if (d < bd) { bd = d; bt = t; } }
        if (bt) arrow(bt.x, bt.y, '#ffe552');
      } else {
        if (((fx && fx.riderT > 0) || (G.asc && G.asc.forbWings)) && G.M && G.M.secretIsland && !G.M.secretIsland.visited) arrow(G.M.secretIsland.x, G.M.secretIsland.y, '#d89eff');
        const h = D.segs[D.leader]; if (h && h.alive) arrow(h.x, h.y, D.flight.mode !== 'ground' ? '#ff9d2a' : '#ff3a22');
        let bc = null, bd = 1e9; for (const c of G.chests) { const d = hyp(c.x - P.x, c.y - P.y); if (d < bd) { bd = d; bc = c; } }
        if (bc) arrow(bc.x, bc.y, bc.locked ? KEY_COLORS[bc.keyColor].col : '#ffd23a');
      }
    }
  } else if (G.fp.active && G.state === 'playing') {
    const h = D.segs[D.leader];
    if (h && h.alive && hyp(h.x - P.x, h.y - P.y) < 260 && (h.x - P.x) * Math.cos(G.fp.yaw) + (h.y - P.y) * Math.sin(G.fp.yaw) < 0) {
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(G.time * 16);
      ctx.fillStyle = 'rgba(180,22,12,0.88)'; ctx.fillRect(cw * 0.5 - 108, ch - 52, 216, 26); ctx.strokeStyle = '#ff9966'; ctx.lineWidth = 1.6; ctx.strokeRect(cw * 0.5 - 108, ch - 52, 216, 26);
      ctx.textAlign = 'center'; ctx.font = '900 13px system-ui,sans-serif'; ctx.fillStyle = '#fff2c8'; ctx.fillText('⚠ DRAGON RIGHT BEHIND YOU!', cw * 0.5, ch - 34); ctx.globalAlpha = 1;
    }
  }
  if (false && !drone && SETTINGS.showMinimap) {
    const mm = G.R.mini, mw = Math.min(170, cw * 0.26), sc = mw / mm.width, mh = mm.height * sc;
    if (!G.R.miniLive) { const ml = document.createElement('canvas'); ml.width = mm.width; ml.height = mm.height; G.R.miniLive = ml; G.R.miniLiveCtx = ml.getContext('2d'); G.R.miniTick = -99; }
    if (tickCounter - G.R.miniTick >= 8 || tickCounter < G.R.miniTick) {
      G.R.miniTick = tickCounter; const mg = G.R.miniLiveCtx, invT = 3 / T;
      const dot = (x, y, sz, col) => { const z = sz / sc; mg.fillStyle = col; mg.fillRect((x - MARGIN) * invT - z * 0.5, (y - MARGIN) * invT - z * 0.5, z, z); };
      mg.clearRect(0, 0, mm.width, mm.height); mg.drawImage(mm, 0, 0);
      if (G.M && G.M.bridges) for (const b of G.M.bridges) if (b.open || b.state === 'warn') { mg.fillStyle = b.open ? '#2c0904' : '#ffaa28'; mg.fillRect((b.x0 - MARGIN) * invT, (b.y0 - MARGIN) * invT, 6, 6); }
      for (const c of G.chests) dot(c.x, c.y, c.locked ? 4.5 : 3.5, c.locked ? KEY_COLORS[c.keyColor].col : '#ffd23a');
      for (const pk of G.pickups) { const it = ITEMS[pk.id]; if (it) dot(pk.x, pk.y, (it.slot === 'key' || it.slot === 'view' || it.slot === 'anomaly') ? 4.2 : 3, it.col || '#6bff95'); }
      for (const m of G.minions) if (m.alive) dot(m.x, m.y, 4, m.type === 'fire_imp' ? '#ffae38' : '#ff4d28');
      if (fx && fx.swap.active) for (const t of fx.swap.totems) if (t.alive) dot(t.x, t.y, 7, '#fff066');
      if (fx && fx.clone) dot(fx.clone.x, fx.clone.y, 5, '#6cf4ff');
      if (G.altar && !G.altar.used) dot(G.altar.x, G.altar.y, 5.5, '#ff2e63');
      if (G.ghostData && window.DRAGON_META) { const gp = window.DRAGON_META.sampleGhostAt(G.ghostData, G.time); if (gp) dot(gp.x, gp.y, 5, '#e8fbff'); }
      const segStep = D.segs.length > 40 ? 3 : 1;
      for (let si = 0; si < D.segs.length; si++) {
        const s = D.segs[si]; if (!s.alive) continue;
        const isH = s.i === D.leader; if (!isH && (si % segStep) !== 0) continue;
        dot(s.x, s.y, isH ? 4.8 : 2.6, isH ? (D.flight.mode !== 'ground' ? '#fff066' : '#ff2a10') : '#ff6a3a');
      }
      if (G.fp.active) { const px = (P.x - MARGIN) * invT, py = (P.y - MARGIN) * invT; mg.fillStyle = 'rgba(130,235,255,0.34)'; mg.beginPath(); mg.moveTo(px, py); mg.arc(px, py, 22 / sc, G.fp.yaw - 0.55, G.fp.yaw + 0.55); mg.closePath(); mg.fill(); }
      dot(P.x, P.y, 6, '#6fd0ff');
    }
    ctx.globalAlpha = 0.92; ctx.drawImage(G.R.miniLive, cw - mw - 12, 56, mw, mh); ctx.globalAlpha = 1;
  }
  if (SETTINGS.showCombo && G.state === 'playing') {
    const cb = G.combo, scRound = Math.round(G.score);
    if (scRound !== lastScoreVal) { lastScoreVal = scRound; lastScoreStr = `⭐ ${scRound.toLocaleString()}`; }
    ctx.fillStyle = 'rgba(18,8,5,0.78)'; ctx.strokeStyle = 'rgba(255,205,115,0.42)'; ctx.lineWidth = 1.4; ctx.fillRect(14, ch - 42, 134, 26); ctx.strokeRect(14, ch - 42, 134, 26);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '900 12px system-ui,sans-serif'; ctx.fillStyle = '#ffe588'; ctx.fillText(lastScoreStr, 22, ch - 29);
    if (cb && (cb.count > 0 || cb.meter > 4)) {
      const rk = styleRank(cb.count), bx = 14, by = ch - 68, bw = 134, bh = 18;
      if (cb.count !== lastCbCnt || cb.mult !== lastCbMult) { lastCbCnt = cb.count; lastCbMult = cb.mult; lastCbStr = `${cb.count} HIT · ×${cb.mult.toFixed(2)}`; }
      ctx.fillStyle = 'rgba(12,6,18,0.84)'; ctx.fillRect(bx, by, bw, bh); ctx.fillStyle = rk.col; ctx.fillRect(bx + 1, by + 1, (bw - 2) * clamp(cb.meter / 100, 0, 1), bh - 2);
      ctx.strokeStyle = rk.col; ctx.lineWidth = 1.3; ctx.strokeRect(bx, by, bw, bh);
      ctx.textAlign = 'center'; ctx.font = '900 10.5px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(lastCbStr, bx + bw * 0.5, by + bh * 0.5 + 0.5);
      ctx.fillStyle = 'rgba(18,8,14,0.9)'; ctx.fillRect(bx + bw + 6, by - 4, 34, 24); ctx.strokeStyle = rk.col; ctx.lineWidth = 1.6; ctx.strokeRect(bx + bw + 6, by - 4, 34, 24);
      ctx.font = '900 14px system-ui,sans-serif'; ctx.fillStyle = rk.col; ctx.fillText(rk.r, bx + bw + 23, by + 8.5);
      if (cb.textT > 0 && cb.text) {
        ctx.globalAlpha = clamp(cb.textT / 0.45, 0, 1); ctx.font = '900 16px system-ui,sans-serif';
        ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillText(cb.text, bx + bw * 0.5 + 1.2, by - 11.8); ctx.fillStyle = rk.col; ctx.fillText(cb.text, bx + bw * 0.5, by - 13);
        ctx.globalAlpha = 1;
      }
    }
    if (P && (P.adrenalineChain || 0) >= 1) {
      const chn = P.adrenalineChain, mult = (1 + chn * 0.4).toFixed(1), ax = 156, ay = ch - 42;
      ctx.fillStyle = 'rgba(28,12,4,0.86)'; ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.5;
      ctx.fillRect(ax, ay, 134, 26); ctx.strokeRect(ax, ay, 134, 26);
      ctx.textAlign = 'center'; ctx.font = '900 11px system-ui,sans-serif'; ctx.fillStyle = '#ffe878';
      ctx.fillText(`⚡ CHAIN ×${chn} (${mult}×)`, ax + 67, ay + 13);
    }
    if (G.ghostData) {
      const diff = G.time - G.ghostData.time, ahead = diff <= 0;
      const gx = (P && (P.adrenalineChain || 0) >= 1) ? 298 : 156, gy = ch - 42;
      ctx.fillStyle = 'rgba(8,22,28,0.84)'; ctx.strokeStyle = ahead ? '#6bffa8' : '#ff8866'; ctx.lineWidth = 1.4;
      ctx.fillRect(gx, gy, 132, 26); ctx.strokeRect(gx, gy, 132, 26);
      ctx.textAlign = 'center'; ctx.font = '900 10.5px system-ui,sans-serif'; ctx.fillStyle = ahead ? '#9cffc4' : '#ffb098';
      ctx.fillText(`👻 ${ahead ? '' : '+'}${diff.toFixed(1)}s ${ahead ? 'AHEAD' : 'BEHIND'}`, gx + 66, gy + 13);
    }
    ctx.textBaseline = 'alphabetic';
  }
  if (input.joy) {
    const j = input.joy; ctx.globalAlpha = 0.42; ctx.fillStyle = '#140602'; ctx.beginPath(); ctx.arc(j.bx, j.by, 56, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(255,210,120,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.globalAlpha = 0.85; ctx.fillStyle = '#ffdf9a'; ctx.beginPath(); ctx.arc(j.bx + j.vx * 40, j.by + j.vy * 40, 24, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  }
}

let lastScoreVal = -1, lastScoreStr = '⭐ 0', lastCbCnt = -1, lastCbMult = -1, lastCbStr = '';
let lastFlashStr = '0';
function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sh = G.shake, ox = sh > 0.1 ? (Math.random() - 0.5) * sh * 1.6 : 0, oy = sh > 0.1 ? (Math.random() - 0.5) * sh * 1.6 : 0;
  if (G.fp.active && G.state !== 'title' && G.M) { renderFirstPerson(ox, oy); drawAnomalyPostFx(0, 0, zoom, false, true); drawOverlay(); }
  else {
    drawBackground(); if (!G.M) return;
    const drone = G.fx && G.fx.drone.active && G.state !== 'title', mirror = G.fx && G.fx.mirrorT > 0 && !drone && G.state !== 'title';
    const dc = drone ? droneCam() : null, camX = (dc ? dc.cx : G.cam.x) + ox, camY = (dc ? dc.cy : G.cam.y) + oy, curZoom = dc ? dc.z : zoom, kk = dpr * curZoom;
    viewL = camX - cw / (2 * curZoom); viewR = camX + cw / (2 * curZoom); viewT = camY - ch / (2 * curZoom); viewB = camY + ch / (2 * curZoom);
    ctx.setTransform(mirror ? -kk : kk, 0, 0, kk, (dpr * cw) / 2 + (mirror ? camX : -camX) * kk, (dpr * ch) / 2 - camY * kk);
    drawWorld(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawAnomalyPostFx(camX, camY, curZoom, mirror, false); drawOverlay();
  }
  const fl = $('flash'), fs = G.flash > 0.01 ? String(Math.round(Math.min(1, G.flash) * 50) / 50) : '0';
  if (fs !== lastFlashStr) { lastFlashStr = fs; fl.style.display = fs === '0' ? 'none' : 'block'; fl.style.opacity = fs; }
}

function bindInput() {
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || window.__onlineLocked) return;
    const k = e.key.toLowerCase(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    input.keys[k] = true;
    if (k === ' ' || k === 'shift') triggerDash();
    if (k === 'j') triggerJump();
    if (k === 'q') usePotion();
    if (k === 'e') useActiveItem();
    if (k === 'v' && G.state === 'playing') { if (G.fp.active) toggleFirstPerson(false); else if (G.fx && G.fx.drone.active) { G.fx.drone.active = false; G.fx.drone.t = 0; } }
    if (k === 'm') toggleMute();
    if (k === 'p' || k === 'escape') togglePause();
    if (k === 'b' && G.state === 'playing') { if (G.lastFoundJournal) { if ($('journal-toast')) $('journal-toast').classList.remove('on'); showJournalPage(G.lastFoundJournal, false); } else openJournalCodex(); }
    if (G.state === 'upgrade' && (k === '1' || k === '2' || (k === '3' && G.offerObjs && G.offerObjs.length >= 3))) pickUpgrade(+k - 1);
    if (k === 'enter') { if (G.state === 'title' || G.state === 'over') startGame(); else if (G.state === 'win') nextLevel(); else if (G.state === 'paused') togglePause(); }
    initAudio();
  });
  window.addEventListener('keyup', (e) => { delete input.keys[e.key.toLowerCase()]; });
  window.addEventListener('blur', () => { input.keys = {}; input.mouseDown = false; if (G.state === 'playing') togglePause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'playing') togglePause(); });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    initAudio();
    if (G.state === 'playing' && G.fx && G.fx.drone.active) { input.mx = e.clientX; input.my = e.clientY; input.mouseIn = true; const w = screenToWorld(e.clientX, e.clientY); fireDroneStrike(w.x, w.y); e.preventDefault(); return; }
    if (G.state === 'playing' && G.fx && G.fx.riderT > 0 && e.pointerType === 'mouse' && e.button === 0) { fireRiderBreath(); e.preventDefault(); return; }
    if (e.pointerType === 'mouse') { if (e.button === 0) input.mouseDown = true; input.mx = e.clientX; input.my = e.clientY; input.mouseIn = true; }
    else { input.touchActive = true; if (!input.joy) { input.joy = { id: e.pointerId, bx: e.clientX, by: e.clientY, vx: 0, vy: 0 }; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } } }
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
  const up = (e) => { if (e.pointerType === 'mouse') { if (e.button === 0) input.mouseDown = false; } else if (input.joy && input.joy.id === e.pointerId) input.joy = null; };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  document.addEventListener('mouseleave', () => { input.mouseIn = false; input.mouseDown = false; });
  window.addEventListener('resize', resize);
  for (const [id, fn] of [
    ['startbtn', startGame], ['restartbtn', startGame], ['againbtn', startGame], ['nextbtn', () => nextLevel(false)],
    ['gamblebtn', () => nextLevel(true)],
    ['titleWorkshopBtn', () => openWorkshopModal('title')], ['pauseWorkshopBtn', () => openWorkshopModal('pause')],
    ['winWorkshopBtn', () => openWorkshopModal('victory')], ['overWorkshopBtn', () => openWorkshopModal('gameover')],
    ['wsCloseBtn', closeWorkshopModal], ['altarAcceptBtn', acceptCursedPact], ['altarLeaveBtn', leaveAltar],
    ['win-card-btn', downloadRunCard], ['over-card-btn', downloadRunCard],
    ['resumebtn', togglePause], ['pausebtn', togglePause], ['mutebtn', toggleMute], ['settingsbtn', openSettings],
    ['saveSettingsBtn', saveSettingsFromUI], ['diff-normal', () => setDifficulty('normal')], ['diff-hard', () => setDifficulty('hard')],
    ['wizLeaveBtn', leaveWizardIsland], ['jCloseBtn', closeJournalModal],
    ['puzzleArchitectBtn', startArchitectBoss], ['codexArchitectBtn', startArchitectBoss],
    ['merchPuzzleBtn', () => merchantTrade('puzzle')], ['merchMythicBtn', () => merchantTrade('mythic')],
    ['merchCompassBtn', () => merchantTrade('compass')], ['merchLeaveBtn', closeMerchantModal],
    ['codexbtn', openJournalCodex], ['codexCloseBtn', () => showScreen(G.state === 'paused' ? 'pause' : null)],
    ['journal-toast', () => { if (G.lastFoundJournal) { if ($('journal-toast')) $('journal-toast').classList.remove('on'); showJournalPage(G.lastFoundJournal, false); } }],
  ]) on(id, fn);
  document.querySelectorAll('#wizChests .wiz-chest').forEach((btn) => {
    btn.addEventListener('click', () => pickWizardChest(Number(btn.dataset.wc) || 0));
  });
  const svol = $('sfxVol'), sval = $('sfxVal'), dsb = $('dailySeedBtn'), dsd = $('dailySeedDisplay'), sin = $('seedInput');
  if (svol && sval) svol.addEventListener('input', () => { sval.textContent = Math.round((parseFloat(svol.value) || 0) * 100) + '%'; });
  if (dsd) dsd.textContent = getDailyDateStr();
  if (dsb) dsb.addEventListener('click', () => { G.seedMode = G.seedMode === 'daily' ? 'random' : 'daily'; dsb.classList.toggle('active', G.seedMode === 'daily'); if (sin && G.seedMode === 'daily') sin.value = ''; });
  if (sin) sin.addEventListener('input', () => { G.customSeedStr = sin.value.trim(); G.seedMode = G.customSeedStr ? 'custom' : 'random'; if (dsb) dsb.classList.remove('active'); });
  const bindAct = (id, fn) => { const el = $(id); if (!el) return; el.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); initAudio(); fn(); }); el.addEventListener('click', (e) => { e.stopPropagation(); initAudio(); fn(); }); };
  for (const [id, fn] of [['dashbtn', triggerDash], ['jumpbtn', triggerJump], ['potionbtn', usePotion], ['itembtn', useActiveItem], ['fpbadge', () => { if (G.fp.active) toggleFirstPerson(false); }]]) bindAct(id, fn);
}

let lastT = 0, errShown = false, avgFrameMs = 16, slowFrames = 0;
function frame(t) {
  requestAnimationFrame(frame); tickCounter++;
  const rawMs = lastT ? (t - lastT) : 16, dt = Math.min(0.05, Math.max(0, rawMs / 1000)); lastT = t;
  if (rawMs < 200) {
    avgFrameMs = avgFrameMs * 0.92 + rawMs * 0.08;
    if (avgFrameMs > 22.5) {
      perfScale = Math.max(0.42, perfScale - 0.03);
      if (++slowFrames > 45 && maxDpr > 0.85) {
        maxDpr = maxDpr > 1 ? 1.0 : 0.85; slowFrames = 0; avgFrameMs = 16;
        const ndpr = Math.min(window.devicePixelRatio || 1, maxDpr);
        if (ndpr !== dpr) { dpr = ndpr; cv.width = Math.floor(cw * dpr); cv.height = Math.floor(ch * dpr); }
      }
    } else if (avgFrameMs < 18) { slowFrames = Math.max(0, slowFrames - 2); if (perfScale < 1) perfScale = Math.min(1, perfScale + 0.01); }
  }
  try {
    if (G.hitStopT > 0 && G.state === 'playing') { G.hitStopT = Math.max(0, G.hitStopT - dt); G.shake = Math.max(0, G.shake - 28 * dt); }
    else update(dt);
    render();
  } catch (e) { if (!errShown) { errShown = true; console.error(e); } }
}
G.getSpectateSnapshot = function () {
  const M = G.M, P = G.player, D = G.dragon, fx = G.fx;
  if (!M || !P || !D) return null;
  const r = Math.round;
  let dHp = 0;
  const segs = [];
  for (const s of D.segs) if (s.alive) { dHp += s.hp; segs.push([r(s.x), r(s.y), r(s.z || 0), r(s.r), s.i === D.leader ? 1 : 0]); }
  const anomFlags = [['3D FP', G.fp && G.fp.active], ['TITAN', fx && fx.titanT > 0], ['MIRROR', fx && fx.mirrorT > 0], ['CHRONO', fx && fx.chronoT > 0],
    ['RIDER', fx && fx.riderT > 0], ['SWAP', fx && fx.swap && fx.swap.active], ['DRONE', fx && fx.drone && fx.drone.active], ['ECLIPSE', fx && fx.eclipseT > 0], ['FLOOD', fx && fx.floodT > 0]];
  const anomaly = anomFlags.filter((a) => a[1]).map((a) => a[0]).join(' · ');
  const stats = {
    state: G.state, charId: P.charId || G.charId || 'default', level: G.level || 1, score: r(G.score || 0),
    hp: r(P.hp || 0), maxHp: r((P.stats && P.stats.maxHp) || P.maxHp || 100),
    dragonHp: r(dHp), dragonMax: r(D.totalMax || 1), combo: (G.combo && G.combo.count) || 0, anomaly,
  };
  const frame = {
    t: Date.now(), st: G.state, lv: stats.level, sc: stats.score, cb: stats.combo, an: anomaly,
    m: {
      cols: M.cols, rows: M.rows, margin: MARGIN, s: S, tile: T,
      hE: Array.from(M.hE, (v) => (v ? 1 : 0)), vE: Array.from(M.vE, (v) => (v ? 1 : 0)),
      br: (M.bridges || []).map((b) => [r(b.x0), r(b.y0), b.open ? 2 : (b.state === 'warn' ? 1 : 0)]),
    },
    p: [r(P.x), r(P.y), r(P.z || 0), stats.hp, stats.maxHp, r(P.shield || 0), +(P.lastDirX || 1).toFixed(2), +(P.lastDirY || 0).toFixed(2), (fx && fx.titanT > 0) ? 1 : 0, (G.fp && G.fp.active) ? 1 : 0],
    d: { hp: stats.dragonHp, max: stats.dragonMax, fly: D.flight && D.flight.mode !== 'ground' ? 1 : 0, segs },
    c: G.chests.map((c) => [r(c.x), r(c.y), c.locked ? 1 : 0, c.keyColor || '']),
    k: G.pickups.slice(0, 18).map((pk) => { const it = ITEMS[pk.id]; return [r(pk.x), r(pk.y), (it && it.col) || '#6bff95', (it && it.slot) || '']; }),
    mi: G.minions.filter((m) => m.alive).map((m) => [r(m.x), r(m.y), m.type === 'fire_imp' ? 1 : 0]),
    b: G.bullets.slice(0, 24).map((b) => [r(b.x), r(b.y)]),
    f: G.fireballs.slice(0, 12).map((f) => [r(f.x), r(f.y)]),
  };
  return { stats, frame };
};

applyGraphicsSetting();
bindInput();
renderCharGrid(); renderPetPicker();
syncSettingsUI();
syncMetaUI();
// build an immediate live world backdrop for the title screen
newGame(true);
G.state = 'title';
setPlayingClass(false);
$('banner').classList.remove('on');
requestAnimationFrame(frame);
})();
