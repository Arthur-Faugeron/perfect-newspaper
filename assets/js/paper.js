/* PERFECT: renders the week's editions from editions/*.js.
   Routes:  #/                      latest front page
            #/2026-11-29            front page of that day
            #/2026-11-29/finance    section page of that day                 */
(function () {
  "use strict";

  var SECTIONS = [
    { id: "technology",  name: "Technology",  letter: "B" },
    { id: "ai",          name: "AI",          letter: "C" },
    { id: "economics",   name: "Economics",   letter: "D" },
    { id: "finance",     name: "Finance",     letter: "E" },
    { id: "health",      name: "Health",      letter: "F" },
    { id: "geopolitics", name: "Geopolitics", letter: "G" },
    { id: "science",     name: "Science",     letter: "H" },
    { id: "jobs",        name: "Jobs",        letter: "I" },
    { id: "culture",     name: "Culture",     letter: "J" },
    { id: "funfacts",    name: "Fun Facts",   letter: "K" }
  ];
  var META = {};
  SECTIONS.forEach(function (s, i) { s.order = i; META[s.id] = s; });

  var DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
                "August", "September", "October", "November", "December"];
  var NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
  var ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

  // Row patterns for everything below the fold. Equal splits (3+3, 2+2+2)
  // are left out on purpose: a broadsheet is never a spreadsheet.
  var PATTERNS = {
    1: [[6]],
    2: [[4, 2], [2, 4]],
    3: [[3, 2, 1], [1, 3, 2], [2, 3, 1], [3, 1, 2], [2, 1, 3], [1, 2, 3]],
    4: [[2, 1, 2, 1], [1, 2, 2, 1], [3, 1, 1, 1], [2, 2, 1, 1], [1, 1, 2, 2], [1, 2, 1, 2]]
  };

  var manifest = window.PERFECT_MANIFEST || { editions: [] };
  window.PERFECT_EDITIONS = window.PERFECT_EDITIONS || {};
  var page = document.getElementById("page");

  /* ---------- helpers ---------- */

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function parseDate(iso) {
    var p = iso.split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  }
  function weekdayIndex(d) { return (d.getUTCDay() + 6) % 7; }
  function longDate(iso) {
    var d = parseDate(iso);
    return DAYS[weekdayIndex(d)] + ", " + MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear();
  }
  function shortDate(iso) {
    if (!iso) return "";
    var d = parseDate(iso);
    return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()].slice(0, 3);
  }
  function firstSentence(t) {
    var m = String(t).match(/^.*?[.!?](\s|$)/);
    return m ? m[0].trim() : t;
  }
  function hash(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return h;
  }
  function countWord(n) { return n < NUMBER_WORDS.length ? NUMBER_WORDS[n] : String(n); }
  function sectionHref(date, id) { return "#/" + date + "/" + id; }
  function frontHref(date) { return "#/" + date; }
  function link(url, text) {
    if (!url) return esc(text);
    return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + "</a>";
  }
  function ranked(sections) {
    return sections.slice().sort(function (a, b) {
      return (b.weight - a.weight) || (META[a.id].order - META[b.id].order);
    });
  }
  function rankedItems(items) {
    return items.map(function (h, i) { return { h: h, i: i }; })
      .sort(function (a, b) { return ((b.h.weight || 1) - (a.h.weight || 1)) || (a.i - b.i); })
      .map(function (x) { return x.h; });
  }

  /* Pack a ranked list into rows of six columns. The most important item in
     each row always gets the widest slot, but where that slot sits changes
     from row to row and from day to day. */
  function pack(items, seed, weightOf) {
    var rows = [];
    var queue = items.slice();
    var r = 0;
    while (queue.length) {
      var n = queue.length, len;
      if (n <= 3) len = n;
      else if (n === 4) len = (seed + r) % 2 ? 4 : 2;
      else len = weightOf(queue[0]) >= 4 ? ((seed + r) % 2 ? 2 : 3) : ((seed + r) % 2 ? 3 : 4);
      if (n - len === 1 && len < 4) len += 1;            // never strand a lone story mid-page
      if (len > 4) len = 4;
      var options = PATTERNS[len];
      var pattern = options[(seed + r * 7) % options.length];
      var take = queue.splice(0, len);
      var slotsBySize = pattern.map(function (w, idx) { return { w: w, idx: idx }; })
        .sort(function (a, b) { return (b.w - a.w) || (a.idx - b.idx); });
      var row = new Array(len);
      slotsBySize.forEach(function (slot, k) { row[slot.idx] = { item: take[k], span: slot.w }; });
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
      s.src = entry.file + "?n=" + entry.number;
      s.onload = function () {
        var ed = window.PERFECT_EDITIONS[entry.date];
        ed ? resolve(ed) : reject(new Error("edition file had no content"));
      };
      s.onerror = function () { reject(new Error("could not load " + entry.file)); };
      document.head.appendChild(s);
    });
    return loading[entry.date];
  }

  /* ---------- chrome: folio, week bar, market board ---------- */

  function renderFolio(ed) {
    var folio = document.getElementById("folio");
    folio.innerHTML =
      "<span>Vol. " + (ROMAN[ed.volume] || ed.volume) + " &nbsp; No. " + ed.number + "</span>" +
      "<span>Santiago, " + esc(longDate(ed.date)) + "</span>" +
      "<span>Printed daily, pulped on Mondays</span>";
    document.getElementById("ear").textContent = ed.ear || "Late edition.";
  }

  function renderWeekbar(current, sectionId) {
    var bar = document.getElementById("weekbar");
    if (!manifest.week_start) { bar.innerHTML = ""; return; }
    var start = parseDate(manifest.week_start);
    var have = {};
    manifest.editions.forEach(function (e) { have[e.date] = e; });
    var html = [];
    for (var i = 0; i < 7; i++) {
      var d = new Date(start.getTime() + i * 86400000);
      var iso = d.toISOString().slice(0, 10);
      var label = DAYS[i].slice(0, 3) + " " + d.getUTCDate();
      if (have[iso]) {
        var href = sectionId ? sectionHref(iso, sectionId) : frontHref(iso);
        html.push('<a href="' + href + '"' + (iso === current ? ' class="is-current" aria-current="page"' : "") + ">" + label + "</a>");
      } else {
        html.push('<span class="is-unprinted" title="Not printed">' + label + "</span>");
      }
    }
    bar.innerHTML = html.join("");
  }

  function renderBoard(markets) {
    function group(name) {
      var cells = (markets || []).filter(function (m) { return m.group === name; }).map(function (m) {
        var change = m.change ? '<span class="board-change ' + esc(m.dir || "") + '">' + esc(m.change) + "</span>" : "";
        var inner =
          '<span class="board-label">' + esc(m.label) + "</span>" +
          '<span class="board-value">' + esc(m.value) + (m.unit ? '<span class="board-unit">' + esc(m.unit) + "</span>" : "") + "</span>" +
          change + '<span class="board-note">' + esc(m.note || "") + "</span>";
        var title = m.source ? ' title="' + esc(m.source) + '"' : "";
        return '<div class="board-cell"' + title + ">" +
          (m.url ? '<a href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer">' + inner + "</a>" : inner) + "</div>";
      });
      return cells.length ? '<div class="board-group" aria-label="' + (name === "chile" ? "Chile" : "World") + ' markets">' + cells.join("") + "</div>" : "";
    }
    return '<section class="board" aria-label="Markets">' + group("chile") + group("world") + "</section>";
  }

  function setMasthead(compact) {
    document.getElementById("masthead").classList.toggle("masthead--compact", compact);
  }

  /* ---------- front page ---------- */

  function dateline(h, withDate) {
    var place = h.place ? esc(h.place) : "";
    var when = withDate && h.published ? shortDate(h.published) : "";
    var bits = [place, when].filter(Boolean).join(", ");
    return bits ? '<span class="dateline">' + bits + ".</span> " : "";
  }

  function jump(ed, s) {
    var m = META[s.id];
    var n = s.hotlines.length;
    return '<p class="jump"><a href="' + sectionHref(ed.date, s.id) + '">' +
      cap(countWord(n)) + " stories in Section " + m.letter + ", " + esc(m.name) + "</a></p>";
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function storyBlock(ed, s, span, role) {
    var m = META[s.id];
    var items = rankedItems(s.hotlines);
    var href = sectionHref(ed.date, s.id);
    var hed = function (cls) {
      return '<h2 class="hed ' + cls + '"><a href="' + href + '">' + esc(s.headline) + "</a></h2>";
    };
    var kicker = '<p class="kicker">' + esc(m.name) + "</p>";
    var deck = s.deck ? '<p class="deck">' + esc(s.deck) + "</p>" : "";
    var out;

    if (s.id === "funfacts") {
      var list = items.slice(0, span >= 4 ? 6 : span === 1 ? 3 : 4).map(function (h) {
        return "<li><span class=\"runin\">" + esc(h.headline) + ".</span> " + esc(h.summary) + "</li>";
      }).join("");
      out = '<div class="boxed">' + kicker + hed(span >= 3 ? "hed-m" : "hed-s") +
        '<ul class="facts' + (span >= 4 ? " facts-strip" : "") + '">' + list + "</ul>" + jump(ed, s) + "</div>";
      return '<article class="cell story span-' + span + '" data-href="' + href + '">' + out + "</article>";
    }

    if (role === "lead") {
      var paras = items.slice(0, 6).map(function (h, i) {
        if (i === 0) return '<p class="dropcap">' + dateline(h, true) + esc(h.summary) + "</p>";
        return '<p><span class="runin">' + esc(h.headline) + ".</span> " + esc(h.summary) + "</p>";
      }).join("");
      out = kicker + hed("hed-xl") + deck + '<div class="body cols-' + (span >= 5 ? 3 : 2) + '">' + paras + "</div>" + jump(ed, s);
      return '<article class="cell story lead span-' + span + '" data-href="' + href + '">' + out + "</article>";
    }

    if (span >= 3) {
      var body = items.slice(0, span >= 4 ? 5 : 3).map(function (h, i) {
        if (i === 0) return "<p>" + dateline(h, false) + esc(h.summary) + "</p>";
        if (span >= 4 && i < 3) return '<p><span class="runin">' + esc(h.headline) + ".</span> " + esc(h.summary) + "</p>";
        return '<p><span class="runin">' + esc(h.headline) + ".</span> " + esc(firstSentence(h.summary)) + "</p>";
      }).join("");
      out = kicker + hed("hed-l") + deck + '<div class="body cols-2">' + body + "</div>" + jump(ed, s);
    } else if (span === 2) {
      var first = items[0];
      var rest = items.slice(1, 3).map(function (h) {
        return '<li><span class="brief-hed">' + esc(h.headline) + "</span>" + esc(firstSentence(h.summary)) + "</li>";
      }).join("");
      out = kicker + hed("hed-m") + deck +
        '<div class="body"><p>' + dateline(first, false) + esc(first.summary) + "</p></div>" +
        '<ul class="briefs">' + rest + "</ul>" + jump(ed, s);
    } else {
      var briefs = items.slice(0, 3).map(function (h) {
        return '<li><span class="brief-hed">' + esc(h.headline) + '</span><span class="brief-src">' + esc(h.source) + "</span></li>";
      }).join("");
      out = '<div class="stacked">' + kicker.replace('class="kicker"', 'class="kicker" style="text-align:center"') +
        hed("hed-s") + deck + '<ul class="briefs">' + briefs + "</ul>" + jump(ed, s) + "</div>";
    }
    return '<article class="cell story span-' + span + '" data-href="' + href + '">' + out + "</article>";
  }

  function rail(ed, order) {
    var chile = [], world = [];
    order.forEach(function (s) {
      var items = rankedItems(s.hotlines);
      var picks = items.filter(function (h) { return h.region === "Chile"; }).slice(0, 1);
      var other = items.filter(function (h) { return h.region !== "Chile"; }).slice(0, 1);
      picks.forEach(function (h) { chile.push({ s: s, h: h }); });
      other.forEach(function (h) { world.push({ s: s, h: h }); });
    });
    function li(x) {
      var m = META[x.s.id];
      return '<li><a href="' + sectionHref(ed.date, x.s.id) + '"><span class="rail-hed">' + esc(x.h.headline) +
        '.</span> <span class="rail-ref">' + m.letter + "1</span></a></li>";
    }
    return '<aside class="cell rail span-1" aria-label="What\'s News">' +
      '<h2 class="rail-title">What&rsquo;s News</h2>' +
      (chile.length ? '<p class="rail-group">Chile</p><ul>' + chile.slice(0, 5).map(li).join("") + "</ul>" : "") +
      (world.length ? '<p class="rail-group">World</p><ul>' + world.slice(0, 5).map(li).join("") + "</ul>" : "") +
      "</aside>";
  }

  function renderFront(ed) {
    setMasthead(false);
    var order = ranked(ed.sections);
    var seed = hash(ed.date + order.map(function (s) { return s.headline; }).join(""));
    var lead = order[0], second = order[1], rest = order.slice(2);

    // Above the fold: rail, lead, and a tall second story. The lead swaps
    // sides with the second story on alternate days.
    var leftLead = seed % 2 === 0;
    var fold = '<div class="row fold">' +
      (leftLead
        ? rail(ed, order) + storyBlock(ed, lead, 4, "lead") + storyBlock(ed, second, 1)
        : storyBlock(ed, second, 1) + storyBlock(ed, lead, 4, "lead") + rail(ed, order)) +
      "</div>";

    var rows = pack(rest, seed, function (s) { return s.weight; }).map(function (row) {
      return '<div class="row">' + row.map(function (c) { return storyBlock(ed, c.item, c.span); }).join("") + "</div>";
    }).join("");

    page.innerHTML = renderBoard(ed.markets) + fold + rows;
    document.title = "PERFECT, " + longDate(ed.date);
  }

  /* ---------- section page ---------- */

  function itemBlock(ed, h, span, isLead) {
    var region = [h.region, h.place].filter(Boolean).join(", ");
    var cls = isLead ? "hed-xl" : span >= 3 ? "hed-m" : span === 2 ? "hed-m" : "hed-s";
    var src = '<p class="src">' + link(h.url, h.source) + (h.published ? ", " + shortDate(h.published) : "") + "</p>";
    var text = (isLead ? '<p class="dropcap">' : "<p>") + dateline(h, true) + esc(h.summary) + "</p>";
    return '<article class="cell item span-' + span + (span === 1 ? " stacked" : "") + '">' +
      (region ? '<p class="kicker"' + (span === 1 ? ' style="text-align:center"' : "") + ">" + esc(region) + "</p>" : "") +
      '<h3 class="hed ' + cls + '">' + esc(h.headline) + "</h3>" +
      '<div class="body' + (isLead ? " lead-body" : "") + (isLead && h.summary.length > 700 ? " cols-2" : "") + '">' + text + "</div>" + src + "</article>";
  }

  function renderSection(ed, id) {
    var s = ed.sections.filter(function (x) { return x.id === id; })[0];
    if (!s) return renderMissing("That section is not in this edition.", frontHref(ed.date));
    setMasthead(true);
    var m = META[id];
    var items = rankedItems(s.hotlines);
    var seed = hash(ed.date + id);

    var index = '<nav class="index" aria-label="Sections">' +
      '<a href="' + frontHref(ed.date) + '"><b>A</b>Front page</a>' +
      SECTIONS.map(function (x) {
        return '<a href="' + sectionHref(ed.date, x.id) + '"' + (x.id === id ? ' class="is-current" aria-current="page"' : "") +
          "><b>" + x.letter + "</b>" + esc(x.name) + "</a>";
      }).join("") + "</nav>";

    var head = '<header class="sect-head">' +
      '<span class="sect-letter" aria-hidden="true">' + m.letter + "</span>" +
      '<h2 class="sect-name">' + esc(m.name) + "</h2>" +
      '<p class="sect-meta">Section ' + m.letter + ", " + cap(countWord(items.length)) + " stories<br>" +
      '<a href="' + frontHref(ed.date) + '">Back to the front page</a></p></header>';

    var summary = '<div class="sect-summary"><div><h3 class="hed">' + esc(s.headline) + "</h3></div>" +
      (s.deck ? '<p class="deck">' + esc(s.deck) + "</p>" : "<span></span>") + "</div>";

    var lead = items[0];
    var leadSide = items.slice(1, lead.summary.length < 500 ? 2 : 3);
    var firstRow = '<div class="row">' + itemBlock(ed, lead, 4, true) +
      (leadSide.length ? '<div class="cell span-2">' + leadSide.map(function (h) {
        return itemBlock(ed, h, 2, false).replace('class="cell item span-2"', 'class="item"');
      }).join('<hr style="border:0;border-top:1px solid var(--hair);margin:0.8rem 0">') + "</div>" : "") + "</div>";

    var rows = pack(items.slice(3), seed, function (h) { return (h.weight || 1) + 2; }).map(function (row) {
      return '<div class="row">' + row.map(function (c) { return itemBlock(ed, c.item, c.span, false); }).join("") + "</div>";
    }).join("");

    var pos = m.order;
    var prev = SECTIONS[(pos + SECTIONS.length - 1) % SECTIONS.length];
    var next = SECTIONS[(pos + 1) % SECTIONS.length];
    var turn = '<nav class="turn" aria-label="Turn the page">' +
      '<a href="' + sectionHref(ed.date, prev.id) + '">Section ' + prev.letter + ", " + esc(prev.name) + "</a>" +
      '<a href="' + sectionHref(ed.date, next.id) + '">Section ' + next.letter + ", " + esc(next.name) + "</a></nav>";

    page.innerHTML = index + head + summary + firstRow + rows + turn;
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
      return renderMissing("No edition has been printed this week yet. The next one arrives with the morning run.");
    }
    var date = parts[0] || manifest.latest || list[list.length - 1].date;
    var entry = list.filter(function (e) { return e.date === date; })[0];
    if (!entry) {
      renderWeekbar(null);
      return renderMissing("That edition was pulped with last week's papers.", "#/");
    }
    loadEdition(entry).then(function (ed) {
      renderFolio(ed);
      renderWeekbar(ed.date, parts[1]);
      if (parts[1]) renderSection(ed, parts[1]); else renderFront(ed);
      page.classList.remove("inking"); void page.offsetWidth; page.classList.add("inking");
      window.scrollTo(0, 0);
    }).catch(function (err) {
      renderMissing("This edition could not be opened (" + err.message + ").", "#/");
    });
  }

  // Whole story blocks are clickable, like turning to the page.
  page.addEventListener("click", function (e) {
    if (e.target.closest("a")) return;
    var story = e.target.closest(".story[data-href]");
    if (story && !window.getSelection().toString()) location.hash = story.getAttribute("data-href");
  });

  window.addEventListener("hashchange", route);
  route();
})();
