/* Dragon Run — 14 Chaos / Boss-Mutator Pickups & Chaos Bosses. */
'use strict';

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

