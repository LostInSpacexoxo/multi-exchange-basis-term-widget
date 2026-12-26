export const venues = [
  "gateio",
  "kucoin",
  "coinbase",
  "hyperliquid",
  "kraken",
  "htx",
  "binance",
  "bybit",
  "okx",
  "bitget",
] as const;
export type Venue = (typeof venues)[number];
export type Asset = "BTC" | "ETH";
export type Currency = "USD" | "USDT" | "USDC";
export interface Future {
  symbol: string;
  price: number;
  currency: Currency;
  /** UTC Unix milliseconds */
  expiry: number;
}
export interface Quote {
  venue: Venue;
  asset: Asset;
  currency: Currency;
  spot: number;
  perp: {
    currency: Currency;
    mark: number;
    index: number;
    /** Signed fraction per funding interval */
    fundingRate: number;
    intervalHours: number;
  };
  dated: Future[];
  datedUnavailable?: boolean;
}

const yearHours = 365 * 24;
function finite(n: number) {
  if (!Number.isFinite(n)) throw new RangeError("Expected a finite number");
  return n;
}
export function positive(n: number) {
  if (finite(n) <= 0) throw new RangeError("Expected a positive number");
  return n;
}
export function basisBps(spot: number, price: number) {
  return finite(((positive(price) - positive(spot)) / spot) * 10000);
}
export function annualizedFunding(rate: number, intervalHours: number) {
  return finite(((finite(rate) * yearHours) / positive(intervalHours)) * 100);
}
export function annualizedRoll(spot: number, price: number, expiry: number, asOf = Date.now()) {
  return finite(
    ((basisBps(spot, price) / 100) * yearHours * 3600000) / positive(finite(expiry) - finite(asOf)),
  );
}
function metrics(spot: number, price: number, carryPct: number) {
  const basis = basisBps(spot, price);
  const regime = basis > 0 ? "contango" : basis < 0 ? "backwardation" : "flat";
  return { basisBps: basis, regime, carryPct } as const;
}
export function computeCurve(quote: Quote, asOf = Date.now()) {
  finite(asOf);
  const { perp, spot } = quote;
  positive(perp.index);
  return {
    ...quote,
    perp: {
      ...perp,
      ...metrics(spot, perp.mark, annualizedFunding(perp.fundingRate, perp.intervalHours)),
    },
    dated: quote.dated
      .filter((f) => finite(f.expiry) > asOf)
      .sort((a, b) => a.expiry - b.expiry)
      .map((f) => ({
        ...f,
        ...metrics(spot, f.price, annualizedRoll(spot, f.price, f.expiry, asOf)),
      })),
  };
}
export type Curve = ReturnType<typeof computeCurve>;
export function rankCarry(curves: readonly Curve[]) {
  return curves
    .flatMap(({ venue, perp, dated }) => [
      { venue, symbol: "PERP", carryPct: perp.carryPct },
      ...dated.map(({ symbol, carryPct }) => ({ venue, symbol, carryPct })),
    ])
    .sort((a, b) => b.carryPct - a.carryPct);
}
