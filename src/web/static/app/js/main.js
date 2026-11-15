// Entry point: views (hash routing, as in the prototype), header buttons, start-up from the address.
import * as analytics from "./analytics.js";
import * as explore from "./explore.js";
import * as sphere from "./sphere.js";
import * as sphereClassic from "./sphere_classic.js";
import "./tour.js";                 // guided tour of Explore (window.__tour, started from Platy)
import { readUrl, S, writeUrl } from "./state.js";
import { $ } from "./util.js";

const V = ["home", "explore", "sphere", "sphere-classic", "analytics", "article", "object"];   // sphere-classic: no menu button

function route() {
  let h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith("object/")) {          // reserved: one page per object, not built yet
    $("obj-t").textContent = "Object at " + h.slice(7).replace(",", ", ");
    h = "object";
  } else if (window.__art && h.startsWith("a-") && window.__art(h)) h = "article";
  else if (!V.includes(h) || h === "article" || h === "object") h = "home";
  V.forEach((v) => { $("v-" + v).hidden = v !== h; });
  // page name for the CSS (header hidden on Home) right away: platy.js sets it again on hashchange, one task
  // later, and a frame painted in between showed the new page under the old header (the logo jumped)
  document.body.dataset.v = h === "object" ? "home" : h;
  [].forEach.call(document.querySelectorAll("nav button"), (b) => b.setAttribute("aria-current", b.dataset.v === h));
  $("back").hidden = h === "home";
  if (h === "sphere") sphere.resize();
  if (h === "sphere-classic") sphereClassic.resize();
  if (h === "explore") explore.fitStage();
  else document.body.classList.remove("fit");
  if (h === "analytics") analytics.render();
  if (h !== "explore" && $("play").textContent !== "▶") explore.toggle();
  writeUrl();
}
function go(v) { location.hash = v; route(); }

function open(ra, dec, fov) {
  go("explore");
  explore.search(ra.toFixed(5) + " " + dec.toFixed(5), { fov, mode: "frames", band: 0, i: 0, ea: 0, eb: -1 });
}
// a challenge target with its own settings, as picking it in the name search does
function openTarget(t) {
  go("explore");
  explore.search(t.q, { det: t.det, fov: t.fov, mode: t.mode, band: 0, i: 0, ea: 0, eb: -1 });
}

explore.init();
sphere.init(open, openTarget);
sphereClassic.init(open);
explore.onField(() => { if (!$("v-analytics").hidden) analytics.render(); });

addEventListener("hashchange", route);
[].forEach.call(document.querySelectorAll("nav button"), (b) => { b.onclick = () => go(b.dataset.v); });
$("logo").onclick = () => go("home");
$("back").onclick = () => go("home");
$("bcont").onclick = () => $("d-cont").showModal();
[].forEach.call(document.querySelectorAll("[data-go]"), (b) => {
  b.onclick = () => {
    const t = b.dataset.go;
    if (t === "random") { go("explore"); explore.randomPatch(); } else if (t === "info") $("d-info").showModal(); else go(t);
  };
});

if (readUrl()) {
  if (!location.hash) location.hash = "explore";
  explore.search(S.q, {});
}
route();
