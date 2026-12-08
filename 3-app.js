/* وِرد — تطبيق أذكار بسيط يعمل بدون إنترنت */
(function () {
  "use strict";

  var DATA = window.WIRD_DATA || { sessions: [], items: {} };
  var STORE = {
    settings: "wird.settings.v1",
    counts: "wird.counts.v1",
    pos: "wird.pos.v1"
  };

  var SESSIONS = DATA.sessions || [];
  var ITEMS = DATA.items || {};

  var numFmt;
  try { numFmt = new Intl.NumberFormat("ar-EG"); } catch (e) { numFmt = null; }
  function n(x) { return numFmt ? numFmt.format(x) : String(x); }

  /* ---------------- state ---------------- */
  var settings = readJSON(STORE.settings, {
    theme: "dark",
    reminderOn: false,
    reminderTime: "06:30",
    lastReminderDay: ""
  });
  var counts = readJSON(STORE.counts, { day: "", data: {} });
  var positions = readJSON(STORE.pos, {});
  var deferredPrompt = null;

  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v && typeof v === "object" ? v : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }
  function todayKey(d) {
    var t = d || new Date();
    return t.getFullYear() + "-" + pad(t.getMonth() + 1) + "-" + pad(t.getDate());
  }
  function pad(v) { return v < 10 ? "0" + v : String(v); }

  function freshDay() {
    var day = todayKey();
    if (counts.day !== day) {
      counts = { day: day, data: {} };
      positions = {};
      writeJSON(STORE.counts, counts);
      writeJSON(STORE.pos, positions);
    }
  }
  function sessionCounts(sessionId) {
    if (!counts.data[sessionId]) counts.data[sessionId] = {};
    return counts.data[sessionId];
  }
  function countOf(sessionId, itemId) {
    var c = sessionCounts(sessionId)[itemId];
    return typeof c === "number" ? c : 0;
  }
  function setCount(sessionId, itemId, value) {
    sessionCounts(sessionId)[itemId] = value;
    writeJSON(STORE.counts, counts);
  }
  function sessionProgress(session) {
    var list = ITEMS[session.id] || [];
    var done = 0;
    for (var i = 0; i < list.length; i++) {
      if (countOf(session.id, list[i].id) >= list[i].count) done++;
    }
    return { done: done, total: list.length };
  }

  /* ---------------- theme ---------------- */
  function applyTheme() {
    var t = settings.theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "light" ? "#FBF6F0" : "#14110F");
  }
  function toggleTheme() {
    settings.theme = settings.theme === "light" ? "dark" : "light";
    writeJSON(STORE.settings, settings);
    applyTheme();
  }

  /* ---------------- helpers ---------------- */
  var view = document.getElementById("view");
  var toastEl = document.getElementById("toast");
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 2600);
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function icon(paths, size) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = paths;
    return svg;
  }
  function haptic() {
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    setHeader("home");
    view.innerHTML = "";

    var hero = el("section", "hero");
    var date = el("p", "hero__date", gregorianToday());
    var line = el("p", "hero__line", "﴿ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ ﴾");
    hero.appendChild(date);
    hero.appendChild(line);
    view.appendChild(hero);

    var cards = el("div", "cards");
    SESSIONS.forEach(function (s) {
      var p = sessionProgress(s);
      var card = el("button", "card");
      card.type = "button";
      if (p.done === p.total && p.total > 0) card.classList.add("is-complete");
      card.setAttribute("aria-label", s.title + "، " + n(p.done) + " من " + n(p.total));

      var ic = el("div", "card__icon");
      ic.appendChild(icon(sessionIcon(s.id)));
      card.appendChild(ic);

      var body = el("div", "card__body");
      body.appendChild(el("h2", "card__title", s.title));
      body.appendChild(el("p", "card__meta", n(p.total) + " ذكر · " + s.subtitle));
      var bar = el("div", "bar");
      var fill = el("i");
      fill.style.width = p.total ? Math.round((p.done / p.total) * 100) + "%" : "0%";
      bar.appendChild(fill);
      body.appendChild(bar);
      card.appendChild(body);

      var badge = el("div", "card__pct", n(p.done) + "/" + n(p.total));
      card.appendChild(badge);

      card.addEventListener("click", function () { location.hash = "#/s/" + s.id; });
      cards.appendChild(card);
    });
    view.appendChild(cards);

    var foot = el("div", "home-foot");
    var hint = el("p", "hint", "اضغط على الذكر كل ما تقوله، والعداد بيحفظ مكانك.");
    foot.appendChild(hint);
    var installBtn = el("button", "ghostbtn", "ثبّت التطبيق على الشاشة الرئيسية");
    installBtn.type = "button";
    installBtn.addEventListener("click", promptInstall);
    if (!deferredPrompt) installBtn.textContent = "إزاي أثبّت التطبيق؟";
    foot.appendChild(installBtn);
    view.appendChild(foot);
  }

  function gregorianToday() {
    var d = new Date();
    try {
      return new Intl.DateTimeFormat("ar-EG", {
        weekday: "long", day: "numeric", month: "long"
      }).format(d);
    } catch (e) { return todayKey(d); }
  }

  function sessionIcon(id) {
    if (id === "morning") return '<circle cx="12" cy="12" r="4.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6M5.3 5.3l1.9 1.9M16.8 16.8l1.9 1.9M18.7 5.3l-1.9 1.9M7.2 16.8l-1.9 1.9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';
    if (id === "evening") return '<path d="M20 14.4A8.2 8.2 0 019.6 4a8.6 8.6 0 1010.4 10.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>';
    return '<path d="M20 14.6A8.2 8.2 0 019.4 4 8.6 8.6 0 1019.9 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M17.4 4.2l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z" fill="currentColor"/>';
  }

  /* ---------------- session view ---------------- */
  function findSession(id) {
    for (var i = 0; i < SESSIONS.length; i++) if (SESSIONS[i].id === id) return SESSIONS[i];
    return null;
  }

  function renderSession(sessionId, restore) {
    var session = findSession(sessionId);
    if (!session) { location.hash = "#/"; return; }
    setHeader("session", session.title);
    view.innerHTML = "";

    var list = ITEMS[session.id] || [];
    var p = sessionProgress(session);

    var head = el("div", "session-head");
    var row = el("div", "session-head__row");
    row.appendChild(el("h1", null, session.title));
    var counter = el("div", "session-head__count", n(p.done) + " من " + n(p.total));
    counter.id = "sessionCount";
    row.appendChild(counter);
    head.appendChild(row);
    head.appendChild(el("p", "session-head__sub", session.subtitle));
    var bar = el("div", "bar");
    var fill = el("i");
    fill.id = "sessionBar";
    fill.style.width = p.total ? Math.round((p.done / p.total) * 100) + "%" : "0%";
    bar.appendChild(fill);
    head.appendChild(bar);
    view.appendChild(head);

    var listEl = el("div", "dhikr-list");
    list.forEach(function (item, index) {
      var c = countOf(session.id, item.id);
      var done = c >= item.count;

      var card = el("article", "dhikr" + (done ? " is-done" : ""));
      card.dataset.id = item.id;
      card.dataset.index = String(index);
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");
      card.setAttribute("aria-label", "الذكر " + n(index + 1) + " من " + n(list.length));

      card.appendChild(el("span", "dhikr__num", n(index + 1)));

      var check = el("span", "dhikr__check");
      check.appendChild(icon('<path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'));
      card.appendChild(check);

      var text = el("p", "dhikr__text", item.text);
      card.appendChild(text);

      var ref = el("p", "dhikr__ref");
      var label = el("b", null, "المصدر: ");
      ref.appendChild(label);
      ref.appendChild(document.createTextNode(item.ref || "حصن المسلم"));
      card.appendChild(ref);

      var foot = el("div", "dhikr__foot");
      var chip = el("div", "tapcount");
      var cur = el("span", null, n(Math.min(c, item.count)));
      var sep = el("small", null, " / " + n(item.count));
      chip.appendChild(cur);
      chip.appendChild(sep);
      foot.appendChild(chip);
      foot.appendChild(el("div", "dhikr__spacer"));

      var reset = el("button", "minibtn");
      reset.type = "button";
      reset.setAttribute("aria-label", "تصفير هذا الذكر");
      reset.appendChild(icon('<polyline points="1.8 4.2 1.8 10 7.6 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 15.1a8.4 8.4 0 102.05-8.75L1.8 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'));
      reset.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var prev = countOf(session.id, item.id);
        setCount(session.id, item.id, 0);
        paintCard(card, 0, item.count);
        refreshSessionProgress(session);
        toast("تم التصفير");
        if (prev === 0) return;
      });
      foot.appendChild(reset);
      card.appendChild(foot);

      card.addEventListener("click", function (ev) {
        if (ev.target.closest(".minibtn")) return;
        if (ref.classList.contains("is-open")) return;
        var current = countOf(session.id, item.id);
        if (current >= item.count) {
          ref.classList.toggle("is-open");
          return;
        }
        var next = current + 1;
        setCount(session.id, item.id, next);
        haptic();
        paintCard(card, next, item.count);
        refreshSessionProgress(session);
        if (next === item.count) {
          var all = sessionProgress(session);
          if (all.done === all.total) {
            toast("خلّصت " + session.title + " 🤲");
            if (navigator.vibrate) { try { navigator.vibrate([18, 60, 18]); } catch (e) {} }
          }
        }
      });
      card.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          card.click();
        }
      });
      card.addEventListener("dblclick", function () {
        ref.classList.toggle("is-open");
      });

      listEl.appendChild(card);
    });
    view.appendChild(listEl);

    if (p.done === p.total && p.total > 0) {
      var doneBox = el("div", "session-done");
      doneBox.innerHTML = "تمّت أذكار <strong>" + session.title.replace("أذكار ", "") + "</strong> — تقبّل الله 🤲";
      view.appendChild(doneBox);
    }

    if (restore) {
      var y = positions[session.id];
      requestAnimationFrame(function () {
        if (typeof y === "number") window.scrollTo(0, y);
        else scrollToFirstOpen(listEl);
      });
    }
  }

  function paintCard(card, value, target) {
    var chip = card.querySelector(".tapcount");
    var cur = chip && chip.firstChild;
    if (cur) cur.textContent = n(Math.min(value, target));
    if (value >= target) card.classList.add("is-done");
    else card.classList.remove("is-done");
  }

  function refreshSessionProgress(session) {
    var p = sessionProgress(session);
    var counter = document.getElementById("sessionCount");
    var bar = document.getElementById("sessionBar");
    if (counter) counter.textContent = n(p.done) + " من " + n(p.total);
    if (bar) bar.style.width = p.total ? Math.round((p.done / p.total) * 100) + "%" : "0%";
  }

  function scrollToFirstOpen(listEl) {
    var cards = listEl.querySelectorAll(".dhikr");
    for (var i = 0; i < cards.length; i++) {
      if (!cards[i].classList.contains("is-done")) {
        if (i > 0) {
          var top = cards[i].getBoundingClientRect().top + window.scrollY - 130;
          window.scrollTo(0, Math.max(0, top));
        }
        return;
      }
    }
  }

  /* ---------------- settings ---------------- */
  function renderSettings() {
    setHeader("settings");
    view.innerHTML = "";

    var look = el("section", "panel");
    look.appendChild(el("h2", null, "الشكل"));
    var row1 = el("div", "row");
    var lab1 = el("div", "row__label", "الوضع");
    row1.appendChild(lab1);
    var seg = el("div", "seg");
    [["dark", "داكن"], ["light", "فاتح"]].forEach(function (pair) {
      var b = el("button", null, pair[1]);
      b.type = "button";
      b.setAttribute("aria-pressed", settings.theme === pair[0] ? "true" : "false");
      b.addEventListener("click", function () {
        settings.theme = pair[0];
        writeJSON(STORE.settings, settings);
        applyTheme();
        renderSettings();
      });
      seg.appendChild(b);
    });
    row1.appendChild(seg);
    look.appendChild(row1);
    view.appendChild(look);

    var rem = el("section", "panel");
    rem.appendChild(el("h2", null, "التنبيه اليومي"));
    var row2 = el("div", "row");
    var lab2 = el("div", "row__label", "نبّهني كل يوم");
    lab2.appendChild(el("small", null, "تنبيه واحد في الوقت اللي تختاره"));
    row2.appendChild(lab2);
    var sw = el("label", "switch");
    var cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !!settings.reminderOn;
    var swi = el("i");
    sw.appendChild(cb);
    sw.appendChild(swi);
    row2.appendChild(sw);
    rem.appendChild(row2);

    var row3 = el("div", "row");
    row3.appendChild(el("div", "row__label", "الوقت"));
    var time = document.createElement("input");
    time.type = "time";
    time.value = settings.reminderTime || "06:30";
    time.addEventListener("change", function () {
      settings.reminderTime = time.value || "06:30";
      writeJSON(STORE.settings, settings);
      toast("اتحفظ الوقت");
    });
    row3.appendChild(time);
    rem.appendChild(row3);

    var note = el("p", null, "التنبيه بيظهر والتطبيق مفتوح أو مثبّت في الخلفية. لو التطبيق مقفول خالص، أندرويد ممكن يأجّله.");
    note.style.marginTop = "12px";
    rem.appendChild(note);

    cb.addEventListener("change", function () {
      settings.reminderOn = cb.checked;
      writeJSON(STORE.settings, settings);
      if (cb.checked) requestNotifyPermission(true);
      else toast("اتقفل التنبيه");
    });
    view.appendChild(rem);

    var app = el("section", "panel");
    app.appendChild(el("h2", null, "التطبيق"));
    var row4 = el("div", "row");
    var lab4 = el("div", "row__label", "ثبّته على الشاشة الرئيسية");
    lab4.appendChild(el("small", null, "يفتح زي التطبيق ويشتغل بدون إنترنت"));
    row4.appendChild(lab4);
    var ib = el("button", "iconbtn");
    ib.type = "button";
    ib.setAttribute("aria-label", "تثبيت");
    ib.appendChild(icon('<path d="M12 4v10m0 0l-3.6-3.6M12 14l3.6-3.6M5 17.5v1.2A1.3 1.3 0 006.3 20h11.4a1.3 1.3 0 001.3-1.3v-1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'));
    ib.addEventListener("click", promptInstall);
    row4.appendChild(ib);
    app.appendChild(row4);

    var row5 = el("div", "row");
    var lab5 = el("div", "row__label", "النسخة");
    lab5.appendChild(el("small", null, "وِرد ١.٠ · أذكار الصباح والمساء والنوم"));
    row5.appendChild(lab5);
    app.appendChild(row5);
    view.appendChild(app);

    var credits = el("section", "panel");
    credits.appendChild(el("h2", null, "المصادر والحقوق"));
    var c = el("div", "credits");
    c.innerHTML =
      "نصوص الأذكار من كتاب <b>حصن المسلم</b> للشيخ سعيد بن علي بن وهف القحطاني، " +
      "عن طريق مشروع <a href=\"https://github.com/asellam/HisnElMuslim\" target=\"_blank\" rel=\"noopener\">HisnElMuslim</a> " +
      "المنشور تحت رخصة MIT. النصوص منقولة كما هي بدون تغيير." +
      "<ul>" +
      "<li>HisnElMuslim — Copyright (c) 2021 Abdellah SELLAM — MIT License</li>" +
      "<li>خط IBM Plex Sans Arabic — SIL Open Font License 1.1</li>" +
      "<li>خط Amiri — SIL Open Font License 1.1</li>" +
      "</ul>";
    credits.appendChild(c);
    view.appendChild(credits);
  }

  /* ---------------- install + notifications ---------------- */
  function promptInstall() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () { deferredPrompt = null; });
      return;
    }
    var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    toast(isIOS
      ? "من سفاري: زر المشاركة ← إضافة إلى الشاشة الرئيسية"
      : "من قائمة المتصفح: إضافة إلى الشاشة الرئيسية");
  }

  function requestNotifyPermission(showToast) {
    if (!("Notification" in window)) {
      if (showToast) toast("المتصفح ده مش بيدعم التنبيهات");
      return Promise.resolve("unsupported");
    }
    if (Notification.permission === "granted") {
      if (showToast) toast("التنبيهات مفعّلة");
      return Promise.resolve("granted");
    }
    if (Notification.permission === "denied") {
      if (showToast) toast("التنبيهات مرفوضة من إعدادات المتصفح");
      return Promise.resolve("denied");
    }
    return Notification.requestPermission().then(function (p) {
      if (showToast) toast(p === "granted" ? "تمام، هنبّهك" : "من غير إذن التنبيهات مش هيشتغل");
      return p;
    });
  }

  function fireNotification(title, body) {
    if ("Notification" in window && Notification.permission === "granted") {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then(function (reg) {
          if (reg && reg.showNotification) {
            reg.showNotification(title, {
              body: body,
              icon: "./icon-192.png",
              badge: "./icon-192.png",
              dir: "rtl",
              lang: "ar",
              tag: "wird-reminder",
              renotify: true
            });
            return;
          }
          try { new Notification(title, { body: body, dir: "rtl", lang: "ar" }); } catch (e) {}
        }).catch(function () {});
      }
      return;
    }
    toast(title + " — " + body);
  }

  function checkReminder() {
    if (!settings.reminderOn) return;
    var parts = (settings.reminderTime || "06:30").split(":");
    var h = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
    if (isNaN(h) || isNaN(m)) return;
    var now = new Date();
    var due = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
    var day = todayKey(now);
    if (settings.lastReminderDay === day) return;
    var diff = now.getTime() - due.getTime();
    if (diff < 0 || diff > 6 * 3600 * 1000) return;
    settings.lastReminderDay = day;
    writeJSON(STORE.settings, settings);
    fireNotification("وقت أذكارك 🤲", "خد دقيقتين لأذكار الصباح والمساء.");
  }

  /* ---------------- header + routing ---------------- */
  var backBtn = document.getElementById("backBtn");
  var brandEl = document.getElementById("brand");
  function setHeader(mode, title) {
    if (mode === "home") {
      backBtn.hidden = true;
      brandEl.hidden = false;
    } else {
      backBtn.hidden = false;
      brandEl.hidden = true;
      if (title) document.title = title + " — وِرد";
    }
    if (mode === "home") document.title = "وِرد — أذكارك اليومية";
  }

  var lastSessionId = null;
  function route() {
    freshDay();
    var hash = location.hash || "#/";
    var m = hash.match(/^#\/s\/([a-z]+)/);
    if (m) {
      var id = m[1];
      renderSession(id, lastSessionId !== id);
      lastSessionId = id;
      return;
    }
    lastSessionId = null;
    if (hash.indexOf("#/settings") === 0) { renderSettings(); return; }
    renderHome();
  }

  backBtn.addEventListener("click", function () {
    if (location.hash.indexOf("#/s/") === 0 || location.hash.indexOf("#/settings") === 0) {
      location.hash = "#/";
    } else {
      history.back();
    }
  });
  document.getElementById("themeBtn").addEventListener("click", toggleTheme);
  document.getElementById("settingsBtn").addEventListener("click", function () {
    location.hash = location.hash === "#/settings" ? "#/" : "#/settings";
  });

  window.addEventListener("hashchange", function () {
    route();
    window.scrollTo(0, 0);
  });

  var scrollTimer = null;
  window.addEventListener("scroll", function () {
    if (!lastSessionId) return;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () {
      positions[lastSessionId] = window.scrollY;
      writeJSON(STORE.pos, positions);
    }, 220);
  }, { passive: true });

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredPrompt = e;
  });

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) { freshDay(); checkReminder(); }
  });

  /* ---------------- boot ---------------- */
  applyTheme();
  freshDay();
  route();
  checkReminder();
  setInterval(checkReminder, 30000);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    });
  }
})();
