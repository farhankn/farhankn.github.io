(function () {
  "use strict";

  // Mobile menu
  var toggle = document.querySelector("[data-menu-toggle]");
  toggle.addEventListener("click", function () {
    var open = document.getElementById("site-menu").classList.toggle("show");
    toggle.setAttribute("aria-expanded", open);
  });

  // Copy buttons
  function copyButton(button, getText) {
    var label = button.textContent;
    button.addEventListener("click", function () {
      navigator.clipboard.writeText(getText()).then(function () {
        button.textContent = "Copied";
      }, function () {
        button.textContent = "Copy failed";
      }).then(function () {
        setTimeout(function () { button.textContent = label; }, 1500);
      });
    });
  }
  if (navigator.clipboard) {
    document.querySelectorAll("[data-copy]").forEach(function (b) {
      copyButton(b, function () { return b.dataset.copy; });
    });
    document.querySelectorAll(".article-post div.highlighter-rouge").forEach(function (block) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "copy-code";
      b.textContent = "Copy";
      block.appendChild(b);
      copyButton(b, function () { return block.querySelector("pre").textContent; });
    });
  } else {
    document.querySelectorAll("[data-copy]").forEach(function (b) { b.hidden = true; });
  }

  // Filterable lists (/writeups/, /links/ and /bookmarks/). The chosen group is kept in the
  // URL hash, so a filtered view can be linked to.
  document.querySelectorAll("[data-filter]").forEach(function (root) {
    var bar = root.querySelector(".filter-bar");
    var input = bar.querySelector("input");
    var buttons = Array.from(bar.querySelectorAll("button"));
    var items = Array.from(root.querySelectorAll("[data-item]"));
    var group = "";
    bar.hidden = false;

    function apply() {
      var words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      var inGroup = 0, visible = 0;
      items.forEach(function (item) {
        var member = !group || item.dataset.item.split(" ").includes(group);
        var text = item.textContent.toLowerCase();
        var show = member && words.every(function (w) { return text.includes(w); });
        item.hidden = !show;
        inGroup += member;
        visible += show;
      });
      root.querySelectorAll("[data-section]").forEach(function (s) {
        s.hidden = !s.querySelector("[data-item]:not([hidden])");
      });
      buttons.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.group === group); });
      var message = inGroup ? "" : group;
      root.querySelectorAll("[data-empty]").forEach(function (e) {
        e.hidden = visible > 0 || e.dataset.empty !== message;
      });
    }
    function fromHash() {
      var hash = location.hash.slice(1);
      group = buttons.some(function (b) { return b.dataset.group === hash; }) ? hash : "";
      apply();
    }
    buttons.forEach(function (b) {
      b.addEventListener("click", function () {
        group = b.dataset.group;
        history.replaceState(null, "", group ? "#" + group : location.pathname);
        apply();
      });
    });
    input.addEventListener("input", apply);
    window.addEventListener("hashchange", fromHash);
    root.addEventListener("refilter", apply);
    fromHash();
  });

  // Search page. Results are built with textContent: the query is untrusted input.
  var form = document.querySelector("[data-search]");
  if (!form) return;
  var status = document.querySelector("[role=status]");
  var list = document.getElementById("results");
  var field = form.elements.q;
  var index;

  function element(name, text) {
    var e = document.createElement(name);
    e.textContent = text;
    return e;
  }
  function run() {
    var query = field.value.trim();
    var words = query.toLowerCase().split(/\s+/).filter(Boolean);
    var reports = document.getElementById("search-reports");
    reports.search = query ? "?q=" + encodeURIComponent(query) : "";
    list.textContent = "";
    status.textContent = "";
    if (!words.length || !index) return;
    var hits = index.map(function (doc) {
      var title = doc.title.toLowerCase();
      var text = (doc.kind + " " + doc.text).toLowerCase();
      var body = doc.body.toLowerCase();
      var score = 0;
      var all = words.every(function (w) {
        var s = title.includes(w) ? 5 : text.includes(w) ? 2 : body.includes(w) ? 1 : 0;
        score += s;
        return s;
      });
      return { doc: doc, score: all ? score : 0 };
    }).filter(function (h) { return h.score; }).sort(function (a, b) { return b.score - a.score; });

    status.textContent = hits.length
      ? hits.length + (hits.length === 1 ? " result" : " results")
      : "No results for “" + query + "”. Try fewer or shorter words.";
    hits.forEach(function (h) {
      var li = document.createElement("li");
      var main = document.createElement("div");
      var heading = document.createElement("h2");
      var link = element("a", h.doc.title);
      link.href = h.doc.url;
      heading.appendChild(link);
      main.append(heading, element("p", h.doc.text));
      var facts = document.createElement("ul");
      facts.className = "entry-facts";
      facts.appendChild(element("li", h.doc.kind));
      li.append(main, facts);
      list.appendChild(li);
    });
  }

  field.value = new URLSearchParams(location.search).get("q") || "";
  field.addEventListener("input", run);
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    history.replaceState(null, "", "?q=" + encodeURIComponent(field.value));
    run();
  });
  fetch(form.dataset.search).then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(function (data) { index = data; run(); }, function () {
    status.textContent = "The search index did not load. Reload the page to try again.";
  });
})();
