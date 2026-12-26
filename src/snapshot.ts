import { adapters } from "./adapters.js";
import {
  type Asset,
  type Curve,
  computeCurve,
  type Quote,
  rankCarry,
  type Venue,
  venues,
} from "./math.js";

export function parseAsset(value: string): Asset {
  const asset = value.toUpperCase();
  if (asset !== "BTC" && asset !== "ETH") throw new Error("Expected BTC or ETH");
  return asset;
}
export function parseVenues(value: string): Venue[] {
  const list = value.split(",");
  if (
    !list.every((v): v is Venue => venues.some((name) => name === v)) ||
    new Set(list).size !== list.length
  )
    throw new Error("Expected unique supported venues");
  return list;
}
export async function fetchQuote(venue: Venue, asset: Asset = "BTC"): Promise<Quote> {
  if (!venues.includes(venue)) throw new Error("Unknown venue");
  const base = parseAsset(asset);
  try {
    const data = await adapters[venue](base);
    return { venue, asset: base, ...data };
  } catch {
    throw new Error("Market data unavailable");
  }
}
export async function fetchSnapshot(asset: Asset = "BTC", selection: readonly Venue[] = venues) {
  const base = parseAsset(asset);
  const names = parseVenues(selection.join(","));
  const results = await Promise.allSettled(names.map((v) => fetchQuote(v, base)));
  const asOf = Date.now();
  const curves: Curve[] = [];
  const errors: Venue[] = [];
  results.forEach((result, i) => {
    const venue = names[i];
    if (result.status === "fulfilled") {
      try {
        curves.push(computeCurve(result.value, asOf));
        return;
      } catch {
        /* invalid market metrics */
      }
    }
    if (venue) errors.push(venue);
  });
  return { asset: base, asOf, curves, errors, ranking: rankCarry(curves) };
}
export type Snapshot = Awaited<ReturnType<typeof fetchSnapshot>>;
