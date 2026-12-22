/* Dragon Run — Dragon motion/flight, combat, bullets, player movement & ascension. */
'use strict';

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
  if (G.darkSide && G.darkSide.active) {
    const nbrs = M.adj[D.at] || [];
    const cand = nbrs.filter((n) => n !== D.from);
    const pick = (cand.length ? cand : nbrs)[(Math.random() * (cand.length ? cand.length : nbrs.length)) | 0];
    if (pick === undefined) return false;
    const nx = nodeX(M, pick) - D.x, ny = nodeY(M, pick) - D.y;
    const dir = { x: Math.sign(nx) * (Math.abs(nx) > 0 ? 1 : 0), y: Math.sign(ny) * (Math.abs(ny) > 0 ? 1 : 0) };
    if (dir.x !== D.dir.x || dir.y !== D.dir.y) D.trail.push({ x: D.x, y: D.y, z: 0, s: D.sHead });
    D.dir = dir; D.from = D.at; D.to = pick; D.at = -1;
    return true;
  }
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
  const inDark = !!(G.darkSide && G.darkSide.active);
  if (inDark) {
    // Dragon cannot see, chase, dive, teleport, or shoot while player is in the Dark Side
    F.mode = 'ground'; D.chargeT = 0; G.farTimer = 0;
    F.wingOpen = lerp(F.wingOpen, 0.35, Math.min(1, dt * 4));
    advanceDragon(D, sp * dt * 0.55);
  } else if (F.mode === 'ride_fly') {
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
    if (!f.trail) f.trail = [];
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
  // High-ground aerial bonus (+10% per sky layer) + Relic Set-Bonus Synergies
  if (G.player && (G.player.skyLayer || 0) > 0) amt *= (1 + G.player.skyLayer * 0.10);
  if (G.stats) {
    if (G.stats.slowPct > 0 && G.stats.chainLightning > 0) amt *= 1.25; // Shatterstorm
    if (G.stats.burnDps > 0 && G.stats.explosiveRadius > 0) amt *= 1.25; // Inferno Core
    if (G.stats.homing > 0 && G.stats.multishot >= 3) amt *= 1.20; // Swarm Lock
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
  // Boss Part-Break Rewards: every 10th broken segment severs a milestone part & drops a bonus pickup!
  if (G.kills > 0 && G.kills % 10 === 0 && D.aliveCount > 0) {
    const parts = ['WING CLAW', 'HORN CREST', 'TAIL SPIKE', 'HEART SCALE'];
    const part = parts[(Math.floor(G.kills / 10) - 1) % parts.length];
    D.slowT = Math.max(D.slowT || 0, 2.5);
    G.score += 350;
    spawnPickup(sg.x, sg.y, TACTICAL_IDS[(Math.random() * TACTICAL_IDS.length) | 0], true);
    banner(`💥 PART BREAK — ${part} SHATTERED! (+350 · DRAGON SLOWED)`, 2.2);
    addRing(sg.x, sg.y, 10, 110, 0.45, '255,220,90');
  }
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
    if (G.pet && G.pet.discovered && !G.pet.sacrificed) {
      G.pet.sacrificed = true; P.hp = Math.max(15, Math.round(st.maxHp * 0.22)); P.invul = 2.4;
      addText(P.x, P.y - 44, '💔 PET LAST STAND!', '#f9a8d4', 20);
      banner('💔 Your pet leaped in front of the fatal blow! "Keep running... don\'t look back!"', 3.4);
      addRing(P.x, P.y, 8, 130, 0.55, '249,168,212'); sfx('revive');
    } else if (asc && asc.chronosRewind > 0) {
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
  const check = (list, ok) => { for (const o of list) { if (!ok(o) || (exclude && exclude.includes(o))) continue; const d = hyp(o.x - x, o.y - y) - (o.r || 18); if (d < bd) { bd = d; best = o; } } };
  if (G.darkSide && G.darkSide.active) {
    check(G.darkSide.animals || [], (a) => a.hp > 0);
    check(G.darkSide.stalkers || [], () => true);
    return best;
  }
  check(G.dragon.segs, (s) => s.alive); check(G.minions, (m) => m.alive); check(G.chests, canDamageChest);
  if (G.chaosBosses && G.chaosBosses.length) check(G.chaosBosses, (b) => b.hp > 0);
  return best;
}
function pickAutoTarget() {
  const P = G.player, st = G.stats; let best = null, bs = 1e9;
  const check = (list, ok, mult, bias) => { for (const o of list) { if (!ok(o)) continue; const d = hyp(o.x - P.x, o.y - P.y) - (o.r || 18); if (d > st.range) continue; const sc = d * mult - (typeof bias === 'function' ? bias(o) : bias); if (sc < bs) { bs = sc; best = o; } } };
  if (G.darkSide && G.darkSide.active) {
    check(G.darkSide.animals || [], (a) => a.hp > 0, 0.85, 16);
    check(G.darkSide.stalkers || [], () => true, 0.9, 10);
    return best;
  }
  check(G.dragon.segs, (s) => s.alive, 0.85, (s) => (s.i === G.dragon.leader ? 22 : 0));
  if (G.chaosBosses && G.chaosBosses.length) check(G.chaosBosses, (b) => b.hp > 0, 0.82, (b) => (b.isFinalBoss ? 30 : 14));
  check(G.minions, (m) => m.alive, 0.88, 8);
  check(G.chests, canDamageChest, 1, 0);
  return best;
}
function pickFirstPersonTarget() {
  const P = G.player, st = G.stats, fx = Math.cos(G.fp.yaw), fy = Math.sin(G.fp.yaw); let best = null, bs = 1e9;
  const consider = (o, prio) => {
    const dx = o.x - P.x, dy = o.y - P.y, dist = hyp(dx, dy); if (dist - (o.r || 18) > st.range || dist < 1) return;
    const dot = (dx * fx + dy * fy) / dist; if (dot < 0.52) return;
    const sc = dist * (1.35 - dot * 0.6) - prio; if (sc < bs) { bs = sc; best = o; }
  };
  if (G.darkSide && G.darkSide.active) {
    for (const a of (G.darkSide.animals || [])) if (a.hp > 0) consider(a, 20);
    return best;
  }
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
  if (G.darkSide && G.darkSide.active) return null;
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
  if (!Array.isArray(P.dashCd)) P.dashCd = [0, 0, 0];
  const dSlot = P.dashCd.findIndex((c) => c <= 0);
  if (dSlot < 0) return false;
  const [ix, iy] = inputVector();
  if (G.fp.active) { const dir = iy > 0.35 ? -1 : 1; P.dashDirX = Math.cos(G.fp.yaw) * dir; P.dashDirY = Math.sin(G.fp.yaw) * dir; }
  else { const l = hyp(ix, iy), fl = hyp(P.lastDirX, P.lastDirY) || 1; P.dashDirX = l > 0.15 ? ix / l : P.lastDirX / fl; P.dashDirY = l > 0.15 ? iy / l : P.lastDirY / fl; }
  if (fx && fx.grappleT > 0 && fx.riderT <= 0) {
    for (let dist = 280; dist >= 64; dist -= 12) {
      const tx = P.x + P.dashDirX * dist, ty = P.y + P.dashDirY * dist;
      if (circleWalkable(G.M, tx, ty, PR, false) && !obstacleBlocked(tx, ty, P.x, P.y, true)) {
        fx.grappleLine = { x1: P.x, y1: P.y, x2: tx, y2: ty, life: 0.36, max: 0.36 };
        P.afterimages.push({ x: P.x, y: P.y, life: 0.28, max: 0.28 }, { x: (P.x + tx) * 0.5, y: (P.y + ty) * 0.5, life: 0.24, max: 0.24 });
        P.x = tx; P.y = ty; P.dashInvul = 0.5; P.dashCd[dSlot] = 1.5; sfx('grapple');
        burst(P.x, P.y, 12, 18, ['#7cf4ff', '#fff', '#38b8ff'], 180, 0.4, 3, 120, true); addRing(P.x, P.y, 4, 46, 0.28, '125,245,255'); addText(P.x, P.y - 34, '🪝 GRAPPLE ZIP!', '#8cf5ff', 15); return true;
      }
    }
  }
  const wsDash = window.DRAGON_META ? (window.DRAGON_META.loadMeta().workshop.dash || 0) : 0;
  const cosTrail = activeCosmetic().trail || '#7cf4ff';
  P.dashT = DASH_DUR; P.dashInvul = DASH_INVUL; P.dashCd[dSlot] = JUMP_CD * (1 - 0.08 * wsDash); addCombo('dash', 15); addDashTrail(P.x, P.y, P.z || 0, cosTrail); sfx('dash');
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
  for (const k of ['invul', 'hurtT', 'muzzle', 'dashT', 'dashInvul', 'adrenalineT', 'furyT', 'poisonT', 'curseFuryT']) P[k] = Math.max(0, (P[k] || 0) - dt);
  if (Array.isArray(P.dashCd)) for (let i = 0; i < P.dashCd.length; i++) if (P.dashCd[i] > 0) P.dashCd[i] = Math.max(0, P.dashCd[i] - dt);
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
    const inDark = !!(G.darkSide && G.darkSide.active);
    const canShoot = (G.shootEnabled !== false) || inDark;
    if ((P.fireCd -= dt) <= 0 && hasTarget && canShoot) { fireVolley(ang); P.fireCd = 1 / (st.fireRate * frMult); } else if (P.fireCd < -0.2) P.fireCd = 0;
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

