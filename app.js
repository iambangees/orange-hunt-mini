/* Orange Hunt Mini — Telegram Mini App + plain-browser game.
   Daily orchard is UTC-seeded (helpers.js): identical spawns for everyone.
   Scores/entitlements go through the Worker API; identity is the signed
   Telegram initData, verified server-side. Outside Telegram the game and
   leaderboard viewing still work; score submission and Stars shop need
   Telegram, and the UI says so plainly. */
(function () {
  "use strict";
  var H = window.OHHelpers;
  var $ = function (id) { return document.getElementById(id); };

  var params = new URLSearchParams(location.search);
  // Primary API route is the Vercel relay: some mobile networks fail to
  // reach *.workers.dev from Telegram's WebView. Direct Worker is fallback.
  var API_BASE = params.get("api") || "https://orange-hunt-api.vercel.app";
  var API_FALLBACK = "https://orange-hunt-bot.iambangees.workers.dev";
  var GAME_URL = "https://iambangees.github.io/orange-hunt-mini/";

  /* ---------- family footer (hidden inside Telegram) ---------- */
  var FAMILY = [
    ["Agent Roll Call", "agent-roll-call"], ["Name Atlas", "name-atlas"],
    ["Naira Lens", "naira-lens"], ["Aeris", "aeris"], ["MemeLab", "memelab"],
    ["VidGrab", "vidgrab"], ["PicToDraw", "pic-to-draw"], ["Text Lens", "text-lens"],
    ["Agent Cards", "agent-cards"], ["Claim Checker", "claim-checker"],
    ["Bet Diary", "bet-diary"], ["QR Maker", "qr-maker"], ["Scan to 3D", "scan-to-3d"],
    ["Share Fly", "share-fly"], ["In-Game-Me", "in-game-me"],
    ["Certified Signee", "certified-signee"], ["Show Picker", "show-picker"],
    ["Beat Lab", "beat-lab"], ["Pipe Dash", "pipe-dash"], ["TrendLab", "trend-lab"],
    ["Bangees Services", "bangees-services"], ["USSD Naija", "ussd-naija"],
    ["TONScope", "tonscope"], ["PrepNaija", "prepnaija"], ["PocketMind", "pocketmind"]
  ];
  $("familyNav").innerHTML = FAMILY.map(function (f) {
    return '<a href="https://iambangees.github.io/' + f[1] + '/" style="color:#cfe0ff;text-decoration:none;">' + f[0] + "</a>";
  }).join(" · ") + ' · <a href="https://discaro.vercel.app" style="color:#cfe0ff;text-decoration:none;">Discaro</a>';

  /* ---------- Telegram layer ---------- */
  var wa = (window.Telegram && window.Telegram.WebApp) || null;
  var inTelegram = !!(wa && wa.initData);
  var initData = inTelegram ? wa.initData : "";
  var tgUser = inTelegram && wa.initDataUnsafe ? wa.initDataUnsafe.user : null;

  if (inTelegram) {
    document.body.classList.add("telegram");
    try { wa.ready(); } catch (e) {}
    try { wa.expand(); } catch (e) {}
    var applyTheme = function () {
      var tp = wa.themeParams || {};
      try { if (tp.bg_color && wa.setHeaderColor) wa.setHeaderColor(tp.bg_color); } catch (e) {}
      try { if (tp.bg_color && wa.setBackgroundColor) wa.setBackgroundColor(tp.bg_color); } catch (e) {}
    };
    applyTheme();
    if (wa.onEvent) wa.onEvent("themeChanged", applyTheme);
  }

  /* ---------- slide-over menu panel (☰) ----------
     Opening the panel mid-round pauses the game (see update loop):
     the seeded schedule is driven by elapsed play time, and paused
     time never advances it, so the orchard can't desync. */
  var panelOpen = false;
  var paused = false;
  function setPaused(v) {
    paused = v;
    $("pausedChip").style.display = v ? "block" : "none";
  }
  function openPanel() {
    if (panelOpen) return;
    panelOpen = true;
    $("panel").classList.add("open");
    $("panelBackdrop").classList.add("open");
    if (phase === "playing" || phase === "countdown") setPaused(true);
    $("stopBtn").style.display =
      (phase === "playing" || phase === "countdown") ? "flex" : "none";
    renderProfile();
    loadBoard();
    refreshEntitlements().then(renderProfile);
    syncBack();
  }
  function closePanel() {
    if (!panelOpen) return;
    panelOpen = false;
    $("panel").classList.remove("open");
    $("panelBackdrop").classList.remove("open");
    setPaused(false);
    syncBack();
  }
  $("menuBtn").onclick = openPanel;
  $("panelClose").onclick = closePanel;
  $("panelBackdrop").onclick = closePanel;
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closePanel();
  });
  function syncBack() {
    if (!inTelegram || !wa.BackButton) return;
    if (panelOpen) wa.BackButton.show(); else wa.BackButton.hide();
  }
  if (inTelegram && wa.BackButton) {
    wa.BackButton.onClick(function () { closePanel(); });
  }

  /* ---------- API ---------- */
  function api(path, opts) {
    var attempt = function (base, n) {
      return fetch(base + path, opts).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          return { status: r.status, body: j };
        });
      }).catch(function (e) {
        if (n < 3) {
          return new Promise(function (res) { setTimeout(res, 700 * n); })
            .then(function () { return attempt(base, n + 1); });
        }
        if (base !== API_FALLBACK && !params.get("api")) return attempt(API_FALLBACK, 1);
        throw e;
      });
    };
    return attempt(API_BASE, 1);
  }
  function apiPost(path, payload) {
    return api(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
  }

  /* ---------- entitlements / shop ---------- */
  var ent = { revives: 0, goldenToday: false, loaded: false };
  function goldenChance() { return ent.goldenToday ? H.GOLDEN_PASS_CHANCE : H.GOLDEN_CHANCE; }

  function refreshEntitlements() {
    if (!inTelegram) { renderShop(); return Promise.resolve(ent); }
    return api("/api/entitlements?initData=" + encodeURIComponent(initData))
      .then(function (r) {
        if (r.status === 200 && r.body && r.body.ok) {
          ent.revives = r.body.revives | 0;
          ent.goldenToday = !!r.body.goldenToday;
          ent.loaded = true;
        }
        renderShop();
        return ent;
      })
      .catch(function () { renderShop(); return ent; });
  }

  function renderShop() {
    $("reviveOwned").textContent = inTelegram && ent.loaded
      ? (ent.revives > 0 ? "You have " + ent.revives + " revive" + (ent.revives === 1 ? "" : "s") + " ready." : "")
      : "";
    $("goldenOwned").textContent = inTelegram && ent.loaded && ent.goldenToday
      ? "🌟 Active today — golden oranges are raining." : "";
    $("buyGolden").disabled = !inTelegram || (ent.loaded && ent.goldenToday);
    $("buyRevive").disabled = !inTelegram;
    $("shopNote").innerHTML = inTelegram
      ? "<b>How Stars work here:</b> Stars buy in-game convenience only — a revive, or a golden day. " +
        "No prize pools, no paid entry, nothing to win back. Purchases are handled by Telegram; " +
        "your items land in this app as soon as Telegram confirms payment."
      : "<b>Open this game inside Telegram to buy with Stars.</b> The game and leaderboard work " +
        "right here in your browser, but purchases and score submission need the Telegram Mini App.";
  }
  function refreshShop() { refreshEntitlements(); }

  function buy(item, after) {
    if (!inTelegram) return Promise.resolve(false);
    return apiPost("/api/invoice", { initData: initData, item: item })
      .then(function (r) {
        if (r.status !== 200 || !r.body || !r.body.link) {
          throw new Error((r.body && r.body.error) || "invoice failed");
        }
        return new Promise(function (resolve) {
          wa.openInvoice(r.body.link, function (status) {
            if (status !== "paid") { resolve(false); return; }
            // Poll until the webhook grant lands (usually instant).
            var tries = 0;
            (function poll() {
              refreshEntitlements().then(function () {
                var granted = item === "golden" ? ent.goldenToday : ent.revives > 0;
                if (granted || ++tries >= 10) { resolve(granted); return; }
                setTimeout(poll, 1200);
              });
            })();
          });
        });
      })
      .then(function (ok) { if (ok && after) after(); return ok; })
      .catch(function (e) {
        var msg = "Couldn't open the Stars payment: " + ((e && e.message) || e) +
          ". Screenshot this and send it to Abubakar.";
        if (wa && wa.showAlert) wa.showAlert(msg); else alert(msg);
        return false;
      });
  }
  $("buyRevive").onclick = function () { buy("revive"); };
  $("buyGolden").onclick = function () { buy("golden"); };

  /* ---------- leaderboard ---------- */
  var boardMode = "today";
  $("segToday").onclick = function () { boardMode = "today"; segSync(); loadBoard(); };
  $("segAll").onclick = function () { boardMode = "all"; segSync(); loadBoard(); };
  function segSync() {
    $("segToday").classList.toggle("active", boardMode === "today");
    $("segAll").classList.toggle("active", boardMode === "all");
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function loadBoard() {
    var empty = $("boardEmpty"), table = $("boardTable"), body = $("boardBody");
    empty.style.display = "block"; empty.textContent = "Loading…";
    table.style.display = "none";
    $("boardNote").textContent = inTelegram
      ? "Your best score each day counts. Same orchard for everyone — scores are sanity-checked on the server, best-effort (not cheat-proof)."
      : "Viewing only in the browser — open inside Telegram to submit your scores. Same orchard for everyone each day.";
    var path = boardMode === "today"
      ? "/api/leaderboard?day=" + H.todayKey()
      : "/api/leaderboard?all=1";
    api(path).then(function (r) {
      var rows = r.body && r.body.rows;
      if (r.status !== 200 || !rows) {
        empty.textContent = "Leaderboard unavailable right now — the game still works, try again later.";
        return;
      }
      if (!rows.length) {
        empty.textContent = boardMode === "today"
          ? "No scores yet today. Be the first on the board 🍊"
          : "No scores yet. Be the first on the board 🍊";
        return;
      }
      var myId = tgUser ? String(tgUser.id) : null;
      body.innerHTML = rows.map(function (row, i) {
        var medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : String(i + 1);
        return '<tr' + (myId && String(row.userId) === myId ? ' class="me"' : "") + ">" +
          '<td class="rk">' + medal + "</td><td>" + esc(row.name || "Hunter") + "</td>" +
          '<td class="sc">' + (row.score | 0) + "</td></tr>";
      }).join("");
      empty.style.display = "none";
      table.style.display = "table";
    }).catch(function () {
      empty.textContent = "Leaderboard unavailable right now — the game still works, try again later.";
    });
  }

  /* ---------- game ---------- */
  var canvas = $("gameCanvas"), ctx = canvas.getContext("2d");
  var stage = $("stage");
  var orangeImg = new Image(); orangeImg.src = "orange.png";
  var bombImg = new Image(); bombImg.src = "bomb.png";

  function resize() {
    var r = stage.getBoundingClientRect();
    canvas.width = Math.max(280, Math.round(r.width));
    canvas.height = Math.max(380, Math.round(r.height));
  }
  window.addEventListener("resize", resize);
  resize();

  var phase = "menu"; // menu | countdown | playing | exploding | over
  var score = 0, combo = 0, comboWindow = 0;
  var timeLeft = H.GAME_SECONDS, elapsed = 0, spawnAcc = 0;
  var oranges = [], bombs = [], particles = [], floaters = [];
  var spawnRng = H.dailyRng(H.todayKey());
  var countT = 0, countShown = "", shakeT = 0, flashA = 0, shieldT = 0;
  var revivesUsedThisRun = 0, lastTs = null, loopRunning = false;
  var runDay = H.todayKey();

  /* ---------- sound (his original pop.mp3 + background.mp3) ----------
     Toggle persisted; music only ever starts after the PLAY tap
     (autoplay rules) and stays low. */
  var soundOn = true;
  try { soundOn = localStorage.getItem("ohm-sound") !== "off"; } catch (e) {}
  var popAudio = null, musicAudio = null;
  function renderSoundToggle() {
    $("soundState").textContent = soundOn ? "On" : "Off";
    $("soundToggle").firstElementChild.textContent =
      (soundOn ? "🔊" : "🔇") + " Game sound";
  }
  function startMusic() {
    if (!soundOn) return;
    if (!musicAudio) {
      musicAudio = new Audio("background.mp3");
      musicAudio.loop = true;
      musicAudio.volume = 0.12;
      musicAudio.preload = "auto";
    }
    musicAudio.play().catch(function () {});
  }
  function stopMusic() { if (musicAudio) musicAudio.pause(); }
  $("soundToggle").onclick = function () {
    soundOn = !soundOn;
    try { localStorage.setItem("ohm-sound", soundOn ? "on" : "off"); } catch (e) {}
    renderSoundToggle();
    if (soundOn) { ensureAudio(); if (phase === "playing" || phase === "countdown") startMusic(); }
    else stopMusic();
  };
  renderSoundToggle();

  var audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
  }
  function tone(freqs, type, vol, dur) {
    if (!soundOn || !audioCtx) return;
    try {
      var t = audioCtx.currentTime;
      freqs.forEach(function (f, i) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + i * 0.06);
        g.gain.exponentialRampToValueAtTime(vol, t + i * 0.06 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.06 + dur);
        o.connect(g).connect(audioCtx.destination);
        o.start(t + i * 0.06); o.stop(t + i * 0.06 + dur + 0.05);
      });
    } catch (e) {}
  }
  function pop() {
    if (!soundOn) return;
    try {
      if (!popAudio) { popAudio = new Audio("pop.mp3"); popAudio.volume = 0.5; }
      var a = popAudio.cloneNode();
      a.volume = 0.5;
      a.play().catch(function () { tone([520], "sine", 0.12, 0.12); });
    } catch (e) { tone([520], "sine", 0.12, 0.12); }
  }
  function ding() { tone([880, 1318], "sine", 0.16, 0.28); }
  function boom() {
    if (!soundOn || !audioCtx) return;
    try {
      var dur = 0.5, buf = audioCtx.createBuffer(1, audioCtx.sampleRate * dur, audioCtx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      var src = audioCtx.createBufferSource(); src.buffer = buf;
      var filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(900, audioCtx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(60, audioCtx.currentTime + dur);
      var g = audioCtx.createGain(); g.gain.value = 0.45;
      src.connect(filter).connect(g).connect(audioCtx.destination);
      src.start();
    } catch (e) {}
  }

  /* Full/wide stage, but spawns stay in a centred band on very wide
     screens so the orchard doesn't spread beyond reach. */
  function spawnBand() {
    var w = Math.min(canvas.width, 960);
    return { x: (canvas.width - w) / 2, w: w };
  }
  function entitySize() {
    return Math.max(48, Math.round(Math.min(spawnBand().w, canvas.height) * 0.11));
  }
  function burst(x, y, colors, n, power) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = 40 + Math.random() * (power || 240);
      particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
        life: 0, maxLife: 0.35 + Math.random() * 0.35, size: 3 + Math.random() * 5,
        color: colors[Math.floor(Math.random() * colors.length)] });
    }
  }
  function floater(x, y, text, color) { floaters.push({ x: x, y: y, text: text, color: color || "#fff", life: 0 }); }

  function setScore(v) {
    score = v;
    var el = $("scoreVal");
    el.textContent = String(score);
    el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump");
  }
  function setCombo() {
    $("comboBox").style.visibility = combo >= 2 ? "visible" : "hidden";
    $("comboVal").textContent = "×" + combo;
  }

  function drawEntity(img, o) {
    var t = Math.min(1, o.age / 0.18);
    var scale = 0.4 + 0.6 * (1 - Math.pow(1 - t, 3));
    var s = o.size * scale;
    var dx = o.x + (o.size - s) / 2, dy = o.y + (o.size - s) / 2;
    if (o.golden) {
      var cx = o.x + o.size / 2, cy = o.y + o.size / 2;
      var r = o.size * 0.72 * (1 + Math.sin(elapsed * 6) * 0.06);
      var grad = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
      grad.addColorStop(0, "rgba(255,215,64,0.55)");
      grad.addColorStop(1, "rgba(255,215,64,0)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
    if (img.complete && img.naturalWidth) {
      ctx.drawImage(img, Math.round(dx), Math.round(dy), s, s);
    } else {
      ctx.font = Math.round(s * 0.9) + "px serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(o.bomb ? "💣" : "🍊", o.x + o.size / 2, o.y + o.size / 2);
    }
  }

  function update(ts) {
    if (!loopRunning) return;
    requestAnimationFrame(update);
    if (lastTs === null) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (paused) dt = 0; // menu open: freeze timer, spawns and falling fruit

    ctx.save();
    if (shakeT > 0) { shakeT -= dt; ctx.translate((Math.random() * 18 - 9), (Math.random() * 18 - 9)); }
    ctx.clearRect(-12, -12, canvas.width + 24, canvas.height + 24);

    if (phase === "countdown") {
      countT += dt;
      var step = Math.floor(countT / 0.6);
      var label = step < 3 ? String(3 - step) : "GO!";
      if (label !== countShown) {
        countShown = label;
        var cd = $("countdown");
        cd.textContent = label;
        cd.classList.remove("pop"); void cd.offsetWidth; cd.classList.add("pop");
      }
      if (countT >= 2.4) { phase = "playing"; $("countdown").style.display = "none"; }
    }

    if (phase === "playing") {
      elapsed += dt;
      timeLeft -= dt;
      if (shieldT > 0) shieldT -= dt;
      if (comboWindow > 0) {
        comboWindow -= dt;
        if (comboWindow <= 0) { combo = 0; setCombo(); }
      }
      spawnAcc += dt;
      var interval = H.spawnInterval(elapsed);
      while (spawnAcc >= interval) {
        spawnAcc -= interval;
        var s = H.nextSpawn(spawnRng, elapsed, goldenChance());
        var size = entitySize();
        var band = spawnBand();
        oranges.push({ x: band.x + s.orange.xFrac * (band.w - size), y: -size, size: size,
          speed: s.orange.speed, golden: s.orange.golden, age: 0 });
        if (s.bomb) {
          bombs.push({ x: band.x + s.bomb.xFrac * (band.w - size), y: -size, size: size,
            speed: s.bomb.speed, bomb: true, age: 0 });
        }
      }
      var shown = Math.max(0, Math.ceil(timeLeft));
      if ($("timerVal").textContent !== String(shown)) $("timerVal").textContent = String(shown);
      $("timerVal").classList.toggle("low", timeLeft <= 10);
      if (timeLeft <= 0) endGame("time");
    }

    if (phase !== "menu" && phase !== "over") {
      var i, o;
      for (i = oranges.length - 1; i >= 0; i--) {
        o = oranges[i]; o.age += dt; o.y += o.speed * dt * 60;
        if (o.y > canvas.height + o.size) {
          oranges.splice(i, 1);
          if (phase === "playing" && combo > 0) { combo = 0; setCombo(); }
        }
      }
      for (i = bombs.length - 1; i >= 0; i--) {
        o = bombs[i]; o.age += dt; o.y += o.speed * dt * 60;
        if (o.y > canvas.height + o.size) bombs.splice(i, 1);
      }
    }

    oranges.forEach(function (o) { drawEntity(orangeImg, o); });
    bombs.forEach(function (b) { drawEntity(bombImg, b); });

    for (var p = particles.length - 1; p >= 0; p--) {
      var pt = particles[p];
      pt.life += dt;
      if (pt.life >= pt.maxLife) { particles.splice(p, 1); continue; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 500 * dt;
      ctx.globalAlpha = 1 - pt.life / pt.maxLife;
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (var f = floaters.length - 1; f >= 0; f--) {
      var fl = floaters[f];
      fl.life += dt;
      if (fl.life >= 0.9) { floaters.splice(f, 1); continue; }
      fl.y -= 46 * dt;
      ctx.globalAlpha = 1 - fl.life / 0.9;
      ctx.fillStyle = fl.color;
      ctx.font = "bold 17px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;

    if (shieldT > 0 && phase === "playing") {
      ctx.strokeStyle = "rgba(128,216,255," + (0.45 + 0.3 * Math.sin(elapsed * 10)) + ")";
      ctx.lineWidth = 7;
      ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    }
    if (flashA > 0) {
      flashA = Math.max(0, flashA - dt * 1.6);
      ctx.fillStyle = "rgba(255,40,40," + (flashA * 0.45) + ")";
      ctx.fillRect(-12, -12, canvas.width + 24, canvas.height + 24);
    }
    ctx.restore();
  }

  function handleHit(x, y) {
    if (phase !== "playing" || paused) return;
    var i, o, cx, cy;
    for (i = oranges.length - 1; i >= 0; i--) {
      o = oranges[i];
      if (x >= o.x && x <= o.x + o.size && y >= o.y && y <= o.y + o.size) {
        cx = o.x + o.size / 2; cy = o.y + o.size / 2;
        oranges.splice(i, 1);
        if (o.golden) {
          setScore(score + H.goldenPoints());
          timeLeft = Math.min(99, timeLeft + H.GOLDEN_TIME_BONUS);
          burst(cx, cy, ["#ffd740", "#fff59d", "#ffffff"], 22, 320);
          floater(cx, cy - 10, "+5 ⏱+3", "#ffd740");
          ding();
        } else {
          combo++; comboWindow = 2.5;
          var gained = H.orangePoints(combo);
          if (gained > 1) floater(cx, cy - 26, "COMBO ×" + combo + " +5", "#69f0ae");
          setScore(score + gained);
          burst(cx, cy, ["#ffa726", "#ff9800", "#ffcc80", "#fff3e0"], 14, 260);
          floater(cx, cy - 8, "+1", "#ffffff");
          setCombo();
          pop();
        }
        return;
      }
    }
    for (i = bombs.length - 1; i >= 0; i--) {
      o = bombs[i];
      if (x >= o.x && x <= o.x + o.size && y >= o.y && y <= o.y + o.size) {
        cx = o.x + o.size / 2; cy = o.y + o.size / 2;
        bombs.splice(i, 1);
        if (shieldT > 0) {
          burst(cx, cy, ["#80d8ff", "#b3e5fc", "#ffffff"], 18, 300);
          floater(cx, cy - 10, "🛡 BLOCKED", "#80d8ff");
          ding();
          return;
        }
        burst(cx, cy, ["#ff5252", "#ff9800", "#616161", "#212121"], 34, 380);
        shakeT = 0.45; flashA = 1; boom();
        if (inTelegram && wa.HapticFeedback) { try { wa.HapticFeedback.notificationOccurred("error"); } catch (e) {} }
        phase = "exploding";
        setTimeout(function () { if (phase === "exploding") endGame("bomb"); }, 500);
        return;
      }
    }
  }
  canvas.addEventListener("pointerdown", function (e) {
    var r = canvas.getBoundingClientRect();
    handleHit(e.clientX - r.left, e.clientY - r.top);
  });

  function dailyLineText() {
    return "📅 Today: " + H.todayKey() + " · Same orchard for everyone · New orchard tomorrow (UTC)" +
      (ent.goldenToday ? " · 🌟 Golden Orchard active" : "");
  }
  function syncDailyLine() {
    $("dailyLine").textContent = dailyLineText();
  }

  /* Profile + title stats from on-device daily record + entitlements. */
  function renderProfile() {
    var daily = loadDaily();
    var today = H.todayKey();
    var best = daily.lastDay === today ? (daily.todayBest || 0) : 0;
    var streak = daily.streak || 0;
    if (tgUser) {
      $("profileName").textContent =
        (tgUser.first_name || "Hunter") + (tgUser.last_name ? " " + tgUser.last_name : "");
      $("profileSub").textContent = tgUser.username ? "@" + tgUser.username : "Daily orchard hunter";
      if (tgUser.photo_url) {
        var img = $("profilePhoto");
        img.src = tgUser.photo_url;
        img.style.display = "block";
        $("profileFallback").style.display = "none";
        img.onerror = function () {
          img.style.display = "none";
          $("profileFallback").style.display = "flex";
        };
      }
    } else {
      $("profileName").textContent = "Hunter";
      $("profileSub").textContent = "Open inside Telegram for your profile";
    }
    $("profileBest").textContent = String(best);
    $("profileStreak").textContent = streak ? "🔥 " + streak : "0";
    $("profileRevives").textContent = inTelegram && ent.loaded ? String(ent.revives) : "—";
    $("profileGolden").textContent = inTelegram && ent.loaded
      ? (ent.goldenToday ? "🌟 Active" : "Off") : "—";
    if (best > 0 || streak > 0) {
      $("titleStats").style.display = "flex";
      $("titleBest").textContent = String(best);
      $("titleStreak").textContent = String(streak);
    }
  }

  function startGame() {
    closePanel();
    setPaused(false);
    ensureAudio();
    startMusic();
    runDay = H.todayKey();
    spawnRng = H.dailyRng(runDay);
    setScore(0);
    oranges = []; bombs = []; particles = []; floaters = [];
    combo = 0; comboWindow = 0; setCombo();
    timeLeft = H.GAME_SECONDS; elapsed = 0; spawnAcc = 0;
    shakeT = 0; flashA = 0; shieldT = 0; revivesUsedThisRun = 0;
    $("timerVal").textContent = String(H.GAME_SECONDS);
    $("timerVal").classList.remove("low");
    $("menuOverlay").style.display = "none";
    $("overOverlay").style.display = "none";
    $("submitLine").textContent = "";
    syncDailyLine();
    phase = "countdown"; countT = 0; countShown = "";
    $("countdown").textContent = "3";
    $("countdown").style.display = "flex";
    if (!loopRunning) { loopRunning = true; lastTs = null; requestAnimationFrame(update); }
  }

  function loadDaily() {
    try { return JSON.parse(localStorage.getItem("ohm-daily") || "{}"); } catch (e) { return {}; }
  }

  function endGame(reason) {
    phase = "over";
    setPaused(false);
    $("overReason").textContent = reason === "bomb" ? "💣 Boom! The bomb got you."
      : reason === "stop" ? "🛑 Game stopped" : "⏰ Time's up!";
    $("finalScore").textContent = String(score);
    var daily = H.recordDaily(loadDaily(), runDay, score);
    try { localStorage.setItem("ohm-daily", JSON.stringify(daily)); } catch (e) {}
    $("dailyBest").textContent = String(daily.todayBest || 0);
    $("dayStreak").textContent = String(daily.streak || 1);
    renderReviveButton();
    renderProfile();
    $("overOverlay").style.display = "flex";
    submitScore();
  }

  function renderReviveButton() {
    var btn = $("reviveBtn"), hint = $("reviveHint");
    if (inTelegram && ent.loaded && ent.revives > 0) {
      btn.style.display = "inline-block";
      btn.textContent = "🛡 Revive (" + ent.revives + " left)";
      hint.textContent = "Clear the bombs, +15s, brief shield. Score keeps counting.";
    } else if (inTelegram) {
      btn.style.display = "inline-block";
      btn.textContent = "🛡 Revive — 10 ⭐";
      hint.textContent = "Clear the bombs, +15s, brief shield. Score keeps counting.";
    } else {
      btn.style.display = "none";
      hint.textContent = "Revives are available in the Telegram Mini App (10 ⭐).";
    }
  }

  function doRevive() {
    revivesUsedThisRun++;
    oranges = []; bombs = [];
    timeLeft = Math.max(timeLeft, 0) + H.REVIVE_SECONDS;
    shieldT = H.REVIVE_SHIELD;
    phase = "playing";
    $("overOverlay").style.display = "none";
    $("timerVal").textContent = String(Math.ceil(timeLeft));
    floater(canvas.width / 2, canvas.height / 2 - 40, "🛡 +15s", "#80d8ff");
    if (!loopRunning) { loopRunning = true; lastTs = null; requestAnimationFrame(update); }
  }

  $("reviveBtn").onclick = function () {
    var btn = $("reviveBtn");
    btn.disabled = true;
    var useIt = function () {
      return apiPost("/api/use-revive", { initData: initData }).then(function (r) {
        if (r.status === 200 && r.body && r.body.ok) {
          ent.revives = r.body.revives | 0;
          renderShop();
          doRevive();
          return true;
        }
        return false;
      }).catch(function () { return false; });
    };
    var done = function () { btn.disabled = false; renderReviveButton(); };
    if (ent.loaded && ent.revives > 0) {
      useIt().then(done);
    } else {
      buy("revive").then(function (ok) {
        if (ok) return useIt();
        return false;
      }).then(done);
    }
  };

  function submitScore() {
    var line = $("submitLine");
    if (!inTelegram) {
      line.textContent = "Open inside Telegram to put this score on the leaderboard.";
      return;
    }
    line.textContent = "Submitting score…";
    apiPost("/api/score", { initData: initData, score: score, day: runDay })
      .then(function (r) {
        if (r.status === 200 && r.body && r.body.ok) {
          line.textContent = r.body.rank
            ? "🏆 You're #" + r.body.rank + " on today's board (best " + r.body.bestToday + ")."
            : "Score saved. Best today: " + r.body.bestToday + ".";
        } else {
          line.textContent = "Score couldn't be submitted (" + ((r.body && r.body.error) || "offline") + ") — your on-device best is saved.";
        }
      })
      .catch(function () {
        line.textContent = "Score couldn't be submitted (offline) — your on-device best is saved.";
      });
  }

  $("stopBtn").onclick = function () {
    if (phase !== "playing" && phase !== "countdown") return;
    closePanel();
    endGame("stop");
  };

  $("playBtn").onclick = startGame;
  $("againBtn").onclick = startGame;
  $("shareBtn").onclick = shareScore;
  $("shareBtn2").onclick = shareScore;
  function shareScore() {
    var text = "🍊 I scored " + score + " in Orange Hunt today (" + runDay + "). Same orchard for everyone — beat that!";
    if (inTelegram && wa.openTelegramLink) {
      wa.openTelegramLink("https://t.me/share/url?url=" + encodeURIComponent(GAME_URL) +
        "&text=" + encodeURIComponent(text));
    } else if (navigator.share) {
      navigator.share({ title: "Orange Hunt", text: text, url: GAME_URL }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text + " " + GAME_URL).then(function () {
        $("submitLine").textContent = "Score copied — paste it anywhere 📋";
      }).catch(function () {});
    }
  };

  /* ---------- boot ---------- */
  syncDailyLine();
  renderShop();
  renderProfile();
  refreshEntitlements().then(function () { syncDailyLine(); renderProfile(); });
  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }

  /* Test hooks (headless checks drive the real game through these). */
  window.__oh = {
    tgActive: inTelegram,
    helpers: H,
    state: function () {
      return { phase: phase, score: score, timeLeft: timeLeft, elapsed: elapsed,
        paused: paused, panelOpen: panelOpen, soundOn: soundOn,
        oranges: oranges.length, bombs: bombs.length, ent: ent };
    },
    entities: function () {
      return { oranges: oranges.map(function (o) { return { x: o.x, y: o.y, size: o.size, golden: o.golden }; }),
               bombs: bombs.map(function (b) { return { x: b.x, y: b.y, size: b.size }; }) };
    },
    start: startGame,
    hit: handleHit,
    setTimeLeft: function (s) { timeLeft = s; },
    openPanel: openPanel,
    closePanel: closePanel
  };
})();
