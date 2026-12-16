// Blog topic filter: the server already hid the cards for ?topic=…; a click switches topics without a reload and
// keeps the choice in the address, so a link to /blog?topic=tutorials opens that topic.
(function () {
  var cards = [].slice.call(document.querySelectorAll(".posts .card"));
  var empty = document.querySelector(".posts .empty");
  var buttons = [].slice.call(document.querySelectorAll(".topics button"));

  function show(topic) {
    var visible = 0;
    cards.forEach(function (c) {
      var match = topic === "all" || c.dataset.topic === topic;
      c.hidden = !match;
      if (match) visible++;
    });
    empty.hidden = visible > 0;
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.topic === topic)); });
    history.replaceState(null, "", topic === "all" ? location.pathname : "?topic=" + encodeURIComponent(topic));
  }

  buttons.forEach(function (b) { b.addEventListener("click", function () { show(b.dataset.topic); }); });
})();
