// Guided tour of the site, started from Platy (platy.js calls window.__tour): one step on Home, then Explore,
// Analytics and a last word from Platy. The page is dimmed, the current controls show through rounded cut-outs, and Platy's bubble sits next to
// them. Steps switch modes and open sections to show the result; everything is put back on exit.
import * as explore from "./explore.js";
import { PRESETS } from "./presets.js";
import { S } from "./state.js";
import { $ } from "./util.js";

// s: cut-outs; an array inside is one cut-out around several elements. The first cut-out is the main one (scrolled to).
// click: a click inside a cut-out goes on; then: after a pause the tour does the action itself and shows its cut-outs.
const STEPS = [
  { t: "Start here", s: ["#v-home [data-go=explore]", "nav [data-v=explore]"], view: "home", click: true,
    x: "Click Explore to start." },
  { t: "Search", s: [[".search .qbox", "#go", ".search [data-go=random]"]],
    x: "Enter coordinates or a name — you get every SPHEREx photo of that place — or use Random patch." },
  { t: "Sky sphere", s: ["nav [data-v=sphere]"],
    x: "A map of the sky with real stars and constellations. From there you can open any place in Explore." },
  { t: "View modes", s: ["#mode"], x: "Now let’s see how the four views differ." },
  { t: "Frames", s: ["#stage", "#mode [data-v=frames]"], mode: "frames",
    x: "Every single photo of this place, one by one — step through them to study an object in detail." },
  { t: "Stacks", s: ["#stage", "#mode [data-v=stacks]"], mode: "stacks",
    x: "All photos of one visit added together — fainter objects become visible." },
  { t: "Blink", s: ["#stage", "#mode [data-v=blink]"], mode: "blink", play: true,
    x: "Two visits, same contrast: moving, appearing or vanishing objects jump out." },
  { t: "Diff", s: ["#stage", "#mode [data-v=diff]"], mode: "diff",
    x: "The difference between images: moving or changing objects show up as bright and dark spots." },
  { t: "Spectrum", s: ["#t-spec"], mode: "frames", then: { s: ["#stage", "#t-spec"], tool: true },
    x: "Press Spectrum, then click an object in the image to get its spectrum." },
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
  { t: "Any time", s: ["#mbtn"], view: "analytics", x: "Want to take the tour again? Just click me anytime." },
];
const TOOLS = ["explore", "sphere", "sphere-classic", "analytics"];     // from these pages the tour skips the Home step
const THEN_MS = 1300;
const PAD = 8, R = 14, GAP = 16;
const STILL = 10;       // frames without movement of the cut-outs before the bubble takes its place for the step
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
  return { q: S.q, mode: S.mode, tool: S.tool === "spectrum", play: !!explore.field().play, pin: explore.field().pin,
    adv: $("adv").open, view: $("viewfold").getAttribute("aria-expanded") === "true", hash: location.hash,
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
  explore.setTool(!!st.tool || (T.then && !!st.then?.tool) || T.saved.tool);
  if (st.pin && D.info && !T.pinned) { explore.pinSky(D.info.ra, D.info.dec); T.pinned = true; }
}

function restore() {
  const s = T.saved;
  if (location.hash !== s.hash) location.hash = s.hash;
  setPlay(false);
  if (!s.q) explore.clear();            // the tour opened Barnard's Star itself: back to no field
  else {
    if (S.mode !== s.mode) explore.setMode(s.mode);
    setPlay(s.play);
    if (T.pinned) explore.setPin(s.pin);
  }
  explore.setTool(s.tool);
  $("adv").open = s.adv;
  setView(s.view);
  // scroll back once the page of the saved address is shown (hashchange routing runs first)
  setTimeout(() => requestAnimationFrame(() => {
    scrollTo(s.x, s.y);
    const side = document.querySelector(".side");
    if (side) side.scrollTop = s.side;
  }), 50);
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

// Bubble place for the whole step: next to the cut-outs of both phases, so it does not move when the second
// phase starts; if no place is free (a cut-out taller than the free screen, a phone), at the bottom.
function spot(st, bw, bh) {
  const all = st.s.concat(st.then ? st.then.s : []).map(rectOf).filter(Boolean);
  const p = place(all, bw, bh);
  return all.some((h) => overlap(p, h) > 0) ? { x: Math.max(8, (innerWidth - bw) / 2), y: innerHeight - bh - 8, w: bw, h: bh } : p;
}

// cut-outs under the fixed bubble end above it (or start below it)
function clip(want, p) {
  return want.map((h) => {
    if (overlap(p, h) <= 0) return h;
    if (p.y > h.y) return { ...h, h: Math.max(0, Math.min(h.y + h.h, p.y - GAP) - h.y) };
    const y = Math.min(h.y + h.h, p.y + p.h + GAP);
    return { ...h, y, h: h.y + h.h - y };
  });
}

function draw() {
  if (!T) return;
  const st = STEPS[T.i], bub = $("tour-bub");
  let want = (T.then ? st.then.s : st.s).map(rectOf).filter(Boolean);
  // the bubble takes its place once the cut-outs stand still after scrolling, then stays there for the step
  const sig = want.map((h) => [h.x, h.y, h.w, h.h].map(Math.round).join()).join("|");
  T.still = sig === T.sig ? T.still + 1 : 0; T.sig = sig;
  if (!T.p && T.armed && (T.still >= STILL || performance.now() - T.armed > 1500)) {
    T.p = spot(st, bub.offsetWidth, bub.offsetHeight);
    bub.style.transform = `translate(${Math.round(T.p.x)}px,${Math.round(T.p.y)}px)`;
    if (bub.classList.contains("wait")) { void bub.offsetWidth; bub.classList.remove("wait"); }    // appears in place, no slide
  }
  if (T.p) want = clip(want, { ...T.p, w: bub.offsetWidth, h: bub.offsetHeight });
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
  T.raf = requestAnimationFrame(draw);
}

// main cut-out into view; on a phone also leave room for the bubble under or over it
function reveal(st) {
  const main = (T.then ? st.then.s : st.s)[0], el = document.querySelector([].concat(main)[0]);
  if (!el) return;
  el.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" });
  if (!narrow()) return;
  setTimeout(() => {
    if (!T) return;
    const r = rectOf(main), bh = $("tour-bub").offsetHeight;
    if (!r) return;
    const top = r.h + bh + GAP <= innerHeight - 16 ? (innerHeight - r.h - bh - GAP) / 2 : 8;
    scrollBy({ top: r.y - top, behavior: reduced() ? "auto" : "smooth" });
  }, reduced() ? 0 : 350);
}

async function go(i) {
  if (!T || i < 0 || i >= STEPS.length) return;
  const st = STEPS[i], seq = ++T.seq;
  T.i = i; T.then = false; T.p = null; T.armed = 0;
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
  if (seq === T.seq) {
    setTimeout(() => {
      if (!T || seq !== T.seq) return;
      reveal(st);
      // the phone scroll of reveal() starts after 350 ms
      setTimeout(() => { if (T && seq === T.seq) T.armed = performance.now(); }, reduced() ? 0 : narrow() ? 420 : 80);
    }, 60);
  }
  if (st.then && seq === T.seq) {
    setTimeout(() => {
      if (!T || seq !== T.seq) return;
      T.then = true;
      if (st.then.tool) explore.setTool(true);
      reveal(st);
    }, reduced() ? 300 : THEN_MS);
  }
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

// a new screen size: a new place for the bubble
function onResize() { if (T) { T.p = null; T.armed = performance.now(); } }

// on a step with click: a click inside one of its cut-outs = Next
function onClick(e) {
  if (!T) return;                // Done / Skip has just closed the tour
  const st = STEPS[T.i];
  if (!st.click || e.target.closest(".tour-bub")) return;
  if (T.cur.some((h) => e.clientX >= h.x && e.clientX <= h.x + h.w && e.clientY >= h.y && e.clientY <= h.y + h.h)) go(T.i + 1);
}

// Home and articles: from the first step; Explore, Sky sphere and Analytics: straight to the tool steps.
export function start() {
  if (T) return;
  const saved = snapshot(), first = TOOLS.includes(viewOf()) ? 1 : 0;
  T = { i: 0, seq: 0, then: false, cur: [], p: null, armed: 0, still: 0, sig: "", saved, pinned: false, el: build(), raf: 0 };
  $("tour-bub").classList.add("wait");          // hidden until its first place is known
  document.body.classList.add("touring");
  addEventListener("keydown", onKey, true);
  addEventListener("resize", onResize);
  if (!S.q) {                // an empty field: open Barnard's Star, as the name search does
    const t = PRESETS[0];
    explore.search(t.q, { det: t.det, fov: t.fov, mode: "frames", band: 0, i: 0, ea: 0, eb: -1 });
    T.saved.mode = "frames";
  }
  T.el.addEventListener("click", onClick);
  draw();
  go(first);
}

export function stop() {
  if (!T) return;
  cancelAnimationFrame(T.raf);
  removeEventListener("keydown", onKey, true);
  removeEventListener("resize", onResize);
  restore();
  T.el.remove();
  document.body.classList.remove("touring");
  delete document.body.dataset.tourStep;
  T = null;
}

window.__tour = start;
