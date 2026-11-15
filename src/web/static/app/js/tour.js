// Guided tour of Explore, started by a click on Platy there (platy.js calls window.__tour). The page is dimmed,
// the current controls show through rounded cut-outs, and Platy's bubble sits next to them. Steps switch modes and
// open sections to show the result; everything is put back on exit.
import * as explore from "./explore.js";
import { PRESETS } from "./presets.js";
import { S } from "./state.js";
import { $ } from "./util.js";

// s: cut-outs; an array inside is one cut-out around several elements. The first cut-out is the main one (scrolled to).
const STEPS = [
  { t: "Navigation", s: ["nav"], x: "Three main sections. Let’s explore the sky." },
  { t: "Search", s: [".search"], x: "Enter coordinates or a name — you get every SPHEREx photo of that place." },
  { t: "View modes", s: ["#mode"], x: "Four ways to look, pick the one for your task." },
  { t: "Frames", s: ["#stage", "#mode [data-v=frames]"], mode: "frames", x: "Study a single photo in detail." },
  { t: "Blink", s: ["#stage", "#mode [data-v=blink]"], mode: "blink", play: true,
    x: "Two visits, same contrast: moving, appearing or vanishing objects jump out." },
  { t: "Diff", s: ["#stage", "#mode [data-v=diff]"], mode: "diff",
    x: "The difference between images: moving or changing objects show up as bright and dark spots." },
  { t: "Spectrum", s: ["#stage", "#t-spec"], mode: "frames", tool: true, x: "Click a source to see its spectrum." },
  { t: "This point", s: ["#pin"], mode: "frames", pin: true,
    x: "Known stars and objects come from catalogues, so you can tell the known from the unknown." },
  { t: "Field size", s: [["label[for=fov]", "#fov"]], mode: "frames", x: "Choose how large an area to look at." },
  { t: "Contrast", s: [["#stretch", "#stretch-l"]], mode: "frames", x: "From revealing faint stars to detailing bright ones." },
  { t: "Detector and colour band", s: [["label[for=det]", "#det", "#bandbox"]], mode: "frames",
    x: "Find a frame by detector and wavelength in a second." },
  { t: "Advanced settings", s: ["#adv"], mode: "stacks", adv: true,
    x: "For experienced users: colour band, same contrast, background (sky median or NASA zodiacal-light model), "
      + "stacking (minmax, sigma, mean), stacking window (one visit, one day or custom dates), comparing two methods." },
  { t: "Analytics", s: ["#v-analytics .panel"], view: "analytics", x: "Area analytics: an overview of everything in this field." },
];
const PAD = 8, R = 14, GAP = 16;
let T = null;           // the running tour

const reduced = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
const narrow = () => innerWidth < 900;
const viewOf = () => location.hash.slice(1) || "home";
function until(cond, ms) {
  return new Promise((ok) => {
    const t0 = Date.now();
    (function poll() { if (cond() || Date.now() - t0 > ms) ok(cond()); else setTimeout(poll, 100); })();
  });
}

// ---------- page state ----------
function snapshot() {
  const side = document.querySelector(".side");
  return { mode: S.mode, tool: S.tool === "spectrum", play: !!explore.field().play, pin: explore.field().pin,
    adv: $("adv").open, view: $("viewfold").getAttribute("aria-expanded") === "true", hash: viewOf(),
    x: scrollX, y: scrollY, side: side ? side.scrollTop : 0 };
}
function setPlay(on) { if (!!explore.field().play !== on) explore.toggle(); }
function setView(open) { if (($("viewfold").getAttribute("aria-expanded") === "true") !== open) $("viewfold").click(); }
function goto(v) { if (viewOf() !== v) location.hash = v; }

async function apply(st, seq) {
  const D = explore.field();
  goto(st.view || "explore");
  if (st.view) return;
  setView(true);
  $("adv").open = st.adv ? true : T.saved.adv;
  if (st.mode && (st.mode === "blink" || st.mode === "diff")) await until(() => D.epochs.length >= 2, 15000);
  else if (st.mode || st.pin) await until(() => D.info, 15000);
  if (seq !== T.seq) return;
  if (st.mode && S.mode !== st.mode && (D.epochs.length >= 2 || !["blink", "diff"].includes(st.mode))) explore.setMode(st.mode);
  setPlay(!!st.play || (T.saved.play && !st.mode));
  explore.setTool(!!st.tool || T.saved.tool);
  if (st.pin && D.info && !T.pinned) { explore.pinSky(D.info.ra, D.info.dec); T.pinned = true; }
}

function restore() {
  const s = T.saved;
  goto(s.hash);
  setPlay(false);
  if (S.mode !== s.mode) explore.setMode(s.mode);
  setPlay(s.play);
  explore.setTool(s.tool);
  if (T.pinned) explore.setPin(s.pin);
  $("adv").open = s.adv;
  setView(s.view);
  requestAnimationFrame(() => {
    scrollTo(s.x, s.y);
    const side = document.querySelector(".side");
    if (side) side.scrollTop = s.side;
  });
}

// ---------- geometry ----------
function rectOf(sel) {
  const els = [].concat(sel).map((q) => document.querySelector(q)).filter((e) => e && e.getClientRects().length);
  if (!els.length) return null;
  const rs = els.map((e) => e.getBoundingClientRect());
  const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top));
  const r = Math.max(...rs.map((q) => q.right)), b = Math.max(...rs.map((q) => q.bottom));
  return { x: l - PAD, y: t - PAD, w: r - l + 2 * PAD, h: b - t + 2 * PAD };
}
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

// Bubble next to the cut-outs: inside the screen, over none of them if possible (else over as little as possible).
function place(holes, bw, bh) {
  const vw = innerWidth, vh = innerHeight, m = 8, c = [];
  const fit = (x, y) => ({ x: Math.max(m, Math.min(x, vw - bw - m)), y: Math.max(m, Math.min(y, vh - bh - m)), w: bw, h: bh });
  holes.forEach((h) => {
    c.push(fit(h.x + h.w + GAP, h.y), fit(h.x - bw - GAP, h.y), fit(h.x, h.y + h.h + GAP), fit(h.x, h.y - bh - GAP),
      fit(h.x + h.w - bw, h.y + h.h + GAP), fit(h.x + h.w - bw, h.y - bh - GAP));
  });
  c.push(fit(vw - bw - m, vh - bh - m), fit(m, vh - bh - m), fit(vw - bw - m, m), fit(m, m));
  let best = c[0], bo = Infinity;
  c.forEach((p) => {
    const o = holes.reduce((s, h) => s + overlap(p, h), 0);
    if (o < bo - 1) { bo = o; best = p; }
  });
  return best;
}

// ---------- drawing ----------
const NS = "http://www.w3.org/2000/svg";
function build() {
  const el = document.createElement("div");
  el.className = "tour"; el.id = "tour";
  el.innerHTML = `<svg class="tour-dim" aria-hidden="true"><defs><mask id="tour-m"><rect width="100%" height="100%" fill="#fff"/><g id="tour-holes"></g></mask></defs>
    <rect width="100%" height="100%" class="tour-shade" mask="url(#tour-m)"/><g id="tour-rings"></g></svg>
    <div class="tour-bub" id="tour-bub" role="dialog" aria-modal="true" aria-labelledby="tour-t">
      <svg class="tour-av" viewBox="0 0 120 120" shape-rendering="crispEdges" aria-hidden="true">${$("mbtn").firstElementChild.innerHTML}</svg>
      <div class="tour-body"><h3 id="tour-t"></h3><p id="tour-x"></p>
        <div class="tour-act"><span class="tour-n mono" id="tour-n"></span><button class="ghost" id="tour-skip" type="button">Skip</button>
          <button class="ghost" id="tour-back" type="button">Back</button><button class="cta" id="tour-next" type="button">Next</button></div></div></div>`;
  document.body.appendChild(el);
  $("tour-skip").onclick = stop;
  $("tour-back").onclick = () => go(T.i - 1);
  $("tour-next").onclick = () => (T.i < STEPS.length - 1 ? go(T.i + 1) : stop());
  return el;
}

function draw() {
  if (!T) return;
  const st = STEPS[T.i], bub = $("tour-bub");
  let want = st.s.map(rectOf).filter(Boolean), p = place(want, bub.offsetWidth, bub.offsetHeight);
  if (want.some((h) => overlap(p, h) > 0)) {
    // a cut-out taller than the free screen (a phone): bubble at the bottom, the cut-outs end above it
    p = { x: Math.max(8, (innerWidth - bub.offsetWidth) / 2), y: innerHeight - bub.offsetHeight - 8 };
    want = want.map((h) => ({ ...h, h: Math.max(0, Math.min(h.y + h.h, p.y - GAP) - h.y) }));
  }
  const holes = $("tour-holes"), rings = $("tour-rings"), k = reduced() || T.cur.length !== want.length ? 1 : 0.25;
  if (T.cur.length !== want.length) T.cur = want.map((w) => ({ ...(T.cur[0] || w) }));
  T.cur.forEach((c, j) => { ["x", "y", "w", "h"].forEach((p) => { c[p] += (want[j][p] - c[p]) * k; }); });
  while (holes.children.length > T.cur.length) { holes.lastChild.remove(); rings.lastChild.remove(); }
  while (holes.children.length < T.cur.length) {
    const a = document.createElementNS(NS, "rect"), b = document.createElementNS(NS, "rect");
    a.setAttribute("fill", "#000"); a.setAttribute("rx", R); b.setAttribute("rx", R); b.setAttribute("class", "tour-ring");
    holes.appendChild(a); rings.appendChild(b);
  }
  T.cur.forEach((c, j) => [holes.children[j], rings.children[j]].forEach((e) => {
    e.setAttribute("x", c.x); e.setAttribute("y", c.y); e.setAttribute("width", Math.max(0, c.w)); e.setAttribute("height", Math.max(0, c.h));
  }));
  if (Math.abs(p.x - T.bx) > 0.5 || Math.abs(p.y - T.by) > 0.5) {
    T.bx = p.x; T.by = p.y; bub.style.transform = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px)`;
  }
  T.raf = requestAnimationFrame(draw);
}

// main cut-out into view; on a phone also leave room for the bubble under or over it
function reveal(st) {
  const el = document.querySelector([].concat(st.s[0])[0]);
  if (!el) return;
  el.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" });
  if (!narrow()) return;
  setTimeout(() => {
    if (!T) return;
    const r = rectOf(st.s[0]), bh = $("tour-bub").offsetHeight;
    if (!r) return;
    const top = r.h + bh + GAP <= innerHeight - 16 ? (innerHeight - r.h - bh - GAP) / 2 : 8;
    scrollBy({ top: r.y - top, behavior: reduced() ? "auto" : "smooth" });
  }, reduced() ? 0 : 350);
}

async function go(i) {
  if (!T || i < 0 || i >= STEPS.length) return;
  const st = STEPS[i], seq = ++T.seq;
  T.i = i;
  const bub = $("tour-bub");
  bub.classList.add("swap");
  $("tour-t").textContent = st.t;
  $("tour-x").textContent = st.x;
  $("tour-n").textContent = `${i + 1} / ${STEPS.length}`;
  $("tour-back").disabled = i === 0;
  $("tour-next").textContent = i === STEPS.length - 1 ? "Done" : "Next";
  setTimeout(() => bub.classList.remove("swap"), 30);
  $("tour-next").focus({ preventScroll: true });
  await apply(st, seq);
  if (seq === T.seq) setTimeout(() => { if (T && seq === T.seq) reveal(st); }, 60);
  document.body.dataset.tourStep = String(i + 1);      // for the checks
}

function onKey(e) {
  if (!T) return;
  const k = e.key, onBtn = document.activeElement && document.activeElement.closest && document.activeElement.closest(".tour-act");
  if ((k === "Enter" || k === " ") && onBtn) { e.stopImmediatePropagation(); return; }    // the focused button's own click
  if (k === "Escape") stop();
  else if (k === "ArrowRight" || k === "Enter") (T.i < STEPS.length - 1 ? go(T.i + 1) : stop());
  else if (k === "ArrowLeft") go(T.i - 1);
  else if (k !== " ") return;              // Space: not the page's play / pause while touring; Tab works as usual
  e.preventDefault(); e.stopImmediatePropagation();
}

export function start() {
  if (T) return;
  const saved = snapshot();
  T = { i: 0, seq: 0, cur: [], bx: -1, by: -1, saved, pinned: false, el: build(), raf: 0 };
  document.body.classList.add("touring");
  addEventListener("keydown", onKey, true);
  if (!S.q) {                // an empty field: open Barnard's Star, as the name search does
    const t = PRESETS[0];
    explore.search(t.q, { det: t.det, fov: t.fov, mode: "frames", band: 0, i: 0, ea: 0, eb: -1 });
    T.saved.mode = "frames";
  }
  draw();
  go(0);
}

export function stop() {
  if (!T) return;
  cancelAnimationFrame(T.raf);
  removeEventListener("keydown", onKey, true);
  restore();
  T.el.remove();
  document.body.classList.remove("touring");
  delete document.body.dataset.tourStep;
  T = null;
}

window.__tour = start;
