// Dragon Run — Meta-Progression, Workshop, Daily Mutators, Bounties, Ghost Racing,
// Cursed Altars, Journal Set Milestones, Unlockable Cosmetics & Shareable Run Card PNG
(() => {
  'use strict';

  const META_KEY = 'dragon_run_meta_v1';

  const WORKSHOP_NODES = [
    { id: 'crit', name: 'Razor Sight', emoji: '🎯', desc: '+3% Starting Crit / rank', max: 5, baseCost: 25, step: 20 },
    { id: 'potions', name: 'Alchemist Satchel', emoji: '🧪', desc: '+1 Starting Potion / rank', max: 3, baseCost: 40, step: 35 },
    { id: 'dash', name: 'Flash Boots', emoji: '💨', desc: '-8% Dash Cooldown / rank', max: 4, baseCost: 35, step: 25 },
    { id: 'lucky', name: 'Gilded Compass', emoji: '🧭', desc: '+12% Ember Shards & +8% Score / rank', max: 5, baseCost: 30, step: 25 },
    { id: 'vitality', name: 'Volcanic Heart', emoji: '❤️', desc: '+15 Starting Max HP / rank', max: 5, baseCost: 30, step: 25 },
    { id: 'damage', name: 'Ember Core', emoji: '🔥', desc: '+8% Starting Damage / rank', max: 5, baseCost: 45, step: 35 },
  ];

  const COSMETICS = [
    { id: 'classic', name: 'Classic Cyan', emoji: '⚡', trail: '#7cf4ff', gun: '#9ed4ff', needBounties: 0 },
    { id: 'magma', name: 'Magma Blaze', emoji: '🔥', trail: '#ff8a28', gun: '#ff6a18', needBounties: 3 },
    { id: 'void', name: 'Void Prismatic', emoji: '🌌', trail: '#d878ff', gun: '#e68aff', needBounties: 6 },
    { id: 'solar', name: 'Solar Gold', emoji: '👑', trail: '#ffe46b', gun: '#fff08a', needBounties: 10 },
    { id: 'wyrm', name: 'Dragonfire Emerald', emoji: '🐉', trail: '#5effa8', gun: '#7cffb8', needBounties: 15 },
  ];

  const DAILY_MUTATORS = [
    { id: 'mirror_turbo', name: 'Mirror Turbo', emoji: '🪞', desc: 'Permanent Mirror Dimension (2× DMG, reversed controls) & +25% Speed!' },
    { id: 'first_person_hell', name: '3D Gauntlet', emoji: '👁️', desc: 'Locked in intense 3D First-Person view (+40% Score)!' },
    { id: 'all_vaults', name: 'Oops! All Vaults', emoji: '🔐', desc: '+3 Extra Armored Metal Vaults & Keys for Mythic Chaos!' },
    { id: 'low_grav', name: 'Moon Gravity', emoji: '🦘', desc: 'Half Jump Cooldown & extra-high volcanic leaps!' },
    { id: 'glass_frenzy', name: 'Hyper Glass', emoji: '⚡', desc: '2.5× Player Damage & +35% Dragon Speed!' },
    { id: 'titan_clash', name: 'Titan Clash', emoji: '🦖', desc: 'Starts with 18s Titan Mode & enraged +25% Dragon HP!' },
  ];

  const BOUNTY_POOL = [
    { id: 'b_chests', key: 'chests', goal: 4, label: 'Open 4 Chests / Vaults', emoji: '🧰', shards: 40, score: 1500 },
    { id: 'b_scales', key: 'kills', goal: 18, label: 'Shatter 18 Dragon Scales', emoji: '🐉', shards: 45, score: 1800 },
    { id: 'b_dodges', key: 'dodges', goal: 3, label: 'Pull off 3 Close-Call Dodges', emoji: '⚡', shards: 50, score: 2000 },
    { id: 'b_purify', key: 'purify', goal: 2, label: 'Purify 2 Poison Orbs', emoji: '✨', shards: 50, score: 2000 },
    { id: 'b_combo', key: 'combo', goal: 15, label: 'Reach S-Rank (15+ Combo)', emoji: '🔥', shards: 45, score: 1600 },
    { id: 'b_island', key: 'island', goal: 1, label: 'Visit Secret North Island', emoji: '🧙‍♂️', shards: 65, score: 2500 },
  ];

  const CURSED_PACTS = [
    { id: 'blood_pact', name: 'Blood Oath', emoji: '🩸', desc: '+120% ALL Damage this level, but your Max HP is halved!', risk: '50% Max HP Cap' },
    { id: 'forbidden_bargain', name: 'Forbidden Bargain', emoji: '🌌', desc: 'Claim an instant Beyond-Ascension Forbidden Relic, but 3 Fire Imps & +20% Dragon Speed!', risk: '3 Fire Imps + Fast Wyrm' },
    { id: 'skeleton_curse', name: 'Skeleton Key Curse', emoji: '🗝️', desc: 'Instantly shatter & claim ALL Metal Vaults on the map, but triggers Volcanic Eclipse!', risk: 'Volcanic Eclipse Darkness' },
    { id: 'glass_oath', name: 'Glass Cannon Oath', emoji: '⚡', desc: '+40% Crit Chance & 3× Crit Damage, but your Shield is shattered for this level!', risk: 'Zero Shield Regen' },
  ];

  function defaultMeta() {
    return {
      shards: 0,
      totalShardsEarned: 0,
      bountiesCompleted: 0,
      selectedCosmetic: 'classic',
      workshop: { crit: 0, potions: 0, dash: 0, lucky: 0, vitality: 0, damage: 0 },
      ghosts: {},
      horizonUnlocked: false,
    };
  }

  function loadMeta() {
    try {
      const raw = JSON.parse(localStorage.getItem(META_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        const d = defaultMeta();
        return {
          ...d,
          ...raw,
          workshop: { ...d.workshop, ...(raw.workshop || {}) },
          ghosts: raw.ghosts && typeof raw.ghosts === 'object' ? raw.ghosts : {},
        };
      }
    } catch (e) { /* ignore */ }
    return defaultMeta();
  }

  function saveMeta(m) {
    try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) { /* ignore */ }
    return m;
  }

  function nodeCost(node, rank) {
    return node.baseCost + rank * node.step;
  }

  function buyWorkshopNode(id) {
    const node = WORKSHOP_NODES.find((n) => n.id === id);
    if (!node) return { ok: false, reason: 'unknown' };
    const m = loadMeta();
    const cur = m.workshop[id] || 0;
    if (cur >= node.max) return { ok: false, reason: 'maxed', meta: m };
    const cost = nodeCost(node, cur);
    if (m.shards < cost) return { ok: false, reason: 'insufficient', cost, meta: m };
    m.shards -= cost;
    m.workshop[id] = cur + 1;
    saveMeta(m);
    return { ok: true, rank: m.workshop[id], cost, meta: m };
  }

  function addShards(amount) {
    const amt = Math.max(0, Math.round(amount || 0));
    const m = loadMeta();
    if (amt > 0) {
      m.shards += amt;
      m.totalShardsEarned = (m.totalShardsEarned || 0) + amt;
      saveMeta(m);
    }
    return { added: amt, total: m.shards, meta: m };
  }

  function calcRunShards(G, victory) {
    const m = loadMeta();
    const luckyMult = 1 + (m.workshop.lucky || 0) * 0.12;
    const ms = getJournalMilestones();
    const loreMult = ms.shardMult || 1;
    const gambleMult = Math.pow(2, G.gambleStreak || 0);
    const base = (victory ? 30 : 10) + (G.level || 1) * 12 + Math.floor((G.kills || 0) * 0.8) + (G.opened || 0) * 3;
    return Math.max(5, Math.round(base * luckyMult * loreMult * gambleMult));
  }

  function getActiveCosmetic(m) {
    const meta = m || loadMeta();
    const found = COSMETICS.find((c) => c.id === meta.selectedCosmetic && (meta.bountiesCompleted || 0) >= c.needBounties);
    return found || COSMETICS[0];
  }

  function selectCosmetic(id) {
    const m = loadMeta();
    const c = COSMETICS.find((x) => x.id === id);
    if (!c || (m.bountiesCompleted || 0) < c.needBounties) return { ok: false, meta: m };
    m.selectedCosmetic = id;
    saveMeta(m);
    return { ok: true, cosmetic: c, meta: m };
  }

  function getDailyMutator(dateStr) {
    const s = dateStr || new Date().toISOString().slice(0, 10);
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    const idx = (h >>> 0) % DAILY_MUTATORS.length;
    return { ...DAILY_MUTATORS[idx], date: s };
  }

  function rollRunBounties(rng) {
    const r = rng || Math.random;
    const pool = BOUNTY_POOL.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = (r() * (i + 1)) | 0, t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, 3).map((b) => ({ ...b, cur: 0, done: false }));
  }

  function progressBounty(bounties, key, val, absolute) {
    if (!bounties || !bounties.length) return [];
    const completed = [];
    for (const b of bounties) {
      if (b.done || b.key !== key) continue;
      b.cur = absolute ? Math.max(b.cur, val) : (b.cur + (val || 1));
      if (b.cur >= b.goal) {
        b.cur = b.goal;
        b.done = true;
        completed.push(b);
      }
    }
    if (completed.length) {
      const m = loadMeta();
      m.bountiesCompleted = (m.bountiesCompleted || 0) + completed.length;
      let bonus = 0;
      for (const c of completed) bonus += c.shards;
      m.shards += bonus;
      m.totalShardsEarned = (m.totalShardsEarned || 0) + bonus;
      saveMeta(m);
    }
    return completed;
  }

  function saveGhostRun(level, clearTime, path) {
    if (!level || !path || path.length < 2 || !Number.isFinite(clearTime) || clearTime <= 0) return { saved: false, beatPrev: false };
    const m = loadMeta();
    const prev = m.ghosts[String(level)];
    const beatPrev = !!(prev && clearTime < prev.time);
    if (!prev || clearTime < prev.time) {
      // Compact [t, x, y] rounded to 1 decimal / int
      const compact = path.slice(0, 260).map((pt) => [Math.round(pt[0] * 10) / 10, Math.round(pt[1]), Math.round(pt[2])]);
      m.ghosts[String(level)] = { time: Math.round(clearTime * 100) / 100, path: compact, at: Date.now() };
      saveMeta(m);
      return { saved: true, beatPrev, prevTime: prev ? prev.time : null };
    }
    return { saved: false, beatPrev: false, prevTime: prev.time };
  }

  function loadGhostRun(level) {
    const m = loadMeta();
    return (m.ghosts && m.ghosts[String(level)]) || null;
  }

  function sampleGhostAt(ghost, t) {
    if (!ghost || !ghost.path || !ghost.path.length) return null;
    const p = ghost.path;
    if (t <= p[0][0]) return { x: p[0][1], y: p[0][2], done: false };
    const last = p[p.length - 1];
    if (t >= last[0]) return { x: last[1], y: last[2], done: true };
    let lo = 0, hi = p.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (p[mid][0] <= t) lo = mid; else hi = mid;
    }
    const a = p[lo], b = p[hi], span = (b[0] - a[0]) || 0.5, f = Math.max(0, Math.min(1, (t - a[0]) / span));
    return { x: a[1] + (b[1] - a[1]) * f, y: a[2] + (b[2] - a[2]) * f, done: false };
  }

  function rollCursedPact(rng) {
    const r = rng || Math.random;
    return CURSED_PACTS[(r() * CURSED_PACTS.length) | 0];
  }

  function getJournalMilestones() {
    const J = window.DRAGON_JOURNAL;
    const meta = loadMeta();
    const arcs = new Set();
    let totalPages = 0;
    if (J) {
      const col = J.loadCollection();
      totalPages = col.length;
      for (const id of col) {
        const p = J.getPage(id);
        if (p && p.eraId) arcs.add(p.eraId);
      }
    }
    const arcCount = arcs.size;
    const dragonKinUnlocked = arcCount >= 9 || !!meta.horizonUnlocked;
    return {
      totalPages,
      arcCount,
      arcs: Array.from(arcs),
      shardMult: arcCount >= 1 ? 1.10 : 1,
      scoreMult: arcCount >= 1 ? 1.05 : 1,
      moveMult: arcCount >= 3 ? 1.10 : 1,
      flightMult: arcCount >= 3 ? 1.15 : 1,
      bonusShield: arcCount >= 5 ? 15 : 0,
      vaultDmgMult: arcCount >= 5 ? 1.10 : 1,
      dmgMult: arcCount >= 7 ? 1.25 : 1,
      dragonKinUnlocked,
    };
  }

  function markHorizonUnlocked() {
    const m = loadMeta();
    if (!m.horizonUnlocked) { m.horizonUnlocked = true; saveMeta(m); }
  }

  function exportRunCardPng(summary) {
    const s = summary || {};
    const W = 900, H = 520;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1e0814'); bg.addColorStop(0.55, '#3b120c'); bg.addColorStop(1, '#12061c');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);

    // Borders
    g.strokeStyle = s.victory ? '#ffe478' : '#ff6844'; g.lineWidth = 5; g.strokeRect(14, 14, W - 28, H - 28);
    g.strokeStyle = 'rgba(255,215,120,0.35)'; g.lineWidth = 1.5; g.strokeRect(24, 24, W - 48, H - 48);

    // Header
    g.fillStyle = '#ffcf66'; g.font = '900 14px system-ui,sans-serif';
    g.fillText('🐉 DRAGON RUN · OFFICIAL RUN POSTER', 42, 56);
    g.fillStyle = s.victory ? '#fff6c8' : '#ff9880'; g.font = '900 34px system-ui,sans-serif';
    g.fillText(s.horizonEnding ? '🌅 HORIZON TRUE ENDING!' : (s.victory ? `🏆 LEVEL ${s.level || 1} CLEARED!` : `💀 FALLEN ON LEVEL ${s.level || 1}`), 42, 98);

    // Badges row
    const tags = [
      `HERO: ${(s.charName || 'Stickman').toUpperCase()}`,
      `DIFF: ${(s.difficulty || 'normal').toUpperCase()}`,
      s.dailyMutator ? `📅 DAILY: ${s.dailyMutator}` : null,
      s.gambleStreak > 0 ? `🎲 GAMBLE ×${Math.pow(2, s.gambleStreak)}` : null,
    ].filter(Boolean);
    g.fillStyle = '#e8c49a'; g.font = '700 14px system-ui,sans-serif';
    g.fillText(tags.join('   •   '), 42, 126);

    // Big stat tiles
    const tiles = [
      ['SCORE', (Math.round(s.score || 0)).toLocaleString(), '#ffe46b'],
      ['CLEAR TIME', s.timeStr || '0:00', '#7cf4ff'],
      ['SCALES SLAIN', String(s.kills || 0), '#ff8a5c'],
      ['MAX CHAIN', `${s.maxChain || 0}×`, '#f3b8ff'],
      ['SHARDS +', String(s.shardsEarned || 0), '#ffb84d'],
    ];
    tiles.forEach((t, idx) => {
      const tx = 42 + idx * 165, ty = 150;
      g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(tx, ty, 152, 80);
      g.strokeStyle = 'rgba(255,210,120,0.35)'; g.lineWidth = 1.5; g.strokeRect(tx, ty, 152, 80);
      g.fillStyle = '#c8a484'; g.font = '800 11px system-ui,sans-serif'; g.fillText(t[0], tx + 12, ty + 24);
      g.fillStyle = t[2]; g.font = '900 24px system-ui,sans-serif'; g.fillText(t[1], tx + 12, ty + 58);
    });

    // Build / Relics / Evolutions / Journal
    g.fillStyle = '#ffd884'; g.font = '900 14px system-ui,sans-serif';
    g.fillText('⚡ BUILD & EVOLUTIONS', 42, 268);
    g.fillStyle = '#fff1d4'; g.font = '700 15px system-ui,sans-serif';
    const buildLine = (s.buildSummary && s.buildSummary.length) ? s.buildSummary.slice(0, 10).join('  ') : 'Pure Stickman Grit';
    g.fillText(buildLine, 42, 294);

    if (s.evolutions && s.evolutions.length) {
      g.fillStyle = '#8cffdf'; g.font = '800 13px system-ui,sans-serif';
      g.fillText('EVOLUTIONS: ' + s.evolutions.slice(0, 4).join('  ·  '), 42, 322);
    }
    if (s.forbiddens && s.forbiddens.length) {
      g.fillStyle = '#f3b8ff'; g.font = '800 13px system-ui,sans-serif';
      g.fillText('FORBIDDEN RELICS: ' + s.forbiddens.slice(0, 4).join('  ·  '), 42, 348);
    }

    // Rarest Journal Page box
    g.fillStyle = 'rgba(244,227,190,0.14)'; g.fillRect(42, 372, W - 84, 62);
    g.strokeStyle = 'rgba(255,220,120,0.45)'; g.strokeRect(42, 372, W - 84, 62);
    g.fillStyle = '#ffe88a'; g.font = '900 13px system-ui,sans-serif';
    g.fillText(`📖 DRAGON'S JOURNAL (0.01% ARCHIVE): ${s.journalSummary || 'No pages discovered yet — fly north!'}`, 56, 408);

    // Footer + Seed
    g.fillStyle = '#d4aa88'; g.font = '800 13px system-ui,sans-serif';
    g.fillText(`SEED: ${s.seedLabel || 'RANDOM'}   •   CHALLENGE ME AT: stickman-dragon-game.murray-games.workers.dev`, 42, H - 36);

    let dataUrl = '';
    try {
      dataUrl = c.toDataURL('image/png');
      const a = document.createElement('a');
      a.download = `dragon-run-lvl${s.level || 1}-${Math.round(s.score || 0)}.png`;
      a.href = dataUrl;
      a.click();
    } catch (e) { /* ignore */ }
    return { ok: !!dataUrl, dataUrl };
  }

  window.DRAGON_META = {
    WORKSHOP_NODES,
    COSMETICS,
    DAILY_MUTATORS,
    BOUNTY_POOL,
    CURSED_PACTS,
    loadMeta,
    saveMeta,
    nodeCost,
    buyWorkshopNode,
    addShards,
    calcRunShards,
    getActiveCosmetic,
    selectCosmetic,
    getDailyMutator,
    rollRunBounties,
    progressBounty,
    saveGhostRun,
    loadGhostRun,
    sampleGhostAt,
    rollCursedPact,
    getJournalMilestones,
    markHorizonUnlocked,
    exportRunCardPng,
  };
})();
