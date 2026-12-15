/* Orange Hunt Mini — unit tests for site/helpers.js. Run: node test-unit.js */
const H = require("./site/helpers.js");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; } else { fail++; console.log("FAIL: " + name + (extra ? " :: " + extra : "")); }
}

/* seed determinism — same day, same orchard; next day differs */
const a = H.spawnSchedule("2026-12-11", 60);
const b = H.spawnSchedule("2026-12-11", 60);
const c = H.spawnSchedule("2026-12-12", 60);
ok("same day → identical spawn schedule", JSON.stringify(a) === JSON.stringify(b));
ok("next day → different schedule", JSON.stringify(a) !== JSON.stringify(c));
ok("60s schedule has plausible spawn count", a.length > 60 && a.length < 220, String(a.length));
ok("golden rate ≈5% over long schedule", (() => {
  const s = H.spawnSchedule("2026-12-11", 3600);
  const g = s.filter((x) => x.orange.golden).length / s.length;
  return g > 0.03 && g < 0.07;
})());
ok("bomb rate ≈28% over long schedule", (() => {
  const s = H.spawnSchedule("2026-12-11", 3600);
  const g = s.filter((x) => x.bomb).length / s.length;
  return g > 0.24 && g < 0.32;
})());
/* golden pass raises golden rate without desyncing positions/speeds */
const passSched = H.spawnSchedule("2026-12-11", 3600, H.GOLDEN_PASS_CHANCE);
const baseSched = H.spawnSchedule("2026-12-11", 3600);
ok("golden pass → far more golden oranges",
  passSched.filter((x) => x.orange.golden).length >
  baseSched.filter((x) => x.orange.golden).length * 3);
ok("golden pass keeps same spawn positions (fair sequence)",
  passSched.every((x, i) => x.orange.xFrac === baseSched[i].orange.xFrac &&
    (x.bomb === null) === (baseSched[i].bomb === null)));
ok("spawn xFrac in [0,1)", a.every((x) => x.orange.xFrac >= 0 && x.orange.xFrac < 1));
ok("todayKey is UTC YYYY-MM-DD", H.todayKey(Date.UTC(2026, 11, 11, 23, 59)) === "2026-12-11");

/* score / combo maths */
ok("orange +1 normally", H.orangePoints(1) === 1 && H.orangePoints(4) === 1);
ok("every 5th combo +6 total", H.orangePoints(5) === 6 && H.orangePoints(10) === 6);
ok("golden +5", H.goldenPoints() === 5);
ok("perfect 20-combo run maths", (() => {
  let s = 0; for (let i = 1; i <= 20; i++) s += H.orangePoints(i);
  return s === 40; // 20 + 4×5 bonus
})());

/* sanity cap */
ok("sanity cap is generous but finite", H.sanityCap() > 1000 && H.sanityCap() < 10000,
  String(H.sanityCap()));
ok("scoreSane accepts honest scores", H.scoreSane(0) && H.scoreSane(250));
ok("scoreSane rejects absurd/negative/fractional",
  !H.scoreSane(H.sanityCap() + 1) && !H.scoreSane(-5) && !H.scoreSane(12.5) && !H.scoreSane("99"));

/* daily streak logic */
let d = H.recordDaily({}, "2026-12-11", 80);
ok("first day streak 1, best set", d.streak === 1 && d.todayBest === 80);
d = H.recordDaily(d, "2026-12-11", 50);
ok("same day keeps best", d.todayBest === 80 && d.streak === 1);
d = H.recordDaily(d, "2026-12-12", 30);
ok("next day streak 2, best resets", d.streak === 2 && d.todayBest === 30);
d = H.recordDaily(d, "2026-12-15", 10);
ok("gap resets streak", d.streak === 1);

/* shop spec */
ok("revive 10 Stars, golden 25 Stars",
  H.SHOP.revive.stars === 10 && H.SHOP.golden.stars === 25);


/* ---- icon registry (custom SVG, zero emoji UI) ---- */
const IC = require("./site/icons.js");
const fs = require("fs");
const need = ["menu","x","play","pause","replay","stop","share","help","gear",
  "volume","volumeX","trophy","medal","shield","star","starFill","golden",
  "orange","bomb","flame","clock","calendar","target","chevronRight","arrowRight","check"];
ok("icon registry covers all chrome icons",
  need.every((n) => typeof IC.ICONS[n] === "string" && IC.ICONS[n].length > 10),
  need.filter((n) => !IC.ICONS[n]).join(","));
ok("icon() renders svg in Bangees system",
  /<svg class="ic"/.test(IC.icon("trophy", 20)) &&
  /stroke-width="1.8"/.test(IC.icon("trophy", 20)) &&
  /viewBox="0 0 24 24"/.test(IC.icon("trophy", 20)));
ok("starFill is filled (Stars currency)",
  /fill="currentColor"/.test(IC.ICONS.starFill));
const emojiRe = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF]/u;
ok("no emoji in icon markup",
  Object.values(IC.ICONS).every((m) => !emojiRe.test(m)));
const html = fs.readFileSync("./site/index.html", "utf8");
ok("no emoji in index.html chrome", !emojiRe.test(html));
const dataIcons = [...html.matchAll(/data-icon="([a-zA-Z]+)"/g)].map((m) => m[1]);
ok("every data-icon placeholder is registered",
  dataIcons.length >= 25 && dataIcons.every((n) => IC.ICONS[n]),
  dataIcons.filter((n) => !IC.ICONS[n]).join(","));
const app = fs.readFileSync("./site/app.js", "utf8");
const appIcons = [...app.matchAll(/IC\.icon\("([a-zA-Z]+)"/g)].map((m) => m[1]);
ok("every IC.icon() call in app.js is registered",
  appIcons.length >= 12 && appIcons.every((n) => IC.ICONS[n]),
  appIcons.filter((n) => !IC.ICONS[n]).join(","));

console.log("\n" + pass + "/" + (pass + fail) + " unit checks passed");
if (fail) process.exit(1);
