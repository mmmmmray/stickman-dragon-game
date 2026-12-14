/* upgrades.js - 20 stackable upgrades. Plain script: defines window.UPGRADES.
 * Each: {id, name, emoji, desc, apply(stats, game)}. apply mutates stats only
 * (plus optional healing via game.player). All values are capped.
 */
(function () {
  'use strict';

  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  // add delta to stats[k], clamped to [lo, hi]
  function add(s, k, delta, lo, hi) {
    s[k] = Math.min(hi, Math.max(lo, num(s[k], 0) + delta));
  }
  // multiply stats[k] by f, clamped to [lo, hi]
  function mul(s, k, f, lo, hi) {
    s[k] = Math.min(hi, Math.max(lo, num(s[k], 0) * f));
  }
  function heal(game, amount, stats) {
    if (game && game.player && typeof game.player.hp === 'number') {
      game.player.hp = Math.min(stats.maxHp, game.player.hp + amount);
    }
  }

  window.UPGRADES = [
    { id: 'heavy_rounds', name: 'Heavy Rounds', emoji: '🔫', tier: 'common',
      desc: '+20% damage, +10% bullet size',
      apply: function (s) { mul(s, 'damage', 1.2, 1, 1000); mul(s, 'bulletSize', 1.1, 0.5, 3); } },

    { id: 'rapid_fire', name: 'Rapid Fire', emoji: '⚡', tier: 'common',
      desc: '+25% fire rate',
      apply: function (s) { mul(s, 'fireRate', 1.25, 0.5, 20); } },

    { id: 'multishot', name: 'Multishot', emoji: '🔱', tier: 'mythic',
      desc: '+1 bullet per volley (wider spread)',
      apply: function (s) { add(s, 'multishot', 1, 1, 9); add(s, 'spreadDeg', 2, 0, 30); } },

    { id: 'piercing', name: 'Piercing Rounds', emoji: '🏹', tier: 'rare',
      desc: 'Bullets pierce +1 target (chests & dragon segments)',
      apply: function (s) { add(s, 'pierce', 1, 0, 8); } },

    { id: 'deadeye', name: 'Deadeye', emoji: '🎯', tier: 'rare',
      desc: '+8% crit chance, +0.25x crit damage',
      apply: function (s) { add(s, 'critChance', 0.08, 0, 0.85); add(s, 'critMult', 0.25, 1.5, 6); } },

    { id: 'explosive', name: 'Explosive Tips', emoji: '💥', tier: 'rare',
      desc: 'Bullets explode: +35px blast radius',
      apply: function (s) { add(s, 'explosiveRadius', 35, 0, 180); } },

    { id: 'incendiary', name: 'Incendiary', emoji: '🔥', tier: 'common',
      desc: '+5 burn damage per second on hit',
      apply: function (s) { add(s, 'burnDps', 5, 0, 60); } },

    { id: 'chain_lightning', name: 'Chain Lightning', emoji: '🌩️', tier: 'mythic',
      desc: 'Hits arc to +1 nearby segment',
      apply: function (s) { add(s, 'chainLightning', 1, 0, 6); } },

    { id: 'orbitals', name: 'Orbiting Blades', emoji: '🌀', tier: 'rare',
      desc: '+1 blade circles you, shredding the dragon',
      apply: function (s) { add(s, 'orbitals', 1, 0, 6); } },

    { id: 'executioner', name: 'Executioner', emoji: '☠️', tier: 'mythic',
      desc: 'Instantly kill segments below +4% max HP',
      apply: function (s) { add(s, 'executeThreshold', 0.04, 0, 0.3); } },

    { id: 'homing', name: 'Seeker Bullets', emoji: '🧲', tier: 'rare',
      desc: '+20% homing toward the dragon',
      apply: function (s) { add(s, 'homing', 0.2, 0, 1); } },

    { id: 'ricochet', name: 'Ricochet', emoji: '🎱', tier: 'common',
      desc: 'Bullets bounce +1 time off walls and targets',
      apply: function (s) { add(s, 'bounces', 1, 0, 5); } },

    { id: 'frost', name: 'Frost Shells', emoji: '❄️', tier: 'common',
      desc: '+8% dragon slow, +15 knockback',
      apply: function (s) { add(s, 'slowPct', 0.08, 0, 0.5); add(s, 'knockback', 15, 0, 150); } },

    { id: 'dragon_slayer', name: 'Dragon Slayer', emoji: '🐉', tier: 'rare',
      desc: '+20% damage to dragon segments',
      apply: function (s) { add(s, 'dragonDamageMult', 0.2, 1, 5); } },

    { id: 'chest_breaker', name: 'Chest Breaker', emoji: '📦', tier: 'common',
      desc: '+40% damage to chests',
      apply: function (s) { add(s, 'chestDamageMult', 0.4, 1, 6); } },

    { id: 'lifeblood', name: 'Lifeblood', emoji: '❤️', tier: 'common',
      desc: '+15 max HP (healed), +0.25 HP/s regen, +0.5% lifesteal',
      apply: function (s, g) {
        add(s, 'maxHp', 15, 1, 500);
        add(s, 'regen', 0.25, 0, 5);
        add(s, 'lifestealPct', 0.005, 0, 0.08);
        heal(g, 15, s);
      } },

    { id: 'aegis', name: 'Aegis', emoji: '🛡️', tier: 'common',
      desc: '+6% armor, +15 shield',
      apply: function (s) { add(s, 'armor', 0.06, 0, 0.7); add(s, 'shieldMax', 15, 0, 150); } },

    { id: 'fleet_foot', name: 'Fleet Foot', emoji: '👟', tier: 'common',
      desc: '+10% move speed, +4% dodge',
      apply: function (s) { mul(s, 'moveSpeed', 1.1, 50, 400); add(s, 'dodge', 0.04, 0, 0.5); } },

    { id: 'second_wind', name: 'Second Wind', emoji: '👼', tier: 'mythic',
      desc: '+1 revive charge (return at half HP)',
      apply: function (s) { add(s, 'reviveCharges', 1, 0, 3); } },

    { id: 'backfire', name: 'Backfire', emoji: '🔙', tier: 'common',
      desc: '+1 rear-firing shot, +8% bullet speed',
      apply: function (s) { add(s, 'rearShots', 1, 0, 4); mul(s, 'bulletSpeed', 1.08, 100, 1200); } }
  ];

  window.ASCENSION_TIERS = {
    1: { minLvl: 15, name: 'AWAKENED SLAYER', badge: '🔥 TIER I · LVL 15+' },
    2: { minLvl: 30, name: 'ASCENDED WARLORD', badge: '👑 TIER II · LVL 30+' },
    3: { minLvl: 45, name: 'ASTRAL CHAMPION', badge: '🌟 TIER III · LVL 45+' },
    4: { minLvl: 60, name: 'COSMIC SINGULARITY', badge: '🕳️ TIER IV · LVL 60+' },
    5: { minLvl: 75, name: 'REALITY BREAKER', badge: '🔮 TIER V · LVL 75+' },
    6: { minLvl: 90, name: 'TRANSCENDENT DRAGON GOD', badge: '🐉 TIER VI · LVL 90+' },
  };

  function asc(g) { return (g && g.asc) || {}; }
  function mkAsc(id, name, emoji, ascTier, desc, fn) {
    return {
      id: id, name: name, emoji: emoji, tier: 'asc' + ascTier, ascTier: ascTier,
      minLvl: ascTier * 15, desc: desc,
      apply: function (s, g) {
        var a = asc(g);
        if (g && g.asc) g.asc.tier = Math.max(g.asc.tier || 0, ascTier);
        fn(s, a, g);
      }
    };
  }

  window.ASCENSION_UPGRADES = [
    // ---- TIER I: LEVEL 15+ (Awakened Slayer) ----
    mkAsc('asc_overclock', 'Overclocked Core', '🔥', 1, '2.5× total weapon damage (breaks 5,000 cap)', function (s, a) { a.mult = (a.mult || 1) * 2.5; }),
    mkAsc('asc_wyrmbane', 'Wyrm-Bane Rounds', '🩸', 1, '+1.5% segment Max HP true damage per hit', function (s, a) { a.pctHp = Math.min(0.12, (a.pctHp || 0) + 0.015); }),
    mkAsc('asc_storm_conduit', 'Storm Conduit', '⚡', 1, 'Chain lightning hits ALL segments in 180px @100%', function (s, a) { a.stormConduit = 1; add(s, 'chainLightning', 1, 0, 12); }),
    mkAsc('asc_exec_proto', 'Execution Protocol', '🎯', 1, 'Instantly shatters segments below 25% HP', function (s, a) { a.execCap = Math.max(a.execCap || 0, 0.25); }),
    mkAsc('asc_reflect', 'Kinetic Reflection', '🛡️', 1, 'Dash through fireballs to reflect them (10× dmg)', function (s, a) { a.reflect = 1; }),
    mkAsc('asc_thermal', 'Thermal Detonator', '🔥', 1, 'Every 5th hit on a scale triggers 4× magma blast', function (s, a) { a.thermal = 1; }),
    mkAsc('asc_phantom_blades', 'Twin Phantom Blades', '⚔️', 1, '+2 wide spectral blades slicing for 3× dmg', function (s, a) { a.phantomBlades = Math.min(8, (a.phantomBlades || 0) + 2); }),
    mkAsc('asc_afterburner', 'Afterburner Boots', '💨', 1, 'Moving at top speed grants +100% Momentum Damage', function (s, a) { a.afterburner = (a.afterburner || 0) + 1; mul(s, 'moveSpeed', 1.08, 60, 330); }),
    mkAsc('asc_permafrost', 'Permafrost Shatter', '🧊', 1, 'Slowed dragon segments take 2.2× brittle crit dmg', function (s, a) { a.permafrost = 1; add(s, 'slowPct', 0.1, 0, 0.5); }),
    mkAsc('asc_resonance', 'Relic Resonance', '💎', 1, '+12% multiplicative damage per owned upgrade', function (s, a) { a.resonance = (a.resonance || 0) + 0.12; }),

    // ---- TIER II: LEVEL 30+ (Ascended Warlord) ----
    mkAsc('asc_sovereign', 'Sovereign Multiplier', '👑', 2, '4× Ascension Damage + golden warlord aura', function (s, a) { a.mult = (a.mult || 1) * 4; }),
    mkAsc('asc_meteor', 'Meteor Volley', '☄️', 2, 'Every 8 shots drops a sky-meteor on dragon (15× dmg)', function (s, a) { a.meteor = 1; }),
    mkAsc('asc_arsenal', 'Floating Arsenal', '⚔️', 2, '+2 floating cannons auto-fire beside your stickman', function (s, a) { a.cannons = Math.min(4, (a.cannons || 0) + 2); }),
    mkAsc('asc_hypercrit', 'Hyper-Crit Engine', '⚡', 2, '+35% crit; >100% crit triggers 4× Super-Crits!', function (s, a) { a.hyperCrit = 1; a.bonusCrit = (a.bonusCrit || 0) + 0.35; }),
    mkAsc('asc_tectonic', 'Tectonic Stomp', '🌋', 2, 'Landing from a jump unleashes 8% max-HP shockwave', function (s, a) { a.tectonic = 1; }),
    mkAsc('asc_crimson_ovl', 'Crimson Overload', '🧛', 2, 'Over-healing stacks +3% damage boost per second', function (s, a) { a.crimsonOvl = 1; add(s, 'lifestealPct', 0.04, 0, 1); }),
    mkAsc('asc_rail_ovd', 'Railgun Overdrive', '🌀', 2, 'Piercing shots gain +45% damage per scale pierced', function (s, a) { a.railOvd = (a.railOvd || 0) + 0.45; add(s, 'pierce', 2, 0, 25); }),
    mkAsc('asc_fire_absorb', 'Dragonfire Absorber', '🔥', 2, 'Near lava hazards supercharges gun for 3× burn DPS', function (s, a) { a.fireAbsorb = 1; add(s, 'burnDps', 15, 0, 400); }),
    mkAsc('asc_weakpoint', 'Weakpoint Scanner', '🎯', 2, 'Marks a golden dragon scale for 6× damage (jumps)', function (s, a) { a.weakpoint = 1; }),
    mkAsc('asc_aegis_nova', 'Aegis Nova', '🛡️', 2, 'Shield break blasts 12% of dragon remaining HP', function (s, a) { a.aegisNova = 1; add(s, 'shieldMax', 45, 0, 600); }),

    // ---- TIER III: LEVEL 45+ (Astral Champion) ----
    mkAsc('asc_starforge', 'Starforge Multiplier', '🌟', 3, '8× Ascension Damage + starlight crit shockwaves', function (s, a) { a.mult = (a.mult || 1) * 8; a.starCrit = 1; }),
    mkAsc('asc_gravity', 'Gravity Well Shot', '🌌', 3, 'Every 6th shot pulls a void pulse hitting 3×', function (s, a) { a.gravity = 1; }),
    mkAsc('asc_ion_rail', 'Orbital Ion Rail', '⚡', 3, 'Auto sky-laser strikes dragon head every 4s', function (s, a) { a.ionRail = 1; }),
    mkAsc('asc_supernova', 'Supernova Burn', '🔥', 3, 'Burn spreads to neighbors & doubles DPS/sec', function (s, a) { a.supernova = 1; add(s, 'burnDps', 25, 0, 400); }),
    mkAsc('asc_echo', 'Astral Echo', '🪞', 3, 'Starlight twin behind you mirrors shots @75%', function (s, a) { a.echo = 1; }),
    mkAsc('asc_comet_dash', 'Comet Dash', '☄️', 3, 'Dashing leaves a blazing rift melting dragon scales', function (s, a) { a.cometDash = 1; }),
    mkAsc('asc_swarm', 'Lock-On Swarm', '🎯', 3, 'Auto-fires 3 lock-on star seekers/sec at dragon', function (s, a) { a.swarm = 1; }),
    mkAsc('asc_chrono_strike', 'Chrono-Strike', '⏳', 3, 'S+ Style Rank slows dragon 15% & +50% fire rate', function (s, a) { a.chronoStrike = 1; }),
    mkAsc('asc_vault_mastery', 'Vault Mastery', '💎', 3, 'Every chest opened adds +25% multiplicative dmg', function (s, a) { a.vaultMastery = (a.vaultMastery || 0) + 0.25; }),
    mkAsc('asc_fortress', 'Astral Fortress', '🛡️', 3, '+35% damage reduction & 2× shield recharge', function (s, a) { a.fortress = 1; add(s, 'shieldMax', 60, 0, 600); }),

    // ---- TIER IV: LEVEL 60+ (Cosmic Singularity) ----
    mkAsc('asc_singularity', 'Singularity Core', '🕳️', 4, '16× Ascension Damage + miniature void bursts', function (s, a) { a.mult = (a.mult || 1) * 16; a.voidBurst = 1; }),
    mkAsc('asc_horizon', 'Event Horizon', '🌌', 4, 'Dragon scales within 220px lose 2.5% Max HP/sec', function (s, a) { a.horizon = Math.min(0.12, (a.horizon || 0) + 0.025); }),
    mkAsc('asc_pulsar', 'Pulsar Beam', '⚡', 4, 'Every 3s fires instant piercing cosmic laser (0 lag)', function (s, a) { a.pulsar = 1; }),
    mkAsc('asc_extinction', 'Chain Extinction', '💥', 4, 'Killing a scale blasts 2 neighbors for 50% Max HP', function (s, a) { a.extinction = 1; }),
    mkAsc('asc_quasar', 'Quasar Crits', '🌠', 4, 'Super-Crits upgrade into 10× Mega-Crits!', function (s, a) { a.quasar = 1; a.hyperCrit = 1; a.bonusCrit = (a.bonusCrit || 0) + 0.25; }),
    mkAsc('asc_void_phase', 'Void Phase', '🛡️', 4, '3rd jump grants 1.5s phase-invul + 2× air dmg', function (s, a) { a.voidPhase = 1; }),
    mkAsc('asc_antimatter', 'Antimatter Shells', '🔥', 4, 'Explosions deal 2× true splash & erase fireballs', function (s, a) { a.antimatter = 1; add(s, 'explosiveRadius', 45, 0, 240); }),
    mkAsc('asc_binary_stars', 'Binary Stars', '⚔️', 4, '2 miniature suns orbit you, scorching everything', function (s, a) { a.binaryStars = 1; }),
    mkAsc('asc_quantum_pierce', 'Quantum Pierce', '🎯', 4, 'Bullets wrap around once to hit again @2× dmg', function (s, a) { a.quantumPierce = 1; }),
    mkAsc('asc_endless', 'Endless Scaling', '👑', 4, 'Total DPS multiplies ×1.15 on every level cleared', function (s, a) { a.endless = (a.endless || 0) + 0.15; }),

    // ---- TIER V: LEVEL 75+ (Reality Breaker) ----
    mkAsc('asc_reality', 'Reality Rift', '🔮', 5, '35× Ascension Damage + prismatic reality arcs', function (s, a) { a.mult = (a.mult || 1) * 35; }),
    mkAsc('asc_l_singularity', 'Lightning Singularity', '⚡', 5, 'Hits link head-to-tail across ALL living scales', function (s, a) { a.lSingularity = 1; }),
    mkAsc('asc_time_fracture', 'Time Fracture', '⏳', 5, 'Every 10s freezes enemy fireballs 2s + 3× dmg', function (s, a) { a.timeFracture = 1; }),
    mkAsc('asc_dim_collapse', 'Dimensional Collapse', '🌋', 5, 'Boss phase transitions strip 15% dragon Max HP', function (s, a) { a.dimCollapse = 1; }),
    mkAsc('asc_mirror_legion', 'Mirror Legion', '🪞', 5, '2 prismatic clones fire synchronized beams', function (s, a) { a.mirrorLegion = 1; }),
    mkAsc('asc_cataclysm', 'Cataclysmic Execute', '💥', 5, 'Shatters <40% HP & ripples 20% excess to head', function (s, a) { a.execCap = Math.max(a.execCap || 0, 0.4); a.cataclysm = 1; }),
    mkAsc('asc_inf_ignite', 'Infinite Ignition', '🔥', 5, 'Burns never expire & compound +10% every sec', function (s, a) { a.infIgnite = 1; add(s, 'burnDps', 35, 0, 400); }),
    mkAsc('asc_anchor', 'Immortal Anchor', '🛡️', 5, '+1 revive; refreshes every 5 levels + 4s invul', function (s, a) { a.anchor = 1; add(s, 'reviveCharges', 1, 0, 6); }),
    mkAsc('asc_omniscient', 'Omniscient Targeting', '🎯', 5, 'Every volley also strikes head + 2 scales at once', function (s, a) { a.omniscient = 1; }),
    mkAsc('asc_mythic_ovd', 'Mythic Overdrive', '💎', 5, 'Permanently doubles all owned Mythic relics!', function (s, a, g) {
      a.mythicOvd = 1;
      if (g && g.picks) {
        for (var i = 0; i < window.UPGRADES.length; i++) {
          var u = window.UPGRADES[i];
          if (u.tier === 'mythic' && g.picks[u.id] > 0) u.apply(s, g);
        }
      }
    }),

    // ---- TIER VI: LEVEL 90+ (Transcendent Dragon God) ----
    mkAsc('asc_dragon_god', 'Dragon-God Ascension', '🐉', 6, '100× Ascension Damage + divine golden wings', function (s, a) { a.mult = (a.mult || 1) * 100; }),
    mkAsc('asc_apocalypse', 'Apocalypse Rain', '☄️', 6, 'Continuous golden starfalls strike dragon on move', function (s, a) { a.apocalypse = 1; }),
    mkAsc('asc_world_ender', 'World-Ender Beam', '⚡', 6, 'Channels piercing divine sunbeam while firing!', function (s, a) { a.worldEnder = 1; }),
    mkAsc('asc_annihilation', 'Cosmic Annihilation', '🌌', 6, 'Every 15 hits deals 8% of dragon remaining HP!', function (s, a) { a.annihilation = 1; }),
    mkAsc('asc_god_flow', 'Sovereign Flow', '👑', 6, 'Unlocks GOD Rank (+35% spd, +50% RoF, 2× dmg)', function (s, a) { a.godFlow = 1; }),
    mkAsc('asc_primordial', 'Primordial Flame', '🔥', 6, 'Turns dragon fireballs into friendly homing blasts', function (s, a) { a.primordial = 1; }),
    mkAsc('asc_pantheon', 'Pantheon Blades', '⚔️', 6, '6 divine swords intercept fireballs & cleave boss', function (s, a) { a.pantheon = 1; }),
    mkAsc('asc_eternal_dom', 'Eternal Dominion', '⏳', 6, 'All Anomalies last 2× longer & deal 3× damage', function (s, a) { a.eternalDom = 1; }),
    mkAsc('asc_divinity', 'Divinity Shield', '🛡️', 6, '100% shield in 2s + blocked hits fire 5× beam', function (s, a) { a.divinity = 1; add(s, 'shieldMax', 120, 0, 600); }),
    mkAsc('asc_infinity', 'Infinity Spiral', '♾️', 6, '+50% multiplicative damage per level cleared 90+', function (s, a) { a.infinity = (a.infinity || 0) + 0.5; })
  ];

  // ============================================================
  // 10 BEYOND-ASCENSION FORBIDDEN RELICS (Secret Northern Island Wizard Chest #2)
  // ============================================================
  function mkForb(id, name, emoji, desc, applyFn) {
    return { id: id, name: name, emoji: emoji, tier: 'forbidden', desc: desc, apply: applyFn };
  }
  window.FORBIDDEN_RELICS = [
    mkForb('forb_chronos_eraser', 'Chronos Eraser', '⏳', 'Freezes all shifting bridges solid, halts Magma Floods & rewinds death 1×/level', function (s, a, g) {
      a.forbChronos = 1; a.chronosRewind = 1; a.mult = (a.mult || 1) * 2.5;
      if (g && g.fx) { g.fx.floodT = 0; g.fx.floodWarn = 0; g.fx.floodDone = true; }
      if (g && g.M && g.M.bridges) for (var i = 0; i < g.M.bridges.length; i++) { var b = g.M.bridges[i]; b.open = false; b.state = 'up'; b.shift = 0; b.warnFrac = 0; }
    }),
    mkForb('forb_bloodline_pact', 'Bloodline Pact', '🐉', 'Summons a permanent 12-segment Friendly Mini-Wyrm that fights & fetches loot!', function (s, a, g) {
      a.forbMiniWyrm = 1; a.mult = (a.mult || 1) * 2.5;
      if (g) g.dragonTamer = (g.dragonTamer || 0) + 1;
    }),
    mkForb('forb_pocket_rift', 'Pocket Rift Gun', '🕳️', 'Every 5th shot opens A↔B portals that reflect enemy fireballs @15× & teleport you!', function (s, a) {
      a.forbPocketRift = 1; a.mult = (a.mult || 1) * 2.5;
    }),
    mkForb('forb_mirror_army', 'Mirror Army (4× Squad)', '🪞', '4 permanent holographic stickmen march in diamond formation firing synced volleys!', function (s, a) {
      a.forbMirrorArmy = 1; a.mult = (a.mult || 1) * 2.5;
    }),
    mkForb('forb_reality_sever', 'Reality Sever', '⚡', 'Every 20 hits severs the dragon’s back half & rains 3 free chests!', function (s, a) {
      a.forbRealitySever = 1; a.mult = (a.mult || 1) * 3;
    }),
    mkForb('forb_gravity_crown', 'Gravity Crown', '🌌', 'Magnetizes all keys, potions & loot while orbiting away enemy fireballs!', function (s, a) {
      a.forbGravityCrown = 1; a.mult = (a.mult || 1) * 2.5; add(s, 'shieldMax', 60, 0, 600);
    }),
    mkForb('forb_fate_dice', 'Fate-Breaker Dice', '🎲', '3-choice chests everywhere & claim BOTH top upgrades from every chest/vault!', function (s, a) {
      a.forbFateDice = 1; a.mult = (a.mult || 1) * 2.5;
    }),
    mkForb('forb_world_soul', 'World-Soul Overdrive', '🔥', 'Continuous Aimed Orbital Sun-Beam that melts Metal Vaults & scales with Level²!', function (s, a) {
      a.forbWorldSoul = 1; a.mult = (a.mult || 1) * 3;
    }),
    mkForb('forb_permanent_wings', 'Permanent Wings', '🪽', 'Permanent free-flight off the lava grid — cross chasms & visit North Island anytime!', function (s, a) {
      a.forbWings = 1; a.mult = (a.mult || 1) * 2.5; add(s, 'moveSpeed', 30, 0, 320);
    }),
    mkForb('forb_boss_swap_crown', 'Boss-Swap Crown', '👑', 'Press [E] every 25s for On-Demand Golden Dragon Morph (8s flight + mega-fire)!', function (s, a, g) {
      a.forbBossMorph = 1; a.bossMorphCd = 0; a.mult = (a.mult || 1) * 3;
      if (g) g.dragonTamer = (g.dragonTamer || 0) + 2;
    })
  ];
})();
