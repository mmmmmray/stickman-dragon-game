/*============================================================================
  Dragon Run — Improvements Module (additive)
  Load AFTER core.js. Hooks into the global G / P / D / window.__game objects
  and existing functions to add 9 fun-focused features without touching the
  original source. Revert at any time by removing this <script> tag.
============================================================================*/

(function () {
  'use strict';

  // ------------------------------------------------------------------
  // Shared helpers (safe wrappers around original globals)
  // ------------------------------------------------------------------
  const G = window.__game;
  if (!G) {
    console.error('[improvements] core.js not loaded — window.__game missing');
    return;
  }

  const P = () => G.player;
  const D = () => G.dragon;
  const st = () => G.stats;
  const cfg = () => G.difficulty ? (G.difficulty === 'hard' ? { hpMult:1.35,speedMult:1.15,flightCdP2:10.5,flightCdP3:7.4,telegraphDur:0.92,recoverDur:0.82,fireballCd:3.6,fireballSpd:315,diveDmg:34,fireballDmg:22,contactHead:30,contactBody:19,hazardDmg:18 } : { hpMult:1.0,speedMult:1.0,flightCdP2:14.0,flightCdP3:9.5,telegraphDur:1.12,recoverDur:1.05,fireballCd:4.8,fireballSpd:270,diveDmg:28,fireballDmg:17,contactHead:24,contactBody:15,hazardDmg:14 }) : null;

  const hyp = Math.hypot;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a, b) => a + Math.random() * (b - a);
  // ------------------------------------------------------------------
  // FEATURE 10: Local High Score / Run History (localStorage)
  // ------------------------------------------------------------------
  const STORAGE_KEY = 'dragon_run_improved';
  const defaultHistory = {
    bestScore: 0,
    bestLevel: 1,
    deaths: 0,
    totalRuns: 0,
    totalKills: 0,
    totalChests: 0,
    unlockedChars: ['default'],
    activeChar: 'default',
    dailySeed: '',
    dailyDate: '',
  };

  let RunHistory = { ...defaultHistory };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) RunHistory = { ...defaultHistory, ...JSON.parse(raw) };
  } catch (e) { /* ignore */ }

  function saveHistory() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(RunHistory)); } catch (e) { /* ignore */ }
  }

  function addDeath() {
    RunHistory.deaths++;
    RunHistory.totalRuns++;
    saveHistory();
  }

  function endRun(score, level, kills, chests) {
    RunHistory.totalRuns++;
    RunHistory.totalKills += kills;
    RunHistory.totalChests += chests;
    if (score > RunHistory.bestScore) RunHistory.bestScore = score;
    if (level > RunHistory.bestLevel) RunHistory.bestLevel = level;
    saveHistory();
  }

  // ------------------------------------------------------------------
  // FEATURE 6: Unlockable Characters
  // ------------------------------------------------------------------
  const CHARACTERS = {
    default: {
      id: 'default',
      name: 'Stickman',
      emoji: '🧍',
      desc: 'Balanced starter',
      statsMod: { moveSpeed: 1.0, maxHp: 1.0, damage: 1.0, fireRate: 1.0, dodge: 0.0 },
      unlock: 'default',
    },
    tanky: {
      id: 'tanky',
      name: 'Ironhide',
      emoji: '🛡️',
      desc: '+50% max HP, +20% armor, −15% speed',
      statsMod: { moveSpeed: 0.85, maxHp: 1.5, damage: 0.9, fireRate: 0.95, dodge: 0.0, armor: 0.2 },
      unlock: 'beat_level_3',
    },
    speedster: {
      id: 'speedster',
      name: 'Dash Runner',
      emoji: '👟',
      desc: '+35% move speed, +10% dodge, −20% max HP',
      statsMod: { moveSpeed: 1.35, maxHp: 0.8, damage: 1.0, fireRate: 1.0, dodge: 0.1 },
      unlock: 'beat_level_5',
    },
    glass: {
      id: 'glass',
      name: 'Glass Cannon',
      emoji: '💎',
      desc: '+40% damage, +25% fire rate, −40% max HP',
      statsMod: { moveSpeed: 1.0, maxHp: 0.6, damage: 1.4, fireRate: 1.25, dodge: 0.05 },
      unlock: 'beat_level_7',
    },
  };

  function isCharUnlocked(charId) {
    if (!RunHistory.unlockedChars) return charId === 'default';
    return RunHistory.unlockedChars.includes(charId);
  }

  function unlockChar(charId) {
    if (!RunHistory.unlockedChars) RunHistory.unlockedChars = ['default'];
    if (!RunHistory.unlockedChars.includes(charId)) {
      RunHistory.unlockedChars.push(charId);
      saveHistory();
      return true;
    }
    return false;
  }

  function checkUnlocks(levelBeaten) {
    if (levelBeaten >= 3 && isCharUnlocked('default') && !isCharUnlocked('tanky')) unlockChar('tanky');
    if (levelBeaten >= 5 && !isCharUnlocked('speedster')) unlockChar('speedster');
    if (levelBeaten >= 7 && !isCharUnlocked('glass')) unlockChar('glass');
  }

  function applyCharStats(charId) {
    const ch = CHARACTERS[charId] || CHARACTERS.default;
    const s = st();
    if (!s) return;
    const mod = ch.statsMod;
    if (mod.moveSpeed) s.moveSpeed *= mod.moveSpeed;
    if (mod.maxHp) { s.maxHp *= mod.maxHp; P().hp = Math.min(P().hp, s.maxHp); }
    if (mod.damage) s.damage *= mod.damage;
    if (mod.fireRate) s.fireRate *= mod.fireRate;
    if (mod.dodge !== undefined) s.dodge = mod.dodge;
    if (mod.armor !== undefined) s.armor = mod.armor;
  }

  // ------------------------------------------------------------------
  // FEATURE 5: Daily Challenge / Seed System
  // ------------------------------------------------------------------
  function getDailySeed() {
    const now = new Date();
    const dateStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    let hash = 0;
    for (let i = 0; i < dateStr.length; i++) {
      hash = ((hash << 5) - hash + dateStr.charCodeAt(i)) | 0;
    }
    return (hash >>> 0) % 2147483647;
  }

  function getDailyDateStr() {
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  }

  let UseDailySeed = false;
  let CustomSeed = 0;

  function seedFromInput(inputVal) {
    let hash = 0;
    for (let i = 0; i < inputVal.length; i++) {
      hash = ((hash << 5) - hash + inputVal.charCodeAt(i)) | 0;
    }
    return (hash >>> 0) % 2147483647;
  }

  // ------------------------------------------------------------------
  // FEATURE 4: Screen-Shake & Hit Stop
  // ------------------------------------------------------------------
  let HitStopRemaining = 0;
  const HIT_STOP_DURATION = 0.08;

  function triggerHitStop() {
    HitStopRemaining = HIT_STOP_DURATION;
  }

  function extraShake(amount) {
    G.shake = Math.min(24, Math.max(G.shake || 0, amount));
  }

  // ------------------------------------------------------------------
  // FEATURE 1: Combo / Style System
  // ------------------------------------------------------------------
  const Combo = {
    counter: 0,
    timer: 0,
    maxTimer: 2.5,
    multiplier: 1,
    styleMeter: 0,
    lastEvent: 0,
    text: '',
    textTimer: 0,
  };

  function addComboEvent(type) {
    const now = G.time || 0;
    if (now - Combo.lastEvent > Combo.maxTimer) Combo.counter = 0;
    Combo.lastEvent = now;
    Combo.timer = Combo.maxTimer;

    let points = 0;
    let label = '';
    let color = '#fff';

    switch (type) {
      case 'dash':
        points = 10; label = 'DASH'; color = '#7cf4ff'; break;
      case 'near-miss':
        points = 25; label = 'CLOSE CALL'; color = '#ffe066'; break;
      case 'hit':
        points = 50; label = 'HIT'; color = '#ff6a4a'; break;
      case 'kill':
        points = 100; label = 'SEGMENT DOWN'; color = '#ffe066'; break;
      case 'vault':
        points = 150; label = 'VAULT OPENED'; color = '#d58cff'; break;
    }

    Combo.counter++;
    Combo.multiplier = 1 + Math.floor(Combo.counter / 5) * 0.25;
    Combo.styleMeter = Math.min(100, Combo.styleMeter + points * 0.5);

    if (Combo.counter >= 5) {
      const ranks = ['SICK!', 'WICKED!', 'INSANE!', 'UNSTOPPABLE!', 'GODLIKE!'];
      const rank = ranks[Math.min(Combo.counter - 5, ranks.length - 1)];
      Combo.text = rank + ' ×' + Combo.multiplier.toFixed(2);
      Combo.textTimer = 1.5;
      color = Combo.counter >= 10 ? '#f3b8ff' : '#7cf4ff';
    } else {
      Combo.text = label;
      Combo.textTimer = 0.8;
    }

    addCombatText(P().x, P().y - 40, Combo.text, color, 16);
  }

  function updateCombo(dt) {
    if (Combo.timer > 0) {
      Combo.timer -= dt;
      if (Combo.timer <= 0) {
        Combo.counter = 0;
        Combo.multiplier = 1;
      }
    }
    if (Combo.styleMeter > 0) {
      Combo.styleMeter = Math.max(0, Combo.styleMeter - dt * 15);
    }
    if (Combo.textTimer > 0) {
      Combo.textTimer -= dt;
    }
  }

  function drawCombo(ctx, cw, ch) {
    if (Combo.counter <= 0 && Combo.styleMeter <= 5) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = cw * 0.5;
    const cy = ch * 0.28;

    if (Combo.styleMeter > 5) {
      const mw = 200, mh = 8;
      const mx = cx - mw / 2;
      const my = cy - 30;
      ctx.fillStyle = 'rgba(10,4,2,0.7)';
      ctx.fillRect(mx, my, mw, mh);
      ctx.fillStyle = '#7cf4ff';
      ctx.fillRect(mx, my, mw * (Combo.styleMeter / 100), mh);
      ctx.strokeStyle = 'rgba(124,244,255,0.5)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(mx, my, mw, mh);
    }

    if (Combo.textTimer > 0 && Combo.text) {
      const alpha = Math.min(1, Combo.textTimer / 0.5);
      ctx.globalAlpha = alpha;
      ctx.font = '900 28px system-ui,sans-serif';
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 5;
      ctx.strokeText(Combo.text, cx, cy);
      ctx.fillStyle = '#ffe3ad';
      ctx.fillText(Combo.text, cx, cy);
      ctx.globalAlpha = 1;

      if (Combo.multiplier > 1) {
        ctx.font = '900 18px system-ui,sans-serif';
        ctx.fillStyle = '#ffd24a';
        ctx.fillText('×' + Combo.multiplier.toFixed(2), cx, cy + 28);
      }
    }
    ctx.restore();
  }

  function addCombatText(x, y, txt, col, size) {
    if (G.texts.length >= 20 && (size || 14) <= 13) return;
    G.texts.push({ x, y, txt, col: col || '#fff', size: size || 14, life: 0.78, max: 0.78, vy: -44 });
    if (G.texts.length > 22) G.texts.shift();
  }

  // ------------------------------------------------------------------
  // FEATURE 3: Enemy Variety — Dragon Hatchlings & Fire Imps
  // ------------------------------------------------------------------
  const Minions = {
    list: [],
    spawnTimer: 0,
    nextSpawn: 8,
  };

  function spawnMinion(type) {
    const P = G.player, M = G.M, D = G.dragon;
    if (!P || !M || !D) return null;
    const spots = M.chestSpots || [];
    if (!spots.length) return null;
    const spot = spots[(Math.random() * spots.length) | 0];
    if (hyp(spot.x - P.x, spot.y - P.y) < 160) return null;

    const minion = {
      id: Math.random(),
      type,
      x: spot.x, y: spot.y,
      vx: 0, vy: 0,
      hp: type === 'hatchling' ? (40 + G.level * 10) : (25 + G.level * 8),
      maxHp: type === 'hatchling' ? (40 + G.level * 10) : (25 + G.level * 8),
      r: type === 'hatchling' ? 16 : 12,
      alive: true,
      flash: 0,
      burnT: 0,
      targetNode: nearestNodeImproved(M, spot.x, spot.y),
      moveTimer: 0,
      fireCd: type === 'fire_imp' ? 2.5 : 0,
    };
    Minions.list.push(minion);
    return minion;
  }

  function nearestNodeImproved(M, x, y) {
    const c = clamp(Math.round((x - M.nx(0)) / S), 0, M.cols - 1);
    const r = clamp(Math.round((y - M.ny(0)) / S), 0, M.rows - 1);
    return r * M.cols + c;
  }

  function updateMinions(dt) {
    if (G.state !== 'playing') return;
    const P = G.player, M = G.M, D = G.dragon;
    if (!P || !M || !D) return;

    Minions.spawnTimer += dt;
    if (Minions.spawnTimer >= Minions.nextSpawn && D.aliveCount > 2) {
      const type = Math.random() < 0.6 ? 'hatchling' : 'fire_imp';
      spawnMinion(type);
      Minions.spawnTimer = 0;
      Minions.nextSpawn = rnd(6, 14);
    }

    for (let i = Minions.list.length - 1; i >= 0; i--) {
      const m = Minions.list[i];
      if (!m.alive) { Minions.list.splice(i, 1); continue; }

      const dx = P.x - m.x, dy = P.y - m.y, dist = hyp(dx, dy);
      const sp = (m.type === 'hatchling' ? 70 : 110) * dt;
      if (dist > 40) {
        m.x += (dx / dist) * sp;
        m.y += (dy / dist) * sp;
      }

      if (m.type === 'fire_imp' && m.fireCd <= 0 && dist < 300) {
        const a = Math.atan2(dy, dx);
        G.fireballs.push({
          x: m.x + Math.cos(a) * 14, y: m.y + Math.sin(a) * 14,
          vx: Math.cos(a) * 220, vy: Math.sin(a) * 220,
          r: 8, life: 2.0, dmg: Math.round(10 * cfg().dmgMult), trail: [],
        });
        m.fireCd = 2.5;
      }
      m.fireCd = Math.max(0, m.fireCd - dt);

      if (dist < m.r + 9 && P.dashInvul <= 0 && !P.dead) {
        const dmg = Math.round((m.type === 'hatchling' ? 12 : 10) * cfg().dmgMult);
        hurtPlayerImproved(dmg, m);
        m.alive = false;
        burstMinion(m.x, m.y, m.type);
        addComboEvent('hit');
      }

      m.flash = Math.max(0, m.flash - dt);
      if (m.burnT > 0) {
        m.burnT -= dt;
        m.hp -= 3 * dt;
        if (m.hp <= 0) { m.alive = false; burstMinion(m.x, m.y, m.type); addComboEvent('kill'); }
      }
    }
  }

  function drawMinions(ctx) {
    if (!G.M) return;
    for (const m of Minions.list) {
      if (!m.alive) continue;
      const sx = m.x + SKX * m.y, sy = SKY * m.y;
      if (sx < -50 || sx > cw + 50 || sy < -50 || sy > ch + 50) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = m.type === 'hatchling' ? '#8b2a1a' : '#ff4a1a';
      ctx.beginPath(); ctx.arc(0, 0, m.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-m.r * 0.35, -m.r * 0.2, 2.5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(m.r * 0.35, -m.r * 0.2, 2.5, 0, TAU); ctx.fill();
      if (m.hp < m.maxHp) {
        ctx.fillStyle = 'rgba(15,4,0,0.75)';
        ctx.fillRect(-m.r - 2, -m.r - 10, m.r * 2 + 4, 4);
        ctx.fillStyle = '#ff6a4a';
        ctx.fillRect(-m.r, -m.r - 9, m.r * 2 * (m.hp / m.maxHp), 2);
      }
      ctx.restore();
    }
  }

  function burstMinion(x, y, type) {
    const cols = type === 'hatchling' ? ['#8b2a1a', '#a84028', '#ff6a4a'] : ['#ff4a1a', '#ff8c4a', '#ffe066'];
    burst(x, y, 10, 12, cols, 150, 0.5, 2.6, -20, true);
  }

  function hurtPlayerImproved(amt, src) {
    const P = G.player, s = st();
    if (P.dead || P.invul > 0 || P.dashInvul > 0 || G.state !== 'playing' || G.debug?.god) return;
    if (Math.random() < s.dodge) {
      addCombatText(P.x, P.y - 30, 'DODGE', '#9fffe0', 14);
      sfx('dodge');
      P.invul = 0.35;
      return;
    }
    amt *= 1 - s.armor;
    P.lastHit = G.time; P.invul = 0.68; P.hurtT = 0.32;
    if (P.shield > 0) {
      const ab = Math.min(P.shield, amt);
      P.shield -= ab; amt -= ab;
      addCombatText(P.x, P.y - 32, '-' + Math.round(ab), '#7fd0ff', 13);
    }
    if (amt > 0) {
      P.hp -= amt;
      addCombatText(P.x, P.y - 32, '-' + Math.max(1, Math.round(amt)), '#ff5a4a', 16);
    }
    G.flash = 1;
    extraShake(8);
    triggerHitStop();
    sfx('hurt');
    burst(P.x, P.y, 14, 12, ['#54a8ff', '#ffffff', '#ff5a4a'], 160, 0.5, 2.8, 340, true);
    if (P.hp <= 0) {
      if (s.reviveCharges > 0) {
        s.reviveCharges -= 1;
        P.hp = s.maxHp * 0.5;
        P.invul = 2.6;
        const Dr = G.dragon;
        if (Dr.flight.mode === 'ground') retractDragon(Dr, 300);
        else landDragonAt(Dr, nearestNodeImproved(G.M, Dr.x, Dr.y), true);
        Dr.stunT = 1.6; Dr.kb = 0; G.fireballs.length = 0;
        addCombatText(P.x, P.y - 44, 'REVIVED!', '#ffe066', 22);
        sfx('revive');
        bannerImproved('👼 Second Wind!', 1.5);
        G.rings.push({ x: P.x, y: P.y, r: 8, max: 170, life: 0.6, maxLife: 0.6, col: '255,240,140' });
        burst(P.x, P.y, 16, 44, ['#fff2a8', '#ffe066', '#ffffff'], 270, 0.9, 3.6, 260, true);
      } else {
        P.hp = 0; P.dead = true;
        addDeath();
        loseGame();
      }
    }
    updateHUD();
  }

  // ------------------------------------------------------------------
  // FEATURE 9: Boss Health Phases
  // ------------------------------------------------------------------
  const BossPhases = {
    currentPhase: 1,
    phaseAnnounced: false,
    thresholds: [0.7, 0.35],
  };

  function checkBossPhases() {
    const Dr = G.dragon;
    if (!Dr || !Dr.segs || Dr.segs.length === 0) return;
    const frac = dragonHpFracImproved(Dr);
    for (let i = 0; i < BossPhases.thresholds.length; i++) {
      if (frac <= BossPhases.thresholds[i] && BossPhases.currentPhase <= i + 1) {
        BossPhases.currentPhase = i + 2;
        announceBossPhase(BossPhases.currentPhase);
        break;
      }
    }
  }

  function dragonHpFracImproved(Dr) {
    let sum = 0;
    for (const s of Dr.segs) if (s.alive) sum += s.hp;
    return Dr.totalMax > 0 ? sum / Dr.totalMax : 0;
  }

  function announceBossPhase(phase) {
    const Dr = G.dragon;
    const messages = {
      2: '🔥 THE WYRM ENRAGES! PATTERN CHANGED!',
      3: '💀 DEATH PHASE — DESPERATE ATTACKS!',
    };
    bannerImproved(messages[phase] || `🐉 PHASE ${phase}`, 2.5);
    shake(8); sfx('roar');

    if (phase === 2) {
      Dr.fireballCd = Math.max(2.0, Dr.fireballCd * 0.8);
      Dr.speedNow = Math.min(Dr.speedNow * 1.15, DRAGON_MAX_SPEED * 1.2);
    }
    if (phase === 3) {
      Dr.fireballCd = Math.max(1.5, Dr.fireballCd * 0.7);
      extraShake(12);
    }
  }

  function curLvlImproved() {
    return G.levelCfg || (typeof levelCfg === 'function' ? levelCfg(G.level) : null);
  }

  // ------------------------------------------------------------------
  // FEATURE 7: Juice / Visual Polish
  // ------------------------------------------------------------------
  const DashTrail = {
    points: [],
    maxPoints: 12,
  };

  function addDashTrailPoint(x, y) {
    DashTrail.points.push({ x, y, life: 0.35, max: 0.35 });
    if (DashTrail.points.length > DashTrail.maxPoints) DashTrail.points.shift();
  }

  function updateDashTrail(dt) {
    for (let i = DashTrail.points.length - 1; i >= 0; i--) {
      const pt = DashTrail.points[i];
      pt.life -= dt;
      if (pt.life <= 0) DashTrail.points.splice(i, 1);
    }
  }

  function drawDashTrail(ctx) {
    if (DashTrail.points.length === 0) return;
    ctx.save();
    for (let i = 0; i < DashTrail.points.length; i++) {
      const pt = DashTrail.points[i];
      const alpha = pt.life / pt.max;
      const sx = pt.x + SKX * pt.y;
      const sy = SKY * pt.y;
      ctx.globalAlpha = alpha * 0.6;
      ctx.fillStyle = '#7cf4ff';
      ctx.beginPath(); ctx.arc(sx, sy, 6 * alpha, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function screenFlashOnDamage() {
    if (G.flash > 0) {
      G.flash = Math.min(1.5, G.flash + 0.3);
    }
  }

  // ------------------------------------------------------------------
  // FEATURE 8: Pause Menu Settings
  // ------------------------------------------------------------------
  const Settings = {
    volume: 1.0,
    sfxVolume: 1.0,
    graphics: 'high',
    showMinimap: true,
    showCombo: true,
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY + '_settings');
      if (raw) Object.assign(Settings, JSON.parse(raw));
    } catch (e) { /* ignore */ }
  }

  function saveSettings() {
    try { localStorage.setItem(STORAGE_KEY + '_settings', JSON.stringify(Settings)); } catch (e) { /* ignore */ }
  }

  loadSettings();

  function applyVolume() {
    // Volume hook — stored for future per-sound control
  }

  // ------------------------------------------------------------------
  // Hook into original functions (monkey-patch G.fn)
  // ------------------------------------------------------------------
  const originalUpdate = G.fn?.update;
  if (originalUpdate) {
    G.fn.update = function (dt) {
      // Hit stop: freeze game briefly on impact
      if (HitStopRemaining > 0) {
        HitStopRemaining = Math.max(0, HitStopRemaining - dt);
        if (HitStopRemaining <= 0) return;
      }

      originalUpdate.call(this, dt);

      if (G.state === 'playing') {
        updateCombo(dt);
        updateDashTrail(dt);
        updateMinions(dt);
        checkBossPhases();
        if (G.player && G.player.dashT > 0) {
          addDashTrailPoint(G.player.x, G.player.y);
        }
      }
    };
  }

  const originalKillSeg = G.fn?.killSeg;
  if (originalKillSeg) {
    G.fn.killSeg = function (sg) {
      const wasLeader = sg.i === G.dragon?.leader;
      originalKillSeg.call(this, sg);
      if (G.state === 'playing') {
        addComboEvent('kill');
        if (wasLeader) addComboEvent('hit');
      }
    };
  }

  const originalOpenChest = G.fn?.openChest;
  if (originalOpenChest) {
    G.fn.openChest = function (ch) {
      originalOpenChest.call(this, ch);
      if (G.state === 'playing') addComboEvent('vault');
    };
  }

  const originalTriggerDash = G.fn?.triggerDash;
  if (originalTriggerDash) {
    G.fn.triggerDash = function () {
      const result = originalTriggerDash.call(this);
      if (result && G.state === 'playing') {
        const P = G.player;
        addDashTrailPoint(P.x, P.y);
        addComboEvent('dash');
      }
      return result;
    };
  }

  // ------------------------------------------------------------------
  // Expose public API for HTML to use
  // ------------------------------------------------------------------
  window.DragonRunImprovements = {
    G,
    P,
    D,
    st,
    RunHistory,
    CHARACTERS,
    isCharUnlocked,
    unlockChar,
    applyCharStats,
    checkUnlocks,
    getDailySeed,
    getDailyDateStr,
    seedFromInput,
    UseDailySeed,
    CustomSeed,
    Settings,
    loadSettings,
    saveSettings,
    addDeath,
    endRun,
    Combo,
    addComboEvent,
    drawCombo,
    Minions,
    updateMinions,
    drawMinions,
    BossPhases,
    checkBossPhases,
    DashTrail,
    addDashTrailPoint,
    drawDashTrail,
    hurtPlayerImproved,
    addCombatText,
    extraShake,
    triggerHitStop,
    bannerImproved: (txt, secs) => {
      G.banner = txt;
      G.bannerT = secs || 2;
      const b = $('banner');
      if (b) { b.textContent = txt; b.classList.add('on'); }
    },
  };

  // ------------------------------------------------------------------
  // FEATURE: Jump System — jump anywhere, 3 charges, 5s cooldown each
  // ------------------------------------------------------------------
  const Jump = {
    maxCharges: 3,
    cooldownDuration: 5.0,
    cooldowns: [0, 0, 0],
    zVelocity: 0,
    z: 0,
    isGrounded: true,
    startY: 0,
  };

  function getAvailableJumps() {
    return Jump.cooldowns.filter((c) => c <= 0).length;
  }

  function triggerJump() {
    const P = G.player;
    if (!P || P.dead || G.state !== 'playing') return false;

    const available = getAvailableJumps();
    if (available <= 0) return false;

    const slot = Jump.cooldowns.findIndex((c) => c <= 0);
    Jump.cooldowns[slot] = Jump.cooldownDuration;

    Jump.zVelocity = 480; // upward force
    Jump.isGrounded = false;
    Jump.startY = P.y;

    sfx('dash');
    burst(P.x, P.y, 10, 14, ['#7cf4ff', '#d8fcff', '#2ea4ff'], 160, 0.35, 2.8, 120, true);
    addCombatText(P.x, P.y - 40, 'JUMP', '#7cf4ff', 16);

    return true;
  }

  function updateJump(dt) {
    const P = G.player;
    if (!P) return;

    // Update cooldowns
    for (let i = 0; i < Jump.maxCharges; i++) {
      if (Jump.cooldowns[i] > 0) {
        Jump.cooldowns[i] = Math.max(0, Jump.cooldowns[i] - dt);
      }
    }

    // Apply jump physics to player Y (vertical on screen)
    if (!Jump.isGrounded) {
      Jump.zVelocity -= 1100 * dt; // gravity
      P.y += Jump.zVelocity * dt;

      // Check if landed back on ground (approximate original level)
      if (P.y >= Jump.startY - 2) {
        P.y = Jump.startY;
        Jump.z = 0;
        Jump.zVelocity = 0;
        Jump.isGrounded = true;
      }
      // Check if landed back on ground (approximate original level)
      if (P.y >= Jump.startY - 2) {
        P.y = Jump.startY;
        Jump.z = 0;
        Jump.zVelocity = 0;
        Jump.isGrounded = true;
      }
      updateJumpUI();
    }
  }
  function updateJumpUI() {
    const box = $('jumpcharges');
    if (!box) return;
    box.innerHTML = '';
    for (let i = 0; i < Jump.maxCharges; i++) {
      const ready = Jump.cooldowns[i] <= 0;
      const el = document.createElement('div');
      el.className = `jump-charge ${ready ? 'ready' : 'cooldown'}`;
      el.textContent = ready ? '' : Math.ceil(Jump.cooldowns[i]);
      el.title = ready ? 'Jump ready [J]' : `Jump in ${Math.ceil(Jump.cooldowns[i])}s`;
      box.appendChild(el);
    }
  }


  function drawJumpUI(ctx, cw, ch) {
    if (!Settings.showCombo) return;
    const available = getAvailableJumps();
    const cx = cw * 0.5;
    const cy = ch * 0.42;

    // Jump charge indicators
    const size = 16;
    const gap = 6;
    const totalW = Jump.maxCharges * size + (Jump.maxCharges - 1) * gap;
    const startX = cx - totalW / 2;

    for (let i = 0; i < Jump.maxCharges; i++) {
      const x = startX + i * (size + gap);
      const ready = Jump.cooldowns[i] <= 0;
      ctx.fillStyle = ready ? '#7cf4ff' : 'rgba(124,244,255,0.25)';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + size / 2, cy - 4);
      ctx.lineTo(x + size, cy + size / 2 - 4);
      ctx.lineTo(x + size / 2, cy + size - 4);
      ctx.lineTo(x, cy + size / 2 - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cooldown overlay
      if (!ready) {
        const pct = Jump.cooldowns[i] / Jump.cooldownDuration;
        ctx.fillStyle = 'rgba(10,4,2,0.6)';
        ctx.fillRect(x, cy - 4, size, size * pct);
      }
    }

    // Label
    if (available === 0) {
      ctx.fillStyle = '#ff6a4a';
      ctx.font = '900 14px system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('JUMP RECHARGING…', cx, cy - 14);
    }
  }
  // ------------------------------------------------------------------
  // Hook jump into the game loop
  // ------------------------------------------------------------------
  const originalUpdate2 = G.fn?.update;
  if (originalUpdate2) {
    const wrapped = originalUpdate2;
    G.fn.update = function (dt) {
      if (HitStopRemaining > 0) {
        HitStopRemaining = Math.max(0, HitStopRemaining - dt);
        if (HitStopRemaining <= 0) return;
      }
      wrapped.call(this, dt);
      if (G.state === 'playing') {
        updateCombo(dt);
        updateDashTrail(dt);
        updateMinions(dt);
        updateJump(dt);
        checkBossPhases();
        if (G.player && G.player.dashT > 0) {
          addDashTrailPoint(G.player.x, G.player.y);
        }
      }
    };
  }

  // ------------------------------------------------------------------
  // Remove bridge gap auto-land guardrails — let players fall if they walk off
  // ------------------------------------------------------------------
  const originalUpdateBridges = G.fn?.updateBridges;
  if (originalUpdateBridges) {
    G.fn.updateBridges = function (dt) {
      // Still update bridge states (warn, open/close) but DON'T auto-save the player
      const M = G.M;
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
            const P = G.player;
            if (P && hyp(b.cx - P.x, b.cy - P.y) < 260) sfx('bridge');
          }
          const P = G.player;
          if (P && hyp(b.cx - P.x, b.cy - P.y) < 340 && Math.random() < dt * 9) {
            G.parts.push({ x: b.cx + rnd(-22, 22), y: b.cy + rnd(-22, 22), z: 2, vx: rnd(-10, 10), vy: rnd(-10, 10), vz: rnd(26, 60), life: 0.38, max: 0.38, col: Math.random() < 0.5 ? '#ffaa22' : '#ff4d12', size: 2.5, grav: -30, glow: true });
          }
        } else {
          const dT = u - (upDur + b.warnDur);
          b.state = 'down'; b.warnFrac = 0;
          b.shift = dT < tr ? dT / tr : (dT > b.downDur - tr ? Math.max(0, (b.downDur - dT) / tr) : 1);
          b.open = b.shift > 0.38;
        }
      }
      // REMOVED: auto-land / hurt on bridge collapse. Player must jump manually.
    };
  }

  // ------------------------------------------------------------------
  // Key binding: Jump on 'J' key
  // ------------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'j') {
      e.preventDefault();
      triggerJump();
    }
  });

  // ------------------------------------------------------------------
  // Expose jump API
  // ------------------------------------------------------------------
  Object.assign(window.DragonRunImprovements, {
    Jump,
    triggerJump,
    updateJump,
    drawJumpUI,
    getAvailableJumps,
  });

})();

})();
