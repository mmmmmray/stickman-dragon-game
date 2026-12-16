(() => {
'use strict';

const CHARS = { default: '🏃 Stickman', tank: '🛡️ Ironhide', tanky: '🛡️ Ironhide', speed: '⚡ Dash Runner', speedster: '⚡ Dash Runner', glass: '💥 Glass Cannon', dragonkin: '🐉 Dragon-Kin' };
const VCOLS = { ruby: '#ff425a', cobalt: '#49b6ff', emerald: '#45f59c' };
const IS_LOCAL = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
const IS_ONLINE = (location.protocol === 'http:' || location.protocol === 'https:') &&
  (!IS_LOCAL || location.port === '8787' || new URLSearchParams(location.search).get('online') === '1');
const KEYS = { name: 'dragon_run_player_name', sess: 'dragon_run_session_id', mail: 'dragon_run_waitlist_email' };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lerp = (a, b, t) => a + (b - a) * t;
const devBadge = (d) => d === 'mobile' ? '<span class="dev-pill mob">📱 Mobile</span>' : '<span class="dev-pill pc">💻 PC</span>';
const crownTag = (name) => (O.lobby && O.lobby.dailyCrown && name && O.lobby.dailyCrown.name.toLowerCase() === String(name).toLowerCase()) ? ' <span title="Today\'s Daily Challenge #1 Champion!">👑</span>' : '';
const fmtCd = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`; };

function detectDevice() {
  const ua = navigator.userAgent || '';
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen ? screen.width : innerWidth, screen ? screen.height : innerHeight) <= 900;
  return (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || ((navigator.maxTouchPoints || 0) > 0 && (coarse || small))) ? 'mobile' : 'pc';
}

function loadName() {
  try { const s = localStorage.getItem(KEYS.name); if (s && s.trim()) return s.trim().slice(0, 18); } catch (_) {}
  const g = 'Slayer' + (100 + ((Math.random() * 899) | 0));
  try { localStorage.setItem(KEYS.name, g); } catch (_) {}
  return g;
}
function saveName(v) {
  const c = String(v || '').replace(/[<>&"'`\r\n\t]/g, '').trim().slice(0, 18) || 'Slayer';
  try { localStorage.setItem(KEYS.name, c); } catch (_) {}
  return c;
}

const O = {
  online: IS_ONLINE, device: detectDevice(), name: loadName(), sessionId: '',
  status: IS_ONLINE ? 'connecting' : 'offline',
  lobby: { maxPlayers: 10, activeCount: IS_ONLINE ? 0 : 1, reservedCount: 0, waitlistCount: 0, spotsLeft: IS_ONLINE ? 10 : 9, emailConfigured: false, players: [], leaderboard: [] },
  waitlistEmail: '', waitlistPos: 0, invite: null, inviteMsg: '',
  ws: null, wsTimer: null, lbFilter: 'all', lbOpen: false,
  specOpen: false, specTargetId: '', specPlayer: null, specPrev: null, specCurr: null, specAt: 0, specRaf: 0, specPoll: null,
  rec: { active: false, source: null, recorder: null, chunks: [], startedAt: 0, timer: null, lastUrl: null, lastFile: '' },
};
try { O.sessionId = sessionStorage.getItem(KEYS.sess) || ''; O.waitlistEmail = localStorage.getItem(KEYS.mail) || ''; } catch (_) {}
window.__online = O;

const syncLock = () => { window.__onlineLocked = Boolean(O.status === 'full' || O.specOpen || O.lbOpen); };
const toast = (msg, dur = 3200) => {
  const el = $('online-toast'); if (!el) return;
  el.textContent = msg; el.classList.add('on');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), dur);
};

async function api(path, method = 'GET', body = null) {
  const opts = { method, headers: body !== null ? { 'Content-Type': 'application/json' } : {} };
  if (body !== null) opts.body = JSON.stringify(body);
  const r = await fetch(path, opts);
  return { status: r.status, ok: r.ok, data: await r.json().catch(() => ({})) };
}

function renderOnlineBar() {
  const pill = $('online-slot-pill'), devEl = $('online-dev-badge'), nInp = $('player-name-input'), lBtn = $('leave-seat-btn'), wc = $('watch-live-count');
  if (devEl) devEl.innerHTML = devBadge(O.device);
  if (nInp && document.activeElement !== nInp) nInp.value = O.name;
  const { activeCount: act = 0, maxPlayers: max = 10, waitlistCount: wl = 0 } = O.lobby;
  if (pill) {
    pill.innerHTML = !O.online ? '<span class="dot"></span> Local Mode'
      : O.status === 'active' ? `<span class="dot live"></span> ${act}/${max} Playing${wl ? ` · ${wl} waiting` : ''}`
      : `<span class="dot full"></span> ${act}/${max} Full · ${wl} waiting`;
  }
  if (wc) wc.textContent = String(act);
  if (lBtn) lBtn.style.display = (O.online && O.status === 'active') ? 'inline-flex' : 'none';
  renderInviteBar();
  if (O.status === 'full') renderWaitlistGate();
  if (O.lbOpen) renderLeaderboard();
  if (O.specOpen) renderSpecBar();
}

function renderInviteBar() {
  const bar = $('invite-ready-bar'); if (!bar) return;
  if (!O.invite || O.status === 'active') return bar.classList.remove('on');
  const rem = O.invite.expiresAt - Date.now();
  if (rem <= 0) { O.invite = null; return bar.classList.remove('on'); }
  bar.classList.add('on');
  const cd = $('invite-countdown'); if (cd) cd.textContent = fmtCd(rem);
}

function renderWaitlistGate() {
  const gate = $('waitlist-gate'); if (!gate) return;
  gate.classList.toggle('on', O.status === 'full');
  if (O.status !== 'full') return;
  const { activeCount: act = 0, maxPlayers: max = 10, reservedCount: res = 0, waitlistCount: wl = 0 } = O.lobby;
  const sub = $('gate-sub'); if (sub) sub.innerHTML = `<b>${act}/${max}</b> players active${res ? ` · <b>${res}</b> holding 5-min invite` : ''} · <b>${wl}</b> in waitlist`;
  const note = $('gate-invite-note');
  if (note) { note.textContent = O.inviteMsg; note.style.display = O.inviteMsg ? 'block' : 'none'; }
  const box = $('waitlist-status');
  if (box) {
    if (O.invite && O.invite.expiresAt > Date.now()) {
      box.className = 'wl-status ready';
      box.innerHTML = `🎉 <b>Your spot is ready!</b> Claim within <b>${fmtCd(O.invite.expiresAt - Date.now())}</b>! <button class="wl-claim-inline" id="wl-claim-inline-btn">▶ ENTER GAME NOW</button>`;
      $('wl-claim-inline-btn')?.addEventListener('click', claimInvite);
    } else if (O.waitlistPos > 0) {
      box.className = 'wl-status queued';
      box.innerHTML = `✅ <b>Waitlist Position #${O.waitlistPos}</b> — ${O.lobby.emailConfigured ? `We'll email <b>${esc(O.waitlistEmail)}</b> a 5-minute link when a seat opens!` : `Spot queued for <b>${esc(O.waitlistEmail)}</b> — keep watching live!`}`;
    } else { box.textContent = ''; box.className = 'wl-status'; }
  }
  const ei = $('waitlist-email'), ni = $('waitlist-name');
  if (ei && !ei.value && O.waitlistEmail) ei.value = O.waitlistEmail;
  if (ni && !ni.value && O.name) ni.value = O.name;
  const grid = $('gate-live-grid');
  if (!grid) return;
  const pls = O.lobby.players || [];
  grid.innerHTML = !pls.length ? '<div class="live-empty">No players are in the arena right now.</div>' : pls.map((p) => {
    const hp = Math.max(0, Math.min(100, Math.round(((p.hp || 0) / Math.max(1, p.maxHp || 100)) * 100)));
    const dp = Math.max(0, Math.min(100, Math.round(((p.dragonHp || 0) / Math.max(1, p.dragonMax || 1)) * 100)));
    const st = p.state === 'playing' ? (p.anomaly ? `⚡ ${esc(p.anomaly)}` : '⚔️ Fighting') : (p.state === 'upgrade' ? '🧰 Relic Pick' : '🔥 Lobby');
    return `<div class="live-card ${O.sessionId && p.id === O.sessionId ? 'me' : ''}"><div class="lc-top"><span class="lc-name">${esc(p.name)}${crownTag(p.name)}</span>${devBadge(p.device)}</div><div class="lc-meta"><span>${CHARS[p.charId] || CHARS.default}</span><span>Lvl <b>${p.level || 1}</b></span><span>Score <b>${(p.score || 0).toLocaleString()}</b></span></div><div class="lc-bars"><div class="lc-bar hp"><i style="width:${hp}%"></i><span>HP ${hp}%</span></div><div class="lc-bar drg"><i style="width:${dp}%"></i><span>🐉 ${dp}%</span></div></div><div class="lc-foot"><span class="lc-state">${st}</span><button class="lc-watch-btn" data-watch-id="${esc(p.id)}">👁 Watch Live</button></div></div>`;
  }).join('');
  grid.querySelectorAll('[data-watch-id]').forEach((b) => b.addEventListener('click', () => openSpectator(b.dataset.watchId)));
}

function openLeaderboard() {
  O.lbOpen = true; syncLock(); $('lb-overlay')?.classList.add('on'); renderLeaderboard();
  if (O.online) api('/api/leaderboard?device=' + encodeURIComponent(O.lbFilter)).then((r) => {
    if (r.ok && Array.isArray(r.data.leaderboard)) { if (O.lbFilter === 'all') O.lobby.leaderboard = r.data.leaderboard; if (r.data.dailyCrown !== undefined) O.lobby.dailyCrown = r.data.dailyCrown; renderLeaderboard(r.data.leaderboard); }
  }).catch(() => {});
}
function closeLeaderboard() { O.lbOpen = false; syncLock(); $('lb-overlay')?.classList.remove('on'); }
function renderLeaderboard(override) {
  const body = $('lb-body'); if (!body) return;
  document.querySelectorAll('.lb-tab').forEach((t) => t.classList.toggle('active', t.dataset.dev === O.lbFilter));
  let rows = override || O.lobby.leaderboard || [];
  if (!override && (O.lbFilter === 'pc' || O.lbFilter === 'mobile')) rows = rows.filter((r) => r.device === O.lbFilter);
  body.innerHTML = !rows.length
    ? `<tr><td colspan="6" class="lb-empty">No scores yet${O.lbFilter !== 'all' ? ` for ${O.lbFilter.toUpperCase()}` : ''}. Finish a run to claim #1!</td></tr>`
    : rows.slice(0, 25).map((r, i) => `<tr class="${r.name && O.name && r.name.toLowerCase() === O.name.toLowerCase() ? 'mine' : ''}"><td class="lb-rk">${i < 3 ? ['🥇', '🥈', '🥉'][i] : '#' + (i + 1)}</td><td class="lb-nm">${esc(r.name)}${crownTag(r.name)}${r.daily ? ' 📅' : ''}${r.diff === 'hard' ? ' 💀' : ''}</td><td>${devBadge(r.device)}</td><td class="lb-sc">${Math.round(r.score || 0).toLocaleString()}</td><td>Lvl ${r.level || 1}${r.victory ? ' 🏆' : ''}</td><td class="lb-hero">${CHARS[r.charId] || CHARS.default}</td></tr>`).join('');
}

async function submitScore(d) {
  if (!d || !Number.isFinite(d.score)) return;
  const entry = { sessionId: O.sessionId, name: O.name, score: Math.round(d.score), level: d.level || 1, charId: d.charId || 'default', device: O.device, diff: d.diff || 'normal', victory: Boolean(d.victory), daily: Boolean(d.daily) };
  const el = $(d.victory ? 'win-lb-rank' : 'over-lb-rank');
  if (!O.online) {
    O.lobby.leaderboard.push({ ...entry, id: 'l_' + Date.now() });
    O.lobby.leaderboard.sort((a, b) => b.score - a.score || b.level - a.level);
    if (el) el.textContent = `🏆 Score ${entry.score.toLocaleString()} saved locally (${O.device === 'mobile' ? '📱 Mobile' : '💻 PC'})`;
    return;
  }
  try {
    const r = await api('/api/leaderboard', 'POST', entry);
    if (r.ok && r.data.ok) {
      if (Array.isArray(r.data.leaderboard)) O.lobby.leaderboard = r.data.leaderboard;
      if (r.data.dailyCrown !== undefined) O.lobby.dailyCrown = r.data.dailyCrown;
      if (el) el.textContent = r.data.rank ? `🏆 Global Rank #${r.data.rank} (${O.device === 'mobile' ? '📱 Mobile' : '💻 PC'})!` : `🏆 Submitted ${entry.score.toLocaleString()}!`;
    }
  } catch (_) {}
}

function openSpectator(targetId) {
  O.specOpen = true; O.specTargetId = targetId || ''; O.specPrev = O.specCurr = null; O.specAt = performance.now();
  syncLock(); $('spec-overlay')?.classList.add('on');
  if (window.__game && window.__game.state === 'playing') $('pausebtn')?.click();
  selectTarget(O.specTargetId);
  if (O.specRaf) cancelAnimationFrame(O.specRaf);
  const loop = () => { if (!O.specOpen) return; drawSpecCanvas(); O.specRaf = requestAnimationFrame(loop); };
  O.specRaf = requestAnimationFrame(loop);
}
function closeSpectator() {
  if (O.rec.active && O.rec.source === 'spec') stopRec();
  O.specOpen = false; O.specTargetId = ''; syncLock(); $('spec-overlay')?.classList.remove('on');
  if (O.specRaf) { cancelAnimationFrame(O.specRaf); O.specRaf = 0; }
  if (O.specPoll) { clearInterval(O.specPoll); O.specPoll = null; }
  sendWs({ type: 'watch', targetId: '' }); renderOnlineBar();
}
function selectTarget(id) {
  const pls = O.lobby.players || [];
  const chosen = pls.find((p) => p.id === id) || pls[0] || null;
  O.specTargetId = chosen ? chosen.id : ''; O.specPlayer = chosen; O.specPrev = O.specCurr = null;
  sendWs({ type: 'watch', targetId: O.specTargetId }); renderSpecBar();
  if (O.online && O.specTargetId) {
    fetchSpec();
    clearInterval(O.specPoll);
    O.specPoll = setInterval(() => { if (O.specOpen && O.specTargetId && (!O.ws || O.ws.readyState !== 1 || performance.now() - O.specAt > 1500)) fetchSpec(); }, 1000);
  }
}
async function fetchSpec() {
  if (!O.specTargetId) return;
  try {
    const r = await api('/api/spectate?id=' + encodeURIComponent(O.specTargetId));
    if (r.ok && r.data.ok) { pushSpecFrame(r.data.player, r.data.frame); }
  } catch (_) {}
}
function pushSpecFrame(pl, fr) {
  if (pl) O.specPlayer = pl;
  if (fr) { O.specPrev = O.specCurr || fr; O.specCurr = fr; O.specAt = performance.now(); }
  renderSpecBar();
}
function renderSpecBar() {
  const p = O.specPlayer || (O.lobby.players || []).find((x) => x.id === O.specTargetId);
  const info = $('spec-info');
  if (info) {
    if (!p) info.innerHTML = '<span class="spec-live-dot">LIVE</span> <b>Waiting for players…</b>';
    else {
      const hp = Math.max(0, Math.min(100, Math.round(((p.hp || 0) / Math.max(1, p.maxHp || 100)) * 100)));
      const dp = Math.max(0, Math.min(100, Math.round(((p.dragonHp || 0) / Math.max(1, p.dragonMax || 1)) * 100)));
      info.innerHTML = `<span class="spec-live-dot">LIVE</span><b class="spec-pname">${esc(p.name)}</b>${devBadge(p.device)}<span class="spec-pill">${CHARS[p.charId] || CHARS.default}</span><span class="spec-pill">Lvl <b>${p.level || 1}</b></span><span class="spec-pill">Score <b>${(p.score || 0).toLocaleString()}</b></span><span class="spec-pill hp">❤️ ${hp}%</span><span class="spec-pill drg">🐉 ${dp}%</span>${p.anomaly ? `<span class="spec-pill anom">⚡ ${esc(p.anomaly)}</span>` : ''}`;
    }
  }
  const strip = $('spec-strip');
  if (strip) {
    const list = O.lobby.players || [];
    strip.innerHTML = !list.length ? `<span class="spec-strip-empty">0 / ${O.lobby.maxPlayers || 10} active players</span>`
      : list.map((pl, i) => `<button class="spec-tab ${pl.id === O.specTargetId ? 'active' : ''}" data-spec-id="${esc(pl.id)}"><span class="st-num">${i + 1}</span><span>${pl.device === 'mobile' ? '📱' : '💻'} ${esc(pl.name)}</span><span class="st-lvl">L${pl.level || 1}</span></button>`).join('');
    strip.querySelectorAll('[data-spec-id]').forEach((b) => b.addEventListener('click', () => selectTarget(b.dataset.specId)));
  }
}

function drawSpecCanvas() {
  const cv = $('spec-canvas'); if (!cv) return;
  const dpr = Math.min(2, devicePixelRatio || 1), r = cv.getBoundingClientRect();
  const w = Math.max(320, Math.round(r.width)), h = Math.max(220, Math.round(r.height));
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const c = cv.getContext('2d'), now = performance.now() * 0.001;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bg = c.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#5a1a08'); bg.addColorStop(0.55, '#2b0903'); bg.addColorStop(1, '#120301');
  c.fillStyle = bg; c.fillRect(0, 0, w, h);

  let curr = O.specCurr, prev = O.specPrev;
  if (!curr && window.__game?.getSpectateSnapshot && O.specTargetId === O.sessionId) { const sn = window.__game.getSpectateSnapshot(); if (sn) curr = prev = sn.frame; }
  if (!curr || !curr.m) {
    c.fillStyle = '#ffd996'; c.font = '800 18px system-ui,sans-serif'; c.textAlign = 'center';
    c.fillText(O.specPlayer ? `⏳ Connecting to ${O.specPlayer.name}'s live arena…` : '👀 Select a live player below to watch!', w * 0.5, h * 0.5);
    return;
  }
  const m = curr.m, cols = m.cols || 6, rows = m.rows || 4, margin = m.margin || 180, S = m.s || 240, T = m.tile || 60;
  const wW = margin * 2 + (cols - 1) * S + T, wH = margin * 2 + (rows - 1) * S + T;
  const sc = Math.min((w - 56) / wW, (h - 56) / wH), ox = (w - wW * sc) * 0.5, oy = (h - wH * sc) * 0.5;
  const sx = (x) => ox + x * sc, sy = (y) => oy + y * sc, t = Math.max(0, Math.min(1, (performance.now() - O.specAt) / 210));
  const roadW = Math.max(6, T * 1.04 * sc), npos = (id) => [margin + (id % cols) * S + T * 0.5, margin + Math.floor(id / cols) * S + T * 0.5];

  c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
  for (let id = 0; id < cols * rows; id++) {
    const [x1, y1] = npos(id);
    if (m.hE?.[id]) { const [x2, y2] = npos(id + 1); c.moveTo(sx(x1), sy(y1)); c.lineTo(sx(x2), sy(y2)); }
    if (m.vE?.[id]) { const [x2, y2] = npos(id + cols); c.moveTo(sx(x1), sy(y1)); c.lineTo(sx(x2), sy(y2)); }
  }
  c.strokeStyle = '#62483b'; c.lineWidth = roadW; c.stroke();
  c.strokeStyle = '#8b6a58'; c.lineWidth = Math.max(2, roadW - 4); c.stroke();

  if (m.br) for (const [bx, by, st] of m.br) if (st) {
    const bw = Math.max(6, T * 1.15 * sc);
    c.fillStyle = st === 2 ? '#290702' : 'rgba(255,175,42,0.85)'; c.fillRect(sx(bx) - bw * 0.2, sy(by) - bw * 0.2, bw * 1.4, bw * 1.4);
  }
  if (curr.k) for (const [kx, ky, col] of curr.k) { c.fillStyle = col || '#6bff95'; c.beginPath(); c.arc(sx(kx), sy(ky), Math.max(3.5, 6 * sc), 0, Math.PI * 2); c.fill(); }
  if (curr.c) {
    const cw = Math.max(7, 26 * sc);
    for (const [cx, cy, lk, kc] of curr.c) {
      c.fillStyle = lk ? (VCOLS[kc] || '#9ad0ff') : '#f6b932'; c.strokeStyle = lk ? '#fff' : '#52290a'; c.lineWidth = lk ? 2 : 1.3;
      c.fillRect(sx(cx) - cw * 0.5, sy(cy) - cw * 0.42, cw, cw * 0.84); c.strokeRect(sx(cx) - cw * 0.5, sy(cy) - cw * 0.42, cw, cw * 0.84);
    }
  }
  if (curr.mi) for (const [mx, my, imp] of curr.mi) { c.fillStyle = imp ? '#ffae38' : '#ff4626'; c.beginPath(); c.arc(sx(mx), sy(my), Math.max(4, 11 * sc), 0, Math.PI * 2); c.fill(); }
  if (curr.b) { c.fillStyle = '#fff59d'; for (const [bx, by] of curr.b) { c.beginPath(); c.arc(sx(bx), sy(by), Math.max(2, 4 * sc), 0, Math.PI * 2); c.fill(); } }
  if (curr.f) for (const [fx, fy] of curr.f) { c.fillStyle = '#ff6a18'; c.beginPath(); c.arc(sx(fx), sy(fy), Math.max(4, 9 * sc), 0, Math.PI * 2); c.fill(); }

  const d = curr.d, pd = prev?.d;
  if (d?.segs?.length) {
    for (let i = d.segs.length - 1; i >= 0; i--) {
      const sg = d.segs[i], ps = pd?.segs?.[i] || sg, rad = Math.max(4.5, (sg[3] || 18) * sc), head = sg[4] === 1;
      const dx = lerp(ps[0], sg[0], t), dy = lerp(ps[1], sg[1], t), dz = lerp(ps[2], sg[2], t), px = sx(dx), py = sy(dy) - dz * sc * 0.45;
      if (head && d.fly) {
        const fl = Math.sin(now * 14) * rad * 0.7; c.fillStyle = 'rgba(255,110,42,0.75)';
        c.beginPath(); c.moveTo(px, py); c.lineTo(px - rad * 2.2, py - rad * 0.8 + fl); c.lineTo(px - rad * 1.4, py + rad * 0.9);
        c.moveTo(px, py); c.lineTo(px + rad * 2.2, py - rad * 0.8 + fl); c.lineTo(px + rad * 1.4, py + rad * 0.9); c.fill();
      }
      c.fillStyle = head ? (d.fly ? '#ffdd44' : '#ff2e18') : (i % 2 === 0 ? '#e6421d' : '#ff7b2e');
      c.beginPath(); c.arc(px, py, rad, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#360904'; c.lineWidth = 1.4; c.stroke();
    }
  }
  const p = curr.p, pp = prev?.p || p;
  if (p) {
    const bx = sx(lerp(pp[0], p[0], t)), by = sy(lerp(pp[1], p[1], t)), py = by - lerp(pp[2], p[2], t) * sc * 0.55;
    const titan = p[8] === 1, pr = Math.max(6, (titan ? 18 : 11) * sc);
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(bx, by + 2, pr * 0.95, pr * 0.45, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = titan ? 'rgba(255,198,56,0.32)' : 'rgba(92,224,255,0.28)'; c.beginPath(); c.arc(bx, py, pr * 1.65, 0, Math.PI * 2); c.fill();
    c.strokeStyle = titan ? '#ffe066' : '#7ef2ff'; c.lineWidth = Math.max(2, 3 * sc);
    c.beginPath(); c.moveTo(bx, py - pr * 0.2); c.lineTo(bx, py + pr * 0.8); c.moveTo(bx - pr * 0.6, py + pr * 0.2); c.lineTo(bx + pr * 0.6, py + pr * 0.2); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(bx, py - pr * 0.65, Math.max(3.5, pr * 0.52), 0, Math.PI * 2); c.fill();
  }
}

// ---- Gameplay Screenplay Recorder (REC)
function updateRecBtns() {
  const sec = O.rec.active ? Math.floor((Date.now() - O.rec.startedAt) / 1000) : 0;
  const lbl = `⏹ ${Math.floor(sec / 60)}:${sec % 60 < 10 ? '0' : ''}${sec % 60}`;
  [['recbtn', 'game'], ['spec-recbtn', 'spec']].forEach(([id, src]) => {
    const b = $(id); if (!b) return;
    const on = O.rec.active && O.rec.source === src;
    b.classList.toggle('recording', on); b.textContent = on ? lbl : '⏺ REC';
  });
}
function startRec(source) {
  const cv = $(source === 'spec' ? 'spec-canvas' : 'game');
  if (!cv?.captureStream || typeof MediaRecorder === 'undefined') return toast('⚠️ Recording unsupported in this browser.');
  if (O.rec.active) stopRec();
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
  const rec = mime ? new MediaRecorder(cv.captureStream(30), { mimeType: mime }) : new MediaRecorder(cv.captureStream(30));
  Object.assign(O.rec, { chunks: [], source, recorder: rec, startedAt: Date.now(), active: true });
  rec.ondataavailable = (e) => { if (e.data?.size) O.rec.chunks.push(e.data); };
  rec.onstop = () => {
    const blob = new Blob(O.rec.chunks, { type: mime || 'video/webm' });
    if (O.rec.lastUrl) URL.revokeObjectURL(O.rec.lastUrl);
    O.rec.lastUrl = URL.createObjectURL(blob);
    const subj = String((source === 'spec' && O.specPlayer ? O.specPlayer.name : O.name) || 'player').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 14);
    const lvl = (source === 'spec' && O.specPlayer ? O.specPlayer.level : window.__game?.level) || 1;
    O.rec.lastFile = `dragon-run-${subj}-lvl${lvl}.${mime.includes('mp4') ? 'mp4' : 'webm'}`;
    const a = document.createElement('a'); a.href = O.rec.lastUrl; a.download = O.rec.lastFile; document.body.appendChild(a); a.click(); a.remove();
    toast(`🎬 Saved gameplay clip: ${O.rec.lastFile}`, 4000);
  };
  rec.start(500); O.rec.timer = setInterval(updateRecBtns, 500); updateRecBtns();
  toast('⏺ Recording gameplay… click again to stop & download!', 2600);
}
function stopRec() {
  if (!O.rec.active) return;
  O.rec.active = false; clearInterval(O.rec.timer); O.rec.timer = null;
  try { if (O.rec.recorder?.state !== 'inactive') O.rec.recorder.stop(); } catch (_) {}
  updateRecBtns();
}
const toggleRec = (src) => (O.rec.active && O.rec.source === src ? stopRec() : startRec(src));

// ---- WebSocket & Lobby Lifecycle
const sendWs = (o) => { if (O.ws?.readyState === 1) try { O.ws.send(JSON.stringify(o)); } catch (_) {} };
function connectWs() {
  if (!O.online || (O.ws && O.ws.readyState <= 1)) return;
  const qs = new URLSearchParams({ role: O.status === 'active' ? 'player' : 'spectator', sessionId: O.sessionId || '', watchId: O.specOpen ? O.specTargetId : '', email: O.waitlistEmail || '' });
  try { O.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/ws?${qs}`); } catch (_) { return; }
  O.ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch (_) { return; }
    if (m.type === 'lobby' && m.lobby) { O.lobby = m.lobby; renderOnlineBar(); }
    else if (m.type === 'spectate_frame' && O.specOpen && m.playerId === O.specTargetId) pushSpecFrame(m.player, m.frame);
    else if (m.type === 'invite_ready' && m.token) { O.invite = { token: m.token, expiresAt: m.expiresAt, emailSent: m.emailSent }; O.waitlistPos = 0; renderOnlineBar(); toast('🐉 YOUR SPOT IS OPEN! Claim within 5 minutes!', 6000); }
    else if (m.type === 'invite_expired') { O.invite = null; O.inviteMsg = 'Your 5-minute invite expired and passed to the next player. Rejoin below!'; renderOnlineBar(); }
    else if (m.type === 'session_lost') { O.sessionId = ''; try { sessionStorage.removeItem(KEYS.sess); } catch (_) {} joinArena(); }
  };
  O.ws.onclose = () => { O.ws = null; clearTimeout(O.wsTimer); O.wsTimer = setTimeout(() => { if (O.online) connectWs(); }, 2500); };
}

async function joinArena(inviteToken = '') {
  if (!O.online) { O.status = 'offline'; syncLock(); return renderOnlineBar(); }
  try {
    const r = await api('/api/join', 'POST', { sessionId: O.sessionId || undefined, inviteToken: inviteToken || undefined, name: O.name, device: O.device, charId: window.__game?.charId || 'default' });
    if (r.data?.lobby) O.lobby = r.data.lobby;
    if (r.ok && r.data?.status === 'active') {
      O.status = 'active'; O.sessionId = r.data.sessionId; O.invite = null; O.inviteMsg = '';
      try { sessionStorage.setItem(KEYS.sess, O.sessionId); } catch (_) {}
      if (inviteToken) { try { const u = new URL(location.href); u.searchParams.delete('invite'); history.replaceState({}, '', u.pathname + u.search + u.hash); } catch (_) {} toast('🐉 Welcome in! Your 5-minute invite seat is locked in!', 4000); }
      syncLock(); renderOnlineBar(); try { O.ws?.close(); } catch (_) {} connectWs();
    } else if (r.status === 409 || r.status === 410 || r.data?.status === 'full' || r.data?.status === 'invite_expired') {
      O.status = 'full'; O.sessionId = ''; try { sessionStorage.removeItem(KEYS.sess); } catch (_) {}
      if (r.data?.status === 'invite_expired') O.inviteMsg = r.data.message || 'That 5-minute invite expired.';
      syncLock(); renderOnlineBar(); connectWs(); if (O.waitlistEmail) checkWaitlist();
    } else { O.online = false; O.status = 'offline'; syncLock(); renderOnlineBar(); }
  } catch (_) { O.online = false; O.status = 'offline'; syncLock(); renderOnlineBar(); }
}

async function claimInvite() { if (!O.invite?.token) return; const tok = O.invite.token; if (O.specOpen) closeSpectator(); await joinArena(tok); }
async function leaveSeat() {
  if (!O.online || !O.sessionId) return;
  const id = O.sessionId; O.sessionId = ''; O.status = 'full'; try { sessionStorage.removeItem(KEYS.sess); } catch (_) {}
  try { const r = await api('/api/leave', 'POST', { sessionId: id }); if (r.data?.lobby) O.lobby = r.data.lobby; } catch (_) {}
  try { O.ws?.close(); } catch (_) {} syncLock(); renderOnlineBar(); connectWs(); toast('👋 Seat released — next player in line notified!', 3500);
}
async function submitWaitlist(e) {
  e?.preventDefault();
  const email = ($('waitlist-email')?.value || '').trim(), nVal = ($('waitlist-name')?.value || '').trim();
  if (!email) return toast('Please enter your email address.');
  if (nVal) O.name = saveName(nVal);
  const btn = $('waitlist-submit'); if (btn) btn.disabled = true;
  try {
    const r = await api('/api/waitlist', 'POST', { email, name: O.name, device: O.device });
    if (r.data?.lobby) O.lobby = r.data.lobby;
    if (!r.ok || !r.data.ok) toast(r.data.error || 'Could not join waitlist.');
    else {
      O.waitlistEmail = email.toLowerCase(); try { localStorage.setItem(KEYS.mail, O.waitlistEmail); } catch (_) {}
      sendWs({ type: 'waitlist_email', email: O.waitlistEmail });
      if (r.data.status === 'spot_open') await joinArena();
      else if (r.data.status === 'invited') { O.invite = { token: r.data.token, expiresAt: r.data.expiresAt, emailSent: r.data.emailSent }; O.waitlistPos = 0; renderOnlineBar(); }
      else { O.waitlistPos = r.data.position || 1; O.inviteMsg = ''; renderOnlineBar(); toast(`📩 You're #${O.waitlistPos} on the waitlist!`, 3500); }
    }
  } catch (_) { toast('Network error joining waitlist.'); } finally { if (btn) btn.disabled = false; }
}
async function checkWaitlist() {
  if (!O.online || !O.waitlistEmail || O.status === 'active') return;
  try {
    const r = await api('/api/waitlist/status?email=' + encodeURIComponent(O.waitlistEmail));
    if (r.ok && r.data.ok) {
      if (r.data.lobby) O.lobby = r.data.lobby;
      if (r.data.status === 'invited') { O.invite = { token: r.data.token, expiresAt: r.data.expiresAt, emailSent: r.data.emailSent }; O.waitlistPos = 0; }
      else O.waitlistPos = r.data.status === 'queued' ? (r.data.position || 1) : 0;
      renderOnlineBar();
    }
  } catch (_) {}
}

// ---- Loops & UI Wiring
setInterval(() => {
  if (!O.online || O.status !== 'active' || !O.sessionId || O.ws?.readyState !== 1 || !window.__game?.getSpectateSnapshot) return;
  const sn = window.__game.getSpectateSnapshot();
  if (sn) sendWs({ type: 'frame', name: O.name, device: O.device, stats: sn.stats, frame: sn.frame });
}, 200);

setInterval(async () => {
  if (!O.online) return;
  if (O.status === 'active' && O.sessionId) {
    const sn = window.__game?.getSpectateSnapshot?.();
    try {
      const r = await api('/api/heartbeat', 'POST', { sessionId: O.sessionId, name: O.name, device: O.device, ...(sn ? sn.stats : {}), frame: (O.ws?.readyState !== 1 && sn) ? sn.frame : undefined });
      if (r.data?.lobby) {
        O.lobby = r.data.lobby;
        const w = r.data.lobby.windEvent;
        if (w && w.id && w.id !== O.lastWindId) { O.lastWindId = w.id; window.__game?.fn?.spawnWindJournalPage?.(w); }
      }
      if (r.status === 404) { O.sessionId = ''; await joinArena(); } else renderOnlineBar();
    } catch (_) {}
  } else if (O.status === 'full') {
    try {
      const r = await api('/api/lobby');
      if (r.ok && r.data) { O.lobby = r.data; if (r.data.spotsLeft > 0 && !r.data.waitlistCount && !O.invite) return joinArena(); renderOnlineBar(); }
    } catch (_) {}
    if (O.waitlistEmail) await checkWaitlist();
  }
}, 15000);

setInterval(() => { if (O.invite) { renderInviteBar(); if (O.status === 'full') renderWaitlistGate(); } }, 1000);
window.addEventListener('pagehide', () => {
  if (O.online && O.status === 'active' && O.sessionId && navigator.sendBeacon) {
    try { navigator.sendBeacon('/api/leave', new Blob([JSON.stringify({ sessionId: O.sessionId })], { type: 'text/plain' })); } catch (_) {}
  }
});

const cycleSpec = (dir) => { const l = O.lobby.players || []; if (!l.length) return; selectTarget(l[(l.findIndex((p) => p.id === O.specTargetId) + dir + l.length) % l.length].id); };
$('player-name-input')?.addEventListener('change', (e) => { O.name = saveName(e.target.value); e.target.value = O.name; });
['lb-open-btn', 'gate-lb-btn', 'spec-lb-btn', 'over-lb-btn', 'win-lb-btn'].forEach((id) => $(id)?.addEventListener('click', openLeaderboard));
$('lb-close-btn')?.addEventListener('click', closeLeaderboard);
document.querySelectorAll('.lb-tab').forEach((t) => t.addEventListener('click', () => {
  O.lbFilter = t.dataset.dev || 'all'; renderLeaderboard();
  if (O.online) api('/api/leaderboard?device=' + encodeURIComponent(O.lbFilter)).then((r) => { if (r.ok && Array.isArray(r.data.leaderboard)) renderLeaderboard(r.data.leaderboard); }).catch(() => {});
}));
$('watch-live-btn')?.addEventListener('click', () => { const pls = O.lobby.players || []; openSpectator((pls.find((p) => p.id !== O.sessionId) || pls[0])?.id || ''); });
$('spec-close-btn')?.addEventListener('click', closeSpectator);
$('spec-prev-btn')?.addEventListener('click', () => cycleSpec(-1));
$('spec-next-btn')?.addEventListener('click', () => cycleSpec(1));
$('leave-seat-btn')?.addEventListener('click', leaveSeat);
$('waitlist-form')?.addEventListener('submit', submitWaitlist);
$('invite-claim-btn')?.addEventListener('click', claimInvite);
$('recbtn')?.addEventListener('click', () => toggleRec('game'));
$('spec-recbtn')?.addEventListener('click', () => toggleRec('spec'));
window.addEventListener('keydown', (e) => {
  if (O.specOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); cycleSpec(e.key === 'ArrowRight' ? 1 : -1); }
  if (e.key === 'Escape') { if (O.lbOpen) closeLeaderboard(); else if (O.specOpen) closeSpectator(); }
});
window.addEventListener('dragonrun:runend', (e) => { if (O.rec.active && O.rec.source === 'game') stopRec(); submitScore(e.detail); });

renderOnlineBar();
if (O.online) joinArena(new URLSearchParams(location.search).get('invite') || '');
})();
