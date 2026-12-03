import type { MarketOverview } from "@/lib/api/types";
import { humanDate } from "@/lib/human-date";
import { indexSnapshotTime, sessionTimeTag } from "@/lib/market-overview";

/**
 * "As of 10:42 IST" while the market is open (the index snapshot's own time), "As of 25 Nov 2026 close" otherwise. No date, no label.
 * 3 Dec 2026: the open-market time now comes only from today's index snapshot inside 09:15-15:30 (before, any india_vix time was used, so the
 * morning global-cues fallback could show a pre-open time), and the close is the last completed session (before the open, as_of_date can be
 * today's date, a close that has not happened). Same rule as the Market Overview cards (lib/market-overview.ts); Home keeps its date style.
 */
export function stripAsOf(o: Pick<MarketOverview, "as_of_date" | "market_session" | "india_vix">): string | null {
  const open = o.market_session?.phase === "live" ? "OPEN" : "CLOSED";
  const timed = sessionTimeTag(open, o.market_session?.current_trading_session, null, indexSnapshotTime(o.india_vix));
  if (timed) return timed;
  const closed = o.market_session?.latest_completed_session || o.as_of_date;
  return closed ? `As of ${humanDate(closed)} close` : null;
}
