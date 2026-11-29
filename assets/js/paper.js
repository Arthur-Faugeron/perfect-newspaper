/* PERFECT: renders the week's editions from editions/*.js.
   Routes:  #/                      latest front page
            #/2026-11-29            front page of that day
            #/2026-11-29/finance    one topic of that day                    */
(function () {
  "use strict";

  var SECTIONS = [
    { id: "technology",  name: "Technology" },
    { id: "ai",          name: "AI" },
    { id: "economics",   name: "Economics" },
    { id: "finance",     name: "Finance" },
    { id: "health",      name: "Health" },
    { id: "geopolitics", name: "Geopolitics" },
    { id: "science",     name: "Science" },
    { id: "jobs",        name: "Jobs" },
    { id: "culture",     name: "Culture" },
    { id: "funfacts",    name: "Fun Facts" }
  ];
  var META = {};
  SECTIONS.forEach(function (s, i) { s.order = i; META[s.id] = s; });

  var DESK = [
    { name: "One Company A Day", short: "OCAD", url: "https://arthur-faugeron.github.io/OCAD/", data: "https://arthur-faugeron.github.io/OCAD/reports.json",
      what: "One institutional-grade equity report a day, across twenty-six sectors.",
      latest: function (d) { var r = d.latest; return r && { title: r.label, sub: r.series + ", " + r.dateLabel, href: "https://arthur-faugeron.github.io/OCAD/" + r.href }; } },
    { name: "Literature Review", url: "https://arthur-faugeron.github.io/literature-review/", data: "https://arthur-faugeron.github.io/literature-review/library.json",
      what: "Academic papers in finance and economics, read closely and challenged.",
      latest: function (d) { var p = d.latest; return p && { title: p.title, sub: p.series + ", " + p.dateAddedLabel, href: "https://arthur-faugeron.github.io/literature-review/" + p.reviewHref }; } }
  ];

  var DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
                "August", "September", "October", "November", "December"];
  var NUMBER_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
  var ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

  // Row patterns below the fold. Equal splits (3+3, 2+2+2) are left out on
  // purpose: a broadsheet is never a spreadsheet.
  var PATTERNS = {
    1: [[6]],
    2: [[4, 2], [2, 4]],
    3: [[3, 2, 1], [1, 3, 2], [2, 3, 1], [3, 1, 2], [2, 1, 3], [1, 2, 3]],
    4: [[2, 1, 2, 1], [1, 2, 2, 1], [3, 1, 1, 1], [2, 2, 1, 1], [1, 1, 2, 2], [1, 2, 1, 2]]
  };

  var INK = "#172A3A", CAMEL = "#C8AE82", TWEED = "#6B5744";
  var HAND = '"PF Hand", "Caveat", cursive';

  var manifest = window.PERFECT_MANIFEST || { editions: [] };
  window.PERFECT_EDITIONS = window.PERFECT_EDITIONS || {};
  var page = document.getElementById("page");
  var figures = {};

  /* ---------- helpers ---------- */

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function parseDate(iso) { var p = iso.split("-").map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
  function weekdayIndex(d) { return (d.getUTCDay() + 6) % 7; }
  function longDate(iso) {
    var d = parseDate(iso);
    return DAYS[weekdayIndex(d)] + ", " + MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear();
  }
  function shortDate(iso) { if (!iso) return ""; var d = parseDate(iso); return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()].slice(0, 3); }
  function firstSentence(t) { var m = String(t).match(/^.*?[.!?](\s|$)/); return m ? m[0].trim() : t; }
  function hash(str) { var h = 0; for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0; return h; }
  function stories(n) { return (n < NUMBER_WORDS.length ? NUMBER_WORDS[n] : String(n)) + (n === 1 ? " story" : " stories"); }
  function sectionHref(date, id) { return "#/" + date + "/" + id; }
  function frontHref(date) { return "#/" + date; }
  function link(url, text) {
    if (!url) return esc(text);
    return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + "</a>";
  }
  // Each story is compiled from several outlets; old single-source items still render.
  function srcList(h) {
    if (h.sources && h.sources.length) return h.sources;
    return h.source ? [{ name: h.source, url: h.url }] : [];
  }
  function srcNames(h) { return srcList(h).slice(0, 2).map(function (x) { return x.name; }).join(", "); }
  function srcLine(h) {
    var seen = {};
    var parts = srcList(h).filter(function (x) {
      var k = String(x.name).toLowerCase();
      return seen[k] ? false : (seen[k] = true);
    }).map(function (x) {
      return link(x.url, x.name) + (x.paywall ? ' <span class="pw">subscription</span>' : "");
    });
    if (!parts.length) return "";
    var joined = parts.length === 1 ? parts[0] : parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
    return '<p class="src">' + (parts.length > 1 ? "Compiled from " : "From ") + joined +
      (h.published ? ". " + shortDate(h.published) : "") + "</p>";
  }

  function ranked(sections) {
    return sections.slice().sort(function (a, b) { return (b.weight - a.weight) || (META[a.id].order - META[b.id].order); });
  }
  function rankedItems(items) {
    return items.map(function (h, i) { return { h: h, i: i }; })
      .sort(function (a, b) { return ((b.h.weight || 1) - (a.h.weight || 1)) || (a.i - b.i); })
      .map(function (x) { return x.h; });
  }
  function sectionFigure(s) {
    var withFig = rankedItems(s.hotlines).filter(function (h) { return h.figure; });
    return withFig.length ? withFig[0].figure : null;
  }

  /* Pack a ranked list into rows of six columns. The most important item in
     each row always gets the widest slot; where that slot sits changes from
     row to row and from day to day. */
  function pack(items, seed, weightOf) {
    var rows = [], queue = items.slice(), r = 0;
    while (queue.length) {
      var n = queue.length, len;
      if (n <= 3) len = n;
      else if (n === 4) len = (seed + r) % 2 ? 4 : 2;
      else len = weightOf(queue[0]) >= 4 ? ((seed + r) % 2 ? 2 : 3) : ((seed + r) % 2 ? 3 : 4);
      if (n - len === 1 && len < 4) len += 1;
      if (len > 4) len = 4;
      var options = PATTERNS[len];
      var pattern = options[(seed + r * 7) % options.length];
      var take = queue.splice(0, len);
      var bySize = pattern.map(function (w, idx) { return { w: w, idx: idx }; }).sort(function (a, b) { return (b.w - a.w) || (a.idx - b.idx); });
      var row = new Array(len);
      bySize.forEach(function (slot, k) { row[slot.idx] = { item: take[k], span: slot.w }; });
      rows.push(row);
      r++;
    }
    return rows;
  }

  /* ---------- loading ---------- */

  var loading = {};
  function loadEdition(entry) {
    if (window.PERFECT_EDITIONS[entry.date]) return Promise.resolve(window.PERFECT_EDITIONS[entry.date]);
    if (loading[entry.date]) return loading[entry.date];
    loading[entry.date] = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = entry.file + "?n=" + entry.number + "&t=" + encodeURIComponent(entry.published_at || "");
      s.onload = function () { var ed = window.PERFECT_EDITIONS[entry.date]; ed ? resolve(ed) : reject(new Error("edition file had no content")); };
      s.onerror = function () { reject(new Error("could not load " + entry.file)); };
      document.head.appendChild(s);
    });
    return loading[entry.date];
  }

  /* ---------- hand-drawn figures (rough.js) ---------- */

  var figCount = 0;
  function floatFig(html) { return html ? '<div class="fig-float">' + html + "</div>" : ""; }

  function figurePlaceholder(fig, seed) {
    if (!fig || !window.rough) return "";
    var id = "fig" + (++figCount);
    figures[id] = { fig: fig, seed: seed };
    return '<figure class="figure" data-fig="' + id + '">' +
      '<p class="fig-title">' + esc(fig.title || "") + "</p>" +
      '<svg viewBox="0 0 520 260" role="img" aria-label="' + esc(fig.title || "Chart") + '"></svg>' +
      (fig.source ? "<figcaption>Data: " + esc(fig.source) + "</figcaption>" : "") + "</figure>";
  }

  function svgText(svg, x, y, text, opts) {
    var t = document.createElementNS("http://www.w3.org/2000/svg", "text");
    t.setAttribute("x", x); t.setAttribute("y", y);
    t.setAttribute("text-anchor", (opts && opts.anchor) || "middle");
    t.setAttribute("fill", (opts && opts.color) || INK);
    t.setAttribute("style", "font-family:" + HAND + ";font-size:" + ((opts && opts.size) || 17) + "px;font-weight:" + ((opts && opts.weight) || 500));
    t.textContent = text;
    svg.appendChild(t);
  }

  function fmt(v, unit) {
    var s = Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-US") : (Math.round(v * 10) / 10).toFixed(1);
    return unit === "%" ? s + "%" : s;
  }

  function drawFigure(svg, spec, seed) {
    var rc = window.rough.svg(svg);
    var W = 520, H = 260, L = 50, R = 18, T = 16, B = 36;
    var base = { roughness: 1.3, bowing: 1.2, stroke: INK, strokeWidth: 1.3, seed: seed };
    function o(extra) { var x = {}, k; for (k in base) x[k] = base[k]; for (k in extra) x[k] = extra[k]; return x; }

    if (spec.type === "bar") {
      var bars = spec.bars || [];
      var maxV = Math.max.apply(null, bars.map(function (b) { return b.value; })) * 1.25;
      var slot = (W - L - R) / bars.length, bw = Math.min(90, slot * 0.5);
      svg.appendChild(rc.line(L - 6, H - B, W - R, H - B, o({ strokeWidth: 1.6 })));
      bars.forEach(function (b, i) {
        var cx = L + slot * (i + 0.5), h = (b.value / maxV) * (H - B - T);
        svg.appendChild(rc.rectangle(cx - bw / 2, H - B - h, bw, h, o({
          fill: b.highlight ? INK : CAMEL, fillStyle: b.highlight ? "cross-hatch" : "hachure",
          hachureGap: b.highlight ? 7 : 6, fillWeight: 1.2, seed: seed + i + 1 })));
        svgText(svg, cx, H - B - h - 8, fmt(b.value, spec.unit), { size: 21, weight: 700 });
        svgText(svg, cx, H - 12, b.label, { size: 17 });
      });
      (spec.annotations || []).forEach(function (a, k) {
        var idx = bars.map(function (b) { return b.label; }).indexOf(a.x);
        if (idx < 0) return;
        var b = bars[idx], cx = L + slot * (idx + 0.5), top = H - B - (b.value / maxV) * (H - B - T);
        var right = cx + bw / 2 + 110 < W;
        var tx = right ? cx + bw / 2 + 24 : cx - bw / 2 - 24;
        svg.appendChild(rc.line(tx + (right ? 4 : -4), top + 34, cx + (right ? bw / 2 + 3 : -bw / 2 - 3), top + 16, o({ stroke: TWEED, seed: seed + 40 + k })));
        svgText(svg, tx + (right ? 6 : -6), top + 52, a.text, { color: TWEED, size: 19, weight: 700, anchor: right ? "start" : "end" });
      });
      return;
    }

    var pts = (spec.series && spec.series[0] && spec.series[0].points) || [];
    if (!pts.length) return;
    var isDate = spec.x === "date";
    var xs = pts.map(function (p, i) { return isDate ? parseDate(p[0]).getTime() : i; });
    var ys = pts.map(function (p) { return p[1]; });
    var xmin = Math.min.apply(null, xs), xmax = Math.max.apply(null, xs);
    var ymin = spec.yMin != null ? spec.yMin : Math.min.apply(null, ys);
    var ymax = spec.yMax != null ? spec.yMax : Math.max.apply(null, ys);
    if (isDate) { xmin -= 8 * 86400000; xmax += 2 * 86400000; } else { xmin -= 0.35; xmax += 0.35; }
    function X(v) { return L + (v - xmin) / (xmax - xmin || 1) * (W - L - R); }
    function Y(v) { return H - B - (v - ymin) / (ymax - ymin || 1) * (H - B - T); }

    var line = pts.map(function (p, i) { return [X(xs[i]), Y(p[1])]; });
    var area = line.concat([[X(xs[xs.length - 1]), H - B], [X(xs[0]), H - B]]);
    svg.appendChild(rc.polygon(area, o({ stroke: "none", fill: CAMEL, fillStyle: "hachure", hachureGap: 7, fillWeight: 1, hachureAngle: -41 })));
    svg.appendChild(rc.line(L, T - 4, L, H - B, o({ strokeWidth: 1.4 })));
    svg.appendChild(rc.line(L, H - B, W - R + 4, H - B, o({ strokeWidth: 1.4 })));

    for (var t = 0; t <= 4; t++) {
      var v = ymin + (ymax - ymin) * t / 4, y = Y(v);
      svg.appendChild(rc.line(L - 5, y, L + 3, y, o({ roughness: 0.8, seed: seed + 60 + t })));
      svgText(svg, L - 9, y + 5, fmt(v, spec.unit), { anchor: "end", size: 15 });
    }
    if (isDate) {
      var d1 = new Date(xmax), m = new Date(xmin), lastX = -99;
      m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1));
      while (m.getTime() <= d1.getTime()) {
        var mx = X(m.getTime());
        if (mx - lastX > 36) { svgText(svg, mx, H - 12, MONTHS[m.getUTCMonth()].slice(0, 3), { size: 15 }); lastX = mx; }
        svg.appendChild(rc.line(mx, H - B - 3, mx, H - B + 4, o({ roughness: 0.6, seed: seed + m.getUTCMonth() })));
        m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1));
      }
    } else {
      pts.forEach(function (p, i) { svgText(svg, X(i), H - 12, p[0], { size: 15 }); });
    }

    svg.appendChild(rc.linearPath(line, o({ strokeWidth: 2.6, roughness: 1.1, seed: seed + 7 })));
    line.forEach(function (p, i) {
      svg.appendChild(rc.circle(p[0], p[1], 8, o({ fill: INK, fillStyle: "solid", strokeWidth: 1, roughness: 0.6, seed: seed + 80 + i })));
    });

    // Annotations: try a few spots around the point and keep the one with the
    // most clearance from the line, preferring empty space above it.
    function lineYAt(x) {
      if (x <= line[0][0]) return line[0][1];
      for (var j = 1; j < line.length; j++) {
        if (x <= line[j][0]) {
          var f = (x - line[j - 1][0]) / (line[j][0] - line[j - 1][0] || 1);
          return line[j - 1][1] + f * (line[j][1] - line[j - 1][1]);
        }
      }
      return line[line.length - 1][1];
    }
    var placed = [];
    (spec.annotations || []).forEach(function (a, k) {
      var i = pts.map(function (p) { return p[0]; }).indexOf(a.x);
      if (i < 0) return;
      var px = line[i][0], py = line[i][1], wText = String(a.text).length * 9.4;
      var best = null;
      [-30, -46, -62, -18, 30, 46, 62].forEach(function (dy) {
        [-1, 1].forEach(function (side) {
          var x0 = side < 0 ? px - 14 - wText : px + 14, x1 = x0 + wText, ty = py + dy;
          if (x0 < L + 4 || x1 > W - 2 || ty - 16 < T - 6 || ty + 4 > H - B - 4) return;
          var clear = 999;
          for (var sx = x0; sx <= x1; sx += 6) {
            var ly = lineYAt(sx), d = ly < ty - 16 ? (ty - 16) - ly : ly > ty + 4 ? ly - (ty + 4) : 0;
            clear = Math.min(clear, d);
          }
          var hit = placed.some(function (b) { return x0 < b.x1 + 8 && x1 > b.x0 - 8 && ty - 18 < b.ty + 6 && ty + 6 > b.ty - 18; });
          var score = Math.min(clear, 40) - (dy > 0 ? 12 : 0) - Math.abs(dy) * 0.15 - (hit ? 100 : 0);
          if (!best || score > best.score) best = { score: score, x0: x0, x1: x1, ty: ty, side: side };
        });
      });
      if (!best) return;
      placed.push(best);
      var ax = best.side < 0 ? best.x1 + 2 : best.x0 - 2, ay = best.ty - 6;
      svg.appendChild(rc.line(ax, ay, px + (best.side < 0 ? -5 : 5), py + (best.ty < py ? -5 : 5), o({ stroke: TWEED, strokeWidth: 1.2, roughness: 0.9, seed: seed + 120 + k })));
      svgText(svg, best.x0, best.ty, a.text, { color: TWEED, size: 19, weight: 700, anchor: "start" });
    });
  }

  function hydrateFigures() {
    Array.prototype.forEach.call(page.querySelectorAll("figure[data-fig]"), function (el) {
      var spec = figures[el.getAttribute("data-fig")];
      var svg = el.querySelector("svg");
      if (spec && svg && !svg.childNodes.length) {
        try { drawFigure(svg, spec.fig, spec.seed); } catch (e) { el.style.display = "none"; }
      }
    });
  }

  /* ---------- chrome ---------- */

  function renderFolio(ed) {
    document.getElementById("folio").innerHTML =
      "<span>Vol. " + (ROMAN[ed.volume] || ed.volume) + " &nbsp; No. " + ed.number + "</span>" +
      "<span>Santiago, " + esc(longDate(ed.date)) + "</span>" +
      "<span>Printed daily, pulped on Mondays</span>";
  }

  function renderWeekbar(current, sectionId) {
    var bar = document.getElementById("weekbar");
    if (!manifest.week_start) { bar.innerHTML = ""; return; }
    var start = parseDate(manifest.week_start), have = {}, html = [];
    manifest.editions.forEach(function (e) { have[e.date] = e; });
    for (var i = 0; i < 7; i++) {
      var d = new Date(start.getTime() + i * 86400000), iso = d.toISOString().slice(0, 10);
      var label = DAYS[i].slice(0, 3) + " " + d.getUTCDate();
      if (have[iso]) {
        var href = sectionId ? sectionHref(iso, sectionId) : frontHref(iso);
        html.push('<a href="' + href + '"' + (iso === current ? ' class="is-current" aria-current="date"' : "") + ">" + label + "</a>");
      } else {
        html.push('<span class="is-unprinted" title="Not printed">' + label + "</span>");
      }
    }
    bar.innerHTML = html.join("");
  }

  function renderTopics(date, current) {
    var html = ['<a href="' + frontHref(date) + '"' + (!current ? ' class="is-current" aria-current="page"' : "") + ">Front page</a>"];
    SECTIONS.forEach(function (s) {
      html.push('<a href="' + sectionHref(date, s.id) + '"' + (s.id === current ? ' class="is-current" aria-current="page"' : "") + ">" + esc(s.name) + "</a>");
    });
    document.getElementById("topics").innerHTML = html.join("");
  }

  function renderBoard(markets) {
    var cells = [], seenWorld = false;
    (markets || []).slice().sort(function (a, b) { return (a.group === "chile" ? 0 : 1) - (b.group === "chile" ? 0 : 1); }).forEach(function (m) {
      var firstWorld = m.group === "world" && !seenWorld;
      if (m.group === "world") seenWorld = true;
      var inner = '<span class="board-label">' + esc(m.label) + "</span>" +
        '<span class="board-value">' + esc(m.value) + (m.unit ? '<span class="board-unit">' + esc(m.unit) + "</span>" : "") + "</span>" +
        '<span class="board-change ' + esc(m.dir || "") + '">' + esc(m.change || "") + "</span>" +
        '<span class="board-note">' + esc(m.note || "") + "</span>";
      cells.push('<div class="board-cell' + (firstWorld ? " world-first" : "") + '"' + (m.source ? ' title="' + esc(m.source) + '"' : "") + ">" +
        (m.url ? '<a href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer">' + inner + "</a>" : inner) + "</div>");
    });
    return '<section class="board" aria-label="Markets">' + cells.join("") + "</section>";
  }

  function setMasthead(compact) { document.getElementById("masthead").classList.toggle("masthead--compact", compact); }

  /* ---------- front page ---------- */

  function dateline(h, withDate) {
    var bits = [h.place ? esc(h.place) : "", withDate && h.published ? shortDate(h.published) : ""].filter(Boolean).join(", ");
    return bits ? '<span class="dateline">' + bits + ".</span> " : "";
  }

  // The topic is the only link in a front-page block.
  function topicHead(ed, s) {
    return '<p class="topic"><a href="' + sectionHref(ed.date, s.id) + '"><span class="topic-name">' + esc(META[s.id].name) +
      '</span><span class="topic-count">' + stories(s.hotlines.length) + "</span></a></p>";
  }

  function storyBlock(ed, s, span, role, seed) {
    var items = rankedItems(s.hotlines);
    var topic = topicHead(ed, s);
    var deck = s.deck ? '<p class="deck">' + esc(s.deck) + "</p>" : "";
    var fig = span >= 2 ? sectionFigure(s) : null;
    var out;

    if (s.id === "funfacts") {
      var list = items.slice(0, span >= 4 ? 6 : span === 1 ? 3 : 4).map(function (h) {
        return '<li><span class="runin">' + esc(h.headline) + ".</span> " + esc(h.summary) + "</li>";
      }).join("");
      out = '<div class="boxed">' + topic + '<h2 class="hed ' + (span >= 3 ? "hed-m" : "hed-s") + '">' + esc(s.headline) + "</h2>" +
        '<ul class="facts' + (span >= 4 ? " facts-strip" : "") + '">' + list + "</ul></div>";
      return '<article class="cell span-' + span + '">' + out + "</article>";
    }

    if (role === "lead") {
      var paras = items.slice(0, 6).map(function (h, i) {
        if (i === 0) return '<p class="dropcap">' + dateline(h, true) + esc(h.summary) + "</p>";
        return '<p><span class="runin">' + esc(h.headline) + ".</span> " + esc(i < 3 ? h.summary : firstSentence(h.summary)) + "</p>";
      });
      var body = fig
        ? '<div class="body with-fig">' + floatFig(figurePlaceholder(fig, seed)) + paras.join("") + "</div>"
        : '<div class="body cols-2">' + paras.join("") + "</div>";
      out = topic + '<h2 class="hed hed-xl">' + esc(s.headline) + "</h2>" + deck + body;
      return '<article class="cell lead span-' + span + '">' + out + "</article>";
    }

    if (span >= 3) {
      var b = items.slice(0, span >= 4 ? 5 : 3).map(function (h, i) {
        if (i === 0) return "<p>" + dateline(h, false) + esc(h.summary) + "</p>";
        if (span >= 4 && i < 3) return '<p><span class="runin">' + esc(h.headline) + ".</span> " + esc(h.summary) + "</p>";
        return '<p><span class="runin">' + esc(h.headline) + ".</span> " + esc(firstSentence(h.summary)) + "</p>";
      }).join("");
      out = topic + '<h2 class="hed hed-l">' + esc(s.headline) + "</h2>" + deck +
        (fig ? '<div class="body with-fig">' + floatFig(figurePlaceholder(fig, seed)) + b + "</div>"
             : '<div class="body cols-2">' + b + "</div>");
    } else if (span === 2) {
      var first = items[0];
      var rest = items.slice(1, fig ? 2 : 3).map(function (h) {
        return '<li><span class="brief-hed">' + esc(h.headline) + "</span>" + esc(firstSentence(h.summary)) + "</li>";
      }).join("");
      out = topic + '<h2 class="hed hed-m">' + esc(s.headline) + "</h2>" + deck + (fig ? figurePlaceholder(fig, seed) : "") +
        '<div class="body"><p>' + dateline(first, false) + esc(fig ? firstSentence(first.summary) : first.summary) + "</p></div>" +
        '<ul class="briefs">' + rest + "</ul>";
    } else {
      var briefs = items.slice(0, 3).map(function (h) {
        return '<li><span class="brief-hed">' + esc(h.headline) + '</span><span class="brief-src">' + esc(srcNames(h)) + "</span></li>";
      }).join("");
      out = '<div class="stacked">' + topic + '<h2 class="hed hed-s">' + esc(s.headline) + "</h2>" + deck + '<ul class="briefs">' + briefs + "</ul></div>";
    }
    return '<article class="cell span-' + span + '">' + out + "</article>";
  }

  function rail(ed, order) {
    var chile = [], world = [];
    order.forEach(function (s) {
      if (s.id === "funfacts") return;
      var items = rankedItems(s.hotlines);
      var c = items.filter(function (h) { return h.region === "Chile"; })[0];
      var w = items.filter(function (h) { return h.region !== "Chile"; })[0];
      if (c) chile.push({ s: s, h: c });
      if (w) world.push({ s: s, h: w });
    });
    function li(x) {
      return '<li><span class="rail-hed">' + esc(x.h.headline) + '.</span> <span class="rail-topic"><a href="' +
        sectionHref(ed.date, x.s.id) + '">' + esc(META[x.s.id].name) + "</a></span></li>";
    }
    return '<aside class="cell rail span-1" aria-label="What\'s News">' +
      '<h2 class="rail-title">What&rsquo;s News</h2>' +
      (chile.length ? '<p class="rail-group">Chile</p><ul>' + chile.slice(0, 5).map(li).join("") + "</ul>" : "") +
      (world.length ? '<p class="rail-group">World</p><ul>' + world.slice(0, 5).map(li).join("") + "</ul>" : "") +
      "</aside>";
  }

  function titleCase(s) { return String(s).replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }

  /* The two sister papers ride in the ears beside the nameplate */
  function fillEars() {
    DESK.forEach(function (d, i) {
      var el = document.getElementById("ear-" + i);
      if (!el) return;
      el.innerHTML = '<a class="ear-name" href="' + d.url + '" target="_blank" rel="noopener noreferrer"><span class="ear-long">' + esc(d.name) + "</span>" +
        (d.short ? '<span class="ear-short">' + esc(d.short) + "</span>" : "") + "</a>" +
        '<p class="ear-what">' + esc(d.what) + '</p><p class="ear-latest" id="ear-latest-' + i + '"></p>';
      if (!window.fetch) return;
      fetch(d.data, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (data) {
          var l = d.latest(data);
          if (!l) return;
          document.getElementById("ear-latest-" + i).innerHTML = '<span class="muted">Latest </span><a href="' + esc(l.href) +
            '" target="_blank" rel="noopener noreferrer">' + esc(i === 0 ? titleCase(l.title) : l.title) + "</a>";
        }).catch(function () { /* keep the static description */ });
    });
  }

  function renderFront(ed) {
    setMasthead(false);
    figures = {}; figCount = 0;
    var order = ranked(ed.sections);
    var seed = hash(ed.date + order.map(function (s) { return s.headline; }).join(""));
    var lead = order[0], second = order[1], rest = order.slice(2);
    var leftLead = seed % 2 === 0;
    var fold = '<div class="row fold">' +
      (leftLead
        ? rail(ed, order) + storyBlock(ed, lead, 4, "lead", seed) + storyBlock(ed, second, 1, null, seed + 1)
        : storyBlock(ed, second, 1, null, seed + 1) + storyBlock(ed, lead, 4, "lead", seed) + rail(ed, order)) + "</div>";
    var rows = pack(rest, seed, function (s) { return s.weight; }).map(function (row, ri) {
      return '<div class="row">' + row.map(function (c, ci) { return storyBlock(ed, c.item, c.span, null, seed + 10 * ri + ci + 2); }).join("") + "</div>";
    }).join("");
    page.innerHTML = renderBoard(ed.markets) + fold + rows;
    hydrateFigures();
    document.title = "PERFECT, " + longDate(ed.date);
  }

  /* ---------- topic page ---------- */

  function itemBlock(ed, h, span, isLead, seed) {
    var region = [h.region, h.place].filter(Boolean).join(", ");
    var cls = isLead ? "hed-xl" : span >= 2 ? "hed-m" : "hed-s";
    var src = srcLine(h);
    var text = (isLead ? '<p class="dropcap">' : "<p>") + dateline(h, true) + esc(h.summary) + "</p>";
    var fig = h.figure && span >= 2 ? figurePlaceholder(h.figure, seed) : "";
    var body = isLead && fig
      ? '<div class="body lead-body with-fig">' + floatFig(fig) + text + "</div>" + src
      : fig + '<div class="body' + (isLead ? " lead-body" : "") + '">' + text + "</div>" + src;
    return '<article class="cell item span-' + span + (span === 1 ? " stacked" : "") + '">' +
      (region ? '<p class="kicker">' + esc(region) + "</p>" : "") +
      '<h3 class="hed ' + cls + '">' + esc(h.headline) + "</h3>" + body + "</article>";
  }

  function renderSection(ed, id) {
    var s = ed.sections.filter(function (x) { return x.id === id; })[0];
    if (!s) return renderMissing("That topic is not in this edition.", frontHref(ed.date));
    setMasthead(true);
    figures = {}; figCount = 0;
    var m = META[id], items = rankedItems(s.hotlines), seed = hash(ed.date + id);

    var head = '<header class="sect-head"><h2 class="sect-name">' + esc(m.name) + "</h2>" +
      '<p class="sect-meta">' + stories(items.length) + "<br>" + '<a href="' + frontHref(ed.date) + '">Back to the front page</a></p></header>';
    var summary = '<div class="sect-summary"><div><h3 class="hed">' + esc(s.headline) + "</h3></div>" +
      (s.deck ? '<p class="deck">' + esc(s.deck) + "</p>" : "<span></span>") + "</div>";

    var lead = items[0], leadSpan = 6, side = [];
    if (!lead.figure) {
      // The side column is half as wide, so it holds about half the text before it outgrows the lead.
      leadSpan = 4;
      var budget = lead.summary.length * 0.55, used = 0;
      for (var k = 1; k < Math.min(items.length, 3); k++) {
        if (side.length && used + items[k].summary.length > budget) break;
        side.push(items[k]); used += items[k].summary.length;
      }
    }
    var firstRow = '<div class="row">' + itemBlock(ed, lead, leadSpan, true, seed) +
      (side.length ? '<div class="cell side span-2">' + side.map(function (h, k) {
        return itemBlock(ed, h, 2, false, seed + 3 + k).replace('class="cell item span-2"', 'class="item"');
      }).join('<hr style="border:0;border-top:1px solid var(--hair);margin:0.8rem 0">') + "</div>" : "") + "</div>";

    var rows = pack(items.slice(1 + side.length), seed, function (h) { return (h.weight || 1) + 2; }).map(function (row, ri) {
      return '<div class="row">' + row.map(function (c, ci) { return itemBlock(ed, c.item, c.span, false, seed + 20 + ri * 5 + ci); }).join("") + "</div>";
    }).join("");

    var prev = SECTIONS[(m.order + SECTIONS.length - 1) % SECTIONS.length];
    var next = SECTIONS[(m.order + 1) % SECTIONS.length];
    var turn = '<nav class="turn" aria-label="Turn the page">' +
      '<a href="' + sectionHref(ed.date, prev.id) + '">' + esc(prev.name) + "</a>" +
      '<a href="' + sectionHref(ed.date, next.id) + '">' + esc(next.name) + "</a></nav>";

    page.innerHTML = head + summary + firstRow + rows + turn;
    hydrateFigures();
    document.title = m.name + ", PERFECT, " + longDate(ed.date);
  }

  function renderMissing(msg, back) {
    setMasthead(false);
    document.getElementById("folio").innerHTML = "<span></span><span>PERFECT</span><span></span>";
    page.innerHTML = '<p class="empty">' + esc(msg) + (back ? ' <a href="' + back + '">Go to the latest front page.</a>' : "") + "</p>";
  }

  /* ---------- router ---------- */

  function route() {
    var parts = (location.hash || "").replace(/^#\/?/, "").split("/").filter(Boolean);
    var list = manifest.editions || [];
    if (!list.length) {
      renderWeekbar(null);
      document.getElementById("topics").innerHTML = "";
      return renderMissing("No edition has been printed this week yet. The next one arrives with the morning run.");
    }
    var date = parts[0] || manifest.latest || list[list.length - 1].date;
    var entry = list.filter(function (e) { return e.date === date; })[0];
    if (!entry) { renderWeekbar(null); return renderMissing("That edition was pulped with last week's papers.", "#/"); }
    loadEdition(entry).then(function (ed) {
      renderFolio(ed);
      renderWeekbar(ed.date, parts[1]);
      renderTopics(ed.date, parts[1]);
      if (parts[1]) renderSection(ed, parts[1]); else renderFront(ed);
      page.classList.remove("inking"); void page.offsetWidth; page.classList.add("inking");
      window.scrollTo(0, 0);
    }).catch(function (err) { renderMissing("This edition could not be opened (" + err.message + ").", "#/"); });
  }

  window.addEventListener("hashchange", route);
  fillEars();
  route();
})();
