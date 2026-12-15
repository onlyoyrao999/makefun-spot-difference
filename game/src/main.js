// The Night Market Twins — an original spot-the-difference game.
// Two procedurally painted night-market pictures sit side by side; exactly
// seven details differ in each of three rounds. Click either picture (or move
// the ring with the arrow keys and press Enter) to mark a difference.
// No network, no assets: every lantern, cat and cobble is drawn in code and
// every sound is synthesized with WebAudio.
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const statusEl = document.getElementById('status');
const W = 1280, H = 800, PW = 600, PH = 520, PY = 148, LX = 28, RX = 652;
const q = new URLSearchParams(location.search);
const seed = (parseInt(q.get('seed') || '7', 10) >>> 0) || 7;
let rngState = seed * 2654435761 >>> 0;
const rnd = () => (rngState = (rngState * 1664525 + 1013904223) >>> 0) / 4294967296;
const STARS = Array.from({ length: 90 }, () => [rnd() * PW, rnd() * 240, 0.8 + rnd() * 1.9, rnd()]);
const COBBLES = Array.from({ length: 46 }, () => [rnd() * PW, 478 + rnd() * 36, 14 + rnd() * 22]);

const LEVELS = [
  { name: 'Round 1 · Lantern Lane', sky: ['#141a4d', '#3b2a6e', '#7a3b6e'], roof: '#1d1b3f', ground: '#2a2148',
    awn: ['#e2483d', '#f2a03d', '#2ea8a0'], glow: '#ffd97a', diffs: ['moon', 'lantern', 'cat', 'sign', 'jar', 'shooting', 'flag'] },
  { name: 'Round 2 · Teahouse Rain', sky: ['#062a3a', '#0d4a5c', '#2a7a7a'], roof: '#0a2e3d', ground: '#123a44',
    awn: ['#2ea8a0', '#e8c84a', '#e2483d'], glow: '#ffe9a8', diffs: ['window', 'flower', 'bowl', 'steam', 'bird', 'lantern', 'sign'] },
  { name: 'Round 3 · Festival Dawn', sky: ['#2a144d', '#7a2a5e', '#e87a3d'], roof: '#33183f', ground: '#3d2148',
    awn: ['#f2a03d', '#e2483d', '#7a4ae2'], glow: '#fff0b0', diffs: ['cat', 'moon', 'jar', 'flower', 'flag', 'bowl', 'shooting'] },
];
// Every possible difference: where it lives in panel coordinates.
const POOL = {
  moon: [505, 74, 42], shooting: [118, 66, 40], lantern: [104, 172, 38], cat: [150, 382, 44],
  sign: [312, 336, 40], jar: [488, 398, 40], flag: [300, 128, 36], flower: [66, 452, 38],
  bowl: [268, 384, 38], steam: [368, 352, 38], window: [524, 238, 38], bird: [232, 98, 38],
};

let mode = 'start', level = 0, found = new Set(), score = 0, combo = 0, mistakes = 0;
let timeLeft = 180, hints = 3, hintId = null, hintUntil = 0, shakeUntil = 0, wrongMark = null;
let cursor = { x: 300, y: 260, panel: 0, shown: false }, particles = [], muted = false, last = performance.now();
let best = +(localStorage.getItem('night-market-twins-best') || 0);
const diffs = () => LEVELS[level].diffs;
const remaining = () => diffs().length - found.size;
function say(t) { statusEl.textContent = t; }

// ---------- sound (synthesized, no files) ----------
let AC = null;
function tone(f, t0, dur, type = 'sine', vol = 0.16) {
  if (muted) return;
  AC ??= new (window.AudioContext || window.webkitAudioContext)();
  const o = AC.createOscillator(), g = AC.createGain(), s = AC.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, s);
  g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.001, s + dur);
  o.connect(g).connect(AC.destination); o.start(s); o.stop(s + dur);
}
const sfx = {
  found: () => { tone(880, 0, .18); tone(1318, .09, .28); },
  wrong: () => tone(150, 0, .22, 'sawtooth', .08),
  hint: () => tone(1568, 0, .3, 'triangle', .12),
  win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * .13, .4, 'triangle', .18)),
  click: () => tone(660, 0, .07, 'triangle', .08),
};

// ---------- scene painting (shared by both panels; `alt` flips the 7 diffs) ----------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function circ(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = fill; ctx.fill(); }
function lantern(x, y, r, color, glow) {
  const g = ctx.createRadialGradient(x, y, 2, x, y, r * 3.2);
  g.addColorStop(0, glow + '55'); g.addColorStop(1, glow + '00');
  ctx.fillStyle = g; ctx.fillRect(x - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4);
  ctx.strokeStyle = '#00000088'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y - r - 16); ctx.lineTo(x, y - r); ctx.stroke();
  ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, r * .78, r, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#00000033'; ctx.lineWidth = 1.5;
  for (const k of [-.5, 0, .5]) { ctx.beginPath(); ctx.ellipse(x, y, Math.abs(r * .78 * Math.cos(k * 1.4)) + 1, r, 0, 0, 7); ctx.stroke(); }
  ctx.fillStyle = '#f7c948'; ctx.fillRect(x - r * .34, y - r - 4, r * .68, 6); ctx.fillRect(x - r * .34, y + r - 2, r * .68, 6);
  ctx.strokeStyle = '#f7c948'; ctx.beginPath(); ctx.moveTo(x, y + r + 4); ctx.lineTo(x, y + r + 16); ctx.stroke();
  circ(x, y + r + 19, 3.5, '#e2483d');
}
function stall(x, w, awnColor, L, alt, kind) {
  ctx.fillStyle = '#241a3d'; ctx.fillRect(x + 8, 300, w - 16, 172);
  ctx.fillStyle = '#ffd97a22'; ctx.fillRect(x + 16, 318, w - 32, 92);
  // striped awning with scalloped edge
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#f6ead2' : awnColor;
    ctx.beginPath();
    ctx.moveTo(x + i * w / 8, 272); ctx.lineTo(x + (i + 1) * w / 8, 272);
    ctx.lineTo(x + (i + 1) * w / 8 + 6, 306); ctx.lineTo(x + i * w / 8 - 6, 306); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(x + (i + .5) * w / 8, 306, w / 16, 0, Math.PI); ctx.fill();
  }
  ctx.fillStyle = '#5a3a22'; ctx.fillRect(x + 4, 408, w - 8, 14);           // counter top
  ctx.fillStyle = '#3d2817'; ctx.fillRect(x + 12, 422, w - 24, 50);          // counter body
  ctx.strokeStyle = '#00000055'; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + i * w / 4, 424); ctx.lineTo(x + i * w / 4, 470); ctx.stroke(); }
  if (kind === 0) { // jars of sweets on the left stall
    const cols = ['#e2483d', '#f2a03d', '#2ea8a0', '#7a4ae2'];
    cols.forEach((c, i) => { const jx = x + 96 + i * 30; rr(jx, 376, 22, 32, 6); ctx.fillStyle = '#cfe8efcc'; ctx.fill();
      circ(jx + 8, 396, 6, c); circ(jx + 15, 388, 5, c); ctx.fillStyle = '#8a5a2a'; ctx.fillRect(jx + 2, 370, 18, 7); });
  }
  if (kind === 2) { // hanging dried goods on the right stall
    for (let i = 0; i < 4; i++) { const hx = x + 26 + i * 34;
      ctx.strokeStyle = '#0009'; ctx.beginPath(); ctx.moveTo(hx, 312); ctx.lineTo(hx, 332); ctx.stroke();
      circ(hx, 344, 11, ['#e87a3d', '#c93d3d', '#e8c84a', '#8ac93d'][i]); circ(hx - 4, 340, 4, '#ffffff66'); }
  }
}
function cat(x, y) {
  ctx.fillStyle = '#17131f';
  ctx.beginPath(); ctx.ellipse(x, y + 8, 26, 20, 0, 0, 7); ctx.fill();              // body
  circ(x - 14, y - 14, 16, '#17131f');                                              // head
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x - 14 + s * 13, y - 24);
    ctx.lineTo(x - 14 + s * 16, y - 40); ctx.lineTo(x - 14 + s * 3, y - 29); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e88aa0'; ctx.beginPath(); ctx.moveTo(x - 14 + s * 11, y - 27);
    ctx.lineTo(x - 14 + s * 13, y - 36); ctx.lineTo(x - 14 + s * 5, y - 29); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#17131f'; }
  ctx.strokeStyle = '#17131f'; ctx.lineWidth = 8; ctx.lineCap = 'round';            // tail curling up
  ctx.beginPath(); ctx.moveTo(x + 24, y + 16); ctx.quadraticCurveTo(x + 46, y + 6, x + 40, y - 22); ctx.stroke();
  circ(x - 20, y - 15, 3.2, '#ffd97a'); circ(x - 8, y - 15, 3.2, '#ffd97a');         // eyes
  ctx.strokeStyle = '#ffffff88'; ctx.lineWidth = 1.4;
  for (const s of [-1, 1]) for (const d of [-3, 3]) { ctx.beginPath();
    ctx.moveTo(x - 14 + s * 8, y - 7 + d); ctx.lineTo(x - 14 + s * 24, y - 9 + d * 1.6); ctx.stroke(); }
  circ(x - 14, y - 8, 2.4, '#e88aa0');
}
function scene(ox, alt) {
  const L = LEVELS[level], has = id => diffs().includes(id);
  const flip = id => alt && has(id); // this panel shows the altered version
  ctx.save(); ctx.translate(ox, PY); ctx.beginPath(); rr(0, 0, PW, PH, 18); ctx.clip();
  const sky = ctx.createLinearGradient(0, 0, 0, PH);
  sky.addColorStop(0, L.sky[0]); sky.addColorStop(.55, L.sky[1]); sky.addColorStop(1, L.sky[2]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, PW, PH);
  for (const [sx, sy, sr, tw] of STARS) { ctx.globalAlpha = .35 + .65 * Math.abs(Math.sin(tw * 9 + performance.now() / 1400)); circ(sx, sy, sr, '#fff6d8'); }
  ctx.globalAlpha = 1;
  if (has('shooting') && !flip('shooting')) { // shooting star only in the original
    const g = ctx.createLinearGradient(70, 92, 168, 42);
    g.addColorStop(0, '#ffffff00'); g.addColorStop(1, '#ffffff');
    ctx.strokeStyle = g; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(70, 92); ctx.lineTo(168, 42); ctx.stroke(); circ(168, 42, 4, '#fff');
  }
  if (has('bird') && !flip('bird')) { ctx.strokeStyle = '#0e2a3a'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    for (const [bx, by, s] of [[232, 98, 15], [268, 82, 11], [204, 80, 9]]) {
      ctx.beginPath(); ctx.arc(bx - s * .55, by, s * .55, Math.PI * 1.15, Math.PI * 1.95); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx + s * .55, by, s * .55, Math.PI * 1.05, Math.PI * 1.85); ctx.stroke(); } }
  // moon: full in one picture, crescent in the twin
  circ(505, 74, 34, '#f7e7b0'); circ(493, 64, 7, '#e8d49a'); circ(516, 88, 5, '#e8d49a'); circ(512, 58, 4, '#e8d49a');
  if (flip('moon')) circ(522, 62, 30, L.sky[0]);
  const mg = ctx.createRadialGradient(505, 74, 30, 505, 74, 90);
  mg.addColorStop(0, '#f7e7b033'); mg.addColorStop(1, '#f7e7b000'); ctx.fillStyle = mg; ctx.fillRect(405, 0, 195, 180);
  // clouds
  ctx.fillStyle = '#ffffff1e';
  for (const [cx, cy, s] of [[120, 118, 1], [380, 62, .8], [300, 150, .65]]) {
    ctx.beginPath(); ctx.ellipse(cx, cy, 52 * s, 15 * s, 0, 0, 7); ctx.ellipse(cx + 30 * s, cy - 8 * s, 34 * s, 13 * s, 0, 0, 7); ctx.fill(); }
  // distant rooftops + lit windows
  ctx.fillStyle = L.roof;
  ctx.beginPath(); ctx.moveTo(0, 300);
  for (const [rx, ry] of [[0, 252], [70, 224], [140, 252], [215, 232], [300, 258], [380, 226], [455, 254], [530, 230], [600, 256]])
    ctx.lineTo(rx, ry);
  ctx.lineTo(600, 300); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 26; i++) { const wx = 18 + (i * 83) % 560, wy = 252 + (i * 37) % 38;
    ctx.fillStyle = i % 3 ? '#ffd97a99' : '#ffd97a44'; ctx.fillRect(wx, wy, 9, 12); }
  // the special window: lit vs dark
  rr(512, 224, 26, 30, 4); ctx.fillStyle = flip('window') ? '#10182e' : '#ffe9a8'; ctx.fill();
  ctx.strokeStyle = '#00000066'; ctx.strokeRect(512, 224, 26, 30);
  ctx.beginPath(); ctx.moveTo(525, 224); ctx.lineTo(525, 254); ctx.moveTo(512, 239); ctx.lineTo(538, 239); ctx.stroke();
  // bunting string across the lane (one flag may vanish)
  ctx.strokeStyle = '#00000077'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 104); ctx.quadraticCurveTo(300, 168, 600, 100); ctx.stroke();
  const flagCols = ['#e2483d', '#f2a03d', '#e8c84a', '#2ea8a0', '#7a4ae2', '#e87ab0'];
  for (let i = 0; i < 13; i++) {
    if (i === 6 && flip('flag')) continue;
    const t = (i + .5) / 13, fx = 600 * t, fy = (1 - t) * (1 - t) * 104 + 2 * (1 - t) * t * 168 + t * t * 100;
    ctx.fillStyle = flagCols[i % 6];
    ctx.beginPath(); ctx.moveTo(fx - 13, fy); ctx.lineTo(fx + 13, fy); ctx.lineTo(fx, fy + 26); ctx.closePath(); ctx.fill();
  }
  stall(28, 196, L.awn[0], L, alt, 0); stall(232, 168, L.awn[1], L, alt, 1); stall(408, 168, L.awn[2], L, alt, 2);
  // centre stall: steamer baskets + bowls + steam
  for (let i = 0; i < 3; i++) { rr(330, 384 - i * 13, 58, 12, 5); ctx.fillStyle = i % 2 ? '#c99a5b' : '#b8894a'; ctx.fill(); }
  if (has('steam') && !flip('steam')) { ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const sx of [344, 360, 376]) { ctx.beginPath(); ctx.moveTo(sx, 352);
      ctx.bezierCurveTo(sx - 8, 338, sx + 8, 330, sx, 316); ctx.stroke(); } }
  const bowls = flip('bowl') ? 2 : 3;
  for (let i = 0; i < bowls; i++) { ctx.fillStyle = ['#2ea8a0', '#e2483d', '#e8c84a'][i];
    ctx.beginPath(); ctx.arc(268, 388 - i * 12, 20 - i * 2, 0, Math.PI); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f6ead2'; ctx.fillRect(248 + i * 2, 386 - i * 12, 40 - i * 4, 4); }
  // right stall: tall jars (one may vanish)
  const jarCols = ['#7a4ae2', '#2ea8a0', '#e87a3d'];
  (flip('jar') ? jarCols.slice(0, 2) : jarCols).forEach((c, i) => {
    const jx = 452 + i * 36; rr(jx, 362, 30, 46, 9); ctx.fillStyle = c; ctx.fill();
    ctx.fillStyle = '#ffffff55'; ctx.fillRect(jx + 5, 368, 6, 34);
    ctx.fillStyle = '#8a5a2a'; ctx.fillRect(jx + 4, 354, 22, 9); circ(jx + 15, 386, 8, '#f6ead2'); });
  // hanging sign: tea in one picture, wine in the twin
  ctx.strokeStyle = '#0009'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(312, 306); ctx.lineTo(312, 316); ctx.stroke();
  rr(286, 316, 52, 44, 8); ctx.fillStyle = '#7a1f1f'; ctx.fill();
  ctx.strokeStyle = '#f7c948'; ctx.lineWidth = 2.5; rr(290, 320, 44, 36, 6); ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  if (flip('sign')) { // a wine bottle replaces the teapot on the sign
    rr(304, 326, 16, 26, 5); ctx.fill(); ctx.fillRect(308, 320, 8, 8);
    ctx.fillStyle = '#e2483d'; ctx.fillRect(304, 338, 16, 8);
  } else { // teapot: round body, spout, handle, lid knob
    ctx.beginPath(); ctx.ellipse(312, 342, 15, 11, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(326, 338); ctx.lineTo(338, 332); ctx.lineTo(327, 346); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(297, 341, 8, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
    circ(312, 330, 4, '#ffe9a8');
  }
  // lanterns (the left one changes colour)
  lantern(104, 172, 27, flip('lantern') ? '#2ea8a0' : '#e2483d', L.glow);
  lantern(452, 178, 23, '#f2a03d', L.glow); lantern(560, 150, 19, '#e87ab0', L.glow);
  lantern(196, 196, 17, '#e8c84a', L.glow);
  // the market cat (or just its cushion)
  if (flip('cat')) { ctx.fillStyle = '#7a2a4d'; ctx.beginPath(); ctx.ellipse(150, 402, 34, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#e87ab0'; ctx.beginPath(); ctx.ellipse(150, 398, 34, 9, 0, 0, 7); ctx.fill(); }
  else { ctx.fillStyle = '#7a2a4d'; ctx.beginPath(); ctx.ellipse(150, 404, 36, 10, 0, 0, 7); ctx.fill(); cat(150, 378); }
  // potted plant with flowers (colour changes)
  ctx.fillStyle = '#a04a2a'; ctx.beginPath(); ctx.moveTo(44, 472); ctx.lineTo(88, 472); ctx.lineTo(80, 502); ctx.lineTo(52, 502); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2a7a4a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (const a of [-.7, -.35, 0, .35, .7]) { ctx.beginPath(); ctx.moveTo(66, 472);
    ctx.quadraticCurveTo(66 + Math.sin(a) * 22, 452, 66 + Math.sin(a) * 34, 438 + Math.abs(a) * 14); ctx.stroke(); }
  for (const [fx, fy] of [[40, 446], [56, 434], [72, 432], [88, 442], [66, 448]]) {
    for (let p = 0; p < 5; p++) circ(fx + Math.cos(p * 1.257) * 6, fy + Math.sin(p * 1.257) * 6, 5.5, flip('flower') ? '#f6ead2' : '#e87ab0');
    circ(fx, fy, 4, '#f7c948'); }
  // ground + cobbles + warm light pools
  ctx.fillStyle = L.ground; ctx.fillRect(0, 472, PW, 48);
  for (const [cx, cy, cw] of COBBLES) { ctx.fillStyle = '#ffffff14';
    ctx.beginPath(); ctx.ellipse(cx, cy, cw / 2, 6, 0, 0, 7); ctx.fill(); }
  for (const lx of [126, 316, 492]) { const g = ctx.createRadialGradient(lx, 486, 4, lx, 486, 110);
    g.addColorStop(0, L.glow + '30'); g.addColorStop(1, L.glow + '00'); ctx.fillStyle = g; ctx.fillRect(lx - 110, 420, 220, 100); }
  // barrels at the edges
  for (const bx of [6, 566]) { rr(bx, 436, 30, 44, 7); ctx.fillStyle = '#6a4526'; ctx.fill();
    ctx.strokeStyle = '#3d2817'; ctx.lineWidth = 3;
    for (const by of [448, 464]) { ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 30, by); ctx.stroke(); } }
  ctx.restore();
  // frame
  ctx.strokeStyle = '#f7c948'; ctx.lineWidth = 3; rr(ox, PY, PW, PH, 18); ctx.stroke();
  ctx.strokeStyle = '#ffffff33'; ctx.lineWidth = 1; rr(ox + 5, PY + 5, PW - 10, PH - 10, 14); ctx.stroke();
}
function marker(ox, id, t) {
  const [x, y, r] = POOL[id];
  ctx.save(); ctx.translate(ox, PY);
  ctx.strokeStyle = '#3dff8a'; ctx.lineWidth = 5;
  ctx.shadowColor = '#3dff8a'; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.arc(x, y, r * .82 + Math.sin(t / 300) * 1.5, 0, 7); ctx.stroke();
  ctx.shadowBlur = 0; circ(x + r * .58, y - r * .58, 13, '#1fae5a');
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x + r * .58 - 6, y - r * .58); ctx.lineTo(x + r * .58 - 1.5, y - r * .58 + 5);
  ctx.lineTo(x + r * .58 + 7, y - r * .58 - 5); ctx.stroke();
  ctx.restore();
}

// ---------- HUD / overlays ----------
const BTN = { hint: [1046, 26, 104, 46], pause: [1162, 26, 46, 46], mute: [1216, 26, 46, 46] };
function pill(x, y, w, h, fill) { rr(x, y, w, h, h / 2); ctx.fillStyle = fill; ctx.fill(); }
function text(t, x, y, size, color, align = 'center', weight = 'bold') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y);
}
function drawHUD(t) {
  text('🏮 The Night Market Twins', 28, 42, 28, '#ffe9a8', 'left');
  text(LEVELS[level].name, 30, 84, 19, '#b9b3e8', 'left', 'normal');
  // big remaining counter, centre stage
  pill(488, 18, 304, 66, '#7a1f1f'); ctx.strokeStyle = '#f7c948'; ctx.lineWidth = 3; rr(488, 18, 304, 66, 33); ctx.stroke();
  text(`${remaining()} LEFT TO FIND`, 640, 44, 30, '#ffffff');
  for (let i = 0; i < 7; i++) circ(556 + i * 28, 72, 8, i < found.size ? '#3dff8a' : '#ffffff33');
  pill(806, 26, 108, 46, '#241a4d'); text(`★ ${score}`, 860, 50, 24, '#ffd97a');
  const mm = Math.floor(Math.max(0, timeLeft) / 60), ss = String(Math.floor(Math.max(0, timeLeft) % 60)).padStart(2, '0');
  pill(926, 26, 108, 46, timeLeft < 30 ? '#7a1f1f' : '#241a4d');
  text(`⏱ ${mm}:${ss}`, 980, 50, 24, timeLeft < 30 ? '#ffb3a8' : '#cfe8ef');
  pill(...BTN.hint, hints ? '#2a7a4a' : '#333a55'); text(`💡 Hint ×${hints}`, 1098, 50, 21, '#ffffff');
  pill(...BTN.pause, '#241a4d'); text(mode === 'pause' ? '▶' : '❚❚', 1185, 50, 20, '#fff');
  pill(...BTN.mute, '#241a4d'); text(muted ? '🔇' : '🔊', 1239, 50, 20, '#fff');
  text(combo > 1 ? `Combo ×${combo} — keep the streak alive!` : 'Click a difference in either picture · arrows + Enter work too · H hint · P pause',
    640, 112, 19, combo > 1 ? '#ffd97a' : '#9d97c9');
  text('ORIGINAL', LX + PW / 2, PY + PH + 34, 20, '#b9b3e8');
  text('THE TWIN', RX + PW / 2, PY + PH + 34, 20, '#b9b3e8');
  text(`Best ${best}   ·   Mistakes ${mistakes} (−5s each)`, 640, PY + PH + 72, 18, '#7d77a8', 'center', 'normal');
}
function overlay(title, lines, btn) {
  ctx.fillStyle = '#0b0e24cc'; ctx.fillRect(0, 0, W, H);
  rr(340, 190, 600, 400, 26); ctx.fillStyle = '#1b1740f2'; ctx.fill();
  ctx.strokeStyle = '#f7c948'; ctx.lineWidth = 3; rr(340, 190, 600, 400, 26); ctx.stroke();
  text(title, 640, 262, 44, '#ffe9a8');
  lines.forEach((l, i) => text(l, 640, 330 + i * 38, 23, '#d8d3f5', 'center', 'normal'));
  pill(490, 478, 300, 64, '#e2483d'); text(btn, 640, 511, 27, '#ffffff');
}
function draw(t) {
  ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#141a4d'); bg.addColorStop(1, '#0b0e24');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const shake = t < shakeUntil ? Math.sin(t / 18) * 5 : 0;
  ctx.save(); ctx.translate(shake, 0);
  scene(LX, false); scene(RX, true);
  for (const id of found) { marker(LX, id, t); marker(RX, id, t); }
  if (hintId && t < hintUntil) for (const ox of [LX, RX]) {
    const [x, y, r] = POOL[hintId];
    ctx.strokeStyle = `rgba(255,217,122,${.55 + .45 * Math.sin(t / 120)})`; ctx.lineWidth = 5;
    ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.arc(ox + x, PY + y, r + 12 + Math.sin(t / 160) * 5, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }
  if (wrongMark && t - wrongMark.t < 650) {
    const { x, y } = wrongMark; ctx.strokeStyle = '#ff5a4d'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 15, y - 15); ctx.lineTo(x + 15, y + 15);
    ctx.moveTo(x + 15, y - 15); ctx.lineTo(x - 15, y + 15); ctx.stroke();
  }
  if (cursor.shown && mode === 'play') {
    const ox = cursor.panel ? RX : LX;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.arc(ox + cursor.x, PY + cursor.y, 30, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    circ(ox + cursor.x, PY + cursor.y, 3.5, '#fff');
  }
  particles = particles.filter(p => t - p.t < 750);
  for (const p of particles) { const k = (t - p.t) / 750;
    ctx.globalAlpha = 1 - k; circ(p.x + p.vx * k * 60, p.y + p.vy * k * 60 - k * k * 40, 4 - k * 2, p.c); }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawHUD(t);
  if (mode === 'start') overlay('🏮 The Night Market Twins',
    ['Two pictures of the same lantern-lit lane —', 'but seven details have quietly changed.',
     'Spot them all in three rounds before time runs out.', 'Wrong clicks cost 5 seconds. Only 3 hints total.'],
    '▶  Start spotting');
  if (mode === 'pause') overlay('Paused', ['The lanterns wait for you.'], '▶  Resume');
  if (mode === 'roundclear') overlay(`${LEVELS[level].name.split('·')[0]}clear! 🎉`,
    [`Score ${score} · time bonus banked`, level < 2 ? 'The lane rearranges itself…' : ''], '▶  Next round');
  if (mode === 'win') overlay('🏆 Master of the Market!',
    [`Final score ${score} · best ${best}`, `Mistakes ${mistakes} · hints left ${hints}`,
     'Every twin detail, spotted. The cat approves. 🐈‍⬛'], '↻  Play again');
  if (mode === 'timeup') overlay('⏰ The stalls close…',
    [`${remaining()} difference${remaining() === 1 ? '' : 's'} stayed hidden.`, `Score ${score}`], '↻  Try again');
}

// ---------- game flow ----------
function startRound(lv) {
  level = lv; found = new Set(); timeLeft = 180; combo = 0; hintId = null; wrongMark = null;
  mode = 'play'; say(`${LEVELS[lv].name}. Seven differences to find.`);
}
function startGame() { score = 0; mistakes = 0; hints = 3; startRound(0); }
function burst(x, y) {
  for (let i = 0; i < 22; i++) { const a = rnd() * 6.28, v = .6 + rnd() * 1.6;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .6, t: performance.now(),
      c: ['#3dff8a', '#ffd97a', '#ffffff', '#e87ab0'][i % 4] }); }
}
function mark(px, py) { // px,py in panel coordinates
  const hit = diffs().find(id => !found.has(id) &&
    Math.hypot(px - POOL[id][0], py - POOL[id][1]) <= POOL[id][2] + 8);
  if (hit) {
    found.add(hit); combo++; score += 100 + (combo - 1) * 25; sfx.found();
    burst(LX + POOL[hit][0], PY + POOL[hit][1]); burst(RX + POOL[hit][0], PY + POOL[hit][1]);
    if (hintId === hit) hintId = null;
    say(`Found! ${remaining()} left.`);
    if (remaining() === 0) {
      score += Math.floor(timeLeft) * 2;
      if (level === 2) { mode = 'win'; best = Math.max(best, score);
        localStorage.setItem('night-market-twins-best', best); sfx.win(); say(`You win! Final score ${score}.`); }
      else { mode = 'roundclear'; sfx.win(); }
    }
  } else {
    mistakes++; combo = 0; timeLeft = Math.max(0, timeLeft - 5);
    shakeUntil = performance.now() + 320; sfx.wrong();
    say('Not a difference. Five seconds lost.');
  }
}
function useHint() {
  if (mode !== 'play' || hints <= 0) return;
  const left = diffs().filter(id => !found.has(id));
  if (!left.length) return;
  hints--; hintId = left[Math.floor(rnd() * left.length)];
  hintUntil = performance.now() + 2600; score = Math.max(0, score - 40); sfx.hint();
  say('A lantern glows near a hidden difference.');
}
function toLogical(e) {
  const r = cv.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H];
}
const inRect = (x, y, [rx, ry, rw, rh]) => x >= rx && x <= rx + rw && y >= ry && y <= ry + rh;
cv.addEventListener('pointerdown', e => {
  const [x, y] = toLogical(e); sfx.click();
  if (mode !== 'play') {
    if (inRect(x, y, [490, 478, 300, 64])) {
      if (mode === 'start' || mode === 'win' || mode === 'timeup') startGame();
      else if (mode === 'roundclear') startRound(level + 1);
      else if (mode === 'pause') mode = 'play';
    }
    return;
  }
  if (inRect(x, y, BTN.hint)) return useHint();
  if (inRect(x, y, BTN.pause)) { mode = 'pause'; return; }
  if (inRect(x, y, BTN.mute)) { muted = !muted; return; }
  for (const ox of [LX, RX])
    if (x >= ox && x <= ox + PW && y >= PY && y <= PY + PH) {
      const before = found.size; mark(x - ox, y - PY);
      if (found.size === before) wrongMark = { x, y, t: performance.now() };
      return;
    }
});
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'm') muted = !muted;
  if (k === 'r' && mode !== 'start') startGame();
  if (mode === 'start' && (k === 'enter' || k === ' ')) startGame();
  else if (mode === 'win' || mode === 'timeup') { if (k === 'enter' || k === ' ') startGame(); }
  else if (mode === 'roundclear' && (k === 'enter' || k === ' ')) startRound(level + 1);
  else if (k === 'p' || k === 'escape') { if (mode === 'play') mode = 'pause'; else if (mode === 'pause') mode = 'play'; }
  else if (mode === 'play') {
    const step = e.shiftKey ? 42 : 16;
    if (k.startsWith('arrow')) { cursor.shown = true; e.preventDefault();
      if (k === 'arrowleft') { cursor.x -= step; if (cursor.x < 0) { cursor.panel = 0; cursor.x = Math.max(0, cursor.x + PW); } }
      if (k === 'arrowright') { cursor.x += step; if (cursor.x > PW) { cursor.panel = 1; cursor.x = Math.min(PW, cursor.x - PW); } }
      if (k === 'arrowup') cursor.y = Math.max(0, cursor.y - step);
      if (k === 'arrowdown') cursor.y = Math.min(PH, cursor.y + step);
      cursor.x = Math.max(0, Math.min(PW, cursor.x));
    }
    if (k === 'enter' || k === ' ') { cursor.shown = true; mark(cursor.x, cursor.y); }
    if (k === 'h') useHint();
  }
});
function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
}
addEventListener('resize', resize); resize();
// Screenshot staging: ?shot=start|play|win&seed=1 (deterministic mid-game state)
const shot = q.get('shot');
if (shot === 'play' || shot === 'win') {
  startGame(); score = 425; combo = 3; timeLeft = 124; mistakes = 1;
  ['moon', 'cat', 'sign'].forEach(id => found.add(id));
  if (shot === 'win') { level = 2; found = new Set(diffs()); score = 2450; best = Math.max(best, score); mode = 'win'; }
}
if (q.get('level')) { const lv = Math.min(2, Math.max(0, +q.get('level'))); startGame(); startRound(lv);
  score = 980; timeLeft = 141; diffs().slice(0, 2).forEach(id => found.add(id)); }
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (mode === 'play' && !shot) { timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; mode = 'timeup'; sfx.wrong(); } }
  draw(now); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
