// Stocks whose NSE trading symbol changed with the company's name (the ISIN stays the same).
// Old links, bookmarks and search results for the old symbol are sent to the new one with a
// permanent redirect. Add a line here whenever the universe renames a symbol.
//
//   old symbol  ->  new symbol   (effective on NSE)
export const RENAMED_SYMBOLS: Record<string, string> = {
  SILLYMONKS: "CRESTO",   // Silly Monks Entertainment -> Cresto Techno, 10 Sep 2026
  HEG: "HEGAM",           // HEG -> HEG Advanced Materials, 22 Sep 2026
  MANBRO: "KDGREEN",      // Manbro Industries -> KD Green Industries, 3 Sep 2026
  ICICIPRULI: "ICICILIFE", // ICICI Prudential Life Insurance -> ICICI Life Insurance, Oct 2026 (ISIN INE726G01019)
  ABCOTS: "ABCIND",       // A B Cotspin India -> ABC Industries India (ISIN INE08PH01015), NSE symbol change effective 2 Nov 2026
  NOVARTIND: "EVONILE",   // Novartis India -> Evonile Pharma (ISIN INE234A01025), NSE symbol change effective 4 Nov 2026
  SHUKRAPHAR: "SHUKRAMED", // Shukra Pharmaceuticals -> Shukra Med (ISIN INE551C01044), NSE symbol change effective 20 Nov 2026
  VIRAT: "BRAHMVIRAT",    // Virat Industries -> Brahm Virat (ISIN INE467D01017), NSE symbol change effective 19 Nov 2026
  "UMIYA-MRO": "MROTEK",  // Umiya Buildcon -> MRO-TEK Networks (ISIN INE398B01018), NSE symbol change effective 26 Nov 2026
  LAL: "MONTEIL",         // Lorenzini Apparels -> Monteil (ISIN INE740X01023), NSE symbol change effective 27 Nov 2026
  MAHSCOOTER: "BAJAJNIV", // Maharashtra Scooters -> Bajaj Nivesh (ISIN INE288A01013), NSE symbol change effective 8 Dec 2026
  ROML: "RAJCC",          // Raj Oil Mills -> Raj Consumer Care (ISIN INE294G01026), NSE symbol change effective 7 Dec 2026
  TAJGVK: "KRISHNAGVK",   // Taj GVK Hotels & Resorts -> Krishna GVK Luxury Hotels (ISIN INE586B01026), NSE symbol change effective 17 Dec 2026
};

const STOCK_PAGES = ["stocks", "signals", "research"] as const;

type Redirect = { source: string; destination: string; statusCode: 301 };

// Both letter cases are matched, and anything below the stock page (for example
// /stocks/HEG/concall-summary) follows to the same place under the new symbol.
export function renamedSymbolRedirects(renamed: Record<string, string> = RENAMED_SYMBOLS): Redirect[] {
  const out: Redirect[] = [];
  for (const [oldSymbol, newSymbol] of Object.entries(renamed)) {
    const either = `${oldSymbol}|${oldSymbol.toLowerCase()}`;
    for (const page of STOCK_PAGES) {
      out.push({ source: `/${page}/:old(${either})`, destination: `/${page}/${newSymbol}`, statusCode: 301 });
      out.push({ source: `/${page}/:old(${either})/:rest*`, destination: `/${page}/${newSymbol}/:rest*`, statusCode: 301 });
    }
  }
  return out;
}

// 1 Dec 2026: the old per-stock addresses that themselves redirect (/signals/, /research/, /track-record/, the Rewind and concall sub-pages, /rewind?symbol=)
// of a RENAMED symbol went old -> /stocks/<old> -> /stocks/<new> (two hops). These rules are listed BEFORE the general ones and go straight to the new page.
export function renamedLegacyRedirects(renamed: Record<string, string> = RENAMED_SYMBOLS): (Redirect & { has?: { type: "query"; key: string; value: string }[] })[] {
  const out: (Redirect & { has?: { type: "query"; key: string; value: string }[] })[] = [];
  for (const [oldSymbol, newSymbol] of Object.entries(renamed)) {
    const either = `${oldSymbol}|${oldSymbol.toLowerCase()}`;
    for (const page of ["signals", "research", "track-record"]) {
      out.push({ source: `/${page}/:old(${either})`, destination: `/stocks/${newSymbol}`, statusCode: 301 });
      out.push({ source: `/${page}/:old(${either})/:rest*`, destination: `/stocks/${newSymbol}`, statusCode: 301 });
    }
    out.push({ source: `/stocks/:old(${either})/rewind`, destination: `/stocks/${newSymbol}#rewind`, statusCode: 301 });
    out.push({ source: `/stocks/:old(${either})/concall-summary`, destination: `/stocks/${newSymbol}#concall`, statusCode: 301 });
    out.push({ source: "/rewind", destination: `/stocks/${newSymbol}#rewind`, statusCode: 301, has: [{ type: "query", key: "symbol", value: either }] });
  }
  return out;
}
