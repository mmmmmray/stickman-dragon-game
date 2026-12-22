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
const SPECIAL_DRAGONS = {
  celestial: { id: 'celestial', num: 3, emoji: '🌌', name: 'Celestial Star-Serpent', hp: 340, spd: 135, fireCd: 2.0, col: '#a855f7', col2: '#38bdf8', scale: 1.25 },
  mecha:     { id: 'mecha',     num: 5, emoji: '🤖', name: 'Cyber-Mecha Wyvern',     hp: 420, spd: 122, fireCd: 1.7, col: '#94a3b8', col2: '#ff7b1c', scale: 1.3 },
  jade:      { id: 'jade',      num: 7, emoji: '⚡', name: 'Jade Storm-Lung',        hp: 360, spd: 152, fireCd: 1.9, col: '#10b981', col2: '#67e8f9', scale: 1.25 },
  ruby:      { id: 'ruby',      num: 8, emoji: '💎', name: 'Crystalline Ruby Behemoth', hp: 520, spd: 105, fireCd: 2.2, col: '#f43f5e', col2: '#fda4af', scale: 1.45 },
  frostfire: { id: 'frostfire', num: 9, emoji: '❄️', name: 'Frostfire Twin-Wyrm',    hp: 400, spd: 132, fireCd: 1.8, col: '#38bdf8', col2: '#fb923c', scale: 1.3 },
  abyssal:   { id: 'abyssal',   num: 6, emoji: '👾', name: 'Abyssal Shadow-Void Leviathan', hp: 2800, spd: 96, fireCd: 1.35, teleportCd: 5.5, col: '#7e22ce', col2: '#e879f9', scale: 3.0, isFinalBoss: true },
};
const ITEM_SPAWN_DRAGONS = ['celestial', 'mecha', 'jade', 'ruby', 'frostfire'];

function spawnChaosBoss(kind, x, y, opts) {
  if (!G.chaosBosses) G.chaosBosses = [];
  if (G.chaosBosses.length >= 10) return null;
  const o = opts || {};
  const b = {
    kind, emoji: o.emoji || '👹', name: o.name || 'Chaos Boss', x, y,
    hp: o.hp || 180, maxHp: o.hp || 180, spd: o.spd || 110, accel: o.accel || 0,
    teleportCd: o.teleportCd || 0, tpTimer: o.teleportCd || 0, fireCd: o.fireCd || 0, fTimer: 1.4,
    phase: Math.random() * TAU, col: o.col || '#ff4a78', col2: o.col2 || '#ffe066',
    scale: o.scale || 1, dragonStyle: o.dragonStyle || null, isFinalBoss: !!o.isFinalBoss,
    life: o.life || (o.isFinalBoss ? 999 : 35),
  };
  G.chaosBosses.push(b);
  return b;
}
function spawnSpecialDragon(kindId, x, y) {
  const def = SPECIAL_DRAGONS[kindId] || SPECIAL_DRAGONS[ITEM_SPAWN_DRAGONS[(Math.random() * ITEM_SPAWN_DRAGONS.length) | 0]];
  if (!def) return null;
  const b = spawnChaosBoss('special_dragon', x, y, {
    emoji: def.emoji, name: def.name, hp: Math.round(def.hp * curLvl().hpMult),
    spd: def.spd, fireCd: def.fireCd, teleportCd: def.teleportCd || 0,
    col: def.col, col2: def.col2, scale: def.scale, dragonStyle: def.id, isFinalBoss: !!def.isFinalBoss,
    life: def.isFinalBoss ? 999 : 45,
  });
  if (b) {
    banner(`${def.emoji} ${def.name.toUpperCase()} AWAKENS!`, def.isFinalBoss ? 4.2 : 2.6);
    shake(def.isFinalBoss ? 14 : 6); sfx('roar');
    addRing(x, y, 12, def.isFinalBoss ? 190 : 95, 0.55, '195,120,255');
  }
  return b;
}
function spawnAbyssalFinalBoss() {
  const M = G.M; if (!M) return null;
  return spawnSpecialDragon('abyssal', M.W * 0.5, M.H * 0.5);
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
    for (let k = 0; k < 6; k++) G.fireballs.push({ x: P.x + rnd(-220, 220), y: P.y + rnd(-220, 220), vx: rnd(-90, 90), vy: rnd(-90, 90), r: 11, dmg: 16, life: 3.2, max: 3.2, trail: [] });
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
    if ((b.life -= dt) <= 0 || b.hp <= 0) { G.chaosBosses.splice(i, 1); continue; }
    if (b.accel) b.spd = Math.min(260, b.spd + b.accel * dt);
    if (b.teleportCd > 0 && (b.tpTimer -= dt) <= 0) {
      b.tpTimer = b.teleportCd;
      const ang = Math.random() * TAU;
      b.x = P.x + Math.cos(ang) * 145; b.y = P.y + Math.sin(ang) * 145;
      addRing(b.x, b.y, 6, 56, 0.38, '214,107,255'); sfx('zap');
    }
    const dx = P.x - b.x, dy = P.y - b.y, dist = hyp(dx, dy) || 1;
    if (b.dragonStyle) {
      // Orbit & strafe at combat range (~135px) instead of gluing onto the player's face
      const desired = b.isFinalBoss ? 190 : 135;
      const radial = dist > desired + 25 ? 1 : (dist < desired - 25 ? -0.65 : 0);
      const tx = -dy / dist, ty = dx / dist;
      b.x += ((dx / dist) * radial * 0.75 + tx * 0.65) * b.spd * dt;
      b.y += ((dy / dist) * radial * 0.75 + ty * 0.65) * b.spd * dt;
    } else {
      b.x += (dx / dist) * b.spd * dt; b.y += (dy / dist) * b.spd * dt;
    }
    if (b.kind === 'vortex' && dist < 240 && dist > 18) { P.x -= (dx / dist) * 65 * dt; P.y -= (dy / dist) * 65 * dt; }
    if (b.fireCd > 0 && (b.fTimer -= dt) <= 0) {
      b.fTimer = b.fireCd;
      G.fireballs.push({ x: b.x, y: b.y, vx: (dx / dist) * 210, vy: (dy / dist) * 210, r: 9, dmg: 12, life: 2.6, max: 2.6, trail: [] });
    }
    if (b.hitCd > 0) b.hitCd -= dt;
    if (dist < 28 && !(b.hitCd > 0) && P.invul <= 0 && P.dashT <= 0) { b.hitCd = 1.4; hurtPlayer(12); P.invul = 0.9; }
    for (let bi = G.bullets.length - 1; bi >= 0; bi--) {
      const bl = G.bullets[bi];
      if (hyp(bl.x - b.x, bl.y - b.y) < 28 * (b.scale || 1) + bl.r) {
        b.hp -= bl.dmg; swapPop(G.bullets, bi);
        if (b.hp <= 0) {
          G.chaosBosses.splice(i, 1); G.score += b.isFinalBoss ? 5000 : 350;
          burst(b.x, b.y, 18, b.isFinalBoss ? 48 : 22, [b.col, '#ffe878', '#fff'], 190, 0.65, 3, 180, true);
          addText(b.x, b.y - 26, `💀 ${b.name} SLAIN! +${b.isFinalBoss ? 5000 : 350}`, '#ffe878', b.isFinalBoss ? 20 : 15); sfx('kill');
          break;
        }
      }
    }
  }
}

// ============================================================ EMOTIONAL MOMENTS ENGINE (10 BEATS)
const EMO_DRAGON_ROARS = [
  '🐉 "You came back for my crown..."',
  '🐉 "I still wear the scars from your last run."',
  '🐉 "Even in ash, neither of us can leave this caldera."',
  '🐉 "Why do you keep running, little spark?"',
];
const EMO_LETTERS = [
  '✉️ "Day 9 — The bridge collapsed behind us. Keep the lantern lit." — Aria',
  '✉️ "My pet never left my side in the Dark Side. Don\'t let yours go." — Kael',
  '✉️ "We were 3 scales from the sky. Finish what we started." — Runner #14',
];
function updateEmotionalMoments(dt) {
  const P = G.player, D = G.dragon, st = G.stats;
  if (!P || !st || P.dead || G.state !== 'playing') return;
  const emo = G.emo || (G.emo = { nextT: 14 + Math.random() * 14, beatT: 0, wasLow: false, woundedDone: false, lastIdx: -1 });
  // #9 Heartbeat & Low-HP Vignette
  const hpFrac = P.hp / Math.max(1, st.maxHp);
  if (hpFrac < 0.22) {
    emo.wasLow = true;
    G.lowHpPulse = 0.5 + 0.5 * Math.sin(G.time * 7.5);
    emo.beatT -= dt;
    if (emo.beatT <= 0) { emo.beatT = 0.85; tone(56, 0.11, 'sine', 0.14); }
  } else {
    G.lowHpPulse = Math.max(0, (G.lowHpPulse || 0) - dt * 2.5);
    if (emo.wasLow && hpFrac > 0.36) {
      emo.wasLow = false;
      sfx('unlock');
      addText(P.x, P.y - 40, '❤️ SECOND WIND!', '#72ffaa', 17);
    }
  }
  // #7 Wounded Dragon Final Phase (<10% HP)
  if (D && !emo.woundedDone && D.totalMax > 0) {
    let sum = 0; for (const s of D.segs) if (s.alive) sum += s.hp;
    if (sum > 0 && sum / D.totalMax < 0.10) {
      emo.woundedDone = true;
      D.baseSpeed = (D.baseSpeed || 130) * 0.82;
      banner('💔 The Wyrm\'s wings droop... "Even in ash, we both still run."', 3.4);
      addText(P.x, P.y - 44, '💔 WOUNDED WYRM', '#fda4af', 16);
    }
  }
  // Randomly spread #2 (Dragon Remembers), #3 (Memorial Echo), #4 (Pet Bonding), #8 (Handwritten Letter)
  emo.nextT -= dt;
  if (emo.nextT <= 0) {
    emo.nextT = 20 + Math.random() * 16;
    let pick = (Math.random() * 4) | 0;
    if (pick === emo.lastIdx) pick = (pick + 1) % 4;
    emo.lastIdx = pick;
    if (pick === 0) {
      banner(EMO_DRAGON_ROARS[(Math.random() * EMO_DRAGON_ROARS.length) | 0], 3.0);
    } else if (pick === 1) {
      const runs = (HISTORY && HISTORY.runs) ? HISTORY.runs : 1;
      P.furyT = Math.max(P.furyT || 0, 6);
      addRing(P.x, P.y, 8, 72, 0.5, '255,220,130');
      addText(P.x, P.y - 40, `🕯️ ECHO OF RUN #${runs} (+DMG)`, '#fde68a', 15);
      banner(`🕯️ Memorial Echo of Run #${runs}: "3 scales from freedom — take my strength."`, 3.0);
    } else if (pick === 2) {
      const inDark = G.darkSide && G.darkSide.active;
      addText(P.x, P.y - 38, inDark ? '🐾 Shivering beside you...' : '💖 Pet Bond!', '#f9a8d4', 16);
      burst(P.x, P.y, 16, 10, ['#f9a8d4', '#fde68a', '#9cf4ff'], 95, 0.6, 2.6, -40, true);
    } else {
      banner(EMO_LETTERS[(Math.random() * EMO_LETTERS.length) | 0], 3.6);
      sfx('pickup');
    }
  }
  updateDragonPacing(dt);
  updatePetUltimate(dt);
}

// Pet Synergy Ultimate: at S/SS combo (20+ hits), pet unleashes a stagger dive on the dragon!
function updatePetUltimate(dt) {
  const pet = G.pet, P = G.player, D = G.dragon;
  if (!pet || !pet.discovered || !P || P.dead || G.state !== 'playing') return;
  if ((pet.ultCd || 0) > 0) { pet.ultCd = Math.max(0, pet.ultCd - dt); return; }
  if (G.combo && G.combo.count >= 20 && D && D.aliveCount > 0) {
    pet.ultCd = 16;
    const head = D.segs[D.leader] || D.segs[0];
    if (!head) return;
    const dmg = Math.round((G.stats ? G.stats.damage : 12) * (10 + (pet.upgrades ? pet.upgrades.length : 0) * 1.5));
    damageSeg(head, dmg, { label: '💖PET ULT', col: '#ff8ab8', crit: true });
    D.slowT = Math.max(D.slowT || 0, 3.0);
    addRing(head.x, head.y, 12, 130, 0.5, '255,140,200');
    burst(head.x, head.y, 16, 30, ['#ff8ab8', '#ffe878', pet.col || '#fff'], 220, 0.8, 3.4, 200, true);
    banner(`💖 ${pet.emoji} ${pet.name.toUpperCase()} ULTIMATE! (${fmtNum(dmg)} DMG + STAGGER!)`, 2.4);
    sfx('unlock'); shake(7);
  }
}

const DRAGON_WEAKNESS = {
  celestial: 'Weak to ⚡ High Ground',
  mecha: 'Weak to 💣 Magma',
  jade: 'Weak to ❄️ Frost',
  ruby: 'Weak to ⚡ Plunge Slam',
  frostfire: 'Weak to 💥 Barrels',
};

// Curated escalating pacing for special dragons entering the arena
function updateDragonPacing(dt) {
  const P = G.player;
  if (!P || P.dead || G.state !== 'playing' || (G.darkSide && G.darkSide.active)) return;
  const pace = G.dragonPacing || (G.dragonPacing = {
    lvl: G.level,
    timer: Math.max(18, 28 - (G.level - 1) * 1.5),
    warnT: 0,
    pendingId: null,
    idx: (Math.max(1, G.level) - 1) % ITEM_SPAWN_DRAGONS.length,
  });
  if (pace.lvl !== G.level) {
    pace.lvl = G.level;
    pace.timer = Math.max(18, 28 - (G.level - 1) * 1.5);
    pace.warnT = 0;
    pace.pendingId = null;
  }
  const activeSpecials = (G.chaosBosses || []).filter((b) => b.dragonStyle && !b.isFinalBoss).length;
  if (pace.pendingId) {
    pace.warnT -= dt;
    if (pace.warnT <= 0) {
      const id = pace.pendingId;
      pace.pendingId = null;
      const ang = Math.random() * TAU;
      spawnSpecialDragon(id, P.x + Math.cos(ang) * 230, P.y + Math.sin(ang) * 230);
      pace.timer = Math.max(22, 34 - (G.level - 1) * 1.8);
    }
    return;
  }
  if (activeSpecials >= 2) return;
  pace.timer -= dt;
  if (pace.timer <= 0) {
    const id = ITEM_SPAWN_DRAGONS[pace.idx % ITEM_SPAWN_DRAGONS.length];
    pace.idx++;
    const def = SPECIAL_DRAGONS[id];
    pace.pendingId = id;
    pace.warnT = 2.5;
    if (def) {
      const wk = DRAGON_WEAKNESS[id] ? ` (${DRAGON_WEAKNESS[id]})` : '';
      banner(`⚠️ INCOMING DRAGON: ${def.emoji} ${def.name.toUpperCase()}${wk}!`, 2.4);
      sfx('roar');
    }
  }
}


