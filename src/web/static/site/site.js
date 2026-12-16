// Shared by the server-rendered pages: Support dialog. The EN/DE switch is only visual for now (as on the home page).
(function () {
  var dlg = document.getElementById("support");
  document.getElementById("support-open").addEventListener("click", function () { dlg.showModal(); });
  document.getElementById("support-close").addEventListener("click", function () { dlg.close(); });
  dlg.addEventListener("click", function (e) {      // a click on the backdrop (outside the box) closes it
    var r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });
})();
