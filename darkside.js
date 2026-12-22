/* Dragon Run — Dark Side of the Maze, Shadow Merchant & Architect Boss. */
'use strict';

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
      startDarkSideCutscene(P.x, P.y);
    }
  }
}
function startDarkSideCutscene(fromX, fromY) {
  const ds = G.darkSide || (G.darkSide = makeDefaultDarkSide());
  if (ds.active || G.fallCutscene) { enterDarkSide(fromX, fromY); return; }
  const petName = (G.pet && G.pet.name) ? G.pet.name : null;
  const lines = petName
    ? [`"${petName} leaps after you into the abyss..."`, `"I'm not letting go!"`, `"Together, even in the Dark Side."`]
    : ['"The volcanic stone gives way beneath you..."', '"Falling through the caldera\'s shadow..."', '"Welcome to the Dark Side of the Maze."'];
  G.fallCutscene = {
    t: 0, dur: 2.35, fromX, fromY, entered: false,
    hasPet: !!petName, petName,
    line: lines[(Math.random() * lines.length) | 0],
  };
  shake(9); sfx('bridge');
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
  banner('👾 ABYSSAL SHADOW-VOID LEVIATHAN (3× FINAL BOSS) DESCENDS!', 4.2);
  addRing(ar.x, ar.y, 14, 180, 0.7, '180,90,255');
  if (typeof spawnAbyssalFinalBoss === 'function') spawnAbyssalFinalBoss();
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

// ============================================================ MAPLESTORY JUMP QUEST + COLLAPSIBLE FINAL BOSS ARENA
function startJumpQuest() {
  const M = G.M, P = G.player; if (!M || !P) return false;
  const total = 180; // ~5 minutes on a perfect run (~1.6s per platform)
  const plats = [];
  let px = M.W * 0.5, py = M.H * 0.85;
  for (let i = 0; i < total; i++) {
    const dir = (i % 6 < 3) ? 1 : -1;
    const stepX = i === 0 ? 0 : dir * (68 + (i % 4) * 14);
    const stepY = i === 0 ? 0 : -(56 + (i % 3) * 12);
    px = clamp(px + stepX, 120, M.W - 120);
    py += stepY;
    plats.push({
      i, x: px, y: py, baseX: px, r: i === 0 || i === total - 1 ? 56 : Math.max(24, 34 - Math.floor(i / 45) * 3),
      moving: i > 8 && i % 5 === 0, moveAmp: 36 + (i % 3) * 14, moveSpd: 1.4 + (i % 4) * 0.35, phase: i * 0.7,
      crumble: i > 15 && i % 7 === 0, crumbleT: 0, fallen: false,
    });
  }
  G.jumpQuest = { active: true, plats, total, bestIdx: 0, startTime: G.time, falls: 0 };
  P.x = plats[0].x; P.y = plats[0].y; P.z = 0; P.vz = 0;
  banner('⛰️ PENULTIMATE TRIAL: SKY-SPIRE JUMP QUEST! Reach Platform 180 to face the Final Boss!', 4.2);
  sfx('bridge');
  return true;
}
function updateJumpQuest(dt) {
  const jq = G.jumpQuest, P = G.player; if (!jq || !jq.active || !P || P.dead) return;
  let onPlat = null;
  for (const pl of jq.plats) {
    if (pl.moving) pl.x = pl.baseX + Math.sin(G.time * pl.moveSpd + pl.phase) * pl.moveAmp;
    if (pl.fallen) { pl.crumbleT -= dt; if (pl.crumbleT <= 0) pl.fallen = false; continue; }
    if (hyp(P.x - pl.x, P.y - pl.y) <= pl.r + 10 && (P.z || 0) <= 4) {
      onPlat = pl;
      if (pl.i > jq.bestIdx) jq.bestIdx = pl.i;
      if (pl.crumble && !pl.crumbleT) pl.crumbleT = 1.1;
    }
    if (pl.crumble && pl.crumbleT > 0 && !pl.fallen) {
      pl.crumbleT -= dt;
      if (pl.crumbleT <= 0) { pl.fallen = true; pl.crumbleT = 3.5; burst(pl.x, pl.y, 4, 12, ['#ff8c3a', '#44333a'], 120, 0.45, 3, 200, false); }
    }
  }
  if (onPlat && onPlat.i >= jq.total - 1) {
    jq.active = false;
    banner('🏆 SUMMIT REACHED! ENTERING THE COLLAPSIBLE FINAL BOSS ARENA!', 3.6);
    startFinalBossArena();
    return;
  }
  if (!onPlat && (P.z || 0) <= 1 && (P.dashT || 0) <= 0) {
    jq.falls++;
    const base = jq.plats[0];
    P.x = base.x; P.y = base.y; P.z = 0; P.vz = 0;
    shake(7); sfx('hurt');
    addText(P.x, P.y - 36, `💨 FELL! BACK TO START (Fall #${jq.falls})`, '#ff7a52', 17);
  }
}
function startFinalBossArena() {
  const M = G.M, P = G.player; if (!M || !P) return false;
  const cx = M.W * 0.5, cy = M.H * 0.5;
  const islands = [{ id: 0, x: cx, y: cy, r: 175, center: true, collapsed: false, warnT: 0 }];
  for (let k = 0; k < 6; k++) {
    const a = (k * TAU) / 6;
    islands.push({ id: k + 1, x: cx + Math.cos(a) * 285, y: cy + Math.sin(a) * 240, r: 68, center: false, collapsed: false, warnT: 0 });
  }
  G.bossArena = { active: true, islands, strikeCd: 4.2 };
  P.x = cx; P.y = cy + 60; P.z = 0;
  if (typeof spawnAbyssalFinalBoss === 'function') spawnAbyssalFinalBoss();
  banner('👾 FINAL BOSS ARENA: 3× ABYSSAL LEVIATHAN! Side islands collapse when blasted!', 4.2);
  return true;
}
function updateBossArena(dt) {
  const ba = G.bossArena, P = G.player; if (!ba || !ba.active || !P || P.dead) return;
  ba.strikeCd -= dt;
  if (ba.strikeCd <= 0) {
    ba.strikeCd = 4.6;
    const intact = ba.islands.filter((is) => !is.center && !is.collapsed && is.warnT <= 0);
    if (intact.length) {
      const target = intact[(Math.random() * intact.length) | 0];
      target.warnT = 1.7;
      addText(target.x, target.y - 24, '⚠️ ISLAND TARGETED!', '#f0abfc', 16);
    }
  }
  for (const is of ba.islands) {
    if (is.warnT > 0) {
      is.warnT -= dt;
      if (is.warnT <= 0) {
        is.collapsed = true;
        shake(12); sfx('boom');
        burst(is.x, is.y, 12, 34, ['#c084fc', '#ff6020', '#2a1838'], 220, 0.75, 4, 240, true);
        addRing(is.x, is.y, 10, is.r * 1.4, 0.55, '192,132,252');
        banner('💥 AN OUTER ISLAND COLLAPSED INTO THE ABYSS!', 2.4);
        if (hyp(P.x - is.x, P.y - is.y) < is.r && (P.z || 0) <= 4) {
          hurtPlayer(18);
          const cx = ba.islands[0].x, cy = ba.islands[0].y;
          P.x = lerp(P.x, cx, 0.45); P.y = lerp(P.y, cy, 0.45);
        }
      }
    }
  }
}


// ============================================================ OUTER FLOATING ISLANDS + TRANSLUCENT UPPER PLATFORMS
const SKY_LAYER_THEMES = [
  { name: 'Sky-Stone',      top: '#1e4b6e', side: '#0f283d', rim: '#7cf4ff' },
  { name: 'Emerald Terrace',top: '#165b4a', side: '#0b3329', rim: '#5effa8' },
  { name: 'Sun-Gold Deck',  top: '#6e5214', side: '#3d2c08', rim: '#ffe066' },
  { name: 'Amber Spire',    top: '#783816', side: '#421d09', rim: '#ff9e44' },
  { name: 'Coral Cloud',    top: '#7a2540', side: '#421020', rim: '#ff78a8' },
  { name: 'Amethyst Tier',  top: '#4e247a', side: '#291042', rim: '#d08cff' },
  { name: 'Violet Rift',    top: '#391b7a', side: '#1c0b42', rim: '#a87bff' },
  { name: 'Star-Cobalt',    top: '#1b347a', side: '#0c1942', rim: '#78b8ff' },
  { name: 'Radiant Ivory',  top: '#5c586e', side: '#2f2c3b', rim: '#f8fafc' },
  { name: 'Crown Summit',   top: '#7a5c14', side: '#423006', rim: '#fff08a' },
];
function initSkyTerrain(M) {
  if (!M) return;
  const cx = M.W * 0.5, cy = M.H * 0.5;
  M.outerIslands = [
    { x: MARGIN - 96,       y: cy - 70,           r: 58, col: '#5b3a4a', item: 'potion',    taken: false },
    { x: M.W - MARGIN + 96, y: cy + 50,           r: 58, col: '#3a4f5b', item: 'bomb',      taken: false },
    { x: cx - 120,          y: M.H - MARGIN + 92, r: 56, col: '#5b4a3a', item: 'shield',    taken: false },
    { x: cx + 140,          y: M.H - MARGIN + 92, r: 56, col: '#483a5b', item: 'lightning', taken: false },
    { x: M.W - MARGIN + 88, y: MARGIN - 78,       r: 54, col: '#3a5b4a', item: 'potion',    taken: false },
  ];
  // 10 ascending 3D sky layers (L1..L10) spiraling tightly above the maze, each with a unique non-oval shape!
  const itemPool = ['potion', 'shield', 'lightning', 'bomb', 'potion', 'shield', 'lightning', 'bomb', 'potion', 'shield'];
  const shapes = ['tile', 'tile', 'oct', 'oct', 'hex', 'hex', 'diamond', 'diamond', 'island', 'crown'];
  M.upperPlats = [];
  for (let i = 0; i < 10; i++) {
    const layer = i + 1;
    const ang = i * 0.68 - 0.5;
    const rad = 105 + (i % 2) * 32;
    const th = SKY_LAYER_THEMES[i];
    M.upperPlats.push({
      layer, name: th.name, top: th.top, side: th.side, rim: th.rim,
      shape: shapes[i],
      x: cx + Math.cos(ang) * rad,
      y: cy + Math.sin(ang) * (rad * 0.78),
      r: Math.max(58, 80 - i * 2),
      z: layer * 42,
      item: itemPool[i],
      taken: false,
    });
  }
  const u1 = nearestNode(M, M.upperPlats[0].x, M.upperPlats[0].y);
  const u2 = nearestNode(M, M.upperPlats[1].x, M.upperPlats[1].y);
  const u3 = nearestNode(M, M.upperPlats[3].x, M.upperPlats[3].y);
  M.updrafts = [
    { x: nodeX(M, u1), y: nodeY(M, u1), r: 30, cd: 0, label: 'L1' },
    { x: nodeX(M, u2), y: nodeY(M, u2), r: 30, cd: 0, label: 'L2' },
    { x: nodeX(M, u3), y: nodeY(M, u3), r: 28, cd: 0, label: 'L4' },
  ];
  // Destructible Explosive Magma Barrels on maze nodes
  M.barrels = [];
  for (let k = 0; k < 4; k++) {
    const id = Math.floor(((k + 0.5) / 4) * M.N) % Math.max(1, M.N);
    M.barrels.push({ x: nodeX(M, id), y: nodeY(M, id), r: 18, exploded: false });
  }
}
function detonateBarrel(b) {
  if (!b || b.exploded) return;
  b.exploded = true;
  burst(b.x, b.y, 16, 42, ['#ff4500', '#ffaa00', '#fff08a', '#ff2200'], 270, 0.9, 4.2, 260, true);
  addRing(b.x, b.y, 10, 145, 0.45, '255,120,30');
  addText(b.x, b.y - 32, '💥 MAGMA BARREL BLAST!', '#ffaa38', 18);
  shake(9); sfx('bomb');
  const dmg = Math.round((G.stats ? G.stats.damage : 12) * 8);
  if (G.dragon) {
    for (const s of G.dragon.segs) if (s.alive && hyp(s.x - b.x, s.y - b.y) < 155) damageSeg(s, dmg, { label: '💥', col: '#ff8a28' });
  }
  if (G.chaosBosses) {
    for (const cb of G.chaosBosses) if (hyp(cb.x - b.x, cb.y - b.y) < 155) cb.hp -= dmg;
  }
  if (G.fireballs) {
    G.fireballs = G.fireballs.filter((f) => f.friendly || hyp(f.x - b.x, f.y - b.y) >= 165);
  }
}
function updateSkyTerrain(dt) {
  const M = G.M, P = G.player; if (!M || !P || P.dead || G.state !== 'playing') return;
  if (!M.outerIslands) initSkyTerrain(M);
  if (G.darkSide && G.darkSide.active) return;
  // Track peak fall height for Sky Plunge Slam
  if ((P.z || 0) > 12) P.maxFallZ = Math.max(P.maxFallZ || 0, P.z || 0);
  if ((P.z || 0) <= 2 && (P.maxFallZ || 0) >= 130) {
    const h = P.maxFallZ;
    P.maxFallZ = 0;
    const dmg = Math.round((G.stats ? G.stats.damage : 12) * (2.6 + h / 85));
    addRing(P.x, P.y, 12, 150, 0.48, '125,245,255');
    burst(P.x, P.y, 12, 34, ['#7cf4ff', '#ffe066', '#ffffff'], 240, 0.75, 3.6, 220, true);
    addText(P.x, P.y - 42, `⚡ SKY PLUNGE SLAM! (${fmtNum(dmg)})`, '#7cf4ff', 18);
    shake(8); sfx('bomb');
    if (G.dragon) {
      let hitAny = false;
      for (const s of G.dragon.segs) if (s.alive && hyp(s.x - P.x, s.y - P.y) < 165) { damageSeg(s, dmg, { label: '⚡PLUNGE', col: '#7cf4ff' }); hitAny = true; }
      if (hitAny) G.dragon.slowT = Math.max(G.dragon.slowT || 0, 2.2);
    }
    if (G.chaosBosses) {
      for (const cb of G.chaosBosses) if (hyp(cb.x - P.x, cb.y - P.y) < 165) cb.hp -= dmg;
    }
  } else if ((P.z || 0) <= 2) {
    P.maxFallZ = 0;
  }
  // Destructible Magma Barrels (detonate on dash or bullet hit)
  for (const b of (M.barrels || [])) {
    if (b.exploded) continue;
    if ((P.dashT || 0) > 0 && hyp(P.x - b.x, P.y - b.y) < b.r + 18) { detonateBarrel(b); continue; }
    if (G.bullets) {
      for (const bl of G.bullets) if (hyp(bl.x - b.x, bl.y - b.y) < b.r + 8) { detonateBarrel(b); break; }
    }
  }
  for (const is of M.outerIslands) {
    if (!is.taken && hyp(P.x - is.x, P.y - is.y) < 30 && (P.z || 0) < 22) {
      is.taken = true;
      giveItem(is.item);
      G.score += 250;
      addText(is.x, is.y - 34, '🏝️ ISLAND LOOT! +250', '#ffe066', 16);
    }
  }
  for (const u of (M.updrafts || [])) {
    if (u.cd > 0) { u.cd = Math.max(0, u.cd - dt); continue; }
    if ((P.z || 0) < 16 && hyp(P.x - u.x, P.y - u.y) < u.r) {
      u.cd = 1.4;
      P.z = 16; P.vz = 450;
      sfx('jump');
      addRing(u.x, u.y, 6, 54, 0.35, '125,245,255');
      addText(P.x, P.y - 34, '🌪️ UPDRAFT LAUNCH!', '#7cf4ff', 15);
    }
  }
  // Check 10 Elevated Upper Platforms (highest matching layer first!)
  let onUp = null;
  const plats = M.upperPlats || [];
  for (let i = plats.length - 1; i >= 0; i--) {
    const up = plats[i];
    if (hyp(P.x - up.x, P.y - up.y) <= up.r + 10) {
      if ((P.z || 0) >= up.z - 22 && (P.vz || 0) <= 0) {
        onUp = up;
        P.z = up.z; P.vz = 0; P.airJumps = 0;
        if (P.skyLayer !== up.layer) {
          P.skyLayer = up.layer;
          addText(P.x, P.y - up.z - 36, `☁️ LAYER ${up.layer} · ${up.name.toUpperCase()}`, up.rim, 16);
          sfx('pick');
        }
        if (!up.taken && hyp(P.x - up.x, P.y - up.y) < 32) {
          up.taken = true;
          giveItem(up.item);
          G.score += 250 + up.layer * 75;
          addText(up.x, up.y - up.z - 28, `✨ L${up.layer} LOOT! +${250 + up.layer * 75}`, up.rim, 16);
        }
        break;
      }
    }
  }
  P.onUpper = !!onUp;
  if (!onUp) P.skyLayer = 0;
}
