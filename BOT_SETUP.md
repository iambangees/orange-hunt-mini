# Orange Hunt Mini App — setup (upgrade of @orange_hunt_bot)

The bot already exists — **@orange_hunt_bot** ("Orange Hunt 🍊"), with its
profile picture, description, Mini App menu button ("Launch Game 🎮") and
5% Affiliate Program already set. **Keep all of that.** This upgrade only:
publishes the new game page, deploys the Worker behind it, and points the
existing Mini App at the new URL.

> ⚠️ Never paste the bot token in chat. It goes from BotFather straight
> into Cloudflare's secret box, by your hand only.

## Step 1 — GitHub repo + site

1. Create an empty public repo named **`orange-hunt-mini`** (no README).
2. Muse pushes `main`, then the `site/` folder to the `gh-pages` branch.
3. Site goes live at https://iambangees.github.io/orange-hunt-mini/
   (open it in a normal browser first — the game should play, shop should
   say "open inside Telegram").

## Step 2 — Cloudflare KV namespace

1. dash.cloudflare.com → **Workers & Pages → KV → Create namespace**.
2. Name it **`orange-hunt-game`**. Copy its **namespace ID**.
3. Put that ID into `wrangler.toml` (replace
   `REPLACE_WITH_REAL_KV_NAMESPACE_ID`) — Muse can do this edit + push
   once you share the ID (the ID is not a secret).

## Step 3 — Git-connect the Worker

1. **Workers & Pages → Create → Workers → Import a repository**
   (label may vary: "Connect to Git").
2. Pick **iambangees/orange-hunt-mini**, branch **main**, root directory
   **/**, build command empty, deploy command **`npx wrangler deploy`**.
3. Worker name comes from `wrangler.toml`: **`orange-hunt-bot`**.
   After this, every push to `main` auto-deploys. Never hand-paste code
   into the dashboard editor — it drifts.
4. First build needs a push after connecting to trigger.

## Step 4 — Secrets (your hands only)

Worker → **Settings → Variables and Secrets** → add three **Secrets**:

| Name | Value |
|---|---|
| `BOT_TOKEN` | Existing token: @BotFather → `/mybots` → @orange_hunt_bot → **API Token**. Copy it straight into Cloudflare. Never in chat. |
| `SETUP_KEY` | Invent one: lowercase letters + numbers, 12+ characters. Remember it for Step 5. |
| `WEBHOOK_SECRET` | Invent a long random string (32+ lowercase letters/digits). |

## Step 5 — Register webhook + commands

Open in your browser (replace the key with yours):

```
https://orange-hunt-bot.iambangees.workers.dev/setup?key=YOUR_SETUP_KEY
```

You should see "Orange Hunt bot setup complete", webhook **ok**,
commands **ok**, KV bound **yes**. If webhook says "Failed to resolve
host", wait a few minutes and open the same URL again — Telegram's DNS
can lag on a fresh workers.dev subdomain.

> Note: this replaces whatever webhook/polling the bot used before.
> /start, /play, /leaderboard and /help now answer from this Worker.

## Step 6 — Point the existing Mini App at the new game

In @BotFather (labels may vary slightly):

1. `/mybots` → **@orange_hunt_bot** → **Bot Settings**.
2. **Menu Button** → **Configure menu button** (or **Configure Mini App**).
3. Set the URL to:
   `https://iambangees.github.io/orange-hunt-mini/`
4. Keep the button text **Launch Game 🎮** (or rename to **Play 🍊**).

If there's also a separate Mini App registered under `/myapps`, update its
Web App URL the same way.

## Step 7 — Test checklist

- [ ] Open @orange_hunt_bot → /start → welcome + **🍊 Play Orange Hunt** button.
- [ ] Tap Play / Launch Game → new game opens inside Telegram, greeting chip shows your name.
- [ ] Play a round → score submits → "You're #N on today's board".
- [ ] Leaderboard tab shows your score; /leaderboard in chat shows top 10.
- [ ] Shop tab: buy a **Revive (10 ⭐)** — ⚠️ this spends real Stars (small
      amount). Payment sheet → pay → revive count appears in the shop.
- [ ] End a run on a bomb → **🛡 Revive** button → bombs clear, +15s, shield.
- [ ] (Optional) Buy the **Golden Orchard pass (25 ⭐)** → golden oranges rain today.
- [ ] Open the site in a normal browser → game plays, shop says open in Telegram.

## About Stars money (honest note)

Stars from sales accumulate on the bot's Telegram balance. Cashing out goes
through **Fragment to TON**, with minimums and hold periods — the first
sales are proof the rail works, not instant cash. The existing 5% Affiliate
Program keeps working on top of these purchases.
