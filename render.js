/* Dragon Run — Sprite atlas, 2D/3D rendering, post-FX & overlay. */
'use strict';

// ============================================================ pre-rendered sprite atlas (zero per-frame gradients!)
const SEG_PALETTES = [
  [ // Level 1: Volcanic Crimson & Gold
    ['#e02418', '#ff6446', '#7d0d08', '#ff9b52'],
    ['#ffc61a', '#fff082', '#b87200', '#ffe27a'],
  ],
  [ // Level 2: Obsidian Charcoal & Molten Gold
    ['#362f3d', '#6f627d', '#15101a', '#ff8c3a'],
    ['#ff9d1a', '#ffe36e', '#944a00', '#ffca52'],
  ],
  [ // Level 3+: Inferno Elder Violet-Crimson & White-Gold
    ['#a6144a', '#ff4f8b', '#4a0620', '#ff8c66'],
    ['#ffe066', '#fffbe0', '#b87a00', '#fff0a8'],
  ],
];
const SPR = {};
function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h); return c;
}
function buildSprites() {
  const mkGlow = (c0, c1, c2) => makeCanvas(64, 64, (g, w, h) => { g.fillStyle = rGrad(g, w / 2, h / 2, 2, w / 2, h / 2, w / 2, [0, c0, 0.5, c1, 1, c2]); g.fillRect(0, 0, w, h); });
  const GLOWS = {
    glowGold: ['rgba(255,236,120,0.65)', 'rgba(255,190,45,0.25)', 'rgba(255,160,20,0)'],
    glowOrange: ['rgba(255,190,70,0.55)', 'rgba(255,95,20,0.22)', 'rgba(255,60,10,0)'],
    glowGreen: ['rgba(120,255,165,0.75)', 'rgba(55,220,115,0.28)', 'rgba(20,180,80,0)'],
    glowCyan: ['rgba(140,245,255,0.75)', 'rgba(60,200,255,0.28)', 'rgba(20,140,220,0)'],
    glowRuby: ['rgba(255,95,120,0.8)', 'rgba(255,40,65,0.32)', 'rgba(180,10,30,0)'],
    glowPurple: ['rgba(225,155,255,0.85)', 'rgba(165,70,255,0.34)', 'rgba(90,15,180,0)'],
    glowFire: ['rgba(255,245,140,0.9)', 'rgba(255,90,15,0.55)', 'rgba(180,20,0,0)'],
    glowBullet: ['rgba(255,252,210,0.95)', 'rgba(255,195,60,0.45)', 'rgba(255,140,20,0)'],
    glowCrit: ['rgba(255,245,110,1)', 'rgba(255,195,30,0.55)', 'rgba(255,140,0,0)'],
    shadow: ['rgba(16,4,0,0.5)', 'rgba(16,4,0,0.28)', 'rgba(16,4,0,0)'],
  };
  for (const [k, v] of Object.entries(GLOWS)) SPR[k] = mkGlow(...v);
  const mkSeg = (p, ci, spine) => makeCanvas(76, 84, (g) => {
    const c = SEG_PALETTES[p][ci], cx = 38, cy = 46, r = 28;
    g.fillStyle = rGrad(g, cx - r * 0.28, cy - r * 0.35, r * 0.12, cx, cy, r * 1.08, [0, c[1], 0.58, c[0], 0.88, c[2], 1, c[3]]);
    g.strokeStyle = 'rgba(25,5,10,0.62)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(cx, cy, r, r * 0.9, 0, 0, TAU); g.fill(); g.stroke();
    g.strokeStyle = c[2]; g.lineWidth = 2;
    for (let k = 0; k < 2; k++) { g.beginPath(); g.arc(cx, cy + r * (0.04 + k * 0.3), r * (0.66 - k * 0.14), 0.18 * PI, 0.82 * PI); g.stroke(); }
    g.fillStyle = 'rgba(255,255,245,0.34)'; g.beginPath(); g.ellipse(cx - r * 0.28, cy - r * 0.36, r * 0.32, r * 0.18, 0, 0, TAU); g.fill();
    if (spine) { g.fillStyle = ci ? '#fff08a' : '#ffaa1a'; g.strokeStyle = '#4a0d08'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - 5, cy - r * 0.72); g.lineTo(cx, cy - r * 1.2); g.lineTo(cx + 5, cy - r * 0.72); g.closePath(); g.fill(); g.stroke(); }
  });
  SPR.segPal = SEG_PALETTES.map((_, p) => [mkSeg(p, 0, false), mkSeg(p, 1, false)]);
  SPR.segSpinePal = SEG_PALETTES.map((_, p) => [mkSeg(p, 0, true), mkSeg(p, 1, true)]);
  SPR.chest = makeCanvas(72, 68, (g) => {
    g.translate(36, 62); const w = 22;
    g.fillStyle = lGrad(g, -w, -20, w, 0, [0, '#8f5422', 0.5, '#6b3b14', 1, '#47240b']); g.strokeStyle = '#241004'; g.lineWidth = 1.6;
    g.beginPath(); g.rect(-w, -19, w * 2, 18); g.fill(); g.stroke();
    g.fillStyle = lGrad(g, 0, -40, 0, -18, [0, '#c48036', 0.6, '#8f521e', 1, '#5c300f']);
    g.beginPath(); g.moveTo(-w, -19); g.quadraticCurveTo(0, -44, w, -19); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,235,120,0.8)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-w + 2, -19); g.lineTo(w - 2, -19); g.stroke();
    g.fillStyle = lGrad(g, 0, -34, 0, 0, [0, '#fff3a8', 0.5, '#ffcc33', 1, '#b57400']); g.strokeStyle = '#6e4200'; g.lineWidth = 1;
    for (const bx of [-w + 3, w - 8]) { g.beginPath(); g.rect(bx, -32, 5.5, 31); g.fill(); g.stroke(); }
    g.beginPath(); g.rect(-5, -25, 10, 11); g.fill(); g.stroke();
    g.fillStyle = '#3d2200'; g.beginPath(); g.ellipse(0, -19.8, 1.8, 2.4, 0, 0, TAU); g.fill();
  });
  SPR.metalChest = {};
  for (const keyId of KEY_COLOR_IDS) {
    const kc = KEY_COLORS[keyId];
    SPR.metalChest[keyId] = makeCanvas(76, 72, (g) => {
      g.translate(38, 65); const w = 24;
      g.fillStyle = lGrad(g, -w, -22, w, 0, [0, '#727e91', 0.45, '#465061', 1, '#262d38']); g.strokeStyle = '#141922'; g.lineWidth = 1.8;
      g.beginPath(); g.rect(-w, -21, w * 2, 20); g.fill(); g.stroke();
      g.fillStyle = lGrad(g, 0, -44, 0, -20, [0, '#9aa8bd', 0.5, '#59667a', 1, '#313a47']);
      g.beginPath(); g.moveTo(-w, -21); g.lineTo(-w + 4, -39); g.lineTo(w - 4, -39); g.lineTo(w, -21); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = kc.col; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-w + 2, -21); g.lineTo(w - 2, -21); g.stroke();
      g.fillStyle = kc.dark; g.strokeStyle = kc.col; g.lineWidth = 1.3;
      for (const bx of [-w + 4, w - 10]) { g.beginPath(); g.rect(bx, -38, 6, 36); g.fill(); g.stroke(); }
      g.fillStyle = '#dce6f5';
      for (const rx of [-w + 7, w - 7]) for (const ry of [-33, -14, -5]) { g.beginPath(); g.arc(rx, ry, 1.4, 0, TAU); g.fill(); }
      g.strokeStyle = kc.hi; g.lineWidth = 1.8; g.beginPath(); g.arc(0, -28, 5, PI, 0); g.stroke();
      g.fillStyle = kc.col; g.strokeStyle = '#180c10'; g.lineWidth = 1.3; g.beginPath(); g.rect(-7, -27, 14, 14); g.fill(); g.stroke();
      g.fillStyle = '#14090d'; g.beginPath(); g.arc(0, -21.5, 2.3, 0, TAU); g.fill(); g.fillRect(-1.3, -21, 2.6, 5.2);
    });
  }
  const mkBridge = (warn) => makeCanvas(82, 78, (g) => {
    g.translate(4, 4);
    const W = T * 2, X = (x, y) => x + SKX * y, Y = (y, z) => SKY * y - z;
    const quad = (a, b, c, d) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); };
    g.fillStyle = lGrad(g, 0, Y(W, 0), 0, Y(W, -DEPTH), [0, warn ? '#853816' : '#4a352b', 0.55, warn ? '#b84812' : '#30201a', 1, warn ? '#ff9d28' : '#b84a18']);
    quad([X(0, W), Y(W, 0)], [X(W, W), Y(W, 0)], [X(W, W), Y(W, -DEPTH)], [X(0, W), Y(W, -DEPTH)]); g.fill();
    g.fillStyle = lGrad(g, 0, Y(W, 0), 0, Y(W, -DEPTH), [0, warn ? '#63260e' : '#31211b', 1, warn ? '#d96416' : '#853616']);
    quad([X(0, 0), Y(0, 0)], [X(0, W), Y(W, 0)], [X(0, W), Y(W, -DEPTH)], [X(0, 0), Y(0, -DEPTH)]); g.fill();
    g.fillStyle = warn ? '#7a3316' : '#4b3b34';
    quad([X(0, 0), Y(0, 0)], [X(W, 0), Y(0, 0)], [X(W, W), Y(W, 0)], [X(0, W), Y(W, 0)]); g.fill();
    g.strokeStyle = warn ? '#ffe366' : 'rgba(255,148,46,0.68)'; g.lineWidth = warn ? 2.4 : 1.5; g.beginPath();
    g.moveTo(X(W * 0.5, 4), Y(4, 0)); g.lineTo(X(W * 0.5, W - 4), Y(W - 4, 0)); g.moveTo(X(4, W * 0.5), Y(W * 0.5, 0)); g.lineTo(X(W - 4, W * 0.5), Y(W * 0.5, 0)); g.stroke();
    g.strokeStyle = warn ? '#fff08a' : 'rgba(255,175,75,0.78)'; g.lineWidth = warn ? 2.4 : 1.8;
    quad([X(1.5, 1.5), Y(1.5, 0)], [X(W - 1.5, 1.5), Y(1.5, 0)], [X(W - 1.5, W - 1.5), Y(W - 1.5, 0)], [X(1.5, W - 1.5), Y(W - 1.5, 0)]); g.stroke();
    g.fillStyle = warn ? '#fff8b8' : '#ffb44a';
    for (const [bx, by] of [[7, 7], [W - 7, 7], [7, W - 7], [W - 7, W - 7]]) { g.beginPath(); g.ellipse(X(bx, by), Y(by, 0), 2.8, 1.8, 0, 0, TAU); g.fill(); }
  });
  SPR.bridgeIso = mkBridge(false); SPR.bridgeIsoWarn = mkBridge(true);
  SPR.pBody = makeCanvas(28, 32, (g) => { g.fillStyle = rGrad(g, 11.5, 13, 1.5, 14, 16, 10, [0, '#8fe2ff', 0.5, '#2596ff', 1, '#124ab5']); g.beginPath(); g.ellipse(14, 16, 7.6, 8.8, 0, 0, TAU); g.fill(); });
  SPR.pHead = makeCanvas(30, 30, (g) => { g.fillStyle = rGrad(g, 12, 11.5, 1.5, 15, 15, 10, [0, '#aef0ff', 0.48, '#30a6ff', 1, '#1352c4']); g.beginPath(); g.arc(15, 15, 9.4, 0, TAU); g.fill(); });
  SPR.eclipseMask = makeCanvas(512, 512, (g) => { g.fillStyle = rGrad(g, 256, 256, 48, 256, 256, 256, [0, 'rgba(6,2,10,0)', 0.42, 'rgba(6,2,10,0.08)', 0.74, 'rgba(6,2,10,0.78)', 1, 'rgba(6,2,10,0.95)']); g.fillRect(0, 0, 512, 512); });
  SPR.pickup = {};
  for (const id of Object.keys(ITEMS)) {
    const it = ITEMS[id], isHaz = it.slot === 'hazard';
    SPR.pickup[id] = makeCanvas(56, 56, (g) => {
      g.drawImage(SPR[it.glow] || SPR.glowGold, 2, 2, 52, 52);
      g.fillStyle = isHaz ? 'rgba(18,30,8,0.92)' : 'rgba(18,8,5,0.84)';
      g.strokeStyle = it.col; g.lineWidth = isHaz ? 2.5 : 2;
      g.beginPath(); g.arc(28, 28, 13, 0, TAU); g.fill(); g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '18px system-ui,sans-serif';
      g.fillText(it.emoji, 28, 28.5);
    });
  }
}
buildSprites();

// Pre-rendered 3D Blender 5.3 Cycles PBR sprites (built via Baku) — async non-blocking with instant Canvas fallback
const SPR3D = {
  ready: 0, total: 0,
  head: [null, null, null], headFp: [null, null, null],
  segPal: [[null, null], [null, null], [null, null]],
  segSpinePal: [[null, null], [null, null], [null, null]],
  chest: null, vault: {}, altar: null, sanctuary: null, hero: null, heroDK: null,
};
function imgOk(im) { return !!(im && im.complete && im.naturalWidth > 0); }
function loadBaku3DAssets() {
  const V = '?v=20261219';
  const load = (path, assign) => {
    SPR3D.total++;
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { SPR3D.ready++; assign(im); };
    im.src = 'assets/' + path + V;
  };
  load('chest_wood.png', (im) => { SPR3D.chest = im; });
  for (const k of KEY_COLOR_IDS) load(`vault_${k}.png`, (im) => { SPR3D.vault[k] = im; });
  load('cursed_altar.png', (im) => { SPR3D.altar = im; });
  load('wizard_sanctuary.png', (im) => { SPR3D.sanctuary = im; });
  load('hero_default.png', (im) => { SPR3D.hero = im; });
  load('hero_dragonkin.png', (im) => { SPR3D.heroDK = im; });
  for (let p = 0; p < 3; p++) {
    load(`dragon_head_${p}.png`, (im) => { SPR3D.head[p] = im; });
    load(`dragon_head_fp_${p}.png`, (im) => { SPR3D.headFp[p] = im; });
    for (let c = 0; c < 2; c++) {
      load(`seg_p${p}_c${c}_s0.png`, (im) => { SPR3D.segPal[p][c] = im; });
      load(`seg_p${p}_c${c}_s1.png`, (im) => { SPR3D.segSpinePal[p][c] = im; });
    }
  }
  G.spr3d = SPR3D;
}
loadBaku3DAssets();

function buildBgCache() {
  const w = Math.max(1, cw), h = Math.max(1, ch);
  SPR.bg = makeCanvas(w, h, (g) => {
    g.fillStyle = lGrad(g, 0, 0, 0, h, [0, '#ff9c38', 0.35, '#f06816', 0.72, '#c83b07', 1, '#7a1704']); g.fillRect(0, 0, w, h);
    g.fillStyle = rGrad(g, w * 0.5, h * 0.24, 12, w * 0.5, h * 0.24, Math.max(w, h) * 0.76, [0, 'rgba(255,240,145,0.58)', 0.45, 'rgba(255,155,40,0.22)', 1, 'rgba(255,90,10,0)']); g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,195,55,0.11)';
    for (let i = 0; i < 4; i++) {
      const by = h * (0.36 + i * 0.17); g.beginPath(); g.moveTo(0, by + 22);
      for (let x = 0; x <= w; x += 80) g.lineTo(x, by + Math.sin(x * 0.009 + i * 1.4) * 20);
      g.lineTo(w, by + 40); g.lineTo(0, by + 40); g.closePath(); g.fill();
    }
  });
  SPR.fpBg = makeCanvas(w, h, (g) => {
    const hy = h * 0.46;
    g.fillStyle = lGrad(g, 0, 0, 0, hy, [0, '#140510', 0.42, '#4a1216', 0.78, '#b83a10', 1, '#ff9836']); g.fillRect(0, 0, w, hy + 2);
    g.fillStyle = lGrad(g, 0, hy, 0, h, [0, '#ff8e28', 0.28, '#c93808', 0.7, '#751806', 1, '#330804']); g.fillRect(0, hy, w, h - hy);
    g.fillStyle = rGrad(g, w * 0.5, hy, 8, w * 0.5, hy, w * 0.55, [0, 'rgba(255,235,145,0.55)', 0.45, 'rgba(255,130,35,0.2)', 1, 'rgba(255,80,10,0)']); g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(38,10,8,0.62)'; g.beginPath(); g.moveTo(0, hy + 4);
    const peaks = [0, 0.08, 0.17, 0.28, 0.39, 0.52, 0.64, 0.77, 0.89, 1], hts = [0.06, 0.16, 0.09, 0.21, 0.08, 0.14, 0.23, 0.11, 0.18, 0.07];
    for (let i = 0; i < peaks.length; i++) g.lineTo(peaks[i] * w, hy - hts[i] * h);
    g.lineTo(w, hy + 4); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,210,85,0.14)';
    for (let i = 0; i < 5; i++) g.fillRect(0, hy + (h - hy) * (0.14 + i * 0.18), w, 3 + i * 2);
  });
}

// ============================================================ rendering
let maxDpr = 1.25;
let viewL = 0, viewR = 0, viewT = 0, viewB = 0;
function inView(sx, sy, pad) { return sx >= viewL - pad && sx <= viewR + pad && sy >= viewT - pad && sy <= viewB + pad; }

function droneCam() {
  const M = G.M;
  if (!M) return { cx: G.cam.x, cy: G.cam.y, z: zoom };
  const mapW = M.W + SKX * M.H, mapH = SKY * M.H;
  const z = clamp(Math.min((cw - 44) / mapW, (ch - 92) / (mapH + 80)), 0.24, 0.95);
  return { cx: mapW * 0.5, cy: mapH * 0.5 + 14, z };
}

function screenToWorld(mx, my) {
  if (G.fx && G.fx.drone.active) {
    const dc = droneCam();
    const u = (mx - cw / 2) / dc.z + dc.cx, v = (my - ch / 2) / dc.z + dc.cy;
    const y = v / SKY; return { x: u - SKX * y, y };
  }
  const ex = (G.fx && G.fx.mirrorT > 0) ? (cw - mx) : mx;
  const u = (ex - cw / 2) / zoom + G.cam.x, v = (my - ch / 2) / zoom + G.cam.y;
  const y = v / SKY; return { x: u - SKX * y, y };
}
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, maxDpr); cw = window.innerWidth; ch = window.innerHeight;
  cv.width = Math.floor(cw * dpr); cv.height = Math.floor(ch * dpr);
  zoom = clamp(Math.min(cw / 760, ch / 470), 0.62, 1.9);
  buildBgCache();
}

const FAR_ARCH = [[0.06, 0.56, 72], [0.21, 0.74, 96], [0.38, 0.48, 56], [0.54, 0.68, 86], [0.71, 0.54, 62], [0.87, 0.76, 102], [0.98, 0.58, 66]];
function drawBackground() {
  if (SPR.bg) ctx.drawImage(SPR.bg, 0, 0, cw, ch);
  const cx = G.cam.x, cy = G.cam.y;
  // distant volcanic monoliths (parallax, pure fillRect)
  ctx.fillStyle = 'rgba(115,32,6,0.22)';
  const span = cw * 1.6;
  for (const [fx, fh, fw] of FAR_ARCH) {
    const x = (((fx * span - cx * 0.11) % span) + span) % span - cw * 0.3;
    const yTop = ch * (1 - fh) - cy * 0.04;
    const w = fw * 0.55 * zoom;
    ctx.fillRect(x, yTop, w, ch - yTop + 40);
    ctx.fillRect(x - w * 0.2, yTop, w * 1.4, 8 * zoom);
  }
  // rising embers (crisp fillRect only, zero arc allocations)
  ctx.fillStyle = '#ffe588';
  for (const e of G.embers) {
    const x = (((e.x * cw - cx * e.par * 0.45) % cw) + cw) % cw, y = e.y * ch;
    ctx.globalAlpha = 0.35 + 0.4 * Math.sin(e.p);
    ctx.fillRect(x, y, e.s, e.s * 1.3);
  }
  ctx.globalAlpha = 1;
}

function ell(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); }
function drawShadow(sx, sy, rx, ry, a) {
  const rw = rx * 1.35, rh = ry * 1.35;
  if (a && a < 0.3) ctx.globalAlpha = a * 2.8;
  ctx.drawImage(SPR.shadow, sx - rw, sy + 1 - rh, rw * 2, rh * 2);
  if (a && a < 0.3) ctx.globalAlpha = 1;
}
function hpBar(sx, sy, w, frac, col) {
  const f = clamp(frac, 0, 1);
  ctx.fillStyle = 'rgba(15,4,0,0.75)'; ctx.fillRect(sx - w / 2 - 1, sy - 1, w + 2, 5.5);
  ctx.fillStyle = col; ctx.fillRect(sx - w / 2, sy, w * f, 3.5);
}

function drawBraziers(M) {
  if (!M || !M.braziers) return;
  const showGlow = perfScale >= 0.82 && SETTINGS.graphics !== 'low';
  let glows = 0;
  for (let i = 0; i < M.braziers.length; i++) {
    const br = M.braziers[i];
    const sx = br.x + SKX * br.y, sy = SKY * br.y;
    if (!inView(sx, sy, 40)) continue;
    const fl = 0.84 + 0.2 * Math.sin(G.time * 11 + br.phase);
    if (showGlow && glows < 10) {
      glows++;
      const gs = 48 * fl;
      ctx.drawImage(SPR.glowOrange, sx - gs * 0.5, sy - 6 - gs * 0.5, gs, gs);
    }
    const fh = 10 * fl;
    ctx.fillStyle = '#ff6a14'; ctx.fillRect(sx - 3, sy - 7 - fh, 6, fh);
    ctx.fillStyle = '#fff098'; ctx.fillRect(sx - 1.5, sy - 7 - fh * 0.65, 3, fh * 0.65);
  }
}

function drawWings(D) {
  const F = D.flight;
  if (!F || F.wingOpen <= 0.02) return;
  let anchor = D.segs[D.leader];
  for (let k = 2; k <= 5; k++) {
    const s = D.segs[D.leader + k];
    if (s && s.alive) { anchor = s; break; }
  }
  if (!anchor || !anchor.alive) return;
  const sx = anchor.x + SKX * anchor.y, sy = SKY * anchor.y - (anchor.z || 0) - 14;
  if (!inView(sx, sy, 130)) return;
  const open = F.wingOpen, flap = Math.sin(F.flapPhase) * 0.42;

  ctx.save(); ctx.translate(sx, sy); ctx.rotate(D.ang);
  for (const sgn of [-1, 1]) {
    ctx.save(); ctx.scale(1, sgn);
    const span = (76 + 16 * Math.sin(F.flapPhase)) * open;
    const sweep = (-28 + flap * 32) * open;
    const tipY = span * (0.95 - Math.abs(flap) * 0.25);
    ctx.fillStyle = (D.theme && D.theme.wing) || '#cc2214'; ctx.strokeStyle = '#3a0608'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 6);
    ctx.quadraticCurveTo(22 * open, tipY * 0.45, sweep + 14 * open, tipY);
    ctx.quadraticCurveTo(sweep - 4 * open, tipY * 0.72, sweep - 26 * open, tipY * 0.76);
    ctx.quadraticCurveTo(sweep - 28 * open, tipY * 0.45, -24 * open, tipY * 0.36);
    ctx.quadraticCurveTo(-14 * open, 12, -16, 4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(6, 5); ctx.lineTo(sweep + 14 * open, tipY);
    ctx.moveTo(0, 5); ctx.lineTo(sweep - 24 * open, tipY * 0.74);
    ctx.moveTo(-8, 5); ctx.lineTo(-22 * open, tipY * 0.35);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

let segBarsDrawn = 0, segFlashDrawn = 0;
function drawSegment(sg, D) {
  const z = sg.z || 0;
  const sx = sg.x + SKX * sg.y, sy = SKY * sg.y, r = sg.dr;
  if (!inView(sx, sy - z * 0.5, r + 42 + z)) return;
  // Adjacent shadows overlap ~75% at SEG_SPACING=22; thin shadow density on large/flying dragons
  const shStep = z > 18 ? 4 : (D.aliveCount > 45 ? 3 : (D.aliveCount > 24 ? 2 : 1));
  if (sg.i === D.leader || (sg.i % shStep) === 0) {
    const hFrac = clamp(z / 120, 0, 1);
    drawShadow(sx, sy, r * (0.96 - hFrac * 0.42), r * (0.46 - hFrac * 0.2), 0.32 - hFrac * 0.16);
  }

  const cy = sy - z - r * 0.62;
  const pal = (D && D.paletteIdx) || 0;
  const spined = sg.i % 2 === 1 && r > 13;
  const img3d = spined ? SPR3D.segSpinePal[pal][sg.col] : SPR3D.segPal[pal][sg.col];
  if (imgOk(img3d)) {
    const sz = r * 2.75;
    ctx.drawImage(img3d, sx - sz * 0.5, cy - sz * 0.56, sz, sz);
  } else {
    const img = spined ? SPR.segSpinePal[pal][sg.col] : SPR.segPal[pal][sg.col];
    const sc = r / 28;
    ctx.drawImage(img, sx - 38 * sc, cy - 46 * sc, 76 * sc, 84 * sc);
  }

  if (sg.flash > 0 && segFlashDrawn < 10) {
    segFlashDrawn++;
    const fs = r * 1.15;
    ctx.fillStyle = sg.flash > 0.055 ? 'rgba(255,252,220,0.68)' : 'rgba(255,240,180,0.36)';
    ctx.fillRect(sx - fs * 0.5, cy - fs * 0.45, fs, fs * 0.85);
  } else if (sg.burnT > 0 && (sg.i % 4) === 0) {
    ctx.fillStyle = '#ff9824';
    ctx.fillRect(sx - 4, cy - r * 0.5, 8, 5);
  }
  if (sg.hp < sg.max && segBarsDrawn < 6) {
    segBarsDrawn++;
    hpBar(sx, cy - r * 0.96 - 6, 24, sg.hp / sg.max, sg.hp / sg.max > 0.35 ? '#6bff6b' : '#ff6a4a');
  }
}

function drawHead(sg, D) {
  const z = sg.z || 0, sx = sg.x + SKX * sg.y, sy = SKY * sg.y;
  if (!inView(sx, sy - z * 0.5, 84 + z)) return;
  const hf = clamp(z / 120, 0, 1), cy = sy - z - 18, pal = (D && D.paletteIdx) || 0, th = D.theme || LEVEL_THEMES[0], dk = th.headDark;
  drawShadow(sx, sy, 34 * (1 - hf * 0.4), 16 * (1 - hf * 0.4), 0.38 - hf * 0.18);
  ctx.save(); ctx.translate(sx, cy);
  const a = D.ang; ctx.rotate(a); if (Math.cos(a) < 0) ctx.scale(1, -1);
  ctx.scale(1.04, 0.94);
  if (D.roarT > 0 || D.chargeT > 0) ctx.translate(Math.sin(G.time * 42) * 1.4, 0);
  const head3d = SPR3D.head[pal];
  if (imgOk(head3d)) {
    const hs = 98;
    ctx.drawImage(head3d, -hs * 0.5, -hs * 0.5, hs, hs);
    if (D.chargeT > 0 || D.roarT > 0 || D.flight.mode === 'dive') {
      ctx.fillStyle = `rgba(255,215,65,${0.55 + 0.45 * Math.sin(G.time * 25)})`;
      ell(28, 0, 12, 7.5); ctx.fill();
    }
    if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.8, sg.flash * 7)})`; ell(0, 0, 30, 24); ctx.fill(); }
    ctx.restore();
    if (D.flight.mode === 'recover') {
      ctx.fillStyle = '#ffe566';
      for (let k = 0; k < 3; k++) { const sa = G.time * 5 + (k * TAU) / 3; ctx.fillRect(sx + Math.cos(sa) * 20 - 3, cy - 28 + Math.sin(sa) * 7 - 3, 6, 6); }
    }
    hpBar(sx, cy - 38, 46, sg.hp / sg.max, '#ff5a3a');
    return;
  }
  const clawOff = D.flight.mode !== 'ground' ? -5 : 10;
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#ffc61a'; ctx.strokeStyle = '#7a4500'; ctx.lineWidth = 1; ell(clawOff, sgn * 24, 10.5, 5.5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff6d8';
    for (let t = -1; t <= 1; t++) { ctx.beginPath(); ctx.moveTo(clawOff + 7, sgn * 24 + t * 3.5 - 1.6); ctx.lineTo(clawOff + 15, sgn * 24 + t * 4.5); ctx.lineTo(clawOff + 7, sgn * 24 + t * 3.5 + 1.6); ctx.fill(); }
    ctx.fillStyle = '#f5dfb0'; ctx.strokeStyle = '#6e4e1c'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-3, sgn * 13); ctx.quadraticCurveTo(-18, sgn * 26, -30, sgn * 33); ctx.quadraticCurveTo(-14, sgn * 22, 3, sgn * 20); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffd23a';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-14 - i * 6, -4.5); ctx.lineTo(-23 - i * 6, 0); ctx.lineTo(-14 - i * 6, 4.5); ctx.fill(); }
  ctx.fillStyle = dk; ell(0, 1.5, 28.5, 22.5); ctx.fill();
  ctx.fillStyle = th.headMain; ell(0, 0, 27.5, 21.5); ctx.fill();
  ctx.fillStyle = th.headHi; ell(-4, -7, 16, 8); ctx.fill();
  ctx.fillStyle = th.snout; ctx.strokeStyle = dk; ctx.lineWidth = 1.3; ell(20, 0, 16, 12.5); ctx.fill(); ctx.stroke();
  if (D.chargeT > 0 || D.roarT > 0 || D.flight.mode === 'dive') { ctx.fillStyle = `rgba(255,215,65,${0.55 + 0.45 * Math.sin(G.time * 25)})`; ell(26, 0, 10, 6.5); ctx.fill(); }
  ctx.strokeStyle = dk; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(10, 0); ctx.quadraticCurveTo(24, 3, 34, 0); ctx.stroke();
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(25, sgn * 1.5); ctx.lineTo(28, sgn * 8.5); ctx.lineTo(31, sgn * 1.5); ctx.fill();
    ctx.fillStyle = dk; ell(30, sgn * 5.5, 2, 1.5); ctx.fill();
    ctx.fillStyle = '#fff59c'; ell(5, sgn * 11, 6, 5.2); ctx.fill();
    ctx.fillStyle = '#ff9d00'; ell(5.5, sgn * 11, 4.4, 3.8); ctx.fill();
    ctx.fillStyle = '#120300'; ell(7, sgn * 11, 2, 3.6); ctx.fill();
    ctx.strokeStyle = dk; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(-2, sgn * 18.5); ctx.lineTo(12, sgn * 7); ctx.stroke();
  }
  if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, sg.flash * 8)})`; ell(0, 0, 28, 22); ctx.fill(); }
  ctx.restore();
  if (D.flight.mode === 'recover') {
    ctx.fillStyle = '#ffe566';
    for (let k = 0; k < 3; k++) { const sa = G.time * 5 + (k * TAU) / 3; ctx.fillRect(sx + Math.cos(sa) * 20 - 3, cy - 28 + Math.sin(sa) * 7 - 3, 6, 6); }
  }
  hpBar(sx, cy - 36, 44, sg.hp / sg.max, '#ff5a3a');
}

function drawDiveTelegraph(D) {
  const F = D.flight; if (!F || (F.mode !== 'telegraph' && F.mode !== 'dive')) return;
  const sx = F.tx + SKX * F.ty, sy = SKY * F.ty; if (!inView(sx, sy, 90)) return;
  const p = F.mode === 'telegraph' ? clamp(F.t / F.dur, 0, 1) : 1, rx = 74, ry = 74 * SKY;
  ctx.fillStyle = `rgba(255,42,18,${0.14 + p * 0.24})`; ell(sx, sy, rx, ry); ctx.fill();
  ctx.fillStyle = `rgba(255,110,25,${0.22 + p * 0.3})`; ell(sx, sy, rx * p, ry * p); ctx.fill();
  ctx.strokeStyle = F.mode === 'dive' ? '#fff3a8' : `rgba(255,70,30,${0.7 + 0.3 * Math.sin(G.time * 22)})`; ctx.lineWidth = 3; ell(sx, sy, rx, ry); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,225,130,0.7)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(sx - 16, sy); ctx.lineTo(sx + 16, sy); ctx.moveTo(sx, sy - 9); ctx.lineTo(sx, sy + 9); ctx.stroke();
}

function drawHazards() {
  for (const h of G.hazards) {
    const sx = h.x + SKX * h.y, sy = SKY * h.y; if (!inView(sx, sy, h.r + 12)) continue;
    const rx = h.r, ry = h.r * SKY;
    if (h.warn > 0) {
      const p = 1 - h.warn / 0.72;
      ctx.fillStyle = `rgba(255,120,20,${0.18 + p * 0.2})`; ell(sx, sy, rx, ry); ctx.fill();
      ctx.strokeStyle = 'rgba(255,200,60,0.8)'; ctx.lineWidth = 2; ell(sx, sy, rx * p, ry * p); ctx.stroke();
    } else { ctx.globalAlpha = clamp(h.life / 0.8, 0, 1); ctx.drawImage(SPR.glowFire, sx - rx, sy - ry, rx * 2, ry * 2); ctx.globalAlpha = 1; }
  }
}

function drawChest(c) {
  const sx = c.x + SKX * c.y, sy = SKY * c.y; if (!inView(sx, sy, 68)) return;
  const age = G.time - c.born, sc = age < 0.4 ? 0.3 + 0.7 * Math.min(1, age / 0.4) * (1 + 0.25 * Math.sin(age * 8)) : 1;
  drawShadow(sx, sy, c.locked ? 27 : 25, 11, 0.36);
  const kc = c.locked ? (KEY_COLORS[c.keyColor] || KEY_COLORS.ruby) : null;
  const hasKey = !!(c.locked && G.player && G.player.keys && (G.player.keys[c.keyColor] || 0) > 0);
  const gl = (c.locked && hasKey ? 0.72 : 0.42) + 0.24 * Math.sin(G.time * (hasKey ? 7 : 3.5) + c.phase);
  ctx.globalAlpha = gl;
  ctx.drawImage(c.locked ? (SPR[kc.glow] || SPR.glowRuby) : SPR.glowGold, sx - (c.locked ? 48 : 44), sy - (c.locked ? 60 : 58), c.locked ? 96 : 88, c.locked ? 96 : 88);
  ctx.globalAlpha = 1;
  const img3d = c.locked ? (SPR3D.vault[c.keyColor] || SPR3D.vault.ruby) : SPR3D.chest;
  if (imgOk(img3d)) {
    const sz = (c.locked ? 76 : 68) * sc;
    ctx.drawImage(img3d, sx - sz * 0.5, sy - sz * 0.78, sz, sz);
  } else {
    const img = c.locked ? (SPR.metalChest[c.keyColor] || SPR.metalChest.ruby) : SPR.chest;
    const iw = c.locked ? 76 : 72, ih = c.locked ? 72 : 68, ox = c.locked ? 38 : 36, oy = c.locked ? 65 : 62;
    if (sc === 1) ctx.drawImage(img, sx - ox, sy - oy); else ctx.drawImage(img, sx - ox * sc, sy - oy * sc, iw * sc, ih * sc);
  }
  if (c.flash > 0) { const fw = c.locked ? 24 : 22, fh = c.locked ? 42 : 40; ctx.fillStyle = c.locked ? `rgba(220,240,255,${Math.min(0.82, c.flash * 6)})` : `rgba(255,255,255,${Math.min(0.82, c.flash * 8)})`; ctx.fillRect(sx - fw, sy - fh, fw * 2, fh); }
  const a = G.time * (c.locked ? 2.8 : 2.4) + c.phase, sp = c.locked ? 26 : 24, ps = c.locked ? 3 : 2.5;
  ctx.fillStyle = c.locked ? kc.hi : '#fff5b8';
  ctx.fillRect(sx + Math.cos(a) * sp - ps / 2, sy - 19 + Math.sin(a * 1.3) * 10.5 - ps / 2, ps, ps);
  ctx.fillRect(sx - Math.cos(a) * sp - ps / 2, sy - 19 - Math.sin(a * 1.3) * 10.5 - ps / 2, ps, ps);
  if (c.locked) {
    const titan = G.fx && G.fx.titanT > 0, bob = Math.sin(G.time * 4 + c.phase) * 2.5, bw = hasKey ? 70 : (titan ? 82 : 62);
    ctx.textAlign = 'center'; ctx.font = '900 10px system-ui,sans-serif';
    ctx.fillStyle = 'rgba(14,8,10,0.84)'; ctx.fillRect(sx - bw / 2, sy - 58 + bob, bw, 14);
    ctx.strokeStyle = (!hasKey && titan) ? '#ffbe4a' : kc.col; ctx.lineWidth = 1.3; ctx.strokeRect(sx - bw / 2, sy - 58 + bob, bw, 14);
    ctx.fillStyle = hasKey ? '#fff6b8' : (titan ? '#ffe078' : kc.hi);
    ctx.fillText(hasKey ? '🔓 2× OPEN!' : (titan ? '🦖 BREAKABLE!' : `🔒 ${kc.name.toUpperCase()}`), sx, sy - 47.5 + bob);
    if (c.hp < c.max) hpBar(sx, sy - 65 + bob, 48, c.hp / c.max, kc.col);
  } else if (c.hp < c.max) hpBar(sx, sy - 49, 36, c.hp / c.max, '#ffd23a');
}

function drawPlayer(P) {
  const fx = G.fx, riding = fx && fx.riderT > 0 && G.dragon, titan = fx && fx.titanT > 0, st = G.stats;
  let zOff = riding ? 0 : (P.z || 0);
  if (riding) { const D = G.dragon, mSeg = D.segs[Math.min(D.leader + 2, D.segs.length - 1)] || D.segs[D.leader]; zOff = (mSeg ? (mSeg.z || 0) : 0) + 26; }
  const sx = P.x + SKX * P.y, gy = SKY * P.y, sy = gy - zOff;
  if (G.dashTrail.length) {
    for (const pt of G.dashTrail) {
      const a = pt.life / pt.max; ctx.globalAlpha = a * 0.55; ctx.fillStyle = pt.col;
      ctx.beginPath(); ctx.arc(pt.x + SKX * pt.y, SKY * pt.y - 14 - (pt.z || 0), 6.5 * a + 1.5, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (!riding) {
    for (const af of P.afterimages) { ctx.globalAlpha = (af.life / af.max) * 0.42; ctx.fillStyle = titan ? '#ffae38' : '#5ee8ff'; ctx.fillRect(af.x + SKX * af.y - 7, SKY * af.y - 34, 14, 26); }
    ctx.globalAlpha = 1;
    const dArr = Array.isArray(P.dashCd) ? P.dashCd : [P.dashCd || 0];
    const dRem = dArr.filter((c) => c > 0);
    const dashFrac = dRem.length ? clamp(1 - Math.min(...dRem) / JUMP_CD, 0, 1) : 1;
    const shScale = clamp(1 - (P.z || 0) / 140, 0.45, 1), ch = CHARACTERS[P.charId] || CHARACTERS.ronin, air = (P.z || 0) > 2;
    ctx.strokeStyle = air ? (walkable(G.M, P.x, P.y, false) ? 'rgba(95,255,215,0.92)' : 'rgba(255,88,42,0.92)')
      : ((fx && fx.grappleT > 0) ? (dashFrac >= 1 ? 'rgba(65,255,235,0.85)' : 'rgba(65,220,255,0.38)')
        : (ch && ch.tint ? ch.tint : (dashFrac >= 1 ? 'rgba(110,240,255,0.58)' : 'rgba(110,200,255,0.28)')));
    ctx.lineWidth = (air || (fx && fx.grappleT > 0)) ? 2.6 : 2;
    ctx.beginPath(); ctx.ellipse(sx, gy + 1, (titan ? 26 : 14) * shScale, (titan ? 13 : 7.5) * shScale, 0, -PI / 2, -PI / 2 + TAU * (air ? 1 : dashFrac)); ctx.stroke();
    drawShadow(sx, gy, (titan ? 22 : 10.5) * shScale, (titan ? 11 : 5.2) * shScale, 0.38 * shScale);
  } else {
    ctx.drawImage(SPR.glowGold, sx - 26, sy - 22, 52, 44); ctx.strokeStyle = '#ffdf64'; ctx.lineWidth = 2.6; ell(sx, sy + 2, 16, 8.5); ctx.stroke();
  }
  if (titan) { ctx.drawImage(SPR.glowGold, sx - 58, sy - 92, 116, 116); ctx.save(); ctx.translate(sx, sy); ctx.scale(2.3, 2.3); ctx.translate(-sx, -sy); }
  if (P.invul > 0 && Math.floor(G.time * 14) % 2 === 0 && P.hurtT > 0) ctx.globalAlpha = 0.4;
  const ax0 = Math.cos(P.aim) + SKX * Math.sin(P.aim), ay0 = SKY * Math.sin(P.aim), al = hyp(ax0, ay0) || 1, ax = ax0 / al, ay = ay0 / al;
  const bob = riding ? Math.sin(G.time * 11) * 1.6 : (P.moving ? Math.abs(Math.sin(P.walk)) * 2 : Math.sin(G.time * 3.2) * 0.6), recoil = P.muzzle > 0 ? 2.5 : 0;
  const chDef = CHARACTERS[P.charId] || CHARACTERS.ronin, pal = chDef.pal || CHARACTERS.ronin.pal;
  ctx.strokeStyle = pal.body; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  const lw = (P.moving && !riding) ? Math.sin(P.walk) * 4.5 : 0;
  ctx.beginPath();
  if (riding) { ctx.moveTo(sx - 4, sy - 8); ctx.lineTo(sx - 9, sy + 1); ctx.moveTo(sx + 4, sy - 8); ctx.lineTo(sx + 9, sy + 1); }
  else { ctx.moveTo(sx - 3.5, sy - 8); ctx.lineTo(sx - 3.5 + lw, sy - 0.5); ctx.moveTo(sx + 3.5, sy - 8); ctx.lineTo(sx + 3.5 - lw, sy - 0.5); }
  ctx.stroke();
  const drawGun = () => {
    const gy0 = sy - 15 - bob - ay * recoil, gx0 = sx - ax * recoil, len = 17 + Math.min(6, st.pierce + st.damage / 20);
    ctx.strokeStyle = '#1b1d28'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(gx0 + ax * 2, gy0 + ay * 2); ctx.lineTo(gx0 + ax * (len - 2), gy0 + ay * (len - 2)); ctx.stroke();
    ctx.strokeStyle = st.chainLightning > 0 ? '#7ae8ff' : st.burnDps > 0 ? '#ff9632' : st.slowPct > 0 ? '#a8f0ff' : (pal.glow || activeCosmetic().gun || '#a8b0c4');
    ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(gx0 + ax * 9, gy0 + ay * 9); ctx.lineTo(gx0 + ax * (len + 3), gy0 + ay * (len + 3)); ctx.stroke();
    ctx.fillStyle = pal.trim; ctx.beginPath(); ctx.arc(gx0 + ax * 5, gy0 + ay * 5, 3.3, 0, TAU); ctx.fill();
    if (P.muzzle > 0) ctx.drawImage(SPR.glowBullet, gx0 + ax * (len + 4) - 12, gy0 + ay * (len + 4) - 12, 24, 24);
  };
  const asc = G.asc, ascT = Math.max(asc ? asc.tier : 0, Math.min(6, Math.floor(G.level / 15)));
  const isDK = P.charId === 'dragonkin' || pal.hat === 'wings';
  if (ascT >= 1 || isDK) {
    const aCols = ['', 'glowOrange', 'glowGold', 'glowCyan', 'glowPurple', 'glowPurple', 'glowGold'];
    ctx.globalAlpha = 0.34 + 0.16 * Math.sin(G.time * 6);
    const gs = 46 + Math.max(1, ascT) * 8; ctx.drawImage(SPR[isDK && ascT < 2 ? 'glowGold' : (aCols[ascT] || 'glowGold')], sx - gs * 0.5, sy - gs * 0.68, gs, gs); ctx.globalAlpha = 1;
  }
  if (ascT >= 2 || isDK) {
    const wingSpan = (P.z > 2 || ascT >= 5) ? 24 + Math.max(2, ascT) * 3 : 16 + Math.max(2, ascT) * 1.5;
    const flap = Math.sin(G.time * 10) * 5, wCol = isDK && ascT < 2 ? 'rgba(255,212,72,0.82)' : ascT >= 6 ? 'rgba(255,240,128,0.82)' : ascT >= 5 ? 'rgba(255,120,235,0.75)' : ascT >= 4 ? 'rgba(195,115,255,0.7)' : ascT >= 3 ? 'rgba(105,240,255,0.68)' : 'rgba(255,195,70,0.68)';
    ctx.fillStyle = wCol; ctx.beginPath();
    ctx.moveTo(sx - 4, sy - 20 - bob); ctx.lineTo(sx - wingSpan, sy - 32 - bob + flap); ctx.lineTo(sx - wingSpan * 0.72, sy - 11 - bob); ctx.closePath();
    ctx.moveTo(sx + 4, sy - 20 - bob); ctx.lineTo(sx + wingSpan, sy - 32 - bob + flap); ctx.lineTo(sx + wingSpan * 0.72, sy - 11 - bob); ctx.closePath(); ctx.fill();
  }
  if (ay < -0.2) drawGun();
  // Custom 10-Hero Stylized Sprite
  const capeWave = Math.sin(G.time * 9 + P.walk) * 3.5;
  // Flowing cape / scarf behind torso
  ctx.fillStyle = pal.trim; ctx.beginPath();
  ctx.moveTo(sx - 7, sy - 22 - bob); ctx.lineTo(sx - 13 - ax * 5, sy - 6 - bob + capeWave);
  ctx.lineTo(sx + 10 - ax * 5, sy - 5 - bob - capeWave * 0.6); ctx.lineTo(sx + 7, sy - 22 - bob); ctx.closePath(); ctx.fill();
  // Armored torso + glowing core
  ctx.fillStyle = pal.body; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(sx - 9, sy - 24 - bob, 18, 17, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = pal.glow; ctx.beginPath(); ctx.arc(sx, sy - 16 - bob, 3.1, 0, TAU); ctx.fill();
  // Head
  ctx.fillStyle = pal.body; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(sx, sy - 30 - bob, 8.5, 0, TAU); ctx.fill(); ctx.stroke();
  // Hero-specific headwear / silhouette
  if (pal.hat === 'kasa') {
    ctx.fillStyle = '#c89b54'; ctx.strokeStyle = '#6b3e14'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(sx - 16, sy - 33 - bob); ctx.lineTo(sx, sy - 43 - bob); ctx.lineTo(sx + 16, sy - 33 - bob); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (pal.hat === 'visor') {
    ctx.fillStyle = pal.glow; ctx.fillRect(sx - 6 + ax * 2, sy - 32.5 - bob, 12, 3.2);
  } else if (pal.hat === 'horns' || pal.hat === 'dragon') {
    ctx.fillStyle = pal.glow; ctx.strokeStyle = '#5a1a00'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(sx - 6, sy - 35 - bob); ctx.lineTo(sx - 12, sy - 45 - bob); ctx.lineTo(sx - 2, sy - 37 - bob); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx + 6, sy - 35 - bob); ctx.lineTo(sx + 12, sy - 45 - bob); ctx.lineTo(sx + 2, sy - 37 - bob); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (pal.hat === 'tricorn') {
    ctx.fillStyle = '#3b2416'; ctx.strokeStyle = '#f4c553'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(sx - 13, sy - 35 - bob); ctx.lineTo(sx, sy - 44 - bob); ctx.lineTo(sx + 13, sy - 35 - bob); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (pal.hat === 'hood') {
    ctx.fillStyle = pal.trim; ctx.beginPath(); ctx.moveTo(sx - 10, sy - 27 - bob); ctx.lineTo(sx, sy - 42 - bob); ctx.lineTo(sx + 10, sy - 27 - bob); ctx.closePath(); ctx.fill();
  } else if (pal.hat === 'goggles') {
    ctx.fillStyle = '#4ade80'; ctx.strokeStyle = '#14532d'; ctx.lineWidth = 1.2;
    for (const e of [-3.6, 3.6]) { ctx.beginPath(); ctx.arc(sx + e + ax * 1.5, sy - 30.5 - bob, 3.1, 0, TAU); ctx.fill(); ctx.stroke(); }
  } else if (pal.hat === 'halo') {
    ctx.strokeStyle = pal.glow; ctx.lineWidth = 2; ell(sx, sy - 42 - bob, 9.5, 3.2); ctx.stroke();
  }
  // Glowing eyes (when not visor/goggles)
  if (pal.hat !== 'visor' && pal.hat !== 'goggles') {
    ctx.fillStyle = pal.glow;
    for (const e of [-3.2, 3.2]) { ctx.beginPath(); ctx.arc(sx + e + ax * 2.2, sy - 30 - bob + ay * 1.2, 2.1, 0, TAU); ctx.fill(); }
  }
  if (ascT >= 2) {
    // Crown / Halo / Horns scaling with Ascension Tier 2 -> 6
    ctx.strokeStyle = ascT >= 6 ? '#fff6a6' : ascT >= 5 ? '#ff78e8' : ascT >= 4 ? '#c874ff' : ascT >= 3 ? '#66f0ff' : '#ffd84a';
    ctx.lineWidth = ascT >= 4 ? 2.4 : 1.9;
    ell(sx, sy - 41 - bob, 11 + ascT, 3.8 + ascT * 0.4); ctx.stroke();
    if (ascT >= 4) { ctx.strokeStyle = 'rgba(255,245,160,0.75)'; ctx.lineWidth = 1.5; ell(sx, sy - 16 - bob, 22 + ascT * 1.5, 9 + ascT * 0.8); ctx.stroke(); }
    if (ascT >= 5) {
      ctx.strokeStyle = ascT >= 6 ? '#ffe878' : '#ff78e8'; ctx.lineWidth = 1.6;
      const ra = G.time * 2.4; ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a0 = ra + (i * TAU) / 6; ctx.moveTo(sx + Math.cos(a0) * 20, sy - 16 + Math.sin(a0) * 10); ctx.lineTo(sx + Math.cos(a0 + 0.35) * 24, sy - 16 + Math.sin(a0 + 0.35) * 12); }
      ctx.stroke();
    }
  }
  if (ay >= -0.2) drawGun();
  ctx.globalAlpha = 1;
  if (P.poisonT > 0) { ctx.strokeStyle = '#7cff3a'; ctx.lineWidth = 2.6; ell(sx, sy - 16, 21, 25); ctx.stroke(); }
  if (P.curseFuryT > 0) { ctx.strokeStyle = '#ff2b6e'; ctx.lineWidth = 2.6; ell(sx, sy - 16, 23, 27); ctx.stroke(); }
  if (P.furyT > 0) { ctx.strokeStyle = '#ffe34d'; ctx.lineWidth = 2.4; ell(sx, sy - 15, 20, 24); ctx.stroke(); }
  if (P.adrenalineT > 0) { ctx.strokeStyle = 'rgba(120,248,255,0.65)'; ctx.lineWidth = 2; ell(sx, sy - 15, 16, 20); ctx.stroke(); }
  if (P.shield > 0.5) { ctx.strokeStyle = `rgba(130,225,255,${0.4 + 0.4 * (P.shield / Math.max(1, st.shieldMax))})`; ctx.lineWidth = 2.2; ell(sx, sy - 16, 18, 22); ctx.stroke(); ctx.fillStyle = 'rgba(110,200,255,0.14)'; ctx.fill(); }
  if (titan) ctx.restore();
  if (st.orbitals > 0) {
    const rad = titan ? 68 : 44, c = Math.cos(P.orbA * 3.4), s = Math.sin(P.orbA * 3.4);
    const lx = 10 * c, ly = 10 * s, wx = 4.5 * s, wy = -4.5 * c;
    const plasma = !!(G.synergies && G.synergies.plasma_blades);
    ctx.fillStyle = plasma ? '#ffdf88' : '#e8fbff'; ctx.strokeStyle = plasma ? '#ff5a10' : '#38b6ff'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let k = 0; k < st.orbitals; k++) {
      const a = P.orbA + (k * TAU) / st.orbitals, ox = P.x + Math.cos(a) * rad, oy = P.y + Math.sin(a) * rad;
      const bx = ox + SKX * oy, by = SKY * oy - 13 - zOff;
      ctx.moveTo(bx - lx, by - ly); ctx.lineTo(bx + wx, by + wy); ctx.lineTo(bx + lx, by + ly); ctx.lineTo(bx - wx, by - wy); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
  }
  if (asc && asc.phantomBlades > 0) {
    const c = Math.cos(-P.orbA * 4), s = Math.sin(-P.orbA * 4);
    const lx = 14 * c, ly = 14 * s, wx = 5.5 * s, wy = -5.5 * c;
    ctx.fillStyle = '#ffcb6b'; ctx.strokeStyle = '#ff5a10'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let k = 0; k < asc.phantomBlades; k++) {
      const a = -P.orbA * 1.35 + (k * TAU) / asc.phantomBlades, ox = P.x + Math.cos(a) * 76, oy = P.y + Math.sin(a) * 76;
      const bx = ox + SKX * oy, by = SKY * oy - 16 - zOff;
      ctx.moveTo(bx - lx, by - ly); ctx.lineTo(bx + wx, by + wy); ctx.lineTo(bx + lx, by + ly); ctx.lineTo(bx - wx, by - wy); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
  }
  if (asc && asc.cannons > 0) {
    ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#6b2c06'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let k = 0; k < Math.min(2, asc.cannons); k++) {
      const sgn = k === 0 ? -1 : 1, cx = P.x - Math.sin(P.aim) * 26 * sgn, cy = P.y + Math.cos(P.aim) * 26 * sgn;
      const csx = cx + SKX * cy, csy = SKY * cy - 22 - zOff + Math.sin(G.time * 7 + k) * 3;
      ctx.moveTo(csx + 5.5, csy); ctx.arc(csx, csy, 5.5, 0, TAU);
    }
    ctx.fill(); ctx.stroke();
  }
  if (asc && asc.binaryStars) {
    for (let k = 0; k < 2; k++) {
      const a = P.orbA * 0.9 + k * PI, ox = P.x + Math.cos(a) * 98, oy = P.y + Math.sin(a) * 98, bsx = ox + SKX * oy, bsy = SKY * oy - 18 - zOff;
      ctx.drawImage(SPR.glowGold, bsx - 22, bsy - 22, 44, 44);
      ctx.fillStyle = '#fff5a8'; ctx.beginPath(); ctx.arc(bsx, bsy, 7, 0, TAU); ctx.fill();
    }
  }
  if (asc && asc.pantheon) {
    ctx.fillStyle = '#fff399'; ctx.strokeStyle = '#ff9820'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = P.orbA * 1.7 + (k * TAU) / 6, ca = Math.cos(a), sa = Math.sin(a), ox = P.x + ca * 62, oy = P.y + sa * 62;
      const bx = ox + SKX * oy, by = SKY * oy - 16 - zOff, c = -sa, s = ca;
      ctx.moveTo(bx + 13 * s, by - 13 * c); ctx.lineTo(bx + 4 * c - 2 * s, by + 4 * s + 2 * c);
      ctx.lineTo(bx - 7 * s, by + 7 * c); ctx.lineTo(bx - 4 * c - 2 * s, by - 4 * s + 2 * c); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
  }
}

function drawPickups() {
  if (!G.pickups.length) return;
  for (const pk of G.pickups) {
    const it = ITEMS[pk.id]; if (!it) continue;
    const sx = pk.x + SKX * pk.y, sy = SKY * pk.y; if (!inView(sx, sy, 48)) continue;
    const bob = Math.sin(G.time * 4.5 + pk.phase) * 4, isHaz = it.slot === 'hazard';
    drawShadow(sx, sy, 12, 5.5, 0.34);
    if (isHaz) {
      const pulse = 18 + Math.sin(G.time * 9 + pk.phase) * 4;
      ctx.strokeStyle = pk.golden ? 'rgba(255,222,72,0.92)' : (pk.id === 'poison_orb' ? 'rgba(124,255,58,0.75)' : 'rgba(255,43,110,0.82)');
      ctx.lineWidth = pk.golden ? 2.8 : 2; ell(sx, sy, pulse, pulse * SKY); ctx.stroke();
      if (pk.golden) ctx.drawImage(SPR.glowGold, sx - 26, sy - 40 + bob, 52, 52);
    }
    const sp = SPR.pickup[pk.id];
    if (sp) ctx.drawImage(sp, sx - 28, sy - 43 + bob);
    if (pk.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.beginPath(); ctx.arc(sx, sy - 15 + bob, 13, 0, TAU); ctx.fill();
    }
    if (pk.id === 'poison_orb' && pk.hp > 0 && pk.hp < 3) hpBar(sx, sy - 33 + bob, 24, pk.hp / 3, pk.golden ? '#ffe46b' : '#7cff3a');
  }
}

function drawBridges(M) {
  if (!M || !M.bridges || !M.bridges.length) return;
  const P = G.player;
  for (const b of M.bridges) {
    if (!inView(b.x0 + SKX * b.y0 + 36, SKY * b.y0 + 20, 96)) continue;
    if (b.open) {
      const dx = P ? b.cx - P.x : 999, dy = P ? b.cy - P.y : 999, d2 = dx * dx + dy * dy;
      if (d2 < 320 * 320) {
        const gx = b.cx + SKX * b.cy, gy = SKY * b.cy;
        ctx.globalAlpha = 0.45 + 0.18 * Math.sin(G.time * 7 + b.phase); ctx.drawImage(SPR.glowFire, gx - 34, gy - 20, 68, 40); ctx.globalAlpha = 1;
        if (d2 < 108 * 108) { ctx.textAlign = 'center'; ctx.font = '900 10px system-ui,sans-serif'; ctx.fillStyle = '#9cf6ff'; ctx.fillText('💨 DASH GAP', gx, gy + 4); }
      }
      if (b.kind === 'sink' && b.shift >= 0.85) continue;
    }
    let wx = b.x0, wy = b.y0, dz = 0, alpha = 1;
    if (b.kind === 'sink') { dz = b.shift * 48; alpha = clamp(1 - b.shift * 0.85, 0.14, 1); }
    else { if (b.orient === 'h') wy += b.slideDir * b.shift * 54; else wx += b.slideDir * b.shift * 54; alpha = clamp(1 - b.shift * 0.28, 0.72, 1); }
    const jitter = b.state === 'warn' ? Math.sin(G.time * 52 + b.phase) * (1.2 + b.warnFrac * 1.8) : 0;
    if (alpha < 0.99) ctx.globalAlpha = alpha;
    const useWarn = b.state === 'warn' && Math.sin(G.time * (14 + b.warnFrac * 18) + b.phase) > -0.25;
    ctx.drawImage(useWarn ? SPR.bridgeIsoWarn : SPR.bridgeIso, wx + SKX * wy - 4 + jitter, SKY * wy - 4 + dz);
    if (alpha < 0.99) ctx.globalAlpha = 1;
  }
}

function drawMagmaFlood(M) {
  const fx = G.fx; if (!M || !fx || (fx.floodT <= 0 && fx.floodWarn <= 0)) return;
  const active = fx.floodT > 0, pulse = 0.5 + 0.5 * Math.sin(G.time * (active ? 7 : 15)), tw = M.tw, th = M.th, solid = M.solid;
  ctx.fillStyle = active ? `rgba(235,56,8,${0.8 + pulse * 0.14})` : `rgba(255,95,18,${0.26 + pulse * 0.28})`;
  ctx.beginPath();
  for (let ty = 0; ty < th; ty++) {
    const wy = MARGIN + ty * T; if (SKY * (wy + T) < viewT - 30 || SKY * wy > viewB + 30) continue;
    for (let tx = 0; tx < tw; tx++) {
      if (solid[ty * tw + tx] !== 1 || ((tx & 3) < 2 && (ty & 3) < 2)) continue;
      const x0 = MARGIN + tx * T + SKX * wy, y0 = SKY * wy;
      if (x0 + T + SKX * T < viewL - 20 || x0 > viewR + 20) continue;
      ctx.moveTo(x0, y0); ctx.lineTo(x0 + T, y0); ctx.lineTo(x0 + T + SKX * T, y0 + SKY * T); ctx.lineTo(x0 + SKX * T, y0 + SKY * T); ctx.closePath();
    }
  }
  ctx.fill();
  ctx.strokeStyle = active ? `rgba(255,222,78,${0.48 + pulse * 0.28})` : `rgba(255,205,70,${0.32 + pulse * 0.25})`; ctx.lineWidth = active ? 2.4 : 1.5; ctx.beginPath();
  for (let ty = 0; ty < th; ty++) {
    const wy = MARGIN + ty * T + T * 0.5; if (SKY * wy < viewT - 30 || SKY * wy > viewB + 30) continue;
    for (let tx = 0; tx < tw; tx++) {
      if (solid[ty * tw + tx] !== 1 || ((tx & 3) < 2 && (ty & 3) < 2)) continue;
      const sx = MARGIN + tx * T + SKX * wy, sy = SKY * wy; if (sx + T < viewL - 20 || sx > viewR + 20) continue;
      const wv = Math.sin(G.time * 5 + tx * 0.9 + ty * 1.1) * 4; ctx.moveTo(sx + 5, sy + wv); ctx.lineTo(sx + T - 5, sy - wv);
    }
  }
  ctx.stroke();
}

function drawShrines() {
  const sw = G.fx && G.fx.swap; if (!sw || !sw.active || !sw.totems.length) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '24px system-ui,sans-serif';
  for (const t of sw.totems) {
    if (!t.alive) continue;
    const sx = t.x + SKX * t.y, sy = SKY * t.y; if (!inView(sx, sy, 140)) continue;
    const bob = Math.sin(G.time * 5 + t.phase) * 5;
    ctx.fillStyle = 'rgba(255,220,70,0.16)'; ctx.fillRect(sx - 18, sy - 260, 36, 260);
    ctx.fillStyle = 'rgba(255,245,165,0.28)'; ctx.fillRect(sx - 6, sy - 260, 12, 260);
    ctx.drawImage(SPR.glowGold, sx - 44, sy - 58 + bob, 88, 88);
    ctx.strokeStyle = '#ffe566'; ctx.lineWidth = 2.6; ell(sx, sy - 2, 24, 12); ctx.stroke();
    ctx.fillText('⛩️', sx, sy - 20 + bob);
  }
}

function drawClone(cl) {
  if (!cl) return;
  const sx = cl.x + SKX * cl.y, sy = SKY * cl.y; if (!inView(sx, sy, 60)) return;
  const bob = Math.abs(Math.sin(cl.walk)) * 2, lw = Math.sin(cl.walk) * 4.5;
  ctx.save(); ctx.drawImage(SPR.glowCyan, sx - 32, sy - 46, 64, 64); ctx.globalAlpha = 0.64;
  ctx.strokeStyle = '#6cf4ff'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
  ctx.moveTo(sx - 3, sy - 8); ctx.lineTo(sx - 3 + lw, sy - 0.5); ctx.moveTo(sx + 3, sy - 8); ctx.lineTo(sx + 3 - lw, sy - 0.5); ctx.stroke();
  ctx.drawImage(SPR.pBody, sx - 14, sy - 30 - bob); ctx.drawImage(SPR.pHead, sx - 15, sy - 41.5 - bob);
  ctx.globalAlpha = 0.92; ctx.textAlign = 'center'; ctx.font = '900 9px system-ui,sans-serif'; ctx.fillStyle = '#a8f9ff'; ctx.fillText('CLONE', sx, sy - 46 - bob); ctx.restore();
}

function drawGrappleLine() {
  const gl = G.fx && G.fx.grappleLine; if (!gl || gl.life <= 0) return;
  const a = clamp(gl.life / gl.max, 0, 1), x1 = gl.x1 + SKX * gl.y1, y1 = SKY * gl.y1 - 14, x2 = gl.x2 + SKX * gl.y2, y2 = SKY * gl.y2 - 14;
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(60,245,255,${a * 0.72})`; ctx.lineWidth = 7 * a + 1.5; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = `rgba(235,255,255,${a})`; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.drawImage(SPR.glowCyan, x2 - 22, y2 - 22, 44, 44); ctx.restore();
}

function drawDroneStrikes() {
  const st = G.fx && G.fx.drone && G.fx.drone.strikes; if (!st || !st.length) return;
  for (const s of st) {
    const a = clamp(s.life / s.max, 0, 1), sx = s.x + SKX * s.y, sy = SKY * s.y, bw = 18 + a * 34;
    ctx.save();
    ctx.fillStyle = `rgba(60,255,215,${a * 0.42})`; ctx.fillRect(sx - bw, sy - 900, bw * 2, 900);
    ctx.fillStyle = `rgba(235,255,250,${a * 0.92})`; ctx.fillRect(sx - bw * 0.34, sy - 900, bw * 0.68, 900);
    ctx.strokeStyle = `rgba(125,255,220,${a})`; ctx.lineWidth = 3.5; ell(sx, sy, s.r * (1.15 - a * 0.3), s.r * SKY * (1.15 - a * 0.3)); ctx.stroke();
    ctx.globalAlpha = a; ctx.drawImage(SPR.glowCyan, sx - s.r, sy - s.r * 0.7, s.r * 2, s.r * 1.4); ctx.restore();
  }
}

function drawMinion(m) {
  const sx = m.x + SKX * m.y, gy = SKY * m.y, sy = gy - (m.z || 0) - 10; if (!inView(sx, sy, 48)) return;
  drawShadow(sx, gy, m.r * 0.85, m.r * 0.42, 0.34);
  if (m.type === 'fire_imp') {
    ctx.drawImage(SPR.glowFire, sx - 22, sy - 22, 44, 44);
    ctx.fillStyle = m.flash > 0 ? '#fff' : '#ff5614'; ctx.strokeStyle = '#ffe57a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(sx, sy, m.r, 0, TAU); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = m.flash > 0 ? '#fff' : '#b82414'; ctx.strokeStyle = '#380904'; ctx.lineWidth = 1.8; ell(sx, sy, m.r * 1.1, m.r * 0.88); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe099';
    for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx + sgn * 6, sy - 8); ctx.lineTo(sx + sgn * 10, sy - 16); ctx.lineTo(sx + sgn * 2, sy - 10); ctx.fill(); }
  }
  ctx.fillStyle = '#fff59d'; ctx.beginPath(); ctx.arc(sx - 4, sy - 2, 2.3, 0, TAU); ctx.arc(sx + 4, sy - 2, 2.3, 0, TAU); ctx.fill();
  if (m.hp < m.max) hpBar(sx, sy - m.r - 10, 26, m.hp / m.max, '#ff7840');
}

const _drawItems = [];
let _drawCount = 0;
function pushDrawItem(y, kind, obj) {
  let slot = _drawItems[_drawCount]; if (!slot) slot = _drawItems[_drawCount] = [0, 0, null];
  slot[0] = y; slot[1] = kind; slot[2] = obj; _drawCount++;
}

function drawSecretIsland(M) {
  const isl = M && M.secretIsland; if (!isl) return;
  const sx = isl.x + SKX * isl.y, sy = SKY * isl.y;
  if (!inView(sx, sy, isl.r + 90)) return;
  const r = isl.r, pulse = 0.65 + 0.35 * Math.sin(G.time * 3.2), bob = Math.sin(G.time * 4) * 3;
  ctx.fillStyle = '#2d1c42'; ell(sx, sy + 18, r * 0.96, r * SKY * 0.96); ctx.fill();
  ctx.fillStyle = '#4c3468'; ell(sx, sy, r, r * SKY); ctx.fill();
  ctx.strokeStyle = `rgba(210,155,255,${0.55 + pulse * 0.35})`; ctx.lineWidth = 3; ell(sx, sy, r - 4, (r - 4) * SKY); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,224,115,0.48)'; ctx.lineWidth = 1.6; ell(sx, sy, r * 0.62, r * 0.62 * SKY); ctx.stroke();
  ctx.drawImage(SPR.glowPurple, sx - 76, sy - 76, 152, 152);
  if (imgOk(SPR3D.sanctuary)) ctx.drawImage(SPR3D.sanctuary, sx - 58, sy - 86 + bob, 116, 116);
  // 3 Arcane Chests arrayed around the sanctuary
  const cImg = imgOk(SPR3D.chest) ? SPR3D.chest : SPR.chest;
  for (const off of [[-46, 14], [0, 26], [46, 14]]) {
    const cx = sx + off[0], cy = sy + off[1];
    ctx.drawImage(SPR.glowGold, cx - 26, cy - 38, 52, 52);
    ctx.drawImage(cImg, cx - 24, cy - 42, 48, 48);
  }
  // Mysterious Wizard greeting the rider
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '26px system-ui,sans-serif';
  ctx.fillText('🧙‍♂️', sx, sy - 20 + bob);
  ctx.font = '900 11px system-ui,sans-serif'; ctx.fillStyle = '#f3d5ff';
  ctx.fillText(isl.visited ? '✨ NORTH SANCTUARY' : '🧙‍♂️ SECRET NORTH ISLAND (LAND HERE!)', sx, sy - 66 + bob);
  ctx.textBaseline = 'alphabetic';
}

function drawRiderBreath() {
  const br = G.fx && G.fx.riderBreath; if (!br || br.life <= 0) return;
  const a = clamp(br.life / br.max, 0, 1);
  const sx = br.x + SKX * br.y, sy = SKY * br.y - (br.z || 14);
  const x1 = br.x + Math.cos(br.a - 0.45) * br.range, y1 = br.y + Math.sin(br.a - 0.45) * br.range;
  const x2 = br.x + Math.cos(br.a + 0.45) * br.range, y2 = br.y + Math.sin(br.a + 0.45) * br.range;
  ctx.globalAlpha = a * 0.55; ctx.fillStyle = '#ff6a18';
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(x1 + SKX * y1, SKY * y1 - (br.z || 14)); ctx.lineTo(x2 + SKX * y2, SKY * y2 - (br.z || 14)); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = a * 0.72; ctx.fillStyle = '#fff088';
  ctx.beginPath(); ctx.moveTo(sx, sy);
  const mx1 = br.x + Math.cos(br.a - 0.2) * br.range * 0.78, my1 = br.y + Math.sin(br.a - 0.2) * br.range * 0.78;
  const mx2 = br.x + Math.cos(br.a + 0.2) * br.range * 0.78, my2 = br.y + Math.sin(br.a + 0.2) * br.range * 0.78;
  ctx.lineTo(mx1 + SKX * my1, SKY * my1 - (br.z || 14)); ctx.lineTo(mx2 + SKX * my2, SKY * my2 - (br.z || 14)); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawJournalDrops() {
  const drops = G.journalDrops; if (!drops || !drops.length) return;
  const M = G.M;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const d of drops) {
    if (d.warnOnly && M && M.bridges) { const br = M.bridges[d.bridgeIdx]; if (!br || br.state !== 'warn') continue; }
    const sx = d.x + SKX * d.y, sy = SKY * d.y - (d.z || 14);
    if (!inView(sx, sy, 64)) continue;
    const bob = Math.sin(G.time * 5 + (d.phase || 0)) * 5;
    ctx.drawImage(SPR.glowGold, sx - 28, sy - 28 + bob, 56, 56);
    ctx.strokeStyle = d.col || '#ffe48c'; ctx.lineWidth = 2; ell(sx, SKY * d.y, 18, 18 * SKY); ctx.stroke();
    ctx.font = '20px system-ui,sans-serif'; ctx.fillText(d.emoji || '📜', sx, sy + bob);
    ctx.font = '900 9px system-ui,sans-serif'; ctx.fillStyle = d.col || '#ffe88a';
    ctx.fillText(d.label || 'JOURNAL', sx, sy - 20 + bob);
  }
  ctx.textBaseline = 'alphabetic';
}

function drawPortals() {
  const pt = G.portals; if (!pt) return;
  const pulse = 1 + 0.14 * Math.sin(G.time * 9);
  for (const [x, y, col, lbl] of [[pt.ax, pt.ay, '#5ee8ff', 'A'], [pt.bx, pt.by, '#e078ff', 'B']]) {
    const sx = x + SKX * y, sy = SKY * y; if (!inView(sx, sy, 56)) continue;
    ctx.drawImage(lbl === 'A' ? SPR.glowCyan : SPR.glowPurple, sx - 32, sy - 32, 64, 64);
    ctx.strokeStyle = col; ctx.lineWidth = 3; ell(sx, sy - 8, 22 * pulse, 15 * pulse); ctx.stroke();
    ctx.fillStyle = 'rgba(20,8,40,0.65)'; ell(sx, sy - 8, 15 * pulse, 10 * pulse); ctx.fill();
  }
}

function drawMiniWyrm() {
  const mw = G.miniWyrm; if (!mw || !mw.segs) return;
  ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#7a3c06'; ctx.lineWidth = 1.4;
  for (let i = mw.segs.length - 1; i >= 0; i--) {
    const s = mw.segs[i], sx = s.x + SKX * s.y, sy = SKY * s.y - 18 - Math.sin(G.time * 7 + i * 0.5) * 3;
    if (!inView(sx, sy, 28)) continue;
    const r = i === 0 ? 8.5 : Math.max(3.5, 7.2 - i * 0.35);
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill(); ctx.stroke();
  }
}

function drawMirrorArmy() {
  const P = G.player; if (!P || P.dead || !(G.asc && G.asc.forbMirrorArmy)) return;
  ctx.save(); ctx.globalAlpha = 0.55;
  for (const [ox, oy] of [[-36, 0], [36, 0], [0, -28], [0, 28]]) {
    const sx = (P.x + ox) + SKX * (P.y + oy), sy = SKY * (P.y + oy) - (P.z || 0);
    if (!inView(sx, sy, 48)) continue;
    ctx.drawImage(SPR.glowCyan, sx - 20, sy - 34, 40, 40);
    if (imgOk(SPR3D.hero)) ctx.drawImage(SPR3D.hero, sx - 22, sy - 41, 44, 44);
    else { ctx.drawImage(SPR.pBody, sx - 14, sy - 30); ctx.drawImage(SPR.pHead, sx - 15, sy - 41.5); }
  }
  ctx.restore();
}

function drawAltar() {
  const al = G.altar; if (!al || al.used) return;
  const sx = al.x + SKX * al.y, sy = SKY * al.y; if (!inView(sx, sy, 68)) return;
  const pulse = 0.72 + 0.28 * Math.sin(G.time * 5 + (al.phase || 0)), bob = Math.sin(G.time * 4) * 3;
  drawShadow(sx, sy, 24, 11, 0.38);
  ctx.globalAlpha = 0.65 * pulse; ctx.drawImage(SPR.glowRuby, sx - 48, sy - 58, 96, 96); ctx.globalAlpha = 1;
  if (imgOk(SPR3D.altar)) {
    ctx.drawImage(SPR3D.altar, sx - 38, sy - 64 + bob * 0.5, 76, 76);
  } else {
    ctx.fillStyle = '#380914'; ctx.strokeStyle = '#ff3868'; ctx.lineWidth = 2.2;
    ell(sx, sy - 2, 22, 11); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '24px system-ui,sans-serif';
    ctx.fillText('🩸', sx, sy - 22 + bob);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 10px system-ui,sans-serif'; ctx.fillStyle = '#ff9bb4';
  ctx.fillText('🩸 CURSED ALTAR', sx, sy - 54 + bob * 0.5);
  ctx.textBaseline = 'alphabetic';
}

function drawGhostRival() {
  if (!G.ghostData || !window.DRAGON_META || G.state !== 'playing') return;
  const pt = window.DRAGON_META.sampleGhostAt(G.ghostData, G.time);
  if (!pt) return;
  const sx = pt.x + SKX * pt.y, sy = SKY * pt.y; if (!inView(sx, sy, 60)) return;
  const bob = Math.sin(G.time * 9) * 2;
  ctx.save(); ctx.globalAlpha = 0.45;
  ctx.drawImage(SPR.glowCyan, sx - 26, sy - 42, 52, 52);
  ctx.drawImage(SPR.pBody, sx - 14, sy - 30 - bob); ctx.drawImage(SPR.pHead, sx - 15, sy - 41.5 - bob);
  ctx.globalAlpha = 0.85; ctx.textAlign = 'center'; ctx.font = '900 9.5px system-ui,sans-serif'; ctx.fillStyle = '#c8f8ff';
  ctx.fillText('👻 GHOST', sx, sy - 46 - bob);
  ctx.restore();
}

function drawWorld() {
  const R = G.R, D = G.dragon, P = G.player; segBarsDrawn = 0; segFlashDrawn = 0;
  const mx0 = clamp(viewL + PADX - 4, 0, R.w), my0 = clamp(viewT + PADY - 4, 0, R.h), mx1 = clamp(viewR + PADX + 4, 0, R.w), my1 = clamp(viewB + PADY + 4, 0, R.h);
  const inDark = G.darkSide && G.darkSide.active;
  let floorCv = R.canvas;
  if (inDark) {
    if (!R.darkCanvas || R.darkCanvas.width !== R.canvas.width || R.darkCanvas.height !== R.canvas.height) {
      const dc = document.createElement('canvas'); dc.width = R.canvas.width; dc.height = R.canvas.height;
      const dg = dc.getContext('2d');
      dg.drawImage(R.canvas, 0, 0);
      dg.globalCompositeOperation = 'source-atop';
      dg.fillStyle = 'rgba(4,4,8,0.88)';
      dg.fillRect(0, 0, dc.width, dc.height);
      R.darkCanvas = dc;
    }
    floorCv = R.darkCanvas;
  }
  if (mx1 - mx0 > 1 && my1 - my0 > 1) ctx.drawImage(floorCv, mx0 * MAP_K, my0 * MAP_K, (mx1 - mx0) * MAP_K, (my1 - my0) * MAP_K, mx0 - PADX, my0 - PADY, mx1 - mx0, my1 - my0);
  drawSecretIsland(G.M); drawBridges(G.M); drawMagmaFlood(G.M); drawBraziers(G.M); drawHazards(); drawDiveTelegraph(D); drawPortals(); drawAltar(); drawPickups(); drawJournalDrops(); drawShrines(); drawRiderBreath(); drawMirrorArmy(); drawMiniWyrm(); drawGhostRival();
  for (const r of G.rings) {
    const sx = r.x + SKX * r.y, sy = SKY * r.y; if (!inView(sx, sy, r.max + 10)) continue;
    const t = 1 - r.life / r.maxLife, rad = lerp(r.r, r.max, t);
    ctx.strokeStyle = `rgba(${r.col},${1 - t})`; ctx.lineWidth = 3 * (1 - t) + 1; ell(sx, sy - 5, rad, rad * SKY); ctx.stroke();
  }
  _drawCount = 0;
  for (const c of G.chests) if (inView(c.x + SKX * c.y, SKY * c.y, 70)) pushDrawItem(c.y, 0, c);
  for (const s of D.segs) if (s.alive && inView(s.x + SKX * s.y, SKY * s.y - (s.z || 0) * 0.5, 85 + (s.z || 0))) pushDrawItem(s.y + (s.z || 0) * 6 - s.i * 0.01, s.i === D.leader ? 2 : 1, s);
  for (const m of G.minions) if (m.alive && inView(m.x + SKX * m.y, SKY * m.y, 50)) pushDrawItem(m.y + (m.z || 0) * 2, 5, m);
  if (G.fx && G.fx.clone) pushDrawItem(G.fx.clone.y, 4, G.fx.clone);
  if (P && !P.dead) pushDrawItem(G.fx && G.fx.riderT > 0 ? 1e9 : (P.y + (P.z || 0) * 2), 3, P);
  _drawItems.length = _drawCount; _drawItems.sort((a, b) => a[0] - b[0]);
  let wingsDrawn = false; const wingZ = D.flight.wingOpen > 0.02;
  for (let i = 0; i < _drawCount; i++) {
    const it = _drawItems[i];
    if (wingZ && !wingsDrawn && (it[1] === 1 || it[1] === 2) && (it[2].z || 0) > 8) { drawWings(D); wingsDrawn = true; }
    if (it[1] === 0) drawChest(it[2]);
    else if (it[1] === 1 || it[1] === 2) {
      const dsOn = G.darkSide && G.darkSide.active;
      if (dsOn) { ctx.save(); ctx.globalAlpha = 0.28; }
      if (it[1] === 1) drawSegment(it[2], D); else drawHead(it[2], D);
      if (dsOn) ctx.restore();
    }
    else if (it[1] === 4) drawClone(it[2]); else if (it[1] === 5) drawMinion(it[2]); else drawPlayer(it[2]);
  }
  if (wingZ && !wingsDrawn) drawWings(D);
  drawGrappleLine(); drawDroneStrikes();
  if (G.bullets.length) {
    ctx.lineCap = 'round'; ctx.lineWidth = (G.bullets[0].r || 4) * 1.1; ctx.strokeStyle = 'rgba(255,240,175,0.56)'; ctx.beginPath();
    let hasNorm = false, hasCrit = false, anyNormVis = false, anyCritVis = false;
    for (const b of G.bullets) {
      const bx = b.x + SKX * b.y, by = SKY * b.y - b.z;
      if (!inView(bx, by, 40)) { b._vis = 0; continue; }
      b._vis = 1; b._bx = bx; b._by = by;
      if (b.crit) anyCritVis = true; else anyNormVis = true;
      if (b.prev) {
        if (b.crit) hasCrit = true;
        else { ctx.moveTo(b.px + SKX * b.py, SKY * b.py - b.pz); ctx.lineTo(bx, by); hasNorm = true; }
      }
    }
    if (hasNorm) ctx.stroke();
    if (hasCrit) {
      ctx.strokeStyle = 'rgba(255,220,60,0.72)'; ctx.beginPath();
      for (const b of G.bullets) if (b._vis && b.crit && b.prev) { ctx.moveTo(b.px + SKX * b.py, SKY * b.py - b.pz); ctx.lineTo(b._bx, b._by); }
      ctx.stroke();
    }
    if (anyNormVis) {
      ctx.fillStyle = 'rgba(255,212,95,0.44)'; ctx.beginPath();
      for (const b of G.bullets) if (b._vis && !b.crit) { const r = b.r + 3.2; ctx.moveTo(b._bx + r, b._by); ctx.arc(b._bx, b._by, r, 0, TAU); }
      ctx.fill();
      ctx.fillStyle = '#fffef2'; ctx.beginPath();
      for (const b of G.bullets) if (b._vis && !b.crit) { const r = b.r + 0.5; ctx.moveTo(b._bx + r, b._by); ctx.arc(b._bx, b._by, r, 0, TAU); }
      ctx.fill();
    }
    if (anyCritVis) {
      let critSprites = 0, extraCrit = false;
      for (const b of G.bullets) if (b._vis && b.crit) {
        if (critSprites < 8) { critSprites++; const gs = (b.r + 5) * 2.0; ctx.drawImage(SPR.glowCrit, b._bx - gs * 0.5, b._by - gs * 0.5, gs, gs); }
        else extraCrit = true;
      }
      if (extraCrit) {
        ctx.fillStyle = '#ffe34d'; ctx.beginPath();
        let skip = 8;
        for (const b of G.bullets) if (b._vis && b.crit) {
          if (skip > 0) { skip--; continue; }
          const r = b.r + 2.4; ctx.moveTo(b._bx + r, b._by); ctx.arc(b._bx, b._by, r, 0, TAU);
        }
        ctx.fill();
      }
    }
  }
  if (G.fireballs.length) {
    ctx.strokeStyle = 'rgba(255,95,20,0.7)'; ctx.lineWidth = 8; ctx.beginPath(); let hasFb = false;
    for (const f of G.fireballs) {
      const fx = f.x + SKX * f.y, fy = SKY * f.y - 15; if (!inView(fx, fy, 40)) { f._vis = 0; continue; }
      f._vis = 1; f._fx = fx; f._fy = fy;
      if (f.trail && f.trail.length >= 4) { ctx.moveTo(f.trail[0] + SKX * f.trail[1], SKY * f.trail[1] - 15); ctx.lineTo(fx, fy); hasFb = true; }
    }
    if (hasFb) ctx.stroke();
    for (const f of G.fireballs) if (f._vis) { const gs = (f.r + 7) * 2.2; ctx.drawImage(SPR.glowFire, f._fx - gs * 0.5, f._fy - gs * 0.5, gs, gs); }
  }
  if (G.arcs.length) {
    ctx.strokeStyle = 'rgba(170,240,255,0.88)'; ctx.lineWidth = 2.4; ctx.beginPath(); let anyArc = false;
    for (const a of G.arcs) {
      const x1 = a.x1 + SKX * a.y1, y1 = SKY * a.y1 - 14 - (a.z1 || 0), x2 = a.x2 + SKX * a.y2, y2 = SKY * a.y2 - 14 - (a.z2 || 0);
      if (!inView((x1 + x2) * 0.5, (y1 + y2) * 0.5, 180)) continue;
      anyArc = true; ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + (x2 - x1) * 0.35 + (Math.random() - 0.5) * 11, y1 + (y2 - y1) * 0.35 + (Math.random() - 0.5) * 11);
      ctx.lineTo(x1 + (x2 - x1) * 0.68 + (Math.random() - 0.5) * 11, y1 + (y2 - y1) * 0.68 + (Math.random() - 0.5) * 11);
      ctx.lineTo(x2, y2);
    }
    if (anyArc) ctx.stroke();
  }
  if (G.beams && G.beams.length) {
    ctx.lineCap = 'round';
    for (const bm of G.beams) {
      const a = clamp(bm.life / bm.max, 0, 1);
      const x1 = bm.x1 + SKX * bm.y1, y1 = SKY * bm.y1 - 16, x2 = bm.x2 + SKX * bm.y2, y2 = SKY * bm.y2 - 16;
      ctx.globalAlpha = a * 0.45; ctx.strokeStyle = bm.col; ctx.lineWidth = bm.w * 1.35 * a; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.globalAlpha = a; ctx.strokeStyle = '#fff'; ctx.lineWidth = bm.w * 0.52 * a; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (G.asc && G.asc.weakpoint && D && G.asc.weakSeg >= 0 && D.segs[G.asc.weakSeg] && D.segs[G.asc.weakSeg].alive) {
    const ws = D.segs[G.asc.weakSeg], wx = ws.x + SKX * ws.y, wy = SKY * ws.y - 16 - (ws.z || 0);
    ctx.strokeStyle = '#ffe866'; ctx.lineWidth = 2.6; ell(wx, wy, ws.dr + 6, (ws.dr + 6) * 0.72); ctx.stroke();
  }
  if (G.parts.length) {
    let lastCol = '', lastA = -1;
    for (const p of G.parts) {
      const sx = p.x + SKX * p.y, sy = SKY * p.y - p.z; if (!inView(sx, sy, 12)) continue;
      const qa = Math.round(clamp(p.life / p.max, 0, 1) * 8) / 8;
      if (qa !== lastA) { lastA = qa; ctx.globalAlpha = qa; }
      if (p.col !== lastCol) { lastCol = p.col; ctx.fillStyle = p.col; }
      ctx.fillRect(sx - p.size * 0.5, sy - p.size * 0.5, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
  if (G.darkSide && G.darkSide.active) {
    const ds = G.darkSide;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(14, 5, 32, 0.44)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    ctx.textAlign = 'center';
    // Glowing Mushrooms & Shadow Herbs
    for (const f of ds.forage) {
      const sx = f.x + SKX * f.y, sy = SKY * f.y;
      const col = f.kind === 'mushroom' ? '#d6a4ff' : '#72ffaa';
      ctx.fillStyle = f.kind === 'mushroom' ? 'rgba(180,110,255,0.22)' : 'rgba(90,255,160,0.22)';
      ctx.beginPath(); ctx.arc(sx, sy, 18 + Math.sin(ds.t * 4) * 2, 0, TAU); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.font = '900 20px system-ui,sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(f.emoji, sx, sy + 7);
    }
    // Roaming Shadow Animals (custom animated procedural art)
    for (const a of ds.animals) {
      const sx = a.x + SKX * a.y, sy = SKY * a.y;
      const dir = (a.vx || 0) >= 0 ? 1 : -1;
      const stride = Math.sin(ds.t * (a.emoji === '🐇' ? 14 : 10) + a.x * 0.05);
      const bob = a.emoji === '🐇' ? Math.abs(stride) * 7 : Math.abs(stride) * 2.5;
      ctx.save();
      // Ground shadow + subtle glowing hunt aura
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ell(sx, sy + 10, 16, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,102,0.42)'; ctx.lineWidth = 1.4;
      ell(sx, sy + 9, 19, 9); ctx.stroke();

      ctx.translate(sx, sy - bob);
      ctx.scale(dir, 1);

      if (a.emoji === '🦌') {
        // Shadow Stag: sleek indigo body, striding legs, glowing cyan-gold antlers
        ctx.strokeStyle = '#3b2454'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-7, 4); ctx.lineTo(-9 - stride * 4, 12);
        ctx.moveTo(6, 4);  ctx.lineTo(8 + stride * 4, 12);
        ctx.stroke();
        ctx.fillStyle = '#4c2d6e'; ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 1.4;
        ell(0, 0, 12, 7); ctx.fill(); ctx.stroke();
        // Neck + head
        ctx.beginPath(); ctx.moveTo(7, -3); ctx.lineTo(12, -11); ctx.lineTo(16, -9); ctx.lineTo(11, -1); ctx.closePath(); ctx.fill();
        // Glowing branching antlers
        ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(11, -11); ctx.lineTo(9, -20); ctx.lineTo(5, -23);
        ctx.moveTo(9, -16); ctx.lineTo(14, -20);
        ctx.stroke();
        // Glowing amber eye
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(13, -10, 1.8, 0, TAU); ctx.fill();
      } else if (a.emoji === '🐗') {
        // Shadow Boar: stocky bristled plum body, curved ivory tusks, fiery eye
        ctx.strokeStyle = '#2e1633'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-7, 5); ctx.lineTo(-8 - stride * 3, 11);
        ctx.moveTo(6, 5);  ctx.lineTo(7 + stride * 3, 11);
        ctx.stroke();
        ctx.fillStyle = '#52213d'; ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 1.5;
        ell(0, 1, 13, 9); ctx.fill(); ctx.stroke();
        // Bristle ridge
        ctx.strokeStyle = '#ff9852'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-8, -7); ctx.lineTo(4, -8); ctx.stroke();
        // Curved ivory tusk
        ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(11, 2); ctx.quadraticCurveTo(17, 1, 15, -5); ctx.stroke();
        // Fiery eye
        ctx.fillStyle = '#ff4a4a'; ctx.beginPath(); ctx.arc(8, -2, 2, 0, TAU); ctx.fill();
      } else {
        // Shadow Hare: agile crouched silhouette, tall twitching ears, fluffy tail
        ctx.fillStyle = '#e2d4f0'; ctx.beginPath(); ctx.arc(-9, 2, 3.2, 0, TAU); ctx.fill();
        ctx.fillStyle = '#5b4b7a'; ctx.strokeStyle = '#d8b4fe'; ctx.lineWidth = 1.4;
        ell(0, 2, 9, 6.5); ctx.fill(); ctx.stroke();
        // Head
        ctx.beginPath(); ctx.arc(7, -2, 5.2, 0, TAU); ctx.fill(); ctx.stroke();
        // Tall ears with lavender inner glow
        const earTilt = Math.sin(ds.t * 12) * 0.12;
        ctx.save(); ctx.translate(6, -6); ctx.rotate(earTilt);
        ctx.fillStyle = '#5b4b7a'; ell(-1, -6, 2.4, 6.5); ctx.fill();
        ctx.fillStyle = '#f0abfc'; ell(-1, -6, 1.1, 4.2); ctx.fill();
        ctx.restore();
        // Glowing eye
        ctx.fillStyle = '#7cf4ff'; ctx.beginPath(); ctx.arc(9, -3, 1.6, 0, TAU); ctx.fill();
      }
      ctx.restore();
      if (a.hp < a.maxHp) hpBar(sx, sy - 24 - bob, 34, a.hp / a.maxHp, '#ffbe66');
    }
    // Dropped Animal Parts
    for (const d of ds.drops) {
      const sx = d.x + SKX * d.y, sy = SKY * d.y;
      ctx.fillStyle = 'rgba(255,232,120,0.28)';
      ctx.beginPath(); ctx.arc(sx, sy, 18 + Math.sin(ds.t * 6) * 2.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffe878'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '900 20px system-ui,sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(d.emoji, sx, sy + 7);
    }
    // Shadow Merchant
    if (ds.merchant && !ds.merchantUsed) {
      const mx = ds.merchant.x + SKX * ds.merchant.y, my = SKY * ds.merchant.y;
      const pulse = 1 + Math.sin(ds.t * 4 + 1) * 0.12;
      ctx.save();
      ctx.fillStyle = 'rgba(170, 90, 255, 0.24)';
      ctx.beginPath(); ctx.arc(mx, my, 30 * pulse, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#d6a4ff'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.textAlign = 'center'; ctx.font = '900 24px system-ui,sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText('🧙‍♂️', mx, my + 8);
      ctx.font = '900 11px system-ui,sans-serif'; ctx.fillStyle = '#e6c2ff';
      ctx.fillText('SHADOW MERCHANT', mx, my - 24);
      ctx.restore();
    }
    if (ds.stalkers) for (const s of ds.stalkers) {
      const sx = s.x + SKX * s.y, sy = SKY * s.y;
      ctx.fillStyle = 'rgba(20,5,35,0.85)'; ctx.beginPath(); ctx.arc(sx, sy, 18, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ff4a8a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '900 20px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('👤', sx, sy + 7);
    }
    if (ds.obsidian) for (const o of ds.obsidian) {
      const sx = o.x + SKX * o.y, sy = SKY * o.y;
      ctx.fillStyle = 'rgba(30,10,50,0.85)'; ctx.beginPath(); ctx.arc(sx, sy, 20, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#f3b8ff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '900 20px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('🖤', sx, sy + 7);
    }
    if (ds.wisps) for (const w of ds.wisps) {
      const sx = w.x + SKX * w.y, sy = SKY * w.y;
      ctx.fillStyle = 'rgba(110,240,255,0.28)'; ctx.beginPath(); ctx.arc(sx, sy, 16, 0, TAU); ctx.fill();
      ctx.font = '900 18px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('👻', sx, sy + 6);
    }
    if (ds.darkPuzzle) {
      const sx = ds.darkPuzzle.x + SKX * ds.darkPuzzle.y, sy = SKY * ds.darkPuzzle.y;
      ctx.fillStyle = 'rgba(255,232,120,0.28)'; ctx.beginPath(); ctx.arc(sx, sy, 22, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffe878'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.font = '900 22px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('🧩', sx, sy + 8);
    }
  }
  if (G.architect && G.architect.active) {
    const ar = G.architect, sx = ar.x + SKX * ar.y, sy = SKY * ar.y - 36;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ar.phase * 1.4);
    ctx.fillStyle = 'rgba(185, 110, 255, 0.28)';
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffe878'; ctx.lineWidth = 3;
    ctx.strokeRect(-26, -26, 52, 52);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#7cf4ff'; ctx.strokeRect(-26, -26, 52, 52);
    ctx.restore();
    ctx.textAlign = 'center'; ctx.font = '900 30px system-ui,sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText('👁️', sx, sy + 10);
    hpBar(sx, sy - 46, 96, ar.hp / ar.maxHp, '#d6a4ff');
    ctx.font = '900 12px system-ui,sans-serif'; ctx.fillStyle = '#ffe878';
    ctx.fillText('⚡ ARCHITECT OF THE SKY', sx, sy - 54);
  }
  if (G.chaosPickups && G.chaosPickups.length) {
    ctx.textAlign = 'center';
    for (const cp of G.chaosPickups) {
      const sx = cp.x + SKX * cp.y, sy = SKY * cp.y - 6 - Math.sin(cp.phase) * 4;
      ctx.fillStyle = 'rgba(255,45,110,0.24)'; ctx.beginPath(); ctx.arc(sx, sy, 20, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ff4a8a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '900 20px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(cp.emoji, sx, sy + 7);
      ctx.font = '900 10px system-ui,sans-serif'; ctx.fillStyle = '#ff9ec2'; ctx.fillText(cp.name, sx, sy - 22);
    }
  }
  if (G.M && G.M.outerIslands && !(G.darkSide && G.darkSide.active)) {
    for (const is of G.M.outerIslands) {
      const sx = is.x + SKX * is.y, sy = SKY * is.y;
      if (!inView(sx, sy, 90)) continue;
      ctx.fillStyle = '#1f1622'; ell(sx, sy + 10, is.r * 0.96, is.r * 0.56); ctx.fill();
      ctx.fillStyle = is.col; ctx.strokeStyle = '#ff9852'; ctx.lineWidth = 2.2;
      ell(sx, sy, is.r, is.r * 0.58); ctx.fill(); ctx.stroke();
      if (!is.taken) {
        const it = ITEMS[is.item];
        ctx.font = '900 18px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffe066';
        ctx.fillText((it && it.emoji) || '🎁', sx, sy - 6 + Math.sin(G.time * 4) * 3);
      }
    }
    for (const u of (G.M.updrafts || [])) {
      const sx = u.x + SKX * u.y, sy = SKY * u.y;
      if (!inView(sx, sy, 60)) continue;
      const p = (G.time * 1.8) % 1;
      ctx.save();
      ctx.strokeStyle = `rgba(125,245,255,${(1 - p) * 0.9})`; ctx.lineWidth = 2.6;
      ell(sx, sy - p * 34, u.r * (0.6 + p * 0.45), u.r * 0.36 * (0.6 + p * 0.45)); ctx.stroke();
      ctx.fillStyle = 'rgba(125,245,255,0.3)'; ell(sx, sy, u.r, u.r * 0.56); ctx.fill();
      ctx.strokeStyle = '#7cf4ff'; ctx.lineWidth = 2; ell(sx, sy, u.r, u.r * 0.56); ctx.stroke();
      ctx.font = '900 11px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#e0fcff';
      ctx.fillText(`▲ ${u.label || 'UP'}`, sx, sy + 4 - p * 10);
      ctx.restore();
    }
    // Destructible Explosive Magma Barrels
    for (const b of (G.M.barrels || [])) {
      if (b.exploded) continue;
      const sx = b.x + SKX * b.y, sy = SKY * b.y;
      if (!inView(sx, sy, 48)) continue;
      const pulse = 0.85 + Math.sin(G.time * 6 + b.x) * 0.15;
      ctx.save();
      ctx.fillStyle = 'rgba(255,90,20,0.25)'; ell(sx, sy + 2, b.r * pulse, b.r * 0.58 * pulse); ctx.fill();
      ctx.strokeStyle = '#ff7b1c'; ctx.lineWidth = 1.8; ell(sx, sy + 2, b.r, b.r * 0.58); ctx.stroke();
      ctx.font = '900 18px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.fillText('🛢️', sx, sy + 5);
      ctx.restore();
    }
    const tracePlat = (shape, cx0, cy0, rx0, ry0) => {
      ctx.beginPath();
      if (shape === 'tile') {
        // Beveled isometric stone tile rectangle
        ctx.moveTo(cx0 - rx0 * 0.88, cy0 - ry0 * 0.18);
        ctx.lineTo(cx0 - rx0 * 0.08, cy0 - ry0 * 0.92);
        ctx.lineTo(cx0 + rx0 * 0.92, cy0 - ry0 * 0.12);
        ctx.lineTo(cx0 + rx0 * 0.12, cy0 + ry0 * 0.92);
        ctx.closePath();
      } else if (shape === 'oct') {
        // Stepped octagonal ruin pad
        const c = 0.42;
        ctx.moveTo(cx0 - rx0 * c, cy0 - ry0);
        ctx.lineTo(cx0 + rx0 * c, cy0 - ry0);
        ctx.lineTo(cx0 + rx0, cy0 - ry0 * c);
        ctx.lineTo(cx0 + rx0, cy0 + ry0 * c);
        ctx.lineTo(cx0 + rx0 * c, cy0 + ry0);
        ctx.lineTo(cx0 - rx0 * c, cy0 + ry0);
        ctx.lineTo(cx0 - rx0, cy0 + ry0 * c);
        ctx.lineTo(cx0 - rx0, cy0 - ry0 * c);
        ctx.closePath();
      } else if (shape === 'hex') {
        // Hexagonal crystal terrace
        for (let k = 0; k < 6; k++) {
          const a = (k * TAU) / 6;
          const px = cx0 + Math.cos(a) * rx0, py = cy0 + Math.sin(a) * ry0;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else if (shape === 'diamond') {
        // Sharp diamond sanctuary citadel
        ctx.moveTo(cx0, cy0 - ry0 * 1.08);
        ctx.lineTo(cx0 + rx0 * 1.08, cy0);
        ctx.lineTo(cx0, cy0 + ry0 * 1.08);
        ctx.lineTo(cx0 - rx0 * 1.08, cy0);
        ctx.closePath();
      } else if (shape === 'island') {
        // Jagged floating sky island silhouette
        const pts = [[-1.0, -0.1], [-0.72, -0.78], [-0.15, -0.98], [0.48, -0.82], [0.98, -0.26], [0.85, 0.55], [0.22, 0.96], [-0.52, 0.84], [-0.94, 0.38]];
        pts.forEach(([px, py], idx) => { if (idx === 0) ctx.moveTo(cx0 + px * rx0, cy0 + py * ry0); else ctx.lineTo(cx0 + px * rx0, cy0 + py * ry0); });
        ctx.closePath();
      } else {
        // L10 Crown Summit: winged star-citadel
        const pts = [[0, -1.12], [0.32, -0.45], [1.18, -0.58], [0.72, 0.12], [0.96, 0.72], [0, 0.95], [-0.96, 0.72], [-0.72, 0.12], [-1.18, -0.58], [-0.32, -0.45]];
        pts.forEach(([px, py], idx) => { if (idx === 0) ctx.moveTo(cx0 + px * rx0, cy0 + py * ry0); else ctx.lineTo(cx0 + px * rx0, cy0 + py * ry0); });
        ctx.closePath();
      }
    };
    const plats = G.M.upperPlats || [];
    // Faint stepping-path energy guide lines connecting L1 -> L2 -> ... -> L10
    if (plats.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,232,120,0.22)'; ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      for (let i = 0; i < plats.length - 1; i++) {
        const a = plats[i], b = plats[i + 1];
        ctx.moveTo(a.x + SKX * a.y, SKY * a.y - a.z);
        ctx.lineTo(b.x + SKX * b.y, SKY * b.y - b.z);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    const curLayer = (G.player && G.player.skyLayer) || 0;
    const P = G.player, D = G.dragon;
    for (const up of plats) {
      const sx = up.x + SKX * up.y, gy = SKY * up.y, sy = gy - up.z;
      if (!inView(sx, sy, 150) && !inView(sx, gy, 150)) continue;
      const isCur = up.layer === curLayer;
      const isAbove = up.layer > curLayer;
      const shape = up.shape || 'oct';
      const tier = up.layer <= 2 ? 1 : (up.layer <= 5 ? 2 : (up.layer <= 7 ? 3 : 4));
      const underMe = P && Math.hypot(P.x - up.x, P.y - up.y) <= up.r + 10 && isAbove;
      // Smart occlusion fade: solid & crisp by default; only fade when player or dragon head is directly underneath
      let occluded = false;
      if (isAbove && P) {
        const psx = P.x + SKX * P.y, psy = SKY * P.y - (P.z || 0);
        if (Math.hypot(psx - sx, psy - sy) < up.r * 1.05) occluded = true;
      }
      if (!occluded && isAbove && D && D.segs && D.segs[0]) {
        const dsx = D.segs[0].x + SKX * D.segs[0].y, dsy = SKY * D.segs[0].y;
        if (Math.hypot(dsx - sx, dsy - sy) < up.r * 0.95) occluded = true;
      }
      ctx.save();
      const rx = up.r, ry = up.r * 0.56;
      const thick = tier === 1 ? 16 : (tier === 2 ? 12 : (tier === 3 ? 14 : 13));

      // Vertical dashed tether beam connecting floating platform down to its exact maze footprint
      if (up.layer <= 4 || underMe) {
        ctx.strokeStyle = underMe ? 'rgba(124,244,255,0.75)' : 'rgba(255,220,120,0.22)';
        ctx.lineWidth = underMe ? 2.2 : 1.2;
        ctx.setLineDash([4, 6]);
        ctx.beginPath(); ctx.moveTo(sx, gy); ctx.lineTo(sx, sy + thick * 0.8); ctx.stroke();
        ctx.setLineDash([]);
      }
      // Ground footprint pad (lights up with ▲ JUMP L# when you stand inside it!)
      ctx.globalAlpha = underMe ? 0.82 : (isCur ? 0.34 : 0.2);
      ctx.fillStyle = underMe ? 'rgba(124,244,255,0.28)' : '#06030a';
      tracePlat(shape, sx, gy + 4, rx * 0.86, ry * 0.86); ctx.fill();
      if (underMe) {
        ctx.strokeStyle = '#7cf4ff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.globalAlpha = 0.95; ctx.font = '900 11px system-ui,sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#e0fcff'; ctx.fillText(`▲ JUMP L${up.layer}`, sx, gy - 6);
      }

      ctx.globalAlpha = occluded ? 0.32 : (isCur ? 1.0 : 0.95);

      // Tier 1 (L1-L2): Short broken stone support pillar anchoring to the ruin below
      if (tier === 1) {
        ctx.fillStyle = '#241c29';
        ctx.fillRect(sx - 10, sy + thick - 2, 20, Math.min(34, up.z * 0.55));
        ctx.strokeStyle = 'rgba(255,200,140,0.28)'; ctx.lineWidth = 1.2;
        ctx.strokeRect(sx - 10, sy + thick - 2, 20, Math.min(34, up.z * 0.55));
      }
      // Tier 3 (L6-L7): Tall carved background ruin pillar + tattered pennant + underside crystals
      if (tier === 3) {
        ctx.fillStyle = '#2d1c47';
        ctx.fillRect(sx - 8, sy - 44, 16, 44);
        ctx.strokeStyle = up.rim || '#d08cff'; ctx.lineWidth = 1.2;
        ctx.strokeRect(sx - 8, sy - 44, 16, 44);
        ctx.fillStyle = '#ff6b4a';
        ctx.beginPath();
        ctx.moveTo(sx + 8, sy - 40);
        ctx.lineTo(sx + 24 + Math.sin(G.time * 4 + up.layer) * 3, sy - 34);
        ctx.lineTo(sx + 8, sy - 27);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#67e8f9';
        for (const cxOff of [-14, 0, 14]) {
          ctx.beginPath();
          ctx.moveTo(sx + cxOff - 4, sy + ry * 0.65 + thick * 0.6);
          ctx.lineTo(sx + cxOff, sy + ry * 0.65 + thick + (cxOff === 0 ? 15 : 10));
          ctx.lineTo(sx + cxOff + 4, sy + ry * 0.65 + thick * 0.6);
          ctx.closePath(); ctx.fill();
        }
      }
      // Tier 4 (L8-L10): Orbiting floating rock shards underneath
      if (tier === 4) {
        for (let k = 0; k < 3; k++) {
          const a = G.time * (1.2 + k * 0.25) + k * 2.1 + up.layer;
          const fx = sx + Math.cos(a) * (rx * 0.9);
          const fy = sy + thick + 10 + Math.sin(a * 1.4) * 5;
          ctx.fillStyle = up.layer === 10 ? '#fde047' : (up.rim || '#78b8ff');
          ctx.beginPath(); ctx.moveTo(fx, fy - 4); ctx.lineTo(fx + 4, fy); ctx.lineTo(fx, fy + 5); ctx.lineTo(fx - 4, fy); ctx.closePath(); ctx.fill();
        }
      }

      // Beveled 3D underside slab (matches exact non-oval shape!)
      ctx.fillStyle = up.side || '#1a1524';
      tracePlat(shape, sx, sy + thick, rx * 0.96, ry * 0.96); ctx.fill();
      ctx.strokeStyle = tier >= 2 ? 'rgba(255,215,100,0.48)' : 'rgba(180,150,120,0.38)';
      ctx.lineWidth = 1.5; ctx.stroke();

      // Main stone top deck (matches exact non-oval shape!)
      ctx.fillStyle = up.top || '#2d2638';
      ctx.strokeStyle = isCur ? '#fff4a3' : (tier >= 2 ? '#eab308' : (up.rim || '#a89f91'));
      ctx.lineWidth = isCur ? 3.2 : (tier >= 3 ? 2.6 : 2.1);
      tracePlat(shape, sx, sy, rx, ry); ctx.fill(); ctx.stroke();

      // Carved stone tile seams / architectural inner detail
      if (shape === 'tile') {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sx - rx * 0.48, sy - ry * 0.52); ctx.lineTo(sx + rx * 0.52, sy + ry * 0.42);
        ctx.moveTo(sx + rx * 0.42, sy - ry * 0.52); ctx.lineTo(sx - rx * 0.38, sy + ry * 0.38);
        ctx.stroke();
      } else {
        ctx.strokeStyle = up.layer === 10 ? '#fef08a' : (tier >= 2 ? 'rgba(253,224,71,0.52)' : 'rgba(110,200,120,0.45)');
        ctx.lineWidth = up.layer === 10 ? 2.2 : 1.5;
        tracePlat(shape, sx, sy, rx * 0.72, ry * 0.72); ctx.stroke();
      }
      if (up.layer === 10) {
        const pulse = 1 + Math.sin(G.time * 4) * 0.06;
        ctx.strokeStyle = 'rgba(255,240,138,0.68)'; ctx.lineWidth = 2;
        tracePlat(shape, sx, sy, rx * 1.12 * pulse, ry * 1.12 * pulse); ctx.stroke();
      }

      // Layer badge (L1..L10) + active indicator
      ctx.font = '900 12px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = isCur ? '#fff8c4' : (up.rim || '#ffe066');
      const badge = up.layer === 10 ? (isCur ? `👑 L10 · ${up.name}` : '👑 L10') : (isCur ? `★ L${up.layer} · ${up.name}` : `L${up.layer}`);
      ctx.fillText(badge, sx, sy + ry * 0.58);
      if (!up.taken) {
        const it = ITEMS[up.item];
        ctx.font = '900 18px system-ui,sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText((it && it.emoji) || '✨', sx, sy - 6 + Math.sin(G.time * 4.5 + up.layer) * 3);
      }
      ctx.restore();
    }
  }
  if (G.jumpQuest && G.jumpQuest.active) {
    for (const pl of G.jumpQuest.plats) {
      if (pl.fallen) continue;
      const sx = pl.x + SKX * pl.y, sy = SKY * pl.y;
      if (!inView(sx, sy, 90)) continue;
      ctx.fillStyle = pl.i === G.jumpQuest.total - 1 ? '#fde047' : pl.crumble ? '#fb923c' : pl.moving ? '#38bdf8' : '#64748b';
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ell(sx, sy, pl.r, pl.r * 0.55); ctx.fill(); ctx.stroke();
      if (pl.i % 10 === 0 || pl.i === G.jumpQuest.total - 1) {
        ctx.font = '900 11px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
        ctx.fillText(pl.i === G.jumpQuest.total - 1 ? '🏆 SUMMIT' : `#${pl.i}`, sx, sy + 4);
      }
    }
  }
  if (G.bossArena && G.bossArena.active) {
    for (const is of G.bossArena.islands) {
      if (is.collapsed) continue;
      const sx = is.x + SKX * is.y, sy = SKY * is.y;
      ctx.fillStyle = is.center ? '#3b2448' : '#2c1e38';
      ctx.strokeStyle = is.warnT > 0 ? '#ff3864' : (is.center ? '#e879f9' : '#94a3b8');
      ctx.lineWidth = is.warnT > 0 ? 4 : 2.5;
      ell(sx, sy, is.r, is.r * 0.58); ctx.fill(); ctx.stroke();
      if (is.warnT > 0) {
        ctx.strokeStyle = `rgba(255,56,100,${0.5 + 0.5 * Math.sin(G.time * 18)})`; ctx.lineWidth = 3;
        ell(sx, sy, is.r * 0.75, is.r * 0.44); ctx.stroke();
      }
    }
  }
  if (G.chaosBosses && G.chaosBosses.length) {
    ctx.textAlign = 'center';
    for (const b of G.chaosBosses) {
      const sx = b.x + SKX * b.y, sy = SKY * b.y - 12, sc = b.scale || 1;
      if (!inView(sx, sy, 90 * sc)) continue;
      if (b.dragonStyle) {
        const flap = Math.sin(G.time * 8 + b.phase) * 10 * sc;
        const bob = Math.sin(G.time * 4.5 + b.phase) * 5 * sc;
        ctx.save(); ctx.translate(sx, sy + bob);
        // Aura glow
        ctx.globalAlpha = b.isFinalBoss ? 0.55 : 0.35;
        ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(0, 0, 34 * sc, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
        // Serpentine tail
        ctx.strokeStyle = b.col; ctx.lineWidth = 8 * sc; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 10 * sc); ctx.quadraticCurveTo(Math.sin(G.time * 6 + b.phase) * 24 * sc, 28 * sc, -Math.sin(G.time * 6 + b.phase) * 18 * sc, 42 * sc); ctx.stroke();
        // Wings
        ctx.fillStyle = b.col; ctx.strokeStyle = b.col2 || '#ffe066'; ctx.lineWidth = 2 * sc;
        ctx.beginPath();
        ctx.moveTo(-6 * sc, -4 * sc); ctx.lineTo(-42 * sc, -22 * sc + flap); ctx.lineTo(-28 * sc, 10 * sc); ctx.closePath();
        ctx.moveTo(6 * sc, -4 * sc); ctx.lineTo(42 * sc, -22 * sc + flap); ctx.lineTo(28 * sc, 10 * sc); ctx.closePath();
        ctx.fill(); ctx.stroke();
        // Armored body & head
        ctx.fillStyle = b.col; ctx.beginPath(); ctx.ellipse(0, 2 * sc, 15 * sc, 18 * sc, 0, 0, TAU); ctx.fill(); ctx.stroke();
        // Horns
        ctx.fillStyle = b.col2 || '#ffe066';
        ctx.beginPath(); ctx.moveTo(-7 * sc, -12 * sc); ctx.lineTo(-16 * sc, -28 * sc); ctx.lineTo(-2 * sc, -15 * sc); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(7 * sc, -12 * sc); ctx.lineTo(16 * sc, -28 * sc); ctx.lineTo(2 * sc, -15 * sc); ctx.closePath(); ctx.fill();
        // Glowing eyes
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-5 * sc, -6 * sc, 3.2 * sc, 0, TAU); ctx.arc(5 * sc, -6 * sc, 3.2 * sc, 0, TAU); ctx.fill();
        ctx.fillStyle = b.col2 || '#ffe066'; ctx.beginPath(); ctx.arc(-5 * sc, -6 * sc, 1.8 * sc, 0, TAU); ctx.arc(5 * sc, -6 * sc, 1.8 * sc, 0, TAU); ctx.fill();
        ctx.restore();
        hpBar(sx, sy - 34 * sc, Math.min(140, 48 * sc), b.hp / b.maxHp, b.col2 || b.col);
        if (b.isFinalBoss) {
          ctx.font = '900 13px system-ui,sans-serif'; ctx.fillStyle = '#f0abfc';
          ctx.fillText('👾 ABYSSAL LEVIATHAN', sx, sy - 42 * sc);
        }
      } else {
        ctx.fillStyle = 'rgba(25,6,32,0.72)'; ctx.beginPath(); ctx.arc(sx, sy, 24, 0, TAU); ctx.fill();
        ctx.strokeStyle = b.col; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.font = '900 24px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(b.emoji, sx, sy + 8);
        hpBar(sx, sy - 28, 42, b.hp / b.maxHp, b.col);
      }
    }
  }
  if (G.pet && G.pet.discovered && G.player && !G.player.dead) {
    const pet = G.pet, sc = pet.mods ? (pet.mods.scale || 1) : 1;
    const sx = pet.x + SKX * pet.y, sy = SKY * pet.y;
    const upCnt = pet.upgrades ? pet.upgrades.length : 0;
    const evo = upCnt >= 10 ? 3 : (upCnt >= 6 ? 2 : (upCnt >= 3 ? 1 : 0));
    if (evo > 0) {
      ctx.save();
      ctx.strokeStyle = evo === 3 ? '#fde047' : (evo === 2 ? '#c084fc' : '#7cf4ff');
      ctx.lineWidth = 1.6 + evo * 0.4;
      ctx.globalAlpha = 0.55 + Math.sin(G.time * 5) * 0.2;
      ell(sx, sy + 4, 18 + evo * 4, 10 + evo * 2); ctx.stroke();
      for (let k = 0; k < evo + 1; k++) {
        const a = G.time * 3.2 + (k * TAU) / (evo + 1);
        ctx.fillStyle = evo === 3 ? '#fef08a' : (pet.col || '#7cf4ff');
        ctx.beginPath(); ctx.arc(sx + Math.cos(a) * (18 + evo * 3), sy - 2 + Math.sin(a) * 10, 2.8, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 0.9; ctx.font = '900 9px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#fff4a3'; ctx.fillText(`★ EVO ${evo}`, sx, sy - 24 * sc);
      ctx.restore();
    }
    if (window.DRAGON_PETS && window.DRAGON_PETS.drawPet) window.DRAGON_PETS.drawPet(ctx, pet, sx, sy, sc, G.time);
  }
  if (G.chestReveals && G.chestReveals.length) {
    ctx.textAlign = 'center';
    for (const r of G.chestReveals) {
      const p = clamp(r.t / r.dur, 0, 1);
      const sx = r.x + SKX * r.y, sy = SKY * r.y;
      if (!inView(sx, sy - 50, 90)) continue;
      const fade = p > 0.72 ? clamp(1 - (p - 0.72) / 0.28, 0, 1) : 1;
      const pop = p < 0.35 ? (1 + 0.35 * Math.sin((p / 0.35) * Math.PI)) * (p / 0.35) : 1;
      const lift = 22 + 54 * Math.min(1, p / 0.36) + (p > 0.36 ? Math.sin(p * 14) * 3.5 + (p - 0.36) * 18 : 0);
      // 1) Golden light pillar rising from broken chest
      if (p < 0.78) {
        const ba = (1 - p / 0.78) * 0.52;
        const bw = (28 - p * 18) * (r.mult > 1 ? 1.25 : 1);
        ctx.globalAlpha = ba;
        ctx.fillStyle = r.col;
        ctx.fillRect(sx - bw * 0.5, sy - 115, bw, 118);
        ctx.fillStyle = '#fff9d6';
        ctx.fillRect(sx - bw * 0.22, sy - 110, bw * 0.44, 112);
      }
      // 2) Rotating golden sunburst & glowing medallion behind revealed item
      const iy = sy - lift;
      ctx.save();
      ctx.translate(sx, iy);
      ctx.globalAlpha = fade * 0.85;
      ctx.rotate(r.t * 2.8);
      ctx.fillStyle = r.col;
      const rayR = (24 + Math.sin(r.t * 10) * 3) * pop;
      for (let k = 0; k < 8; k++) {
        ctx.rotate(TAU / 8);
        ctx.beginPath(); ctx.moveTo(0, -rayR); ctx.lineTo(3.5, -6); ctx.lineTo(-3.5, -6); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = fade * 0.92;
      ctx.fillStyle = 'rgba(20,8,4,0.78)';
      ctx.beginPath(); ctx.arc(sx, iy, 18 * pop, 0, TAU); ctx.fill();
      ctx.strokeStyle = r.col; ctx.lineWidth = 2.4; ctx.stroke();
      // 3) Revealed item emoji + floating name pill
      ctx.globalAlpha = fade;
      ctx.font = `900 ${Math.max(12, Math.round(22 * pop))}px system-ui,sans-serif`;
      ctx.fillStyle = '#fff';
      ctx.fillText(r.emoji, sx, iy + 7 * pop);
      ctx.font = '900 12px system-ui,sans-serif';
      ctx.fillStyle = 'rgba(16,6,2,0.88)';
      ctx.fillText(r.name, sx + 1, iy + 27);
      ctx.fillStyle = r.col;
      ctx.fillText(r.name, sx, iy + 26);
    }
    ctx.globalAlpha = 1;
  }
  if (G.texts.length) {
    ctx.textAlign = 'center'; let lastSz = -1;
    for (const t of G.texts) {
      const sx = t.x + SKX * t.y, sy = SKY * t.y - 24 - (1 - t.life / t.max) * 26; if (!inView(sx, sy, 45)) continue;
      if (t.size !== lastSz) { lastSz = t.size; ctx.font = `900 ${t.size}px system-ui,sans-serif`; }
      ctx.globalAlpha = clamp(t.life / t.max * 1.6, 0, 1);
      ctx.fillStyle = 'rgba(24,5,0,0.85)'; ctx.fillText(t.txt, sx + 1.2, sy + 1.2); ctx.fillStyle = t.col; ctx.fillText(t.txt, sx, sy);
    }
    ctx.globalAlpha = 1;
  }
}

// ============================================================ 3D First-Person renderer (zero per-frame gradients!)
function clipPolyNear(pts, near) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], inA = a[1] >= near;
    if (inA) out.push(a);
    if (inA !== (b[1] >= near)) { const t = (near - a[1]) / ((b[1] - a[1]) || 1e-6); out.push([a[0] + (b[0] - a[0]) * t, near, a[2] + (b[2] - a[2]) * t]); }
  }
  return out;
}

function drawFPHead(sx, sy, sc, D, sg) {
  const th = D.theme || LEVEL_THEMES[0], pal = (D && D.paletteIdx) || 0, r = 28 * sc; if (r < 3) return;
  ctx.save(); ctx.translate(sx, sy);
  if (D.flight && D.flight.wingOpen > 0.05) {
    const fl = Math.sin(D.flight.flapPhase) * 0.35, span = r * (3.1 + fl * 0.6) * D.flight.wingOpen;
    ctx.fillStyle = th.wing || '#cc2214'; ctx.strokeStyle = '#2e0506'; ctx.lineWidth = Math.max(1.2, 2 * sc);
    for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sgn * r * 0.6, -r * 0.1); ctx.quadraticCurveTo(sgn * span * 0.55, -r * (1.2 + fl), sgn * span, -r * (0.4 + fl * 1.1)); ctx.quadraticCurveTo(sgn * span * 0.65, r * 0.35, sgn * r * 0.65, r * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  }
  const fp3d = SPR3D.headFp[pal];
  if (imgOk(fp3d)) {
    const sz = r * 3.45;
    ctx.drawImage(fp3d, -sz * 0.5, -sz * 0.56, sz, sz);
    if (D.chargeT > 0 || D.roarT > 0 || D.flight.mode === 'dive') { ctx.fillStyle = `rgba(255,210,60,${0.65 + 0.35 * Math.sin(G.time * 24)})`; ell(0, r * 0.42, r * 0.42, r * 0.24); ctx.fill(); }
    if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, sg.flash * 8)})`; ell(0, 0, r * 1.1, r * 0.96); ctx.fill(); }
    ctx.restore();
    if (sg.hp < sg.max && r > 8) hpBar(sx, sy - r * 1.25, Math.min(72, Math.max(26, r * 1.6)), sg.hp / sg.max, '#ff5a3a');
    return;
  }
  ctx.fillStyle = '#f5dfb0'; ctx.strokeStyle = '#5c3c12'; ctx.lineWidth = Math.max(1, 1.4 * sc);
  for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sgn * r * 0.55, -r * 0.52); ctx.quadraticCurveTo(sgn * r * 1.25, -r * 1.1, sgn * r * 1.38, -r * 1.55); ctx.quadraticCurveTo(sgn * r * 0.85, -r * 1.05, sgn * r * 0.25, -r * 0.72); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = th.headDark; ell(0, r * 0.08, r * 1.06, r * 0.94); ctx.fill();
  ctx.fillStyle = th.headMain; ell(0, 0, r, r * 0.88); ctx.fill();
  ctx.fillStyle = th.headHi; ell(0, -r * 0.36, r * 0.58, r * 0.26); ctx.fill();
  ctx.fillStyle = th.snout; ctx.strokeStyle = th.headDark; ctx.lineWidth = Math.max(1, 1.5 * sc); ell(0, r * 0.34, r * 0.62, r * 0.44); ctx.fill(); ctx.stroke();
  if (D.chargeT > 0 || D.roarT > 0 || D.flight.mode === 'dive') { ctx.fillStyle = `rgba(255,210,60,${0.65 + 0.35 * Math.sin(G.time * 24)})`; ell(0, r * 0.44, r * 0.38, r * 0.22); ctx.fill(); }
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(sgn * r * 0.22, r * 0.5); ctx.lineTo(sgn * r * 0.32, r * 0.82); ctx.lineTo(sgn * r * 0.42, r * 0.48); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff59c'; ell(sgn * r * 0.42, -r * 0.12, r * 0.22, r * 0.16); ctx.fill();
    ctx.fillStyle = '#ff9800'; ell(sgn * r * 0.42, -r * 0.12, r * 0.15, r * 0.12); ctx.fill();
    ctx.fillStyle = '#120300'; ell(sgn * r * 0.42, -r * 0.12, r * 0.06, r * 0.12); ctx.fill();
    ctx.strokeStyle = th.headDark; ctx.lineWidth = Math.max(1.2, 2.2 * sc); ctx.beginPath(); ctx.moveTo(sgn * r * 0.16, -r * 0.04); ctx.lineTo(sgn * r * 0.68, -r * 0.3); ctx.stroke();
  }
  if (sg.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, sg.flash * 8)})`; ell(0, 0, r * 1.04, r * 0.92); ctx.fill(); }
  ctx.restore();
  if (sg.hp < sg.max && r > 8) hpBar(sx, sy - r * 1.15, Math.min(72, Math.max(26, r * 1.6)), sg.hp / sg.max, '#ff5a3a');
}

function renderFirstPerson(ox, oy) {
  const M = G.M, P = G.player, D = G.dragon, st = G.stats; if (!M || !P || !D) return;
  const yaw = G.fp.yaw, fx = Math.cos(yaw), fy = Math.sin(yaw), rx = -fy, ry = fx;
  const bob = Math.sin(G.fp.bob) * (P.moving ? 3.2 : 0), EYE_Z = 34 + (P.z || 0) + bob * 0.45, NEAR = 8, FOCAL = Math.min(cw, ch) * 0.78;
  const CX = cw * 0.5 + ox * 1.5, HY = ch * 0.46 + oy * 1.5 + bob * 0.8, MAX_DIST = 430;
  if (SPR.fpBg) ctx.drawImage(SPR.fpBg, 0, 0, cw, ch);
  const yawFrac = ((yaw / TAU) % 1 + 1) % 1; ctx.fillStyle = '#ffe588';
  for (const e of G.embers) { ctx.globalAlpha = 0.32 + 0.38 * Math.sin(e.p); ctx.fillRect((((e.x - yawFrac * (1.2 + e.par)) % 1 + 1) % 1) * cw, e.y * ch, e.s, e.s * 1.3); }
  ctx.globalAlpha = 1;
  const toCam = (wx, wy, wz) => { const dx = wx - P.x, dy = wy - P.y; return [dx * rx + dy * ry, dx * fx + dy * fy, wz - EYE_Z]; };
  const proj = (c) => [CX + (c[0] / c[1]) * FOCAL, HY - (c[2] / c[1]) * FOCAL];
  const addQuadPath = (c0, c1, c2, c3) => {
    if (c0[1] < NEAR && c1[1] < NEAR && c2[1] < NEAR && c3[1] < NEAR) return;
    let poly = [c0, c1, c2, c3];
    if (c0[1] < NEAR || c1[1] < NEAR || c2[1] < NEAR || c3[1] < NEAR) { poly = clipPolyNear(poly, NEAR); if (poly.length < 3) return; }
    const p0 = proj(poly[0]); ctx.moveTo(p0[0], p0[1]);
    for (let i = 1; i < poly.length; i++) { const pi = proj(poly[i]); ctx.lineTo(pi[0], pi[1]); }
    ctx.closePath();
  };
  const drawEdge3D = (a, b) => {
    if (a[1] < NEAR && b[1] < NEAR) return;
    let pA = a, pB = b;
    if (pA[1] < NEAR) { const t = (NEAR - pA[1]) / (pB[1] - pA[1]); pA = [pA[0] + (pB[0] - pA[0]) * t, NEAR, pA[2] + (pB[2] - pA[2]) * t]; }
    else if (pB[1] < NEAR) { const t = (NEAR - pB[1]) / (pA[1] - pB[1]); pB = [pB[0] + (pA[0] - pB[0]) * t, NEAR, pB[2] + (pA[2] - pB[2]) * t]; }
    const sA = proj(pA), sB = proj(pB); ctx.moveTo(sA[0], sA[1]); ctx.lineTo(sB[0], sB[1]);
  };
  const ptx = Math.floor((P.x - MARGIN) / T), pty = Math.floor((P.y - MARGIN) / T), RAD = 12;
  const bands = [[], [], [], []];
  const solid = (tx, ty) => isSolidTile(M, tx, ty);
  for (let ty = Math.max(0, pty - RAD), yMax = Math.min(M.th - 1, pty + RAD); ty <= yMax; ty++) {
    const wy = MARGIN + (ty + 0.5) * T;
    for (let tx = Math.max(0, ptx - RAD), xMax = Math.min(M.tw - 1, ptx + RAD); tx <= xMax; tx++) {
      if (M.solid[ty * M.tw + tx] !== 1) continue;
      const dx = MARGIN + (tx + 0.5) * T - P.x, dy = wy - P.y, d = dx * fx + dy * fy;
      if (d < -T || d > MAX_DIST) continue;
      const lat = dx * rx + dy * ry; if (Math.abs(lat) > Math.max(48, d * 1.25 + 48)) continue;
      const bi = M.bridgeMap ? M.bridgeMap[ty * M.tw + tx] : -1, br = bi >= 0 ? M.bridges[bi] : null;
      if (br && br.kind === 'sink' && br.shift > 0.92) continue;
      let oxW = 0, oyW = 0, zTop = 0;
      if (br) { if (br.kind === 'sink') zTop = -br.shift * 40; else if (br.orient === 'h') oyW = br.slideDir * br.shift * 54; else oxW = br.slideDir * br.shift * 54; }
      const x0 = MARGIN + tx * T + oxW, x1 = x0 + T, y0 = MARGIN + ty * T + oyW, y1 = y0 + T, zBot = zTop - 36;
      const c00 = toCam(x0, y0, zTop), c10 = toCam(x1, y0, zTop), c11 = toCam(x1, y1, zTop), c01 = toCam(x0, y1, zTop);
      const isBO = !!(br && br.open), band = clamp(Math.floor(((d - 80) / 340) * 4), 0, 3);
      const eN = isBO || !solid(tx, ty - 1), eS = isBO || !solid(tx, ty + 1), eW = isBO || !solid(tx - 1, ty), eE = isBO || !solid(tx + 1, ty);
      const wGlow = !!(br && br.state === 'warn' && Math.sin(G.time * (14 + br.warnFrac * 18) + br.phase) > -0.25);
      bands[band].push({ x0, x1, y0, y1, zBot, c00, c10, c11, c01, alt: (tx + ty) & 1, br: !!br, wGlow, eN, eS, eW, eE });
    }
  }
  const WALL_F = ['rgb(55,31,22)', 'rgb(67,35,23)', 'rgb(78,39,24)', 'rgb(88,42,25)'];
  const WALL_S = ['rgb(40,23,18)', 'rgb(50,26,19)', 'rgb(60,30,20)', 'rgb(68,32,21)'];
  const FL_0 = ['rgb(80,60,50)', 'rgb(94,59,44)', 'rgb(108,58,39)', 'rgb(120,57,34)'];
  const FL_1 = ['rgb(88,65,55)', 'rgb(100,63,48)', 'rgb(112,61,42)', 'rgb(123,59,36)'];
  const BR_C = ['rgb(96,68,46)', 'rgb(108,65,42)', 'rgb(120,62,38)', 'rgb(131,60,34)'];
  for (let b = 3; b >= 0; b--) {
    const list = bands[b]; if (!list.length) continue;
    ctx.fillStyle = WALL_F[b]; ctx.beginPath(); let anyWF = false;
    for (const t of list) {
      if (t.eN && P.y < t.y0) { addQuadPath(t.c00, t.c10, toCam(t.x1, t.y0, t.zBot), toCam(t.x0, t.y0, t.zBot)); anyWF = true; }
      if (t.eS && P.y > t.y1) { addQuadPath(t.c11, t.c01, toCam(t.x0, t.y1, t.zBot), toCam(t.x1, t.y1, t.zBot)); anyWF = true; }
    }
    if (anyWF) ctx.fill();
    ctx.fillStyle = WALL_S[b]; ctx.beginPath(); let anyWS = false;
    for (const t of list) {
      if (t.eW && P.x < t.x0) { addQuadPath(t.c01, t.c00, toCam(t.x0, t.y0, t.zBot), toCam(t.x0, t.y1, t.zBot)); anyWS = true; }
      if (t.eE && P.x > t.x1) { addQuadPath(t.c10, t.c11, toCam(t.x1, t.y1, t.zBot), toCam(t.x1, t.y0, t.zBot)); anyWS = true; }
    }
    if (anyWS) ctx.fill();
    let anyF0 = false, anyF1 = false, anyBr = false, anyW = false;
    ctx.fillStyle = FL_0[b]; ctx.beginPath();
    for (const t of list) {
      if (t.br) { if (t.wGlow) anyW = true; else anyBr = true; continue; }
      if (t.alt) { anyF1 = true; continue; }
      addQuadPath(t.c00, t.c10, t.c11, t.c01); anyF0 = true;
    }
    if (anyF0) ctx.fill();
    if (anyF1) { ctx.fillStyle = FL_1[b]; ctx.beginPath(); for (const t of list) if (!t.br && t.alt) addQuadPath(t.c00, t.c10, t.c11, t.c01); ctx.fill(); }
    if (anyBr) { ctx.fillStyle = BR_C[b]; ctx.beginPath(); for (const t of list) if (t.br && !t.wGlow) addQuadPath(t.c00, t.c10, t.c11, t.c01); ctx.fill(); }
    if (anyW) { ctx.fillStyle = '#c45218'; ctx.beginPath(); for (const t of list) if (t.wGlow) addQuadPath(t.c00, t.c10, t.c11, t.c01); ctx.fill(); }
  }
  ctx.strokeStyle = 'rgba(255,198,125,0.62)'; ctx.lineWidth = 1.8; ctx.beginPath(); let anyE = false, anyBE = false;
  for (let b = 0; b < 4; b++) for (const t of bands[b]) {
    if (!t.eN && !t.eS && !t.eW && !t.eE) continue;
    if (t.br) { anyBE = true; continue; }
    anyE = true; if (t.eN) drawEdge3D(t.c00, t.c10); if (t.eS) drawEdge3D(t.c01, t.c11); if (t.eW) drawEdge3D(t.c00, t.c01); if (t.eE) drawEdge3D(t.c10, t.c11);
  }
  if (anyE) ctx.stroke();
  if (anyBE) {
    ctx.strokeStyle = 'rgba(255,225,115,0.82)'; ctx.lineWidth = 2.0; ctx.beginPath();
    for (let b = 0; b < 4; b++) for (const t of bands[b]) if (t.br && (t.eN || t.eS || t.eW || t.eE)) {
      if (t.eN) drawEdge3D(t.c00, t.c10); if (t.eS) drawEdge3D(t.c01, t.c11); if (t.eW) drawEdge3D(t.c00, t.c01); if (t.eE) drawEdge3D(t.c10, t.c11);
    }
    ctx.stroke();
  }
  const drawGroundRing = (wx, wy, rad, fill, stroke, lw) => {
    const cc = toCam(wx, wy, 1.5); if (cc[1] < NEAR + 4 || cc[1] > MAX_DIST) return;
    const sp = proj(cc), sc = FOCAL / cc[1], rxS = rad * sc, ryS = clamp(rad * sc * 0.34, 4, ch * 0.45);
    if (sp[0] + rxS < 0 || sp[0] - rxS > cw) return;
    if (fill) { ctx.fillStyle = fill; ell(sp[0], sp[1], rxS, ryS); ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ell(sp[0], sp[1], rxS, ryS); ctx.stroke(); }
  };
  for (const h of G.hazards) drawGroundRing(h.x, h.y, h.r, h.warn > 0 ? 'rgba(255,120,20,0.28)' : 'rgba(255,95,20,0.45)', h.warn > 0 ? 'rgba(255,210,70,0.85)' : 'rgba(255,220,90,0.8)', h.warn > 0 ? 2 : 2.2);
  if (D.flight && (D.flight.mode === 'telegraph' || D.flight.mode === 'dive')) {
    const p = D.flight.mode === 'telegraph' ? clamp(D.flight.t / D.flight.dur, 0, 1) : 1;
    drawGroundRing(D.flight.tx, D.flight.ty, 74, `rgba(255,40,18,${0.2 + p * 0.25})`, '#ff5828', 3);
    drawGroundRing(D.flight.tx, D.flight.ty, 74 * p, 'rgba(255,130,30,0.35)', '#ffe88a', 2);
  }
  const objs = [];
  const pushObj = (wx, wy, wz, kind, ref) => {
    const c = toCam(wx, wy, wz); if (c[1] < NEAR + 2 || c[1] > MAX_DIST + 80) return;
    const sx = CX + (c[0] / c[1]) * FOCAL; if (sx < -160 || sx > cw + 160) return;
    objs.push({ d: c[1], sx, sy: HY - (c[2] / c[1]) * FOCAL, sc: FOCAL / c[1], kind, ref });
  };
  if (M.braziers) for (const br of M.braziers) pushObj(br.x, br.y, 10, 'brazier', br);
  for (const c of G.chests) pushObj(c.x, c.y, 0, 'chest', c);
  for (const pk of G.pickups) pushObj(pk.x, pk.y, 16 + Math.sin(G.time * 4.5 + pk.phase) * 4, 'pickup', pk);
  for (const m of G.minions) if (m.alive) pushObj(m.x, m.y, (m.z || 0) + 12, 'minion', m);
  for (const s of D.segs) if (s.alive) pushObj(s.x, s.y, (s.z || 0) + (s.i === D.leader ? 22 : s.dr * 0.78), s.i === D.leader ? 'head' : 'seg', s);
  for (const b of G.bullets) pushObj(b.x, b.y, b.z || 15, 'bullet', b);
  for (const f of G.fireballs) pushObj(f.x, f.y, 18, 'fireball', f);
  for (const p of G.parts) pushObj(p.x, p.y, p.z || 10, 'part', p);
  objs.sort((a, b) => b.d - a.d);
  const pal = D.paletteIdx || 0;
  let fpSegBars = 0, fpSegFlashes = 0, fpCritSprites = 0;
  for (const o of objs) {
    const sc = o.sc;
    if (o.kind === 'brazier') {
      const gs = 46 * sc * (0.85 + 0.2 * Math.sin(G.time * 11 + o.ref.phase));
      ctx.drawImage(SPR.glowOrange, o.sx - gs * 0.5, o.sy - gs * 0.6, gs, gs); ctx.fillStyle = '#362119'; ctx.fillRect(o.sx - 5 * sc, o.sy, 10 * sc, 10 * sc);
    } else if (o.kind === 'minion') {
      const m = o.ref, r = clamp(m.r * sc * 1.15, 4, 48);
      if (m.type === 'fire_imp') ctx.drawImage(SPR.glowFire, o.sx - r * 2, o.sy - r * 2, r * 4, r * 4);
      ctx.fillStyle = m.flash > 0 ? '#fff' : (m.type === 'fire_imp' ? '#ff5614' : '#b82414'); ctx.strokeStyle = '#ffe57a'; ctx.lineWidth = Math.max(1.2, 1.8 * sc);
      ctx.beginPath(); ctx.arc(o.sx, o.sy, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff59d'; ctx.beginPath(); ctx.arc(o.sx - r * 0.3, o.sy - r * 0.15, Math.max(1.5, r * 0.18), 0, TAU); ctx.arc(o.sx + r * 0.3, o.sy - r * 0.15, Math.max(1.5, r * 0.18), 0, TAU); ctx.fill();
      if (m.hp < m.max && sc > 0.2) hpBar(o.sx, o.sy - r - 8, Math.min(48, 28 * sc), m.hp / m.max, '#ff7840');
    } else if (o.kind === 'chest') {
      const c = o.ref, w = (c.locked ? 48 : 44) * sc, h = (c.locked ? 48 : 44) * sc;
      if (c.locked) {
        const kc = KEY_COLORS[c.keyColor] || KEY_COLORS.ruby, hasKey = P.keys && (P.keys[c.keyColor] || 0) > 0;
        ctx.globalAlpha = hasKey ? 0.85 : 0.52; ctx.drawImage(SPR[kc.glow] || SPR.glowRuby, o.sx - w * 0.78, o.sy - h * 1.12, w * 1.56, w * 1.56); ctx.globalAlpha = 1;
        const v3d = SPR3D.vault[c.keyColor] || SPR3D.vault.ruby;
        ctx.drawImage(imgOk(v3d) ? v3d : (SPR.metalChest[c.keyColor] || SPR.metalChest.ruby), o.sx - w * 0.5, o.sy - h * 0.9, w, h);
        if (sc > 0.25) {
          const titan = G.fx && G.fx.titanT > 0; ctx.textAlign = 'center'; ctx.font = `900 ${clamp(Math.round(11 * sc * 0.65), 10, 15)}px system-ui,sans-serif`;
          ctx.fillStyle = hasKey ? '#fff4a8' : (titan ? '#ffe078' : kc.hi);
          ctx.fillText(hasKey ? '🔓 WALK UP TO OPEN (2×)' : (titan ? '🦖 TITAN BREAKABLE!' : `🔒 ${kc.name.toUpperCase()} VAULT`), o.sx, o.sy - h * 0.94);
        }
        if (c.hp < c.max && sc > 0.2) hpBar(o.sx, o.sy - h * 1.08, Math.min(72, 40 * sc), c.hp / c.max, kc.col);
      } else {
        ctx.globalAlpha = 0.5; ctx.drawImage(SPR.glowGold, o.sx - w * 0.72, o.sy - h * 1.05, w * 1.44, w * 1.44); ctx.globalAlpha = 1;
        ctx.drawImage(imgOk(SPR3D.chest) ? SPR3D.chest : SPR.chest, o.sx - w * 0.5, o.sy - h * 0.9, w, h);
        if (c.hp < c.max && sc > 0.2) hpBar(o.sx, o.sy - h, Math.min(64, 34 * sc), c.hp / c.max, '#ffd23a');
      }
    } else if (o.kind === 'pickup') {
      const sp = SPR.pickup[o.ref.id]; if (!sp) continue;
      const sz = clamp(52 * sc, 20, 128);
      ctx.drawImage(sp, o.sx - sz * 0.5, o.sy - sz * 0.5, sz, sz);
    } else if (o.kind === 'seg') {
      const sg = o.ref, spined = sg.i % 2 === 1 && sg.dr > 13, img3d = spined ? SPR3D.segSpinePal[pal][sg.col] : SPR3D.segPal[pal][sg.col];
      const sScale = (sg.dr / 28) * sc * 0.95;
      const iw = imgOk(img3d) ? 80 * sScale : 76 * sScale, ih = imgOk(img3d) ? 80 * sScale : 84 * sScale;
      ctx.drawImage(imgOk(img3d) ? img3d : (spined ? SPR.segSpinePal[pal][sg.col] : SPR.segPal[pal][sg.col]), o.sx - iw * 0.5, o.sy - ih * 0.55, iw, ih);
      if (sg.flash > 0 && fpSegFlashes < 10) { fpSegFlashes++; ctx.fillStyle = sg.flash > 0.055 ? 'rgba(255,252,220,0.62)' : 'rgba(255,240,180,0.34)'; ctx.fillRect(o.sx - iw * 0.28, o.sy - ih * 0.25, iw * 0.56, ih * 0.5); }
      if (sg.hp < sg.max && sc > 0.22 && fpSegBars < 6) { fpSegBars++; hpBar(o.sx, o.sy - ih * 0.58, Math.min(54, 28 * sc), sg.hp / sg.max, sg.hp / sg.max > 0.35 ? '#6bff6b' : '#ff6a4a'); }
    } else if (o.kind === 'head') drawFPHead(o.sx, o.sy, sc * 0.95, D, o.ref);
    else if (o.kind === 'bullet') {
      if (o.ref.crit && fpCritSprites < 8) { fpCritSprites++; const gs = clamp((o.ref.r + 5) * 2.1 * sc, 8, 40); ctx.drawImage(SPR.glowCrit, o.sx - gs * 0.5, o.sy - gs * 0.5, gs, gs); }
      else { const r = clamp((o.ref.r + 1.5) * sc, 2.2, 14); ctx.fillStyle = o.ref.crit ? '#ffe34d' : '#fff8d6'; ctx.beginPath(); ctx.arc(o.sx, o.sy, r, 0, TAU); ctx.fill(); }
    }
    else if (o.kind === 'fireball') { const gs = clamp((o.ref.r + 8) * 2.4 * sc, 10, 74); ctx.drawImage(SPR.glowFire, o.sx - gs * 0.5, o.sy - gs * 0.5, gs, gs); }
    else if (o.kind === 'part') { const sz = clamp(o.ref.size * sc * 1.1, 1.5, 14); ctx.globalAlpha = clamp(o.ref.life / o.ref.max, 0, 1); ctx.fillStyle = o.ref.col; ctx.fillRect(o.sx - sz * 0.5, o.sy - sz * 0.5, sz, sz); ctx.globalAlpha = 1; }
  }
  if (G.texts.length) {
    ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,4,0,0.85)';
    for (const t of G.texts) {
      const cc = toCam(t.x, t.y, 26 + (1 - t.life / t.max) * 28); if (cc[1] < NEAR + 6 || cc[1] > MAX_DIST) continue;
      const sp = proj(cc); if (sp[0] < -40 || sp[0] > cw + 40) continue;
      ctx.font = `900 ${clamp(Math.round(t.size * (FOCAL / cc[1]) * 0.55), 11, 24)}px system-ui,sans-serif`;
      ctx.globalAlpha = clamp(t.life / t.max * 1.6, 0, 1); ctx.strokeText(t.txt, sp[0], sp[1]); ctx.fillStyle = t.col; ctx.fillText(t.txt, sp[0], sp[1]);
    }
    ctx.globalAlpha = 1;
  }
  if (G.fp.target) {
    const t = G.fp.target, cc = toCam(t.x, t.y, (t.z || 0) + (t.dr ? t.dr * 0.8 : 16));
    if (cc[1] > NEAR + 4 && cc[1] < MAX_DIST + 80) {
      const sp = proj(cc), sz = clamp(24 * (FOCAL / cc[1]), 14, 42);
      ctx.strokeStyle = '#ffe566'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(sp[0], sp[1] - sz); ctx.lineTo(sp[0] + sz, sp[1]); ctx.lineTo(sp[0], sp[1] + sz); ctx.lineTo(sp[0] - sz, sp[1]); ctx.closePath(); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(255,245,215,0.72)'; ctx.lineWidth = 1.8; ctx.beginPath();
  ctx.moveTo(CX - 11, HY); ctx.lineTo(CX - 4, HY); ctx.moveTo(CX + 4, HY); ctx.lineTo(CX + 11, HY); ctx.moveTo(CX, HY - 11); ctx.lineTo(CX, HY - 4); ctx.moveTo(CX, HY + 4); ctx.lineTo(CX, HY + 11); ctx.stroke();
  ctx.fillStyle = '#fff3b8'; ctx.fillRect(CX - 1.5, HY - 1.5, 3, 3);
  const rec = P.muzzle > 0 ? 15 : 0, gx = cw * 0.72 + Math.cos(G.fp.bob * 0.5) * (P.moving ? 6 : 0) + rec * 0.8, gy = ch * 0.89 + Math.abs(Math.sin(G.fp.bob * 0.5)) * (P.moving ? 8 : 0) + rec;
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(0.46);
  if (P.muzzle > 0) ctx.drawImage(SPR.glowBullet, -138, -46, 90, 90);
  ctx.fillStyle = '#1f2330'; ctx.strokeStyle = '#0d0f17'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-98, -18); ctx.lineTo(52, -24); ctx.lineTo(64, 34); ctx.lineTo(-82, 22); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#3a4259'; ctx.fillRect(-108, -12, 16, 20); ctx.strokeRect(-108, -12, 16, 20);
  ctx.fillStyle = st.chainLightning > 0 ? '#7ae8ff' : st.burnDps > 0 ? '#ff9632' : st.slowPct > 0 ? '#a8f0ff' : '#9ed4ff'; ctx.fillRect(-86, -10, 120, 9);
  ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.48; ctx.fillRect(-82, -8, 104, 3); ctx.globalAlpha = 1;
  ctx.fillStyle = '#2596ff'; ctx.strokeStyle = '#0f3c96'; ctx.lineWidth = 2.2; ell(24, 24, 34, 24); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8fe2ff'; ell(16, 15, 14, 8); ctx.fill(); ctx.restore();
  ctx.strokeStyle = 'rgba(213,140,255,0.45)'; ctx.lineWidth = 2.5; const m = 10, ln = 26; ctx.beginPath();
  ctx.moveTo(m, m + ln); ctx.lineTo(m, m); ctx.lineTo(m + ln, m); ctx.moveTo(cw - m - ln, m); ctx.lineTo(cw - m, m); ctx.lineTo(cw - m, m + ln);
  ctx.moveTo(m, ch - m - ln); ctx.lineTo(m, ch - m); ctx.lineTo(m + ln, ch - m); ctx.moveTo(cw - m - ln, ch - m); ctx.lineTo(cw - m, ch - m); ctx.lineTo(cw - m, ch - m - ln); ctx.stroke();
}

function drawAnomalyPostFx(camX, camY, curZoom, mirror, isFP) {
  const fx = G.fx, P = G.player; if (!fx || G.state === 'title') return;
  if (P && P.poisonT > 0) { ctx.fillStyle = 'rgba(72,210,36,0.1)'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = 'rgba(124,255,58,0.68)'; ctx.lineWidth = 5; ctx.strokeRect(2.5, 2.5, cw - 5, ch - 5); }
  if (P && P.curseFuryT > 0) { ctx.strokeStyle = 'rgba(255,43,110,0.65)'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, cw - 4, ch - 4); }
  if (fx.chronoT > 0) { ctx.fillStyle = 'rgba(35,155,255,0.12)'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = 'rgba(95,235,255,0.58)'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, cw - 4, ch - 4); }
  if (fx.mirrorT > 0) {
    ctx.fillStyle = 'rgba(170,65,255,0.09)'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = 'rgba(218,125,255,0.72)'; ctx.lineWidth = 5; ctx.strokeRect(2.5, 2.5, cw - 5, ch - 5);
    ctx.strokeStyle = 'rgba(235,180,255,0.18)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cw * 0.5, 0); ctx.lineTo(cw * 0.5, ch); ctx.stroke();
  }
  if (fx.eclipseT > 0 && SPR.eclipseMask && !fx.drone.active) {
    const P = G.player, D = G.dragon; let px = cw * 0.5, py = ch * 0.5, r = Math.min(cw, ch) * 0.44;
    if (!isFP && P) { let sx0 = (P.x + SKX * P.y - camX) * curZoom + cw * 0.5; px = mirror ? cw - sx0 : sx0; py = (SKY * P.y - 16 - camY) * curZoom + ch * 0.5; r = clamp(215 * curZoom, 150, 295); }
    const x0 = Math.floor(px - r), y0 = Math.floor(py - r), sz = Math.ceil(r * 2);
    ctx.drawImage(SPR.eclipseMask, x0, y0, sz, sz); ctx.fillStyle = 'rgba(6,2,10,0.95)';
    if (y0 > 0) ctx.fillRect(0, 0, cw, y0); if (y0 + sz < ch) ctx.fillRect(0, y0 + sz, cw, ch - (y0 + sz));
    const midY = Math.max(0, y0), midH = Math.min(ch, y0 + sz) - midY;
    if (midH > 0) { if (x0 > 0) ctx.fillRect(0, midY, x0, midH); if (x0 + sz < cw) ctx.fillRect(x0 + sz, midY, cw - (x0 + sz), midH); }
    if (D && D.segs[D.leader] && D.segs[D.leader].alive) {
      const h = D.segs[D.leader]; let ex = -999, ey = -999, sep = 8;
      if (!isFP) { let hx = (h.x + SKX * h.y - camX) * curZoom + cw * 0.5; ex = mirror ? cw - hx : hx; ey = (SKY * h.y - 26 - (h.z || 0) - camY) * curZoom + ch * 0.5; sep = 7 * curZoom; }
      else if (P) {
        const dx = h.x - P.x, dy = h.y - P.y, fwd = dx * Math.cos(G.fp.yaw) + dy * Math.sin(G.fp.yaw), right = -dx * Math.sin(G.fp.yaw) + dy * Math.cos(G.fp.yaw);
        if (fwd > 22) { const f = Math.min(cw, ch) * 0.72; ex = cw * 0.5 + (right / fwd) * f; ey = ch * 0.46 - ((22 + (h.z || 0) - 34) / fwd) * f; sep = clamp(2400 / fwd, 4, 24); }
      }
      if (ex > -40 && ex < cw + 40 && ey > -40 && ey < ch + 40) {
        ctx.drawImage(SPR.glowFire, ex - sep * 3, ey - sep * 2, sep * 6, sep * 4); ctx.fillStyle = '#fff89c';
        ctx.beginPath(); ctx.arc(ex - sep, ey, Math.max(2.6, sep * 0.45), 0, TAU); ctx.arc(ex + sep, ey, Math.max(2.6, sep * 0.45), 0, TAU); ctx.fill();
      }
    }
    if (!isFP && G.journalDrops && G.journalDrops.length) {
      for (const jd of G.journalDrops) {
        if (!jd.eclipseOnly) continue;
        let jx = (jd.x + SKX * jd.y - camX) * curZoom + cw * 0.5;
        if (mirror) jx = cw - jx;
        const jy = (SKY * jd.y - 16 - camY) * curZoom + ch * 0.5;
        if (jx > -40 && jx < cw + 40 && jy > -40 && jy < ch + 40) {
          ctx.drawImage(SPR.glowPurple, jx - 28, jy - 28, 56, 56);
          ctx.fillStyle = '#f3d5ff'; ctx.beginPath(); ctx.arc(jx, jy, 4.5, 0, TAU); ctx.fill();
        }
      }
    }
  }
  if (fx.drone.active) {
    ctx.fillStyle = 'rgba(8,34,24,0.16)'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = 'rgba(95,255,185,0.11)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 40; x < cw; x += 64) { ctx.moveTo(x, 0); ctx.lineTo(x, ch); } for (let y = 40; y < ch; y += 64) { ctx.moveTo(0, y); ctx.lineTo(cw, y); } ctx.stroke();
    let rx = input.mx, ry = input.my;
    if (!input.mouseIn && G.dragon && G.dragon.segs[G.dragon.leader]) { const h = G.dragon.segs[G.dragon.leader]; rx = (h.x + SKX * h.y - camX) * curZoom + cw * 0.5; ry = (SKY * h.y - camY) * curZoom + ch * 0.5; }
    const rad = Math.max(24, 112 * curZoom); ctx.strokeStyle = 'rgba(115,255,215,0.88)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(rx, ry, rad, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(rx - rad - 12, ry); ctx.lineTo(rx - 10, ry); ctx.moveTo(rx + 10, ry); ctx.lineTo(rx + rad + 12, ry); ctx.moveTo(rx, ry - rad - 12); ctx.lineTo(rx, ry - 10); ctx.moveTo(rx, ry + 10); ctx.lineTo(rx, ry + rad + 12); ctx.stroke();
    ctx.fillStyle = 'rgba(6,28,22,0.84)'; ctx.fillRect(cw * 0.5 - 238, ch - 46, 476, 28); ctx.strokeStyle = '#6bffc8'; ctx.lineWidth = 1.5; ctx.strokeRect(cw * 0.5 - 238, ch - 46, 476, 28);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 12px system-ui,sans-serif'; ctx.fillStyle = '#a8ffe2';
    ctx.fillText(`🛰️ CLICK / TAP TARGET OR PRESS SPACE FOR ORBITAL LASER (${fx.drone.shots} LEFT)`, cw * 0.5, ch - 32);
  }
}

function drawOverlay() {
  if (G.state === 'title') return;
  const D = G.dragon, P = G.player, fx = G.fx, drone = fx && fx.drone.active, mirror = fx && fx.mirrorT > 0 && !drone;
  if (!G.fp.active && !drone) {
    const arrow = (x, y, col) => {
      let px = (x + SKX * y - G.cam.x) * zoom + cw / 2; if (mirror) px = cw - px; const py = (SKY * y - G.cam.y) * zoom + ch / 2, m = 34;
      if (px > m && px < cw - m && py > m + 20 && py < ch - m) return;
      const cx = cw / 2, cy = ch / 2, dx = px - cx, dy = py - cy, k = Math.min((cw / 2 - m) / (Math.abs(dx) || 1), (ch / 2 - m) / (Math.abs(dy) || 1));
      ctx.save(); ctx.translate(cx + dx * k, cy + dy * k); ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    };
    if (G.state === 'playing' || G.state === 'upgrade') {
      if (fx && fx.swap.active) {
        let bt = null, bd = 1e9; for (const t of fx.swap.totems) if (t.alive) { const d = hyp(t.x - D.x, t.y - D.y); if (d < bd) { bd = d; bt = t; } }
        if (bt) arrow(bt.x, bt.y, '#ffe552');
      } else {
        if (((fx && fx.riderT > 0) || (G.asc && G.asc.forbWings)) && G.M && G.M.secretIsland && !G.M.secretIsland.visited) arrow(G.M.secretIsland.x, G.M.secretIsland.y, '#d89eff');
        const h = D.segs[D.leader]; if (h && h.alive) arrow(h.x, h.y, D.flight.mode !== 'ground' ? '#ff9d2a' : '#ff3a22');
        let bc = null, bd = 1e9; for (const c of G.chests) { const d = hyp(c.x - P.x, c.y - P.y); if (d < bd) { bd = d; bc = c; } }
        if (bc) arrow(bc.x, bc.y, bc.locked ? KEY_COLORS[bc.keyColor].col : '#ffd23a');
      }
    }
  } else if (G.fp.active && G.state === 'playing') {
    const h = D.segs[D.leader];
    if (h && h.alive && hyp(h.x - P.x, h.y - P.y) < 260 && (h.x - P.x) * Math.cos(G.fp.yaw) + (h.y - P.y) * Math.sin(G.fp.yaw) < 0) {
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(G.time * 16);
      ctx.fillStyle = 'rgba(180,22,12,0.88)'; ctx.fillRect(cw * 0.5 - 108, ch - 52, 216, 26); ctx.strokeStyle = '#ff9966'; ctx.lineWidth = 1.6; ctx.strokeRect(cw * 0.5 - 108, ch - 52, 216, 26);
      ctx.textAlign = 'center'; ctx.font = '900 13px system-ui,sans-serif'; ctx.fillStyle = '#fff2c8'; ctx.fillText('⚠ DRAGON RIGHT BEHIND YOU!', cw * 0.5, ch - 34); ctx.globalAlpha = 1;
    }
  }
  if (false && !drone && SETTINGS.showMinimap) {
    const mm = G.R.mini, mw = Math.min(170, cw * 0.26), sc = mw / mm.width, mh = mm.height * sc;
    if (!G.R.miniLive) { const ml = document.createElement('canvas'); ml.width = mm.width; ml.height = mm.height; G.R.miniLive = ml; G.R.miniLiveCtx = ml.getContext('2d'); G.R.miniTick = -99; }
    if (tickCounter - G.R.miniTick >= 8 || tickCounter < G.R.miniTick) {
      G.R.miniTick = tickCounter; const mg = G.R.miniLiveCtx, invT = 3 / T;
      const dot = (x, y, sz, col) => { const z = sz / sc; mg.fillStyle = col; mg.fillRect((x - MARGIN) * invT - z * 0.5, (y - MARGIN) * invT - z * 0.5, z, z); };
      mg.clearRect(0, 0, mm.width, mm.height); mg.drawImage(mm, 0, 0);
      if (G.M && G.M.bridges) for (const b of G.M.bridges) if (b.open || b.state === 'warn') { mg.fillStyle = b.open ? '#2c0904' : '#ffaa28'; mg.fillRect((b.x0 - MARGIN) * invT, (b.y0 - MARGIN) * invT, 6, 6); }
      for (const c of G.chests) dot(c.x, c.y, c.locked ? 4.5 : 3.5, c.locked ? KEY_COLORS[c.keyColor].col : '#ffd23a');
      for (const pk of G.pickups) { const it = ITEMS[pk.id]; if (it) dot(pk.x, pk.y, (it.slot === 'key' || it.slot === 'view' || it.slot === 'anomaly') ? 4.2 : 3, it.col || '#6bff95'); }
      for (const m of G.minions) if (m.alive) dot(m.x, m.y, 4, m.type === 'fire_imp' ? '#ffae38' : '#ff4d28');
      if (fx && fx.swap.active) for (const t of fx.swap.totems) if (t.alive) dot(t.x, t.y, 7, '#fff066');
      if (fx && fx.clone) dot(fx.clone.x, fx.clone.y, 5, '#6cf4ff');
      if (G.altar && !G.altar.used) dot(G.altar.x, G.altar.y, 5.5, '#ff2e63');
      if (G.ghostData && window.DRAGON_META) { const gp = window.DRAGON_META.sampleGhostAt(G.ghostData, G.time); if (gp) dot(gp.x, gp.y, 5, '#e8fbff'); }
      const segStep = D.segs.length > 40 ? 3 : 1;
      for (let si = 0; si < D.segs.length; si++) {
        const s = D.segs[si]; if (!s.alive) continue;
        const isH = s.i === D.leader; if (!isH && (si % segStep) !== 0) continue;
        dot(s.x, s.y, isH ? 4.8 : 2.6, isH ? (D.flight.mode !== 'ground' ? '#fff066' : '#ff2a10') : '#ff6a3a');
      }
      if (G.fp.active) { const px = (P.x - MARGIN) * invT, py = (P.y - MARGIN) * invT; mg.fillStyle = 'rgba(130,235,255,0.34)'; mg.beginPath(); mg.moveTo(px, py); mg.arc(px, py, 22 / sc, G.fp.yaw - 0.55, G.fp.yaw + 0.55); mg.closePath(); mg.fill(); }
      dot(P.x, P.y, 6, '#6fd0ff');
    }
    ctx.globalAlpha = 0.92; ctx.drawImage(G.R.miniLive, cw - mw - 12, 56, mw, mh); ctx.globalAlpha = 1;
  }
  if (SETTINGS.showCombo && G.state === 'playing') {
    const cb = G.combo, scRound = Math.round(G.score);
    if (scRound !== lastScoreVal) { lastScoreVal = scRound; lastScoreStr = `⭐ ${scRound.toLocaleString()}`; }
    ctx.fillStyle = 'rgba(18,8,5,0.78)'; ctx.strokeStyle = 'rgba(255,205,115,0.42)'; ctx.lineWidth = 1.4; ctx.fillRect(14, ch - 42, 134, 26); ctx.strokeRect(14, ch - 42, 134, 26);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '900 12px system-ui,sans-serif'; ctx.fillStyle = '#ffe588'; ctx.fillText(lastScoreStr, 22, ch - 29);
    if (cb && (cb.count > 0 || cb.meter > 4)) {
      const rk = styleRank(cb.count), bx = 14, by = ch - 68, bw = 134, bh = 18;
      if (cb.count !== lastCbCnt || cb.mult !== lastCbMult) { lastCbCnt = cb.count; lastCbMult = cb.mult; lastCbStr = `${cb.count} HIT · ×${cb.mult.toFixed(2)}`; }
      ctx.fillStyle = 'rgba(12,6,18,0.84)'; ctx.fillRect(bx, by, bw, bh); ctx.fillStyle = rk.col; ctx.fillRect(bx + 1, by + 1, (bw - 2) * clamp(cb.meter / 100, 0, 1), bh - 2);
      ctx.strokeStyle = rk.col; ctx.lineWidth = 1.3; ctx.strokeRect(bx, by, bw, bh);
      ctx.textAlign = 'center'; ctx.font = '900 10.5px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(lastCbStr, bx + bw * 0.5, by + bh * 0.5 + 0.5);
      ctx.fillStyle = 'rgba(18,8,14,0.9)'; ctx.fillRect(bx + bw + 6, by - 4, 34, 24); ctx.strokeStyle = rk.col; ctx.lineWidth = 1.6; ctx.strokeRect(bx + bw + 6, by - 4, 34, 24);
      ctx.font = '900 14px system-ui,sans-serif'; ctx.fillStyle = rk.col; ctx.fillText(rk.r, bx + bw + 23, by + 8.5);
      if (cb.textT > 0 && cb.text) {
        ctx.globalAlpha = clamp(cb.textT / 0.45, 0, 1); ctx.font = '900 16px system-ui,sans-serif';
        ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillText(cb.text, bx + bw * 0.5 + 1.2, by - 11.8); ctx.fillStyle = rk.col; ctx.fillText(cb.text, bx + bw * 0.5, by - 13);
        ctx.globalAlpha = 1;
      }
    }
    if (P && (P.adrenalineChain || 0) >= 1) {
      const chn = P.adrenalineChain, mult = (1 + chn * 0.4).toFixed(1), ax = 156, ay = ch - 42;
      ctx.fillStyle = 'rgba(28,12,4,0.86)'; ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.5;
      ctx.fillRect(ax, ay, 134, 26); ctx.strokeRect(ax, ay, 134, 26);
      ctx.textAlign = 'center'; ctx.font = '900 11px system-ui,sans-serif'; ctx.fillStyle = '#ffe878';
      ctx.fillText(`⚡ CHAIN ×${chn} (${mult}×)`, ax + 67, ay + 13);
    }
    if (G.ghostData) {
      const diff = G.time - G.ghostData.time, ahead = diff <= 0;
      const gx = (P && (P.adrenalineChain || 0) >= 1) ? 298 : 156, gy = ch - 42;
      ctx.fillStyle = 'rgba(8,22,28,0.84)'; ctx.strokeStyle = ahead ? '#6bffa8' : '#ff8866'; ctx.lineWidth = 1.4;
      ctx.fillRect(gx, gy, 132, 26); ctx.strokeRect(gx, gy, 132, 26);
      ctx.textAlign = 'center'; ctx.font = '900 10.5px system-ui,sans-serif'; ctx.fillStyle = ahead ? '#9cffc4' : '#ffb098';
      ctx.fillText(`👻 ${ahead ? '' : '+'}${diff.toFixed(1)}s ${ahead ? 'AHEAD' : 'BEHIND'}`, gx + 66, gy + 13);
    }
    ctx.textBaseline = 'alphabetic';
  }
  if (input.joy) {
    const j = input.joy; ctx.globalAlpha = 0.42; ctx.fillStyle = '#140602'; ctx.beginPath(); ctx.arc(j.bx, j.by, 56, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(255,210,120,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.globalAlpha = 0.85; ctx.fillStyle = '#ffdf9a'; ctx.beginPath(); ctx.arc(j.bx + j.vx * 40, j.by + j.vy * 40, 24, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  }
  if (G.lowHpPulse > 0.02 && G.state === 'playing') {
    ctx.strokeStyle = `rgba(180, 14, 34, ${(0.22 + 0.16 * G.lowHpPulse).toFixed(3)})`;
    ctx.lineWidth = Math.min(cw, ch) * 0.09;
    ctx.strokeRect(0, 0, cw, ch);
  }
  if (G.fallCutscene) drawFallCutscene(G.fallCutscene);
}
function drawFallCutscene(fc) {
  const p = clamp(fc.t / fc.dur, 0, 1);
  const fade = p < 0.14 ? p / 0.14 : (p > 0.78 ? (1 - p) / 0.22 : 1);
  const chDef = CHARACTERS[(G.player && G.player.charId) || 'ronin'] || CHARACTERS.ronin;
  const pal = chDef.pal || CHARACTERS.ronin.pal;
  ctx.save();
  // Deep obsidian-violet abyss backdrop with volcanic rim glow at top
  const bg = ctx.createLinearGradient(0, 0, 0, ch);
  bg.addColorStop(0, `rgba(92, 24, 18, ${0.88 * fade})`);
  bg.addColorStop(0.35, `rgba(34, 10, 56, ${0.95 * fade})`);
  bg.addColorStop(1, `rgba(6, 2, 14, ${0.98 * fade})`);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);
  // Upward rushing speed lines & crumbling volcanic stones
  ctx.lineWidth = 2;
  for (let i = 0; i < 30; i++) {
    const x = ((i * 97 + 41) % 100) / 100 * cw;
    const y = (ch - ((fc.t * (540 + (i % 5) * 120) + i * 130) % (ch + 160))) + 80;
    ctx.strokeStyle = i % 3 === 0 ? `rgba(255,140,60,${0.48 * fade})` : `rgba(185,115,255,${0.42 * fade})`;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 68); ctx.stroke();
    if (i % 4 === 0) {
      ctx.fillStyle = `rgba(52, 34, 48, ${0.85 * fade})`;
      ctx.save(); ctx.translate(x, y); ctx.rotate(fc.t * 3 + i);
      ctx.fillRect(-7, -5, 14, 10); ctx.restore();
    }
  }
  // Falling selected hero character (scaled up 2.1x, tumbling!)
  const cx = cw * 0.5, cy = ch * (0.30 + p * 0.34);
  const sc = 2.15 * (1 - p * 0.12);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(fc.t * 6.5) * 0.45 + p * 1.65); ctx.scale(sc, sc);
  // Flowing cape streaming upward as you fall
  ctx.fillStyle = pal.trim; ctx.beginPath();
  ctx.moveTo(-7, -10); ctx.lineTo(-15 + Math.sin(fc.t * 14) * 4, -34); ctx.lineTo(14 + Math.cos(fc.t * 12) * 4, -32); ctx.lineTo(7, -10); ctx.closePath(); ctx.fill();
  // Flailing legs & arms
  ctx.strokeStyle = pal.body; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  const flail = Math.sin(fc.t * 18) * 5;
  ctx.beginPath();
  ctx.moveTo(-4, 6); ctx.lineTo(-9 + flail, 18); ctx.moveTo(4, 6); ctx.lineTo(9 - flail, 17);
  ctx.moveTo(-8, -6); ctx.lineTo(-16, -15 + flail); ctx.moveTo(8, -6); ctx.lineTo(16, -15 - flail);
  ctx.stroke();
  // Wings if Valkyrie
  if (pal.hat === 'wings') {
    ctx.fillStyle = 'rgba(255,212,72,0.85)'; ctx.beginPath();
    ctx.moveTo(-5, -8); ctx.lineTo(-24, -22 + flail); ctx.lineTo(-16, 2); ctx.closePath();
    ctx.moveTo(5, -8); ctx.lineTo(24, -22 - flail); ctx.lineTo(16, 2); ctx.closePath(); ctx.fill();
  }
  // Armored torso + glowing core
  ctx.fillStyle = pal.body; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(-9, -12, 18, 17, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = pal.glow; ctx.beginPath(); ctx.arc(0, -4, 3.2, 0, TAU); ctx.fill();
  // Head + exact headwear
  ctx.fillStyle = pal.body; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, -18, 8.5, 0, TAU); ctx.fill(); ctx.stroke();
  if (pal.hat === 'kasa') {
    ctx.fillStyle = '#c89b54'; ctx.strokeStyle = '#6b3e14'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-16, -21); ctx.lineTo(0, -31); ctx.lineTo(16, -21); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (pal.hat === 'visor') {
    ctx.fillStyle = pal.glow; ctx.fillRect(-6, -20.5, 12, 3.2);
  } else if (pal.hat === 'horns' || pal.hat === 'dragon') {
    ctx.fillStyle = pal.glow; ctx.beginPath();
    ctx.moveTo(-6, -23); ctx.lineTo(-12, -33); ctx.lineTo(-2, -25); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(6, -23); ctx.lineTo(12, -33); ctx.lineTo(2, -25); ctx.closePath(); ctx.fill();
  } else if (pal.hat === 'tricorn') {
    ctx.fillStyle = '#3b2416'; ctx.strokeStyle = '#f4c553'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-13, -23); ctx.lineTo(0, -32); ctx.lineTo(13, -23); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (pal.hat === 'hood') {
    ctx.fillStyle = pal.trim; ctx.beginPath(); ctx.moveTo(-10, -15); ctx.lineTo(0, -30); ctx.lineTo(10, -15); ctx.closePath(); ctx.fill();
  } else if (pal.hat === 'goggles') {
    ctx.fillStyle = '#4ade80'; for (const e of [-3.6, 3.6]) { ctx.beginPath(); ctx.arc(e, -18.5, 3, 0, TAU); ctx.fill(); }
  } else if (pal.hat === 'halo') {
    ctx.strokeStyle = pal.glow; ctx.lineWidth = 2; ell(0, -30, 9.5, 3.2); ctx.stroke();
  }
  if (pal.hat !== 'visor' && pal.hat !== 'goggles') {
    ctx.fillStyle = pal.glow; for (const e of [-3.2, 3.2]) { ctx.beginPath(); ctx.arc(e, -18, 2.1, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
  // Pet diving after you with glowing tether!
  if (fc.hasPet) {
    const px = cx + Math.sin(fc.t * 5) * 26 + 44, py = cy - 48 + Math.min(34, p * 52);
    ctx.strokeStyle = `rgba(150, 235, 255, ${0.78 * fade})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke();
    ctx.fillStyle = '#9cf4ff'; ctx.shadowColor = '#7cf4ff'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(px, py, 10, 0, TAU); ctx.fill();
  }
  // Impact shockwave ring when entering Dark Side
  if (p > 0.65) {
    const sp = (p - 0.65) / 0.35;
    ctx.strokeStyle = `rgba(216, 140, 255, ${(1 - sp) * 0.9})`; ctx.lineWidth = 6 * (1 - sp);
    ctx.beginPath(); ctx.arc(cx, cy, sp * Math.max(cw, ch) * 0.6, 0, TAU); ctx.stroke();
  }
  // Cinema letterbox bars
  const barH = Math.round(ch * 0.11 * fade);
  ctx.fillStyle = '#05020a';
  ctx.fillRect(0, 0, cw, barH);
  ctx.fillRect(0, ch - barH, cw, barH);
  // Dramatic caption
  ctx.shadowBlur = 0; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 18px system-ui, sans-serif'; ctx.fillStyle = `rgba(220, 175, 255, ${fade})`;
  ctx.fillText(`🌑 ${chDef.name.toUpperCase()} FALLS INTO THE DARK SIDE`, cw * 0.5, barH * 0.5);
  ctx.font = 'italic 700 15px system-ui, sans-serif'; ctx.fillStyle = `rgba(255, 238, 200, ${fade})`;
  ctx.fillText(fc.line || '', cw * 0.5, ch - barH * 0.5);
  ctx.restore();
}

function drawEnhancedHUD() {
  if (G.state !== 'playing' || !G.player) return;
  const P = G.player, layer = P.skyLayer || 0;
  ctx.save();
  // 1) Dynamic Sky-Layer Weather (L4-L7 golden wind streaks, L8-L10 starlit aurora)
  if (layer >= 4 && !(G.darkSide && G.darkSide.active)) {
    const isAurora = layer >= 8;
    ctx.globalAlpha = isAurora ? 0.22 : 0.14;
    ctx.strokeStyle = isAurora ? '#7cf4ff' : '#ffe89c';
    ctx.lineWidth = isAurora ? 2.2 : 1.4;
    for (let i = 0; i < 6; i++) {
      const x = ((G.time * (90 + i * 25) + i * 170) % (cw + 120)) - 60;
      const y = 60 + i * ((ch - 140) / 6);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (isAurora ? 72 : 48), y - (isAurora ? 14 : 6)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // 2) Vertical L1..L10 Elevation Radar on right edge
  const rx = cw - 22, rt = Math.max(120, ch * 0.26), rh = Math.min(200, ch * 0.34);
  ctx.fillStyle = 'rgba(10,8,18,0.58)';
  ctx.fillRect(rx - 8, rt - 10, 16, rh + 20);
  ctx.strokeStyle = 'rgba(255,220,120,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(rx - 8, rt - 10, 16, rh + 20);
  for (let l = 0; l <= 10; l++) {
    const ly = rt + rh - (l / 10) * rh;
    ctx.fillStyle = l === layer ? '#7cf4ff' : (l === 10 ? '#fde047' : 'rgba(255,255,255,0.28)');
    ctx.fillRect(rx - (l === layer ? 6 : 3), ly - 1, l === layer ? 12 : 6, 2);
  }
  ctx.font = '900 9px system-ui,sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047'; ctx.fillText('L10', rx, rt - 13);
  ctx.fillStyle = '#7cf4ff'; ctx.fillText(layer > 0 ? `L${layer}` : 'GND', rx, rt + rh + 20);

  // 3) Active Relic Set-Bonus Synergy Badges
  const syns = [];
  if (G.stats) {
    if (G.stats.slowPct > 0 && G.stats.chainLightning > 0) syns.push('❄️⚡ SHATTERSTORM');
    if (G.stats.burnDps > 0 && G.stats.explosiveRadius > 0) syns.push('🔥💥 INFERNO CORE');
    if (G.stats.homing > 0 && G.stats.multishot >= 3) syns.push('🎯 SWARM LOCK');
  }
  if (syns.length) {
    ctx.font = '900 10px system-ui,sans-serif'; ctx.textAlign = 'left';
    syns.forEach((s, i) => {
      const y = ch - 118 - i * 18;
      ctx.fillStyle = 'rgba(15,12,28,0.72)'; ctx.fillRect(10, y - 11, 132, 15);
      ctx.fillStyle = '#ffe878'; ctx.fillText(s, 15, y);
    });
  }
  // 4) Live Ghost Race Split indicator
  if (G.ghostData && G.ghostData.dur) {
    const diff = G.ghostData.dur - (G.time || 0);
    const ahead = diff >= 0;
    ctx.font = '900 10px system-ui,sans-serif'; ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(12,10,24,0.72)'; ctx.fillRect(cw - 142, rt - 38, 128, 18);
    ctx.fillStyle = ahead ? '#72ffaa' : '#ff7b8a';
    ctx.fillText(`👻 GHOST ${ahead ? '-' : '+'}${Math.abs(diff).toFixed(1)}s`, cw - 18, rt - 25);
  }
  ctx.restore();
}

let lastScoreVal = -1, lastScoreStr = '⭐ 0', lastCbCnt = -1, lastCbMult = -1, lastCbStr = '';
let lastFlashStr = '0', dynZoomMult = 1;
function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sh = G.shake, ox = sh > 0.1 ? (Math.random() - 0.5) * sh * 1.6 : 0, oy = sh > 0.1 ? (Math.random() - 0.5) * sh * 1.6 : 0;
  if (G.fp.active && G.state !== 'title' && G.M) { renderFirstPerson(ox, oy); drawAnomalyPostFx(0, 0, zoom, false, true); drawOverlay(); drawEnhancedHUD(); }
  else {
    drawBackground(); if (!G.M) return;
    const targetZm = (G.player && ((G.player.z || 0) > 6 || G.player.onUpper)) ? 0.86 : 1;
    dynZoomMult += (targetZm - dynZoomMult) * 0.08;
    const drone = G.fx && G.fx.drone.active && G.state !== 'title', mirror = G.fx && G.fx.mirrorT > 0 && !drone && G.state !== 'title';
    const dc = drone ? droneCam() : null, camX = (dc ? dc.cx : G.cam.x) + ox, camY = (dc ? dc.cy : G.cam.y) + oy, curZoom = dc ? dc.z : zoom * dynZoomMult, kk = dpr * curZoom;
    viewL = camX - cw / (2 * curZoom); viewR = camX + cw / (2 * curZoom); viewT = camY - ch / (2 * curZoom); viewB = camY + ch / (2 * curZoom);
    ctx.setTransform(mirror ? -kk : kk, 0, 0, kk, (dpr * cw) / 2 + (mirror ? camX : -camX) * kk, (dpr * ch) / 2 - camY * kk);
    drawWorld(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawAnomalyPostFx(camX, camY, curZoom, mirror, false); drawOverlay(); drawEnhancedHUD();
  }
  const fl = $('flash'), fs = G.flash > 0.01 ? String(Math.round(Math.min(1, G.flash) * 50) / 50) : '0';
  if (fs !== lastFlashStr) { lastFlashStr = fs; fl.style.display = fs === '0' ? 'none' : 'block'; fl.style.opacity = fs; }
}


// Boot once all core modules are loaded
bootDragonRun();
