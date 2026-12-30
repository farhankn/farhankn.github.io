// Disclosed reports page. Titles and names come from other people, so they are
// only ever written with textContent.
(function () {
  "use strict";
  var PAGE = 50;
  var form = document.getElementById("reports");
  var list = document.getElementById("report-list");
  var count = document.getElementById("report-count");
  var more = document.getElementById("report-more");
  var clear = document.getElementById("report-clear");
  var names = ["q", "severity", "type", "team", "year", "text", "sort"];
  var reports = [], matches = [], shown = 0;

  function capital(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function severityName(s) { return s === "" ? "Not rated" : s === "none" ? "Rated none" : capital(s); }
  // In the URL and the menu, an unrated report is "unrated": "" means any.
  function severityKey(s) { return s || "unrated"; }

  function el(name, text, className) {
    var e = document.createElement(name);
    e.textContent = text;
    if (className) e.className = className;
    return e;
  }

  function fill(name, values, label) {
    var totals = {};
    reports.forEach(function (r) { totals[r[name]] = (totals[r[name]] || 0) + 1; });
    values.forEach(function (v) {
      if (!totals[v]) return;
      var o = el("option", (label ? label(v) : v) + " (" + totals[v].toLocaleString("en-GB") + ")");
      o.value = v;
      form.elements[name].appendChild(o);
    });
  }

  function load(data) {
    reports = data.reports.map(function (r) {
      var team = data.teams[r[4]];
      return {
        id: r[0], title: r[1], severity: severityKey(data.severities[r[2]]), rank: r[2],
        type: data.types[r[3]], team: team, reporter: r[5], disclosed: r[7],
        year: r[7].slice(0, 4),
        full: r[8], words: [r[0], r[1], team, r[5]].join(" ").toLowerCase()
      };
    });
    fill("severity", data.severities.map(severityKey), function (s) { return severityName(s === "unrated" ? "" : s); });
    fill("type", data.types.filter(function (t) { return t !== "Other"; }).sort().concat("Other"));
    fill("team", data.teams);
    fill("year", Array.from(new Set(reports.map(function (r) { return r.year; }))).sort().reverse());
    form.hidden = false;
    readUrl();
  }

  var collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
  // The data is already newest first, and sort() is stable, so ties stay in that order.
  var sorts = {
    severity: function (a, b) { return a.rank - b.rank; },
    title: function (a, b) { return collator.compare(a.title, b.title); },
    team: function (a, b) { return collator.compare(a.team, b.team); }
  };

  function apply() {
    var f = {};
    names.forEach(function (n) { f[n] = form.elements[n].value; });
    var words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
    matches = reports.filter(function (r) {
      return (!f.severity || r.severity === f.severity) && (!f.type || r.type === f.type) &&
        (!f.team || r.team === f.team) && (!f.year || r.year === f.year) && (!f.text || r.full) &&
        words.every(function (w) { return r.words.includes(w); });
    });
    if (f.sort === "oldest") matches.reverse();
    else if (sorts[f.sort]) matches.sort(sorts[f.sort]);

    count.textContent = matches.length
      ? matches.length.toLocaleString("en-GB") + (matches.length === 1 ? " report" : " reports")
      : "No reports match. Remove a filter or try fewer words.";
    clear.hidden = !names.some(function (n) { return n !== "sort" && f[n]; });
    list.textContent = "";
    shown = 0;
    show();
  }

  function show() {
    var part = document.createDocumentFragment();
    matches.slice(shown, shown + PAGE).forEach(function (r) {
      var li = document.createElement("li");
      var main = document.createElement("div");
      var h = document.createElement("h2");
      var a = el("a", r.title);
      a.href = form.dataset.read + "?id=" + r.id;
      h.appendChild(a);
      main.appendChild(h);
      var facts = document.createElement("ul");
      facts.className = "entry-facts";
      facts.append(
        el("li", severityName(r.severity === "unrated" ? "" : r.severity), "severity severity-" + r.severity),
        el("li", r.type), el("li", r.team), el("li", "by " + r.reporter)
      );
      var date = document.createElement("li");
      var time = el("time", new Date(r.disclosed + "T00:00:00Z").toLocaleDateString("en-GB",
        { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }));
      time.dateTime = r.disclosed;
      date.appendChild(time);
      facts.appendChild(date);
      if (!r.full) facts.appendChild(el("li", "No text published"));
      main.appendChild(facts);
      li.appendChild(main);
      part.appendChild(li);
    });
    list.appendChild(part);
    shown = Math.min(shown + PAGE, matches.length);
    more.hidden = shown >= matches.length;
  }

  // Filters live in the URL, so a view can be bookmarked or shared.
  function readUrl() {
    var params = new URLSearchParams(location.search);
    names.forEach(function (n) {
      var field = form.elements[n];
      field.value = params.get(n) || "";
      if (field.selectedIndex === -1) field.value = "";
    });
    apply();
  }
  function writeUrl() {
    var params = new URLSearchParams();
    names.forEach(function (n) { if (form.elements[n].value) params.set(n, form.elements[n].value); });
    var query = params.toString();
    history.replaceState(null, "", location.pathname + (query ? "?" + query : ""));
  }

  var timer;
  function changed() { clearTimeout(timer); writeUrl(); apply(); }
  // Typing is handled by "input". Its "change" fires as the reader clicks a
  // result, and rebuilding the list then would swallow the click.
  form.addEventListener("change", function (e) { if (e.target.name !== "q") changed(); });
  form.elements.q.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(changed, 150); });
  form.addEventListener("submit", function (e) { e.preventDefault(); changed(); });
  clear.addEventListener("click", function () {
    names.forEach(function (n) { if (n !== "sort") form.elements[n].value = ""; });
    changed();
    form.elements.q.focus();
  });
  more.addEventListener("click", function () {
    var first = shown;
    show();
    list.children[first].querySelector("a").focus();
  });

  fetch(form.dataset.src).then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(load).catch(function () {
    count.textContent = "The reports did not load. Reload the page to try again.";
  });
})();
