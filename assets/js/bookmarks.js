// Saved bookmarks on /bookmarks/. They stay in the reader's own browser.
(function () {
  "use strict";
  var KEY = "saved-bookmarks";
  var root = document.getElementById("bookmarks");
  var cards = Array.from(root.querySelectorAll("[data-id]"));
  var saved = [];
  function read() {
    try { var v = JSON.parse(localStorage.getItem(KEY)); saved = Array.isArray(v) ? v : []; } catch (e) { saved = []; }
  }

  function draw() {
    var total = 0;
    cards.forEach(function (card) {
      var on = saved.includes(card.dataset.id);
      var button = card.querySelector(".save");
      total += on;
      card.dataset.item = card.dataset.item.replace(/ saved$/, "") + (on ? " saved" : "");
      button.setAttribute("aria-pressed", String(on));
      button.textContent = on ? "Saved" : "Save";
      button.hidden = false;
    });
    document.getElementById("saved-count").textContent = total;
    root.dispatchEvent(new Event("refilter"));
  }

  root.addEventListener("click", function (e) {
    var button = e.target.closest(".save");
    if (!button) return;
    var card = button.closest("[data-id]"), id = card.dataset.id;
    read(); // another tab may have changed it
    saved = saved.includes(id) ? saved.filter(function (s) { return s !== id; }) : saved.concat(id);
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (err) { /* kept until the page closes */ }
    var next = cards.slice(cards.indexOf(card) + 1).concat(cards.slice(0, cards.indexOf(card)).reverse());
    draw();
    // Removing a card from the Saved view takes the focus with it, so move it on.
    if (card.hidden) {
      next = next.find(function (c) { return !c.hidden; });
      (next ? next.querySelector(".save") : root.querySelector('[data-group="saved"]')).focus();
    }
  });
  window.addEventListener("storage", function (e) { if (e.key === KEY) { read(); draw(); } });
  read();
  draw();
})();
