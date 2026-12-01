"use client";

import { useState } from "react";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthContext";
import { createBillingOrder, verifyBilling } from "@/lib/api/mutations";
import { ApiError } from "@/lib/api/client";
import { openRazorpayCheckout } from "@/lib/razorpay";
import { formatShortDate } from "@/lib/format";
import type { BillingPlan } from "@/lib/api/types";
import Link from "next/link";
import { LegalLinks } from "@/components/layout/LegalLinks";
import { useTrialDays } from "@/lib/trial";
import { track } from "@/lib/analytics";
import { PLAN_LABEL, orderRefusalMessage } from "@/lib/billing-state";

const RAZORPAY_KEY = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;

// The plan labels live in @/lib/billing-state (retired plan ids are kept there so an old subscription still gets a readable label).
export { PLAN_LABEL };

/**
 * Task 20 — extended for Checkout's state-dependent plan cards: a plan can
 * render as purchasable (mode="new"), the user's already-active plan
 * (mode="current", disabled), or a monthly->annual SCHEDULED upgrade
 * (mode="upgrade" — payment captures now, activation deferred, no
 * proration math anywhere in this component; the actual scheduling logic
 * lives server-side in verify_billing).
 */
export function PlanCard({
  plan,
  highlighted,
  badge,
  savingsNote,
  features,
  mode = "new",
  disabled,
  disabledReason,
  promoCode,
  promoPreview,
  notice,
  buttonLabel,
  onPurchased,
  onCheckoutClosed,
}: {
  plan: BillingPlan;
  highlighted?: boolean;
  /** "Most Popular" / "Best Value" — only meaningful alongside `highlighted`. */
  badge?: string;
  /** e.g. "Save ~16% vs paying monthly" — rendered under the price. */
  savingsNote?: string;
  features: string[];
  mode?: "new" | "current" | "upgrade";
  disabled?: boolean;
  disabledReason?: string;
  promoCode?: string;
  /**
   * Live preview from the promo validation response, computed by the
   * caller PER PLAN (validated against THIS card's own plan id — never a
   * different plan's result reused across cards, the root cause of a live
   * bug where Founding Annual showed a false 100%-off/₹0 preview for a
   * code that only ever applied to Pro; see CheckoutView.tsx).
   * `applicable: false` renders an honest "doesn't apply to this plan"
   * notice instead of a number the user won't actually be charged.
   */
  promoPreview?: { applicable: true; discountLabel: string; finalAmountRupees: number } | { applicable: false; message: string } | null;
  /** Shown INSTEAD of the Subscribe/Pay button while a paid plan is running (see lib/billing-state.ts). */
  notice?: string | null;
  /** Replaces "Subscribe", for example "Renew" in the last days of the running plan. */
  buttonLabel?: string;
  onPurchased?: () => void;
  /** Called when the checkout window is closed without paying. */
  onCheckoutClosed?: () => void;
}) {
  const { user, getToken } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const trialDays = useTrialDays();
  // Subscribe is offered once the account has accepted the Terms and Privacy Policy; before that the button is the free trial (11 Nov 2026).
  const canSubscribe = !!user && user.terms_accepted === true;

  async function subscribe() {
    track("subscribe_click", { plan: plan.plan });
    if (!RAZORPAY_KEY) {
      setError("Payments are not configured.");
      return;
    }
    if (!user) {
      track("trial_cta_click", { page: "pricing" }); // a logged-out visitor who taps a plan is on the way to sign-up
      router.push("/login");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const token = await getToken();
      if (!token) {
        router.push("/login");
        return;
      }
      const order = await createBillingOrder(token, plan.plan, promoCode);

      if (order.free_checkout) {
        // 100%-off promo bypass — the backend already activated the
        // subscription synchronously; there's no Razorpay order to open.
        if (order.scheduled && order.effective_date) {
          setScheduledFor(order.effective_date);
        }
        onPurchased?.();
        return;
      }
      if (!order.order_id || !order.currency) {
        setError("Could not start checkout.");
        return;
      }

      openRazorpayCheckout({
        key: order.razorpay_key_id ?? RAZORPAY_KEY ?? "",
        amount: order.amount_paise,
        currency: order.currency,
        order_id: order.order_id,
        name: "RedixFi",
        description: PLAN_LABEL[plan.plan] ?? plan.plan,
        theme: { color: "#2f5ce0" },
        modal: { ondismiss: () => onCheckoutClosed?.() },
        handler: async (resp) => {
          const token2 = await getToken();
          if (!token2) return;
          const result = await verifyBilling(token2, {
            razorpay_order_id: resp.razorpay_order_id,
            razorpay_payment_id: resp.razorpay_payment_id,
            razorpay_signature: resp.razorpay_signature,
          });
          if (result.scheduled && result.effective_date) {
            setScheduledFor(result.effective_date);
          }
          onPurchased?.();
        },
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 503) {
        setError("Checkout isn't live in this environment yet (payment gateway not configured). This will work once it is.");
      } else if (e instanceof ApiError && e.status === 501) {
        setError(e.message);
      } else if (orderRefusalMessage(e)) {
        // The API refused a new order (a plan is already running, or the same plan was just paid for): show its own wording and refresh the page state.
        setError(orderRefusalMessage(e));
        onPurchased?.();
      } else {
        setError(e instanceof Error ? e.message : "Could not start checkout.");
      }
    } finally {
      setBusy(false);
    }
  }

  const isCurrent = mode === "current";
  const isUpgrade = mode === "upgrade";

  return (
    <div
      className={`relative rounded-xl border p-5 ${highlighted ? "border-transparent" : "border-border"}`}
      style={
        // --accent IS the design system's gold CTA color already (see
        // globals.css's own header comment: "Gold... used for chrome/
        // CTAs/active states"), so the highlighted card's gradient border
        // reuses it directly rather than introducing a second gold-ish
        // tone.
        highlighted
          ? {
              border: "1.5px solid var(--accent)",
            }
          : undefined
      }
    >
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      {highlighted && badge && (
        <span
          className="absolute -top-3 left-5 rounded-full px-2.5 py-0.5 text-[12px] font-bold uppercase tracking-wide text-accent-foreground"
          style={{ background: "var(--accent)" }}
        >
          {badge}
        </span>
      )}
      <h3 className="text-sm font-semibold uppercase tracking-wide text-foreground-muted">{PLAN_LABEL[plan.plan] ?? plan.plan}</h3>
      <p className="mt-1 text-3xl font-bold tracking-tight">
        ₹{plan.amount_rupees.toLocaleString("en-IN")}
        <span className="text-sm font-normal text-foreground-muted">/{plan.period_days >= 300 ? "yr" : "mo"}</span>
      </p>
      {plan.period_days >= 300 && (
        <p className="mt-0.5 text-[15px] font-bold" data-testid="per-month-note">≈ ₹{Math.round(plan.amount_rupees / 12).toLocaleString("en-IN")}/month, billed yearly</p>
      )}
      {savingsNote && <p className="mt-0.5 text-xs font-medium text-up">{savingsNote}</p>}

      <ul className="mt-4 space-y-1.5 text-sm">
        {features.map((f) => (
          <li key={f} className="flex gap-2">
            <span aria-hidden>✓</span>
            {f}
          </li>
        ))}
      </ul>

      {isUpgrade && !scheduledFor && (
        <p className="mt-3 text-xs text-foreground-faint">
          Payment captures now; the annual period starts when your current monthly cycle ends — no proration, your
          monthly plan runs unchanged until then.
        </p>
      )}

      {promoPreview && !isCurrent && promoPreview.applicable && (
        <p className="animate-pop-in mt-3 rounded-lg bg-up-bg px-3 py-2 text-xs font-medium text-up">
          {promoPreview.discountLabel} — final ₹{promoPreview.finalAmountRupees.toLocaleString("en-IN")}
        </p>
      )}
      {promoPreview && !isCurrent && !promoPreview.applicable && (
        <p className="mt-3 rounded-lg bg-hover px-3 py-2 text-xs font-medium text-foreground-muted">{promoPreview.message}</p>
      )}

      {scheduledFor ? (
        <p className="mt-5 rounded-lg bg-up-bg px-3 py-2 text-sm text-up">Scheduled — annual starts {formatShortDate(scheduledFor)} ✓</p>
      ) : notice ? (
        <p className="mt-5 rounded-lg border border-border bg-hover px-3 py-2.5 text-sm text-foreground-muted" data-testid="plan-notice">
          {notice}
        </p>
      ) : isCurrent ? (
        <button disabled className="mt-5 w-full cursor-default rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-foreground-muted">
          Current plan
        </button>
      ) : !canSubscribe ? (
        <Link
          href={user ? "/pricing" : "/login?mode=signup&next=%2Fpricing"}
          onClick={() => track("trial_cta_click", { page: "pricing" })}
          className="mt-5 block w-full rounded-lg bg-accent px-4 py-2.5 text-center text-sm font-semibold text-accent-foreground"
        >
          Start {trialDays}-day free Pro trial
        </Link>
      ) : (
        <button
          onClick={subscribe}
          disabled={busy || disabled}
          title={disabled ? disabledReason : undefined}
          className="mt-5 w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-accent-foreground disabled:opacity-60"
          style={{ background: "var(--accent)" }}
        >
          {busy ? "Starting checkout…" : (buttonLabel ?? (isUpgrade ? "Upgrade to annual" : "Subscribe"))}
        </button>
      )}
      <p className="mt-2 text-center text-[12px] text-foreground-faint">
        <LegalLinks />
      </p>
      {disabled && disabledReason && !isCurrent && <p className="mt-2 text-xs text-foreground-faint">{disabledReason}</p>}
      {error && <p className="mt-2 text-xs text-down">{error}</p>}
    </div>
  );
}
