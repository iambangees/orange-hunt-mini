/* Orange Hunt Mini — headless browser checks.
   Serves site/ locally + a mock Worker API, drives the real game:
   load health, start round, tap oranges, timer end → game-over card,
   leaderboard renders from mock API, shop Telegram-only state, footer.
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

  log("page loads, menu visible", await page.evaluate(() =>
    getComputedStyle(document.getElementById("menuOverlay")).display !== "none" &&
    /ORANGE/.test(document.querySelector("#menuOverlay h2").textContent)));
  log("not in Telegram mode in plain browser",
    await page.evaluate(() => window.__oh.tgActive === false));
  log("footer visible, links TONScope + USSD Naija + Discaro, not itself",
    await page.evaluate(() => {
      const hrefs = [...document.querySelectorAll("footer a")].map((a) => a.href);
      return getComputedStyle(document.querySelector("footer")).display !== "none" &&
        hrefs.some((h) => h.includes("/tonscope/")) &&
        hrefs.some((h) => h.includes("/ussd-naija/")) &&
        hrefs.some((h) => h.includes("discaro.vercel.app")) &&
        !hrefs.some((h) => h.includes("orange-hunt-mini"));
    }));
  log("daily line shows same-orchard note", await page.evaluate(() =>
    /Same orchard for everyone/.test(document.getElementById("dailyLine").textContent)));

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

  /* run the clock out → game-over card */
  await page.evaluate(() => window.__oh.setTimeLeft(0.05));
  await sleep(700);
  st = await page.evaluate(() => window.__oh.state());
  const over = await page.evaluate(() => ({
    shown: getComputedStyle(document.getElementById("overOverlay")).display !== "none",
    final: document.getElementById("finalScore").textContent,
    best: document.getElementById("dailyBest").textContent,
    streak: document.getElementById("dayStreak").textContent,
    submit: document.getElementById("submitLine").textContent,
    reviveShown: getComputedStyle(document.getElementById("reviveBtn")).display !== "none",
    hint: document.getElementById("reviveHint").textContent
  }));
  log("timer end → game-over card with score/best/streak",
    st.phase === "over" && over.shown && Number(over.final) === st.score &&
    Number(over.best) >= st.score && Number(over.streak) >= 1, JSON.stringify(over));
  log("outside Telegram: honest submit + revive notes",
    /Open inside Telegram/.test(over.submit) && !over.reviveShown && /Telegram/.test(over.hint));
  await page.screenshot({ path: path.join(__dirname, "test-screenshot-over.png") });

  /* leaderboard from mock API */
  await page.click("#tabBtnBoard");
  await sleep(900);
  const board = await page.evaluate(() => ({
    rows: document.querySelectorAll("#boardBody tr").length,
    first: document.querySelector("#boardBody tr td:nth-child(2)")?.textContent,
    note: document.getElementById("boardNote").textContent
  }));
  log("leaderboard renders mock rows", board.rows === 3 && board.first === "Ada",
    JSON.stringify(board));
  log("leaderboard view-only note outside Telegram", /Viewing only/.test(board.note));

  /* shop Telegram-only state */
  await page.click("#tabBtnShop");
  await sleep(500);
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

  log("zero console/page errors through run", errors.length === 0, errors.join(" | "));

  await browser.close();
  siteServer.close(); apiServer.close();
  const passed = results.filter((r) => r[1]).length;
  console.log("\n" + passed + "/" + results.length + " browser checks passed");
  if (passed !== results.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
