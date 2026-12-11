/* Orange Hunt bot — Node tests for bot/worker.js.
   Worker loaded into a vm with mocked fetch (Telegram calls recorded) and an
   in-memory KV mock. initData is signed for real (HMAC-SHA256) with a fake
   token. No network, no real token. */
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const nodeCrypto = require("crypto");
const helpers = require("../site/helpers.js");

let src = fs.readFileSync(path.join(__dirname, "worker.js"), "utf8");
if (!src.includes("export default worker;")) { console.error("worker.js export line not found"); process.exit(2); }
src = src.replace("export default worker;", "module.exports = worker;");

const calls = [];
let invoiceResult = "https://t.me/$invoice_test_link";
function mockFetch(url, opts) {
  url = String(url);
  if (url.startsWith("https://api.telegram.org/")) {
    const method = url.split("/").pop();
    const payload = opts && opts.body ? JSON.parse(opts.body) : {};
    calls.push({ method: method, payload: payload });
    const result = method === "createInvoiceLink" ? invoiceResult : true;
    return Promise.resolve(new Response(JSON.stringify({ ok: true, result: result }),
      { headers: { "Content-Type": "application/json" } }));
  }
  return Promise.reject(new Error("unexpected fetch: " + url));
}

const sandbox = {
  module: { exports: {} }, console: console, URL: URL, URLSearchParams: URLSearchParams,
  Response: Response, Request: Request, fetch: mockFetch,
  crypto: nodeCrypto.webcrypto, TextEncoder: TextEncoder
};
sandbox.exports = sandbox.module.exports;
vm.createContext(sandbox);
vm.runInContext(src, sandbox, { filename: "worker.js" });
const worker = sandbox.module.exports;
const T = worker._test;

function makeKv() {
  const store = new Map();
  return {
    store: store,
    get: (k) => Promise.resolve(store.has(k) ? store.get(k) : null),
    put: (k, v) => { store.set(k, String(v)); return Promise.resolve(); },
    delete: (k) => { store.delete(k); return Promise.resolve(); },
    list: (opts) => {
      const prefix = (opts && opts.prefix) || "";
      const keys = [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name: name }));
      return Promise.resolve({ keys: keys, list_complete: true });
    }
  };
}

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; } else { fail++; console.log("FAIL: " + name + (extra ? " :: " + extra : "")); }
}
function reset() { calls.length = 0; }
function lastPayload(method) {
  const c = calls.filter((x) => x.method === method);
  return c.length ? c[c.length - 1].payload : null;
}
function msg(chatId, text, from) {
  return { update_id: 1, message: { message_id: 1, chat: { id: chatId },
    from: from || { id: 42, username: "ada", first_name: "Ada" }, text: text } };
}
function freshEnv() {
  return { BOT_TOKEN: "fake-token", SETUP_KEY: "setup-secret",
    WEBHOOK_SECRET: "hook-secret", GAME_KV: makeKv() };
}
function today() { return new Date().toISOString().slice(0, 10); }

/* Build correctly-signed initData the way Telegram does. */
function signInitData(user, authDate, token) {
  const fields = {
    auth_date: String(authDate),
    query_id: "AAEtest",
    user: JSON.stringify(user)
  };
  const check = Object.keys(fields).sort().map((k) => k + "=" + fields[k]).join("\n");
  const secret = nodeCrypto.createHmac("sha256", "WebAppData").update(token || "fake-token").digest();
  const hash = nodeCrypto.createHmac("sha256", secret).update(check).digest("hex");
  const params = new URLSearchParams(fields);
  params.set("hash", hash);
  return params.toString();
}
const nowSec = () => Math.floor(Date.now() / 1000);
const ada = { id: 42, first_name: "Ada", username: "ada" };
const bola = { id: 43, first_name: "Bola" };

function apiReq(method, pathAndQuery, body) {
  return new Request("https://bot.example" + pathAndQuery, {
    method: method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  });
}

(async () => {
  /* --- constants in sync with site helpers --- */
  ok("sanityCap matches helpers", T.sanityCap() === helpers.sanityCap(),
    T.sanityCap() + " vs " + helpers.sanityCap());
  ok("shop prices match helpers",
    T.SHOP.revive.stars === helpers.SHOP.revive.stars &&
    T.SHOP.golden.stars === helpers.SHOP.golden.stars);
  ok("scoreSane bounds", T.scoreSane(0) && T.scoreSane(T.sanityCap()) &&
    !T.scoreSane(T.sanityCap() + 1) && !T.scoreSane(-1) && !T.scoreSane(1.5));

  /* --- initData validation --- */
  const good = signInitData(ada, nowSec());
  let auth = await T.validateInitData(good, "fake-token");
  ok("valid initData accepted", !!auth && auth.user.id === 42);
  const tampered = good.replace("Ada", "Eve");
  ok("tampered initData rejected", (await T.validateInitData(tampered, "fake-token")) === null);
  const stale = signInitData(ada, nowSec() - 90000);
  ok("stale auth_date rejected", (await T.validateInitData(stale, "fake-token")) === null);
  const wrongToken = signInitData(ada, nowSec(), "other-token");
  ok("wrong-token initData rejected", (await T.validateInitData(wrongToken, "fake-token")) === null);
  ok("garbage initData rejected", (await T.validateInitData("nonsense", "fake-token")) === null);

  /* --- bot commands --- */
  let env = freshEnv(); reset();
  await T.handleUpdate(msg(42, "/start"), env);
  let p = lastPayload("sendMessage");
  ok("/start welcome + Play web_app button", !!p && /Orange Hunt/.test(p.text) &&
    p.reply_markup.inline_keyboard[0][0].web_app.url ===
      "https://iambangees.github.io/orange-hunt-mini/", JSON.stringify(p));
  reset();
  await T.handleUpdate(msg(42, "/help"), env);
  p = lastPayload("sendMessage");
  ok("/help explains Stars honestly", !!p && /10 ⭐/.test(p.text) && /No prizes/.test(p.text));
  reset();
  await T.handleUpdate(msg(42, "/leaderboard"), env);
  p = lastPayload("sendMessage");
  ok("/leaderboard empty state", !!p && /No scores yet/.test(p.text));

  /* --- score API --- */
  env = freshEnv();
  let res = await worker.fetch(apiReq("POST", "/api/score",
    { initData: good, score: 120, day: today() }), env);
  let body = await res.json();
  ok("score submit ok + rank 1", res.status === 200 && body.ok && body.rank === 1 && body.bestToday === 120,
    JSON.stringify(body));
  res = await worker.fetch(apiReq("POST", "/api/score",
    { initData: signInitData(bola, nowSec()), score: 200, day: today() }), env);
  body = await res.json();
  ok("second player rank 1, pushes Ada down", body.rank === 1 && body.top[0].name === "Bola" &&
    body.top[1].name === "Ada", JSON.stringify(body.top));
  res = await worker.fetch(apiReq("POST", "/api/score",
    { initData: good, score: 50, day: today() }), env);
  body = await res.json();
  ok("lower score keeps bestToday", body.bestToday === 120 && body.rank === 2);
  res = await worker.fetch(apiReq("POST", "/api/score",
    { initData: good, score: T.sanityCap() + 1, day: today() }), env);
  ok("absurd score rejected", res.status === 400);
  res = await worker.fetch(apiReq("POST", "/api/score",
    { initData: tampered, score: 10, day: today() }), env);
  ok("tampered initData score rejected 401", res.status === 401);
  res = await worker.fetch(apiReq("POST", "/api/score",
    { initData: good, score: 10, day: "2020-01-01" }), env);
  ok("stale day rejected", res.status === 400);

  res = await worker.fetch(apiReq("GET", "/api/leaderboard?day=" + today()), env);
  body = await res.json();
  ok("leaderboard today ordered", body.ok && body.rows.length === 2 &&
    body.rows[0].score === 200 && body.rows[1].score === 120);
  res = await worker.fetch(apiReq("GET", "/api/leaderboard?all=1"), env);
  body = await res.json();
  ok("leaderboard all-time ordered", body.ok && body.rows[0].name === "Bola");

  /* --- invoice API --- */
  env = freshEnv(); reset();
  res = await worker.fetch(apiReq("POST", "/api/invoice", { initData: good, item: "revive" }), env);
  body = await res.json();
  const inv = lastPayload("createInvoiceLink");
  ok("invoice link returned", res.status === 200 && body.ok && body.link === invoiceResult);
  ok("invoice is XTR Stars, 10, payload encodes user+item",
    !!inv && inv.currency === "XTR" && inv.prices[0].amount === 10 &&
    /^v1:42:revive:/.test(inv.payload), JSON.stringify(inv));
  res = await worker.fetch(apiReq("POST", "/api/invoice", { initData: good, item: "yacht" }), env);
  ok("unknown item rejected", res.status === 400);

  /* --- pre-checkout + payment grant --- */
  const payload = T.invoicePayload(42, "revive", "nonce1");
  ok("payload round-trips", JSON.stringify(T.parseInvoicePayload(payload)) ===
    JSON.stringify({ userId: "42", item: "revive", nonce: "nonce1" }));
  ok("bad payload rejected", T.parseInvoicePayload("v1:42:yacht:x") === null);
  reset();
  await T.handleUpdate({ pre_checkout_query: { id: "q1", from: ada, currency: "XTR",
    total_amount: 10, invoice_payload: payload } }, env);
  p = lastPayload("answerPreCheckoutQuery");
  ok("pre-checkout ok for valid revive", !!p && p.ok === true);
  reset();
  await T.handleUpdate({ pre_checkout_query: { id: "q2", from: ada, currency: "XTR",
    total_amount: 1, invoice_payload: payload } }, env);
  p = lastPayload("answerPreCheckoutQuery");
  ok("pre-checkout rejects wrong amount", !!p && p.ok === false);

  reset();
  const payMsg = { update_id: 9, message: { message_id: 9, chat: { id: 42 }, from: ada,
    successful_payment: { currency: "XTR", total_amount: 10, invoice_payload: payload,
      telegram_payment_charge_id: "charge-1" } } };
  await T.handleUpdate(payMsg, env);
  let ent = await T.getEntitlements(env, 42, today());
  ok("payment grants 1 revive", ent.revives === 1 && ent.goldenToday === false);
  p = lastPayload("sendMessage");
  ok("receipt message sent", !!p && /Payment received/.test(p.text) && /Revive added/.test(p.text));
  await T.handleUpdate(payMsg, env); // webhook retry, same charge id
  ent = await T.getEntitlements(env, 42, today());
  ok("duplicate payment does not double-grant", ent.revives === 1);

  const goldenPayload = T.invoicePayload(42, "golden", "nonce2");
  await T.handleUpdate({ update_id: 10, message: { message_id: 10, chat: { id: 42 }, from: ada,
    successful_payment: { currency: "XTR", total_amount: 25, invoice_payload: goldenPayload,
      telegram_payment_charge_id: "charge-2" } } }, env);
  ent = await T.getEntitlements(env, 42, today());
  ok("golden payment grants day pass", ent.goldenToday === true);
  res = await worker.fetch(apiReq("POST", "/api/invoice", { initData: good, item: "golden" }), env);
  ok("second golden pass same day refused 409", res.status === 409);

  /* --- entitlements + use-revive API --- */
  res = await worker.fetch(apiReq("GET",
    "/api/entitlements?initData=" + encodeURIComponent(good)), env);
  body = await res.json();
  ok("entitlements endpoint", body.ok && body.revives === 1 && body.goldenToday === true);
  res = await worker.fetch(apiReq("POST", "/api/use-revive", { initData: good }), env);
  body = await res.json();
  ok("use-revive decrements", body.ok && body.revives === 0);
  res = await worker.fetch(apiReq("POST", "/api/use-revive", { initData: good }), env);
  ok("use-revive with none left → 409", res.status === 409);

  /* --- webhook routing + setup --- */
  env = freshEnv(); reset();
  res = await worker.fetch(new Request("https://bot.example/webhook", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(msg(42, "/start")) }), env);
  ok("webhook without secret header → 404, nothing sent",
    res.status === 404 && lastPayload("sendMessage") === null);
  reset();
  res = await worker.fetch(new Request("https://bot.example/webhook", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": "hook-secret" },
    body: JSON.stringify(msg(42, "/start")) }), env);
  ok("webhook with secret header → 200 + handled", res.status === 200 && !!lastPayload("sendMessage"));
  reset();
  res = await worker.fetch(new Request("https://bot.example/setup?key=nope"), env);
  ok("/setup wrong key → 403, no setWebhook", res.status === 403 && lastPayload("setWebhook") === null);
  reset();
  res = await worker.fetch(new Request("https://bot.example/setup?key=setup-secret"), env);
  const setupBody = await res.text();
  const wh = lastPayload("setWebhook");
  ok("/setup registers webhook + secret_token + pre_checkout_query",
    res.status === 200 && /setup complete/.test(setupBody) && !!wh &&
    wh.url === "https://bot.example/webhook" && wh.secret_token === "hook-secret" &&
    wh.allowed_updates.includes("pre_checkout_query"), setupBody);
  res = await worker.fetch(new Request("https://bot.example/"), env);
  ok("GET / running line", res.status === 200 && /Orange Hunt bot \(@orange_hunt_bot\) is running/.test(await res.text()));
  res = await worker.fetch(new Request("https://bot.example/api/leaderboard", { method: "OPTIONS" }), env);
  ok("CORS preflight 204", res.status === 204 &&
    res.headers.get("Access-Control-Allow-Origin") === "*");

  /* --- KV-absent degradation --- */
  const noKv = { BOT_TOKEN: "fake-token", SETUP_KEY: "s", WEBHOOK_SECRET: "h" };
  reset();
  await T.handleUpdate(msg(42, "/start"), noKv);
  ok("no KV: /start still works", !!lastPayload("sendMessage"));
  res = await worker.fetch(apiReq("GET", "/api/leaderboard?day=" + today()), noKv);
  ok("no KV: leaderboard 503 honest", res.status === 503);
  res = await worker.fetch(apiReq("POST", "/api/invoice", { initData: good, item: "revive" }), noKv);
  ok("no KV: invoice refused (no paid-but-lost grants)", res.status === 503);

  console.log("\n" + pass + "/" + (pass + fail) + " bot checks passed");
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
