/**
 * Dragon Run — Cloudflare Worker + Durable Object (GameLobby)
 *
 * Features:
 *  - Strict 10-player concurrency cap (active sessions + 5-min reserved invites <= 10)
 *  - FIFO Waitlist Queue with Brevo email notifications & 5-minute exclusive invite links
 *  - Automatic Durable Object Alarms to expire idle sessions & unclaimed 5-min invites
 *    and immediately promote + email the next person in line
 *  - Real-time Live Spectator streaming via Hibernatable WebSockets (+ HTTP fallback)
 *  - Global Persistent Leaderboard with Mobile / PC device badges & platform filters
 */

const MAX_PLAYERS = 10;
const SESSION_TIMEOUT_MS = 40_000;
const WS_DISCONNECT_GRACE_MS = 8_000;
const INVITE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_LEADERBOARD = 50;
const MAX_WAITLIST = 500;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function cleanName(raw, fallback = "Slayer") {
  const s = String(raw || "")
    .replace(/[<>&"'`\r\n\t]/g, "")
    .trim()
    .slice(0, 18);
  return s || fallback;
}

function cleanDevice(raw) {
  return raw === "mobile" ? "mobile" : "pc";
}

function cleanEmail(raw) {
  const e = String(raw || "").trim().toLowerCase();
  if (e.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return null;
  return e;
}

function makeToken() {
  return crypto.randomUUID().replace(/-/g, "");
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export class GameLobby {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.ready = false;
    this.sessions = new Map(); // id -> session metadata
    this.frames = new Map(); // id -> latest live arena snapshot (in-memory only)
    this.waitlist = []; // FIFO: [{ id, email, name, device, joinedAt }]
    this.invites = new Map(); // token -> { token, email, name, device, createdAt, expiresAt, emailSent, emailError }
    this.leaderboard = []; // sorted top 50
    this.publicOrigin = "https://stickman-dragon-game.murray-games.workers.dev";
    this.lastLobbyBroadcast = 0;

    this.ctx.blockConcurrencyWhile(async () => {
      await this.loadState();
    });
  }

  async loadState() {
    if (this.ready) return;
    const stored = await this.ctx.storage.get([
      "sessions",
      "waitlist",
      "invites",
      "leaderboard",
      "publicOrigin",
    ]);
    const sessArr = stored.get("sessions") || [];
    this.sessions = new Map(sessArr.map((s) => [s.id, s]));
    this.waitlist = stored.get("waitlist") || [];
    const invArr = stored.get("invites") || [];
    this.invites = new Map(invArr.map((inv) => [inv.token, inv]));
    this.leaderboard = stored.get("leaderboard") || [];
    if (stored.get("publicOrigin")) {
      this.publicOrigin = stored.get("publicOrigin");
    }
    this.ready = true;
  }

  async saveCoreState({ saveLeaderboard = false } = {}) {
    const batch = {
      sessions: Array.from(this.sessions.values()),
      waitlist: this.waitlist,
      invites: Array.from(this.invites.values()),
      publicOrigin: this.publicOrigin,
    };
    if (saveLeaderboard) {
      batch.leaderboard = this.leaderboard;
    }
    await this.ctx.storage.put(batch);
  }

  emailConfigured() {
    return Boolean(this.env && this.env.BREVO_API_KEY && this.env.BREVO_SENDER_EMAIL);
  }

  getOrigin(request) {
    if (this.env && this.env.PUBLIC_URL) {
      return String(this.env.PUBLIC_URL).replace(/\/+$/, "");
    }
    if (request) {
      try {
        const u = new URL(request.url);
        if (u.origin && u.origin !== "null") {
          this.publicOrigin = u.origin;
          return u.origin;
        }
      } catch (_) {
        /* ignore */
      }
    }
    return this.publicOrigin;
  }

  async sendBrevoInviteEmail(entry, token, expiresAt) {
    const apiKey = this.env && this.env.BREVO_API_KEY;
    const senderEmail = this.env && this.env.BREVO_SENDER_EMAIL;
    const senderName = (this.env && this.env.BREVO_SENDER_NAME) || "Dragon Run";
    const inviteUrl = `${this.publicOrigin}/?invite=${encodeURIComponent(token)}`;

    if (!apiKey || !senderEmail) {
      return {
        sent: false,
        error: "Brevo not configured yet (missing BREVO_API_KEY or BREVO_SENDER_EMAIL)",
        inviteUrl,
      };
    }

    const playerName = escapeHtml(entry.name || "Dragon Slayer");
    const htmlContent = `
      <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#1a0602;color:#fff4dc;padding:28px;border-radius:14px;max-width:520px;margin:0 auto;border:2px solid #ff8c2a;">
        <h1 style="margin:0 0 10px;color:#ffd24a;font-size:26px;">🐉 Your Dragon Run Spot Is Open!</h1>
        <p style="font-size:15px;line-height:1.5;color:#ffe6bd;">
          Hey <b>${playerName}</b>, one of the 10 arena slots just opened up — and we're holding it exclusively for you for the next <b>5 minutes</b>!
        </p>
        <p style="margin:22px 0;text-align:center;">
          <a href="${inviteUrl}" style="display:inline-block;background:linear-gradient(180deg,#ff9a3c,#e03c14);color:#ffffff;font-weight:900;font-size:17px;padding:14px 28px;border-radius:999px;text-decoration:none;letter-spacing:0.5px;">
            ▶ PLAY DRAGON RUN NOW
          </a>
        </p>
        <p style="font-size:13px;line-height:1.5;color:#d6b08c;">
          ⏰ <b>Important:</b> Open this link within <b>5 minutes</b>. If you don't claim it in time, the spot automatically passes to the next player in the waitlist.
        </p>
        <p style="font-size:11px;color:#9d7b5e;word-break:break-all;">
          Direct link: <a href="${inviteUrl}" style="color:#ffd24a;">${inviteUrl}</a>
        </p>
      </div>
    `;

    try {
      const resp = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: entry.email, name: entry.name || "Dragon Slayer" }],
          subject: "🐉 Your Dragon Run spot is open! (5 minutes to join)",
          htmlContent,
          textContent: `Your Dragon Run spot is open! Open this link within 5 minutes to claim your seat before it passes to the next player: ${inviteUrl}`,
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => "");
        return { sent: false, error: `Brevo HTTP ${resp.status}: ${errText.slice(0, 180)}`, inviteUrl };
      }
      return { sent: true, error: null, inviteUrl };
    } catch (err) {
      return { sent: false, error: String(err && err.message ? err.message : err), inviteUrl };
    }
  }

  async scheduleNextAlarm() {
    let earliest = Infinity;
    for (const inv of this.invites.values()) {
      if (inv.expiresAt < earliest) earliest = inv.expiresAt;
    }
    for (const s of this.sessions.values()) {
      const exp = (s.expiresAtOverride || s.lastSeen + SESSION_TIMEOUT_MS);
      if (exp < earliest) earliest = exp;
    }
    if (Number.isFinite(earliest)) {
      const target = Math.max(Date.now() + 1000, earliest);
      await this.ctx.storage.setAlarm(target);
    }
  }

  async reconcile(now = Date.now()) {
    let changed = false;

    // 1. Expire timed-out active sessions
    for (const [id, s] of this.sessions.entries()) {
      const exp = s.expiresAtOverride || (s.lastSeen + SESSION_TIMEOUT_MS);
      if (now >= exp) {
        this.sessions.delete(id);
        this.frames.delete(id);
        changed = true;
      }
    }

    // 2. Expire unclaimed 5-minute invites
    for (const [token, inv] of this.invites.entries()) {
      if (now >= inv.expiresAt) {
        this.invites.delete(token);
        changed = true;
        this.notifyWaitlistEmail(inv.email, {
          type: "invite_expired",
          email: inv.email,
        });
      }
    }

    // 3. Promote next person(s) in waitlist whenever capacity opens up
    while (this.sessions.size + this.invites.size < MAX_PLAYERS && this.waitlist.length > 0) {
      const next = this.waitlist.shift();
      const token = makeToken();
      const expiresAt = now + INVITE_TTL_MS;
      const emailRes = await this.sendBrevoInviteEmail(next, token, expiresAt);
      const inviteObj = {
        token,
        email: next.email,
        name: next.name,
        device: next.device,
        createdAt: now,
        expiresAt,
        emailSent: emailRes.sent,
        emailError: emailRes.error,
      };
      this.invites.set(token, inviteObj);
      changed = true;

      // Also push live notification if they're currently spectating on the page
      this.notifyWaitlistEmail(next.email, {
        type: "invite_ready",
        token,
        expiresAt,
        inviteUrl: emailRes.inviteUrl,
        emailSent: emailRes.sent,
      });
    }

    if (changed) {
      await this.saveCoreState();
      this.broadcastLobbyState(true);
    }
    await this.scheduleNextAlarm();
    return changed;
  }

  async alarm() {
    await this.loadState();
    await this.reconcile(Date.now());
  }

  getPlayersSummary() {
    const out = [];
    for (const s of this.sessions.values()) {
      out.push({
        id: s.id,
        name: s.name,
        device: s.device,
        charId: s.charId || "default",
        state: s.state || "title",
        level: s.level || 1,
        score: s.score || 0,
        hp: s.hp ?? 100,
        maxHp: s.maxHp ?? 100,
        dragonHp: s.dragonHp ?? 100,
        dragonMax: s.dragonMax ?? 100,
        combo: s.combo || 0,
        anomaly: s.anomaly || "",
        joinedAt: s.joinedAt,
        hasFrame: this.frames.has(s.id),
      });
    }
    out.sort((a, b) => (b.score || 0) - (a.score || 0) || a.joinedAt - b.joinedAt);
    return out;
  }

  getLobbyPayload() {
    const activeCount = this.sessions.size;
    const reservedCount = this.invites.size;
    const spotsLeft = Math.max(0, MAX_PLAYERS - activeCount - reservedCount);
    return {
      maxPlayers: MAX_PLAYERS,
      activeCount,
      reservedCount,
      waitlistCount: this.waitlist.length,
      spotsLeft,
      emailConfigured: this.emailConfigured(),
      players: this.getPlayersSummary(),
      leaderboard: this.leaderboard,
    };
  }

  safeSend(ws, payload) {
    try {
      ws.send(typeof payload === "string" ? payload : JSON.stringify(payload));
    } catch (_) {
      /* ignore closed socket */
    }
  }

  broadcastLobbyState(force = false) {
    const now = Date.now();
    if (!force && now - this.lastLobbyBroadcast < 900) return;
    this.lastLobbyBroadcast = now;
    const msg = JSON.stringify({ type: "lobby", lobby: this.getLobbyPayload() });
    for (const ws of this.ctx.getWebSockets()) {
      this.safeSend(ws, msg);
    }
  }

  notifyWaitlistEmail(email, payload) {
    if (!email) return;
    const target = email.toLowerCase();
    const msg = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() || {};
      if (att.waitlistEmail && att.waitlistEmail.toLowerCase() === target) {
        this.safeSend(ws, msg);
      }
    }
  }

  forwardFrameToSpectators(playerId, frame, summary) {
    const msg = JSON.stringify({
      type: "spectate_frame",
      playerId,
      player: summary,
      frame,
    });
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() || {};
      if (att.watchId === playerId) {
        this.safeSend(ws, msg);
      }
    }
  }

  findInviteByEmail(email) {
    const lower = email.toLowerCase();
    for (const inv of this.invites.values()) {
      if (inv.email === lower) return inv;
    }
    return null;
  }

  async handleWebSocket(request, url) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const role = url.searchParams.get("role") === "player" ? "player" : "spectator";
    const sessionId = url.searchParams.get("sessionId") || "";
    const watchId = url.searchParams.get("watchId") || "";
    const waitlistEmail = cleanEmail(url.searchParams.get("email") || "") || "";

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role, sessionId, watchId, waitlistEmail });

    // Clear any short disconnect grace if player reconnected
    if (role === "player" && sessionId && this.sessions.has(sessionId)) {
      const s = this.sessions.get(sessionId);
      s.lastSeen = Date.now();
      delete s.expiresAtOverride;
    }

    // Send initial lobby snapshot
    this.safeSend(server, { type: "lobby", lobby: this.getLobbyPayload() });

    // If watching a specific player, send their latest frame immediately
    if (watchId && this.frames.has(watchId)) {
      const s = this.sessions.get(watchId);
      if (s) {
        this.safeSend(server, {
          type: "spectate_frame",
          playerId: watchId,
          player: {
            id: s.id,
            name: s.name,
            device: s.device,
            charId: s.charId,
            state: s.state,
            level: s.level,
            score: s.score,
            hp: s.hp,
            maxHp: s.maxHp,
            dragonHp: s.dragonHp,
            dragonMax: s.dragonMax,
            combo: s.combo,
            anomaly: s.anomaly,
          },
          frame: this.frames.get(watchId),
        });
      }
    }

    // If waitlisted user already has an active invite, push it right away
    if (waitlistEmail) {
      const inv = this.findInviteByEmail(waitlistEmail);
      if (inv && Date.now() < inv.expiresAt) {
        this.safeSend(server, {
          type: "invite_ready",
          token: inv.token,
          expiresAt: inv.expiresAt,
          inviteUrl: `${this.publicOrigin}/?invite=${encodeURIComponent(inv.token)}`,
          emailSent: inv.emailSent,
        });
      }
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    await this.loadState();
    let data;
    try {
      data = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message));
    } catch (_) {
      return;
    }
    const att = ws.deserializeAttachment() || {};
    const now = Date.now();

    if (data.type === "ping") {
      if (att.role === "player" && att.sessionId && this.sessions.has(att.sessionId)) {
        const s = this.sessions.get(att.sessionId);
        s.lastSeen = now;
        delete s.expiresAtOverride;
      }
      this.safeSend(ws, { type: "pong", now });
      return;
    }

    if (data.type === "watch") {
      const targetId = typeof data.targetId === "string" ? data.targetId : "";
      att.watchId = targetId;
      ws.serializeAttachment(att);
      if (targetId && this.frames.has(targetId) && this.sessions.has(targetId)) {
        const s = this.sessions.get(targetId);
        this.safeSend(ws, {
          type: "spectate_frame",
          playerId: targetId,
          player: {
            id: s.id,
            name: s.name,
            device: s.device,
            charId: s.charId,
            state: s.state,
            level: s.level,
            score: s.score,
            hp: s.hp,
            maxHp: s.maxHp,
            dragonHp: s.dragonHp,
            dragonMax: s.dragonMax,
            combo: s.combo,
            anomaly: s.anomaly,
          },
          frame: this.frames.get(targetId),
        });
      }
      return;
    }

    if (data.type === "waitlist_email") {
      const email = cleanEmail(data.email);
      att.waitlistEmail = email || "";
      ws.serializeAttachment(att);
      if (email) {
        const inv = this.findInviteByEmail(email);
        if (inv && now < inv.expiresAt) {
          this.safeSend(ws, {
            type: "invite_ready",
            token: inv.token,
            expiresAt: inv.expiresAt,
            inviteUrl: `${this.publicOrigin}/?invite=${encodeURIComponent(inv.token)}`,
            emailSent: inv.emailSent,
          });
        }
      }
      return;
    }

    if (data.type === "frame" && att.role === "player" && att.sessionId) {
      const s = this.sessions.get(att.sessionId);
      if (!s) {
        this.safeSend(ws, { type: "session_lost" });
        return;
      }
      s.lastSeen = now;
      delete s.expiresAtOverride;
      if (data.name) s.name = cleanName(data.name, s.name);
      if (data.device) s.device = cleanDevice(data.device);
      if (data.stats) {
        const st = data.stats;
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
      if (data.frame && typeof data.frame === "object") {
        this.frames.set(s.id, data.frame);
        this.forwardFrameToSpectators(
          s.id,
          data.frame,
          {
            id: s.id,
            name: s.name,
            device: s.device,
            charId: s.charId,
            state: s.state,
            level: s.level,
            score: s.score,
            hp: s.hp,
            maxHp: s.maxHp,
            dragonHp: s.dragonHp,
            dragonMax: s.dragonMax,
            combo: s.combo,
            anomaly: s.anomaly,
          }
        );
      }
      this.broadcastLobbyState(false);
    }
  }

  async webSocketClose(ws) {
    await this.handleSocketDrop(ws);
  }

  async webSocketError(ws) {
    await this.handleSocketDrop(ws);
  }

  async handleSocketDrop(ws) {
    await this.loadState();
    const att = ws.deserializeAttachment() || {};
    if (att.role === "player" && att.sessionId && this.sessions.has(att.sessionId)) {
      // Check if another socket is still open for this same sessionId
      let stillConnected = false;
      for (const other of this.ctx.getWebSockets()) {
        if (other === ws) continue;
        const oa = other.deserializeAttachment() || {};
        if (oa.role === "player" && oa.sessionId === att.sessionId) {
          stillConnected = true;
          break;
        }
      }
      if (!stillConnected) {
        const s = this.sessions.get(att.sessionId);
        // Short 8s grace for accidental Wi-Fi blip; explicit /api/leave frees immediately
        s.expiresAtOverride = Date.now() + WS_DISCONNECT_GRACE_MS;
        await this.saveCoreState();
        await this.scheduleNextAlarm();
      }
    }
  }

  async readBody(request) {
    try {
      const txt = await request.text();
      if (!txt) return {};
      return JSON.parse(txt);
    } catch (_) {
      return {};
    }
  }

  async fetch(request) {
    await this.loadState();
    this.getOrigin(request);
    const url = new URL(request.url);
    const path = url.pathname;
    const now = Date.now();

    if (path === "/api/ws") {
      if (request.headers.get("Upgrade") !== "websocket") {
        return json({ error: "Expected WebSocket upgrade" }, 426);
      }
      await this.reconcile(now);
      return this.handleWebSocket(request, url);
    }

    if (path === "/api/lobby" && request.method === "GET") {
      await this.reconcile(now);
      return json(this.getLobbyPayload());
    }

    if (path === "/api/join" && request.method === "POST") {
      await this.reconcile(now);
      const body = await this.readBody(request);
      const name = cleanName(body.name, "Slayer");
      const device = cleanDevice(body.device);
      const charId = String(body.charId || "default").slice(0, 16);
      const existingId = typeof body.sessionId === "string" ? body.sessionId : "";
      const inviteToken = typeof body.inviteToken === "string" ? body.inviteToken.trim() : "";

      // Re-attach existing active session
      if (existingId && this.sessions.has(existingId)) {
        const s = this.sessions.get(existingId);
        s.name = name;
        s.device = device;
        s.charId = charId;
        s.lastSeen = now;
        delete s.expiresAtOverride;
        await this.saveCoreState();
        await this.scheduleNextAlarm();
        this.broadcastLobbyState(true);
        return json({
          ok: true,
          status: "active",
          sessionId: s.id,
          lobby: this.getLobbyPayload(),
        });
      }

      // Claim a 5-minute exclusive waitlist invite token
      if (inviteToken) {
        const inv = this.invites.get(inviteToken);
        if (!inv || now >= inv.expiresAt) {
          if (inv) {
            this.invites.delete(inviteToken);
            await this.reconcile(now);
          }
          return json(
            {
              ok: false,
              status: "invite_expired",
              message:
                "That 5-minute invite link expired and passed to the next player. Rejoin the waitlist below!",
              lobby: this.getLobbyPayload(),
            },
            410
          );
        }
        this.invites.delete(inviteToken);
        const sessionId = makeToken();
        this.sessions.set(sessionId, {
          id: sessionId,
          name: cleanName(body.name || inv.name, "Slayer"),
          device: body.device ? device : cleanDevice(inv.device),
          charId,
          joinedAt: now,
          lastSeen: now,
          state: "title",
          level: 1,
          score: 0,
          hp: 100,
          maxHp: 100,
          dragonHp: 100,
          dragonMax: 100,
          combo: 0,
          anomaly: "",
        });
        await this.saveCoreState();
        await this.scheduleNextAlarm();
        this.broadcastLobbyState(true);
        return json({
          ok: true,
          status: "active",
          claimedInvite: true,
          sessionId,
          lobby: this.getLobbyPayload(),
        });
      }

      // Otherwise check if an open slot exists (active + reserved < 10)
      if (this.sessions.size + this.invites.size < MAX_PLAYERS) {
        const sessionId = makeToken();
        this.sessions.set(sessionId, {
          id: sessionId,
          name,
          device,
          charId,
          joinedAt: now,
          lastSeen: now,
          state: "title",
          level: 1,
          score: 0,
          hp: 100,
          maxHp: 100,
          dragonHp: 100,
          dragonMax: 100,
          combo: 0,
          anomaly: "",
        });
        await this.saveCoreState();
        await this.scheduleNextAlarm();
        this.broadcastLobbyState(true);
        return json({
          ok: true,
          status: "active",
          sessionId,
          lobby: this.getLobbyPayload(),
        });
      }

      // Arena full (10/10)
      return json(
        {
          ok: false,
          status: "full",
          message: `All ${MAX_PLAYERS} live player slots are currently full. Watch live or join the waitlist!`,
          lobby: this.getLobbyPayload(),
        },
        409
      );
    }

    if (path === "/api/heartbeat" && request.method === "POST") {
      await this.reconcile(now);
      const body = await this.readBody(request);
      const id = typeof body.sessionId === "string" ? body.sessionId : "";
      const s = this.sessions.get(id);
      if (!s) {
        return json({ ok: false, status: "expired", lobby: this.getLobbyPayload() }, 404);
      }
      s.lastSeen = now;
      delete s.expiresAtOverride;
      if (body.name) s.name = cleanName(body.name, s.name);
      if (body.device) s.device = cleanDevice(body.device);
      if (body.charId) s.charId = String(body.charId).slice(0, 16);
      if (body.state) s.state = String(body.state).slice(0, 16);
      if (Number.isFinite(body.level)) s.level = Math.max(1, Math.round(body.level));
      if (Number.isFinite(body.score)) s.score = Math.max(0, Math.round(body.score));
      if (Number.isFinite(body.hp)) s.hp = Math.max(0, Math.round(body.hp));
      if (Number.isFinite(body.maxHp)) s.maxHp = Math.max(1, Math.round(body.maxHp));
      if (Number.isFinite(body.dragonHp)) s.dragonHp = Math.max(0, Math.round(body.dragonHp));
      if (Number.isFinite(body.dragonMax)) s.dragonMax = Math.max(1, Math.round(body.dragonMax));
      if (Number.isFinite(body.combo)) s.combo = Math.max(0, Math.round(body.combo));
      if (typeof body.anomaly === "string") s.anomaly = body.anomaly.slice(0, 32);
      if (body.frame && typeof body.frame === "object") {
        this.frames.set(s.id, body.frame);
        this.forwardFrameToSpectators(s.id, body.frame, {
          id: s.id,
          name: s.name,
          device: s.device,
          charId: s.charId,
          state: s.state,
          level: s.level,
          score: s.score,
          hp: s.hp,
          maxHp: s.maxHp,
          dragonHp: s.dragonHp,
          dragonMax: s.dragonMax,
          combo: s.combo,
          anomaly: s.anomaly,
        });
      }
      await this.saveCoreState();
      await this.scheduleNextAlarm();
      return json({ ok: true, lobby: this.getLobbyPayload() });
    }

    if (path === "/api/leave" && request.method === "POST") {
      const body = await this.readBody(request);
      const id = typeof body.sessionId === "string" ? body.sessionId : "";
      if (id && this.sessions.has(id)) {
        this.sessions.delete(id);
        this.frames.delete(id);
        await this.saveCoreState();
      }
      // Immediately promote & email next person in waitlist!
      await this.reconcile(now);
      this.broadcastLobbyState(true);
      return json({ ok: true, lobby: this.getLobbyPayload() });
    }

    if (path === "/api/waitlist" && request.method === "POST") {
      await this.reconcile(now);
      const body = await this.readBody(request);
      const email = cleanEmail(body.email);
      if (!email) {
        return json({ ok: false, error: "Please enter a valid email address." }, 400);
      }
      const name = cleanName(body.name, email.split("@")[0]);
      const device = cleanDevice(body.device);

      // Already has an active 5-minute invite?
      const existingInv = this.findInviteByEmail(email);
      if (existingInv && now < existingInv.expiresAt) {
        return json({
          ok: true,
          status: "invited",
          token: existingInv.token,
          expiresAt: existingInv.expiresAt,
          emailSent: existingInv.emailSent,
          position: 0,
          lobby: this.getLobbyPayload(),
        });
      }

      // If a spot is actually open right now, tell client to join immediately!
      if (this.sessions.size + this.invites.size < MAX_PLAYERS && this.waitlist.length === 0) {
        return json({
          ok: true,
          status: "spot_open",
          message: "A spot just opened up! Joining now...",
          lobby: this.getLobbyPayload(),
        });
      }

      // Already queued?
      const existingIdx = this.waitlist.findIndex((w) => w.email === email);
      if (existingIdx >= 0) {
        this.waitlist[existingIdx].name = name;
        this.waitlist[existingIdx].device = device;
        await this.saveCoreState();
        return json({
          ok: true,
          status: "queued",
          position: existingIdx + 1,
          waitlistCount: this.waitlist.length,
          emailConfigured: this.emailConfigured(),
          lobby: this.getLobbyPayload(),
        });
      }

      if (this.waitlist.length >= MAX_WAITLIST) {
        return json({ ok: false, error: "Waitlist is currently full. Please try again shortly." }, 429);
      }

      this.waitlist.push({
        id: makeToken(),
        email,
        name,
        device,
        joinedAt: now,
      });
      await this.saveCoreState();
      this.broadcastLobbyState(true);
      return json({
        ok: true,
        status: "queued",
        position: this.waitlist.length,
        waitlistCount: this.waitlist.length,
        emailConfigured: this.emailConfigured(),
        lobby: this.getLobbyPayload(),
      });
    }

    if (path === "/api/waitlist/status" && request.method === "GET") {
      await this.reconcile(now);
      const email = cleanEmail(url.searchParams.get("email") || "");
      if (!email) return json({ ok: false, error: "Invalid email" }, 400);
      const inv = this.findInviteByEmail(email);
      if (inv && now < inv.expiresAt) {
        return json({
          ok: true,
          status: "invited",
          token: inv.token,
          expiresAt: inv.expiresAt,
          emailSent: inv.emailSent,
          position: 0,
          lobby: this.getLobbyPayload(),
        });
      }
      const idx = this.waitlist.findIndex((w) => w.email === email);
      if (idx >= 0) {
        return json({
          ok: true,
          status: "queued",
          position: idx + 1,
          waitlistCount: this.waitlist.length,
          lobby: this.getLobbyPayload(),
        });
      }
      return json({
        ok: true,
        status: "none",
        spotsLeft: Math.max(0, MAX_PLAYERS - this.sessions.size - this.invites.size),
        lobby: this.getLobbyPayload(),
      });
    }

    if (path === "/api/spectate" && request.method === "GET") {
      await this.reconcile(now);
      const targetId = url.searchParams.get("id") || "";
      const s = this.sessions.get(targetId);
      if (!s) {
        return json({ ok: false, error: "Player is no longer active", lobby: this.getLobbyPayload() }, 404);
      }
      return json({
        ok: true,
        player: {
          id: s.id,
          name: s.name,
          device: s.device,
          charId: s.charId,
          state: s.state,
          level: s.level,
          score: s.score,
          hp: s.hp,
          maxHp: s.maxHp,
          dragonHp: s.dragonHp,
          dragonMax: s.dragonMax,
          combo: s.combo,
          anomaly: s.anomaly,
        },
        frame: this.frames.get(s.id) || null,
      });
    }

    if (path === "/api/leaderboard" && request.method === "GET") {
      const dev = url.searchParams.get("device") || "all";
      const list =
        dev === "pc" || dev === "mobile"
          ? this.leaderboard.filter((e) => e.device === dev)
          : this.leaderboard;
      return json({ ok: true, device: dev, leaderboard: list });
    }

    if (path === "/api/leaderboard" && request.method === "POST") {
      const body = await this.readBody(request);
      const score = Math.round(Number(body.score) || 0);
      const level = Math.max(1, Math.min(999, Math.round(Number(body.level) || 1)));
      if (!Number.isFinite(score) || score < 0 || score > 50_000_000) {
        return json({ ok: false, error: "Invalid score" }, 400);
      }
      const entry = {
        id: makeToken(),
        name: cleanName(body.name, "Slayer"),
        score,
        level,
        charId: String(body.charId || "default").slice(0, 16),
        device: cleanDevice(body.device),
        diff: body.diff === "hard" ? "hard" : "normal",
        victory: Boolean(body.victory),
        date: new Date(now).toISOString(),
      };
      this.leaderboard.push(entry);
      this.leaderboard.sort((a, b) => b.score - a.score || b.level - a.level);
      if (this.leaderboard.length > MAX_LEADERBOARD) {
        this.leaderboard = this.leaderboard.slice(0, MAX_LEADERBOARD);
      }
      await this.saveCoreState({ saveLeaderboard: true });
      this.broadcastLobbyState(true);
      const rank = this.leaderboard.findIndex((e) => e.id === entry.id) + 1;
      return json({
        ok: true,
        rank: rank > 0 ? rank : null,
        entry,
        leaderboard: this.leaderboard,
      });
    }

    return json({ error: "Not found" }, 404);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      const id = env.GAME_LOBBY.idFromName("global-volcanic-arena-v1");
      const stub = env.GAME_LOBBY.get(id);
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
