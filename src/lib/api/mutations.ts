"use client";

// Client-side write calls (auth required, so these can't run as cached
// Server Component fetches). Response envelopes match the GET endpoints exactly.

import { apiGet, apiGetBlob, apiGetPaged, apiGetOptional, apiMutate } from "./client";
import type {
  ReviewQueueDetail,
  ReviewQueueList,
  MeProfile,
  AlertPreferences,
  WatchlistResponse,
  UsageInfo,
  InboxAlert,
  BillingOrder,
  BillingVerifyResult,
  PromoValidation,
  TopupOrder,
  AskTopupTierId,
  SmartScreenResult,
  WatchlistSummary,
  PortfolioBrief,
  PortfolioAnalytics,
  AnomalyFlagDoc,
  AskResult,
  AskHistoryResult,
  AskSuggestionsResult,
  AskConversationListItem,
  PromoCodeAdmin,
  AlertRule,
  AlertRulesList,
  AlertMetric,
  AlertDirection,
  SharedScreenParams,
  SharedScreenSummary,
  DailyBrief,
  PublicChannelsResponse,
  ChannelDiscoveryState,
  ChannelDiscoveryAction,
} from "./types";

// ---------- auth ----------

export interface AuthUser {
  user_id: string;
  phone: string | null;
  // Task 19 — a Google/email+password account's identity; null for an
  // existing phone-OTP account that hasn't separately added an email via
  // Account/Profile.
  email: string | null;
  name: string | null;
  tier: string;
  plan_display_name: string;
  is_pro_trial: boolean;
  pro_trial_started_at: string | null;
  pro_trial_ends_at: string | null;
  tnc_accepted_at: string | null;
  /** True once the CURRENT Terms and Privacy Policy version is accepted; false = ask (the consent step); undefined = an older API. */
  terms_accepted?: boolean;
  // "Always allow" opt-out session (2026-08-21) — optional because
  // POST /auth/firebase-login and /auth/refresh (core/routers/auth.py::
  // _tokens_for_user) don't return it; only ever populated after
  // AuthContext's own GET /me refresh merges it in (same pattern already
  // used for keeping `tier` fresh — see that effect's own comment).
  // `undefined` and `false` both mean "confirm every time" (the locked
  // default) to every reader of this field.
  ask_skip_confirm?: boolean;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  user: AuthUser;
}

export async function firebaseLogin(firebase_token: string, acceptTermsNow = false): Promise<AuthTokens> {
  const env = await apiMutate<AuthTokens>("/auth/firebase-login", "POST", acceptTermsNow ? { firebase_token, accept_terms_now: true } : { firebase_token });
  return env.data;
}

export async function refreshTokens(refresh_token: string): Promise<AuthTokens> {
  const env = await apiMutate<AuthTokens>("/auth/refresh", "POST", { refresh_token });
  return env.data;
}

export async function logoutAll(token: string) {
  await apiMutate<{ ok: boolean }>("/auth/logout-all", "POST", undefined, { token });
}

// ---------- me ----------

export async function getMe(token: string): Promise<MeProfile> {
  const env = await apiGet<MeProfile>("/me", { token });
  return env.data;
}

export async function updateProfile(token: string, body: { name?: string; email?: string; phone?: string; accept_tnc?: boolean }) {
  const env = await apiMutate<MeProfile>("/me", "PATCH", body, { token });
  return env.data;
}

export async function updateAlertPrefs(token: string, body: Partial<AlertPreferences>) {
  const env = await apiMutate<AlertPreferences | { alerts_opt_in: AlertPreferences }>("/me/alerts", "PATCH", body, { token });
  // the API answers { alerts_opt_in: {...} }; an older shape was the preferences themselves
  return "alerts_opt_in" in env.data ? env.data.alerts_opt_in : env.data;
}

// "Always allow" opt-out session (2026-08-21) — "Don't ask me again" on
// the Ask-RedixFi heavy-question confirm dialog, and its Account-settings
// revert toggle, both go through this one call.
export async function updateAskPreferences(token: string, skip_confirm: boolean) {
  const env = await apiMutate<{ ask_skip_confirm: boolean }>("/me/ask-preferences", "PATCH", { skip_confirm }, { token });
  return env.data;
}

export interface LookupResult {
  allowed: boolean;
  unlimited: boolean;
  already: boolean;
  used: number;
  limit: number | null;
  grant: string | null;
  reason?: string | null;
  tier: string;
}

/** Count one free stock lookup (shared by Signals and Research). Never throws on a refusal: `allowed` says it. */
export async function postLookup(symbol: string, token?: string | null): Promise<LookupResult> {
  const env = await apiMutate<LookupResult>(`/lookups/${encodeURIComponent(symbol)}`, "POST", undefined, { token: token ?? undefined });
  return env.data;
}

export async function getWatchlist(token: string): Promise<WatchlistResponse> {
  const env = await apiGet<WatchlistResponse>("/me/watchlist", { token });
  return env.data;
}

export async function replaceWatchlist(token: string, symbols: string[]): Promise<WatchlistResponse> {
  const env = await apiMutate<WatchlistResponse>("/me/watchlist", "PUT", { symbols }, { token });
  return env.data;
}

export async function addToWatchlist(token: string, symbol: string): Promise<WatchlistResponse> {
  const env = await apiMutate<WatchlistResponse>(`/me/watchlist/${encodeURIComponent(symbol)}`, "POST", undefined, {
    token,
  });
  return env.data;
}

export async function removeFromWatchlist(token: string, symbol: string): Promise<WatchlistResponse> {
  const env = await apiMutate<WatchlistResponse>(`/me/watchlist/${encodeURIComponent(symbol)}`, "DELETE", undefined, {
    token,
  });
  return env.data;
}

export async function getUsage(token: string): Promise<UsageInfo> {
  const env = await apiGet<UsageInfo>("/me/usage", { token });
  return env.data;
}

export async function getInboxPage(token: string, page = 1, size = 20) {
  return apiGetPaged<InboxAlert>("/me/inbox", { token, params: { page, size } });
}

export async function markInboxRead(token: string, alertId: string) {
  await apiMutate<{ ok: boolean }>(`/me/inbox/${encodeURIComponent(alertId)}/read`, "POST", undefined, { token });
}

export async function addPushToken(token: string, pushToken: string, platform: "android" | "ios" | "web" = "web") {
  await apiMutate<{ ok: boolean }>("/me/push-token", "POST", { token: pushToken, platform }, { token });
}

export async function removePushTokens(token: string) {
  await apiMutate<{ ok: boolean }>("/me/push-token", "DELETE", undefined, { token });
}

// ---------- Telegram linking (2026-09-11 task) ----------

export async function getTelegramLinkCode(token: string): Promise<{ code: string; deep_link: string | null; expires_in_minutes: number }> {
  const env = await apiMutate<{ code: string; deep_link: string | null; expires_in_minutes: number }>("/telegram/link-code", "POST", undefined, { token });
  return env.data;
}

export async function getTelegramStatus(token: string): Promise<{ linked: boolean; bot_username: string | null }> {
  const env = await apiGet<{ linked: boolean; bot_username: string | null }>("/telegram/status", { token });
  return env.data;
}

export async function unlinkTelegram(token: string) {
  await apiMutate<{ ok: boolean }>("/telegram/link", "DELETE", undefined, { token });
}

// ---------- billing ----------

export async function createBillingOrder(token: string, plan: string, promoCode?: string): Promise<BillingOrder> {
  const env = await apiMutate<BillingOrder>(
    "/billing/order",
    "POST",
    promoCode ? { plan, promo_code: promoCode } : { plan },
    { token }
  );
  return env.data;
}

export async function verifyBilling(
  token: string,
  body: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
): Promise<BillingVerifyResult> {
  const env = await apiMutate<BillingVerifyResult>("/billing/verify", "POST", body, { token });
  return env.data;
}

export async function cancelBilling(token: string) {
  const env = await apiMutate<{ ok?: boolean; success?: boolean; message?: string }>("/billing/cancel", "POST", undefined, { token });
  return env.data;
}

// Task 20 Part C — universal promo input. No auth required (pre-login web
// checkout can validate before a user commits to logging in), matches the
// backend's own no-auth-required design.
export async function validatePromoCode(code: string, plan: string): Promise<PromoValidation> {
  const env = await apiMutate<PromoValidation>("/billing/promo-code/validate", "POST", { code, plan });
  return env.data;
}

// Task 20 Part D — Ask-RedixFi topup, already built (Task 17) for the
// reactive 429-triggered flow; reused here for the proactive Checkout
// line item. Same order/verify shape as billing's, distinct endpoints.
//
// Addon-promo extension (2026-08-21) — `promoCode` is optional (matches
// createBillingOrder's own optional-param shape above); the backend
// validates it against the SAME `applies_to`-array scope check every
// other promo redemption uses, so an addon purchase can never accidentally
// redeem a subscription-only code and vice versa.
//
// 4-tier addon structure (2026-09-11) — `tier` selects which of the 4
// AskTopupTier options (types.ts) to purchase; defaults to the smallest
// tier server-side (routers/ask.py::DEFAULT_ASK_TOPUP_TIER) if omitted.
export async function createTopupOrder(token: string, tier: AskTopupTierId, promoCode?: string): Promise<TopupOrder> {
  const env = await apiMutate<TopupOrder>(
    "/ask/topup/order",
    "POST",
    { tier, ...(promoCode ? { promo_code: promoCode } : {}) },
    { token }
  );
  return env.data;
}

export async function verifyTopupOrder(
  token: string,
  body: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
): Promise<{ success: boolean; topup_questions_remaining: number }> {
  const env = await apiMutate<{ success: boolean; topup_questions_remaining: number }>("/ask/topup/verify", "POST", body, { token });
  return env.data;
}

// ---------- support / contact ----------

// About & Contact page's chat-box alternative to the mailto: link
// (2026-09-11) — anonymous-allowed (backend: get_auth_context, not
// require_auth), same optional-token pattern as smartScreen below.
export async function submitContactMessage(
  token: string | null,
  body: { name: string; email: string; message: string }
): Promise<{ submitted: boolean }> {
  const env = await apiMutate<{ submitted: boolean }>("/support/contact", "POST", body, token ? { token } : undefined);
  return env.data;
}

// ---------- smart screener ----------

export async function smartScreen(token: string | null, query: string): Promise<SmartScreenResult> {
  const env = await apiMutate<SmartScreenResult>("/signals/smart-screen", "POST", { query }, token ? { token } : undefined);
  return env.data;
}

// ---------- education (Task 12) ----------

export type EngagementType = "explainer_open" | "chip_tap" | "faq_open" | "faq_suggest_tap";

/** Fire-and-forget instrumentation — the usage data that will shape Ask-AI
 * v1.5. Auth is optional (matches the API's get_auth_context default);
 * callers should not await this on the critical path of opening a panel. */
export async function logEducationEngagement(
  token: string | null,
  body: { type: EngagementType; metric: string; question_id?: string; symbol?: string }
): Promise<void> {
  try {
    await apiMutate<{ logged: boolean }>("/education/engagement", "POST", body, token ? { token } : undefined);
  } catch {
    // Engagement logging must never block or break the UI it's attached to.
  }
}

// GET /summary/watchlist requires auth (a watchlist is per-user) — lives
// here alongside the other token-gated calls rather than in endpoints.ts.
export async function getWatchlistSummary(token: string): Promise<WatchlistSummary> {
  const env = await apiGet<WatchlistSummary>("/summary/watchlist", { token });
  return env.data;
}

// ---------- research view metering (bug fix, 2026-08-08) ----------

// The real Research page (app/(app)/research/[symbol]/page.tsx) is SSR+
// ISR with a shared anonymous cache, so it can never itself trigger the
// free-tier 3/day metering check GET /research/{symbol} carries server-
// side. ResearchViewGate.tsx calls this once per page view, client-side,
// with the real browser-held token SSR can't reach — same
// SignalUnlockGate-style "correction after the cached content already
// rendered" pattern, but deliberately NOT a re-fetch of the full
// GET /research/{symbol} payload (fundamentals/insider/news/peers can be
// large; this only needs the metering side effect, see the backend
// route's own docstring for the full reasoning). A 429 ApiError means
// today's free-tier cap is hit — the caller shows the gate.
export async function recordResearchView(token: string, symbol: string): Promise<void> {
  await apiMutate<{ ok: boolean }>(`/research/${encodeURIComponent(symbol)}/view`, "POST", undefined, { token });
}

// ---------- portfolio (Task 16 Parts A + B) — auth required, per-user ----------

/** null when data-pipeline/portfolio_brief_builder.py hasn't run for this
 * user yet (honest 404, same stance as GET /brief/latest before daily_brief
 * existed) — never a fabricated empty-looking brief. */
export async function getPortfolioBrief(token: string): Promise<PortfolioBrief | null> {
  return apiGetOptional<PortfolioBrief>("/portfolio/brief", { token });
}

export async function getPortfolioAnalytics(token: string): Promise<PortfolioAnalytics> {
  const env = await apiGet<PortfolioAnalytics>("/portfolio/analytics", { token });
  return env.data;
}

// ---------- watchlist-scoped anomalies (Task 16 Part C) ----------

export async function getWatchlistAnomalies(token: string): Promise<AnomalyFlagDoc[]> {
  const env = await apiGetPaged<AnomalyFlagDoc>("/anomalies/watchlist", { token });
  return env.data;
}

// ---------- Ask-RedixFi (Task 17) — auth required (require_auth, no
// anonymous path); free tier is 1 question/symbol/day, paid/founding
// 25/day + 450/month. A 429 here always carries a structured AskLimitDetail
// in ApiError.detail — callers should catch ApiError and read e.detail
// rather than treating this as a generic failure. ----------

// Task 22 Phase 1 — `symbol` is optional: omit it (or pass null) from any
// page with no current-stock context (Home, Signals list, Watchlist) and
// the backend extracts/routes free-text on its own (core/ask.py::
// run_ask_open). Symbol-context pages (Signal/Research detail) keep
// passing it explicitly, unchanged.
export async function askRedixfi(
  token: string,
  body: { symbol?: string | null; page_context_symbol?: string | null; chat_context_symbol?: string | null; question: string; conversation_id?: string | null; selected_symbol?: string | null }
): Promise<AskResult> {
  const env = await apiMutate<AskResult>("/ask", "POST", body, { token });
  return env.data;
}

// Ask-panel-upgrade session, Phase 3 — most recent resumable conversation
// for this symbol (or "_general" server-side default when omitted), read-
// only (GET /ask/history, core/routers/ask.py). `symbol` omitted for the
// open/general-mode panel, matching start_conversation's own "_general"
// bucket.
// Ask panel UI redesign session — `conversation_id`, when given, fetches
// that EXACT conversation instead of the latest-for-symbol lookup (used
// by the real history-list UI to reopen an older conversation the "New
// chat" flow has since moved past). Mutually exclusive with `symbol` in
// practice (the backend ignores `symbol` when `conversation_id` is
// given) but both params can be passed harmlessly.
export async function getAskHistory(
  token: string,
  symbol?: string | null,
  conversationId?: string | null
): Promise<AskHistoryResult> {
  const params: Record<string, string> = {};
  if (symbol) params.symbol = symbol;
  if (conversationId) params.conversation_id = conversationId;
  const env = await apiGet<AskHistoryResult>("/ask/history", { token, params: Object.keys(params).length ? params : undefined });
  return env.data;
}

// Suggested questions for an empty chat (GET /ask/suggestions): read-only,
// no quota, no model call. `symbol` omitted for market-wide suggestions.
export async function getAskSuggestions(token: string, symbol?: string | null): Promise<AskSuggestionsResult> {
  const env = await apiGet<AskSuggestionsResult>("/ask/suggestions", { token, params: symbol ? { symbol } : undefined });
  return env.data;
}

// Ask panel UI redesign session — the real chat-history LIST (GET /ask/
// conversations), every one of the caller's own conversations across
// every symbol/general bucket, most-recent first, already scoped to
// their per-tier retention window server-side.
export async function getAskConversations(token: string): Promise<AskConversationListItem[]> {
  const env = await apiGet<{ conversations: AskConversationListItem[] }>("/ask/conversations", { token });
  return env.data.conversations;
}

// ---------- promo-code admin (/admin/promo-codes) — every call here is
// gated SERVER-SIDE by core/admin_auth.py::require_admin (ADMIN_USER_IDS
// allowlist). A non-admin token gets a plain 403 from every one of these,
// same as any other authorization failure — the hidden frontend route is
// not the security boundary, this check (on the API side) is. ----------

export async function listPromoCodes(token: string): Promise<PromoCodeAdmin[]> {
  const env = await apiGet<PromoCodeAdmin[]>("/admin/promo-codes", { token });
  return env.data;
}

export interface CreatePromoCodeBody {
  code: string;
  discount_type: "percentage" | "flat";
  discount_value: number;
  applies_to: string[];
  max_redemptions?: number | null;
  one_use_per_user?: boolean;
  valid_till?: string | null;
  channel_tag?: string;
}

export async function createPromoCodeAdmin(token: string, body: CreatePromoCodeBody): Promise<PromoCodeAdmin> {
  const env = await apiMutate<PromoCodeAdmin>("/admin/promo-codes", "POST", body, { token });
  return env.data;
}

export interface UpdatePromoCodeBody {
  discount_type?: "percentage" | "flat";
  discount_value?: number;
  applies_to?: string[];
  max_redemptions?: number | null;
  max_redemptions_unlimited?: boolean;
  one_use_per_user?: boolean;
  valid_till?: string | null;
  valid_till_no_expiry?: boolean;
  channel_tag?: string;
  active?: boolean;
}

export async function updatePromoCodeAdmin(token: string, code: string, body: UpdatePromoCodeBody): Promise<PromoCodeAdmin> {
  const env = await apiMutate<PromoCodeAdmin>(`/admin/promo-codes/${encodeURIComponent(code)}`, "PATCH", body, { token });
  return env.data;
}

export async function deactivatePromoCodeAdmin(token: string, code: string): Promise<PromoCodeAdmin> {
  const env = await apiMutate<PromoCodeAdmin>(`/admin/promo-codes/${encodeURIComponent(code)}/deactivate`, "POST", undefined, { token });
  return env.data;
}

// ---------- threshold alerts (2026-08-08, locked spec) — auth required,
// zero access for free tier (enforced server-side, not just hidden here) ----------

export async function getAlertRules(token: string): Promise<AlertRulesList> {
  const env = await apiGet<AlertRulesList>("/alert-rules", { token });
  return env.data;
}

export async function createAlertRule(
  token: string,
  body: { symbol: string; metric: AlertMetric; direction: AlertDirection; target_value: number }
): Promise<AlertRule> {
  const env = await apiMutate<AlertRule>("/alert-rules", "POST", body, { token });
  return env.data;
}

export async function updateAlertRule(
  token: string,
  ruleId: string,
  body: { direction?: AlertDirection; target_value?: number; active?: boolean }
): Promise<AlertRule> {
  const env = await apiMutate<AlertRule>(`/alert-rules/${encodeURIComponent(ruleId)}`, "PATCH", body, { token });
  return env.data;
}

export async function deleteAlertRule(token: string, ruleId: string): Promise<void> {
  await apiMutate<{ ok: boolean }>(`/alert-rules/${encodeURIComponent(ruleId)}`, "DELETE", undefined, { token });
}

// ---------- shared screens ("Share this screen" / "Clone this screen") ----------

export async function createSharedScreen(
  token: string,
  body: { title: string; params: SharedScreenParams }
): Promise<SharedScreenSummary> {
  const env = await apiMutate<SharedScreenSummary>("/shared-screens", "POST", body, { token });
  return env.data;
}

export async function getMySharedScreens(token: string): Promise<SharedScreenSummary[]> {
  const env = await apiGet<SharedScreenSummary[]>("/shared-screens/mine", { token });
  return env.data;
}

// ---------- private saved screens ("My screens", 13 Nov 2026) ----------

export interface MyScreen {
  id: string;
  name: string;
  params: SharedScreenParams;
  created_at: string | null;
  last_viewed_at: string | null;
  /** 20 Nov 2026 (Stock Check "My rules"): when the rule was last saved, how many stocks met it then, and the saved stock list (date and count only). */
  updated_at?: string | null;
  stock_count?: number | null;
  counted_at?: string | null;
  snapshot?: { at: string | null; as_of: string | null; count: number } | null;
  /** How many Ask AI answers are saved to this rule (release 2). */
  answers?: number;
  /** 25 Nov 2026: the newest saved result of this rule (its count and the date of its figures), for the one line under the rule's name. */
  latest_run?: { id: string; run_date: string; count: number; as_of: string | null } | null;
}

/** A saved result ("run") of a saved rule. */
export interface RuleRun {
  id: string;
  run_date: string;
  count: number;
  as_of: string | null;
  earlier_values: boolean;
  answers: number;
  params: Record<string, unknown>;
  added: number | null;
  dropped: number | null;
  since: string | null;
  /** 25 Nov 2026: of the (stock, question) pairs asked on this result, how many have an answer, and the ones that have none with a plain reason. */
  answered?: number;
  asked?: number;
  unanswered?: { symbol: string; question: string; reason: string }[];
  /** What the last finished report on this result reused and added. */
  last_report?: { reused: number; new_answers: number; failed: number } | null;
}
export interface RunChanges {
  since: string;
  since_as_of: string | null;
  figures_as_of: string | null;
  added_count: number;
  dropped_count: number;
  added: { symbol: string; company: string; lines: string[] }[];
  dropped: { symbol: string; company: string; lines: string[] }[];
  more_added: number;
  more_dropped: number;
  values_changed: boolean;
}
export interface RuleRunSaved {
  saved: boolean;
  needs_confirm: boolean;
  drops?: { id: string; run_date: string } | null;
  limit: number;
  run?: { id: string; run_date: string; count: number; as_of: string | null };
  replaced_same_day?: boolean;
  updated_same_day?: boolean;
  /** More saved results than the plan keeps (after a downgrade): nothing was saved and nothing was deleted. */
  blocked?: boolean;
  count?: number;
  message?: string;
  dropped?: { id: string; run_date: string } | null;
  diff?: { since: string; added: string[]; dropped: string[] } | null;
}

export interface RuleAnswer {
  id: string;
  rule_id: string;
  symbol: string | null;
  symbols: string[];
  question: string;
  answer: string;
  sources: { type?: string; label?: string; detail?: string; url?: string; subject?: string; fetched_at?: string }[];
  table: { columns: { key: string; label: string }[]; rows: Record<string, string | number | boolean | null>[]; total_rows?: number } | null;
  answered_at: string | null;
  saved_at: string | null;
}

export interface MyScreenSnapshot {
  at: string | null;
  as_of: string | null;
  count: number;
  stocks: { symbol: string; company_name: string | null }[];
}

/** What a save may carry beside the rules: the stock count shown beside the rule, and (optionally) the stock list as a dated snapshot. */
export interface MyScreenSaveExtras {
  stock_count?: number | null;
  snapshot_symbols?: string[] | null;
  snapshot_as_of?: string | null;
}

export interface MyScreensList {
  screens: MyScreen[];
  limit: number;
  count: number;
}

export interface MyScreenView {
  first_view: boolean;
  added: string[];
  member_count: number;
  previous_view_at: string | null;
  previous_member_count: number | null;
}

export async function listMyScreens(token: string): Promise<MyScreensList> {
  const env = await apiGet<MyScreensList>("/my-screens", { token });
  return env.data;
}

export async function createMyScreen(token: string, name: string, params: SharedScreenParams, extras?: MyScreenSaveExtras): Promise<MyScreen> {
  const env = await apiMutate<MyScreen>("/my-screens", "POST", { name, params, ...(extras ?? {}) }, { token });
  return env.data;
}

/** "Replace the old rule": the saved rule keeps its place and takes the new rules (and a new name when one is sent). */
export async function replaceMyScreen(
  token: string, id: string, params: SharedScreenParams, extras?: MyScreenSaveExtras & { name?: string | null; keep_snapshot?: boolean },
): Promise<MyScreen> {
  const env = await apiMutate<MyScreen>(`/my-screens/${encodeURIComponent(id)}`, "PUT", { params, ...(extras ?? {}) }, { token });
  return env.data;
}

/** "Add to my rule": the server copies the answer from the person's own conversation; the client only names it. */
export async function saveRuleAnswer(token: string, ruleId: string, body: { conversation_id: string; answer_text: string; symbol?: string | null; run_id?: string | null }): Promise<{ answer: RuleAnswer; already_saved: boolean }> {
  const env = await apiMutate<{ answer: RuleAnswer; already_saved: boolean }>(`/my-screens/${encodeURIComponent(ruleId)}/answers`, "POST", body, { token });
  return env.data;
}

export async function listRuleAnswers(token: string, ruleId: string, runId?: string): Promise<{ answers: RuleAnswer[]; count: number; limit: number }> {
  const env = await apiGet<{ answers: RuleAnswer[]; count: number; limit: number }>(`/my-screens/${encodeURIComponent(ruleId)}/answers${runId ? `?run_id=${encodeURIComponent(runId)}` : ""}`, { token });
  return env.data;
}

export async function deleteRuleAnswer(token: string, ruleId: string, answerId: string): Promise<void> {
  await apiMutate<{ deleted: boolean }>(`/my-screens/${encodeURIComponent(ruleId)}/answers/${encodeURIComponent(answerId)}`, "DELETE", undefined, { token });
}

/** The real export of a rule (paid plans and the Pro trial). Free accounts get a 403 and open the stored sample instead. */
export const downloadRuleExport = (ruleId: string, kind: "pdf" | "csv", token: string) =>
  apiGetBlob(`/my-screens/${encodeURIComponent(ruleId)}/export.${kind}`, { token });

// ---------- saved results (runs) of a saved rule, 21 Nov 2026 ----------
const runPath = (ruleId: string, runId?: string) => `/my-screens/${encodeURIComponent(ruleId)}/runs${runId ? `/${encodeURIComponent(runId)}` : ""}`;

/** The server runs the rule and saves the result. At the plan limit nothing is saved until `confirmDrop` is true (the oldest result is then removed). */
export async function saveRuleRun(token: string, ruleId: string, params: Record<string, unknown>, confirmDrop = false): Promise<RuleRunSaved> {
  const env = await apiMutate<RuleRunSaved>(runPath(ruleId), "POST", { params, confirm_drop: confirmDrop }, { token });
  return env.data;
}
/** "Save this result" for a rule that is not saved yet (22 Nov 2026): the server runs the rule, then saves the rule under this name and the result together. */
export interface RuleSavedWithResult { saved: boolean; rule: MyScreen; run: { id: string; run_date: string; count: number; as_of: string | null }; limit: number; rule_limit: number }
export async function saveRuleWithResult(token: string, name: string, params: Record<string, unknown>): Promise<RuleSavedWithResult> {
  const env = await apiMutate<RuleSavedWithResult>("/my-screens/with-result", "POST", { name, params }, { token });
  return env.data;
}
export async function listRuleRuns(token: string, ruleId: string): Promise<{ runs: RuleRun[]; limit: number; count: number }> {
  const env = await apiGet<{ runs: RuleRun[]; limit: number; count: number }>(runPath(ruleId), { token });
  return env.data;
}
export async function getRuleRun(token: string, ruleId: string, runId: string) {
  const env = await apiGet<{ run: { id: string; run_date: string; count: number; as_of: string | null }; columns: string[][]; stocks: { symbol: string; company: string; values: string[] }[]; diff: { since: string; added: string[]; dropped: string[] } | null }>(runPath(ruleId, runId), { token });
  return env.data;
}
export async function getRunChanges(token: string, ruleId: string, runId: string): Promise<RunChanges | null> {
  const env = await apiGet<{ changes: RunChanges | null }>(`${runPath(ruleId, runId)}/changes`, { token });
  return env.data.changes;
}
export async function deleteRuleRun(token: string, ruleId: string, runId: string): Promise<void> {
  await apiMutate<{ deleted: boolean }>(runPath(ruleId, runId), "DELETE", undefined, { token });
}
/** The combined report of one result (paid plans and the Pro trial). `symbols` are the chosen stocks (up to 10). */
export const downloadRunReport = (ruleId: string, runId: string, kind: "pdf" | "csv", symbols: string[], token: string, onlyStock = false) =>
  apiGetBlob(`${runPath(ruleId, runId)}/report.${kind}${symbols.length ? `?symbols=${encodeURIComponent(symbols.join(","))}${onlyStock ? "&only=stock" : ""}` : ""}`, { token });

export async function getMyScreenSnapshot(token: string, id: string): Promise<MyScreenSnapshot | null> {
  const env = await apiGet<{ snapshot: MyScreenSnapshot | null }>(`/my-screens/${encodeURIComponent(id)}/snapshot`, { token });
  return env.data.snapshot;
}

export async function renameMyScreen(token: string, id: string, name: string): Promise<void> {
  await apiMutate<{ id: string; name: string }>(`/my-screens/${encodeURIComponent(id)}`, "PATCH", { name }, { token });
}

export async function deleteMyScreen(token: string, id: string): Promise<void> {
  await apiMutate<{ deleted: boolean }>(`/my-screens/${encodeURIComponent(id)}`, "DELETE", undefined, { token });
}

export async function viewMyScreen(token: string, id: string, symbols: string[]): Promise<MyScreenView> {
  const env = await apiMutate<MyScreenView>(`/my-screens/${encodeURIComponent(id)}/view`, "POST", { symbols }, { token });
  return env.data;
}

export async function deleteSharedScreen(token: string, slug: string): Promise<void> {
  await apiMutate<{ ok: boolean }>(`/shared-screens/${encodeURIComponent(slug)}`, "DELETE", undefined, { token });
}

// ---------- human-review queue (/admin/review-queue, 2026-09-03) —
// admin-only, gated server-side by core/admin_auth.py::require_admin on every
// request. The hidden route is not the boundary; that dependency is. ----------

export async function listReviewQueue(
  token: string,
  state: string = "pending",
  task?: string,
): Promise<ReviewQueueList> {
  const params = new URLSearchParams({ state });
  if (task) params.set("task", task);
  const env = await apiGet<ReviewQueueList>(`/admin/review-queue?${params.toString()}`, { token });
  return env.data;
}

export async function getReviewQueueRow(token: string, id: string): Promise<ReviewQueueDetail> {
  const env = await apiGet<ReviewQueueDetail>(`/admin/review-queue/${encodeURIComponent(id)}`, { token });
  return env.data;
}

/** Omit `editedOutput` to publish Qwen's output unchanged; pass it to publish
 *  the reviewer's edited version instead. One route, because it is one
 *  decision — see routers/admin_review.py::approve. */
export async function approveReviewRow(
  token: string,
  id: string,
  editedOutput?: Record<string, unknown>,
): Promise<{ id: string; state: string; edited: boolean; fields_written: string[] }> {
  const env = await apiMutate<{ id: string; state: string; edited: boolean; fields_written: string[] }>(
    `/admin/review-queue/${encodeURIComponent(id)}/approve`,
    "POST",
    editedOutput ? { edited_output: editedOutput } : {},
    { token },
  );
  return env.data;
}

/** `retry: true` queues it for the next batch (it does NOT launch a GPU run —
 *  those are gated to a live human action). `retry: false` discards it
 *  terminally and requires a note. Neither touches the source document. */
export async function rejectReviewRow(
  token: string,
  id: string,
  retry: boolean,
  note: string,
): Promise<{ id: string; state: string; note: string }> {
  const env = await apiMutate<{ id: string; state: string; note: string }>(
    `/admin/review-queue/${encodeURIComponent(id)}/reject`,
    "POST",
    { retry, note },
    { token },
  );
  return env.data;
}

// ---------- admin: daily brief social export (2026-09-12 task) ----------

/** Admin-gated (core/admin_auth.py::require_admin server-side) — returns
 * null (not a 404) when no daily_brief has been generated for today yet,
 * same "data: null on a real 200" shape GET /brief/latest uses for other
 * absent-doc cases elsewhere in this app. */
export async function getDailyBriefExport(token: string): Promise<DailyBrief | null> {
  const env = await apiGet<DailyBrief | null>("/admin/daily-brief-export", { token });
  return env.data;
}

// ---------- public Morning Brief channels (2026-09-12 task) ----------
//
// PUBLIC distribution — separate from the personalized alert delivery
// channels. Both calls require a token (they read/write the CALLER's own
// discovery preferences); neither is tier-gated.

export async function getPublicChannels(token: string): Promise<PublicChannelsResponse> {
  const env = await apiGet<PublicChannelsResponse>("/public-channels", { token });
  return env.data;
}

export async function updateAskContext(
  token: string,
  body: { conversation_id: string; action: "set" | "clear"; symbol?: string | null },
): Promise<{ conversation_id: string; chat_context: import("./types").AskChatContext | null; pending_query?: { question: string } | null }> {
  const env = await apiMutate<{ conversation_id: string; chat_context: import("./types").AskChatContext | null; pending_query?: { question: string } | null }>("/ask/context", "POST", body, { token });
  return env.data;
}

/** Records the user's EXPLICIT discovery state:
 *  "seen"               — today's notification was displayed (max once/day).
 *  "already_subscribed" — permanent suppression; the user's own statement,
 *                         never a fabricated external subscribed=true.
 *  "dismissed"          — permanent suppression ("Don't show again"). */
export async function postChannelDiscovery(
  token: string,
  action: ChannelDiscoveryAction,
): Promise<ChannelDiscoveryState> {
  const env = await apiMutate<{ discovery: ChannelDiscoveryState }>(
    "/public-channels/discovery",
    "POST",
    { action },
    { token },
  );
  return env.data.discovery;
}


// ---------- feedback ("What were you looking for?") ----------

export async function submitFeedback(body: { text: string; page: "stock" | "no_result" | "pricing"; path?: string; email?: string }, token?: string | null) {
  await apiMutate<{ received: boolean }>("/feedback", "POST", body, token ? { token } : undefined);
}

// ---------- funnel, visitor Ask AI, trial exit question (26 Nov 2026) ----------

/** One funnel step from the browser (POST /events). Anonymous on purpose: the visitor id travels in X-Visitor-Id, never a token or a name. */
export async function sendFunnelEvent(body: Record<string, unknown>): Promise<void> {
  // @auth-ok: a visitor is not signed in; the event carries no personal data
  await apiMutate("/events", "POST", body, { keepalive: true }); // keepalive: a tap on a link that opens the next page must not cancel the event
}

/** The one free Ask AI question a day for a visitor who is not signed in (POST /ask/anon). */
export async function askAnonymous(symbol: string, question: string): Promise<{ answer: string; refused: boolean }> {
  // @auth-ok: this endpoint exists for visitors who are not signed in
  const env = await apiMutate<{ answer: string; refused: boolean }>("/ask/anon", "POST", { symbol, question });
  return env.data;
}

export async function getExitSurvey(token: string): Promise<{ due: boolean; choices: { key: string; label: string }[] }> {
  const env = await apiGet<{ due: boolean; choices: { key: string; label: string }[] }>("/me/exit-survey", { token });
  return env.data;
}

export async function answerExitSurvey(token: string, body: { answer: string; text?: string | null; source?: string }): Promise<void> {
  await apiMutate("/me/exit-survey", "POST", body, { token });
}
