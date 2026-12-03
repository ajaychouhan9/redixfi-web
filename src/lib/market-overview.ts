/**
 * Market Overview tags (18 Nov 2026). Pure functions: "Live" appears only on the Intraday card and only while the market is open; every other
 * card, and Intraday outside market hours, says "As of <date> close". Without a date no tag is shown (never an undated figure).
 */
import { formatShortDate } from "@/lib/format";

export type OverviewCardId = "intraday" | "pulse" | "activity" | "movers" | "news" | "volatility";
export const LIVE_TAG = "Live · 15 min delayed";
/** News is not a price figure: its tag states the plan delay (Free: 24 hours; Basic and Pro: same day, see the plan table). */
export const NEWS_TAG = "Delayed 24 h on Free";

export function closeTag(asOfDate: string | null | undefined): string | null {
  if (!asOfDate) return null;
  const iso = asOfDate.length === 10 ? `${asOfDate}T00:00:00Z` : asOfDate;
  return `As of ${formatShortDate(iso)} close`;
}

/**
 * `lastClosed` (the API's market_session.latest_completed_session) wins over `asOfDate`: while the market is open as_of_date is TODAY, and the
 * tags said "As of 03 Dec close" at 10:00 on 3 Dec, a close that had not happened (3 Dec 2026). Older callers without it keep as_of_date.
 */
export function cardTags(marketState: string | null | undefined, asOfDate: string | null | undefined, lastClosed?: string | null): Record<OverviewCardId, string | null> {
  const close = closeTag(lastClosed || asOfDate);
  return {
    intraday: marketState === "OPEN" ? LIVE_TAG : close,
    pulse: close,
    activity: close,
    movers: close,
    news: NEWS_TAG,
    volatility: close,
  };
}
