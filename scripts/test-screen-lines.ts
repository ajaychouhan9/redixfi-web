// 3 Dec 2026: signals-based screen summary lines are true for sorting and filtering screens; the retired Change column is gone.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CANNED_SCREENS } from "../src/data/canned-screens.ts";
import { hasMoreRows, screenKind, screenSummary, sortWords } from "../src/lib/screen-lines.ts";

const delivery = { sort: "delivery_pct", order: "desc" } as const;
const volume = { sort: "volume_ratio", order: "desc" } as const;
const news = { event_risk: true, sort: "name", order: "asc" } as const;

assert.equal(screenSummary(delivery, 10, 2303, "02 Dec close"), "Showing 10 of 2,303 stocks, sorted by delivery share, as of 02 Dec close.");
assert.equal(screenSummary(volume, 10, 2303, "02 Dec close"), "Showing 10 of 2,303 stocks, sorted by volume vs usual, as of 02 Dec close.");
assert.equal(screenSummary({ ...delivery, sector: "NIFTYIT" }, 7, 7, "02 Dec close"), "Showing 7 of 7 NIFTYIT stocks, sorted by delivery share, as of 02 Dec close.", "never 'Showing 10 of 7'");
assert.equal(screenSummary(news, 10, 55, "02 Dec close"), "Showing 10 of 55 stocks that meet this screen, as of 02 Dec close.");
assert.equal(screenSummary({ ...news, sector: "NIFTYIT" }, 1, 1, null), "Showing 1 of 1 stock that meets this screen.");
assert.equal(screenSummary(delivery, 10, 3, "02 Dec close").startsWith("Showing 3 of 3"), true, "shown never above total");
assert.equal(hasMoreRows(10, 2303), true);
assert.equal(hasMoreRows(7, 7), false, "no 'see all' when everything is shown");
assert.equal(hasMoreRows(1, 1), false);

// every canned screen is classified: a sort screen names its sort, a filter screen keeps its count wording
for (const s of CANNED_SCREENS) {
  const kind = screenKind(s.params);
  if (kind === "sort") assert.ok(sortWords(s.params), `${s.slug}: a sorting screen says what it is sorted by`);
  const line = screenSummary(s.params, 10, 100, "02 Dec close");
  assert.ok(!/meeting this screen/.test(line));
  assert.ok(!/\b(recommended|best|top|strong|standard|new today|fresh picks|today's picks|popular|most viewed|trending)\b/i.test(line), `${s.slug}: ${line}`);
  assert.equal(kind === "filter", /meet/.test(line), `${s.slug}: only a filter says 'meet'`);
}
assert.equal(screenKind(news), "filter");
assert.equal(screenKind(delivery), "sort");

// the page: no Change column reading the retired Stock Condition change, the summary comes from the helper, the volume screen shows its reading
const page = readFileSync(new URL("../src/app/(seo)/screens/[slug]/page.tsx", import.meta.url), "utf8");
assert.ok(!/r.delta_1d/.test(page) && !/>Change</.test(page), "no Change column on delta_1d");
assert.ok(/screenSummary\(/.test(page) && /hasMoreRows\(/.test(page) && !/Showing 10 of/.test(page));
assert.ok(/Volume vs usual/.test(page) && /volume_ratio_5d/.test(page));
console.log("screen lines tests: ok");
const shared = readFileSync(new URL("../src/app/(seo)/s/[slug]/page.tsx", import.meta.url), "utf8");
assert.ok(!/r\.delta_1d/.test(shared) && !/>Change</.test(shared), "shared screens: no Change column on delta_1d");
console.log("shared screen tests: ok");
