// Home page: featured gallery pictures and a "+N more photos" tile (GET /api/gallery).
import { $ } from "./util.js";

const SHOWN = 4;        // one big photo and three small ones; the fourth small place is the gallery tile

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function tile(it, big) {
  return `<a class="h-shot${big ? " h-big" : ""}" href="${esc(it.link)}" title="${esc(it.description || it.title)}">`
    + `<img class="h-photo" src="${esc(it.image)}" alt="${esc(it.title)}" loading="${big ? "eager" : "lazy"}" decoding="async">`
    + `<span class="h-cap">${esc(it.title)}</span></a>`;
}

// n: photos in the gallery that the home page does not show; 0 leaves only the link
function more(n) {
  const what = `more photo${n === 1 ? "" : "s"}`;
  return `<a class="h-more" href="/gallery" aria-label="${n ? `Open the gallery: ${n} ${what}` : "Open the gallery"}">`
    + (n ? `<span class="h-more-n">+${n}</span><span class="h-more-l">${what}</span>` : "")
    + `<span class="h-more-go">Open the gallery <span class="h-arr" aria-hidden="true">→</span></span></a>`;
}

// No featured pictures or no database: the gallery block stays hidden, the rest of the page works.
async function loadGallery() {
  try {
    const r = await fetch("/api/gallery");
    if (!r.ok) return;
    const all = (await r.json()).items;                 // ordered by position
    const shown = all.filter((it) => it.is_featured).slice(0, SHOWN);
    if (!shown.length) return;
    const [first, ...rest] = shown;
    $("h-grid").innerHTML = tile(first, true)
      + `<div class="h-small">${rest.map((it) => tile(it, false)).join("")}${more(all.length - shown.length)}</div>`;
    $("h-gal").hidden = false;
  } catch (e) { /* offline: keep it hidden */ }
}

export function init() {
  loadGallery();      // the EN/DE switch is only visual for now
}
