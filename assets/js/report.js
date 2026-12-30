// Shows one disclosed report. The text is written by strangers and is full of
// attack payloads: HTML in it stays text, only http(s) and mailto links work,
// and images become links so that nothing loads from another site.
(function () {
  "use strict";
  var SHARDS = 256; // must match _tools/build_reports.py
  var $ = function (id) { return document.getElementById("report" + (id ? "-" + id : "")); };
  var body = $("body");

  var md = window.markdownit({ html: false, linkify: false, breaks: true });
  md.validateLink = function (url) { return /^(https?:\/\/|mailto:)/i.test(url.trim()); };
  md.renderer.rules.link_open = function (tokens, i, options, env, self) {
    tokens[i].attrSet("rel", "nofollow noopener noreferrer ugc");
    return self.renderToken(tokens, i, options);
  };
  md.renderer.rules.image = function (tokens, i) {
    var e = md.utils.escapeHtml;
    return '<a rel="nofollow noopener noreferrer ugc" href="' + e(tokens[i].attrGet("src")) + '">Image: ' + e(tokens[i].content || "no description") + "</a>";
  };
  // The page has its own h1, so headings in the report start at h2. The policy
  // on this page blocks style attributes, which tables use for alignment.
  md.core.ruler.push("tidy", function (state) {
    var top = 6;
    state.tokens.forEach(function (t) { if (t.type === "heading_open") top = Math.min(top, +t.tag[1]); });
    state.tokens.forEach(function (t) {
      if (/^heading_/.test(t.type)) t.tag = "h" + Math.min(6, +t.tag[1] - top + 2);
      if (/^t[hd]_open$/.test(t.type)) t.attrs = null;
      // {F123} is how HackerOne places an attachment.
      (t.children || []).forEach(function (c) {
        if (c.type === "text") c.content = c.content.replace(/\{(F\d+)\}/g, "[attachment $1, only on HackerOne]");
      });
    });
  });

  function el(name, text, className) {
    var e = document.createElement(name);
    e.textContent = text;
    if (className) e.className = className;
    return e;
  }
  function day(date) {
    return new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }
  function fail(title, text) {
    $("title").textContent = title;
    body.replaceChildren(el("p", text));
  }

  function show(id, r) {
    document.title = r.title + " | " + document.title.split(" | ").pop();
    $("title").textContent = r.title;
    var s = r.severity;
    $("facts").append(
      el("li", !s ? "Not rated" : s === "none" ? "Rated none" : s[0].toUpperCase() + s.slice(1), "severity severity-" + (s || "unrated")),
      el("li", r.type), el("li", r.team), el("li", "by " + r.reporter), el("li", "Report " + id));
    if (r.submitted) $("facts").append(el("li", "Submitted " + day(r.submitted)));
    if (r.disclosed) $("facts").append(el("li", "Disclosed " + day(r.disclosed)));

    if (r.text) body.innerHTML = md.render(r.text);
    else body.append(el("p", "This report was disclosed without its text, so there is nothing more to show here."));
    body.querySelectorAll("table").forEach(function (t) {
      var box = el("div", "", "report-table");
      t.replaceWith(box);
      box.append(t);
    });
    // Long lines scroll sideways, so the keyboard must be able to reach them.
    body.querySelectorAll("pre, .report-table").forEach(function (e) { if (e.scrollWidth > e.clientWidth) e.tabIndex = 0; });

    if (r.files.length) {
      var list = document.createElement("ul");
      r.files.forEach(function (f) { list.append(el("li", f)); });
      body.append(el("h2", "Attachments"), el("p", "The files themselves are only on HackerOne."), list);
    }
    $("author").textContent = r.reporter || "an unnamed researcher";
    $("original").href = "https://hackerone.com/reports/" + id;
    $("credit").hidden = false;
  }

  // Go back to the same filters, if that is where the reader came from.
  var from = document.referrer && new URL(document.referrer);
  if (from && from.origin === location.origin && from.pathname === $("back").pathname && from.search) {
    $("back").href = from.pathname + from.search;
    $("back").textContent = "Back to your results";
  }

  var id = new URLSearchParams(location.search).get("id") || "";
  if (!/^\d{1,12}$/.test(id)) return fail("No report chosen", "Pick a report from the list to read it here.");
  id = String(+id);
  fetch($().dataset.src + (id % SHARDS) + ".json").then(function (res) {
    if (!res.ok) throw new Error(res.status);
    return res.json();
  }).then(function (shard) {
    if (Object.prototype.hasOwnProperty.call(shard, id)) show(id, shard[id]);
    else fail("Report not found", "Report " + id + " is not in this collection.");
  }).catch(function (e) {
    console.error(e);
    fail("The report did not load", "Reload the page to try again.");
  });
})();
