/**
 * The summary line under a signals-based screen (3 Dec 2026). A screen either FILTERS (only stocks that meet a condition, e.g. a news headline
 * naming the company in the last 5 days) or only SORTS (every stock in the list, in order of one reading). Before, every screen said
 * "Showing 10 of 2,303 stocks meeting this screen": false for a sorting screen (2,303 is every stock) and false when fewer than 10 exist
 * ("Showing 10 of 7"). Pure functions, no wording about quality or ranking for the user.
 */
import type { SignalsListParams } from "@/lib/api/endpoints";

export type ScreenKind = "filter" | "sort";

const SORT_WORDS: Record<string, string> = {
  delivery_pct: "delivery share",
  volume_ratio: "volume vs usual",
};

export function screenKind(params: SignalsListParams): ScreenKind {
  return params.event_risk ? "filter" : "sort";
}

/** "delivery share" for a sorting screen; null for a filter or an unknown sort. */
export function sortWords(params: SignalsListParams): string | null {
  return params.sort ? SORT_WORDS[params.sort] ?? null : null;
}

const n = (x: number) => x.toLocaleString("en-IN");

/**
 * shown = rows on the page, total = the API's page_info.total for the same params, asOf = "02 Dec close" style text or null.
 * Sort:   "Showing 10 of 2,303 stocks, sorted by delivery share, as of 02 Dec close."  (a sector screen names its sector)
 * Filter: "Showing 1 of 1 stock that meets this screen, as of 02 Dec close."
 */
export function screenSummary(params: SignalsListParams, shown: number, total: number, asOf: string | null): string {
  const s = Math.min(shown, total);
  const when = asOf ? `, as of ${asOf}` : "";
  if (screenKind(params) === "filter") {
    return `Showing ${n(s)} of ${n(total)} ${total === 1 ? "stock that meets" : "stocks that meet"} this screen${when}.`;
  }
  const what = params.sector ? `${params.sector} stocks` : "stocks";
  const by = sortWords(params);
  return `Showing ${n(s)} of ${n(total)} ${total === 1 ? what.replace(/stocks$/, "stock") : what}${by ? `, sorted by ${by}` : ""}${when}.`;
}

/** The "see all" sign-up button only when there is more to see. */
export function hasMoreRows(shown: number, total: number): boolean {
  return total > shown;
}
