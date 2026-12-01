import type { MetadataRoute } from "next";

const SITE_URL = "https://www.redixfi.com";

// /api/og serves share images; social crawlers that respect robots.txt need it.
// The more specific allow wins over the /api/* disallow.
// /signals/7-day-review is a public indexed page and must stay open under the /signals/ rule below.
const ALLOW = ["/", "/api/og", "/signals/7-day-review"];
const DISALLOW = [
  "/api/*",
  // sign-in and the signed-in account area (they carry noindex as well)
  "/login",
  "/account",
  "/admin",
  "/watchlist",
  "/full-check",
  "/theme-preview",
  "/me",
  // 1 Dec 2026: /signals/<symbol> and /research/<symbol> are NOT disallowed any more. They are permanent redirects to /stocks/<symbol>; a crawler that is
  // told not to fetch them can never see the redirect, so Search Console kept them as "blocked by robots.txt" and the old noindex copies never dropped out.
  // search-result addresses: a query string is never a page of its own
  "/*?q=",
  "/*&q=",
  "/*?search=",
  "/*&search=",
];
// No Crawl-delay line (1 Dec 2026): Google ignores it, and the crawl rate is held by Cloudflare caching and the nginx limits instead.

// AI crawlers (1 Dec 2026, owner decision): the search and user-initiated fetchers AND the model crawlers named below are allowed on public pages with the same
// private-area rules as everyone else. Their speed is held by an nginx limit on the origin, and cached pages cost the origin nothing.
const AI_ALLOWED_AGENTS = [
  "OAI-SearchBot", "ChatGPT-User", "GPTBot", "Claude-SearchBot", "Claude-User", "ClaudeBot", "anthropic-ai", "PerplexityBot", "Perplexity-User",
  "Google-Extended", "Applebot", "Applebot-Extended",
];
// Not named by the owner and not search engines: kept closed (aggressive or no search benefit).
const BLOCKED_AGENTS = ["CCBot", "Bytespider", "Amazonbot", "Meta-ExternalAgent"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ALLOW,
        disallow: DISALLOW,
      },
      {
        userAgent: AI_ALLOWED_AGENTS,
        allow: ALLOW,
        disallow: DISALLOW,
      },
      {
        userAgent: BLOCKED_AGENTS,
        disallow: "/",
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
