/**
 * Market Overview tags (18 Nov 2026). Pure functions: "Live" appears only on the Intraday card and only while the market is open; every other
 * card, and Intraday outside market hours, says "As of <date> close". Without a date no tag is shown (never an undated figure).
 * 3 Dec 2026 (owner decision): the Pulse and Gainers & Losers cards show figures from the running session, so during market hours they say
 * "As of HH:MM IST" with the data's own time (never the page load time and never the word "Live"); see sessionTimeTag.
 */
import { formatShortDate } from "@/lib/format";

export type OverviewCardId = "intraday" | "pulse" | "activity" | "movers" | "news" | "volatility";
export const LIVE_TAG = "Live · 15 min delayed";
/** News is not a price figure: its tag states the plan delay (Free: 24 hours; Basic and Pro: same day, see the plan table). */
export const NEWS_TAG = "Delayed 24 h on Free";

const SESSION_OPEN_MIN = 9 * 60 + 15;
const SESSION_CLOSE_MIN = 15 * 60 + 30;

export function closeTag(asOfDate: string | null | undefined): string | null {
  if (!asOfDate) return null;
  const iso = asOfDate.length === 10 ? `${asOfDate}T00:00:00Z` : asOfDate;
  return `As of ${formatShortDate(iso)} close`;
}

/** The data's own time: an IST date and an "HH:MM" clock. */
export interface DataTime {
  date: string; // YYYY-MM-DD in IST
  clock: string; // HH:MM in IST
}

/** From an ISO time ("2026-12-03T10:42:12+05:30", or any offset): its IST date and HH:MM. Null when missing or unreadable. */
export function istDataTime(iso: string | null | undefined): DataTime | null {
  if (!iso) return null;
  const direct = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\+05:30$/.exec(iso);
  if (direct) return { date: direct[1], clock: `${direct[2]}:${direct[3]}` };
  if (!/[zZ]|[+-]\d{2}:?\d{2}$/.test(iso)) return null; // a time without an offset is ambiguous: not used
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, clock: `${p.hour}:${p.minute}` };
}

/** From a label the API wrote with the time in it ("As of 3 Dec 2026, 10:45 IST (delayed)") and the list's own date. Null without both. */
export function labelDataTime(label: string | null | undefined, date: string | null | undefined): DataTime | null {
  const m = label ? /\b(\d{1,2}):(\d{2})\s*IST\b/.exec(label) : null;
  if (!m || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return { date, clock: `${m[1].padStart(2, "0")}:${m[2]}` };
}

/**
 * A figure from the running session. During market hours (marketState "OPEN", 09:15 to 15:30 IST on a trading day): "As of HH:MM IST" with the
 * data's own time, but only when that time is from the current session (today, 09:15 to 15:30); a missing, earlier-day or pre-open time falls
 * back to the close label. After the close, before the open and on non-trading days: "As of <latest completed session> close".
 */
export function sessionTimeTag(
  marketState: string | null | undefined,
  currentSession: string | null | undefined,
  lastClosed: string | null | undefined,
  data: DataTime | null | undefined,
): string | null {
  const close = closeTag(lastClosed);
  if (marketState !== "OPEN" || !currentSession || !data || data.date !== currentSession) return close;
  const [h, m] = data.clock.split(":").map(Number);
  const minutes = h * 60 + m;
  if (!Number.isFinite(minutes) || minutes < SESSION_OPEN_MIN || minutes > SESSION_CLOSE_MIN) return close;
  return `As of ${data.clock} IST`;
}

/**
 * `lastClosed` (the API's market_session.latest_completed_session) wins over `asOfDate`: while the market is open as_of_date is TODAY, and the
 * tags said "As of 03 Dec close" at 10:00 on 3 Dec, a close that had not happened (3 Dec 2026). Older callers without it keep as_of_date.
 * `times` carries the session and the data times of the Pulse (the index snapshot) and Gainers & Losers (the movers list) figures.
 */
export function cardTags(
  marketState: string | null | undefined,
  asOfDate: string | null | undefined,
  lastClosed?: string | null,
  times?: { currentSession?: string | null; pulse?: DataTime | null; movers?: DataTime | null },
): Record<OverviewCardId, string | null> {
  const closedOn = lastClosed || asOfDate;
  const close = closeTag(closedOn);
  return {
    intraday: marketState === "OPEN" ? LIVE_TAG : close,
    pulse: sessionTimeTag(marketState, times?.currentSession, closedOn, times?.pulse),
    activity: close,
    movers: sessionTimeTag(marketState, times?.currentSession, closedOn, times?.movers),
    news: NEWS_TAG,
    volatility: close,
  };
}

/**
 * The time of the index figures (Nifty 50, Bank Nifty) in GET /market/overview. The API builds them from one stored index snapshot and states that
 * snapshot's time only on india_vix (source "index_snapshot"): the same snapshot, so the same time. Any other source has no index time: null.
 */
export function indexSnapshotTime(vix: { source?: string | null; as_of?: string | null } | null | undefined): DataTime | null {
  return vix && vix.source === "index_snapshot" ? istDataTime(vix.as_of) : null;
}
