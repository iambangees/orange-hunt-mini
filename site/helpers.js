/* Orange Hunt Mini — pure game helpers (UMD: browser + Node tests).
   Daily orchard: gameplay randomness comes from a seeded RNG keyed to the
   UTC date (same approach as the Reddit port), so every player faces the
   identical orchard each day and leaderboard scores are comparable. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OHHelpers = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var GAME_SECONDS = 60;
  var GOLDEN_CHANCE = 0.05;        // normal golden-orange probability
  var GOLDEN_PASS_CHANCE = 0.30;   // with the Golden Orchard day pass
  var BOMB_CHANCE = 0.28;
  var SPEED_MIN = 3, SPEED_MAX = 5; // px per 60fps frame, as the original
  var SPAWN_RATE_MS = 850;          // original "medium" difficulty, fixed for fairness

  function todayKey(now) {
    return new Date(now == null ? Date.now() : now).toISOString().slice(0, 10);
  }
  function seedFromString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function dailyRng(dayKey) {
    return mulberry32(seedFromString("orange-hunt-" + dayKey));
  }

  function speedScale(elapsed) { return Math.min(1.8, 1 + elapsed * 0.01); }
  function spawnInterval(elapsed) {
    return Math.max(340, SPAWN_RATE_MS * Math.pow(0.94, elapsed / 8)) / 1000;
  }

  /* One spawn tick. Draw order is FIXED (golden check, x, speed, bomb
     check, [bomb x, bomb speed]) so a Golden Orchard pass — which only
     raises the golden threshold — never desyncs the shared sequence. */
  function nextSpawn(rng, elapsed, goldenChance) {
    var gc = goldenChance == null ? GOLDEN_CHANCE : goldenChance;
    var golden = rng() < gc;
    var orange = {
      xFrac: rng(),
      speed: (SPEED_MIN + rng() * (SPEED_MAX - SPEED_MIN)) * speedScale(elapsed) * (golden ? 0.85 : 1),
      golden: golden
    };
    var bomb = null;
    if (rng() < BOMB_CHANCE) {
      bomb = {
        xFrac: rng(),
        speed: (SPEED_MIN + rng() * (SPEED_MAX - SPEED_MIN)) * speedScale(elapsed)
      };
    }
    return { orange: orange, bomb: bomb };
  }

  /* Deterministic spawn schedule for a round — used by tests to prove
     same-day fairness; mirrors the live loop's interval maths. */
  function spawnSchedule(dayKey, seconds, goldenChance) {
    var rng = dailyRng(dayKey);
    var out = [], t = 0, acc = 0;
    var step = 1 / 60;
    while (t < seconds) {
      acc += step; t += step;
      var interval = spawnInterval(t);
      while (acc >= interval) {
        acc -= interval;
        var s = nextSpawn(rng, t, goldenChance);
        out.push({ t: Math.round(t * 1000) / 1000, orange: s.orange, bomb: s.bomb });
      }
    }
    return out;
  }

  /* Score maths — mirrors the original game. */
  function orangePoints(comboAfterHit) {
    // +1 per orange, +5 bonus on every 5th combo hit
    return 1 + (comboAfterHit > 0 && comboAfterHit % 5 === 0 ? 5 : 0);
  }
  function goldenPoints() { return 5; }
  var GOLDEN_TIME_BONUS = 3;   // seconds, timeLeft capped at 99 in-game
  var REVIVE_SECONDS = 15;
  var REVIVE_SHIELD = 2.5;

  /* Server-side sanity cap: a generous ceiling no honest run can pass.
     Longest plausible round: 60s + golden time bonuses + up to 5 revives
     (+15s each). Spawn interval floors at 340ms. Every spawn scored as a
     golden (5 pts) — far above any real run. */
  function sanityCap() {
    var maxSeconds = GAME_SECONDS + 5 * REVIVE_SECONDS + 60; // +60s of golden bonuses, generous
    var maxSpawns = Math.ceil(maxSeconds / 0.34);
    return maxSpawns * goldenPoints();
  }
  function scoreSane(score) {
    return Number.isInteger(score) && score >= 0 && score <= sanityCap();
  }

  /* Daily stats (today's best + day streak) — pure version of the
     Reddit port's localStorage logic. */
  function recordDaily(prev, dayKey, finalScore) {
    var d = prev && typeof prev === "object" ? Object.assign({}, prev) : {};
    if (d.lastDay !== dayKey) {
      var y = new Date(Date.parse(dayKey + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
      d.streak = d.lastDay === y ? (d.streak || 0) + 1 : 1;
      d.lastDay = dayKey;
      d.todayBest = 0;
    }
    d.todayBest = Math.max(d.todayBest || 0, finalScore);
    return d;
  }

  var SHOP = {
    revive: { item: "revive", title: "Revive", stars: 10,
      blurb: "Clear the bombs, +15 seconds and a brief shield when a run ends." },
    golden: { item: "golden", title: "Golden Orchard day pass", stars: 25,
      blurb: "Golden oranges (+5 pts, +3s) spawn far more often for the rest of today (UTC)." }
  };

  return {
    GAME_SECONDS: GAME_SECONDS,
    GOLDEN_CHANCE: GOLDEN_CHANCE,
    GOLDEN_PASS_CHANCE: GOLDEN_PASS_CHANCE,
    BOMB_CHANCE: BOMB_CHANCE,
    GOLDEN_TIME_BONUS: GOLDEN_TIME_BONUS,
    REVIVE_SECONDS: REVIVE_SECONDS,
    REVIVE_SHIELD: REVIVE_SHIELD,
    todayKey: todayKey,
    seedFromString: seedFromString,
    mulberry32: mulberry32,
    dailyRng: dailyRng,
    speedScale: speedScale,
    spawnInterval: spawnInterval,
    nextSpawn: nextSpawn,
    spawnSchedule: spawnSchedule,
    orangePoints: orangePoints,
    goldenPoints: goldenPoints,
    sanityCap: sanityCap,
    scoreSane: scoreSane,
    recordDaily: recordDaily,
    SHOP: SHOP
  };
});
