/* Orange Hunt Mini v2 — headless browser checks.
   Full-screen jungle stage + slide-over menu (profile / leaderboard /
   shop / sound / stop). Serves site/ locally + a mock Worker API, drives
   the real game: title → play → pause via menu → leaderboard in panel →
   sound toggle persists → stop game → game-over card → shop states.
   Run: node test-browser.js */
const http = require("http");
const fs = require("fs");
const path = require("path");
const puppeteer = require("/home/hatch/workspace/demo-video/node_modules/puppeteer");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function log(name, ok, extra) {
  results.push([name, ok]);
  console.log((ok ? "PASS" : "FAIL") + " — " + name + (extra ? " :: " + extra : ""));
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png",
  ".jpg": "image/jpeg", ".mp3": "audio/mpeg",
  ".webmanifest": "application/manifest+json", ".css": "text/css" };
const siteDir = path.join(__dirname, "site");
const siteServer = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p === "/") p = "/index.html";
  const file = path.join(siteDir, p);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end("nf"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});
const apiServer = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type" });
  if (req.method === "OPTIONS") { res.end("{}"); return; }
  if (req.url.startsWith("/api/leaderboard")) {
    res.end(JSON.stringify({ ok: true, rows: [
      { userId: "1", name: "Ada", score: 210 },
      { userId: "2", name: "Bola", score: 180 },
      { userId: "3", name: "Chidi", score: 95 }
    ] }));
    return;
  }
  res.end(JSON.stringify({ ok: false, error: "mock" }));
});

(async () => {
  await new Promise((r) => siteServer.listen(8917, "127.0.0.1", r));
  await new Promise((r) => apiServer.listen(8918, "127.0.0.1", r));

  const browser = await puppeteer.launch({
    headless: "new", protocolTimeout: 120000,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--ignore-certificate-errors",
      "--autoplay-policy=no-user-gesture-required",
      "--proxy-server=http://127.0.0.1:18080"],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });

  await page.goto("http://127.0.0.1:8917/?api=http://127.0.0.1:8918",
    { waitUntil: "networkidle2", timeout: 90000 });
  await sleep(900);

  log("title screen over jungle: pixel title, PLAY, tagline, daily line",
    await page.evaluate(() =>
      getComputedStyle(document.getElementById("menuOverlay")).display !== "none" &&
      /ORANGE/.test(document.querySelector("#menuOverlay h2").textContent) &&
      /60 seconds/.test(document.querySelector(".tagline").textContent) &&
      /Same orchard for everyone/.test(document.getElementById("dailyLine").textContent) &&
      getComputedStyle(document.getElementById("stage")).backgroundImage.includes("background.jpg")));
  log("stage is full-viewport, no page scroll, no old tab bar",
    await page.evaluate(() => {
      const r = document.getElementById("stage").getBoundingClientRect();
      return Math.abs(r.width - innerWidth) <= 1 && Math.abs(r.height - innerHeight) <= 1 &&
        document.documentElement.scrollHeight <= innerHeight + 1 &&
        !document.querySelector("nav.tabs");
    }));
  log("not in Telegram mode in plain browser",
    await page.evaluate(() => window.__oh.tgActive === false));
  await page.screenshot({ path: path.join(__dirname, "test-screenshot-title.png") });

  /* hamburger opens panel: profile + footer links inside */
  await page.click("#menuBtn");
  await sleep(600);
  log("menu button opens slide-over panel with profile + family footer",
    await page.evaluate(() => {
      const hrefs = [...document.querySelectorAll("footer a")].map((a) => a.href);
      return document.getElementById("panel").classList.contains("open") &&
        /Hunter/.test(document.getElementById("profileName").textContent) &&
        hrefs.length === 1 &&
        hrefs.some((h) => h.includes("/bangees-hub/"));
    }));
  await page.screenshot({ path: path.join(__dirname, "test-screenshot-menu.png") });

  /* leaderboard inside panel from mock API */
  await sleep(700);
  const board = await page.evaluate(() => ({
    rows: document.querySelectorAll("#boardBody tr").length,
    first: document.querySelector("#boardBody tr td:nth-child(2)")?.textContent,
    note: document.getElementById("boardNote").textContent
  }));
  log("leaderboard renders mock rows in panel", board.rows === 3 && board.first === "Ada",
    JSON.stringify(board));
  log("leaderboard view-only note outside Telegram", /Viewing only/.test(board.note));
  await page.screenshot({ path: path.join(__dirname, "test-screenshot-board.png") });

  /* shop states inside panel */
  const shop = await page.evaluate(() => ({
    reviveDisabled: document.getElementById("buyRevive").disabled,
    goldenDisabled: document.getElementById("buyGolden").disabled,
    revivePrice: document.getElementById("buyRevive").textContent,
    goldenPrice: document.getElementById("buyGolden").textContent,
    note: document.getElementById("shopNote").textContent
  }));
  log("shop shows 10/25 Stars, disabled outside Telegram with honest note",
    shop.reviveDisabled && shop.goldenDisabled &&
    /10/.test(shop.revivePrice) && /25/.test(shop.goldenPrice) &&
    /inside Telegram to buy with Stars/.test(shop.note), JSON.stringify(shop));
  await page.screenshot({ path: path.join(__dirname, "test-screenshot-shop.png") });

  /* sound toggle persists */
  await page.evaluate(() => document.getElementById("soundToggle").scrollIntoView());
  await sleep(300);
  await page.click("#soundToggle");
  await sleep(200);
  const snd1 = await page.evaluate(() => ({
    state: document.getElementById("soundState").textContent,
    stored: localStorage.getItem("ohm-sound"),
    hook: window.__oh.state().soundOn
  }));
  await page.reload({ waitUntil: "networkidle2", timeout: 90000 });
  await sleep(700);
  const snd2 = await page.evaluate(() => ({
    state: document.getElementById("soundState").textContent,
    hook: window.__oh.state().soundOn
  }));
  log("sound toggle off persists across reload",
    snd1.state === "Off" && snd1.stored === "off" && snd1.hook === false &&
    snd2.state === "Off" && snd2.hook === false, JSON.stringify({ snd1, snd2 }));
  /* back on for the round */
  await page.click("#menuBtn"); await sleep(500);
  await page.evaluate(() => document.getElementById("soundToggle").scrollIntoView());
  await sleep(300);
  await page.click("#soundToggle"); await sleep(200);
  await page.click("#panelClose"); await sleep(500);
  log("panel closes, sound back on", await page.evaluate(() =>
    !document.getElementById("panel").classList.contains("open") &&
    window.__oh.state().soundOn === true));

  /* start a round, tap oranges via the real hit handler */
  await page.click("#playBtn");
  await sleep(2800); // countdown 3·2·1·GO
  let st = await page.evaluate(() => window.__oh.state());
  log("round playing after countdown", st.phase === "playing", JSON.stringify(st));
  let tapped = 0;
  for (let i = 0; i < 40 && tapped < 6; i++) {
    const hit = await page.evaluate(() => {
      const ents = window.__oh.entities().oranges
        .filter((o) => o.y > 60 && o.y < innerHeight - 80);
      if (!ents.length) return false;
      const o = ents[0];
      window.__oh.hit(o.x + o.size / 2, o.y + o.size / 2);
      return true;
    });
    if (hit) tapped++;
    await sleep(350);
  }
  st = await page.evaluate(() => window.__oh.state());
  log("tapping oranges scores points", tapped >= 3 && st.score >= tapped,
    "tapped " + tapped + ", score " + st.score);
  await page.screenshot({ path: path.join(__dirname, "test-screenshot-game.png") });

  /* opening menu mid-round pauses timer + elapsed; closing resumes */
  await page.click("#menuBtn");
  await sleep(400);
  const before = await page.evaluate(() => window.__oh.state());
  await sleep(1500);
  const during = await page.evaluate(() => window.__oh.state());
  log("menu open pauses round (timeLeft + elapsed frozen, stop visible)",
    during.paused === true && during.panelOpen === true &&
    Math.abs(during.timeLeft - before.timeLeft) < 0.05 &&
    Math.abs(during.elapsed - before.elapsed) < 0.05 &&
    await page.evaluate(() =>
      getComputedStyle(document.getElementById("stopBtn")).display !== "none" &&
      getComputedStyle(document.getElementById("pausedChip")).display !== "none"),
    JSON.stringify({ before: before.timeLeft, during: during.timeLeft }));
  await page.click("#panelClose");
  await sleep(1100);
  const after = await page.evaluate(() => window.__oh.state());
  log("closing menu resumes round", after.paused === false &&
    after.timeLeft < during.timeLeft - 0.5,
    JSON.stringify({ during: during.timeLeft, after: after.timeLeft }));

  /* stop game from menu → game-over card, score counts */
  await page.click("#menuBtn");
  await sleep(600);
  await page.evaluate(() => document.getElementById("stopBtn").scrollIntoView());
  await sleep(300);
  await page.click("#stopBtn");
  await sleep(600);
  st = await page.evaluate(() => window.__oh.state());
  const over = await page.evaluate(() => ({
    shown: getComputedStyle(document.getElementById("overOverlay")).display !== "none",
    reason: document.getElementById("overReason").textContent,
    final: document.getElementById("finalScore").textContent,
    best: document.getElementById("dailyBest").textContent,
    streak: document.getElementById("dayStreak").textContent,
    submit: document.getElementById("submitLine").textContent,
    reviveShown: getComputedStyle(document.getElementById("reviveBtn")).display !== "none",
    hint: document.getElementById("reviveHint").textContent
  }));
  log("stop game → game-over card with score/best/streak",
    st.phase === "over" && over.shown && /stopped/.test(over.reason) &&
    Number(over.final) === st.score && Number(over.best) >= st.score &&
    Number(over.streak) >= 1, JSON.stringify(over));
  log("outside Telegram: honest submit + revive notes",
    /Open inside Telegram/.test(over.submit) && !over.reviveShown && /Telegram/.test(over.hint));
  await page.screenshot({ path: path.join(__dirname, "test-screenshot-over.png") });


  /* ---- icon system: custom SVG chrome, zero emoji (canvas exempt) ---- */
  const iconAudit = await page.evaluate(() => {
    const emojiRe = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF]/u;
    const chromeText = document.body.innerText;
    return {
      svgCount: document.querySelectorAll("svg.ic").length,
      emojiInChrome: emojiRe.test(chromeText),
      menuIcon: !!document.querySelector("#menuBtn svg.ic"),
      closeIcon: !!document.querySelector("#panelClose svg.ic"),
      playIcon: !!document.querySelector("#playBtn svg.ic"),
      shareIcon: !!document.querySelector("#shareBtn svg.ic"),
      againIcon: !!document.querySelector("#againBtn svg.ic"),
      avatarIcon: !!document.querySelector("#profileFallback svg.ic"),
      h3Tiles: document.querySelectorAll("#panel h3 .iconTile svg.ic").length,
      shopTiles: document.querySelectorAll(".shopitem .shopTile svg.ic").length,
      buyStars: document.querySelectorAll(".shopitem .buy svg.ic.starIc").length,
      medals: document.querySelectorAll("#boardBody .medal svg.ic").length,
      soundIcon: !!document.querySelector("#soundLabel svg.ic"),
      stopIcon: !!document.querySelector("#stopBtn svg.ic"),
      dailyIcon: !!document.querySelector("#dailyLine svg.ic"),
      overIcon: !!document.querySelector("#overReason svg.ic"),
      footerIcon: !!document.querySelector("footer a svg.ic")
    };
  });
  log("custom SVG icons everywhere, zero emoji in chrome",
    iconAudit.svgCount >= 35 && !iconAudit.emojiInChrome &&
    iconAudit.menuIcon && iconAudit.closeIcon && iconAudit.playIcon &&
    iconAudit.shareIcon && iconAudit.againIcon && iconAudit.avatarIcon &&
    iconAudit.h3Tiles === 4 && iconAudit.shopTiles === 2 &&
    iconAudit.buyStars === 2 && iconAudit.medals === 3 &&
    iconAudit.soundIcon && iconAudit.stopIcon && iconAudit.dailyIcon &&
    iconAudit.overIcon && iconAudit.footerIcon,
    JSON.stringify(iconAudit));

  const realErrors = errors.filter((e) =>
    !/Failed to load resource/.test(e)); // sandbox proxy blocks telegram/fonts CDN
  log("zero console/page errors through run (excl. sandbox-blocked CDN)",
    realErrors.length === 0, realErrors.join(" | "));

  await browser.close();
  siteServer.close(); apiServer.close();
  const passed = results.filter((r) => r[1]).length;
  console.log("\n" + passed + "/" + results.length + " browser checks passed");
  if (passed !== results.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
