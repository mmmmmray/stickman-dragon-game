/**
 * Dragon Run — Cloudflare Worker + GameLobby Durable Object
 * Strict 10-player cap, FIFO waitlist + Brevo 5-min email invites, live WS spectating & global leaderboard.
 */
const MAX_PLAYERS = 10, SESSION_TTL = 40_000, WS_GRACE = 8_000, INVITE_TTL = 300_000, MAX_LB = 50, MAX_WL = 500;
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const cleanName = (r, fb = "Slayer") => String(r || "").replace(/[<>&"'`\r\n\t]/g, "").trim().slice(0, 18) || fb;
const cleanDev = (r) => (r === "mobile" ? "mobile" : "pc");
const cleanEmail = (r) => { const e = String(r || "").trim().toLowerCase(); return e.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null; };
const makeToken = () => crypto.randomUUID().replace(/-/g, "");
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const makeSession = (id, name, device, charId, now) => ({
  id, name, device, charId, joinedAt: now, lastSeen: now,
  state: "title", level: 1, score: 0, hp: 100, maxHp: 100, dragonHp: 100, dragonMax: 100, combo: 0, anomaly: "",
});

const summarize = (s, frames) => ({
  id: s.id, name: s.name, device: s.device, charId: s.charId || "default",
  state: s.state || "title", level: s.level || 1, score: s.score || 0,
  hp: s.hp ?? 100, maxHp: s.maxHp ?? 100, dragonHp: s.dragonHp ?? 100, dragonMax: s.dragonMax ?? 100,
  combo: s.combo || 0, anomaly: s.anomaly || "", joinedAt: s.joinedAt, hasFrame: frames ? frames.has(s.id) : false,
});

function applyStats(s, st) {
  if (!st) return;
  if (st.state) s.state = String(st.state).slice(0, 16);
  if (st.charId) s.charId = String(st.charId).slice(0, 16);
  if (Number.isFinite(st.level)) s.level = Math.max(1, Math.min(999, Math.round(st.level)));
  if (Number.isFinite(st.score)) s.score = Math.max(0, Math.round(st.score));
  if (Number.isFinite(st.hp)) s.hp = Math.max(0, Math.round(st.hp));
  if (Number.isFinite(st.maxHp)) s.maxHp = Math.max(1, Math.round(st.maxHp));
  if (Number.isFinite(st.dragonHp)) s.dragonHp = Math.max(0, Math.round(st.dragonHp));
  if (Number.isFinite(st.dragonMax)) s.dragonMax = Math.max(1, Math.round(st.dragonMax));
  if (Number.isFinite(st.combo)) s.combo = Math.max(0, Math.round(st.combo));
  if (typeof st.anomaly === "string") s.anomaly = st.anomaly.slice(0, 32);
}

export class GameLobby {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.ready = false;
    this.sessions = new Map(); this.frames = new Map(); this.waitlist = [];
    this.invites = new Map(); this.leaderboard = []; this.lastBroadcast = 0;
    this.publicOrigin = "https://stickman-dragon-game.murray-games.workers.dev";
    this.ctx.blockConcurrencyWhile(() => this.loadState());
  }

  async loadState() {
    if (this.ready) return;
    const st = await this.ctx.storage.get(["sessions", "waitlist", "invites", "leaderboard", "publicOrigin", "dailyCrown"]);
    this.sessions = new Map((st.get("sessions") || []).map((s) => [s.id, s]));
    this.waitlist = st.get("waitlist") || [];
    this.invites = new Map((st.get("invites") || []).map((i) => [i.token, i]));
    this.leaderboard = st.get("leaderboard") || [];
    this.dailyCrown = st.get("dailyCrown") || null;
    if (st.get("publicOrigin")) this.publicOrigin = st.get("publicOrigin");
    this.ready = true;
  }

  async save(saveLb = false) {
    const b = { sessions: [...this.sessions.values()], waitlist: this.waitlist, invites: [...this.invites.values()], publicOrigin: this.publicOrigin };
    if (saveLb) { b.leaderboard = this.leaderboard; b.dailyCrown = this.dailyCrown || null; }
    await this.ctx.storage.put(b);
  }

  emailConfigured() { return Boolean(this.env?.BREVO_API_KEY && this.env?.BREVO_SENDER_EMAIL); }

  syncOrigin(req) {
    if (this.env?.PUBLIC_URL) return (this.publicOrigin = String(this.env.PUBLIC_URL).replace(/\/+$/, ""));
    try { const o = new URL(req.url).origin; if (o && o !== "null") this.publicOrigin = o; } catch (_) {}
    return this.publicOrigin;
  }

  inviteUrl(tok) { return `${this.publicOrigin}/?invite=${encodeURIComponent(tok)}`; }

  async sendBrevoInvite(entry, token) {
    const url = this.inviteUrl(token), key = this.env?.BREVO_API_KEY, from = this.env?.BREVO_SENDER_EMAIL;
    if (!key || !from) return { sent: false, error: "Brevo not configured", url };
    const html = `<div style="font-family:system-ui,sans-serif;background:#1a0602;color:#fff4dc;padding:26px;border-radius:14px;max-width:520px;margin:0 auto;border:2px solid #ff8c2a"><h1 style="margin:0 0 10px;color:#ffd24a">🐉 Your Dragon Run Spot Is Open!</h1><p>Hey <b>${esc(entry.name || "Dragon Slayer")}</b>, a seat just opened and is held exclusively for you for <b>5 minutes</b>.</p><p style="text-align:center;margin:22px 0"><a href="${url}" style="display:inline-block;background:linear-gradient(180deg,#ff9a3c,#e03c14);color:#fff;font-weight:900;font-size:17px;padding:14px 28px;border-radius:999px;text-decoration:none">▶ PLAY DRAGON RUN NOW</a></p><p style="font-size:13px;color:#d6b08c">⏰ Open within 5 minutes or it automatically passes to the next player in line.</p></div>`;
    try {
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          sender: { name: this.env?.BREVO_SENDER_NAME || "Dragon Run", email: from },
          to: [{ email: entry.email, name: entry.name || "Dragon Slayer" }],
          subject: "🐉 Your Dragon Run spot is open! (5 minutes to join)",
          htmlContent: html,
          textContent: `Your Dragon Run spot is open! Claim within 5 minutes: ${url}`,
        }),
      });
      return r.ok ? { sent: true, error: null, url } : { sent: false, error: `Brevo HTTP ${r.status}`, url };
    } catch (e) { return { sent: false, error: String(e?.message || e), url }; }
  }

  async scheduleAlarm() {
    let earliest = Infinity;
    for (const inv of this.invites.values()) if (inv.expiresAt < earliest) earliest = inv.expiresAt;
    for (const s of this.sessions.values()) { const e = s.expiresAtOverride || (s.lastSeen + SESSION_TTL); if (e < earliest) earliest = e; }
    if (Number.isFinite(earliest)) await this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, earliest));
  }

  async reconcile(now = Date.now()) {
    let changed = false;
    for (const [id, s] of this.sessions) {
      if (now >= (s.expiresAtOverride || s.lastSeen + SESSION_TTL)) { this.sessions.delete(id); this.frames.delete(id); changed = true; }
    }
    for (const [tok, inv] of this.invites) {
      if (now >= inv.expiresAt) { this.invites.delete(tok); changed = true; this.notifyEmail(inv.email, { type: "invite_expired", email: inv.email }); }
    }
    while (this.sessions.size + this.invites.size < MAX_PLAYERS && this.waitlist.length > 0) {
      const next = this.waitlist.shift(), token = makeToken(), expiresAt = now + INVITE_TTL;
      const res = await this.sendBrevoInvite(next, token);
      this.invites.set(token, { token, email: next.email, name: next.name, device: next.device, createdAt: now, expiresAt, emailSent: res.sent, emailError: res.error });
      changed = true;
      this.notifyEmail(next.email, { type: "invite_ready", token, expiresAt, inviteUrl: res.url, emailSent: res.sent });
    }
    if (changed) { await this.save(); this.broadcastLobby(true); }
    await this.scheduleAlarm();
    return changed;
  }

  async alarm() { await this.loadState(); await this.reconcile(Date.now()); }

  getLobbyPayload() {
    const activeCount = this.sessions.size, reservedCount = this.invites.size;
    const players = [...this.sessions.values()].map((s) => summarize(s, this.frames)).sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
    const windEvent = (this.windEvent && Date.now() - this.windEvent.at < 45000) ? this.windEvent : null;
    const today = new Date().toISOString().slice(0, 10);
    const dailyCrown = (this.dailyCrown && this.dailyCrown.date === today) ? this.dailyCrown : null;
    return { maxPlayers: MAX_PLAYERS, activeCount, reservedCount, waitlistCount: this.waitlist.length, spotsLeft: Math.max(0, MAX_PLAYERS - activeCount - reservedCount), emailConfigured: this.emailConfigured(), players, leaderboard: this.leaderboard, windEvent, dailyCrown };
  }

  send(ws, msg) { try { ws.send(typeof msg === "string" ? msg : JSON.stringify(msg)); } catch (_) {} }

  broadcastLobby(force = false) {
    const now = Date.now();
    if (!force && now - this.lastBroadcast < 900) return;
    this.lastBroadcast = now;
    const raw = JSON.stringify({ type: "lobby", lobby: this.getLobbyPayload() });
    for (const ws of this.ctx.getWebSockets()) this.send(ws, raw);
  }

  notifyEmail(email, payload) {
    if (!email) return;
    const target = email.toLowerCase(), raw = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() || {};
      if (att.waitlistEmail === target) this.send(ws, raw);
    }
  }

  forwardFrame(playerId, frame, summary) {
    const raw = JSON.stringify({ type: "spectate_frame", playerId, player: summary, frame });
    for (const ws of this.ctx.getWebSockets()) {
      if ((ws.deserializeAttachment() || {}).watchId === playerId) this.send(ws, raw);
    }
  }

  findInvite(email) { const lo = email.toLowerCase(); for (const i of this.invites.values()) if (i.email === lo) return i; return null; }

  handleWebSocket(url) {
    const [client, server] = Object.values(new WebSocketPair());
    const role = url.searchParams.get("role") === "player" ? "player" : "spectator";
    const sessionId = url.searchParams.get("sessionId") || "", watchId = url.searchParams.get("watchId") || "";
    const waitlistEmail = cleanEmail(url.searchParams.get("email") || "") || "";
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role, sessionId, watchId, waitlistEmail });
    if (role === "player" && this.sessions.has(sessionId)) { const s = this.sessions.get(sessionId); s.lastSeen = Date.now(); delete s.expiresAtOverride; }
    this.send(server, { type: "lobby", lobby: this.getLobbyPayload() });
    if (watchId && this.frames.has(watchId) && this.sessions.has(watchId)) {
      this.send(server, { type: "spectate_frame", playerId: watchId, player: summarize(this.sessions.get(watchId), this.frames), frame: this.frames.get(watchId) });
    }
    if (waitlistEmail) {
      const inv = this.findInvite(waitlistEmail);
      if (inv && Date.now() < inv.expiresAt) this.send(server, { type: "invite_ready", token: inv.token, expiresAt: inv.expiresAt, inviteUrl: this.inviteUrl(inv.token), emailSent: inv.emailSent });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    await this.loadState();
    let d; try { d = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message)); } catch (_) { return; }
    const att = ws.deserializeAttachment() || {}, now = Date.now();
    if (d.type === "ping") {
      if (att.role === "player" && this.sessions.has(att.sessionId)) { const s = this.sessions.get(att.sessionId); s.lastSeen = now; delete s.expiresAtOverride; }
      return this.send(ws, { type: "pong", now });
    }
    if (d.type === "watch") {
      att.watchId = typeof d.targetId === "string" ? d.targetId : ""; ws.serializeAttachment(att);
      if (att.watchId && this.frames.has(att.watchId) && this.sessions.has(att.watchId)) {
        this.send(ws, { type: "spectate_frame", playerId: att.watchId, player: summarize(this.sessions.get(att.watchId), this.frames), frame: this.frames.get(att.watchId) });
      }
      return;
    }
    if (d.type === "waitlist_email") {
      att.waitlistEmail = cleanEmail(d.email) || ""; ws.serializeAttachment(att);
      const inv = att.waitlistEmail && this.findInvite(att.waitlistEmail);
      if (inv && now < inv.expiresAt) this.send(ws, { type: "invite_ready", token: inv.token, expiresAt: inv.expiresAt, inviteUrl: this.inviteUrl(inv.token), emailSent: inv.emailSent });
      return;
    }
    if (d.type === "frame" && att.role === "player" && att.sessionId) {
      const s = this.sessions.get(att.sessionId);
      if (!s) return this.send(ws, { type: "session_lost" });
      s.lastSeen = now; delete s.expiresAtOverride;
      if (d.name) s.name = cleanName(d.name, s.name);
      if (d.device) s.device = cleanDev(d.device);
      applyStats(s, d.stats);
      if (d.frame && typeof d.frame === "object") { this.frames.set(s.id, d.frame); this.forwardFrame(s.id, d.frame, summarize(s, this.frames)); }
      this.broadcastLobby(false);
    }
  }

  async webSocketClose(ws) { await this.handleDrop(ws); }
  async webSocketError(ws) { await this.handleDrop(ws); }

  async handleDrop(ws) {
    await this.loadState();
    const att = ws.deserializeAttachment() || {};
    if (att.role !== "player" || !this.sessions.has(att.sessionId)) return;
    const stillOpen = this.ctx.getWebSockets().some((o) => o !== ws && (o.deserializeAttachment() || {}).sessionId === att.sessionId);
    if (!stillOpen) { this.sessions.get(att.sessionId).expiresAtOverride = Date.now() + WS_GRACE; await this.save(); await this.scheduleAlarm(); }
  }

  async readBody(req) { try { const t = await req.text(); return t ? JSON.parse(t) : {}; } catch (_) { return {}; } }

  async fetch(request) {
    await this.loadState();
    this.syncOrigin(request);
    const url = new URL(request.url), path = url.pathname, m = request.method, now = Date.now();

    if (path === "/api/ws") {
      if (request.headers.get("Upgrade") !== "websocket") return json({ error: "Expected WebSocket" }, 426);
      await this.reconcile(now);
      return this.handleWebSocket(url);
    }
    if (path === "/api/lobby" && m === "GET") { await this.reconcile(now); return json(this.getLobbyPayload()); }

    if (path === "/api/join" && m === "POST") {
      await this.reconcile(now);
      const b = await this.readBody(request), name = cleanName(b.name), device = cleanDev(b.device), charId = String(b.charId || "default").slice(0, 16);
      const existing = typeof b.sessionId === "string" && this.sessions.get(b.sessionId);
      if (existing) {
        Object.assign(existing, { name, device, charId, lastSeen: now }); delete existing.expiresAtOverride;
        await this.save(); await this.scheduleAlarm(); this.broadcastLobby(true);
        return json({ ok: true, status: "active", sessionId: existing.id, lobby: this.getLobbyPayload() });
      }
      const tok = typeof b.inviteToken === "string" ? b.inviteToken.trim() : "";
      if (tok) {
        const inv = this.invites.get(tok);
        if (!inv || now >= inv.expiresAt) {
          if (inv) { this.invites.delete(tok); await this.reconcile(now); }
          return json({ ok: false, status: "invite_expired", message: "That 5-minute invite expired and passed to the next player. Rejoin below!", lobby: this.getLobbyPayload() }, 410);
        }
        this.invites.delete(tok);
        const sid = makeToken();
        this.sessions.set(sid, makeSession(sid, cleanName(b.name || inv.name), b.device ? device : cleanDev(inv.device), charId, now));
        await this.save(); await this.scheduleAlarm(); this.broadcastLobby(true);
        return json({ ok: true, status: "active", claimedInvite: true, sessionId: sid, lobby: this.getLobbyPayload() });
      }
      if (this.sessions.size + this.invites.size < MAX_PLAYERS) {
        const sid = makeToken();
        this.sessions.set(sid, makeSession(sid, name, device, charId, now));
        await this.save(); await this.scheduleAlarm(); this.broadcastLobby(true);
        return json({ ok: true, status: "active", sessionId: sid, lobby: this.getLobbyPayload() });
      }
      return json({ ok: false, status: "full", message: `All ${MAX_PLAYERS} live player slots are full. Watch live or join the waitlist!`, lobby: this.getLobbyPayload() }, 409);
    }

    if (path === "/api/heartbeat" && m === "POST") {
      await this.reconcile(now);
      const b = await this.readBody(request), s = typeof b.sessionId === "string" && this.sessions.get(b.sessionId);
      if (!s) return json({ ok: false, status: "expired", lobby: this.getLobbyPayload() }, 404);
      s.lastSeen = now; delete s.expiresAtOverride;
      if (b.name) s.name = cleanName(b.name, s.name);
      if (b.device) s.device = cleanDev(b.device);
      applyStats(s, b);
      if (b.frame && typeof b.frame === "object") { this.frames.set(s.id, b.frame); this.forwardFrame(s.id, b.frame, summarize(s, this.frames)); }
      await this.save(); await this.scheduleAlarm();
      return json({ ok: true, lobby: this.getLobbyPayload() });
    }

    if (path === "/api/leave" && m === "POST") {
      const b = await this.readBody(request);
      if (typeof b.sessionId === "string" && this.sessions.delete(b.sessionId)) { this.frames.delete(b.sessionId); await this.save(); }
      await this.reconcile(now); this.broadcastLobby(true);
      return json({ ok: true, lobby: this.getLobbyPayload() });
    }

    if (path === "/api/waitlist" && m === "POST") {
      await this.reconcile(now);
      const b = await this.readBody(request), email = cleanEmail(b.email);
      if (!email) return json({ ok: false, error: "Please enter a valid email address." }, 400);
      const name = cleanName(b.name, email.split("@")[0]), device = cleanDev(b.device);
      const inv = this.findInvite(email);
      if (inv && now < inv.expiresAt) return json({ ok: true, status: "invited", token: inv.token, expiresAt: inv.expiresAt, emailSent: inv.emailSent, position: 0, lobby: this.getLobbyPayload() });
      if (this.sessions.size + this.invites.size < MAX_PLAYERS && !this.waitlist.length) return json({ ok: true, status: "spot_open", message: "A spot just opened!", lobby: this.getLobbyPayload() });
      const idx = this.waitlist.findIndex((w) => w.email === email);
      if (idx >= 0) {
        Object.assign(this.waitlist[idx], { name, device }); await this.save();
        return json({ ok: true, status: "queued", position: idx + 1, waitlistCount: this.waitlist.length, emailConfigured: this.emailConfigured(), lobby: this.getLobbyPayload() });
      }
      if (this.waitlist.length >= MAX_WL) return json({ ok: false, error: "Waitlist is full." }, 429);
      this.waitlist.push({ id: makeToken(), email, name, device, joinedAt: now });
      await this.save(); this.broadcastLobby(true);
      return json({ ok: true, status: "queued", position: this.waitlist.length, waitlistCount: this.waitlist.length, emailConfigured: this.emailConfigured(), lobby: this.getLobbyPayload() });
    }

    if (path === "/api/waitlist/status" && m === "GET") {
      await this.reconcile(now);
      const email = cleanEmail(url.searchParams.get("email") || "");
      if (!email) return json({ ok: false, error: "Invalid email" }, 400);
      const inv = this.findInvite(email);
      if (inv && now < inv.expiresAt) return json({ ok: true, status: "invited", token: inv.token, expiresAt: inv.expiresAt, emailSent: inv.emailSent, position: 0, lobby: this.getLobbyPayload() });
      const idx = this.waitlist.findIndex((w) => w.email === email);
      return idx >= 0
        ? json({ ok: true, status: "queued", position: idx + 1, waitlistCount: this.waitlist.length, lobby: this.getLobbyPayload() })
        : json({ ok: true, status: "none", spotsLeft: Math.max(0, MAX_PLAYERS - this.sessions.size - this.invites.size), lobby: this.getLobbyPayload() });
    }

    if (path === "/api/spectate" && m === "GET") {
      await this.reconcile(now);
      const s = this.sessions.get(url.searchParams.get("id") || "");
      return s ? json({ ok: true, player: summarize(s, this.frames), frame: this.frames.get(s.id) || null }) : json({ ok: false, error: "Player inactive", lobby: this.getLobbyPayload() }, 404);
    }

    if (path === "/api/leaderboard" && m === "GET") {
      const dev = url.searchParams.get("device") || "all";
      const today = new Date(now).toISOString().slice(0, 10);
      const dailyCrown = (this.dailyCrown && this.dailyCrown.date === today) ? this.dailyCrown : null;
      return json({ ok: true, device: dev, dailyCrown, leaderboard: (dev === "pc" || dev === "mobile") ? this.leaderboard.filter((e) => e.device === dev) : this.leaderboard });
    }

    if (path === "/api/leaderboard" && m === "POST") {
      const b = await this.readBody(request), score = Math.round(Number(b.score) || 0), level = Math.max(1, Math.min(999, Math.round(Number(b.level) || 1)));
      if (!Number.isFinite(score) || score < 0 || score > 50_000_000) return json({ ok: false, error: "Invalid score" }, 400);
      const today = new Date(now).toISOString().slice(0, 10);
      const entry = { id: makeToken(), name: cleanName(b.name), score, level, charId: String(b.charId || "default").slice(0, 16), device: cleanDev(b.device), diff: b.diff === "hard" ? "hard" : "normal", victory: Boolean(b.victory), daily: Boolean(b.daily), date: new Date(now).toISOString() };
      this.leaderboard.push(entry);
      this.leaderboard.sort((a, b2) => b2.score - a.score || b2.level - a.level);
      if (this.leaderboard.length > MAX_LB) this.leaderboard.length = MAX_LB;
      if (entry.daily && (!this.dailyCrown || this.dailyCrown.date !== today || entry.score > this.dailyCrown.score)) {
        this.dailyCrown = { name: entry.name, score: entry.score, level: entry.level, date: today };
      }
      if (entry.victory && entry.level >= 15) this.windEvent = { id: entry.id, by: entry.name, level: entry.level, at: now };
      await this.save(true); this.broadcastLobby(true);
      const rank = this.leaderboard.findIndex((e) => e.id === entry.id) + 1;
      const dailyCrown = (this.dailyCrown && this.dailyCrown.date === today) ? this.dailyCrown : null;
      return json({ ok: true, rank: rank || null, entry, dailyCrown, leaderboard: this.leaderboard });
    }

    return json({ error: "Not found" }, 404);
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname.startsWith("/api/")) {
      return env.GAME_LOBBY.get(env.GAME_LOBBY.idFromName("global-volcanic-arena-v1")).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
