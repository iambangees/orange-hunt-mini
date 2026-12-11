# Orange Hunt — Telegram Mini App with Stars 🍊

Upgrade of Abubakar's existing **@orange_hunt_bot** (Aug 2025): the same
tap-the-oranges game, rebuilt as a daily Mini App with a fair leaderboard
and a Telegram Stars shop.

- **Site / Mini App:** `site/` → GitHub Pages
  (https://iambangees.github.io/orange-hunt-mini/)
- **Bot + API:** `bot/worker.js` → Cloudflare Worker `orange-hunt-bot`,
  Git-connected (push to `main` auto-deploys). Setup: [BOT_SETUP.md](BOT_SETUP.md)

## How it works

- **Daily orchard:** gameplay randomness is seeded from the UTC date
  (`orange-hunt-<YYYY-MM-DD>`, mulberry32 — same approach as the Reddit
  port), so every player faces identical spawns each day. Fixed difficulty
  for fairness. 60-second rounds; orange +1, every 5th combo hit +5 bonus,
  golden orange +5 and +3s, bomb ends the run.
- **Leaderboard:** best score per player per day + all-time best, stored in
  Cloudflare KV. Identity is Telegram `initData`, HMAC-verified server-side.
  Scores are sanity-capped server-side (a generous ceiling no honest run
  can pass) — best-effort, **not cheat-proof**, and the UI says so.
- **Stars shop:** Revive **10 ⭐** (clear bombs, +15s, brief shield) and
  Golden Orchard day pass **25 ⭐** (golden oranges spawn far more often
  for the rest of the UTC day). Invoices via `createInvoiceLink` (XTR),
  grants on `successful_payment`, deduped by charge id. Stars buy in-game
  convenience only — no prize pools, no paid entry, nothing to win back.
- **Outside Telegram:** the game plays and the leaderboard is viewable in a
  plain browser; score submission and purchases need the Mini App, stated
  plainly in the UI.

## Honest limits

- Leaderboard reads list KV keys and sort in the Worker — fine at this
  scale, not built for millions of players.
- Stars cash-out goes via Fragment to TON with minimums/holds; first sales
  are proof, not instant cash. The bot's existing 5% Affiliate Program
  still applies to purchases.
- If KV is unbound, the game still plays; leaderboard/shop report
  unavailable and invoices are refused (no paid-but-lost grants).

## Tests

```
node test-unit.js     # helpers: seed determinism, score maths, sanity cap
node bot/test-bot.js  # worker: initData HMAC, scores, invoices, grants
node test-browser.js  # headless game + mock API (needs demo-video puppeteer)
```

## v2 UI (2026-12-11)

Full-screen jungle stage using Abubakar's original artwork/sounds from
`orange-hunting-game` (background compressed 2.25MB PNG → 169KB JPG,
`pop.mp3` as-is, `background.mp3` re-encoded 256k→48k mono, lazy-loaded,
starts only after the PLAY tap at low volume). No tab bar: a ☰ button
(top-right) opens a slide-over panel with profile, leaderboard, shop,
sound toggle (persisted), stop game, share and how-to-play. Opening the
panel mid-round pauses the round — elapsed play time freezes, so the
seeded spawn schedule cannot desync. Game logic, seeding, scoring, API
and Stars flows unchanged from v1.
