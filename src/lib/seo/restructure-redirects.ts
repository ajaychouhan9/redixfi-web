/**
 * Permanent redirects for the 17 Nov 2026 restructure (one stock page with tabs, Home as the one landing page), corrected 18 Nov 2026:
 * Intraday, Market Pulse and Market Activity are separate pages again, so they are NOT redirected; the Me page redirects to Home.
 * Every old address that moves keeps working in ONE hop. `#tab` names the stock-page tab that now holds the old page's content.
 * Order matters: the more specific rule is listed before the general one. /signals/7-day-review is NOT a stock and stays where it is.
 */
export interface Redirect {
  source: string;
  destination: string;
  statusCode: 301;
  has?: { type: "query"; key: string; value?: string }[];
}

// /signals/7-day-review is a page; /signals/movers has its own redirect (to /signals) in next.config.ts, which must not be caught by the stock rule
const NOT_REVIEW = "(?!(?:7-day-review|movers)(?:/|$))[^/]+";

export function restructureRedirects(): Redirect[] {
  const r = (source: string, destination: string, has?: Redirect["has"]): Redirect => ({ source, destination, statusCode: 301, ...(has ? { has } : {}) });
  return [
    // the old per-stock pages for signed-in users and the Research search page
    r(`/signals/:symbol(${NOT_REVIEW})`, "/stocks/:symbol"),
    r(`/signals/:symbol(${NOT_REVIEW})/:rest*`, "/stocks/:symbol"),
    r("/research/:symbol", "/stocks/:symbol"),
    r("/research/:symbol/:rest*", "/stocks/:symbol"),
    r("/research", "/"),
    // the public sub-pages became tabs of the one stock page
    r("/stocks/:symbol/rewind", "/stocks/:symbol#rewind"),
    r("/stocks/:symbol/concall-summary", "/stocks/:symbol#concall"),
    // Market Rewind: the stock link (?symbol=INFY) goes to that stock's Rewind tab, everything else to Home
    r("/rewind", "/stocks/:symbol#rewind", [{ type: "query", key: "symbol", value: "(?<symbol>[A-Za-z0-9&._-]+)" }]),
    r("/rewind", "/"),
    r("/history", "/"),
    r("/history/:path*", "/"),
    // The Me page was removed (18 Nov 2026): the account menu holds its rows
    r("/me", "/"),
  ];
}
