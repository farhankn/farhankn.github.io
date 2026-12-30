// Interview prep: study modes, progress, the drill and the step-by-step diagrams.
(function () {
  "use strict";
  var KEY = "interview-progress";
  var VIEW = "interview-view", LAST = "interview-last";
  var DAY = 864e5;
  var STATES = { learn: ["To learn", 1], revise: ["Revising", 3], done: ["Done", 7] }; // label, days until due
  var PARTS = [["headline", "headline"], ["depth", "depth"], ["trap", "follow-up trap"]];
  var calm = matchMedia("(prefers-reduced-motion: reduce)");

  function el(name, attrs, kids) {
    var e = document.createElement(name);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") e.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (k) { e.append(k); });
    return e;
  }

  // Progress lives in localStorage. If that is blocked, it lasts until the page closes.
  var progress = {};
  try { progress = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* start empty */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (e) { /* private mode */ } }
  function stateOf(id) { var p = progress[id]; return p && STATES[p.s] ? p.s : ""; }
  function setState(id, s) {
    if (s) progress[id] = { s: s, t: Date.now() }; else delete progress[id];
    save();
  }
  function isDue(id) {
    var s = stateOf(id);
    return !s || Date.now() - progress[id].t >= STATES[s][1] * DAY;
  }

  // Turns the bold word that opens a part, such as "Headline:", into a label.
  function label(node) {
    var word = node.firstElementChild, rest = word.nextSibling;
    word.className = "qa-label";
    word.textContent = word.textContent.replace(/:\s*$/, "");
    if (rest && rest.nodeType === 3) rest.textContent = rest.textContent.replace(/^\s*[:—–]?\s*/, "");
  }

  // Splits rendered notes into one section per question, each with its parts.
  function structure(root, slug, level) {
    var out = [];
    root.querySelectorAll(":scope > h" + level).forEach(function (h) {
      var body = [], n = h.nextElementSibling;
      while (n && !(/^H[1-6]$/.test(n.tagName) && +n.tagName[1] <= level)) { body.push(n); n = n.nextElementSibling; }
      var section = el("section", { class: "qa" });
      root.insertBefore(section, h);
      section.append(h);
      var parts = {}, now = "";
      body.forEach(function (node) {
        var lead = node.tagName === "P" && node.firstElementChild && node.firstElementChild.tagName === "STRONG" &&
          node.firstChild === node.firstElementChild ? node.textContent : "";
        var kind = /^Headline/.test(lead) ? "headline" : /^Follow-up/.test(lead) ? "trap" : now === "trap" ? "trap" : "depth";
        if (/^(Headline|Depth|Follow-up)/.test(lead)) label(node);
        if (kind !== now) {
          parts[kind] = parts[kind] || el("div", { class: "qa-part qa-" + kind });
          section.append(parts[kind]);
          now = kind;
        }
        parts[kind].append(node);
      });
      out.push({ id: slug + "#" + h.id, heading: h, section: section, parts: PARTS.filter(function (p) { return parts[p[0]]; })
        .map(function (p) { return { name: p[1], node: parts[p[0]] }; }) });
    });
    return out;
  }

  // Hides the parts of a question behind one button that reveals them in order.
  function conceal(q, after) {
    var shown = 0;
    var button = el("button", { type: "button", class: "more reveal", onclick: function () {
      var part = q.parts[shown++];
      part.node.hidden = false;
      update();
      part.node.tabIndex = -1;
      part.node.focus({ preventScroll: true });
      drawAll(part.node);
    } });
    function update() {
      button.hidden = shown >= q.parts.length;
      if (!button.hidden) button.textContent = q.parts.length === 1 ? "Show the answer" : "Show the " + q.parts[shown].name;
      if (after) after(shown);
    }
    q.parts.forEach(function (p) { p.node.hidden = true; });
    q.section.append(button);
    update();
    return function () { button.remove(); q.parts.forEach(function (p) { p.node.hidden = false; }); };
  }

  function stateButtons(id, changed, once) {
    var group = el("div", { class: "filter-buttons qa-state", role: "group", "aria-label": "How well do you know this?" });
    Object.keys(STATES).forEach(function (s) {
      group.append(el("button", { type: "button", "data-state": s, text: STATES[s][0], onclick: function () {
        setState(id, !once && stateOf(id) === s ? "" : s);
        mark();
        changed();
      } }));
    });
    function mark() {
      group.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.state === stateOf(id)); });
    }
    mark();
    return group;
  }

  // ---- Topic page
  function topicPage(root) {
    var slug = root.dataset.notes, quick = "quick" in root.dataset, level = +root.dataset.level;
    var questions = structure(root, slug, level);
    var $ = function (name) { return document.querySelector("[data-" + name + "]"); };
    var list = $("list"), summary = $("summary"), find = $("find"), show = $("show"), count = $("count"), pager = $("pager"), recall = $("recall"), done = $("progress");
    var views = document.querySelectorAll("[data-view]"), topic = document.querySelector("h1").textContent;
    var wide = matchMedia("(min-width: 992px)");
    var undo = [], view = quick ? "all" : "one", current;
    try { if (!quick && localStorage.getItem(VIEW) === "all") view = "all"; } catch (e) { /* default */ }

    // A group heading with text of its own, such as a cheat sheet, is a page too.
    var pages = [], groups = [], node = root.firstElementChild;
    while (node) {
      var after = node.nextElementSibling;
      if (node.classList.contains("qa")) {
        var q = questions.find(function (x) { return x.section === node; });
        pages.push(q);
      } else if (/^H[1-6]$/.test(node.tagName) && +node.tagName[1] < level && after && !after.classList.contains("qa") && !/^H[1-6]$/.test(after.tagName)) {
        var section = el("section", { class: "qa qa-note" });
        root.insertBefore(section, node);
        section.append(node);
        while (after && !after.classList.contains("qa") && !/^H[1-6]$/.test(after.tagName)) { var n = after.nextElementSibling; section.append(after); after = n; }
        pages.push({ heading: node, section: section, note: true });
      } else groups.push(node);
      node = after;
    }
    pages.forEach(function (p) {
      p.text = p.section.textContent.toLowerCase();
      p.title = p.heading.textContent;
      p.link = document.querySelector('.toc a[href="#' + p.heading.id + '"]');
      p.heading.tabIndex = -1;
      if (p.note && p.link) p.link.parentNode.classList.add("toc-note");
      if (!p.note && !quick) p.section.append(el("p", { class: "qa-ask", text: "How well do you know this?" }), stateButtons(p.id, refresh));
    });
    document.querySelectorAll(".toc li").forEach(function (li) {
      if (pages.some(function (p) { return p.link && p.link.parentNode === li; })) return;
      li.className = "toc-group";
      li.replaceChildren(el("span", { text: li.textContent }));
    });

    function refresh() {
      var words = find.value.toLowerCase().split(/\s+/).filter(Boolean), tally = { learn: 0, revise: 0, done: 0 }, visible = 0;
      pages.forEach(function (p) {
        var s = p.note || quick ? "" : stateOf(p.id), want = show ? show.value : "";
        p.on = (!want || (!p.note && want === (s || "new"))) && words.every(function (w) { return p.text.includes(w); });
        if (!p.note) { visible += p.on; if (s) tally[s]++; }
        p.section.hidden = view === "one" ? p !== current : !p.on;
        if (p.link) {
          p.link.parentNode.hidden = !p.on;
          p.link.parentNode.dataset.state = s;
          p.link.title = s ? STATES[s][0] : "";
          if (view === "one" && p === current) p.link.setAttribute("aria-current", "true"); else p.link.removeAttribute("aria-current");
        }
      });
      var filtered = words.length || (show && show.value);
      groups.forEach(function (g) { g.hidden = view === "one" || !!filtered; });
      document.querySelectorAll(".toc-group").forEach(function (li) {
        var next = li.nextElementSibling;
        while (next && next.hidden) next = next.nextElementSibling;
        li.hidden = !next || next.className === "toc-group";
      });
      count.textContent = !filtered ? "" : visible ? visible + " of " + questions.length + " questions match" : "No questions match. Try fewer words or another status.";
      if (done) done.replaceChildren(el("p", { text: tally.done + " of " + questions.length + " done" }), meter(tally, questions.length));
      page();
    }
    // The links under a question. They skip anything the filters hide.
    function page() {
      pager.hidden = view === "all";
      var at = pages.indexOf(current), number = questions.indexOf(current) + 1;
      summary.textContent = view === "one" && number ? "Question " + number + " of " + questions.length : quick ? "Short answers" : "Questions";
      if (view === "all") return;
      var before = pages.slice(0, at).reverse().find(function (p) { return p.on; }), next = pages.slice(at + 1).find(function (p) { return p.on; });
      pager.replaceChildren();
      if (before) pager.append(el("a", { href: "#" + before.heading.id }, [el("small", { text: "Previous" }), before.title]));
      if (next) pager.append(el("a", { href: "#" + next.heading.id, class: "next" }, [el("small", { text: "Next" }), next.title]));
    }
    function open(p, move) {
      current = p;
      refresh();
      if (move && !wide.matches) list.open = false;
      if (p.link && wide.matches && view === "one") { // keep the open question in sight in the list
        var box = p.link.closest(".prep-side"), a = p.link.getBoundingClientRect(), b = box.getBoundingClientRect();
        if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += a.top - b.top - b.height / 2;
      }
      if (view === "one" && !p.note) {
        try { localStorage.setItem(LAST, JSON.stringify({ url: location.pathname + "#" + p.heading.id, title: topic + ", " + p.title })); } catch (e) { /* private mode */ }
      }
      if (!move) return;
      p.heading.focus({ preventScroll: true });
      p.section.scrollIntoView();
    }
    function fromHash(move) {
      var id = "";
      try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* not one of ours */ }
      var target = id && document.getElementById(id);
      var p = target && pages.find(function (x) { return x.section.contains(target); });
      if (p) open(p, true); else if (!move) open(pages.find(function (x) { return !x.note; }));
    }
    function setView(next) {
      view = next;
      views.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.view === view); });
      root.classList.toggle("one", view === "one");
      refresh();
    }
    views.forEach(function (b) {
      b.addEventListener("click", function () {
        setView(b.dataset.view);
        if (current !== pages[0]) current.section.scrollIntoView(); // keep your place
        if (!quick) try { localStorage.setItem(VIEW, view); } catch (e) { /* private mode */ }
      });
    });
    recall.addEventListener("change", function () {
      undo.forEach(function (f) { f(); });
      undo = recall.checked ? questions.map(function (q) { return conceal(q); }) : [];
      questions.forEach(function (q) { q.section.querySelectorAll(".qa-ask, .qa-state").forEach(function (g) { q.section.append(g); }); });
    });
    find.addEventListener("input", refresh);
    find.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      var word = find.value.trim().toLowerCase(), hits = pages.filter(function (p) { return p.on; });
      var first = hits.find(function (p) { return p.title.toLowerCase().includes(word); }) || hits[0];
      if (!first) return;
      if (location.hash === "#" + first.heading.id) open(first, true); else location.hash = first.heading.id;
    });
    if (show) show.addEventListener("change", refresh);
    window.addEventListener("hashchange", function () { fromHash(true); });
    // Choosing the question that is already open changes no hash, so handle it here.
    list.addEventListener("click", function (e) {
      var a = e.target.closest("a");
      if (a && a.hash === location.hash) { e.preventDefault(); fromHash(true); }
    });
    function fit() { list.open = wide.matches; }
    wide.addEventListener("change", fit);
    fit();
    $("tools").hidden = $("notes-bar").hidden = false;
    current = questions[0];
    setView(view);
    drawAll(root);
    fromHash(false);
  }

  // ---- Topic list
  function meter(tally, total) {
    var bar = el("span", { class: "progress-bar-3", "aria-hidden": "true" });
    ["done", "revise", "learn"].forEach(function (s) {
      var part = el("i", { class: "is-" + s });
      part.style.width = Math.min(100, tally[s] / total * 100) + "%";
      bar.append(part);
    });
    return bar;
  }
  function indexPage(rows) {
    var reset = document.querySelector("[data-reset]"), overall = document.querySelector("[data-overall]");
    var resume = document.querySelector("[data-resume]"), last = null;
    try { last = JSON.parse(localStorage.getItem(LAST)); } catch (e) { /* none */ }
    // Only ever a page of these notes, whatever is in storage.
    if (last && /^\/interview\/[\w-]+\/#/.test(last.url) && last.title) {
      resume.href = last.url;
      resume.textContent = "Carry on: " + last.title;
      resume.hidden = false;
    }
    function words(t) {
      return ["done", "revise", "learn"].filter(function (s) { return t[s]; }).map(function (s) { return t[s] + " " + STATES[s][0].toLowerCase(); }).join(", ");
    }
    function draw() {
      var any = false, sum = { learn: 0, revise: 0, done: 0 }, all = 0;
      rows.forEach(function (row) {
        var tally = { learn: 0, revise: 0, done: 0 }, total = +row.dataset.total;
        Object.keys(progress).forEach(function (id) {
          if (id.indexOf(row.dataset.topic + "#") === 0 && stateOf(id)) { tally[stateOf(id)]++; any = true; }
        });
        all += total;
        var old = row.querySelector(".progress-line");
        if (old) old.remove();
        if (tally.learn + tally.revise + tally.done === 0) return;
        Object.keys(sum).forEach(function (s) { sum[s] += tally[s]; });
        row.append(el("div", { class: "progress-line" }, [meter(tally, total), el("span", { text: words(tally) })]));
      });
      overall.replaceChildren(el("p", { text: sum.done + " of " + all + " questions done" }), meter(sum, all));
      reset.hidden = !any;
    }
    reset.querySelector("button").addEventListener("click", function () {
      if (!confirm("Clear your progress on every topic?")) return;
      progress = {};
      save();
      draw();
    });
    window.addEventListener("pageshow", function (e) {
      if (e.persisted) { try { progress = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (x) { /* keep */ } draw(); }
    });
    draw();
  }

  // ---- Drill
  function drillPage(form) {
    var stage = document.querySelector("[data-stage]"), message = form.querySelector("[data-message]");
    var boxes = Array.from(form.querySelectorAll("[name=topic]"));
    var wanted = new URLSearchParams(location.search).get("topic");
    if (boxes.some(function (b) { return b.value === wanted; })) boxes.forEach(function (b) { b.checked = b.value === wanted; });
    form.hidden = false;
    function due() {
      boxes.forEach(function (b) {
        var waiting = +b.dataset.total - Object.keys(progress).filter(function (id) { return id.indexOf(b.value + "#") === 0 && !isDue(id); }).length;
        b.parentNode.querySelector("[data-due]").textContent = Math.max(0, waiting) + " of " + b.dataset.total + " due";
      });
    }
    due();
    form.querySelectorAll("[data-pick]").forEach(function (b) {
      b.addEventListener("click", function () { boxes.forEach(function (x) { x.checked = b.dataset.pick === "all"; }); });
    });

    function load(box) {
      return fetch(box.dataset.url).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.text();
      }).then(function (html) {
        var notes = new DOMParser().parseFromString(html, "text/html").querySelector("[data-notes]");
        return structure(notes, box.value, +notes.dataset.level).map(function (q) {
          q.topic = box.dataset.title;
          q.url = box.dataset.url + "#" + q.heading.id;
          return q;
        });
      });
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var chosen = boxes.filter(function (b) { return b.checked; }), which = form.elements.which.value;
      if (!chosen.length) { message.textContent = "Choose at least one topic."; return; }
      message.textContent = "Loading questions…";
      Promise.all(chosen.map(load)).then(function (sets) {
        var deck = [].concat.apply([], sets).filter(function (q) {
          return which === "all" || (which === "learn" ? stateOf(q.id) === "learn" : isDue(q.id));
        });
        for (var i = deck.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
        var rank = { learn: 0, revise: 1, "": 2, done: 3 };
        deck.sort(function (a, b) { return rank[stateOf(a.id)] - rank[stateOf(b.id)]; });
        if (!deck.length) {
          message.textContent = which === "learn" ? "Nothing is marked To learn in these topics." : "Nothing is due in these topics. Choose “Everything” to go again.";
          return;
        }
        message.textContent = "";
        form.hidden = true;
        stage.hidden = false;
        run(deck);
      }).catch(function () { message.textContent = "The questions did not load. Check your connection and press Start again."; });
    });

    function run(deck) {
      var at = 0, tally = { learn: 0, revise: 0, done: 0 };
      function finish() {
        var total = tally.learn + tally.revise + tally.done;
        var title = el("h2", { text: total ? "Session finished" : "Session stopped", tabindex: "-1" });
        stage.replaceChildren(title,
          el("p", { text: total ? total + (total === 1 ? " question: " : " questions: ") + tally.done + " done, " + tally.revise + " revising, " + tally.learn + " to learn." : "No questions were marked." }),
          el("button", { type: "button", class: "more", text: "Set up another drill", onclick: function () { stage.hidden = true; form.hidden = false; due(); form.querySelector("input").focus(); } }));
        title.focus();
      }
      function card() {
        if (at >= deck.length) return finish();
        var q = deck[at];
        var link = el("a", { href: q.url, text: "Open in the notes" });
        var rate = stateButtons(q.id, function () { tally[stateOf(q.id)]++; at++; card(); }, true);
        var ask = el("p", { class: "drill-rate", text: "How did that go?" });
        ask.hidden = rate.hidden = true;
        q.section.classList.add("article-post");
        var line = el("span", { class: "progress-bar-3", "aria-hidden": "true" }, [el("i", { class: "is-done" })]);
        line.firstChild.style.width = at / deck.length * 100 + "%";
        stage.replaceChildren(line,
          el("p", { class: "post-facts" }, [el("span", { text: "Question " + (at + 1) + " of " + deck.length }), el("span", { text: q.topic }), link,
            el("button", { type: "button", class: "text-button", text: "Skip", onclick: function () { at++; card(); } }),
            el("button", { type: "button", class: "text-button", text: "Stop", onclick: finish })]),
          q.section, ask, rate);
        conceal(q, function (shown) { if (shown) ask.hidden = rate.hidden = false; });
        q.heading.tabIndex = -1;
        q.heading.focus({ preventScroll: true });
        stage.scrollIntoView({ block: "start" });
      }
      card();
    }
  }

  // ---- Diagrams
  var FACE = "Merriweather, Georgia, serif", RISK = /attacker|evil|fake|rogue|loader/i;
  var NS = "http://www.w3.org/2000/svg", pen = document.createElement("canvas").getContext("2d"), serial = 0;
  function svg(name, attrs, kids) {
    var e = document.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] !== undefined) e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (k) { e.append(k); });
    return e;
  }
  function wrap(text, width, size, bold) {
    pen.font = (bold ? "700 " : "") + size + "px " + FACE;
    var lines = [""];
    text.split(" ").forEach(function (word) {
      var joined = lines[lines.length - 1] ? lines[lines.length - 1] + " " + word : word;
      if (pen.measureText(joined).width <= width) { lines[lines.length - 1] = joined; return; }
      if (lines[lines.length - 1]) lines.push("");
      for (var c of word) { // a word wider than the box is cut
        if (pen.measureText(lines[lines.length - 1] + c).width > width && lines[lines.length - 1]) lines.push("");
        lines[lines.length - 1] += c;
      }
    });
    return lines;
  }
  function widest(lines, size) { pen.font = size + "px " + FACE; return Math.max.apply(null, lines.map(function (l) { return pen.measureText(l).width; })); }
  function lettering(lines, x, y, size, cls) {
    var t = svg("text", { "text-anchor": "middle", "font-size": size, class: cls || "" });
    lines.forEach(function (l, i) { var s = svg("tspan", { x: x, y: y + i * (size + 3) }); s.textContent = l; t.append(s); });
    return t;
  }
  function badge(x, y, n) { // the numbered circle on an arrow
    var t = svg("text", { x: x, y: y + 3.8, "text-anchor": "middle", "font-size": 11 }, [String(n)]);
    return svg("g", { class: "dg-badge" }, [svg("circle", { cx: x, cy: y, r: 9.5 }), t]);
  }
  function phase(i, at) { return i < at ? "past" : i === at ? "now" : "next"; }
  function packet(path) { // a dot that travels along the current arrow
    if (calm.matches) return "";
    var move = svg("animateMotion", { dur: "0.9s", path: path, fill: "freeze", begin: "indefinite" });
    return svg("circle", { r: 5, class: "dg-packet" }, [move]);
  }

  function drawLanes(spec, steps, at, W, id) {
    var n = spec.lanes.length, col = W / n, F = W > 800 ? 16 : W < 480 ? 12 : 13, H = col < 75 ? 10.5 : F, LINE = F + 3, x = function (i) { return col * (i + .5); };
    var heads = spec.lanes.map(function (l) { return wrap(l, col - 11, H, true); });
    var headH = Math.max.apply(null, heads.map(function (h) { return h.length; })) * LINE + 14;
    var y = headH + 14, rows = svg("g");
    steps.forEach(function (s, i) {
      var a = x(s[0]), b = x(s[1]), self = s[0] === s[1], tone = s[4] ? " " + s[4] : "";
      var lines = wrap(s[2], Math.min(W - 24, self ? 170 : Math.max(Math.abs(a - b) - 20, 150)), F);
      var half = widest(lines, F) / 2 + 9, mid = Math.min(W - half - 2, Math.max(half + 2, (a + b) / 2));
      var g = svg("g", { class: "dg-step " + phase(i, at) + tone, "data-i": i }), h = lines.length * LINE;
      if (self) {
        g.append(svg("rect", { x: mid - half, y: y + 6, width: half * 2, height: h + 18, rx: 6 }), lettering(lines, mid, y + LINE + 13, F), badge(mid, y + 6, i + 1));
        y += h + 40;
      } else {
        var d = a < b ? 1 : -1, line = y + h + 15;
        g.append(svg("rect", { class: "dg-backing", x: mid - half + 4, y: y - 1, width: half * 2 - 8, height: h + 3 }), lettering(lines, mid, y + F, F),
          svg("path", { d: "M" + a + " " + line + "H" + (b - d * 9), class: "dg-line" }),
          svg("path", { d: "M" + b + " " + line + "l" + (-d * 11) + " -5.5v11z", class: "dg-head" }));
        if (i === at) g.append(packet("M" + a + " " + line + "H" + (b - d * 6)));
        g.append(badge((a + b) / 2, line, i + 1));
        y = line + 20;
      }
      rows.append(g);
    });
    var pic = svg("svg", { width: W, height: y, viewBox: "0 0 " + W + " " + y, role: "img", "aria-labelledby": id });
    spec.lanes.forEach(function (l, i) {
      pic.append(svg("path", { d: "M" + x(i) + " " + headH + "V" + y, class: "dg-lane" }),
        svg("rect", { x: col * i + 4, y: 1, width: col - 8, height: headH, rx: 8, class: "dg-actor" + (RISK.test(l) ? " attack" : "") }),
        lettering(heads[i], x(i), 1 + (headH - heads[i].length * (H + 3)) / 2 + H, H, "dg-actor-name" + (RISK.test(l) ? " attack" : "")));
    });
    pic.append(rows);
    return pic;
  }

  function drawMap(spec, steps, at, W, id) {
    var F = 13, T = W > 800 ? 16 : W < 480 ? 11.5 : F, cols = 0, rows = 0, box = {}, seen = {};
    spec.nodes.forEach(function (n) { cols = Math.max(cols, n[1] + (n[5] || 1)); rows = Math.max(rows, n[2] + 1); });
    var col = W / cols, gapX = W < 480 ? 32 : W > 800 ? 100 : 66, boxH = W > 800 ? 72 : 54, row = boxH + 58, top = spec.zones ? 26 : 6;
    var H = top + rows * row - (row - boxH) + (spec.zones ? 18 : 6);
    var pic = svg("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img", "aria-labelledby": id });
    spec.nodes.forEach(function (n) {
      box[n[0]] = { x: n[1] * col + gapX / 2, y: top + n[2] * row, w: col * (n[5] || 1) - gapX, h: boxH };
    });
    (spec.zones || []).forEach(function (z) {
      var zx = z[1] * col + 3, zy = top + z[2] * row - 22;
      pic.append(svg("rect", { x: zx, y: zy, width: z[3] * col - 6, height: z[4] * row - (row - boxH) + 34, rx: 8, class: "dg-zone" }),
        svg("text", { x: zx + 8, y: zy + 15, "font-size": 12, class: "dg-zone-name" }, [z[0]]));
    });
    var edges = {}, first = {};
    steps.forEach(function (s, i) {
      s[0].split(" ").forEach(function (part) {
        (part.indexOf(">") > 0 ? edges : seen)[part] = Math.max(i === at ? 1e3 : i < at ? i : -1, (part in (part.indexOf(">") > 0 ? edges : seen)) ? (part.indexOf(">") > 0 ? edges : seen)[part] : -1);
        if (!(part in first)) first[part] = i;
        if (i === at) part.split(">").forEach(function (nid) { box[nid].now = true; });
      });
    });
    var tone = steps[at][3] || "";
    Object.keys(edges).forEach(function (key) {
      var ids = key.split(">"), a = box[ids[0]], b = box[ids[1]];
      var ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
      if (a.w !== b.w && a.y !== b.y) { if (a.w > b.w) ax = bx; else bx = ax; } // straight line between boxes of different width
      var dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      var pair = edges[ids[1] + ">" + ids[0]] !== undefined;
      if (pair) { ax -= uy * 7; bx -= uy * 7; ay += ux * 7; by += ux * 7; }
      function edgeOf(r) { return Math.min(ux ? r.w / 2 / Math.abs(ux) : 1e9, uy ? r.h / 2 / Math.abs(uy) : 1e9) + 3; }
      var sx = ax + ux * edgeOf(a), sy = ay + uy * edgeOf(a), ex = bx - ux * edgeOf(b), ey = by - uy * edgeOf(b);
      if (a.w > b.w && ax === bx) sy = ay + uy * (a.h / 2 + 3);
      if (b.w > a.w && ax === bx) ey = by - uy * (b.h / 2 + 3);
      var state = edges[key] === 1e3 ? "now " + tone : edges[key] >= 0 ? "past" : "next";
      var g = svg("g", { class: "dg-step " + state });
      var px = -uy * 5.5, py = ux * 5.5;
      g.append(svg("path", { d: "M" + sx + " " + sy + "L" + (ex - ux * 9) + " " + (ey - uy * 9), class: "dg-line" }),
        svg("path", { d: "M" + ex + " " + ey + "L" + (ex - ux * 11 + px) + " " + (ey - uy * 11 + py) + "L" + (ex - ux * 11 - px) + " " + (ey - uy * 11 - py) + "z", class: "dg-head" }));
      if (edges[key] === 1e3 && Math.hypot(ex - sx, ey - sy) > 40) g.append(packet("M" + sx + " " + sy + "L" + ex + " " + ey));
      var gap = Math.hypot(ex - sx, ey - sy), off = gap < 44 ? 13 : pair ? 11 : 0; // beside short or doubled arrows
      var side = pair ? -1 : uy > 0 ? 1 : -1; // outside a pair, above a single level arrow
      if (!pair && Math.abs(uy) < .1) side = ux > 0 ? 1 : -1;
      g.append(badge((sx + ex) / 2 - ux * 2 + uy * off * side, (sy + ey) / 2 - uy * 2 - ux * off * side, (edges[key] === 1e3 ? at : first[key]) + 1));
      pic.append(g);
    });
    spec.nodes.forEach(function (n) {
      var b = box[n[0]], lines = wrap(n[3], b.w - 6, T, true);
      pic.append(svg("g", { class: "dg-node " + (n[4] || "") + (b.now ? " now " + (tone ? "tone-" + tone : "") : "") }, [
        svg("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 8 }),
        lettering(lines, b.x + b.w / 2, b.y + (b.h - lines.length * (T + 3)) / 2 + T, T)]));
    });
    return pic;
  }

  function diagram(fig) {
    var spec = JSON.parse(fig.dataset.spec), view = 0, at = 0, timer = 0, width = 0;
    fig.removeAttribute("data-spec");
    var id = "dg" + (++serial), caption = fig.querySelector("figcaption"), text = fig.querySelector(".dg-text");
    caption.id = id;
    text.open = false;
    var canvas = el("div", { class: "dg-canvas" });
    var where = el("span", { class: "dg-where" });
    var label = el("strong"), detail = el("span");
    var note = el("p", { class: "dg-note", "aria-live": "polite" }, [where, label, detail]);
    var back = el("button", { type: "button", text: "Back", onclick: function () { stop(); go(at - 1); } });
    var next = el("button", { type: "button", class: "dg-next", text: "Next", onclick: function () { stop(); go(at + 1 < steps().length ? at + 1 : 0); } });
    var play = el("button", { type: "button", text: "Play", onclick: function () { if (timer) return stop(); if (at + 1 >= steps().length) go(0); start(); } });
    var controls = el("div", { class: "filter-buttons dg-controls", role: "group", "aria-label": "Steps" }, [back, next, play]);
    var scrub = el("input", { type: "range", min: 1, value: 1, class: "dg-scrub", "aria-label": "Step", oninput: function () { stop(); go(+scrub.value - 1); } });
    controls.append(scrub);
    var grow = el("button", { type: "button", class: "dg-grow", text: "Enlarge", onclick: function () { enlarge(fig, grow); } });
    function steps() { return spec.views[view].steps; }
    function start() {
      play.textContent = "Pause";
      note.setAttribute("aria-live", "off");
      timer = setInterval(function () { if (at + 1 < steps().length) go(at + 1); if (at + 1 >= steps().length) stop(); }, 2800);
    }
    function stop() { clearInterval(timer); timer = 0; play.textContent = "Play"; note.setAttribute("aria-live", "polite"); }
    function draw() {
      if (!width) return;
      var pic = (spec.lanes ? drawLanes : drawMap)(spec, steps(), at, width, id);
      canvas.replaceChildren(pic);
      var move = pic.querySelectorAll("animateMotion");
      move.forEach(function (m) { if (m.beginElement) m.beginElement(); });
      if (spec.lanes) pic.querySelectorAll("[data-i]").forEach(function (g) {
        g.addEventListener("click", function () { stop(); go(+g.dataset.i); });
      });
    }
    function go(i) {
      at = Math.max(0, i);
      var s = steps()[at], last = at + 1 >= steps().length;
      scrub.max = steps().length;
      scrub.value = at + 1;
      scrub.setAttribute("aria-valuetext", "Step " + (at + 1) + " of " + steps().length);
      where.textContent = (at + 1) + " of " + steps().length;
      label.textContent = s[spec.lanes ? 2 : 1];
      detail.textContent = s[spec.lanes ? 3 : 2];
      note.className = "dg-note " + (s[spec.lanes ? 4 : 3] || "");
      back.disabled = at === 0;
      next.textContent = last ? "Start again" : "Next";
      draw();
    }
    var tabs = [];
    if (spec.views.length > 1) {
      var group = el("div", { class: "filter-buttons dg-views", role: "group", "aria-label": "Version" });
      tabs = spec.views.map(function (v, i) {
        var b = el("button", { type: "button", text: v.name, "aria-pressed": i === 0, onclick: function () {
          stop(); view = i;
          tabs.forEach(function (t, j) { t.setAttribute("aria-pressed", j === i); });
          go(0);
        } });
        group.append(b);
        return b;
      });
      caption.after(group);
    }
    text.before(canvas, note, controls);
    if (window.HTMLDialogElement) fig.append(grow);
    fig.addEventListener("keydown", function (e) {
      if (e.target.tagName === "SUMMARY" || e.target === scrub) return;
      if (e.key === "ArrowRight" && at + 1 < steps().length) { stop(); go(at + 1); e.preventDefault(); }
      if (e.key === "ArrowLeft" && at > 0) { stop(); go(at - 1); e.preventDefault(); }
    });
    fig.classList.add("dg-live");
    go(0);
    new ResizeObserver(function (entries) {
      var w = Math.floor(entries[0].contentRect.width);
      if (w && w !== width) { width = w; draw(); }
    }).observe(canvas);
    // Text is measured before it is drawn, so draw again once the font is in.
    if (document.fonts) Promise.all([document.fonts.load("13px Merriweather"), document.fonts.load("700 13px Merriweather")]).then(draw, function () {});
  }
  // Moves the figure into a dialog, so it keeps its step, and puts it back on close.
  function enlarge(fig, button) {
    var open = fig.closest("dialog");
    if (open) return open.close();
    var place = el("div");
    place.style.height = fig.offsetHeight + "px";
    var box = el("dialog", { class: "dg-dialog", "aria-label": fig.querySelector("figcaption").textContent, onclick: function (e) { if (e.target === box) box.close(); },
      onclose: function () { place.replaceWith(fig); box.remove(); button.textContent = "Enlarge"; button.focus({ preventScroll: true }); } });
    fig.replaceWith(place);
    box.append(fig);
    document.body.append(box);
    box.showModal();
    button.textContent = "Close";
    button.focus();
  }
  function drawAll(root) {
    root.querySelectorAll("figure[data-spec]").forEach(diagram);
    root.querySelectorAll("figure[data-lab]").forEach(function (f) { if (window.interviewLab) window.interviewLab(f); });
  }

  window.interviewDraw = drawAll;
  document.addEventListener("DOMContentLoaded", function () { // after interview-labs.js has run
    var notes = document.querySelector("[data-notes]"), rows = document.querySelectorAll("[data-topic]"), drill = document.querySelector("[data-drill]");
    if (notes) topicPage(notes);
    if (rows.length) indexPage(rows);
    if (drill) drillPage(drill);
  });
})();
