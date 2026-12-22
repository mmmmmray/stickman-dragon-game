/* Dragon Run — core game logic (canvas + vanilla JS). Upgrades live in upgrades.js (window.UPGRADES). */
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
  if (M && M.outerIslands) {
    for (let i = 0; i < M.outerIslands.length; i++) {
      const is = M.outerIslands[i];
      if ((x - is.x) ** 2 + (y - is.y) ** 2 <= (is.r - r * 0.35) ** 2) return true;
    }
  }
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
  ronin:    { id: 'ronin',    name: 'Ember Ronin',        emoji: '🥷', desc: '+15% Dmg, +10% Spd',          reqLvl: 0, tint: '#ff5a36', pal: { body: '#2a1c1c', trim: '#e63926', glow: '#ff9642', hat: 'kasa' },    mod: { damage: 1.15, moveSpeed: 1.1 } },
  cyber:    { id: 'cyber',    name: 'Cyber-Ninja',        emoji: '⚔️', desc: '+20% RoF, +12% Spd',          reqLvl: 0, tint: '#4ceeff', pal: { body: '#182230', trim: '#22d3ee', glow: '#7cf4ff', hat: 'visor' },   mod: { fireRate: 1.2, moveSpeed: 1.12 } },
  knight:   { id: 'knight',   name: 'Lava Knight',        emoji: '🛡️', desc: '+45% HP, +18% Armor',         reqLvl: 0, tint: '#ff942e', pal: { body: '#2c1e1a', trim: '#ff7b1c', glow: '#ffd166', hat: 'horns' },   mod: { maxHp: 1.45, armor: 0.18, moveSpeed: 0.92 } },
  pirate:   { id: 'pirate',   name: 'Sky-Pirate',         emoji: '🏴‍☠️', desc: '+15% Dmg, +15% RoF',        reqLvl: 0, tint: '#f4c553', pal: { body: '#3b281c', trim: '#d9a441', glow: '#ffe28a', hat: 'tricorn' }, mod: { damage: 1.15, fireRate: 1.15 } },
  ranger:   { id: 'ranger',   name: 'Shadow Ranger',      emoji: '🟣', desc: '+18% Dmg, +12% Dodge',        reqLvl: 0, tint: '#b57bff', pal: { body: '#241838', trim: '#8b4dff', glow: '#d8a6ff', hat: 'hood' },    mod: { damage: 1.18, dodge: 0.12 } },
  brawler:  { id: 'brawler',  name: 'Dragon Brawler',     emoji: '🔥', desc: '+30% HP, +20% Wyrm Dmg',      reqLvl: 0, tint: '#ff4838', pal: { body: '#5a1a18', trim: '#ff5226', glow: '#ffb347', hat: 'dragon' },  mod: { maxHp: 1.3, dragonDamageMult: 1.2 } },
  valkyrie: { id: 'valkyrie', name: 'Solar Valkyrie',     emoji: '👼', desc: '+15% Spd, +15% Armor',        reqLvl: 0, tint: '#ffe066', pal: { body: '#524018', trim: '#ffd43b', glow: '#fff3a1', hat: 'wings' },   mod: { moveSpeed: 1.15, armor: 0.15, damage: 1.1 } },
  alchemist:{ id: 'alchemist',name: 'Cinder Alchemist',   emoji: '🧪', desc: '+25% HP, +15% RoF',           reqLvl: 0, tint: '#5eff8a', pal: { body: '#233022', trim: '#4ade80', glow: '#86efac', hat: 'goggles' }, mod: { maxHp: 1.25, fireRate: 1.15 } },
  frost:    { id: 'frost',    name: 'Frost Assassin',     emoji: '❄️', desc: '+22% Spd, +15% RoF',          reqLvl: 0, tint: '#bae6fd', pal: { body: '#cbd5e1', trim: '#38bdf8', glow: '#e0f2fe', hat: 'hood' },    mod: { moveSpeed: 1.22, fireRate: 1.15, maxHp: 0.9 } },
  phantom:  { id: 'phantom',  name: 'Astral Phantom',     emoji: '🌌', desc: '+30% Dmg, +10% Dodge',        reqLvl: 0, tint: '#c084fc', pal: { body: '#1a1033', trim: '#a855f7', glow: '#e9d5ff', hat: 'halo' },    mod: { damage: 1.3, dodge: 0.1, maxHp: 0.82 } },
  default:  { id: 'ronin',    name: 'Ember Ronin',        emoji: '🥷', desc: '+15% Dmg, +10% Spd',          reqLvl: 0, tint: '#ff5a36', pal: { body: '#2a1c1c', trim: '#e63926', glow: '#ff9642', hat: 'kasa' },    mod: { damage: 1.15, moveSpeed: 1.1 } },
};
const CHAR_IDS = ['ronin', 'cyber', 'knight', 'pirate', 'ranger', 'brawler', 'valkyrie', 'alchemist', 'frost', 'phantom'];
function isCharUnlocked(id) {
  return !!CHARACTERS[id];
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
function drawCharPortrait(cv, ch) {
  const c = cv.getContext('2d');
  if (!c) return;
  const w = cv.width, h = cv.height, cx = w * 0.5, sy = h - 7;
  const pal = (ch && ch.pal) || CHARACTERS.ronin.pal;
  c.clearRect(0, 0, w, h);
  // Subtle hero-tinted radial backdrop
  const g = c.createRadialGradient(cx, sy - 20, 4, cx, sy - 20, 24);
  g.addColorStop(0, (ch.tint || pal.glow) + '44');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.beginPath(); c.arc(cx, sy - 20, 24, 0, TAU); c.fill();
  // Wings for Solar Valkyrie
  if (pal.hat === 'wings') {
    c.fillStyle = 'rgba(255,212,72,0.85)';
    c.beginPath();
    c.moveTo(cx - 4, sy - 20); c.lineTo(cx - 21, sy - 31); c.lineTo(cx - 15, sy - 11); c.closePath();
    c.moveTo(cx + 4, sy - 20); c.lineTo(cx + 21, sy - 31); c.lineTo(cx + 15, sy - 11); c.closePath();
    c.fill();
  }
  // Flowing cape
  c.fillStyle = pal.trim;
  c.beginPath();
  c.moveTo(cx - 7, sy - 22); c.lineTo(cx - 14, sy - 4); c.lineTo(cx + 11, sy - 4); c.lineTo(cx + 7, sy - 22); c.closePath(); c.fill();
  // Legs
  c.strokeStyle = pal.body; c.lineWidth = 3.6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(cx - 3.5, sy - 8); c.lineTo(cx - 5, sy - 1); c.moveTo(cx + 3.5, sy - 8); c.lineTo(cx + 5, sy - 1); c.stroke();
  // Armored torso + glowing core
  c.fillStyle = pal.body; c.strokeStyle = pal.trim; c.lineWidth = 1.6;
  c.beginPath(); c.roundRect(cx - 9, sy - 24, 18, 17, 5); c.fill(); c.stroke();
  c.fillStyle = pal.glow; c.beginPath(); c.arc(cx, sy - 16, 3.1, 0, TAU); c.fill();
  // Head
  c.fillStyle = pal.body; c.strokeStyle = pal.trim; c.lineWidth = 1.5;
  c.beginPath(); c.arc(cx, sy - 30, 8.5, 0, TAU); c.fill(); c.stroke();
  // Hero-specific headwear
  if (pal.hat === 'kasa') {
    c.fillStyle = '#c89b54'; c.strokeStyle = '#6b3e14'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(cx - 16, sy - 33); c.lineTo(cx, sy - 43); c.lineTo(cx + 16, sy - 33); c.closePath(); c.fill(); c.stroke();
  } else if (pal.hat === 'visor') {
    c.fillStyle = pal.glow; c.fillRect(cx - 6, sy - 32.5, 12, 3.2);
  } else if (pal.hat === 'horns' || pal.hat === 'dragon') {
    c.fillStyle = pal.glow; c.strokeStyle = '#5a1a00'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(cx - 6, sy - 35); c.lineTo(cx - 12, sy - 45); c.lineTo(cx - 2, sy - 37); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(cx + 6, sy - 35); c.lineTo(cx + 12, sy - 45); c.lineTo(cx + 2, sy - 37); c.closePath(); c.fill(); c.stroke();
  } else if (pal.hat === 'tricorn') {
    c.fillStyle = '#3b2416'; c.strokeStyle = '#f4c553'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(cx - 13, sy - 35); c.lineTo(cx, sy - 44); c.lineTo(cx + 13, sy - 35); c.closePath(); c.fill(); c.stroke();
  } else if (pal.hat === 'hood') {
    c.fillStyle = pal.trim; c.beginPath(); c.moveTo(cx - 10, sy - 27); c.lineTo(cx, sy - 42); c.lineTo(cx + 10, sy - 27); c.closePath(); c.fill();
  } else if (pal.hat === 'goggles') {
    c.fillStyle = pal.glow; c.strokeStyle = '#14532d'; c.lineWidth = 1.2;
    c.beginPath(); c.arc(cx - 3.6, sy - 31, 3.1, 0, TAU); c.arc(cx + 3.6, sy - 31, 3.1, 0, TAU); c.fill(); c.stroke();
  } else if (pal.hat === 'halo') {
    c.strokeStyle = '#e9d5ff'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(cx, sy - 41, 9, 3, 0, 0, TAU); c.stroke();
  }
  // Glowing eyes (when not covered by visor/goggles)
  if (pal.hat !== 'visor' && pal.hat !== 'goggles') {
    c.fillStyle = pal.glow;
    c.beginPath(); c.arc(cx - 3.2, sy - 30, 1.9, 0, TAU); c.arc(cx + 3.2, sy - 30, 1.9, 0, TAU); c.fill();
  }
}
function renderCharGrid() {
  const grid = $('chargrid'); if (!grid) return; grid.innerHTML = '';
  for (const id of CHAR_IDS) {
    const ch = CHARACTERS[id], ok = isCharUnlocked(id), btn = document.createElement('button');
    btn.className = 'charcard' + (HISTORY.activeChar === id ? ' active' : '') + (ok ? '' : ' locked'); btn.disabled = !ok;
    const lockTxt = ch.reqLore ? '9 Journal Arcs / L90' : ('Beat Lvl ' + ch.reqLvl);
    if (ok) {
      const cv = document.createElement('canvas');
      cv.width = 52; cv.height = 54; cv.className = 'ce-art';
      cv.style.cssText = 'display:block;margin:0 auto 2px;width:46px;height:48px;';
      drawCharPortrait(cv, ch);
      btn.appendChild(cv);
      const cn = document.createElement('span'); cn.className = 'cn'; cn.textContent = ch.name;
      const cd = document.createElement('span'); cd.className = 'cd'; cd.textContent = ch.desc;
      btn.appendChild(cn); btn.appendChild(cd);
    } else {
      btn.innerHTML = `<span class="ce">🔒</span><span class="cn">${ch.name}</span><span class="cd">${lockTxt}</span>`;
    }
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
    dashCd: [0, 0, 0], dashT: 0, dashInvul: 0, dashDirX: 1, dashDirY: 0, afterimages: [], adrenalineT: 0, adrenalineChain: 0, furyT: 0, poisonT: 0, curseFuryT: 0, stepDustT: 0,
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
  tryPetDiscovery('trembling_chest', G.opened >= 2 ? 1.0 : 0.65);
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
  tryPetDiscovery('trembling_chest', G.opened >= 2 ? 1.0 : 0.75);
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


// [Split] Dark Side & Chaos modules live in darkside.js and chaos.js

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
  if (k === 'grapple') { fx.grappleT = 14 * dm; P.dashCd = [0, 0, 0]; sfx('grapple'); banner(`🪝 LAVA GRAPPLE-HOOK! (${14 * dm}s — DASH ZIPS 280px ACROSS CHASMS!)`, 2.3); addRing(P.x, P.y, 6, 76, 0.35, '125,245,255'); return true; }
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
  addText(P.x, P.y - 36, `${it.emoji} ${it.name.toUpperCase()}`, it.col, 15); sfx('pickup'); updateHUD(true);
  if (typeof spawnSpecialDragon === 'function' && (!G.chaosBosses || G.chaosBosses.filter((b) => b.dragonStyle).length < 2) && Math.random() < 0.28) {
    const ang = Math.random() * TAU;
    spawnSpecialDragon(null, P.x + Math.cos(ang) * 210, P.y + Math.sin(ang) * 210);
  }
  return true;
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


// [Split] Dragon flight, combat & player movement live in combat.js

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
  const chN = (CHARACTERS[G.player.charId] || CHARACTERS.ronin).name;
  const petStr = (G.pet && G.pet.discovered && G.pet.name) ? ` with ${G.pet.name} at your side` : '';
  banner(`🕯️ ${chN} fell on Lvl ${G.level}${petStr} — ${G.dragon ? G.dragon.aliveCount : 0} scales from freedom.`, 3.5);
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
  const dArr = Array.isArray(P.dashCd) ? P.dashCd : [P.dashCd || 0, 0, 0];
  const dReady = dArr.filter((c) => c <= 0).length;
  const dp = $('dashcharges'), db = $('dashbtn');
  if (dp) {
    const dsig = dArr.map((c) => (c <= 0 ? '1' : '0')).join('');
    if (dp._sig !== dsig) { dp._sig = dsig; dp.innerHTML = dArr.map((c) => `<span class="jump-pip${c <= 0 ? '' : ' cd'}"></span>`).join(''); }
  }
  if (db) {
    db.classList.toggle('cd', dReady === 0);
    const dRem = dArr.filter((c) => c > 0);
    const dProg = dRem.length ? clamp(1 - Math.min(...dRem) / JUMP_CD, 0, 1) : 1;
    const dq = String(Math.round(dProg * 50) / 50);
    if (db._p !== dq) { db._p = dq; db.style.setProperty('--p', dq); }
  }
  setTxt($('dashcnt'), String(dReady));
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
    if (jb) {
      jb.classList.toggle('empty', readyCnt === 0);
      const jRem = P.jumpCd.filter((c) => c > 0);
      const jProg = jRem.length ? clamp(1 - Math.min(...jRem) / JUMP_CD, 0, 1) : 1;
      const jq = String(Math.round(jProg * 50) / 50);
      if (jb._p !== jq) { jb._p = jq; jb.style.setProperty('--p', jq); }
    }
    setTxt($('jumpcnt'), String(readyCnt));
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
function toggleShoot() {
  G.shootEnabled = G.shootEnabled === false;
  const b = $('shootbtn');
  if (b) { b.textContent = G.shootEnabled ? '🔫' : '🚫'; b.style.opacity = G.shootEnabled ? '1' : '0.6'; }
  addText(G.player ? G.player.x : 0, (G.player ? G.player.y : 0) - 34, G.shootEnabled ? '🔫 SHOOTING ON' : '🚫 SHOOTING OFF', G.shootEnabled ? '#72ffaa' : '#ff9aa8', 15);
}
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

function initCoreExports() {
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
}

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
  if (G.fallCutscene) {
    const fc = G.fallCutscene;
    fc.t += dt;
    if (!fc.entered && fc.t >= fc.dur * 0.68) {
      fc.entered = true;
      enterDarkSide(fc.fromX, fc.fromY);
      shake(12); G.flash = 0.65;
    }
    if (fc.t >= fc.dur) G.fallCutscene = null;
    stepEffects(dt);
    return;
  }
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
  if (typeof updateJumpQuest === 'function') updateJumpQuest(dt);
  if (typeof updateBossArena === 'function') updateBossArena(dt);
  if (typeof updateSkyTerrain === 'function') updateSkyTerrain(dt);
  updateArchitect(dt);
  updateChaos(dt);
  if (typeof updateEmotionalMoments === 'function') updateEmotionalMoments(dt);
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


// [Split] Sprite atlas & rendering live in render.js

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
    ['resumebtn', togglePause], ['pausebtn', togglePause], ['mutebtn', toggleMute], ['shootbtn', toggleShoot], ['settingsbtn', openSettings],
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

function bootDragonRun() {
  initCoreExports();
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
}
