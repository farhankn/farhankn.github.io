// About page: pick a skill to see the work behind it, and jump around the timeline.
(function () {
  "use strict";
  var pick = document.getElementById("cv-pick");
  var found = document.getElementById("cv-found");
  var buttons = Array.from(pick.querySelectorAll("button"));
  var roles = Array.from(document.querySelectorAll("article.cv-row"));
  var bars = Array.from(document.querySelectorAll(".cv-time a"));

  function bar(id) { return bars.find(function (b) { return b.dataset.role === id; }); }

  function choose(area) {
    var used = 0;
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.area === area)); });
    roles.forEach(function (role) {
      var hits = 0;
      role.querySelectorAll("li").forEach(function (li) {
        li.hidden = !!area && !li.dataset.areas.split(" ").includes(area);
        if (!li.hidden) hits++;
      });
      role.hidden = !hits;
      bar(role.id).classList.toggle("off", !hits);
      if (hits) used++;
    });
    var skills = area && document.querySelector('[data-skills="' + area + '"]').textContent;
    found.textContent = area ? "Used in " + used + (used === 1 ? " role" : " roles") + ". " + skills + "." : "";
  }

  pick.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) choose(b.getAttribute("aria-pressed") === "true" ? "" : b.dataset.area);
  });
  // A bar can point at a role that the chosen skill has hidden.
  bars.forEach(function (b) {
    b.addEventListener("click", function () {
      if (document.getElementById(b.dataset.role).hidden) choose("");
    });
    var role = document.getElementById(b.dataset.role);
    ["mouseenter", "mouseleave"].forEach(function (type) {
      role.addEventListener(type, function () { b.classList.toggle("on", type === "mouseenter"); });
    });
  });
  pick.hidden = false;
})();
