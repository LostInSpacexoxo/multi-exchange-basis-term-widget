import assert from "node:assert/strict";
import test from "node:test";
import {
  annualizedFunding,
  annualizedRoll,
  basisBps,
  computeCurve,
  rankCarry,
} from "../dist/index.js";

const hour = 3600000;
const now = Date.UTC(2026, 0, 1);
const quote = {
  venue: "binance",
  asset: "BTC",
  currency: "USDT",
  spot: 100,
  perp: { currency: "USDT", mark: 99, index: 100, fundingRate: -0.0001, intervalHours: 8 },
  dated: [
    { symbol: "next", price: 101, expiry: now + 365 * 24 * hour, currency: "USDT" },
    { symbol: "expired", price: 90, expiry: now, currency: "USDT" },
    { symbol: "front", price: 100, expiry: now + hour, currency: "USDT" },
  ],
};
function near(a, b) {
  assert.ok(Math.abs(a - b) < 1e-8, `${a} vs ${b}`);
}
test("signed bps and simple annualization use fractional hours", () => {
  near(basisBps(100, 99), -100);
  near(annualizedFunding(-0.0001, 8), -10.95);
  near(annualizedFunding(0.0001, 1), 87.6);
  near(annualizedRoll(100, 101, now + hour * 1.5, now), 5840);
  for (const bad of [0, -1, Number.NaN, Infinity]) {
    assert.throws(() => basisBps(bad, 100));
    assert.throws(() => annualizedFunding(1, bad));
    assert.throws(() => annualizedRoll(100, 101, now + bad, now));
  }
});
test("curve orders maturities, excludes expired and ranks signed carry across venues", () => {
  const a = computeCurve(quote, now);
  const b = computeCurve(
    { ...quote, venue: "bybit", perp: { ...quote.perp, fundingRate: 0.0001 }, dated: [] },
    now,
  );
  assert.deepEqual(
    a.dated.map((x) => x.regime),
    ["flat", "contango"],
  );
  assert.equal(a.perp.regime, "backwardation");
  assert.deepEqual(
    rankCarry([a, b]).map((x) => [x.venue, x.symbol]),
    [
      ["bybit", "PERP"],
      ["binance", "next"],
      ["binance", "front"],
      ["binance", "PERP"],
    ],
  );
  near(a.dated[1].carryPct, 1);
});
