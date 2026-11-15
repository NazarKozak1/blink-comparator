// Analytics view: only numbers we really have (frame index, visits, colours, known objects from SIMBAD and Gaia).
// The rest is marked Coming soon.
import * as CAT from "./catalog.js";
import { field, pinSky } from "./explore.js";
import { S } from "./state.js";
import { $, DET, dms, hms, month } from "./util.js";

// object type -> colour group (CSS .tg-*): the first match wins
const GROUPS = [["gaia", /^Gaia source/], ["gas", /nebula|cloud|gas|region|interstellar|remnant|ionised|Herbig-Haro|maser/i],
  ["young", /young|T Tauri|Herbig/i], ["var", /variable|Cepheid|pulsat|Mira/i], ["gal", /galax|quasar|Seyfert/i],
  ["star", /star|dwarf|giant|pulsar/i], ["src", /source/i]];
export const typeClass = (t) => { const g = GROUPS.find((x) => x[1].test(t)); return "tg" + (g ? " tg-" + g[0] : ""); };
const EPOCH_C = ["var(--a2)", "#A994FF", "var(--ok)", "var(--warm)", "var(--hot)", "var(--cold)"];
const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");

export function render() {
  const D = field();
  if (!D.info) {
    $("an-t").textContent = "Area analytics";
    $("an-s").textContent = "";
    $("ov-h").innerHTML = "Open a field in Explore first: type a target name or coordinates, or spin the Sky sphere.";
    $("ov").innerHTML = "";
    $("an-stats").innerHTML = "";
    $("cov").innerHTML = "";
    ["an-types", "an-known", "an-list"].forEach((id) => { $(id).innerHTML = "<p class='note'>Open a field in Explore first.</p>"; });
    return;
  }
  const info = D.info, all = D.all, det = DET[S.det - 1];
  const lam = all.map((f) => f.lambda_um).filter(Boolean);
  const bands = new Set(all.map((f) => f.band).filter(Boolean));
  const first = all.length ? all[0].date_obs : null, last = all.length ? all[all.length - 1].date_obs : null;
  const centre = hms(info.ra) + " " + dms(info.dec);
  $("an-t").textContent = "Area analytics";
  $("an-s").textContent = "RA " + hms(info.ra) + "  Dec " + dms(info.dec) + " · field " + S.fov + "′ · camera " + det[0];
  $("ov-h").textContent = all.length
    ? "In this " + S.fov + "′ patch SPHEREx took " + all.length + " photos with camera " + det[0] + " during "
      + D.epochs.length + " visit" + (D.epochs.length === 1 ? "" : "s") + ", from " + month(first) + " to " + month(last) + "."
    : "SPHEREx has no photos of this patch with camera " + det[0] + " yet.";
  const months = first ? Math.round((Date.parse(last) - Date.parse(first)) / 2.63e9) : 0;
  $("an-stats").innerHTML = stat("c-ph", all.length, "photos") + stat("c-vi", D.epochs.length, D.epochs.length === 1 ? "visit" : "visits")
    + stat("c-kn", "…", "known objects", "st-kn")
    + (first ? "<div class='stat c-ts'><b class='sm'>" + month(first) + " – " + month(last) + "</b><span>time span · " + plural(months, "month") + "</span></div>" : "");
  const kv = [
    ["Centre", centre],
    ["Area size", S.fov + "′ × " + S.fov + "′ (≈ " + (S.fov / 30).toFixed(2) + " Moon widths)"],
    ["Camera", det[0] + " · " + det[1] + "–" + det[2] + " µm"],
    ["Colours seen", lam.length ? Math.min(...lam).toFixed(2) + "–" + Math.max(...lam).toFixed(2) + " µm" : "—"],
    ["Colour bands with photos", bands.size + " of 17"],
    ["Cropped photos hidden", S.crop ? "none (shown)" : String(info.hidden_cropped)],
  ];
  $("ov").innerHTML = kv.map((x) => "<div><span>" + x[0] + "</span><b>" + x[1] + "</b></div>").join("");
  $("cov").innerHTML = epochs(D.epochs);
  objects(D);
}

const stat = (c, v, label, id) => "<div class='stat " + c + "'><b" + (id ? " id='" + id + "'" : "") + ">" + v + "</b><span>" + label + "</span></div>";

// visits on a time scale (coloured blocks, year marks) and as a list with frame-count bars
function epochs(E) {
  if (!E.length) return "<p class='note'>No visits.</p>";
  const t0 = E[0].t0, t1 = E[E.length - 1].t1, span = Math.max(1, t1 - t0), pad = span * 0.02;
  const x = (t) => ((t - t0 + pad) / (span + 2 * pad) * 100).toFixed(2) + "%";
  const years = [];
  for (let y = new Date(t0).getUTCFullYear() + 1; y <= new Date(t1).getUTCFullYear(); y++) years.push(Date.UTC(y, 0, 1));
  const short = (t) => { const d = new Date(t); return MO[d.getUTCMonth()] + " " + d.getUTCFullYear(); };
  const when = (e) => {
    const a = new Date(e.t0), b = new Date(e.t1), da = a.getUTCDate(), db = b.getUTCDate();
    return a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()
      ? (da === db ? "" : da + "–") + db + " " + short(e.t1) : da + " " + MO[a.getUTCMonth()] + " – " + db + " " + short(e.t1);
  };
  const maxN = Math.max(...E.map((e) => e.n));
  const near = (t) => Math.abs(t - t0) < span * 0.12 || Math.abs(t - t1) < span * 0.12;      // too close to an end label
  const col = (k) => EPOCH_C[k % EPOCH_C.length];
  return "<div class='escale' role='img' aria-label='" + plural(E.length, "visit") + " from " + short(t0) + " to " + short(t1) + "'>"
    + years.map((t) => "<em style='left:" + x(t) + "'></em>").join("")
    + E.map((e, k) => "<i style='--c:" + col(k) + ";left:" + x(e.t0) + ";width:calc(" + x(e.t1) + " - " + x(e.t0) + ")' title='Epoch "
      + (k + 1) + ": " + when(e) + "'></i>").join("") + "</div>"
    + "<div class='eaxis' aria-hidden='true'><span style='left:0'>" + short(t0) + "</span>"
    + years.filter((t) => !near(t)).map((t) => "<span style='left:" + x(t) + "'>" + new Date(t).getUTCFullYear() + "</span>").join("")
    + "<span style='left:100%'>" + short(t1) + "</span></div>"
    + "<ul class='elist'>" + E.map((e, k) => "<li style='--c:" + col(k) + "'><span class='en'>Epoch " + (k + 1)
      + "</span><span class='ed'>" + when(e) + "</span><span class='ef mono'>" + plural(e.n, "frame") + "</span><span class='eb'><i style='width:"
      + (e.n / maxN * 100).toFixed(1) + "%'></i></span></li>").join("") + "</ul>";
}

// ---------- known objects of the field (catalog.js) ----------
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const TOP_TYPES = 10, PAGE = 200;
let sort = { key: "type", dir: 1 }, showAll = false, lastKey = "";

function objects(D) {
  const st = CAT.C.status, note = CAT.sourcesNote();
  if (CAT.C.key !== lastKey) { lastKey = CAT.C.key; showAll = false; }
  if (st === "loading" || st === "idle") {
    ["an-types", "an-known", "an-list"].forEach((id) => { $(id).innerHTML = "<p class='note'>Checking catalogs…</p>"; });
    if ($("st-kn")) $("st-kn").textContent = "…";
    foot(); return;
  }
  const t = D.all.length ? (D.all[0].t + D.all[D.all.length - 1].t) / 2 : null;
  const objs = CAT.objectsAt(t);
  // types
  const n = new Map();
  objs.forEach((o) => n.set(o.type, (n.get(o.type) || 0) + 1));
  const types = [...n.entries()].sort((a, b) => b[1] - a[1]);
  const top = types.slice(0, TOP_TYPES), rest = types.slice(TOP_TYPES).reduce((k, x) => k + x[1], 0);
  if (rest) top.push(["other types (" + (types.length - TOP_TYPES) + ")", rest]);
  const max = Math.max(1, ...top.map((x) => x[1]));
  $("an-types").innerHTML = objs.length
    ? "<div class='bars'>" + top.map(([k, v], j) => {
      const c = j === TOP_TYPES ? "tg" : typeClass(k);
      return "<div class='tb'><span class='bl'><span class='" + c + "' title='" + esc(k) + "'>" + esc(k) + "</span></span><span class='bt'><i class='"
        + c + "' style='width:" + (v / max * 100).toFixed(1) + "%'></i></span><span class='bn mono'>" + v + "</span></div>";
    }).join("") + "</div>"
      + (note ? "<p class='note'>" + note + "</p>" : "")
    : "<p class='note'>" + (note || "No known objects in this patch.") + "</p>";
  // known
  const sim = objs.filter((o) => o.source !== "Gaia").length, both = objs.filter((o) => o.source === "SIMBAD + Gaia").length;
  const gaiaOnly = objs.length - sim, planets = objs.reduce((k, o) => k + (o.planets || 0), 0);
  if ($("st-kn")) $("st-kn").textContent = objs.length;
  const part = [["SIMBAD only", sim - both, "var(--ok)"], ["SIMBAD + Gaia", both, "var(--a2)"], ["Gaia only", gaiaOnly, "#A994FF"]];
  $("an-known").innerHTML = "<p class='big kn'>" + objs.length + "</p><p style='margin:0'>known objects in catalogs</p>"
    + (objs.length ? "<div class='split' role='img' aria-label='" + part.map((p) => p[0] + " " + p[1]).join(", ") + "'>"
      + part.map((p) => "<i style='width:" + (p[1] / objs.length * 100).toFixed(2) + "%;background:" + p[2] + "'></i>").join("") + "</div>" : "")
    + "<ul class='legend'>" + part.map((p) => "<li><span class='lg-sw' style='background:" + p[2] + "'></span>" + p[0] + "<b class='mono'>" + p[1] + "</b></li>").join("")
    + (planets ? "<li><span class='lg-sw' style='background:var(--warm)'></span>known planets<b class='mono'>" + planets + "</b></li>" : "") + "</ul>"
    + "<p class='note'>Unknown objects are not counted yet: that needs finding sources in the SPHEREx picture itself.</p>"
    + (note ? "<p class='note'>" + note + "</p>" : "");
  table(objs);
  foot(t);
}

function table(objs) {
  if (!objs.length) { $("an-list").innerHTML = "<p class='note'>Nothing to list.</p>"; return; }
  const k = sort.key, d = sort.dir;
  const rows = objs.slice().sort((a, b) => (k === "type" ? a.type.localeCompare(b.type) * d || a.name.localeCompare(b.name)
    : a.name.localeCompare(b.name, undefined, { numeric: true }) * d));
  const shown = showAll ? rows : rows.slice(0, PAGE);
  const th = (key, label) => "<th><button data-k='" + key + "'" + (k === key ? " aria-sort='" + (d > 0 ? "ascending" : "descending") + "'" : "")
    + ">" + label + (k === key ? (d > 0 ? " ▲" : " ▼") : "") + "</button></th>";
  $("an-list").innerHTML = "<div class='otbl'><table><thead><tr>" + th("name", "Name") + th("type", "Type")
    + "<th>RA, Dec</th><th class='hs'>Source</th></tr></thead><tbody>"
    + shown.map((o, i) => "<tr class='r' tabindex='0' data-i='" + i + "'><td>" + esc(o.name) + (o.planets ? " <span class='note'>+" + o.planets + " planets</span>" : "")
      + "</td><td><span class='" + typeClass(o.type) + "'>" + esc(o.type) + "</span></td><td class='mono'>" + o.ra.toFixed(5) + "<br>" + (o.dec >= 0 ? "+" : "") + o.dec.toFixed(5)
      + "</td><td class='hs'>" + o.source + "</td></tr>").join("") + "</tbody></table></div>"
    + (rows.length > shown.length ? "<p class='note'>Showing " + shown.length + " of " + rows.length + ". <button class='linkbtn' id='an-all'>Show all</button></p>" : "");
  $("an-list").querySelectorAll("th button").forEach((b) => {
    b.onclick = () => { sort = { key: b.dataset.k, dir: sort.key === b.dataset.k ? -sort.dir : 1 }; table(objs); };
  });
  const open = (tr) => { const o = shown[+tr.dataset.i]; location.hash = "explore"; setTimeout(() => pinSky(o.ra, o.dec), 0); };
  $("an-list").querySelectorAll("tr.r").forEach((tr) => {
    tr.onclick = () => open(tr);
    tr.onkeydown = (e) => { if (e.key === "Enter") open(tr); };
  });
  if ($("an-all")) $("an-all").onclick = () => { showAll = true; table(objs); };
}

function foot(t) {
  const when = t ? new Date(t).toISOString().slice(0, 10) : "";
  $("an-foot").textContent = "Photo numbers come from the SPHEREx frame index. Known objects: SIMBAD (CDS, via the Harvard mirror) and "
    + "Gaia DR3 (ESA archive), asked once for the whole patch; Gaia sometimes does not answer in time, and then only SIMBAD is counted. "
    + (when ? "Positions are moved by proper motion to " + when + ", the middle of the photos. " : "")
    + "Panels marked Coming soon are in development.";
}

CAT.onChange(() => { if (!$("v-analytics").hidden) render(); });
