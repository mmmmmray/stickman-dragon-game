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
})();
