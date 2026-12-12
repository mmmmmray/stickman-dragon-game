(() => {
'use strict';

const CHAR_LABELS = {
  default: '🏃 Stickman',
  tank: '🛡️ Ironhide',
  speed: '⚡ Dash Runner',
  glass: '💥 Glass Cannon',
};

const VAULT_COLS = {
  ruby: '#ff425a',
  cobalt: '#49b6ff',
  emerald: '#45f59c',
};

const IS_LOCAL_HOST = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
const IS_ONLINE =
  (location.protocol === 'http:' || location.protocol === 'https:') &&
  (!IS_LOCAL_HOST || location.port === '8787' || new URLSearchParams(location.search).get('online') === '1');
const NAME_KEY = 'dragon_run_player_name';
const SESS_KEY = 'dragon_run_session_id';
const WAIT_EMAIL_KEY = 'dragon_run_waitlist_email';

function detectDevice() {
  const ua = navigator.userAgent || '';
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.screen ? screen.width : window.innerWidth, window.screen ? screen.height : window.innerHeight) <= 900;
  if (/Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua)) return 'mobile';
  if ((navigator.maxTouchPoints || 0) > 0 && (coarse || small)) return 'mobile';
  return 'pc';
}

function deviceBadge(dev) {
  return dev === 'mobile'
    ? '<span class="dev-pill mob">📱 Mobile</span>'
    : '<span class="dev-pill pc">💻 PC</span>';
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadName() {
  try {
    const saved = localStorage.getItem(NAME_KEY);
    if (saved && saved.trim()) return saved.trim().slice(0, 18);
  } catch (_) {}
  const gen = 'Slayer' + (100 + Math.floor(Math.random() * 899));
  try { localStorage.setItem(NAME_KEY, gen); } catch (_) {}
  return gen;
}

function saveName(v) {
  const clean = String(v || '').replace(/[<>&"'`\r\n\t]/g, '').trim().slice(0, 18) || 'Slayer';
  try { localStorage.setItem(NAME_KEY, clean); } catch (_) {}
  return clean;
}

const $ = (id) => document.getElementById(id);

const O = {
  online: IS_ONLINE,
  device: detectDevice(),
  name: loadName(),
  sessionId: '',
  status: IS_ONLINE ? 'connecting' : 'offline', // 'active' | 'full' | 'offline'
  lobby: {
    maxPlayers: 10,
    activeCount: IS_ONLINE ? 0 : 1,
    reservedCount: 0,
    waitlistCount: 0,
    spotsLeft: IS_ONLINE ? 10 : 9,
    emailConfigured: false,
    players: [],
    leaderboard: [],
  },
  waitlistEmail: '',
  waitlistPos: 0,
  invite: null, // { token, expiresAt, emailSent }
  inviteMsg: '',
  ws: null,
  wsReconnectTimer: null,
  lbFilter: 'all',
  lbOpen: false,
  specOpen: false,
  specTargetId: '',
  specPlayer: null,
  specPrevFrame: null,
  specCurrFrame: null,
  specFrameAt: 0,
  specRaf: 0,
  specPollTimer: null,
  rec: {
    active: false,
    source: null, // 'game' | 'spec'
    recorder: null,
    chunks: [],
    startedAt: 0,
    timer: null,
    lastUrl: null,
    lastFile: '',
  },
};

try {
  O.sessionId = sessionStorage.getItem(SESS_KEY) || '';
  O.waitlistEmail = localStorage.getItem(WAIT_EMAIL_KEY) || '';
} catch (_) {}

window.__online = O;

function syncLockState() {
  window.__onlineLocked = Boolean(O.status === 'full' || O.specOpen || O.lbOpen);
}

function showToast(msg, dur = 3200) {
  const el = $('online-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('on'), dur);
}

async function api(path, method = 'GET', body = null) {
  const opts = { method, headers: {} };
  if (body !== null) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const resp = await fetch(path, opts);
  const data = await resp.json().catch(() => ({}));
  return { status: resp.status, ok: resp.ok, data };
}

// ============================================================ UI Rendering
function renderOnlineBar() {
  const pill = $('online-slot-pill');
  const devEl = $('online-dev-badge');
  const nameInp = $('player-name-input');
  const leaveBtn = $('leave-seat-btn');
  const watchCount = $('watch-live-count');

  if (devEl) devEl.innerHTML = deviceBadge(O.device);
  if (nameInp && document.activeElement !== nameInp) nameInp.value = O.name;

  const act = O.lobby.activeCount || 0;
  const max = O.lobby.maxPlayers || 10;
  const wl = O.lobby.waitlistCount || 0;

  if (pill) {
    if (!O.online) {
      pill.innerHTML = `<span class="dot"></span> Local Mode`;
    } else if (O.status === 'active') {
      pill.innerHTML = `<span class="dot live"></span> ${act}/${max} Playing${wl ? ` · ${wl} waiting` : ''}`;
    } else {
      pill.innerHTML = `<span class="dot full"></span> ${act}/${max} Full · ${wl} waiting`;
    }
  }
  if (watchCount) watchCount.textContent = String(act);
  if (leaveBtn) leaveBtn.style.display = (O.online && O.status === 'active') ? 'inline-flex' : 'none';

  renderInviteBanner();
  if (O.status === 'full') renderWaitlistGate();
  if (O.lbOpen) renderLeaderboard();
  if (O.specOpen) renderSpectatorBar();
}

function formatCountdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function renderInviteBanner() {
  const bar = $('invite-ready-bar');
  if (!bar) return;
  if (!O.invite || O.status === 'active') {
    bar.classList.remove('on');
    return;
  }
  const rem = O.invite.expiresAt - Date.now();
  if (rem <= 0) {
    O.invite = null;
    bar.classList.remove('on');
    return;
  }
  bar.classList.add('on');
  const cd = $('invite-countdown');
  if (cd) cd.textContent = formatCountdown(rem);
}

function renderPlayerCards(container, players) {
  if (!container) return;
  if (!players || !players.length) {
    container.innerHTML = `<div class="live-empty">No players are in the arena right now.</div>`;
    return;
  }
  container.innerHTML = players.map((p) => {
    const isMe = O.sessionId && p.id === O.sessionId;
    const hpPct = Math.max(0, Math.min(100, Math.round(((p.hp || 0) / Math.max(1, p.maxHp || 100)) * 100)));
    const dPct = Math.max(0, Math.min(100, Math.round(((p.dragonHp || 0) / Math.max(1, p.dragonMax || 1)) * 100)));
    const hero = CHAR_LABELS[p.charId] || CHAR_LABELS.default;
    const stateTag = p.state === 'playing'
      ? (p.anomaly ? `⚡ ${esc(p.anomaly)}` : '⚔️ Fighting')
      : (p.state === 'upgrade' ? '🧰 Relic Pick' : (p.state === 'paused' ? '⏸ Paused' : '🔥 Lobby'));
    return `
      <div class="live-card ${isMe ? 'me' : ''}">
        <div class="lc-top">
          <span class="lc-name">${esc(p.name)}${isMe ? ' <em class="you-tag">YOU</em>' : ''}</span>
          ${deviceBadge(p.device)}
        </div>
        <div class="lc-meta">
          <span>${hero}</span>
          <span>Lvl <b>${p.level || 1}</b></span>
          <span>Score <b>${(p.score || 0).toLocaleString()}</b></span>
        </div>
        <div class="lc-bars">
          <div class="lc-bar hp"><i style="width:${hpPct}%"></i><span>HP ${hpPct}%</span></div>
          <div class="lc-bar drg"><i style="width:${dPct}%"></i><span>🐉 ${dPct}%</span></div>
        </div>
        <div class="lc-foot">
          <span class="lc-state">${stateTag}</span>
          <button class="lc-watch-btn" data-watch-id="${esc(p.id)}">👁 Watch Live</button>
        </div>
      </div>`;
  }).join('');

  container.querySelectorAll('[data-watch-id]').forEach((btn) => {
    btn.addEventListener('click', () => openSpectator(btn.dataset.watchId));
  });
}

function renderWaitlistGate() {
  const gate = $('waitlist-gate');
  if (!gate) return;
  const active = O.status === 'full';
  gate.classList.toggle('on', active);
  if (!active) return;

  const sub = $('gate-sub');
  const act = O.lobby.activeCount || 0;
  const max = O.lobby.maxPlayers || 10;
  const res = O.lobby.reservedCount || 0;
  const wl = O.lobby.waitlistCount || 0;
  if (sub) {
    sub.innerHTML = `<b>${act}/${max}</b> players active${res ? ` · <b>${res}</b> holding 5-min invite` : ''} · <b>${wl}</b> in waitlist`;
  }

  const note = $('gate-invite-note');
  if (note) {
    if (O.inviteMsg) {
      note.textContent = O.inviteMsg;
      note.style.display = 'block';
    } else {
      note.style.display = 'none';
    }
  }

  const statusBox = $('waitlist-status');
  if (statusBox) {
    if (O.invite && O.invite.expiresAt > Date.now()) {
      statusBox.innerHTML = `🎉 <b>Your spot is ready!</b> Claim it within <b>${formatCountdown(O.invite.expiresAt - Date.now())}</b>! <button class="wl-claim-inline" id="wl-claim-inline-btn">▶ ENTER GAME NOW</button>`;
      statusBox.className = 'wl-status ready';
      const b = $('wl-claim-inline-btn');
      if (b) b.addEventListener('click', () => claimCurrentInvite());
    } else if (O.waitlistPos > 0) {
      const emailHint = O.lobby.emailConfigured
        ? `We'll email <b>${esc(O.waitlistEmail)}</b> a 5-minute link the moment a slot opens!`
        : `You're #${O.waitlistPos} in line for <b>${esc(O.waitlistEmail)}</b> — keep watching live (and once Brevo email is enabled in Cloudflare, you'll get emailed too!).`;
      statusBox.innerHTML = `✅ <b>Waitlist Position #${O.waitlistPos}</b> — ${emailHint}`;
      statusBox.className = 'wl-status queued';
    } else {
      statusBox.textContent = '';
      statusBox.className = 'wl-status';
    }
  }

  const emailInp = $('waitlist-email');
  if (emailInp && !emailInp.value && O.waitlistEmail) emailInp.value = O.waitlistEmail;
  const nameInp = $('waitlist-name');
  if (nameInp && !nameInp.value && O.name) nameInp.value = O.name;

  renderPlayerCards($('gate-live-grid'), O.lobby.players || []);
}

// ============================================================ Leaderboard
function openLeaderboard() {
  O.lbOpen = true;
  syncLockState();
  const el = $('lb-overlay');
  if (el) el.classList.add('on');
  renderLeaderboard();
  if (O.online) {
    api('/api/leaderboard?device=' + encodeURIComponent(O.lbFilter)).then((r) => {
      if (r.ok && r.data && Array.isArray(r.data.leaderboard)) {
        if (O.lbFilter === 'all') O.lobby.leaderboard = r.data.leaderboard;
        renderLeaderboard(r.data.leaderboard);
      }
    }).catch(() => {});
  }
}

function closeLeaderboard() {
  O.lbOpen = false;
  syncLockState();
  const el = $('lb-overlay');
  if (el) el.classList.remove('on');
}

function renderLeaderboard(overrideList) {
  const listEl = $('lb-body');
  if (!listEl) return;
  document.querySelectorAll('.lb-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.dev === O.lbFilter);
  });

  let rows = overrideList || O.lobby.leaderboard || [];
  if (!overrideList && (O.lbFilter === 'pc' || O.lbFilter === 'mobile')) {
    rows = rows.filter((r) => r.device === O.lbFilter);
  }
  if (!rows.length) {
    listEl.innerHTML = `<tr><td colspan="6" class="lb-empty">No scores recorded yet${O.lbFilter !== 'all' ? ` for ${O.lbFilter.toUpperCase()}` : ''}. Finish a run to claim #1!</td></tr>`;
    return;
  }
  listEl.innerHTML = rows.slice(0, 25).map((r, i) => {
    const medal = i === 0 ? '🥇' : (i === 1 ? '🥈' : (i === 2 ? '🥉' : `#${i + 1}`));
    const hero = CHAR_LABELS[r.charId] || CHAR_LABELS.default;
    const isMine = r.name && O.name && r.name.toLowerCase() === O.name.toLowerCase();
    return `
      <tr class="${isMine ? 'mine' : ''}">
        <td class="lb-rk">${medal}</td>
        <td class="lb-nm">${esc(r.name)}${r.diff === 'hard' ? ' <span class="hard-tag">💀</span>' : ''}</td>
        <td>${deviceBadge(r.device)}</td>
        <td class="lb-sc">${Math.round(r.score || 0).toLocaleString()}</td>
        <td>Lvl ${r.level || 1}${r.victory ? ' 🏆' : ''}</td>
        <td class="lb-hero">${hero}</td>
      </tr>`;
  }).join('');
}

async function submitScore(detail) {
  if (!detail || !Number.isFinite(detail.score)) return;
  const score = Math.round(detail.score);
  const level = detail.level || 1;
  const charId = detail.charId || 'default';
  const entry = {
    sessionId: O.sessionId,
    name: O.name,
    score,
    level,
    charId,
    device: O.device,
    diff: detail.diff || 'normal',
    victory: Boolean(detail.victory),
  };

  const badgeEl = $(detail.victory ? 'win-lb-rank' : 'over-lb-rank');
  if (!O.online) {
    // Local offline preview entry
    O.lobby.leaderboard.push({ ...entry, id: 'local_' + Date.now(), date: new Date().toISOString() });
    O.lobby.leaderboard.sort((a, b) => b.score - a.score || b.level - a.level);
    if (badgeEl) badgeEl.textContent = `🏆 Score ${score.toLocaleString()} saved locally (${O.device === 'mobile' ? '📱 Mobile' : '💻 PC'})`;
    return;
  }

  try {
    const r = await api('/api/leaderboard', 'POST', entry);
    if (r.ok && r.data && r.data.ok) {
      if (Array.isArray(r.data.leaderboard)) O.lobby.leaderboard = r.data.leaderboard;
      if (badgeEl) {
        badgeEl.textContent = r.data.rank
          ? `🏆 Global Rank #${r.data.rank} (${O.device === 'mobile' ? '📱 Mobile' : '💻 PC'})!`
          : `🏆 Submitted ${score.toLocaleString()} to Global Leaderboard!`;
      }
    }
  } catch (_) {}
}

// ============================================================ Live Spectator Mode (60 FPS)
function openWatchPickerOrSpectator() {
  const players = O.lobby.players || [];
  const other = players.find((p) => p.id !== O.sessionId) || players[0];
  if (other) {
    openSpectator(other.id);
  } else {
    openSpectator('');
  }
}

function openSpectator(targetId) {
  O.specOpen = true;
  O.specTargetId = targetId || '';
  O.specPrevFrame = null;
  O.specCurrFrame = null;
  O.specFrameAt = performance.now();
  syncLockState();

  const overlay = $('spec-overlay');
  if (overlay) overlay.classList.add('on');

  // Pause active local game if someone opened Watch Live while playing
  if (window.__game && window.__game.state === 'playing') {
    const pbtn = $('pausebtn');
    if (pbtn) pbtn.click();
  }

  selectSpectateTarget(O.specTargetId);
  startSpectatorLoop();
}

function closeSpectator() {
  if (O.rec.active && O.rec.source === 'spec') stopRecording();
  O.specOpen = false;
  O.specTargetId = '';
  syncLockState();
  const overlay = $('spec-overlay');
  if (overlay) overlay.classList.remove('on');
  if (O.specRaf) { cancelAnimationFrame(O.specRaf); O.specRaf = 0; }
  if (O.specPollTimer) { clearInterval(O.specPollTimer); O.specPollTimer = null; }
  sendWs({ type: 'watch', targetId: '' });
  renderOnlineBar();
}

function selectSpectateTarget(targetId) {
  const players = O.lobby.players || [];
  let chosen = players.find((p) => p.id === targetId);
  if (!chosen && players.length) chosen = players[0];
  O.specTargetId = chosen ? chosen.id : '';
  O.specPlayer = chosen || null;
  O.specPrevFrame = null;
  O.specCurrFrame = null;
  sendWs({ type: 'watch', targetId: O.specTargetId });
  renderSpectatorBar();

  // Also fetch immediately via HTTP fallback so canvas renders right away
  if (O.online && O.specTargetId) {
    fetchSpectateOnce();
    if (O.specPollTimer) clearInterval(O.specPollTimer);
    O.specPollTimer = setInterval(() => {
      if (!O.specOpen || !O.specTargetId) return;
      // Only HTTP-poll if WS isn't open or no frame arrived in last 1.5s
      if (!O.ws || O.ws.readyState !== 1 || performance.now() - O.specFrameAt > 1500) {
        fetchSpectateOnce();
      }
    }, 1000);
  }
}

async function fetchSpectateOnce() {
  if (!O.specTargetId) return;
  try {
    const r = await api('/api/spectate?id=' + encodeURIComponent(O.specTargetId));
    if (r.ok && r.data && r.data.ok) {
      if (r.data.player) O.specPlayer = r.data.player;
      if (r.data.frame) pushSpectateFrame(r.data.player, r.data.frame);
      renderSpectatorBar();
    }
  } catch (_) {}
}

function pushSpectateFrame(player, frame) {
  if (player) O.specPlayer = player;
  if (frame) {
    O.specPrevFrame = O.specCurrFrame || frame;
    O.specCurrFrame = frame;
    O.specFrameAt = performance.now();
  }
  renderSpectatorBar();
}

function renderSpectatorBar() {
  const p = O.specPlayer || (O.lobby.players || []).find((x) => x.id === O.specTargetId);
  const infoEl = $('spec-info');
  if (infoEl) {
    if (!p) {
      infoEl.innerHTML = `<span class="spec-live-dot">LIVE</span> <b>Waiting for players in arena…</b>`;
    } else {
      const hero = CHAR_LABELS[p.charId] || CHAR_LABELS.default;
      const hpPct = Math.max(0, Math.min(100, Math.round(((p.hp || 0) / Math.max(1, p.maxHp || 100)) * 100)));
      const dPct = Math.max(0, Math.min(100, Math.round(((p.dragonHp || 0) / Math.max(1, p.dragonMax || 1)) * 100)));
      infoEl.innerHTML = `
        <span class="spec-live-dot">LIVE</span>
        <b class="spec-pname">${esc(p.name)}</b>
        ${deviceBadge(p.device)}
        <span class="spec-pill">${hero}</span>
        <span class="spec-pill">Lvl <b>${p.level || 1}</b></span>
        <span class="spec-pill">Score <b>${(p.score || 0).toLocaleString()}</b></span>
        <span class="spec-pill hp">❤️ ${hpPct}%</span>
        <span class="spec-pill drg">🐉 ${dPct}%</span>
        ${p.anomaly ? `<span class="spec-pill anom">⚡ ${esc(p.anomaly)}</span>` : ''}`;
    }
  }

  const strip = $('spec-strip');
  if (strip) {
    const list = O.lobby.players || [];
    if (!list.length) {
      strip.innerHTML = `<span class="spec-strip-empty">0 / ${O.lobby.maxPlayers || 10} active players</span>`;
    } else {
      strip.innerHTML = list.map((pl, idx) => {
        const icon = pl.device === 'mobile' ? '📱' : '💻';
        const active = pl.id === O.specTargetId ? 'active' : '';
        return `<button class="spec-tab ${active}" data-spec-id="${esc(pl.id)}">
          <span class="st-num">${idx + 1}</span>
          <span>${icon} ${esc(pl.name)}</span>
          <span class="st-lvl">L${pl.level || 1}</span>
        </button>`;
      }).join('');
      strip.querySelectorAll('[data-spec-id]').forEach((b) => {
        b.addEventListener('click', () => selectSpectateTarget(b.dataset.specId));
      });
    }
  }
}

function startSpectatorLoop() {
  if (O.specRaf) cancelAnimationFrame(O.specRaf);
  const draw = () => {
    if (!O.specOpen) return;
    renderSpectatorCanvas();
    O.specRaf = requestAnimationFrame(draw);
  };
  O.specRaf = requestAnimationFrame(draw);
}

function lerpNum(a, b, t) { return a + (b - a) * t; }

function renderSpectatorCanvas() {
  const cv = $('spec-canvas');
  if (!cv) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = cv.getBoundingClientRect();
  const w = Math.max(320, Math.round(rect.width));
  const h = Math.max(220, Math.round(rect.height));
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Volcanic lava background
  const now = performance.now() * 0.001;
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#5a1a08');
  bg.addColorStop(0.55, '#2b0903');
  bg.addColorStop(1, '#120301');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle lava shimmer veins
  ctx.strokeStyle = 'rgba(255, 118, 32, 0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const yy = ((i + 0.5) / 6) * h + Math.sin(now * 0.9 + i * 1.4) * 10;
    ctx.beginPath();
    ctx.moveTo(0, yy);
    ctx.bezierCurveTo(w * 0.33, yy - 18, w * 0.66, yy + 18, w, yy);
    ctx.stroke();
  }

  // Fallback to local game snapshot if spectating self offline
  let curr = O.specCurrFrame;
  let prev = O.specPrevFrame;
  if (!curr && window.__game && typeof window.__game.getSpectateSnapshot === 'function' && O.specTargetId === O.sessionId) {
    const snap = window.__game.getSpectateSnapshot();
    if (snap) { curr = snap.frame; prev = snap.frame; }
  }

  if (!curr || !curr.m) {
    ctx.fillStyle = '#ffd996';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      O.specPlayer
        ? `⏳ Connecting to ${O.specPlayer.name}'s live arena…`
        : '👀 Select a live player below to watch their run in real time!',
      w * 0.5,
      h * 0.5
    );
    return;
  }

  const m = curr.m;
  const cols = m.cols || 6, rows = m.rows || 4;
  const margin = m.margin || 180, S = m.s || 240, T = m.tile || 60;
  const worldW = margin * 2 + (cols - 1) * S + T;
  const worldH = margin * 2 + (rows - 1) * S + T;

  const pad = 28;
  const scale = Math.min((w - pad * 2) / worldW, (h - pad * 2) / worldH);
  const ox = (w - worldW * scale) * 0.5;
  const oy = (h - worldH * scale) * 0.5;
  const sx = (wx) => ox + wx * scale;
  const sy = (wy) => oy + wy * scale;

  const interp = Math.max(0, Math.min(1, (performance.now() - O.specFrameAt) / 210));

  // 1. Stone pathways
  const roadW = Math.max(6, T * 1.04 * scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const nodePos = (id) => {
    const c = id % cols, r = Math.floor(id / cols);
    return [margin + c * S + T * 0.5, margin + r * S + T * 0.5];
  };

  // Drop shadow under pathways
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.lineWidth = roadW + 4;
  ctx.beginPath();
  for (let id = 0; id < cols * rows; id++) {
    const [x1, y1] = nodePos(id);
    if (m.hE && m.hE[id]) {
      const [x2, y2] = nodePos(id + 1);
      ctx.moveTo(sx(x1), sy(y1) + 4); ctx.lineTo(sx(x2), sy(y2) + 4);
    }
    if (m.vE && m.vE[id]) {
      const [x2, y2] = nodePos(id + cols);
      ctx.moveTo(sx(x1), sy(y1) + 4); ctx.lineTo(sx(x2), sy(y2) + 4);
    }
  }
  ctx.stroke();

  // Stone roadway surface
  ctx.strokeStyle = '#62483b';
  ctx.lineWidth = roadW;
  ctx.stroke();
  ctx.strokeStyle = '#8b6a58';
  ctx.lineWidth = Math.max(2, roadW - 4);
  ctx.stroke();

  // Shifting / collapsing bridges
  if (m.br && m.br.length) {
    const bw = Math.max(6, T * 1.15 * scale);
    for (let i = 0; i < m.br.length; i++) {
      const [bx, by, st] = m.br[i];
      if (!st) continue;
      ctx.fillStyle = st === 2 ? '#290702' : 'rgba(255, 175, 42, 0.85)';
      ctx.fillRect(sx(bx) - bw * 0.2, sy(by) - bw * 0.2, bw * 1.4, bw * 1.4);
      if (st === 2) {
        ctx.strokeStyle = '#ff6a1a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx(bx) - bw * 0.2, sy(by) - bw * 0.2, bw * 1.4, bw * 1.4);
      }
    }
  }

  // 2. Pickups (keys, orbs, potions)
  if (curr.k) {
    for (let i = 0; i < curr.k.length; i++) {
      const [kx, ky, col] = curr.k[i];
      const pulse = 1 + Math.sin(now * 5 + i) * 0.22;
      ctx.fillStyle = col || '#6bff95';
      ctx.beginPath();
      ctx.arc(sx(kx), sy(ky), Math.max(3.5, 6 * scale * pulse), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Chests & Armored Colored Vaults
  if (curr.c) {
    const cw = Math.max(7, 26 * scale);
    for (let i = 0; i < curr.c.length; i++) {
      const [cx, cy, locked, kcol] = curr.c[i];
      const x = sx(cx), y = sy(cy);
      ctx.fillStyle = locked ? (VAULT_COLS[kcol] || '#9ad0ff') : '#f6b932';
      ctx.strokeStyle = locked ? '#ffffff' : '#52290a';
      ctx.lineWidth = locked ? 2 : 1.3;
      ctx.fillRect(x - cw * 0.5, y - cw * 0.42, cw, cw * 0.84);
      ctx.strokeRect(x - cw * 0.5, y - cw * 0.42, cw, cw * 0.84);
    }
  }

  // 4. Minions
  if (curr.mi) {
    for (let i = 0; i < curr.mi.length; i++) {
      const [mx, my, imp] = curr.mi[i];
      ctx.fillStyle = imp ? '#ffae38' : '#ff4626';
      ctx.beginPath();
      ctx.arc(sx(mx), sy(my), Math.max(4, 11 * scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. Bullets & Fireballs
  if (curr.b) {
    ctx.fillStyle = '#fff59d';
    for (let i = 0; i < curr.b.length; i++) {
      ctx.beginPath();
      ctx.arc(sx(curr.b[i][0]), sy(curr.b[i][1]), Math.max(2, 4 * scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (curr.f) {
    for (let i = 0; i < curr.f.length; i++) {
      const fx = sx(curr.f[i][0]), fy = sy(curr.f[i][1]);
      ctx.fillStyle = '#ff6a18';
      ctx.beginPath();
      ctx.arc(fx, fy, Math.max(4, 9 * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff08a';
      ctx.beginPath();
      ctx.arc(fx, fy, Math.max(2, 4.5 * scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 6. Dragon (smoothly interpolated!)
  const d = curr.d;
  const pd = prev && prev.d;
  if (d && d.segs && d.segs.length) {
    for (let i = d.segs.length - 1; i >= 0; i--) {
      const seg = d.segs[i];
      const pseg = pd && pd.segs && pd.segs[i] ? pd.segs[i] : seg;
      const dx = lerpNum(pseg[0], seg[0], interp);
      const dy = lerpNum(pseg[1], seg[1], interp);
      const dz = lerpNum(pseg[2], seg[2], interp);
      const rad = Math.max(4.5, (seg[3] || 18) * scale);
      const isHead = seg[4] === 1;
      const px = sx(dx), py = sy(dy) - dz * scale * 0.45;

      // Ground shadow when flying
      if (dz > 6) {
        ctx.fillStyle = 'rgba(0,0,0,0.36)';
        ctx.beginPath();
        ctx.ellipse(sx(dx), sy(dy), rad * 0.9, rad * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (isHead && d.fly) {
        // Flapping wings indicator
        const flap = Math.sin(now * 14) * rad * 0.7;
        ctx.fillStyle = 'rgba(255, 110, 42, 0.75)';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - rad * 2.2, py - rad * 0.8 + flap);
        ctx.lineTo(px - rad * 1.4, py + rad * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + rad * 2.2, py - rad * 0.8 + flap);
        ctx.lineTo(px + rad * 1.4, py + rad * 0.9);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = isHead
        ? (d.fly ? '#ffdd44' : '#ff2e18')
        : (i % 2 === 0 ? '#e6421d' : '#ff7b2e');
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#360904';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (isHead) {
        ctx.fillStyle = '#fff9c4';
        ctx.beginPath();
        ctx.arc(px - rad * 0.32, py - rad * 0.2, Math.max(1.8, rad * 0.22), 0, Math.PI * 2);
        ctx.arc(px + rad * 0.32, py - rad * 0.2, Math.max(1.8, rad * 0.22), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 7. Stickman Player (smoothly interpolated with jump height!)
  const p = curr.p;
  const pp = prev && prev.p ? prev.p : p;
  if (p) {
    const pxW = lerpNum(pp[0], p[0], interp);
    const pyW = lerpNum(pp[1], p[1], interp);
    const pzW = lerpNum(pp[2], p[2], interp);
    const isTitan = p[8] === 1;
    const isFp = p[9] === 1;
    const bx = sx(pxW), by = sy(pyW);
    const py = by - pzW * scale * 0.55;
    const pr = Math.max(6, (isTitan ? 18 : 11) * scale);

    // Jump ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(bx, by + 2, pr * 0.95, pr * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing halo
    ctx.fillStyle = isTitan ? 'rgba(255, 198, 56, 0.32)' : 'rgba(92, 224, 255, 0.28)';
    ctx.beginPath();
    ctx.arc(bx, py, pr * 1.65, 0, Math.PI * 2);
    ctx.fill();

    // Stickman body + head
    ctx.strokeStyle = isTitan ? '#ffe066' : '#7ef2ff';
    ctx.lineWidth = Math.max(2, 3 * scale);
    ctx.beginPath();
    ctx.moveTo(bx, py - pr * 0.2);
    ctx.lineTo(bx, py + pr * 0.8);
    ctx.moveTo(bx - pr * 0.6, py + pr * 0.2);
    ctx.lineTo(bx + pr * 0.6, py + pr * 0.2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bx, py - pr * 0.65, Math.max(3.5, pr * 0.52), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isTitan ? '#ff9900' : '#0b2236';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (isFp) {
      ctx.fillStyle = 'rgba(20, 8, 6, 0.85)';
      ctx.fillRect(bx - 26, py - pr * 2.4, 52, 16);
      ctx.fillStyle = '#9ef7ff';
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('👁️ 3D FP', bx, py - pr * 2.4 + 11.5);
    }
  }

  // Status banner when watched player is in upgrade/pause/title
  if (curr.st && curr.st !== 'playing') {
    const label = curr.st === 'upgrade' ? '🧰 Choosing Relic Upgrade…'
      : curr.st === 'paused' ? '⏸ Paused'
      : curr.st === 'win' ? '🏆 Level Cleared!'
      : curr.st === 'over' ? '💀 Run Ended'
      : '🔥 In Title Lobby';
    ctx.fillStyle = 'rgba(18, 7, 4, 0.82)';
    const bw = 230, bh = 34;
    ctx.fillRect(w * 0.5 - bw * 0.5, 16, bw, bh);
    ctx.strokeStyle = 'rgba(255, 208, 96, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w * 0.5 - bw * 0.5, 16, bw, bh);
    ctx.fillStyle = '#ffe599';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, w * 0.5, 38);
  }
}

// ============================================================ Gameplay Screenplay Recorder (REC)
function pickMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const types = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  for (const t of types) {
    if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
  }
  return '';
}

function updateRecButtons() {
  const secs = O.rec.active ? Math.floor((Date.now() - O.rec.startedAt) / 1000) : 0;
  const mm = Math.floor(secs / 60);
  const ss = secs % 60;
  const label = O.rec.active ? `⏹ ${mm}:${ss < 10 ? '0' : ''}${ss}` : '⏺ REC';

  ['recbtn', 'spec-recbtn'].forEach((id) => {
    const b = $(id);
    if (!b) return;
    const isThis = O.rec.active && ((id === 'recbtn' && O.rec.source === 'game') || (id === 'spec-recbtn' && O.rec.source === 'spec'));
    b.classList.toggle('recording', isThis);
    b.textContent = isThis ? label : '⏺ REC';
  });
}

function startRecording(source) {
  const cv = $(source === 'spec' ? 'spec-canvas' : 'game');
  if (!cv || typeof cv.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
    showToast('⚠️ Screen recording is not supported in this browser.');
    return false;
  }
  if (O.rec.active) stopRecording();

  const stream = cv.captureStream(30);
  const mime = pickMimeType();
  const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  O.rec.chunks = [];
  O.rec.source = source;
  O.rec.recorder = rec;
  O.rec.startedAt = Date.now();
  O.rec.active = true;

  rec.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) O.rec.chunks.push(e.data);
  };
  rec.onstop = () => {
    const blob = new Blob(O.rec.chunks, { type: mime || 'video/webm' });
    if (O.rec.lastUrl) URL.revokeObjectURL(O.rec.lastUrl);
    O.rec.lastUrl = URL.createObjectURL(blob);
    const subj = source === 'spec' && O.specPlayer ? O.specPlayer.name : O.name;
    const lvl = source === 'spec' && O.specPlayer ? (O.specPlayer.level || 1) : ((window.__game && window.__game.level) || 1);
    const safeSubj = String(subj || 'player').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 14) || 'player';
    const ext = (mime || '').includes('mp4') ? 'mp4' : 'webm';
    O.rec.lastFile = `dragon-run-${safeSubj}-lvl${lvl}.${ext}`;

    // Trigger automatic download
    const a = document.createElement('a');
    a.href = O.rec.lastUrl;
    a.download = O.rec.lastFile;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast(`🎬 Saved gameplay clip: ${O.rec.lastFile}`, 4200);
  };

  rec.start(500);
  O.rec.timer = setInterval(updateRecButtons, 500);
  updateRecButtons();
  showToast('⏺ Recording gameplay… click again to stop & download!', 2600);
  return true;
}

function stopRecording() {
  if (!O.rec.active) return;
  O.rec.active = false;
  clearInterval(O.rec.timer);
  O.rec.timer = null;
  try {
    if (O.rec.recorder && O.rec.recorder.state !== 'inactive') {
      O.rec.recorder.stop();
    }
  } catch (_) {}
  updateRecButtons();
}

function toggleRecording(source) {
  if (O.rec.active && O.rec.source === source) {
    stopRecording();
  } else {
    startRecording(source);
  }
}

// ============================================================ WebSocket & Lobby Sync
function sendWs(obj) {
  if (O.ws && O.ws.readyState === 1) {
    try { O.ws.send(JSON.stringify(obj)); } catch (_) {}
  }
}

function connectWs() {
  if (!O.online) return;
  if (O.ws && (O.ws.readyState === 0 || O.ws.readyState === 1)) return;
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const qs = new URLSearchParams({
    role: O.status === 'active' ? 'player' : 'spectator',
    sessionId: O.sessionId || '',
    watchId: O.specOpen ? O.specTargetId : '',
    email: O.waitlistEmail || '',
  });
  let ws;
  try {
    ws = new WebSocket(`${proto}//${location.host}/api/ws?${qs.toString()}`);
  } catch (_) {
    return;
  }
  O.ws = ws;

  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (_) { return; }
    if (msg.type === 'lobby' && msg.lobby) {
      O.lobby = msg.lobby;
      renderOnlineBar();
    } else if (msg.type === 'spectate_frame' && O.specOpen && msg.playerId === O.specTargetId) {
      pushSpectateFrame(msg.player, msg.frame);
    } else if (msg.type === 'invite_ready' && msg.token) {
      O.invite = { token: msg.token, expiresAt: msg.expiresAt, emailSent: msg.emailSent };
      O.waitlistPos = 0;
      renderOnlineBar();
      showToast('🐉 YOUR SPOT IS OPEN! Claim within 5 minutes!', 6000);
    } else if (msg.type === 'invite_expired') {
      O.invite = null;
      O.inviteMsg = 'Your 5-minute invite expired and moved to the next player. Re-enter your email to rejoin!';
      renderOnlineBar();
    } else if (msg.type === 'session_lost') {
      O.sessionId = '';
      try { sessionStorage.removeItem(SESS_KEY); } catch (_) {}
      joinArena();
    }
  };

  ws.onclose = () => {
    O.ws = null;
    clearTimeout(O.wsReconnectTimer);
    O.wsReconnectTimer = setTimeout(() => {
      if (O.online) connectWs();
    }, 2500);
  };
}

async function joinArena(inviteToken = '') {
  if (!O.online) {
    O.status = 'offline';
    syncLockState();
    renderOnlineBar();
    return;
  }
  const charId = (window.__game && window.__game.charId) || 'default';
  try {
    const r = await api('/api/join', 'POST', {
      sessionId: O.sessionId || undefined,
      inviteToken: inviteToken || undefined,
      name: O.name,
      device: O.device,
      charId,
    });
    if (r.data && r.data.lobby) O.lobby = r.data.lobby;
    if (r.ok && r.data && r.data.status === 'active') {
      O.status = 'active';
      O.sessionId = r.data.sessionId;
      O.invite = null;
      O.inviteMsg = '';
      try { sessionStorage.setItem(SESS_KEY, O.sessionId); } catch (_) {}
      if (inviteToken) {
        try {
          const u = new URL(location.href);
          u.searchParams.delete('invite');
          history.replaceState({}, '', u.pathname + u.search + u.hash);
        } catch (_) {}
        showToast('🐉 Welcome in! Your 5-minute invite seat is locked in!', 4000);
      }
      syncLockState();
      renderOnlineBar();
      if (O.ws) { try { O.ws.close(); } catch (_) {} }
      connectWs();
    } else if (r.status === 409 || r.status === 410 || (r.data && (r.data.status === 'full' || r.data.status === 'invite_expired'))) {
      O.status = 'full';
      O.sessionId = '';
      try { sessionStorage.removeItem(SESS_KEY); } catch (_) {}
      if (r.data && r.data.status === 'invite_expired') {
        O.inviteMsg = r.data.message || 'That 5-minute invite link expired.';
      }
      syncLockState();
      renderOnlineBar();
      connectWs();
      if (O.waitlistEmail) checkWaitlistStatus();
    } else {
      // Plain static server without /api/* Worker backend -> offline local mode
      O.online = false;
      O.status = 'offline';
      syncLockState();
      renderOnlineBar();
    }
  } catch (_) {
    // Graceful degradation if API unreachable
    O.online = false;
    O.status = 'offline';
    syncLockState();
    renderOnlineBar();
  }
}

async function claimCurrentInvite() {
  if (!O.invite || !O.invite.token) return;
  const tok = O.invite.token;
  if (O.specOpen) closeSpectator();
  await joinArena(tok);
}

async function leaveSeat() {
  if (!O.online || !O.sessionId) return;
  const id = O.sessionId;
  O.sessionId = '';
  O.status = 'full';
  try { sessionStorage.removeItem(SESS_KEY); } catch (_) {}
  try {
    const r = await api('/api/leave', 'POST', { sessionId: id });
    if (r.data && r.data.lobby) O.lobby = r.data.lobby;
  } catch (_) {}
  if (O.ws) { try { O.ws.close(); } catch (_) {} }
  syncLockState();
  renderOnlineBar();
  connectWs();
  showToast('👋 You left your seat — next player in line notified!', 3500);
}

async function joinWaitlistSubmit(e) {
  if (e) e.preventDefault();
  const emailInp = $('waitlist-email');
  const nameInp = $('waitlist-name');
  const email = (emailInp && emailInp.value || '').trim();
  if (!email) {
    showToast('Please enter your email address.');
    return;
  }
  if (nameInp && nameInp.value.trim()) {
    O.name = saveName(nameInp.value);
  }
  const btn = $('waitlist-submit');
  if (btn) btn.disabled = true;
  try {
    const r = await api('/api/waitlist', 'POST', {
      email,
      name: O.name,
      device: O.device,
    });
    if (r.data && r.data.lobby) O.lobby = r.data.lobby;
    if (!r.ok || !r.data.ok) {
      showToast(r.data.error || 'Could not join waitlist.');
    } else {
      O.waitlistEmail = email.toLowerCase();
      try { localStorage.setItem(WAIT_EMAIL_KEY, O.waitlistEmail); } catch (_) {}
      sendWs({ type: 'waitlist_email', email: O.waitlistEmail });

      if (r.data.status === 'spot_open') {
        await joinArena();
      } else if (r.data.status === 'invited') {
        O.invite = { token: r.data.token, expiresAt: r.data.expiresAt, emailSent: r.data.emailSent };
        O.waitlistPos = 0;
        renderOnlineBar();
      } else {
        O.waitlistPos = r.data.position || 1;
        O.inviteMsg = '';
        renderOnlineBar();
        showToast(`📩 You're #${O.waitlistPos} on the waitlist!`, 3500);
      }
    }
  } catch (_) {
    showToast('Network error joining waitlist.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function checkWaitlistStatus() {
  if (!O.online || !O.waitlistEmail || O.status === 'active') return;
  try {
    const r = await api('/api/waitlist/status?email=' + encodeURIComponent(O.waitlistEmail));
    if (r.ok && r.data && r.data.ok) {
      if (r.data.lobby) O.lobby = r.data.lobby;
      if (r.data.status === 'invited') {
        O.invite = { token: r.data.token, expiresAt: r.data.expiresAt, emailSent: r.data.emailSent };
        O.waitlistPos = 0;
      } else if (r.data.status === 'queued') {
        O.waitlistPos = r.data.position || 1;
      } else {
        O.waitlistPos = 0;
      }
      renderOnlineBar();
    }
  } catch (_) {}
}

// ============================================================ Telemetry Stream & Heartbeat
function startLoops() {
  // 5Hz lightweight spectator telemetry stream while active
  setInterval(() => {
    if (!O.online || O.status !== 'active' || !O.sessionId) return;
    if (!window.__game || typeof window.__game.getSpectateSnapshot !== 'function') return;
    const snap = window.__game.getSpectateSnapshot();
    if (!snap) return;
    // Send over WebSocket when open
    if (O.ws && O.ws.readyState === 1) {
      sendWs({
        type: 'frame',
        name: O.name,
        device: O.device,
        stats: snap.stats,
        frame: snap.frame,
      });
    }
  }, 200);

  // 15s HTTP heartbeat backup + keepalive
  setInterval(async () => {
    if (!O.online) return;
    if (O.status === 'active' && O.sessionId) {
      const snap = window.__game && typeof window.__game.getSpectateSnapshot === 'function'
        ? window.__game.getSpectateSnapshot()
        : null;
      try {
        const r = await api('/api/heartbeat', 'POST', {
          sessionId: O.sessionId,
          name: O.name,
          device: O.device,
          ...(snap ? snap.stats : {}),
          frame: (!O.ws || O.ws.readyState !== 1) && snap ? snap.frame : undefined,
        });
        if (r.data && r.data.lobby) O.lobby = r.data.lobby;
        if (r.status === 404) {
          O.sessionId = '';
          await joinArena();
        } else {
          renderOnlineBar();
        }
      } catch (_) {}
    } else if (O.status === 'full') {
      try {
        const r = await api('/api/lobby');
        if (r.ok && r.data) {
          O.lobby = r.data;
          // If a spot opened with zero waitlist, offer/auto-join!
          if (r.data.spotsLeft > 0 && r.data.waitlistCount === 0 && !O.invite) {
            await joinArena();
            return;
          }
          renderOnlineBar();
        }
      } catch (_) {}
      if (O.waitlistEmail) await checkWaitlistStatus();
    }
  }, 15000);

  // 1s countdown ticker for 5-minute invite banner
  setInterval(() => {
    if (O.invite) {
      renderInviteBanner();
      if (O.status === 'full') renderWaitlistGate();
    }
  }, 1000);

  // Release slot immediately when tab closes so #1 in waitlist gets emailed right away!
  const releaseOnExit = () => {
    if (!O.online || O.status !== 'active' || !O.sessionId) return;
    const payload = JSON.stringify({ sessionId: O.sessionId });
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/leave', new Blob([payload], { type: 'text/plain' }));
      }
    } catch (_) {}
  };
  window.addEventListener('pagehide', releaseOnExit);
}

// ============================================================ Wire UI Events
function bindOnlineUI() {
  const nameInp = $('player-name-input');
  if (nameInp) {
    nameInp.value = O.name;
    nameInp.addEventListener('change', () => {
      O.name = saveName(nameInp.value);
      nameInp.value = O.name;
    });
  }

  const lbBtns = ['lb-open-btn', 'gate-lb-btn', 'spec-lb-btn', 'over-lb-btn', 'win-lb-btn'];
  lbBtns.forEach((id) => {
    const b = $(id);
    if (b) b.addEventListener('click', openLeaderboard);
  });
  const lbClose = $('lb-close-btn');
  if (lbClose) lbClose.addEventListener('click', closeLeaderboard);

  document.querySelectorAll('.lb-tab').forEach((t) => {
    t.addEventListener('click', () => {
      O.lbFilter = t.dataset.dev || 'all';
      renderLeaderboard();
      if (O.online) {
        api('/api/leaderboard?device=' + encodeURIComponent(O.lbFilter)).then((r) => {
          if (r.ok && r.data && Array.isArray(r.data.leaderboard)) renderLeaderboard(r.data.leaderboard);
        }).catch(() => {});
      }
    });
  });

  const watchBtn = $('watch-live-btn');
  if (watchBtn) watchBtn.addEventListener('click', openWatchPickerOrSpectator);

  const specClose = $('spec-close-btn');
  if (specClose) specClose.addEventListener('click', closeSpectator);

  const specPrev = $('spec-prev-btn');
  if (specPrev) specPrev.addEventListener('click', () => cycleSpectator(-1));
  const specNext = $('spec-next-btn');
  if (specNext) specNext.addEventListener('click', () => cycleSpectator(1));

  const leaveBtn = $('leave-seat-btn');
  if (leaveBtn) leaveBtn.addEventListener('click', leaveSeat);

  const wlForm = $('waitlist-form');
  if (wlForm) wlForm.addEventListener('submit', joinWaitlistSubmit);

  const claimBtn = $('invite-claim-btn');
  if (claimBtn) claimBtn.addEventListener('click', claimCurrentInvite);

  const recBtn = $('recbtn');
  if (recBtn) recBtn.addEventListener('click', () => toggleRecording('game'));

  const specRecBtn = $('spec-recbtn');
  if (specRecBtn) specRecBtn.addEventListener('click', () => toggleRecording('spec'));

  window.addEventListener('keydown', (e) => {
    if (O.specOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      cycleSpectator(e.key === 'ArrowRight' ? 1 : -1);
    }
    if (e.key === 'Escape') {
      if (O.lbOpen) closeLeaderboard();
      else if (O.specOpen) closeSpectator();
    }
  });

  window.addEventListener('dragonrun:runend', (e) => {
    if (O.rec.active && O.rec.source === 'game') {
      stopRecording();
    }
    submitScore(e.detail);
  });
}

function cycleSpectator(dir) {
  const list = O.lobby.players || [];
  if (!list.length) return;
  const idx = list.findIndex((p) => p.id === O.specTargetId);
  const next = list[(idx + dir + list.length) % list.length];
  if (next) selectSpectateTarget(next.id);
}

// ============================================================ Boot
bindOnlineUI();
renderOnlineBar();
startLoops();

if (O.online) {
  const params = new URLSearchParams(location.search);
  const inviteTok = params.get('invite') || '';
  joinArena(inviteTok);
}
})();
