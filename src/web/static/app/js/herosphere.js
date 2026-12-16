// Home hero: rotating sky sphere with an "infrared lens" (design: demo/main_page_designs/hero-infrared-sphere.html).
// Illustration only: the Milky Way direction is real, the stars, dust and cold objects are seeded random.

const TAU = Math.PI * 2, D2R = Math.PI / 180;
const FONT = '12px "IBM Plex Mono", ui-monospace, monospace';
const TEXT = {
  en: { infrared: "Infrared", behind: (n) => `Infrared · +${n} stars behind dust`, dwarf: "brown dwarf" },
  de: { infrared: "Infrarot", behind: (n) => `Infrarot · +${n} Sterne hinter Staub`, dwarf: "Brauner Zwerg" },
};

/* ---- geometry ---- */
function radec(ra, dec) { const r = ra * D2R, d = dec * D2R; return [Math.cos(d) * Math.cos(r), Math.sin(d), Math.cos(d) * Math.sin(r)]; }
function rot(v, yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x = v[0] * cy + v[2] * sy, z = -v[0] * sy + v[2] * cy, y = v[1];
  return [x, y * cp - z * sp, y * sp + z * cp];
}
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function project(S, v, yaw, pitch) { const p = rot(v, yaw, pitch); return { x: S.cx + S.R * p[0], y: S.cy - S.R * p[1], z: p[2] }; }

/* ---- generated sky ---- */
const NGP = radec(192.86, 27.13);          // north galactic pole
function seeded(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const gauss = (rnd) => (rnd() + rnd() + rnd() - 1.5) / 1.5;
function makeStars(n, seed) {
  const rnd = seeded(seed), out = [];
  for (let i = 0; i < n; i++) { const ra = rnd() * 360, dec = Math.asin(2 * rnd() - 1) / D2R; out.push({ v: radec(ra, dec), b: Math.pow(rnd(), 3) }); }
  return out;
}
function nearPlane(rnd, spread) {         // a point near the galactic plane
  const u = norm3([rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]), d = dot3(u, NGP);
  const q = norm3([u[0] - d * NGP[0], u[1] - d * NGP[1], u[2] - d * NGP[2]]), o = gauss(rnd) * spread;
  return norm3([q[0] + NGP[0] * o, q[1] + NGP[1] * o, q[2] + NGP[2] * o]);
}
function makeIRSky(seed) {
  const rnd = seeded(seed), dust = [], plane = [], glow = [], cool = [];
  for (let i = 0; i < 44; i++) dust.push({ v: nearPlane(rnd, 0.06), a: (5 + rnd() * 10) * D2R });
  for (let j = 0; j < 1500; j++) {
    const v = nearPlane(rnd, 0.14);
    const hidden = dust.some((d) => Math.acos(Math.max(-1, Math.min(1, dot3(v, d.v)))) < d.a * 0.95);
    plane.push({ v, b: Math.pow(rnd(), 2.5), hidden: hidden || rnd() < 0.4 });
  }
  for (let k = 0; k < 90; k++) glow.push({ v: nearPlane(rnd, 0.07), a: (7 + rnd() * 8) * D2R });
  for (let m = 0; m < 26; m++) cool.push({ v: radec(rnd() * 360, Math.asin(2 * rnd() - 1) / D2R), b: 0.5 + rnd() * 0.5 });
  return { dust, plane, glow, cool };
}
const GRID = (() => {
  const lines = [];
  for (let ra = 0; ra < 360; ra += 30) { const l = []; for (let d = -90; d <= 90; d += 6) l.push(radec(ra, d)); lines.push(l); }
  for (let dec = -60; dec <= 60; dec += 30) { const p = []; for (let r = 0; r <= 360; r += 6) p.push(radec(r, dec)); lines.push(p); }
  return lines;
})();

/* ---- drawing ---- */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function chipW(ctx, text) { ctx.font = FONT; return ctx.measureText(text).width + 20; }
function chip(ctx, left, y, text, warm) {
  const w = chipW(ctx, text), h = 28;
  ctx.fillStyle = warm ? "rgba(24, 12, 20, 0.92)" : "rgba(10, 18, 40, 0.94)";
  ctx.strokeStyle = warm ? "#ff9a6b" : "#2a3a63"; ctx.lineWidth = 1;
  roundRect(ctx, left, y - h / 2, w, h, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = warm ? "#ffe2d2" : "#e6ebf5"; ctx.textBaseline = "middle"; ctx.fillText(text, left + 10, y + 1);
}
function blob(ctx, S, v, a, yaw, pitch, rgb, alpha, lens) {
  if (alpha <= 0.002) return;
  const p = rot(v, yaw, pitch); if (p[2] <= 0.02) return;
  const x = S.cx + S.R * p[0], y = S.cy - S.R * p[1], r = S.R * Math.sin(a);
  if (lens && Math.hypot(x - lens.x, y - lens.y) > lens.r + r) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(y - S.cy, x - S.cx)); ctx.scale(Math.max(p[2], 0.15), 1);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.restore();
}
function lerpHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  return "rgb(" + [16, 8, 0].map((s) => { const x = (pa >> s) & 255, y = (pb >> s) & 255; return Math.round(x + (y - x) * t); }).join(",") + ")";
}
// t = 0: visible light, t = 1: infrared; lens {x, y, r}: skip what falls outside it (the pass is clipped to it anyway)
function drawScene(ctx, S, yaw, pitch, stars, sky, t, lens) {
  const out = lens ? (x, y, m) => Math.hypot(x - lens.x, y - lens.y) > lens.r + m : () => false;
  const { cx, cy, R } = S;
  const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.05, cx, cy, R);
  g.addColorStop(0, lerpHex("#16244f", "#2b1c40", t)); g.addColorStop(1, lerpHex("#060c1e", "#0d0716", t));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
  sky.glow.forEach((o) => { blob(ctx, S, o.v, o.a, yaw, pitch, "190,205,255", 0.08 * (1 - t), lens); blob(ctx, S, o.v, o.a, yaw, pitch, "255,186,150", 0.09 * t, lens); });
  sky.dust.forEach((d) => { blob(ctx, S, d.v, d.a, yaw, pitch, "3,5,12", 0.9 * (1 - t), lens); blob(ctx, S, d.v, d.a * 0.8, yaw, pitch, "255,120,80", 0.1 * t, lens); });
  ctx.restore();
  const front = new Path2D();
  GRID.forEach((line) => {
    for (let i = 1; i < line.length; i++) {
      const a = rot(line[i - 1], yaw, pitch), b = rot(line[i], yaw, pitch);
      if (a[2] + b[2] <= 0 || out(cx + R * a[0], cy - R * a[1], 30)) continue;
      front.moveTo(cx + R * a[0], cy - R * a[1]); front.lineTo(cx + R * b[0], cy - R * b[1]);
    }
  });
  ctx.lineWidth = 1; ctx.strokeStyle = "rgba(76, 107, 181, 0.35)"; ctx.stroke(front);
  const star = (v, size, alpha, color) => {
    const p = rot(v, yaw, pitch); if (p[2] <= 0 || alpha <= 0.01 || out(cx + R * p[0], cy - R * p[1], 3)) return;
    ctx.globalAlpha = Math.min(1, alpha * (0.3 + 0.7 * p[2])); ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(cx + R * p[0], cy - R * p[1], size, 0, TAU); ctx.fill();
  };
  stars.forEach((s) => star(s.v, 0.6 + 1.6 * s.b, 0.35 + 0.65 * s.b, "#dfe6ff"));
  sky.plane.forEach((s) => {
    if (s.hidden) star(s.v, 0.5 + 1.2 * s.b, (0.45 + 0.55 * s.b) * t, "#ffd2b8");
    else star(s.v, 0.5 + 1.1 * s.b, 0.4 + 0.6 * s.b, "#e8ecff");
  });
  sky.cool.forEach((c) => {
    const p = rot(c.v, yaw, pitch); if (p[2] <= 0 || t <= 0.01) return;
    const x = cx + R * p[0], y = cy - R * p[1];
    if (out(x, y, 10)) return;
    ctx.globalAlpha = 0.3 * t * p[2]; ctx.fillStyle = "#ff8a5c"; ctx.beginPath(); ctx.arc(x, y, 10, 0, TAU); ctx.fill();
    ctx.globalAlpha = t * (0.5 + 0.5 * p[2]); ctx.beginPath(); ctx.arc(x, y, 2.6 * c.b + 1, 0, TAU); ctx.fill();
  });
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "#4c6bb5"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
}

/* ---- the lens sphere ---- */
export function init() {
  const el = document.getElementById("ir-sphere");
  if (!el) return;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stars = makeStars(260, 7), sky = makeIRSky(5);
  const e1 = norm3(cross3(NGP, [0, 1, 0])), e2 = cross3(NGP, e1);
  let S = null, ctx = null, yaw = 0.4, pitch = 0.35, t = 0, lx = null, ly = null, visible = false, raf = 0;

  function resize() {
    const w = el.clientWidth;
    if (!w) return;                         // hidden on narrow screens
    const dpr = devicePixelRatio || 1;
    el.width = w * dpr; el.height = w * dpr;
    ctx = el.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    S = { w, h: w, cx: w / 2, cy: w / 2 + 6, R: w * 0.4 };
    if (lx === null) { lx = S.cx; ly = S.cy; }
    if (!raf) frame();                      // redraw at once, even when paused
  }
  const lang = () => (document.documentElement.lang === "de" ? "de" : "en");

  function frame() {
    if (!S) return;
    const L = TEXT[lang()], LR = S.R * 0.49;
    if (!reduceMotion) yaw += 0.0024;
    // the lens glides along the front part of the Milky Way, where the difference is biggest; it ignores the mouse
    const a = rot(e1, yaw, pitch), b = rot(e2, yaw, pitch);
    const s = Math.atan2(b[2], a[2]) + (reduceMotion ? 0 : 0.75 * Math.sin(t * 0.006)), c = Math.cos(s), n = Math.sin(s);
    const tx = S.cx + S.R * 0.92 * (a[0] * c + b[0] * n), ty = S.cy - S.R * 0.92 * (a[1] * c + b[1] * n);
    lx += (tx - lx) * 0.2256; ly += (ty - ly) * 0.2256;      // 0.12 per step, two steps

    ctx.clearRect(0, 0, S.w, S.h);
    drawScene(ctx, S, yaw, pitch, stars, sky, 0);
    ctx.save(); ctx.beginPath(); ctx.arc(lx, ly, LR, 0, TAU); ctx.clip();
    drawScene(ctx, S, yaw, pitch, stars, sky, 1, { x: lx, y: ly, r: LR });
    ctx.restore();

    let count = 0, best = null, bd = 1e9;
    sky.plane.forEach((st) => { if (!st.hidden) return; const p = project(S, st.v, yaw, pitch); if (p.z > 0 && Math.hypot(p.x - lx, p.y - ly) < LR) count++; });
    sky.cool.forEach((o) => { const p = project(S, o.v, yaw, pitch); if (p.z <= 0.15) return; const d = Math.hypot(p.x - lx, p.y - ly); if (d < LR - 14 && d < bd) { bd = d; best = p; } });

    ctx.strokeStyle = "rgba(255, 154, 107, 0.22)"; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(lx, ly, LR + 5, 0, TAU); ctx.stroke();
    ctx.strokeStyle = "#ff9a6b"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(lx, ly, LR, 0, TAU); ctx.stroke();
    if (best) {
      const right = best.x < S.w - 150, ex = best.x + (right ? 22 : -22), ey = best.y + 22;
      ctx.strokeStyle = "rgba(255, 154, 107, 0.9)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(best.x, best.y, 12, 0, TAU);
      ctx.moveTo(best.x + (right ? 9 : -9), best.y + 9); ctx.lineTo(ex, ey); ctx.stroke();
      chip(ctx, right ? ex : ex - chipW(ctx, L.dwarf), ey + 12, L.dwarf, true);
    }
    const label = count >= 10 ? L.behind(Math.round(count / 10) * 10) : L.infrared;
    const w = chipW(ctx, label), x = Math.max(8 + w / 2, Math.min(S.w - 8 - w / 2, lx)), y = Math.max(18, ly - LR - 8);
    chip(ctx, x - w / 2, y, label, true);
  }

  // 30 fps (every second animation frame); draws only while on screen and the tab is visible, the loop stops otherwise
  let tick = 0;
  function loop() { raf = 0; if (!visible || document.hidden) return; if (++tick % 2) { t += 2; frame(); } if (reduceMotion && t > 120) return; raf = requestAnimationFrame(loop); }   // reduced motion: stop once the lens has settled
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop); };

  document.addEventListener("visibilitychange", wake);
  new ResizeObserver(resize).observe(el);
  new IntersectionObserver((en) => { visible = en[0].isIntersecting; wake(); }).observe(el);
  resize();
}
