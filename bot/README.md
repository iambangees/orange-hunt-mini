# Orange Hunt bot Worker (@orange_hunt_bot)

Single-file Cloudflare Worker (`worker.js`, no dependencies), deployed via
Workers Builds from this repo — see `../BOT_SETUP.md`. Never hand-paste
this code into the dashboard editor.

## Bot commands
- `/start`, `/play` — welcome + Play button (web_app)
- `/leaderboard` — today's top 10 from KV
- `/help` — rules + shop prices

## API (CORS-open, initData HMAC-verified where identity matters)
- `POST /api/score` `{initData, score, day}` → rank + top 10
- `GET /api/leaderboard?day=YYYY-MM-DD` / `?all=1` → top 10
- `POST /api/invoice` `{initData, item}` → Stars invoice link (XTR)
- `GET /api/entitlements?initData=…` → `{revives, goldenToday}`
- `POST /api/use-revive` `{initData}` → decrement revive count
- Webhook: `pre_checkout_query` validated; `successful_payment` grants
  entitlement (deduped by charge id) + receipt message.
- `GET /setup?key=…` registers webhook (secret_token header) + commands.

## KV keys (binding `GAME_KV`)
- `score:<day>:<userId>`, `best:<userId>`, `user:<userId>`
- `ent:<userId>:revive`, `ent:<userId>:golden:<day>`, `pay:<chargeId>`

Secrets (env only): `BOT_TOKEN`, `SETUP_KEY`, `WEBHOOK_SECRET`.
Tests: `node test-bot.js` (mocked Telegram + KV, real HMAC signing).
