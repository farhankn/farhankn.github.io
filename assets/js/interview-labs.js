// The small demos in the interview notes. Each one fills a <figure data-lab="name">.
// Everything runs in the page: nothing typed here is sent or saved.
(function () {
  "use strict";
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
  function field(label, input) {
    if (input.type !== "range" && input.type !== "checkbox") input.classList.add("form-control");
    return el("label", { class: "lab-field" }, input.type === "checkbox" ? [input, " " + label] : [label, input]);
  }
  function text(value, max) { return el("input", { type: "text", value: value, maxlength: max || 60, autocomplete: "off", spellcheck: "false", autocapitalize: "off" }); }
  function pick(options) { return el("select", {}, options.map(function (o) { return el("option", { value: o, text: o }); })); }
  function range(min, max, value) { return el("input", { type: "range", min: min, max: max, value: value }); }
  function out() { return el("div", { class: "lab-out", role: "status" }); }
  function verdict(good, message) { return el("p", { class: "lab-verdict " + (good ? "defend" : "attack"), text: message }); }
  function facts(rows) {
    var dl = el("dl", { class: "lab-facts" });
    rows.forEach(function (r) { var dd = el("dd"); dd.append(r[1]); dl.append(el("dt", { text: r[0] }), dd); });
    return dl;
  }
  function code(t) { return el("code", { text: t }); }
  function live(fig, inputs, run) {
    inputs.forEach(function (i) { i.addEventListener("input", run); });
    run();
  }
  function hex(buf) { return Array.from(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, "0"); }).join(""); }
  var bytes = function (s) { return new TextEncoder().encode(s); };

  var labs = {
    ttl: function (fig) {
      var input = el("input", { type: "number", min: 1, max: 255, value: 122, inputmode: "numeric" }), o = out();
      fig.append(field("TTL received", input), o);
      live(fig, [input], function () {
        var t = +input.value;
        if (!Number.isInteger(t) || t < 1 || t > 255) return o.replaceChildren(el("p", { text: "Enter a whole number from 1 to 255." }));
        var start = t <= 64 ? 64 : t <= 128 ? 128 : 255;
        var who = { 64: "Linux, macOS or another Unix", 128: "Windows", 255: "a router or other network device" }[start];
        o.replaceChildren(verdict(true, "Probably " + who + "."), facts([["Likely start", String(start)], ["Hops away", start + " − " + t + " = " + (start - t)]]),
          el("p", { class: "lab-note", text: "Only a hint: the starting TTL is a setting anyone can change." }));
      });
    },

    origin: function (fig) {
      var a = text("https://app.example.com/login", 200), b = text("https://app.example.com:8443/api", 200), o = out();
      fig.append(field("First URL", a), field("Second URL", b), o);
      live(fig, [a, b], function () {
        var u;
        try { u = [new URL(a.value.trim()), new URL(b.value.trim())]; } catch (e) { u = null; }
        if (!u || !u.every(function (x) { return /^https?:$/.test(x.protocol); })) return o.replaceChildren(el("p", { text: "Enter two full URLs that start with http:// or https://." }));
        var port = function (x) { return x.port || (x.protocol === "https:" ? "443" : "80"); };
        var rows = [["Scheme", u[0].protocol.slice(0, -1), u[1].protocol.slice(0, -1)], ["Host", u[0].hostname, u[1].hostname], ["Port", port(u[0]), port(u[1])]];
        var same = rows.every(function (r) { return r[1] === r[2]; });
        o.replaceChildren(verdict(same, same ? "Same origin. Scripts on one can read the other." : "Different origins. The browser hides responses unless CORS allows it."),
          facts(rows.map(function (r) { return [r[0], r[1] === r[2] ? r[1] + " on both" : r[1] + " and " + r[2] + ": different"]; })),
          el("p", { class: "lab-note", text: "The path never counts." }));
      });
    },

    samesite: function (fig) {
      var s = pick(["Lax", "Strict", "None; Secure", "None"]), o = out();
      var r = pick(["Clicking a link on another site", "A form POST from another site", "An image or fetch() on another site", "Any request from the same site"]);
      fig.append(field("Cookie setting: SameSite", s), field("Request", r), o);
      live(fig, [s, r], function () {
        var k = r.selectedIndex, sent, why;
        if (s.value === "None") { sent = false; why = "Browsers reject SameSite=None without Secure, so the cookie is never stored."; }
        else if (k === 3) { sent = true; why = "SameSite only limits requests that come from other sites. A subdomain counts as the same site, so a takeover there still matters."; }
        else if (s.value === "None; Secure") { sent = true; why = "The cookie goes everywhere over HTTPS, so you need CSRF tokens. Some browsers also block third-party cookies."; }
        else if (s.value === "Strict") { sent = false; why = "Never sent from another site. Even a normal link arrives logged out."; }
        else { sent = k === 0; why = k === 0 ? "Lax allows top-level GET navigation. That is why a GET must never change anything." : "Lax blocks this, which stops the classic CSRF attack."; }
        o.replaceChildren(el("p", { class: "lab-verdict " + (sent ? "" : "defend"), text: sent ? "Cookie sent" : "Cookie not sent" }), el("p", { text: why }));
      });
    },

    sqli: function (fig) {
      var users = [["alice", "user", 1], ["bob", "user", 1], ["admin", "admin", 1], ["mallory", "user", 0]];
      var input = text("alice", 60), o = out();
      var tries = el("div", { class: "filter-buttons" }, ["alice", "' OR '1'='1' -- ", "admin' -- ", "O'Brien"].map(function (v) {
        return el("button", { type: "button", text: v.trim(), onclick: function () { input.value = v; run(); } });
      }));
      fig.append(field("Username", input), tries, o);
      // Just enough SQL to be honest: comparisons, AND, OR and comments.
      function query(where) {
        var tokens = [], rx = /\s*(?:(--(?:\s.*|$))|('(?:[^']|'')*')|(\d+)|([a-z_]+)|(=))/gyi, m, pos = 0;
        while (pos < where.length) {
          rx.lastIndex = pos;
          m = rx.exec(where);
          if (!m) { if (!where.slice(pos).trim()) break; throw 0; }
          pos = rx.lastIndex;
          if (m[1]) break;
          tokens.push(m[2] ? { v: m[2].slice(1, -1).replace(/''/g, "'") } : m[3] ? { v: +m[3] } : m[4] ? { w: m[4].toLowerCase() } : { eq: 1 });
        }
        var i = 0;
        function value(row) {
          var t = tokens[i++];
          if (!t || t.eq) throw 0;
          if ("v" in t) return t.v;
          if (t.w === "username") return row[0];
          if (t.w === "active") return row[2];
          throw 0;
        }
        function compare(row) { var a = value(row); if (tokens[i] && tokens[i].eq) { i++; return String(a) === String(value(row)); } return !!+a; }
        function and(row) { var r = compare(row); while (tokens[i] && tokens[i].w === "and") { i++; r = compare(row) && r; } return r; }
        return users.filter(function (row) {
          i = 0;
          var r = and(row);
          while (tokens[i] && tokens[i].w === "or") { i++; r = and(row) || r; }
          if (i < tokens.length) throw 0;
          return r;
        });
      }
      function names(rows) { return rows.length ? rows.map(function (r) { return r[0] + " (" + r[1] + ")"; }).join(", ") : "no rows"; }
      function run() {
        var v = input.value, joined;
        var sql = el("code", {}, ["SELECT username, role FROM users WHERE username = '", el("mark", { text: v }), "' AND active = 1"]);
        try { joined = names(query("username = '" + v + "' AND active = 1")); }
        catch (e) { joined = "Syntax error. The quote broke out of the string, which is the first sign of a hole. (This toy knows only =, AND, OR and comments.)"; }
        var safe = users.filter(function (r) { return r[0] === v && r[2]; });
        o.replaceChildren(
          el("h4", { text: "Joined strings" }), el("pre", {}, [sql]), el("p", { text: "Returns: " + joined }),
          el("h4", { text: "Parameterised" }), el("pre", {}, [el("code", {}, ["SELECT username, role FROM users WHERE username = ? AND active = 1\nparameter 1: ", el("mark", { text: v })])]),
          el("p", { text: "Returns: " + names(safe) + ". The input is only ever compared, never run." }));
      }
      live(fig, [input], run);
    },

    overflow: function (fig) {
      var size = range(8, 40, 12), o = out(), names = ["Non-executable stack (DEP)", "ASLR", "Stack canary", "Control-flow integrity"];
      var boxes = names.map(function () { return el("input", { type: "checkbox" }); });
      var value = el("span");
      var slider = field("Bytes written: ", size);
      slider.insertBefore(value, size);
      fig.append(slider, el("div", { class: "lab-checks" }, boxes.map(function (b, i) { return field(names[i], b); })), o);
      live(fig, [size].concat(boxes), function () {
        var n = +size.value, on = boxes.map(function (b) { return b.checked; });
        value.textContent = n;
        var cells = [["Buffer", 16]].concat(on[2] ? [["Canary", 8]] : [], [["Saved frame pointer", 8], ["Return address", 8]]);
        var stack = el("div", { class: "lab-stack" }), pos = 0, hit = {};
        cells.forEach(function (c) {
          var filled = Math.max(0, Math.min(c[1], n - pos));
          hit[c[0]] = filled;
          pos += c[1];
          var bar = el("span", { class: "lab-fill" });
          bar.style.width = filled / c[1] * 100 + "%";
          stack.append(el("div", { class: "lab-cell" + (filled && c[0] !== "Buffer" ? " attack" : "") }, [bar, el("span", { text: c[0] }), el("span", { text: filled + " of " + c[1] + " bytes" })]));
        });
        var list = [], end;
        if (n <= 16) end = verdict(true, "Fits in the buffer. Nothing is damaged.");
        else if (on[2]) end = verdict(true, "The canary changed, so the program aborts before it returns.");
        else if (!hit["Return address"]) end = verdict(false, "Neighbouring data is corrupted. The program may crash.");
        else if (hit["Return address"] < 8) end = verdict(false, "Part of the return address is overwritten. Usually a crash, though a partial overwrite can beat ASLR.");
        else end = verdict(false, "The attacker controls where the function returns.");
        if (on[2]) list.push("Learn the canary through an information leak, or use a bug that writes past it without touching it.");
        if (on[1]) list.push("Leak one pointer, then work out the rest of the layout from it.");
        list.push(on[0] ? "Reuse code already in memory: return into libc, or chain gadgets (ROP)." : "Return into shellcode placed in the buffer.");
        if (on[3]) list.push("Stay within the jumps the policy allows, or change data instead of control flow. A shadow stack stops a forged return address outright.");
        o.replaceChildren(stack, end, el("h4", { text: "What a working exploit needs" }), el("ol", {}, list.map(function (t) { return el("li", { text: t }); })));
      });
    },

    transform: function (fig) {
      var input = text("attack at dawn", 60), o = out(), key, before;
      fig.append(field("Text", input), o);
      if (!window.crypto || !crypto.subtle) return o.append(el("p", { text: "Your browser allows this only on an HTTPS page." }));
      var again = el("button", { type: "button", class: "more", text: "Encrypt again", onclick: run });
      function run() {
        var v = input.value, data = bytes(v), iv = crypto.getRandomValues(new Uint8Array(12));
        key = key || crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
        return key.then(function (k) {
          return Promise.all([crypto.subtle.digest("SHA-256", data), crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k, data)]);
        }).then(function (r) {
          if (v !== input.value) return;
          var h = new Uint8Array(r[0]), flips = 0;
          if (before) h.forEach(function (b, i) { for (var x = b ^ before.h[i]; x; x &= x - 1) flips++; });
          var changed = before && before.v !== v ? flips + " of 256 bits changed since your last edit." : "The same text always gives the same hash.";
          before = { v: v, h: h };
          o.replaceChildren(facts([
            ["Base64", el("div", {}, [code(btoa(String.fromCharCode.apply(null, data))), el("p", { text: "Encoding. No key, so anyone can reverse it." })])],
            ["SHA-256", el("div", {}, [code(hex(r[0])), el("p", { text: "Hashing. Always 256 bits and no way back. " + changed })])],
            ["AES-GCM", el("div", {}, [code(hex(r[1])), el("p", { text: "Encryption. Reversible with the key. A new random nonce makes it different every time, and the last 16 bytes detect tampering." })])]
          ]));
        });
      }
      fig.append(again);
      live(fig, [input], run);
    },

    dh: function (fig) {
      var P = 23, G = 5, a = range(2, 21, 6), b = range(2, 21, 15), o = out(), va = el("span"), vb = el("span");
      function pow(g, e) { var r = 1; while (e--) r = r * g % P; return r; }
      var fa = field("Alice’s secret a: ", a), fb = field("Bob’s secret b: ", b);
      fa.insertBefore(va, a); fb.insertBefore(vb, b);
      fig.append(fa, fb, o);
      live(fig, [a, b], function () {
        var x = +a.value, y = +b.value, A = pow(G, x), B = pow(G, y);
        va.textContent = x; vb.textContent = y;
        o.replaceChildren(facts([
          ["Alice sends", G + "^" + x + " mod " + P + " = " + A],
          ["Bob sends", G + "^" + y + " mod " + P + " = " + B],
          ["Alice computes", B + "^" + x + " mod " + P + " = " + pow(B, x)],
          ["Bob computes", A + "^" + y + " mod " + P + " = " + pow(A, y)],
          ["Eavesdropper sees", "p = 23, g = 5, " + A + " and " + B]]),
          verdict(true, "Both reach " + pow(B, x) + " without ever sending it."),
          el("p", { class: "lab-note", text: "With 22 possible secrets, an eavesdropper just tries them all. Real groups are 2048 bits or more, or an elliptic curve. The exchange also does not say who you are talking to, so it must be signed." }));
      });
    },

    modes: function (fig) {
      var W = 160, H = 120, o = el("div", { class: "lab-pictures" });
      var button = el("button", { type: "button", class: "more", text: "Use a new key", onclick: run });
      fig.append(o);
      if (!window.crypto || !crypto.subtle) return o.append(el("p", { text: "Your browser allows this only on an HTTPS page." }));
      fig.append(button, el("p", { class: "lab-note", text: "ECB encrypts equal blocks to equal blocks, so the shape survives. CBC mixes each block with the one before it, starting from a random IV. Neither detects tampering, so real systems use GCM." }));
      function canvas(name) {
        var c = el("canvas", { width: W, height: H, role: "img", "aria-label": name });
        o.append(el("div", {}, [c, el("span", { text: name })]));
        return c.getContext("2d", { willReadFrequently: true });
      }
      function paint(ctx, data) { // alpha is encrypted too, but shown as solid
        var img = ctx.createImageData(W, H);
        img.data.set(data.subarray(0, W * H * 4));
        for (var i = 3; i < img.data.length; i += 4) img.data[i] = 255;
        ctx.putImageData(img, 0, 0);
      }
      var plain = canvas("Original"), ecb = canvas("ECB"), cbc = canvas("CBC");
      plain.fillStyle = "#fff"; plain.fillRect(0, 0, W, H);
      plain.lineWidth = 12; plain.strokeStyle = "#17365c";
      plain.beginPath(); plain.moveTo(56, 60); plain.lineTo(56, 40); plain.arc(80, 40, 24, Math.PI, 0); plain.lineTo(104, 60); plain.stroke();
      plain.fillStyle = "#038252"; plain.fillRect(40, 56, 80, 52);
      plain.fillStyle = "#fff"; plain.fillRect(76, 72, 8, 22);
      var raw = plain.getImageData(0, 0, W, H).data;
      function run() {
        crypto.subtle.generateKey({ name: "AES-CBC", length: 128 }, false, ["encrypt"]).then(function (k) {
          var enc = function (iv, d) { return crypto.subtle.encrypt({ name: "AES-CBC", iv: iv }, k, d).then(function (b) { return new Uint8Array(b); }); };
          // Web Crypto has no ECB. One block of CBC with a zero IV is the same thing.
          var memo = {}, zero = new Uint8Array(16), jobs = [];
          for (var i = 0; i < raw.length; i += 16) {
            var block = raw.slice(i, i + 16), id = block.join();
            jobs.push(memo[id] = memo[id] || enc(zero, block));
          }
          return Promise.all([Promise.all(jobs), enc(crypto.getRandomValues(new Uint8Array(16)), raw)]);
        }).then(function (r) {
          var all = new Uint8Array(raw.length);
          r[0].forEach(function (b, i) { all.set(b.subarray(0, 16), i * 16); });
          paint(ecb, all);
          paint(cbc, r[1]);
        });
      }
      run();
    },

    exfil: function (fig) {
      var input = text("db_password=hunter2", 120), o = out();
      fig.append(field("Secret", input), o);
      function base32(data) {
        var abc = "abcdefghijklmnopqrstuvwxyz234567", bits = "", s = "";
        data.forEach(function (b) { bits += b.toString(2).padStart(8, "0"); });
        for (var i = 0; i < bits.length; i += 5) s += abc[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
        return s;
      }
      function entropy(s) {
        var n = {}, e = 0;
        for (var c of s) n[c] = (n[c] || 0) + 1;
        Object.keys(n).forEach(function (c) { var p = n[c] / s.length; e -= p * Math.log2(p); });
        return e;
      }
      live(fig, [input], function () {
        var enc = base32(bytes(input.value)), parts = enc.match(/.{1,30}/g) || [];
        if (!enc) return o.replaceChildren(el("p", { text: "Type a secret to encode." }));
        o.replaceChildren(el("pre", {}, [code(parts.map(function (p, i) { return i + "." + p + ".exfil.example"; }).join("\n"))]),
          facts([["Lookups", parts.length + " for " + bytes(input.value).length + " bytes"], ["Name entropy", entropy(enc).toFixed(1) + " bits per character. The label “mail” scores 2.0, but short names always score low, so compare names of similar length."]]),
          el("p", { class: "lab-note", text: "What gives it away: long random-looking labels, and many different names under one domain." }));
      });
    },

    redos: function (fig) {
      var n = range(1, 22, 8), o = out(), v = el("span"), f = field("Number of a’s: ", n);
      f.insertBefore(v, n);
      fig.append(f, o);
      function nested(len) { // ^(a+)+$ : every way of cutting the run into groups is tried
        var steps = 0;
        (function group(pos) {
          for (var end = len; end > pos; end--) { steps++; group(end); }
        })(0);
        return steps;
      }
      live(fig, [n], function () {
        var len = +n.value, bad = nested(len);
        v.textContent = len;
        o.replaceChildren(el("p", {}, ["Input: ", code("a".repeat(len) + "!")]), facts([
          ["^a+$", len + (len === 1 ? " attempt" : " attempts") + ". Adds one for each extra a."],
          ["^(a+)+$", bad.toLocaleString("en-GB") + (bad === 1 ? " attempt" : " attempts") + ". Doubles for each extra a."]]),
          el("p", { class: "lab-note", text: "At this rate, 40 a’s would need about a trillion attempts. The fix is one quantifier, a length limit, or an engine without backtracking such as RE2. Counts are the ways to match the a’s, all of which fail at “!”." }));
      });
    },

    shift: function (fig) {
      var input = text("Attack at dawn", 60), k = range(1, 25, 3), o = out(), v = el("span"), f = field("Key: ", k);
      f.insertBefore(v, k);
      function shift(s, n) { return s.replace(/[a-z]/gi, function (c) { var b = c < "a" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + n + 26) % 26 + b); }); }
      fig.append(field("Message", input), f, o);
      live(fig, [input, k], function () {
        var c = shift(input.value, +k.value), open = o.querySelector("details");
        v.textContent = k.value;
        var all = el("details", {}, [el("summary", { text: "Try all 25 keys" }), el("ol", { class: "lab-keys" }, Array.from({ length: 25 }, function (_, i) {
          return el("li", { class: i + 1 === +k.value ? "now" : "", text: shift(c, -(i + 1)) });
        }))]);
        all.open = !!(open && open.open);
        o.replaceChildren(el("p", {}, ["Encrypted: ", code(c)]), all);
      });
    }
  };

  window.interviewLab = function (fig) {
    var name = fig.dataset.lab;
    fig.removeAttribute("data-lab");
    if (labs[name]) labs[name](fig);
  };
})();
