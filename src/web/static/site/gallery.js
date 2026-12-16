// Gallery photo viewer: opens over the grid; the address becomes #photo-<id> (gallery row id, so a shared link
// keeps pointing at the same photo after new ones are added). Closes with X, Esc or a click on the dark background,
// then focus returns to the tile that opened it. Arrow buttons and Left/Right switch photos.
(function () {
  var PHOTOS = JSON.parse(document.getElementById("photos").textContent);
  var viewer = document.querySelector(".viewer");
  var view = viewer.querySelector(".v-view");
  var img = view.querySelector("img");
  var link = viewer.querySelector(".v-link");
  var tiles = [].slice.call(document.querySelectorAll(".g-tile"));
  var current = -1, opener = null;
  if (PHOTOS.length < 2) viewer.querySelectorAll(".v-prev, .v-next").forEach(function (b) { b.hidden = true; });

  function indexOfHash() {
    var m = location.hash.match(/^#photo-(\d+)$/);
    if (!m) return -1;
    for (var i = 0; i < PHOTOS.length; i++) if (PHOTOS[i].id === +m[1]) return i;
    return -1;
  }

  function render() {
    var p = PHOTOS[current];
    viewer.querySelector(".v-counter").textContent = (current + 1) + " / " + PHOTOS.length;
    img.src = p.image;
    img.alt = p.title;
    viewer.querySelector(".v-name").textContent = p.title;
    viewer.querySelector(".v-desc").textContent = p.description;
    viewer.querySelector(".v-date").textContent = p.date;
    link.href = p.link;
    link.setAttribute("aria-label", "Open " + p.title + " in Blink Comparator");
  }

  function open(i, fromHash) {
    current = (i + PHOTOS.length) % PHOTOS.length;
    render();
    if (viewer.hidden) {
      opener = fromHash ? tiles[current] : document.activeElement;
      viewer.hidden = false;
      document.body.classList.add("viewer-open");
      viewer.querySelector(".v-close").focus();
    }
    if (!fromHash) history.replaceState(null, "", "#photo-" + PHOTOS[current].id);
  }

  function close() {
    if (viewer.hidden) return;
    viewer.hidden = true;
    document.body.classList.remove("viewer-open");
    history.replaceState(null, "", location.pathname + location.search);
    if (opener) opener.focus();
  }

  // the frame follows the photo's shape (SPHEREx pictures are square)
  img.addEventListener("load", function () {
    if (img.naturalWidth && img.naturalHeight) view.style.setProperty("--ar", img.naturalWidth / img.naturalHeight);
  });

  tiles.forEach(function (t) { t.addEventListener("click", function () { open(+t.dataset.index); }); });
  viewer.querySelector(".v-close").addEventListener("click", close);
  viewer.querySelector(".v-prev").addEventListener("click", function () { open(current - 1); });
  viewer.querySelector(".v-next").addEventListener("click", function () { open(current + 1); });
  viewer.addEventListener("click", function (e) { if (e.target === viewer) close(); });
  document.addEventListener("keydown", function (e) {
    if (viewer.hidden) return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") open(current - 1);
    else if (e.key === "ArrowRight") open(current + 1);
    else if (e.key === "Tab") {           // keep focus inside the viewer
      var f = [].slice.call(viewer.querySelectorAll("button, a[href]"));
      var k = f.indexOf(document.activeElement);
      if (e.shiftKey && k <= 0) { f[f.length - 1].focus(); e.preventDefault(); }
      else if (!e.shiftKey && k === f.length - 1) { f[0].focus(); e.preventDefault(); }
    }
  });
  // a pasted or edited #photo-<id> while the page is open
  addEventListener("hashchange", function () {
    var i = indexOfHash();
    if (i >= 0) open(i, true); else close();
  });

  var start = indexOfHash();            // a shared link opens that photo directly
  if (start >= 0) open(start, true);
})();
