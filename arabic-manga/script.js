/* =========================================================================
   مانجا العربي — منصة تعليمية تفاعلية
   Vanilla JS، بدون أي طلبات شبكة خارجية. كل البيانات من data.js
   ========================================================================= */
(function () {
  "use strict";

  var DATA = window.DATA;
  var KEY = "mangaArabic.v1";
  var PARTS = [
    { id: "listen", n: "١", label: "الاستماع" },
    { id: "express", n: "٢", label: "التعبير" },
    { id: "read", n: "٣", label: "القراءة" },
    { id: "poetry", n: "٤", label: "النصوص" },
    { id: "grammar", n: "٥", label: "القواعد" },
    { id: "calli", n: "٦", label: "الخط" },
    { id: "dictation", n: "٧", label: "الإملاء" }
  ];
  var POINTS = 15;

  /* ---------------- helpers ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var AR_D = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  function ar(n) { return String(n).replace(/\d/g, function (d) { return AR_D[+d]; }); }
  function norm(s) {
    return String(s || "")
      .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
      .replace(/[^\u0621-\u064Aa-zA-Z0-9\s]/g, " ")
      .replace(/\s+/g, " ").trim().toLowerCase();
  }
  function loose(s) { return norm(s).replace(/\bال/g, ""); }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
  function mmss(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return ar(("0" + m).slice(-2)) + ":" + ar(("0" + s).slice(-2));
  }

  /* ---------------- state ---------------- */
  var DEF = { v: 1, answered: {}, lessons: {}, badges: [], exam: null, lastLesson: null, dictOpened: [], sound: true, seenScene: {} };
  var ST = load();

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEF));
      var s = JSON.parse(raw);
      for (var k in DEF) if (!(k in s)) s[k] = DEF[k];
      return s;
    } catch (e) { return JSON.parse(JSON.stringify(DEF)); }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { toast("مش قادر أحفظ على الجهاز (الذاكرة ممتلئة؟)", "bad"); }
  }
  function lessonState(id) {
    if (!ST.lessons[id]) ST.lessons[id] = { done: false, visited: {}, answers: {}, express: "", calli: "", dictation: "", checklist: {} };
    var L = ST.lessons[id];
    if (!L.answers) L.answers = {};
    if (!L.visited) L.visited = {};
    if (!L.checklist) L.checklist = {};
    return L;
  }
  function lessonById(id) { for (var i = 0; i < DATA.lessons.length; i++) if (DATA.lessons[i].id === id) return DATA.lessons[i]; return null; }

  function allQuestions(lesson) {
    var out = [];
    ["listen", "read", "poetry", "grammar"].forEach(function (k) {
      var p = lesson.parts[k];
      if (!p) return;
      if (p.questions) out = out.concat(p.questions.map(function (q) { return { sec: k, q: q }; }));
      (p.passages || []).forEach(function (ps) {
        out = out.concat(ps.questions.map(function (q) { return { sec: k, q: q }; }));
      });
    });
    return out;
  }
  function lessonQuestions(lesson, sec) {
    var p = lesson.parts[sec];
    if (!p) return [];
    if (p.questions) return p.questions;
    var out = [];
    (p.passages || []).forEach(function (ps) { out = out.concat(ps.questions); });
    return out;
  }
  function okCount() { var n = 0; for (var k in ST.answered) if (ST.answered[k] === "ok") n++; return n; }
  function badCount() { var n = 0; for (var k in ST.answered) if (ST.answered[k] === "bad") n++; return n; }
  function points() { return okCount() * POINTS; }
  function doneLessons() { return DATA.lessons.filter(function (l) { return ST.lessons[l.id] && ST.lessons[l.id].done; }).length; }
  function progressPct() { return pct(doneLessons(), DATA.lessons.length); }

  /* ---------------- badges ---------------- */
  function checkBadges() {
    var got = [];
    function give(id) { if (ST.badges.indexOf(id) < 0) { ST.badges.push(id); got.push(id); } }
    if (doneLessons() >= 1) give("first");
    if (doneLessons() >= 5) give("five");
    if (okCount() >= 20) give("know20");
    if (doneLessons() >= DATA.lessons.length) give("all");
    if (ST.dictOpened.length >= 10) give("dict10");
    var listened = 0;
    DATA.lessons.forEach(function (l) { if (ST.lessons[l.id] && ST.lessons[l.id].visited.listen) listened++; });
    if (listened >= 3) give("listen3");
    if (ST.exam && ST.exam.result && ST.exam.result.pct >= 100) give("perfect");
    if (got.length) {
      save();
      got.forEach(function (id) {
        var b = DATA.badges.filter(function (x) { return x.id === id; })[0];
        toast("شارة جديدة: " + b.name + " 🎉", "ok");
      });
      paintHud();
    }
  }

  /* ---------------- toast / modal ---------------- */
  function toast(msg, kind) {
    var w = $("#toastWrap"); if (!w) return;
    var t = el("div", "toast " + (kind || ""), esc(msg));
    w.appendChild(t);
    setTimeout(function () { t.style.opacity = "0"; t.style.transform = "translateY(8px)"; }, 2200);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
  }
  function modal(title, bodyHtml, actions) {
    var root = $("#modalRoot");
    root.hidden = false;
    root.innerHTML = "";
    var m = el("div", "modal");
    m.innerHTML = "<h2>" + esc(title) + "</h2><div class='modal-body'>" + bodyHtml + "</div>";
    var act = el("div", "actions");
    (actions || []).forEach(function (a) {
      var b = el("button", "btn " + (a.kind || ""), esc(a.label));
      b.type = "button";
      b.onclick = function () { close(); if (a.onClick) a.onClick(); };
      act.appendChild(b);
    });
    m.appendChild(act);
    root.appendChild(m);
    root.onclick = function (e) { if (e.target === root) close(); };
    function close() { root.hidden = true; root.innerHTML = ""; }
    return close;
  }

  /* ---------------- TTS ---------------- */
  var TTS = {
    ready: false, voice: null, arVoice: false, speaking: false, _u: null,
    init: function () {
      if (!("speechSynthesis" in window)) return;
      var pick = function () {
        var vs = window.speechSynthesis.getVoices() || [];
        var ar = vs.filter(function (v) { return /^ar/i.test(v.lang); });
        TTS.arVoice = ar.length > 0;
        TTS.voice = ar.filter(function (v) { return /ar[-_]EG/i.test(v.lang); })[0] || ar[0] || null;
        TTS.ready = true;
      };
      pick();
      window.speechSynthesis.onvoiceschanged = pick;
      setTimeout(pick, 400);
    },
    speak: function (text, opts, done) {
      opts = opts || {};
      if (!("speechSynthesis" in window)) { toast("متصفحك مش بيدعم النطق الصوتي (Speech Synthesis).", "bad"); if (done) done(); return; }
      if (!TTS.arVoice) {
        toast("مفيش صوت عربي متاح على الجهاز ده. جرّب تضيف صوت عربي من إعدادات النظام.", "bad");
        if (done) done(); return;
      }
      try { window.speechSynthesis.cancel(); } catch (e) {}
      var u = new SpeechSynthesisUtterance(String(text || "").slice(0, 900));
      u.lang = (TTS.voice && TTS.voice.lang) || "ar-EG";
      if (TTS.voice) u.voice = TTS.voice;
      u.pitch = opts.pitch == null ? 1 : opts.pitch;
      u.rate = opts.rate == null ? 0.95 : opts.rate;
      u.onend = function () { TTS.speaking = false; if (done) done(); };
      u.onerror = function () { TTS.speaking = false; if (done) done(); };
      TTS._u = u; TTS.speaking = true;
      window.speechSynthesis.speak(u);
    },
    stop: function () {
      TTS.speaking = false;
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  };
  TTS.init();

  /* ---------------- speech recognition ---------------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function listenOnce(cb) {
    if (!SR) { cb({ error: "unsupported" }); return; }
    var r;
    try { r = new SR(); } catch (e) { cb({ error: "unsupported" }); return; }
    r.lang = "ar-EG"; r.interimResults = false; r.maxAlternatives = 3; r.continuous = false;
    var done = false;
    r.onresult = function (ev) {
      done = true;
      var alts = [];
      var res = ev.results[0];
      for (var i = 0; i < res.length; i++) alts.push(res[i].transcript);
      cb({ text: alts[0] || "", alts: alts });
    };
    r.onerror = function (ev) { done = true; cb({ error: ev.error || "error" }); };
    r.onend = function () { if (!done) cb({ error: "no-speech" }); };
    try { r.start(); } catch (e) { cb({ error: "start-failed" }); }
  }

  /* ---------------- art: characters ---------------- */
  var SKIN = "#f6cfa8", SKIN2 = "#eab98d", INK = "#14161d";
  function charSVG(id, expr, cls) {
    expr = expr || "happy";
    var eyes, brows, mouth, extra = "";
    if (expr === "happy") {
      eyes = '<path d="M78 128 q12 -15 25 0" stroke="' + INK + '" stroke-width="4.5" fill="none" stroke-linecap="round"/>' +
             '<path d="M118 128 q12 -15 25 0" stroke="' + INK + '" stroke-width="4.5" fill="none" stroke-linecap="round"/>';
      brows = '<path d="M76 106 q13 -8 27 -2" stroke="' + INK + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
              '<path d="M117 104 q14 -6 27 2" stroke="' + INK + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>';
      mouth = '<path d="M98 156 q13 13 26 0" stroke="' + INK + '" stroke-width="3.6" fill="#fff" stroke-linejoin="round"/>';
    } else if (expr === "talk") {
      eyes = '<ellipse cx="90" cy="126" rx="11" ry="13" fill="#fff" stroke="' + INK + '" stroke-width="2.6"/><circle cx="91" cy="128" r="6.4" fill="#3a2a1e"/><circle cx="89" cy="125" r="2.2" fill="#fff"/>' +
             '<ellipse cx="130" cy="126" rx="11" ry="13" fill="#fff" stroke="' + INK + '" stroke-width="2.6"/><circle cx="131" cy="128" r="6.4" fill="#3a2a1e"/><circle cx="129" cy="125" r="2.2" fill="#fff"/>';
      brows = '<path d="M77 107 q13 -7 26 -1" stroke="' + INK + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
              '<path d="M117 106 q14 -6 26 1" stroke="' + INK + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>';
      mouth = '<ellipse cx="110" cy="160" rx="11" ry="9" fill="#8d3b34" stroke="' + INK + '" stroke-width="2.8"/>';
    } else {
      eyes = '<ellipse cx="90" cy="126" rx="10" ry="12" fill="#fff" stroke="' + INK + '" stroke-width="2.6"/><circle cx="93" cy="126" r="5.6" fill="#3a2a1e"/><circle cx="91" cy="123" r="2" fill="#fff"/>' +
             '<ellipse cx="130" cy="126" rx="10" ry="12" fill="#fff" stroke="' + INK + '" stroke-width="2.6"/><circle cx="133" cy="126" r="5.6" fill="#3a2a1e"/><circle cx="131" cy="123" r="2" fill="#fff"/>';
      brows = '<path d="M77 105 q13 -4 26 2" stroke="' + INK + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
              '<path d="M117 107 q14 -6 26 -2" stroke="' + INK + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>';
      mouth = '<path d="M100 158 q10 6 20 0" stroke="' + INK + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>';
    }
    var hair = "", body = "", acc = "", bg = "";
    if (id === "nour") {
      hair = '<path d="M56 120 q-2 -66 54 -68 q56 2 54 68 q-8 -30 -30 -36 q-20 12 -48 6 q-22 6 -30 30z" fill="#3b2a20" stroke="' + INK + '" stroke-width="3"/>' +
             '<path d="M60 96 q18 -34 50 -34 q32 0 50 34" fill="none" stroke="#5b4231" stroke-width="5" stroke-linecap="round" opacity=".7"/>' +
             '<path d="M158 112 q22 16 12 44 q-6 16 -20 12 q12 -26 8 -56z" fill="#3b2a20" stroke="' + INK + '" stroke-width="3"/>';
      body = '<path d="M34 300 q4 -62 34 -86 q20 -14 42 -14 q22 0 42 14 q30 24 34 86z" fill="#0f9b8e" stroke="' + INK + '" stroke-width="3"/>' +
             '<path d="M96 196 l14 22 l14 -22 l-14 -10z" fill="#fff" stroke="' + INK + '" stroke-width="2.6"/>';
      acc = '<path d="M152 88 q18 -12 26 2 q-10 6 -18 16 q-10 -8 -8 -18z" fill="#e8453c" stroke="' + INK + '" stroke-width="2.6"/>' +
            '<circle cx="170" cy="98" r="6" fill="#c22f28" stroke="' + INK + '" stroke-width="2"/>';
    } else if (id === "karim") {
      hair = '<path d="M58 118 q0 -62 52 -64 q52 2 52 64 q-10 -34 -30 -40 q-14 10 -26 4 q-22 4 -34 20z" fill="#171a20" stroke="' + INK + '" stroke-width="3"/>' +
             '<path d="M74 84 q36 -20 72 0" fill="none" stroke="#3b4250" stroke-width="5" stroke-linecap="round" opacity=".8"/>';
      body = '<path d="M34 300 q4 -62 34 -86 q20 -14 42 -14 q22 0 42 14 q30 24 34 86z" fill="#2f6fd0" stroke="' + INK + '" stroke-width="3"/>' +
             '<path d="M92 200 q18 26 36 0 l-6 -8 l-24 0z" fill="#fff" stroke="' + INK + '" stroke-width="2.6"/>';
      acc = '<rect x="74" y="114" width="34" height="26" rx="9" fill="#eaf4ff" stroke="' + INK + '" stroke-width="3"/>' +
            '<rect x="114" y="114" width="34" height="26" rx="9" fill="#eaf4ff" stroke="' + INK + '" stroke-width="3"/>' +
            '<path d="M108 126 h6" stroke="' + INK + '" stroke-width="3"/>';
    } else if (id === "salem") {
      hair = '<path d="M58 112 q2 -56 52 -58 q50 2 52 58 q-12 -26 -30 -30 q-22 10 -44 2 q-20 6 -30 28z" fill="#4a3b2f" stroke="' + INK + '" stroke-width="3"/>';
      body = '<path d="M34 300 q4 -62 34 -86 q20 -14 42 -14 q22 0 42 14 q30 24 34 86z" fill="#243b55" stroke="' + INK + '" stroke-width="3"/>' +
             '<path d="M96 200 l14 30 l14 -30 l-14 -12z" fill="#fff" stroke="' + INK + '" stroke-width="2.6"/>' +
             '<path d="M104 214 l6 26 l6 -26z" fill="#e8453c" stroke="' + INK + '" stroke-width="2"/>';
      acc = '<path d="M84 168 q26 26 52 0 q-8 30 -26 30 q-18 0 -26 -30z" fill="#5b4a3b" stroke="' + INK + '" stroke-width="2.6"/>' +
            '<path d="M92 150 q18 8 36 0" stroke="' + INK + '" stroke-width="5" fill="none" stroke-linecap="round"/>';
    } else { /* hebr mascot */
      bg = "";
      var drop = '<path d="M110 40 q42 58 42 96 a42 42 0 0 1 -84 0 q0 -38 42 -96z" fill="#6b4fbb" stroke="' + INK + '" stroke-width="3.5"/>';
      return '<svg viewBox="0 0 220 300" class="' + (cls || "") + '" role="img" aria-label="حبر">' + drop +
        '<ellipse cx="94" cy="128" rx="9" ry="11" fill="#fff"/><circle cx="96" cy="130" r="5" fill="' + INK + '"/>' +
        '<ellipse cx="128" cy="128" rx="9" ry="11" fill="#fff"/><circle cx="130" cy="130" r="5" fill="' + INK + '"/>' +
        '<path d="M98 152 q12 12 24 0" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<path d="M60 214 q50 24 100 0" stroke="' + INK + '" stroke-width="3" fill="none"/>' +
        '<path d="M170 96 l34 -16 l-6 20 l18 10 l-34 8z" fill="#f5b731" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/></svg>';
    }
    return '<svg viewBox="0 0 220 300" class="' + (cls || "") + '" role="img" aria-label="شخصية">' +
      '<ellipse cx="110" cy="292" rx="86" ry="10" fill="rgba(20,22,29,.12)"/>' +
      '<rect x="98" y="178" width="24" height="30" fill="' + SKIN2 + '" stroke="' + INK + '" stroke-width="2.6"/>' +
      body +
      '<ellipse cx="58" cy="128" rx="9" ry="12" fill="' + SKIN + '" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<ellipse cx="162" cy="128" rx="9" ry="12" fill="' + SKIN + '" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<ellipse cx="110" cy="120" rx="52" ry="56" fill="' + SKIN + '" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M60 118 q10 -34 50 -34 q40 0 50 34" fill="none" stroke="' + INK + '" stroke-width="0"/>' +
      hair + eyes + brows + mouth +
      '<ellipse cx="76" cy="146" rx="10" ry="6" fill="#f08b7f" opacity=".55"/>' +
      '<ellipse cx="144" cy="146" rx="10" ry="6" fill="#f08b7f" opacity=".55"/>' +
      '<path d="M106 138 q4 6 8 0" stroke="' + SKIN2 + '" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      acc + '</svg>';
  }
  function charName(id) { var c = DATA.characters.filter(function (x) { return x.id === id; })[0]; return c ? c.name : ""; }

  /* ---------------- art: backgrounds ---------------- */
  function bgSVG(kind) {
    var s = '<svg viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">';
    var sky = '<rect width="800" height="400" fill="#dff0fb"/>';
    if (kind === "river") {
      s += sky + '<circle cx="660" cy="64" r="38" fill="#f5b731" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="40" y="150" width="52" height="90" fill="#cfd9e6" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="102" y="120" width="44" height="120" fill="#bcc9da" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="156" y="158" width="38" height="82" fill="#cfd9e6" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="58" y="168" width="10" height="14" fill="#fff"/><rect x="78" y="168" width="10" height="14" fill="#fff"/>' +
        '<rect x="116" y="140" width="10" height="14" fill="#fff"/><rect x="116" y="166" width="10" height="14" fill="#fff"/>' +
        '<rect x="0" y="240" width="800" height="110" fill="#7ec8e3"/>' +
        '<path d="M0 252 q100 -12 200 0 t200 0 t200 0 t200 0" fill="none" stroke="#3f9fc4" stroke-width="5"/>' +
        '<path d="M0 290 q120 12 240 0 t240 0 t240 0" fill="none" stroke="#5cb8d8" stroke-width="5"/>' +
        '<path d="M0 322 q140 -12 280 0 t280 0 t240 0" fill="none" stroke="#3f9fc4" stroke-width="5"/>' +
        '<rect x="0" y="340" width="800" height="60" fill="#e6dcc4" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M0 340 h800" stroke="' + INK + '" stroke-width="6"/>' +
        '<path d="M40 300 v40 M200 300 v40 M360 300 v40 M520 300 v40 M680 300 v40" stroke="' + INK + '" stroke-width="5"/>' +
        '<path d="M20 300 h760" stroke="' + INK + '" stroke-width="5"/>' +
        '<path d="M700 236 q-10 -56 6 -92 M716 236 q10 -50 32 -72" stroke="#2f7d3d" stroke-width="5" fill="none"/>' +
        '<path d="M60 232 q-8 -52 8 -84" stroke="#2f7d3d" stroke-width="5" fill="none"/>';
    } else if (kind === "classroom") {
      s += '<rect width="800" height="400" fill="#f6eeda"/>' +
        '<rect x="60" y="60" width="240" height="150" fill="#cfe9f7" stroke="' + INK + '" stroke-width="4"/>' +
        '<path d="M180 60 v150 M60 135 h240" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="430" y="60" width="300" height="150" rx="8" fill="#2f6b4f" stroke="' + INK + '" stroke-width="4"/>' +
        '<path d="M450 110 h260 M450 140 h200 M450 170 h230" stroke="#dff3e6" stroke-width="6" stroke-linecap="round" opacity=".8"/>' +
        '<rect x="0" y="300" width="800" height="100" fill="#e3d4b3"/>' +
        '<rect x="90" y="270" width="180" height="26" rx="6" fill="#c9a06a" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="500" y="270" width="180" height="26" rx="6" fill="#c9a06a" stroke="' + INK + '" stroke-width="3"/>';
    } else if (kind === "library") {
      s += '<rect width="800" height="400" fill="#f4ecd9"/>' +
        '<rect x="40" y="60" width="320" height="280" fill="#c9a06a" stroke="' + INK + '" stroke-width="4"/>' +
        '<rect x="440" y="60" width="320" height="280" fill="#c9a06a" stroke="' + INK + '" stroke-width="4"/>';
      var cols = ["#e8453c", "#2f6fd0", "#0f9b8e", "#f5b731", "#6b4fbb"];
      for (var r = 0; r < 3; r++) {
        for (var i = 0; i < 8; i++) {
          s += '<rect x="' + (54 + i * 38) + '" y="' + (78 + r * 88) + '" width="28" height="66" fill="' + cols[(i + r) % 5] + '" stroke="' + INK + '" stroke-width="2.4"/>';
          s += '<rect x="' + (454 + i * 38) + '" y="' + (78 + r * 88) + '" width="28" height="66" fill="' + cols[(i + r + 2) % 5] + '" stroke="' + INK + '" stroke-width="2.4"/>';
        }
      }
      s += '<rect x="0" y="340" width="800" height="60" fill="#d8c39c"/>';
    } else if (kind === "garden") {
      s += sky + '<circle cx="120" cy="70" r="36" fill="#f5b731" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="0" y="250" width="800" height="150" fill="#8fd06a"/>' +
        '<path d="M0 258 q80 -18 160 0 t160 0 t160 0 t160 0 t160 0" fill="none" stroke="#5faa42" stroke-width="6"/>';
      var fx = [70, 190, 320, 470, 610, 730];
      for (var f = 0; f < fx.length; f++) {
        var cx = fx[f], cy = 300 + (f % 2) * 30, col = ["#e8453c", "#f5b731", "#6b4fbb", "#e8453c", "#2f6fd0", "#f08b7f"][f];
        s += '<path d="M' + cx + ' ' + (cy + 60) + ' q6 -60 0 -80" stroke="#3f8c3a" stroke-width="5" fill="none"/>' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="17" fill="' + col + '" stroke="' + INK + '" stroke-width="3"/>' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="6" fill="#fff3c4"/>';
      }
    } else if (kind === "street") {
      s += sky +
        '<rect x="30" y="90" width="120" height="180" fill="#c7d4e6" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="160" y="60" width="90" height="210" fill="#dbe6f3" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="600" y="80" width="150" height="190" fill="#c7d4e6" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="470" y="110" width="110" height="160" fill="#dbe6f3" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="0" y="270" width="800" height="130" fill="#9aa3ae"/>' +
        '<path d="M0 330 h800" stroke="#f3f4f6" stroke-width="8" stroke-dasharray="40 30"/>' +
        '<rect x="700" y="150" width="10" height="130" fill="' + INK + '"/><circle cx="705" cy="146" r="14" fill="#f5b731" stroke="' + INK + '" stroke-width="3"/>';
    } else if (kind === "home") {
      s += '<rect width="800" height="400" fill="#f7e8d2"/>' +
        '<rect x="480" y="50" width="240" height="170" fill="#cfe9f7" stroke="' + INK + '" stroke-width="4"/>' +
        '<path d="M600 50 v170 M480 135 h240" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="0" y="290" width="800" height="110" fill="#dcc39c"/>' +
        '<rect x="80" y="230" width="240" height="60" rx="10" fill="#e8453c" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="80" y="200" width="240" height="34" rx="10" fill="#c22f28" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="560" y="240" width="90" height="50" fill="#c9a06a" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M605 240 q-30 -50 0 -80 q30 30 0 80" fill="#5faa42" stroke="' + INK + '" stroke-width="3"/>';
    } else if (kind === "desert") {
      s += '<rect width="800" height="400" fill="#ffe9bf"/>' +
        '<circle cx="660" cy="80" r="46" fill="#f5b731" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M0 260 q120 -50 250 -10 q120 38 240 4 q140 -38 310 12 v134 H0z" fill="#f2d49b" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M120 230 l70 -110 l70 110z" fill="#e0b97a" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M300 240 l54 -84 l54 84z" fill="#e6c489" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M0 330 q150 30 300 0 t300 0 t200 0" fill="none" stroke="#d9b57d" stroke-width="5"/>';
    } else if (kind === "market") {
      s += '<rect width="800" height="400" fill="#ffeccb"/>' +
        '<rect x="0" y="300" width="800" height="100" fill="#d9b57d"/>' +
        '<rect x="60" y="120" width="260" height="20" fill="#e8453c" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M60 140 l30 90 l30 -90 l30 90 l30 -90 l30 90 l30 -90 l30 90 l30 -90z" fill="#fff" stroke="' + INK + '" stroke-width="2.6"/>' +
        '<rect x="70" y="230" width="240" height="70" fill="#c9a06a" stroke="' + INK + '" stroke-width="3"/>' +
        '<circle cx="120" cy="250" r="18" fill="#e8453c" stroke="' + INK + '" stroke-width="2.6"/>' +
        '<circle cx="170" cy="250" r="18" fill="#f5b731" stroke="' + INK + '" stroke-width="2.6"/>' +
        '<circle cx="220" cy="250" r="18" fill="#8fd06a" stroke="' + INK + '" stroke-width="2.6"/>' +
        '<rect x="470" y="140" width="250" height="20" fill="#2f6fd0" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M470 160 l25 80 l25 -80 l25 80 l25 -80 l25 80 l25 -80 l25 80 l25 -80z" fill="#fff" stroke="' + INK + '" stroke-width="2.6"/>';
    } else { /* bridge */
      s += sky + '<rect x="0" y="220" width="800" height="110" fill="#7ec8e3"/>' +
        '<path d="M0 232 q120 12 240 0 t240 0 t240 0" fill="none" stroke="#3f9fc4" stroke-width="6"/>' +
        '<path d="M-20 250 q420 -180 840 0" fill="none" stroke="#c9a06a" stroke-width="14"/>' +
        '<path d="M-20 250 q420 -180 840 0" fill="none" stroke="' + INK + '" stroke-width="4"/>' +
        '<path d="M120 196 v54 M260 150 v100 M400 136 v114 M540 150 v100 M680 196 v54" stroke="' + INK + '" stroke-width="4"/>' +
        '<rect x="0" y="330" width="800" height="70" fill="#d8c39c" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="0" y="318" width="800" height="16" fill="#e6dcc4" stroke="' + INK + '" stroke-width="3"/>';
    }
    return s + "</svg>";
  }

  /* ---------------- router ---------------- */
  var routes = {
    home: viewHome, index: viewIndex, lesson: viewLesson, dictionary: viewDictionary,
    achievements: viewAchievements, exam: viewExam
  };
  function parseHash() {
    var h = (location.hash || "#/").replace(/^#\/?/, "");
    var bits = h.split("/").filter(Boolean);
    if (!bits.length) return { name: "home", args: [] };
    return { name: bits[0], args: bits.slice(1) };
  }
  function go(hash) { location.hash = hash; }
  function paintNav(name) {
    $$("#mainNav a").forEach(function (a) { a.classList.toggle("on", a.getAttribute("data-nav") === name); });
    $("#mainNav").classList.remove("open");
    $("#menuBtn").setAttribute("aria-expanded", "false");
  }
  function paintHud() {
    var p = $("#ptsVal"), b = $("#bdgVal");
    if (p) p.textContent = ar(points());
    if (b) b.textContent = ar(ST.badges.length) + "/" + ar(DATA.badges.length);
  }

  /* ---------------- shared components ---------------- */
  function ringSvg(percent, size, color) {
    var r = (size || 76) / 2 - 7, c = 2 * Math.PI * r;
    var off = c * (1 - Math.min(1, percent / 100));
    return '<div class="ring" style="width:' + (size || 76) + 'px;height:' + (size || 76) + 'px">' +
      '<svg width="' + (size || 76) + '" height="' + (size || 76) + '" viewBox="0 0 ' + (size || 76) + ' ' + (size || 76) + '">' +
      '<circle cx="' + (size || 76) / 2 + '" cy="' + (size || 76) / 2 + '" r="' + r + '" fill="none" stroke="#e6dcc4" stroke-width="9"/>' +
      '<circle cx="' + (size || 76) / 2 + '" cy="' + (size || 76) / 2 + '" r="' + r + '" fill="none" stroke="' + (color || "#0f9b8e") + '" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + c + '" stroke-dashoffset="' + off + '"/>' +
      '</svg><span class="lbl">' + ar(Math.round(percent)) + "٪</span></div>";
  }
  function statCard(k, v, u, icon) {
    return '<div class="stat">' + (icon || "") + '<div class="k">' + esc(k) + '</div><div class="v">' + v + '</div><div class="u">' + esc(u || "") + "</div></div>";
  }
  function miniArt(kind, charId) {
    return bgSVG(kind) + (charId ? '<div style="position:absolute;bottom:0;left:12px;height:96%">' + charSVG(charId, "happy") + "</div>" : "");
  }
  function teacherBlock(text, segLabel) {
    return '<div class="teacher"><div class="av">' + charSVG("hebr", "happy") + "</div>" +
      '<div class="txt"><b class="font-d">حبر — صوت المدرس</b><div>' + esc(text) + "</div>" +
      (segLabel ? '<div class="seg">' + esc(segLabel) + "</div>" : "") + "</div></div>";
  }

  /* ---------------- home ---------------- */
  function viewHome(view) {
    var done = doneLessons(), prog = progressPct();
    var last = ST.lastLesson ? lessonById(ST.lastLesson) : null;
    var next = last || DATA.lessons[done] || DATA.lessons[0];

    var hero = el("section", "hero");
    hero.innerHTML =
      '<div class="hero-main">' +
        '<span class="jp">アラビア語</span>' +
        '<span class="eyebrow">مانجا العربي · ' + esc(DATA.meta.grade) + " · " + esc(DATA.meta.term) + "</span>" +
        "<h1>أهلاً يا بطل! جاهز نبدأ المانجا؟</h1>" +
        '<p class="sub">منصة تعليمية من ملزمة امتحانات اللغة العربية (١٠ نماذج بالإجابات). كل نموذج درس مستقل فيه ٧ أقسام: استماع، تعبير، قراءة، نصوص، قواعد، خط، وإملاء — مع شرح صوتي، أسئلة تفاعلية، نقاط وشارات.</p>' +
        '<div class="row" style="gap:8px;margin-top:6px">' +
          '<span class="pill red">١٠ نماذج</span><span class="pill blue">' + ar(DATA.stats.totalQuestions) + " سؤال</span>" +
          '<span class="pill green">' + ar(DATA.stats.dictionaryTerms) + ' مصطلح</span><span class="pill gold">اختبار نهائي ٦٠ دقيقة</span>' +
        "</div>" +
        '<div class="hero-actions">' +
          '<a class="btn" href="#/lesson/' + next.id + '">' + (last ? "كمّل من حيث ما وقفت" : "ابدأ أول درس") + " ←</a>" +
          '<a class="btn ghost" href="#/index">فهرس المنهج</a>' +
          '<a class="btn ghost" href="#/exam">الاختبار النهائي</a>' +
        "</div>" +
      "</div>" +
      '<div class="hero-side">' +
        '<div class="char-card">' +
          '<div class="char-art">' + charSVG("nour", "happy") + "</div>" +
          '<div class="bubble">أنا نور! هنقرأ الحكايات، نسمع النصوص، ونحل الامتحانات مع بعض. لو غلطت في سؤال، عادي — بنتعلم من الغلط!</div>' +
        "</div>" +
        '<div class="panel tight" style="box-shadow:var(--shadow-sm)">' +
          '<div class="spread"><span class="eyebrow">الخطوة الجاية</span><span class="pill">' + ar(prog) + "٪ خلصت</span></div>" +
          '<div style="font-family:var(--font-d);font-weight:700;margin:6px 0 8px">' + esc(next.title) + " — " + esc(next.tagline) + "</div>" +
          '<div class="bar"><span style="width:' + prog + '%"></span></div>' +
          '<div class="row" style="margin-top:10px"><a class="btn small blue" href="#/lesson/' + next.id + '">افتح الدرس</a>' +
          '<a class="btn small ghost" href="#/dictionary">القاموس</a></div>' +
        "</div>" +
      "</div>";
    view.appendChild(hero);

    var stats = el("section", "stats");
    stats.innerHTML =
      statCard("نسبة التقدم", '<div class="row" style="gap:10px;align-items:center">' + ringSvg(prog, 62) + "<div><div class='v'>" + ar(done) + "/" + ar(DATA.lessons.length) + "</div><div class='u'>درس مكتمل</div></div></div>", "") +
      statCard("مجموع النقاط", ar(points()), "١٥ نقطة لكل إجابة صحيحة") +
      statCard("الإجابات الصحيحة", ar(okCount()), "غلط: " + ar(badCount())) +
      statCard("الشارات", ar(ST.badges.length) + "/" + ar(DATA.badges.length), "من لوحة الإنجازات");
    view.appendChild(stats);

    var quick = el("section", "panel");
    quick.innerHTML =
      '<div class="spread"><div><h2 style="margin:0">خطوات سريعة</h2><p class="muted small" style="margin:4px 0 0">كل حاجة بتتحفظ لوحدها على جهازك.</p></div>' +
      '</div>' +
      '<div class="cards two" style="margin-top:14px">' +
        quickCard("فهرس المنهج", "١٠ دروس مرتبة في وحدتين، وكل درس ٧ أقسام.", "#/index", "blue", "book") +
        quickCard("القاموس التعليمي", ar(DATA.stats.dictionaryTerms) + " مصطلح نحوي ولغوي من الملزمة نفسها.", "#/dictionary", "teal", "search") +
        quickCard("لوحة الإنجازات", "نقاطك، شاراتك، ونتائج الاختبارات.", "#/achievements", "gold", "trophy") +
        quickCard("الاختبار النهائي", "٦٠ دقيقة، أسئلة من كل النماذج، والمؤقت بيكمل بعد الريفريش.", "#/exam", "", "timer") +
      "</div>";
    view.appendChild(quick);

    var recent = el("section", "panel", "");
    recent.style.marginTop = "18px";
    var rows = DATA.lessons.slice(0, 4).map(function (l) {
      var ls = ST.lessons[l.id] || {};
      return '<div class="res-item"><span><b class="font-d">' + esc(l.title) + "</b> — " + esc(l.tagline) + "</span>" +
        '<span class="pill ' + (ls.done ? "green" : "") + '">' + (ls.done ? "مكتمل" : "لم يبدأ") + "</span></div>";
    }).join("");
    recent.innerHTML = '<div class="spread"><h2 style="margin:0">أول ٤ نماذج</h2><a class="btn ghost small" href="#/index">شوف الكل</a></div>' + rows;
    view.appendChild(recent);
  }
  var QICONS = {
    book: '<path d="M6 5h11a4 4 0 014 4v22a6 6 0 00-4-2H6z" fill="#fff" stroke="#14161d" stroke-width="2.6"/><path d="M40 5H29a4 4 0 00-4 4v22a6 6 0 014-2h11z" fill="#dbe8ff" stroke="#14161d" stroke-width="2.6"/>',
    search: '<circle cx="20" cy="20" r="11" fill="#fff" stroke="#0fa3a3" stroke-width="5"/><path d="M29 29l10 10" stroke="#14161d" stroke-width="5" stroke-linecap="round"/>',
    trophy: '<path d="M13 6h22v9a11 11 0 01-22 0z" fill="#f5b731" stroke="#14161d" stroke-width="2.6"/><path d="M24 26v8M16 40h16" stroke="#14161d" stroke-width="3.2" stroke-linecap="round"/>',
    timer: '<circle cx="24" cy="26" r="14" fill="#fff" stroke="#14161d" stroke-width="3"/><path d="M24 18v9l6 4M18 6h12" stroke="#e8453c" stroke-width="3.4" stroke-linecap="round"/>'
  };
  function quickCard(title, desc, href, kind, icon) {
    var bg = kind === "blue" ? "#e7f0ff" : kind === "teal" ? "#e4f7f5" : kind === "gold" ? "#fff4d6" : "#ffeceb";
    return '<a class="lcard" href="' + href + '" style="text-decoration:none;color:inherit">' +
      '<div class="top" style="height:86px;background:' + bg + ';display:grid;place-items:center">' +
        '<svg viewBox="0 0 48 48" width="52" height="52" aria-hidden="true">' + (QICONS[icon] || "") + "</svg></div>" +
      '<div class="body"><h3>' + esc(title) + "</h3><div class='tag'>" + esc(desc) + "</div>" +
      '<div class="foot"><span class="pill">افتح</span></div></div></a>';
  }

  /* ---------------- index ---------------- */
  function viewIndex(view) {
    var head = el("section", "panel");
    head.innerHTML = '<div class="spread"><div><span class="eyebrow">فهرس المنهج</span><h1 style="margin:2px 0 4px;font-size:30px">١٠ نماذج امتحانات</h1>' +
      '<p class="muted" style="margin:0">كل نموذج درس مستقل بـ٧ أقسام. تقدر تبدأ أي درس من غير ما تخلص اللي قبله.</p></div>' +
      '<div class="row">' + ringSvg(progressPct(), 74) + "</div></div>";
    view.appendChild(head);

    DATA.units.forEach(function (u) {
      var sec = el("section", "unit");
      var lessons = u.lessons.map(lessonById).filter(Boolean);
      var doneN = lessons.filter(function (l) { return ST.lessons[l.id] && ST.lessons[l.id].done; }).length;
      sec.innerHTML = '<div class="unit-head"><h2>' + esc(u.title) + '</h2><span class="pill blue">' + esc(u.sub) + "</span>" +
        '<span class="pill green">' + ar(doneN) + "/" + ar(lessons.length) + " مكتمل</span></div>";
      var cards = el("div", "cards");
      lessons.forEach(function (l) {
        var ls = ST.lessons[l.id] || {};
        var qs = allQuestions(l).length;
        var answered = Object.keys(ls.answers || {}).length;
        var card = el("article", "lcard" + (ls.done ? " done" : ""));
        card.innerHTML =
          '<div class="top">' + miniArt(l.theme, l.n % 2 ? "nour" : "karim") + '<span class="num">نموذج ' + ar(l.n) + "</span></div>" +
          '<div class="body">' +
            "<h3>" + esc(l.title) + " — " + esc(l.tagline) + "</h3>" +
            '<div class="tag">' + esc(l.intro.slice(0, 92)) + "…</div>" +
            '<div class="bar"><span style="width:' + pct(answered, qs) + '%"></span></div>' +
            '<div class="foot"><span class="pill ' + (ls.done ? "green" : answered ? "gold" : "") + '">' +
              (ls.done ? "مكتمل" : answered ? "قيد الدراسة" : "لم يبدأ") + "</span>" +
              '<a class="btn small" href="#/lesson/' + l.id + '">' + (ls.done ? "راجع" : "ابدأ الدرس") + "</a></div>" +
          "</div>";
        cards.appendChild(card);
      });
      sec.appendChild(cards);
      view.appendChild(sec);
    });
  }

  /* ---------------- lesson ---------------- */
  var PART_INDEX = {};
  PARTS.forEach(function (p, i) { PART_INDEX[p.id] = i; });

  function viewLesson(view, args) {
    var lesson = lessonById(args[0]) || DATA.lessons[0];
    var partId = args[1] && PART_INDEX[args[1]] != null ? args[1] : "listen";
    ST.lastLesson = lesson.id; save();
    var L = lessonState(lesson.id);
    L.visited[partId] = true; save();

    var head = el("section", "panel");
    head.innerHTML =
      '<div class="lesson-head">' +
        '<div class="t"><span class="eyebrow">' + esc(DATA.meta.subject) + " · " + esc(DATA.meta.grade) + "</span>" +
        "<h1 style='margin:2px 0 4px;font-size:30px'>" + esc(lesson.title) + " — " + esc(lesson.tagline) + "</h1>" +
        '<p class="muted" style="margin:0">' + esc(lesson.intro) + "</p></div>" +
        '<div class="row">' + ringSvg(pct(Object.keys(L.answers).length, allQuestions(lesson).length), 74) +
        '<a class="btn ghost small" href="#/index">كل النماذج</a></div>' +
      "</div>";
    view.appendChild(head);

    /* --- manga scene --- */
    var sceneBox = el("section", "scene-wrap");
    view.appendChild(sceneBox);
    renderScene(sceneBox, lesson, !!ST.seenScene[lesson.id]);

    /* --- parts nav --- */
    var nav = el("div", "parts-nav");
    PARTS.forEach(function (p) {
      var qs = lessonQuestions(lesson, p.id).filter(function (q) { return q.type !== "open"; });
      var ans = qs.filter(function (q) { return L.answers[q.id]; }).length;
      var cls = "part-chip" + (p.id === partId ? " on" : "") + (qs.length && ans === qs.length ? " ok" : "");
      var b = el("button", cls, '<span class="n">' + p.n + "</span>" + esc(p.label) +
        (qs.length ? ' <span class="pill" style="padding:0 6px;font-size:11px">' + ar(ans) + "/" + ar(qs.length) + "</span>" : ""));
      b.type = "button";
      b.onclick = function () { TTS.stop(); go("#/lesson/" + lesson.id + "/" + p.id); };
      nav.appendChild(b);
    });
    view.appendChild(nav);

    var content = el("section", "");
    view.appendChild(content);
    renderPart(content, lesson, partId);

    /* --- footer nav --- */
    var i = PART_INDEX[partId];
    var foot = el("div", "row", "");
    foot.style.marginTop = "16px";
    var prev = el("button", "btn ghost", "→ القسم السابق");
    prev.type = "button"; prev.disabled = i === 0;
    prev.onclick = function () { go("#/lesson/" + lesson.id + "/" + PARTS[i - 1].id); };
    var next = el("button", "btn", PARTS[i + 1] ? "القسم التالي ←" : "ارجع للفهرس ←");
    next.type = "button";
    next.onclick = function () {
      if (PARTS[i + 1]) go("#/lesson/" + lesson.id + "/" + PARTS[i + 1].id);
      else go("#/index");
    };
    var finish = el("button", "btn gold", L.done ? "✓ الدرس مكتمل" : "خلّصت الدرس ✔");
    finish.type = "button";
    finish.disabled = L.done;
    finish.onclick = function () {
      var visitedAll = PARTS.every(function (p) { return L.visited[p.id]; });
      if (!visitedAll) {
        toast("لسه فيه أقسام ما فتحتهاش. خد لفة على الأقسام السبعة الأول.", "bad");
        return;
      }
      L.done = true; save(); checkBadges(); paintHud();
      toast("تمام! الدرس اتسجل كمكتمل 🎉", "ok");
      render();
    };
    foot.appendChild(prev); foot.appendChild(next); foot.appendChild(finish);
    view.appendChild(foot);
  }

  /* ---------------- manga scene ---------------- */
  function renderScene(box, lesson, alreadySeen) {
    var panels = lesson.scene.panels;
    var step = alreadySeen ? panels.length - 1 : 0;
    var playing = false;

    box.innerHTML = "";
    var top = el("div", "scene-top");
    top.innerHTML = '<div class="row" style="gap:8px"><span class="jp">漫画</span><h2>' + esc(lesson.scene.title) + "</h2></div>" +
      '<span class="pill gold">مشهد ' + ar(panels.length) + " لوحات</span>";
    box.appendChild(top);

    var grid = el("div", "panels");
    box.appendChild(grid);

    var ctl = el("div", "scene-ctl");
    var playBtn = el("button", "btn small", "▶ شغّل المشهد بالصوت");
    var nextBtn = el("button", "btn small ghost", "اللوحة اللي بعدها →");
    var skipBtn = el("button", "btn small ghost", "شوف المشهد كامل");
    var replayBtn = el("button", "btn small ghost", "⟲ من الأول");
    [playBtn, nextBtn, skipBtn, replayBtn].forEach(function (b) { b.type = "button"; });
    ctl.appendChild(playBtn); ctl.appendChild(nextBtn); ctl.appendChild(skipBtn); ctl.appendChild(replayBtn);
    box.appendChild(ctl);

    var note = el("div", "note blue small");
    note.style.margin = "0";
    note.innerHTML = "لو الصوت مش شغال عندك، اضغط «شوف المشهد كامل» واقرأ الفقاعات. الحوارات دي مقدمة للدرس، والمحتوى التعليمي كله من الملزمة.";
    box.appendChild(note);

    function paint() {
      grid.innerHTML = "";
      panels.forEach(function (p, idx) {
        if (idx > step) return;
        var f = el("div", "panel-frame");
        f.style.animationDelay = (idx === step ? "0s" : ".02s");
        var cast = (p.cast || []).map(function (c) {
          return '<div class="who">' + charSVG(c[0], c[1] || "happy") + "</div>";
        }).join("");
        f.innerHTML =
          '<div class="panel-art">' + bgSVG(p.bg) + "</div>" +
          '<div class="panel-cast">' + cast + "</div>" +
          (p.cap ? '<div class="panel-cap">' + esc(p.cap) + "</div>" : "") +
          '<span class="sfx" style="left:8%;bottom:14%">ドン</span>' +
          '<div class="panel-bubble" data-idx="' + idx + '"><span class="who">' + esc(charName(p.who)) + "</span>" + esc(p.text) + "</div>";
        grid.appendChild(f);
      });
      nextBtn.disabled = step >= panels.length - 1;
      if (step >= panels.length - 1) ST.seenScene[lesson.id] = true, save();
    }
    function speakPanel(idx, done) {
      var p = panels[idx];
      var c = DATA.characters.filter(function (x) { return x.id === p.who; })[0] || { voice: { pitch: 1, rate: 1 } };
      var b = $('.panel-bubble[data-idx="' + idx + '"]');
      if (b) b.classList.add("speaking");
      TTS.speak(p.text, c.voice, function () {
        if (b) b.classList.remove("speaking");
        if (done) done();
      });
    }
    function playAll() {
      if (playing) { TTS.stop(); playing = false; playBtn.textContent = "▶ شغّل المشهد بالصوت"; return; }
      playing = true; playBtn.textContent = "⏸ وقف الصوت";
      var i = 0;
      (function nextOne() {
        if (!playing) return;
        if (i >= panels.length) { playing = false; playBtn.textContent = "▶ شغّل المشهد بالصوت"; return; }
        step = Math.max(step, i); paint();
        speakPanel(i, function () { i++; nextOne(); });
      })();
    }
    playBtn.onclick = playAll;
    nextBtn.onclick = function () {
      if (step < panels.length - 1) { step++; paint(); speakPanel(step); }
    };
    skipBtn.onclick = function () { step = panels.length - 1; paint(); ST.seenScene[lesson.id] = true; save(); };
    replayBtn.onclick = function () { TTS.stop(); playing = false; playBtn.textContent = "▶ شغّل المشهد بالصوت"; step = 0; paint(); };
    paint();
  }

  /* ---------------- narration (teacher voice) ---------------- */
  function segmentsFor(lesson, partId) {
    var p = lesson.parts[partId], segs = [];
    if (partId === "listen") {
      segs.push({ label: "مقدمة", text: "قسم الاستماع. هنسمع نص، وبعد كده نجاوب أسئلة الفهم. اقفل الصوت الخارجي وركّز." });
      segs.push({ label: "النص", text: p.text });
      segs.push({ label: "المطلوب", text: "جاوب الأسئلة اللي تحت. الإجابات اللي هتشوفها هي الإجابات المطبوعة في نموذج إجابة الملزمة." });
    } else if (partId === "express") {
      segs.push({ label: "المطلوب", text: p.prompt });
      if (p.hint) segs.push({ label: "عناصر الإجابة", text: p.hint });
      segs.push({ label: "تنبيه", text: "القسم ده مكتوب عليه أجب بنفسك، يعني مفيش إجابة نموذجية مطبوعة. اكتب في المساحة، وراجع العناصر بنفسك." });
    } else if (partId === "read") {
      (p.passages || []).forEach(function (ps, i) {
        segs.push({ label: "قطعة " + ar(i + 1) + " — " + ps.src, text: ps.text });
      });
      segs.push({ label: "المطلوب", text: "اقرأ القطعة كويس، بعدين جاوب. أسئلة الاستخراج بتحتاج ترجع للنص." });
    } else if (partId === "poetry") {
      segs.push({ label: "الأبيات", text: p.lines.join(" . ") });
      segs.push({ label: "المطلوب", text: "اقرأ الأبيات، وبعدين جاوب أسئلة الفهم والجمال." });
    } else if (partId === "grammar") {
      segs.push({ label: "الفقرة", text: p.text });
      segs.push({ label: "المطلوب", text: "استخرج وأعرب زي ما السؤال بيطلب. راجع علامة الإعراب قبل ما تجاوب." });
    } else if (partId === "calli") {
      segs.push({ label: "السطر", text: p.text });
      segs.push({ label: "المطلوب", text: "اكتب السطر بخط النسخ في كراستك، وبعدين علّم على عناصر التقييم." });
    } else if (partId === "dictation") {
      segs.push({ label: "المطلوب", text: "اكتب ما يملى عليك. الملزمة مفيهاش نص إملاء مطبوع، فخلي حد يمليك من درس النموذج." });
    }
    return segs;
  }
  function narrationPlayer(lesson, partId) {
    var segs = segmentsFor(lesson, partId);
    var i = 0, playing = false;
    var wrap = el("div", "teacher");
    wrap.innerHTML = '<div class="av">' + charSVG("hebr", "happy") + "</div>" +
      '<div class="txt"><div class="spread"><b class="font-d">حبر — صوت المدرس</b><span class="seg" id="segLbl">مقطع ' + ar(1) + " من " + ar(segs.length) + "</span></div>" +
      '<div id="segTxt" style="margin:6px 0 8px">' + esc(segs[0].text) + "</div>" +
      '<div class="q-actions"><button class="btn small" type="button" id="nPlay">▶ اسمع الشرح</button>' +
      '<button class="btn small ghost" type="button" id="nPrev">→ السابق</button>' +
      '<button class="btn small ghost" type="button" id="nNext">التالي ←</button>' +
      '<button class="btn small ghost" type="button" id="nRep">⟲ أعِد</button></div></div>';
    var lbl = $(".seg", wrap), txt = $("#segTxt", wrap);
    function paintSeg() {
      lbl.textContent = "مقطع " + ar(i + 1) + " من " + ar(segs.length) + " — " + segs[i].label;
      txt.textContent = segs[i].text;
    }
    function playSeg() {
      playing = true;
      $("#nPlay", wrap).textContent = "⏸ وقف";
      TTS.speak(segs[i].text, { pitch: 1.05, rate: 0.92 }, function () {
        playing = false;
        var b = $("#nPlay", wrap); if (b) b.textContent = "▶ اسمع الشرح";
      });
    }
    $("#nPlay", wrap).onclick = function () {
      if (playing) { TTS.stop(); playing = false; this.textContent = "▶ اسمع الشرح"; return; }
      playSeg();
    };
    $("#nPrev", wrap).onclick = function () { TTS.stop(); i = Math.max(0, i - 1); paintSeg(); };
    $("#nNext", wrap).onclick = function () { TTS.stop(); i = Math.min(segs.length - 1, i + 1); paintSeg(); };
    $("#nRep", wrap).onclick = function () { TTS.stop(); paintSeg(); playSeg(); };
    return wrap;
  }

  /* ---------------- part renderers ---------------- */
  function renderPart(host, lesson, partId) {
    var p = lesson.parts[partId];
    var L = lessonState(lesson.id);
    var panel = el("section", "panel");
    var pInfo = PARTS[PART_INDEX[partId]];
    panel.innerHTML = '<div class="panel-title"><h2>' + pInfo.n + " " + esc(p.title) + "</h2>" +
      (p.source ? '<span class="pill blue">' + esc(p.source) + "</span>" : "") + "</div>";
    host.appendChild(panel);
    panel.appendChild(narrationPlayer(lesson, partId));

    function qs(list, withSource) {
      list.forEach(function (q) { panel.appendChild(renderQuestion(q, lesson, partId)); });
    }

    if (partId === "listen") {
      var c = el("div", "src-card");
      c.innerHTML = '<span class="src">' + esc(p.source) + " — النص المشكول من صفحة نصوص الاستماع</span>" +
        '<div class="passage">' + esc(p.text) + "</div>";
      panel.appendChild(c);
      panel.appendChild(el("div", "note", esc(p.tip)));
      qs(p.questions);
    } else if (partId === "read") {
      (p.passages || []).forEach(function (ps, i) {
        var c = el("div", "src-card");
        c.innerHTML = '<span class="src">قطعة ' + ar(i + 1) + " — " + esc(ps.src) + "</span>" +
          '<div class="passage">' + esc(ps.text) + "</div>";
        panel.appendChild(c);
        qs(ps.questions);
      });
    } else if (partId === "poetry") {
      var c2 = el("div", "src-card");
      c2.innerHTML = '<span class="src">' + esc(p.source) + "</span><div class='poem'>" +
        p.lines.map(function (l) { return '<span class="line">' + esc(l) + "</span>"; }).join("") + "</div>";
      panel.appendChild(c2);
      qs(p.questions);
    } else if (partId === "grammar") {
      var c3 = el("div", "src-card");
      c3.innerHTML = '<span class="src">الفقرة</span><div class="passage">' + esc(p.text) + "</div>";
      panel.appendChild(c3);
      qs(p.questions);
    } else if (partId === "express") {
      var c4 = el("div", "src-card");
      c4.innerHTML = '<span class="src">المطلوب في الامتحان</span><div class="passage" style="font-size:19px">' + esc(p.prompt) + "</div>" +
        (p.hint ? '<div class="note blue">' + esc(p.hint) + "</div>" : "");
      panel.appendChild(c4);
      panel.appendChild(el("div", "note red", esc(p.note)));
      var ta = el("textarea", "ta");
      ta.placeholder = "اكتب إجابتك هنا… (بتتحفظ لوحدها على جهازك)";
      ta.value = L.express || "";
      ta.oninput = function () { L.express = ta.value; save(); };
      panel.appendChild(ta);
      panel.appendChild(selfCheck(lesson, "express", p.checklist));
    } else if (partId === "calli") {
      var c5 = el("div", "src-card");
      c5.innerHTML = '<span class="src">السطر المطلوب كتابته</span><div class="poem" style="font-size:30px">' + esc(p.text) + "</div>";
      panel.appendChild(c5);
      panel.appendChild(el("div", "note red", esc(p.note)));
      var ta2 = el("textarea", "ta");
      ta2.placeholder = "اكتب السطر هنا كتدريب…";
      ta2.value = L.calli || "";
      ta2.oninput = function () { L.calli = ta2.value; save(); };
      panel.appendChild(ta2);
      panel.appendChild(selfCheck(lesson, "calli", p.checklist));
    } else if (partId === "dictation") {
      var c6 = el("div", "src-card");
      c6.innerHTML = '<span class="src">تعليمات القسم في الامتحان</span><div class="passage">«' + esc(p.instruction) + "»</div>";
      panel.appendChild(c6);
      panel.appendChild(el("div", "note red", esc(p.note)));
      var ta3 = el("textarea", "ta");
      ta3.placeholder = "اكتب هنا اللي حد يملّيه عليك…";
      ta3.value = L.dictation || "";
      ta3.oninput = function () { L.dictation = ta3.value; save(); };
      panel.appendChild(ta3);
      panel.appendChild(selfCheck(lesson, "dictation", p.checklist));
    }
  }

  function selfCheck(lesson, partId, items) {
    var L = lessonState(lesson.id);
    var box = el("div", "src-card");
    box.innerHTML = '<span class="src">تقييم نفسك — من غير درجة تلقائية</span>';
    (items || []).forEach(function (t, i) {
      var key = partId + ":" + i;
      var row = el("label", "opt");
      row.style.cursor = "pointer";
      row.innerHTML = '<input type="checkbox" ' + (L.checklist[key] ? "checked" : "") + ' style="width:18px;height:18px"> <span>' + esc(t) + "</span>";
      row.querySelector("input").onchange = function (e) {
        L.checklist[key] = e.target.checked; save();
        if (e.target.checked) toast("تمام — عنصر اتعلّم ✔", "ok");
      };
      box.appendChild(row);
    });
    return box;
  }

  /* ---------------- questions ---------------- */
  function renderQuestion(q, lesson, partId) {
    var L = lessonState(lesson.id);
    var prev = L.answers[q.id];
    var card = el("article", "q-card");
    card.setAttribute("data-qid", q.id);
    var typeLbl = q.type === "mcq" ? "اختيار من متعدد" : q.type === "tf" ? "صح / خطأ" : q.type === "open" ? "سؤال مقالي" : "أكمل";
    var head = '<div class="q-head"><span class="pill ' + (q.type === "open" ? "gold" : "blue") + '">' + typeLbl + "</span>" +
      (q.type !== "open" ? '<span class="pill">١٥ نقطة</span>' : '<span class="pill">بدون درجة تلقائية</span>') + "</div>";
    if (q.group) head += '<div class="q-group">' + esc(q.group) + "</div>";
    head += '<div class="q-txt">' + esc(q.q) + "</div>";
    card.innerHTML = head;
    var fb = el("div", "");
    var actions = el("div", "q-actions");

    if (q.type === "open") {
      var ta = el("textarea", "ta");
      ta.placeholder = "اكتب إجابتك…";
      ta.value = (prev && prev.val) || "";
      ta.oninput = function () { L.answers[q.id] = { ok: null, val: ta.value }; save(); };
      card.appendChild(ta);
      var showBtn = el("button", "btn small ghost", "اعرض الإجابة النموذجية");
      showBtn.type = "button";
      showBtn.onclick = function () {
        fb.className = "fb info";
        fb.innerHTML = "<b>الإجابة النموذجية من الملزمة:</b> " + esc(q.model || "—") +
          "<div class='small muted' style='margin-top:6px'>المنصة مش بتصحح السؤال المقالي تلقائيًا. قارن إجابتك بالنموذج.</div>";
      };
      actions.appendChild(showBtn);
      card.appendChild(actions);
      card.appendChild(fb);
      return card;
    }

    function resolve(ok, chosen) {
      L.answers[q.id] = { ok: ok, val: chosen };
      if (!ST.answered[q.id]) {
        ST.answered[q.id] = ok ? "ok" : "bad";
      } else if (ok && ST.answered[q.id] !== "ok") {
        ST.answered[q.id] = "ok";
      }
      save(); checkBadges(); paintHud();
    }

    if (q.type === "mcq") {
      var opts = el("div", "opts");
      q.opts.forEach(function (o, idx) {
        var b = el("button", "opt", '<span class="idx">' + ar(idx + 1) + "</span><span>" + esc(o) + "</span>");
        b.type = "button";
        b.onclick = function () {
          var ok = idx === q.a;
          $$(".opt", opts).forEach(function (x, j) {
            x.disabled = true;
            if (j === q.a) x.classList.add("right");
            if (j === idx && !ok) x.classList.add("wrong");
          });
          if (prev && prev.val === idx && prev.ok === true) { fb.className = "fb ok"; fb.innerHTML = "<b>جاوبت صح قبل كده.</b> " + esc(q.why || ""); return; }
          if (ok) {
            fb.className = "fb ok";
            fb.innerHTML = "<b>صح! +١٥ نقطة</b> " + esc(q.why || "");
          } else {
            card.classList.add("shake");
            fb.className = "fb bad";
            fb.innerHTML = "<b>مش صح.</b> الإجابة الصح: <b>" + esc(q.opts[q.a]) + "</b>" + (q.why ? " — " + esc(q.why) : "");
            var retry = el("button", "btn small ghost", "حاول تاني");
            retry.type = "button";
            retry.onclick = function () {
              $$(".opt", opts).forEach(function (x) { x.disabled = false; x.classList.remove("right", "wrong"); });
              fb.className = ""; fb.innerHTML = ""; retry.remove();
            };
            actions.appendChild(retry);
          }
          resolve(ok, idx);
          setTimeout(function () { card.classList.remove("shake"); }, 500);
        };
        opts.appendChild(b);
      });
      card.appendChild(opts);
      card.appendChild(actions);
      card.appendChild(fb);
      if (prev) {
        $$(".opt", opts).forEach(function (x, j) {
          x.disabled = true;
          if (j === q.a) x.classList.add("right");
          if (prev.val === j && prev.ok === false) x.classList.add("wrong");
        });
        fb.className = prev.ok ? "fb ok" : "fb bad";
        fb.innerHTML = prev.ok ? "<b>جاوبت صح.</b> " + esc(q.why || "") :
          "<b>الإجابة الصح:</b> " + esc(q.opts[q.a]) + (q.why ? " — " + esc(q.why) : "");
      }
      return card;
    }

    if (q.type === "tf") {
      var row = el("div", "row");
      row.style.marginTop = "8px";
      [["صح ✓", true], ["خطأ ✗", false]].forEach(function (pair) {
        var b = el("button", "btn small " + (pair[1] ? "" : "ghost"), pair[0]);
        b.type = "button";
        b.onclick = function () {
          var ok = pair[1] === !!q.a;
          $$("button", row).forEach(function (x) { x.disabled = true; });
          if (prev && prev.ok === true) { fb.className = "fb ok"; fb.innerHTML = "<b>جاوبت صح قبل كده.</b>"; return; }
          fb.className = ok ? "fb ok" : "fb bad";
          fb.innerHTML = ok ? "<b>صح! +١٥ نقطة</b>" : "<b>مش صح.</b> الإجابة الصح: <b>" + (q.a ? "✓" : "✗") + "</b>" + (q.why ? " — " + esc(q.why) : "");
          resolve(ok, pair[1]);
        };
        row.appendChild(b);
      });
      card.appendChild(row);
      card.appendChild(fb);
      if (prev) {
        $$("button", row).forEach(function (x) { x.disabled = true; });
        fb.className = prev.ok ? "fb ok" : "fb bad";
        fb.innerHTML = prev.ok ? "<b>جاوبت صح.</b>" : "<b>الإجابة الصح:</b> " + (q.a ? "✓" : "✗");
      }
      return card;
    }

    /* fill */
    var ar1 = el("div", "answer-row");
    var inp = el("input");
    inp.type = "text"; inp.placeholder = "اكتب الإجابة…"; inp.value = (prev && prev.val) || "";
    var sub = el("button", "btn small", "صحّح");
    sub.type = "button";
    var micBtn = el("button", "mic", "🎤 جاوب بالصوت");
    micBtn.type = "button";
    ar1.appendChild(inp); ar1.appendChild(sub); ar1.appendChild(micBtn);
    card.appendChild(ar1);
    card.appendChild(actions);
    card.appendChild(fb);

    function check(val, viaVoice) {
      var ok = matchAnswer(q.ans || [], val);
      if (prev && prev.ok === true) {
        fb.className = "fb ok"; fb.innerHTML = "<b>جاوبت صح قبل كده.</b> " + (q.show ? "الإجابة: " + esc(q.show) : "");
        return;
      }
      if (ok) {
        fb.className = "fb ok";
        fb.innerHTML = "<b>صح! +١٥ نقطة</b>" + (viaVoice ? " (من إجابتك الصوتية: «" + esc(val) + "»)" : "") +
          (q.show ? " — الإجابة النموذجية: " + esc(q.show) : "");
      } else {
        fb.className = "fb bad";
        fb.innerHTML = "<b>مش مطابقة للإجابة النموذجية.</b>" + (q.show ? " الصح: <b>" + esc(q.show) + "</b>" : "") +
          (q.why ? " — " + esc(q.why) : "") + "<div class='small muted' style='margin-top:4px'>لو إجابتك معناها صح بصيغة تانية، قارنها بالنموذج ده.</div>";
        card.classList.add("shake");
        setTimeout(function () { card.classList.remove("shake"); }, 500);
      }
      resolve(ok, val);
    }
    sub.onclick = function () {
      if (!inp.value.trim()) { toast("اكتب إجابتك الأول.", "bad"); inp.focus(); return; }
      check(inp.value);
    };
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); sub.click(); } });
    micBtn.onclick = function () {
      if (!SR) { toast("المتصفح ده مش بيدعم التعرف على الكلام. اكتب إجابتك بدل الصوت.", "bad"); return; }
      micBtn.classList.add("rec");
      micBtn.textContent = "🎙️ سامعك… اتكلم";
      listenOnce(function (res) {
        micBtn.classList.remove("rec");
        micBtn.textContent = "🎤 جاوب بالصوت";
        if (res.error) {
          toast(res.error === "not-allowed" ? "لازم تسمح للميكروفون من إعدادات المتصفح." : "مش سمعت حاجة. جرّب تاني.", "bad");
          return;
        }
        inp.value = res.text;
        var hit = (q.ans || []).some(function (a) { return matchAnswer([a], res.text); });
        check(hit ? res.text : res.text, true);
      });
    };
    if (prev) {
      inp.value = prev.val || "";
      fb.className = prev.ok ? "fb ok" : "fb bad";
      fb.innerHTML = prev.ok ? "<b>جاوبت صح.</b> " + (q.show ? "الإجابة: " + esc(q.show) : "") :
        (q.show ? "<b>الإجابة النموذجية:</b> " + esc(q.show) : "");
    }
    return card;
  }

  function matchAnswer(ansList, val) {
    var v = loose(val);
    if (!v) return false;
    for (var i = 0; i < (ansList || []).length; i++) {
      var a = loose(ansList[i]);
      if (!a) continue;
      if (v === a) return true;
      if (a.length >= 6 && v.indexOf(a) >= 0) return true;
      if (v.length >= 6 && a.indexOf(v) >= 0 && v.length >= a.length * 0.6) return true;
    }
    return false;
  }

  /* ---------------- dictionary ---------------- */
  function viewDictionary(view) {
    var state = { q: "", letter: "" };
    var head = el("section", "panel");
    head.innerHTML = '<div class="spread"><div><span class="eyebrow">القاموس التعليمي</span>' +
      "<h1 style='margin:2px 0 4px;font-size:30px'>" + ar(DATA.dictionary.length) + " مصطلح من الملزمة</h1>" +
      '<p class="muted" style="margin:0">كل مصطلح معاه تعريف مبسّط، وشاهد من الملزمة نفسها (سؤال + إجابة مطبوعة)، ولينك للدرس.</p></div>' +
      '<span class="pill purple">مرتب أبجديًا</span></div>';
    view.appendChild(head);

    var bar = el("div", "searchbar");
    var inp = el("input");
    inp.type = "search"; inp.placeholder = "دوّر على مصطلح… (مثال: مفعول، ظرف، تمييز)";
    bar.appendChild(inp);
    var sortBtn = el("button", "btn small ghost", "أ ↔ ي ترتيب أبجدي");
    sortBtn.type = "button";
    bar.appendChild(sortBtn);
    var count = el("span", "pill blue", "");
    bar.appendChild(count);
    view.appendChild(bar);

    var alpha = el("div", "alpha");
    var letters = [];
    DATA.dictionary.forEach(function (d) {
      var l = d.term.replace(/^ال/, "").charAt(0);
      if (letters.indexOf(l) < 0) letters.push(l);
    });
    letters.sort(function (a, b) { return a.localeCompare(b, "ar"); });
    var allBtn = el("button", "on", "الكل");
    allBtn.type = "button";
    allBtn.onclick = function () { state.letter = ""; paintAlpha(); paint(); };
    alpha.appendChild(allBtn);
    letters.forEach(function (l) {
      var b = el("button", "", l);
      b.type = "button";
      b.onclick = function () { state.letter = l; paintAlpha(); paint(); };
      alpha.appendChild(b);
    });
    function paintAlpha() {
      $$("button", alpha).forEach(function (b, i) {
        b.classList.toggle("on", i === 0 ? state.letter === "" : b.textContent === state.letter);
      });
    }
    view.appendChild(alpha);

    var grid = el("div", "dict-grid");
    view.appendChild(grid);

    function paint() {
      grid.innerHTML = "";
      var list = DATA.dictionary.filter(function (d) {
        var l = d.term.replace(/^ال/, "").charAt(0);
        var okL = !state.letter || l === state.letter;
        var okQ = !state.q || norm(d.term).indexOf(norm(state.q)) >= 0 || norm(d.simple).indexOf(norm(state.q)) >= 0;
        return okL && okQ;
      });
      if (state.sortDir === -1) list = list.slice().reverse();
      count.textContent = ar(list.length) + " نتيجة";
      if (!list.length) {
        grid.appendChild(el("div", "note", "مفيش مصطلح بالبحث ده. جرّب كلمة تانية."));
        return;
      }
      list.forEach(function (d) {
        var card = el("article", "term-card");
        var th = el("div", "th");
        th.innerHTML = "<h3>" + esc(d.term) + '</h3><span class="pill">' + ar(d.evidence.length) + " شاهد</span>";
        th.onclick = function () {
          card.classList.toggle("open");
          if (card.classList.contains("open") && ST.dictOpened.indexOf(d.term) < 0) {
            ST.dictOpened.push(d.term); save(); checkBadges();
          }
        };
        var tb = el("div", "tb");
        tb.innerHTML = '<div style="margin-bottom:8px">' + esc(d.simple) + "</div>" +
          '<div class="ev"><div class="lab">من الملزمة:</div>' +
          d.evidence.map(function (e) {
            return "<div style='margin-top:6px'>• «" + esc(e.q) + "»<br><span class='muted'>الإجابة المطبوعة: </span><b>" + esc(e.a) + "</b>" +
              " <span class='muted small'>(" + esc(e.lessonTitle) + ")</span></div>";
          }).join("") + "</div>" +
          '<div class="row" style="margin-top:10px">' +
          (d.lessons || []).slice(0, 3).map(function (lid) {
            var l = lessonById(lid);
            return '<a class="btn small ghost" href="#/lesson/' + lid + '">افتح ' + esc(l ? l.title : lid) + "</a>";
          }).join("") + "</div>";
        card.appendChild(th); card.appendChild(tb);
        grid.appendChild(card);
      });
    }
    inp.oninput = function () { state.q = inp.value; paint(); };
    sortBtn.onclick = function () { state.sortDir = state.sortDir === -1 ? 1 : -1; paint(); };
    paint();
  }

  /* ---------------- achievements ---------------- */
  function viewAchievements(view) {
    var done = doneLessons(), prog = progressPct();
    var results = (ST.exam && ST.exam.result) ? [ST.exam.result] : [];
    var head = el("section", "panel");
    head.innerHTML = '<div class="spread"><div><span class="eyebrow">لوحة الإنجازات</span>' +
      "<h1 style='margin:2px 0 4px;font-size:30px'>شطارتك في الأرقام</h1>" +
      '<p class="muted" style="margin:0">كل حاجة هنا محفوظة على جهازك، وبتفضل موجودة بعد ما تقفل المتصفح.</p></div>' +
      ringSvg(prog, 92, "#e8453c") + "</div>";
    view.appendChild(head);

    var stats = el("section", "stats");
    stats.innerHTML =
      statCard("إجمالي النقاط", ar(points()), "١٥ لكل إجابة صحيحة") +
      statCard("إجابات صحيحة", ar(okCount()), "من " + ar(DATA.stats.totalQuestions) + " سؤال") +
      statCard("إجابات خاطئة", ar(badCount()), "الغلط جزء من التعلم") +
      statCard("دروس مكتملة", ar(done) + "/" + ar(DATA.lessons.length), "نسبة الإتمام " + ar(prog) + "٪");
    view.appendChild(stats);

    var chartCard = el("section", "panel");
    chartCard.style.marginTop = "16px";
    chartCard.innerHTML = "<h2 style='margin-top:0'>أسئلة تم حلها في كل نموذج</h2>";
    var chart = el("div", "chart");
    DATA.lessons.forEach(function (l) {
      var ls = ST.lessons[l.id] || {};
      var tot = allQuestions(l).length;
      var got = Object.keys(ls.answers || {}).length;
      var h = Math.max(4, Math.round((got / Math.max(1, tot)) * 120));
      var col = el("div", "col");
      col.innerHTML = '<div class="track"><div class="b" style="height:' + h + 'px;background:' + (ls.done ? "#1f9d55" : "#2f6fd0") + '"></div></div>' +
        '<span class="lb">' + ar(l.n) + "</span>";
      col.title = l.title + ": " + ar(got) + " من " + ar(tot);
      chart.appendChild(col);
    });
    chartCard.appendChild(chart);
    chartCard.appendChild(el("p", "small muted", "العمود = عدد الأسئلة اللي حليتها في النموذج. الأخضر = الدرس مكتمل."));
    view.appendChild(chartCard);

    var badgesCard = el("section", "panel");
    badgesCard.style.marginTop = "16px";
    badgesCard.innerHTML = "<h2 style='margin-top:0'>الشارات (" + ar(ST.badges.length) + "/" + ar(DATA.badges.length) + ")</h2>";
    var grid = el("div", "ach-grid");
    DATA.badges.forEach(function (b) {
      var has = ST.badges.indexOf(b.id) >= 0;
      var c = el("div", "badge-card" + (has ? "" : " locked"));
      c.innerHTML = '<div class="ico">' + badgeIcon(b.icon) + "</div><h3>" + esc(b.name) + "</h3><p>" + esc(b.desc) + "</p>" +
        '<div class="pill ' + (has ? "green" : "") + '" style="margin-top:8px">' + (has ? "مكتسبة" : "لسه") + "</div>";
      grid.appendChild(c);
    });
    badgesCard.appendChild(grid);
    view.appendChild(badgesCard);

    var resCard = el("section", "panel");
    resCard.style.marginTop = "16px";
    var resHtml = "<h2 style='margin-top:0'>نتائج الاختبارات</h2>";
    if (!ST.exam || !ST.exam.result) {
      resCard.innerHTML = resHtml + "<div class='note'>لسه ما عملتش الاختبار النهائي. <a href='#/exam'>ابدأه من هنا</a>.</div>";
    } else {
      var r = ST.exam.result;
      resCard.innerHTML = resHtml +
        "<div class='res-item'><span>آخر اختبار — " + esc(new Date(r.ts).toLocaleString("ar-EG")) + "</span>" +
        '<span class="pill ' + (r.pct >= 50 ? "green" : "red") + '">' + ar(r.pct) + "٪</span></div>" +
        "<div class='res-item'><span>صح / غلط / بدون إجابة</span><span>" + ar(r.correct) + " / " + ar(r.wrong) + " / " + ar(r.unanswered) + "</span></div>" +
        "<div class='res-item'><span>النقاط اللي اتضافت من الاختبار</span><span>+" + ar(r.pointsAdded || 0) + "</span></div>";
    }
    view.appendChild(resCard);
  }
  function badgeIcon(kind) {
    var c = { star: "#f5b731", flame: "#e8453c", book: "#2f6fd0", trophy: "#f5b731", crown: "#6b4fbb", ear: "#0fa3a3", search: "#1f9d55" }[kind] || "#f5b731";
    var p = {
      star: '<path d="M24 6l4.6 9.9 10.8 1.2-8 7.4 2.2 10.6L24 29.8 14.4 35l2.2-10.6-8-7.4 10.8-1.2z" fill="' + c + '" stroke="#14161d" stroke-width="2.4"/>',
      flame: '<path d="M24 5c8 9 12 14 12 20a12 12 0 11-24 0c0-6 4-11 12-20z" fill="' + c + '" stroke="#14161d" stroke-width="2.4"/><path d="M24 20c4 4 5 7 5 9a5 5 0 11-10 0c0-2 1-5 5-9z" fill="#fff8e1"/>',
      book: '<path d="M8 9h12a4 4 0 014 4v22a6 6 0 00-4-2H8z" fill="' + c + '" stroke="#14161d" stroke-width="2.4"/><path d="M40 9H28a4 4 0 00-4 4v22a6 6 0 014-2h12z" fill="#e7f0ff" stroke="#14161d" stroke-width="2.4"/>',
      trophy: '<path d="M14 8h20v8a10 10 0 01-20 0z" fill="' + c + '" stroke="#14161d" stroke-width="2.4"/><path d="M24 26v8M16 40h16" stroke="#14161d" stroke-width="3" stroke-linecap="round"/>',
      crown: '<path d="M8 34l4-20 8 8 4-12 4 12 8-8 4 20z" fill="' + c + '" stroke="#14161d" stroke-width="2.4"/>',
      ear: '<path d="M30 10a12 12 0 00-12 12v6a8 8 0 0016 0" fill="none" stroke="' + c + '" stroke-width="4" stroke-linecap="round"/><path d="M30 10c6 0 10 4 10 10s-6 6-6 10" fill="none" stroke="#14161d" stroke-width="3"/>',
      search: '<circle cx="22" cy="22" r="11" fill="#fff" stroke="' + c + '" stroke-width="5"/><path d="M31 31l9 9" stroke="#14161d" stroke-width="5" stroke-linecap="round"/>'
    }[kind] || "";
    return '<svg viewBox="0 0 48 48" width="46" height="46">' + p + "</svg>";
  }

  /* ---------------- final exam ---------------- */
  function examList() {
    var voiceIds = {};
    (DATA.exam.voiceQuestions || []).forEach(function (q) { voiceIds[q.id] = true; });
    var auto = DATA.exam.questions.map(function (q) {
      return { key: q.id, q: q, mode: voiceIds[q.id] ? "voice" : "auto" };
    });
    var opens = (DATA.exam.openQuestions || []).map(function (q, i) {
      return { key: "open-" + i, q: q, mode: "open" };
    });
    return auto.concat(opens);
  }
  var tickTimer = null;
  function stopTick() { if (tickTimer) { clearInterval(tickTimer); tickTimer = null; } }

  function viewExam(view) {
    stopTick();
    if (ST.exam && ST.exam.submitted && ST.exam.result) return renderExamResult(view);
    if (ST.exam && ST.exam.startedAt) return renderExamRunning(view);
    renderExamIntro(view);
  }

  function renderExamIntro(view) {
    var list = examList();
    var graded = list.filter(function (x) { return x.mode !== "open"; }).length;
    var opens = list.length - graded;
    var p = el("section", "panel");
    p.innerHTML =
      '<span class="eyebrow">الاختبار النهائي</span>' +
      "<h1 style='margin:2px 0 8px;font-size:32px'>امتحان شامل على النماذج العشرة</h1>" +
      '<p class="muted">الأسئلة كلها من الملزمة: اختيار من متعدد، أكمل، صح/خطأ، وأسئلة مقالية للمقارنة مع الإجابة النموذجية.</p>' +
      '<div class="stats" style="grid-template-columns:repeat(3,1fr)">' +
        statCard("المدة", "٦٠ دقيقة", "المؤقت بيكمل حتى لو عملت ريفريش") +
        statCard("الأسئلة", ar(list.length), ar(graded) + " بتصحيح تلقائي + " + ar(opens) + " مقالي") +
        statCard("الدرجة", ar(graded * 5) + " نقطة", "٥ نقاط لكل سؤال تلقائي") +
      "</div>" +
      '<div class="note blue"><b>قبل ما تبدأ:</b> المؤقت بيبدأ فورًا ومش بيتوقف. إجاباتك بتتحفظ أول بأول. عند انتهاء الوقت الاختبار بيتسلّم لوحده. الأسئلة المقالية مش بتتصحح تلقائيًا — هتشوف الإجابة النموذجية للمقارنة.</div>' +
      '<div class="row"><button class="btn" id="startExam" type="button">ابدأ الاختبار دلوقتي ←</button>' +
      '<a class="btn ghost" href="#/index">رجوع للمنهج</a></div>';
    view.appendChild(p);
    $("#startExam", p).onclick = function () {
      modal("متأكد تبدأ الاختبار؟", "<p>المؤقت ٦٠ دقيقة بيبدأ حالًا. لو خرجت من الصفحة ورجعت، الوقت بيكمل عادي.</p>", [
        { label: "ابدأ", kind: "", onClick: function () {
            ST.exam = { startedAt: Date.now(), endsAt: Date.now() + DATA.exam.durationMin * 60000, answers: {}, submitted: false, cur: 0 };
            save(); render();
          } },
        { label: "لسه", kind: "ghost" }
      ]);
    };
  }

  function renderExamRunning(view) {
    var list = examList();
    var ex = ST.exam;
    if (!ex.answers) ex.answers = {};
    var cur = Math.min(ex.cur || 0, list.length - 1);

    var bar = el("div", "timerbar");
    bar.innerHTML = '<div class="row" style="gap:10px"><b class="font-d">الاختبار النهائي</b>' +
      '<span class="pill gold">' + ar(list.length) + " سؤال</span></div>" +
      '<div class="row" style="gap:10px"><span>الوقت الباقي</span><span class="clock" id="clock">--:--</span>' +
      '<button class="btn small gold" id="submitExam" type="button">سلّم الاختبار</button></div>';
    view.appendChild(bar);

    var prog = el("div", "progress-line");
    prog.innerHTML = '<span style="width:' + pct(Object.keys(ex.answers).length, list.length) + '%"></span>';
    view.appendChild(prog);

    var pal = el("div", "palette");
    view.appendChild(pal);
    var qHost = el("div", "");
    view.appendChild(qHost);

    function paintPalette() {
      pal.innerHTML = "";
      list.forEach(function (item, i) {
        var b = el("button", (ex.answers[item.key] != null ? "ans " : "") + (i === cur ? "cur " : "") + (item.mode === "open" ? "open-q" : ""), ar(i + 1));
        b.type = "button";
        b.title = item.q.q.slice(0, 60);
        b.onclick = function () { ex.cur = i; save(); paintQ(); paintPalette(); };
        pal.appendChild(b);
      });
    }

    function paintQ() {
      var item = list[cur];
      qHost.innerHTML = "";
      var card = el("section", "exam-q");
      var head = el("div", "q-head");
      head.innerHTML = '<span class="pill">سؤال ' + ar(cur + 1) + " من " + ar(list.length) + "</span>" +
        '<span class="pill ' + (item.mode === "open" ? "gold" : "blue") + '">' +
        (item.mode === "open" ? "مقالي" : item.mode === "voice" ? "إجابة صوتية" : item.q.type === "mcq" ? "اختيار من متعدد" : item.q.type === "tf" ? "صح / خطأ" : "أكمل") + "</span>" +
        '<span class="pill purple">' + esc(item.q.lessonTitle || "") + "</span>";
      card.appendChild(head);
      if (item.q.group) card.appendChild(el("div", "q-group", esc(item.q.group)));
      card.appendChild(el("div", "q-txt", esc(item.q.q)));

      if (item.mode === "open") {
        var ta = el("textarea", "ta");
        ta.placeholder = "اكتب إجابتك… (بتتحفظ لوحدها)";
        ta.value = ex.answers[item.key] || "";
        ta.oninput = function () { ex.answers[item.key] = ta.value; save(); paintPalette(); };
        card.appendChild(ta);
        card.appendChild(el("div", "note", "السؤال ده مش بيتصحح تلقائيًا. بعد التسليم هتشوف الإجابة النموذجية وتقارن."));
      } else if (item.q.type === "mcq") {
        var opts = el("div", "opts");
        item.q.opts.forEach(function (o, idx) {
          var b = el("button", "opt" + (ex.answers[item.key] === idx ? " sel" : ""), '<span class="idx">' + ar(idx + 1) + "</span><span>" + esc(o) + "</span>");
          b.type = "button";
          b.onclick = function () {
            ex.answers[item.key] = idx; save(); paintPalette(); paintQ();
          };
          opts.appendChild(b);
        });
        card.appendChild(opts);
      } else if (item.q.type === "tf") {
        var row = el("div", "row");
        [["صح ✓", true], ["خطأ ✗", false]].forEach(function (pair) {
          var b = el("button", "btn small " + (ex.answers[item.key] === pair[1] ? "" : "ghost"), pair[0]);
          b.type = "button";
          b.onclick = function () { ex.answers[item.key] = pair[1]; save(); paintPalette(); paintQ(); };
          row.appendChild(b);
        });
        card.appendChild(row);
      } else {
        var ar1 = el("div", "answer-row");
        var inp = el("input");
        inp.type = "text"; inp.placeholder = "اكتب الإجابة…";
        inp.value = ex.answers[item.key] || "";
        inp.oninput = function () { ex.answers[item.key] = inp.value; save(); paintPalette(); };
        ar1.appendChild(inp);
        if (item.mode === "voice") {
          var micBtn = el("button", "mic", "🎤 جاوب بالصوت");
          micBtn.type = "button";
          micBtn.onclick = function () {
            if (!SR) { toast("المتصفح مش بيدعم التعرف على الكلام. اكتب إجابتك.", "bad"); return; }
            micBtn.classList.add("rec"); micBtn.textContent = "🎙️ سامعك…";
            listenOnce(function (res) {
              micBtn.classList.remove("rec"); micBtn.textContent = "🎤 جاوب بالصوت";
              if (res.error) { toast("مش سمعت حاجة. جرّب تاني أو اكتب.", "bad"); return; }
              inp.value = res.text; ex.answers[item.key] = res.text; save(); paintPalette();
              toast("اتسجل: " + res.text.slice(0, 40), "ok");
            });
          };
          ar1.appendChild(micBtn);
        }
        card.appendChild(ar1);
        card.appendChild(el("div", "note small", "التصحيح بيقارن إجابتك بالإجابات المقبولة في الملزمة، وبيتجاهل التشكيل والمسافات الزيادة."));
      }

      var nav = el("div", "row", "");
      nav.style.marginTop = "12px";
      var prev = el("button", "btn ghost small", "→ السابق"); prev.type = "button"; prev.disabled = cur === 0;
      prev.onclick = function () { cur--; ex.cur = cur; save(); paintQ(); paintPalette(); };
      var next = el("button", "btn small", cur === list.length - 1 ? "سلّم الاختبار" : "التالي ←"); next.type = "button";
      next.onclick = function () {
        if (cur < list.length - 1) { cur++; ex.cur = cur; save(); paintQ(); paintPalette(); }
        else askSubmit();
      };
      nav.appendChild(prev); nav.appendChild(next);
      card.appendChild(nav);
      qHost.appendChild(card);
    }

    function askSubmit() {
      var answered = Object.keys(ex.answers).filter(function (k) { return String(ex.answers[k]).trim() !== ""; }).length;
      modal("تسلّم الاختبار؟", "<p>جاوبت على " + ar(answered) + " من " + ar(list.length) + " سؤال. بعد التسليم مش هتقدر تعدّل.</p>", [
        { label: "سلّم", kind: "", onClick: function () { submitExam(false); } },
        { label: "لسه", kind: "ghost" }
      ]);
    }
    $("#submitExam", bar).onclick = askSubmit;

    function tick() {
      var left = (ex.endsAt - Date.now()) / 1000;
      var clock = $("#clock");
      if (clock) clock.textContent = mmss(left);
      if (bar) bar.classList.toggle("low", left <= 300);
      if (left <= 0) { stopTick(); submitExam(true); }
    }
    tick();
    tickTimer = setInterval(tick, 1000);
    paintPalette(); paintQ();
  }

  function submitExam(auto) {
    stopTick();
    var ex = ST.exam; if (!ex) return;
    var list = examList();
    var correct = 0, wrong = 0, unanswered = 0, graded = 0, pointsAdded = 0;
    list.forEach(function (item) {
      if (item.mode === "open") return;
      graded++;
      var val = ex.answers ? ex.answers[item.key] : null;
      if (val == null || String(val).trim() === "") { unanswered++; return; }
      var ok = false;
      if (item.q.type === "mcq") ok = Number(val) === item.q.a;
      else if (item.q.type === "tf") ok = (val === true || val === "true") === !!item.q.a;
      else ok = matchAnswer(item.q.ans || [], val);
      if (ok) {
        correct++;
        if (ST.answered[item.q.id] !== "ok") { ST.answered[item.q.id] = "ok"; pointsAdded += POINTS; }
      } else {
        wrong++;
        if (!ST.answered[item.q.id]) ST.answered[item.q.id] = "bad";
      }
    });
    ex.submitted = true;
    ex.result = {
      ts: Date.now(), correct: correct, wrong: wrong, unanswered: unanswered, graded: graded,
      total: list.length, pct: pct(correct, graded), pointsAdded: pointsAdded, auto: !!auto,
      answers: ex.answers, durationSec: Math.round((Date.now() - ex.startedAt) / 1000)
    };
    save(); checkBadges(); paintHud();
    toast(auto ? "الوقت خلص — الاختبار اتسلّم تلقائيًا." : "الاختبار اتسلّم. شوف نتيجتك 👇", auto ? "bad" : "ok");
    render();
  }

  function renderExamResult(view) {
    var r = ST.exam.result;
    var list = examList();
    var p = el("section", "panel");
    p.innerHTML =
      '<div class="spread"><div><span class="eyebrow">نتيجة الاختبار</span>' +
      "<h1 style='margin:2px 0 6px;font-size:30px'>" + (r.pct >= 50 ? "برافو! نتيجة كويسة" : "محتاج مراجعة، بس عادي") + "</h1>" +
      '<p class="muted" style="margin:0">' + (r.auto ? "الوقت خلص والاختبار اتسلّم تلقائيًا. " : "") +
      "المدة: " + mmss(r.durationSec) + " — " + esc(new Date(r.ts).toLocaleString("ar-EG")) + "</p></div>" +
      '<div class="row">' + ringSvg(r.pct, 96, r.pct >= 50 ? "#1f9d55" : "#e8453c") + "</div></div>" +
      '<div class="stats" style="grid-template-columns:repeat(4,1fr);margin-top:14px">' +
        statCard("الدرجة", ar(r.pct) + "٪", "من " + ar(r.graded) + " سؤال تلقائي") +
        statCard("صح", ar(r.correct), "") + statCard("غلط", ar(r.wrong), "") + statCard("بدون إجابة", ar(r.unanswered), "") +
      "</div>" +
      '<div class="note blue">الأسئلة المقالية (' + ar(list.length - r.graded) + ") مش داخلة في النسبة، لأنها بتتقارن بالإجابة النموذجية مش بتتصحح آليًا. النقاط اللي اتضافت: +" + ar(r.pointsAdded || 0) + ".</div>" +
      '<div class="row"><a class="btn ghost" href="#/index">رجوع للمنهج</a>' +
      '<a class="btn ghost" href="#/achievements">لوحة الإنجازات</a>' +
      '<button class="btn" id="again" type="button">اختبار جديد</button></div>';
    view.appendChild(p);
    $("#again", p).onclick = function () {
      modal("اختبار جديد؟", "<p>ده هيبدأ مؤقت جديد ٦٠ دقيقة ويمسح إجابات الاختبار القديم (نقاطك وشاراتك مش هتتأثر).</p>", [
        { label: "ابدأ من جديد", kind: "", onClick: function () { ST.exam = null; save(); render(); } },
        { label: "إلغاء", kind: "ghost" }
      ]);
    };

    var rev = el("section", "panel");
    rev.style.marginTop = "16px";
    rev.innerHTML = "<h2 style='margin-top:0'>مراجعة الأسئلة</h2>";
    list.forEach(function (item, i) {
      var val = (ST.exam.answers || {})[item.key];
      var status = "unanswered", label = "بدون إجابة";
      if (item.mode === "open") { status = "unanswered"; label = "مقالي — قارن بالنموذج"; }
      else if (val != null && String(val).trim() !== "") {
        var ok = false;
        if (item.q.type === "mcq") ok = Number(val) === item.q.a;
        else if (item.q.type === "tf") ok = (val === true || val === "true") === !!item.q.a;
        else ok = matchAnswer(item.q.ans || [], val);
        status = ok ? "ok" : "bad"; label = ok ? "صح" : "غلط";
      }
      var box = el("div", "review-item " + status);
      var mine = item.mode === "open" ? (val || "—") : item.q.type === "mcq" ? (val != null ? item.q.opts[val] : "—") :
        item.q.type === "tf" ? (val === true || val === "true" ? "صح" : val === false || val === "false" ? "خطأ" : "—") : (val || "—");
      var right = item.mode === "open" ? (item.q.model || "—") : item.q.type === "mcq" ? item.q.opts[item.q.a] :
        item.q.type === "tf" ? (item.q.a ? "صح ✓" : "خطأ ✗") : (item.q.show || (item.q.ans || [""])[0]);
      box.innerHTML = '<div class="row" style="justify-content:space-between"><b class="font-d">' + ar(i + 1) + ". " + esc(item.q.q) + "</b>" +
        '<span class="pill ' + (status === "ok" ? "green" : status === "bad" ? "red" : "gold") + '">' + label + "</span></div>" +
        '<div class="small" style="margin-top:6px">إجابتك: <b>' + esc(mine) + "</b></div>" +
        (item.mode === "open" ? '<div class="small" style="margin-top:4px">الإجابة النموذجية: <b>' + esc(right) + "</b></div>" :
          '<div class="small" style="margin-top:4px">الصح: <b>' + esc(right) + "</b>" + (item.q.why ? " — " + esc(item.q.why) : "") + "</div>");
      rev.appendChild(box);
    });
    view.appendChild(rev);
  }

  /* ---------------- boot ---------------- */
  function bindChrome() {
    var menuBtn = $("#menuBtn");
    if (menuBtn) menuBtn.onclick = function () {
      var nav = $("#mainNav");
      var open = nav.classList.toggle("open");
      this.setAttribute("aria-expanded", open ? "true" : "false");
    };
    var sound = $("#soundBtn");
    if (sound) {
      sound.setAttribute("aria-pressed", ST.sound ? "true" : "false");
      sound.onclick = function () {
        ST.sound = !ST.sound; save();
        this.setAttribute("aria-pressed", ST.sound ? "true" : "false");
        if (!ST.sound) TTS.stop();
        toast(ST.sound ? "الصوت مفتوح" : "الصوت مقفول", "ok");
      };
    }
    var reset = $("#resetBtn");
    if (reset) reset.onclick = function () {
      modal("إعادة ضبط التقدم؟", "<p>ده هيمسح النقاط، الشارات، إجاباتك، ونتيجة الاختبار من الجهاز. مش ممكن نرجّعها.</p>", [
        { label: "امسح كل حاجة", kind: "", onClick: function () {
            localStorage.removeItem(KEY);
            ST = load(); paintHud(); toast("اتمسح التقدم. بداية جديدة!", "ok"); render();
          } },
        { label: "إلغاء", kind: "ghost" }
      ]);
    };
    window.addEventListener("hashchange", function () { render(); });
    window.addEventListener("error", function (e) {
      toast("حصل خطأ في الصفحة: " + (e.message || ""), "bad");
    });
  }

  function render() {
    stopTick();
    var r = parseHash();
    TTS.stop();
    var view = $("#view");
    view.innerHTML = "";
    var fn = routes[r.name] || routes.home;
    try {
      fn(view, r.args);
    } catch (err) {
      view.innerHTML = "";
      var p = el("section", "panel");
      p.innerHTML = "<h2>حصلت مشكلة في تحميل الصفحة</h2><p class='muted'>" + esc(err.message || String(err)) + "</p>" +
        "<a class='btn' href='#/'>رجوع للرئيسية</a>";
      view.appendChild(p);
      if (window.console) console.error(err);
    }
    paintNav(r.name);
    paintHud();
    window.scrollTo(0, 0);
  }

  bindChrome();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", render);
  else render();
})();
