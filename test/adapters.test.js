import "./offline.js";
import assert from "node:assert/strict";
import test from "node:test";
import { fetchQuote, fetchSnapshot, venues } from "../dist/index.js";
import { fixtures } from "./fixtures.js";

test("all ten SDK clients normalize loopback responses", async (t) => {
  const { requests } = await fixtures(t);
  const { curves, errors } = await fetchSnapshot();
  assert.deepEqual(errors, []);
  assert.equal(curves.length, 10);
  for (const name of venues) {
    const c = curves.find((c) => c.venue === name);
    assert.equal(c.spot, 100, name);
    assert.equal(c.perp.index, 100, name);
    assert.equal(c.perp.basisBps, 100, name);
    assert.equal(c.perp.fundingRate, 0.0001, name);
    assert.equal(
      c.perp.intervalHours,
      name === "coinbase" ? 8 : ["hyperliquid", "kraken"].includes(name) ? 1 : 4,
      name,
    );
    if (name === "hyperliquid") assert.deepEqual(c.dated, []);
    else {
      assert.equal(c.dated[0]?.basisBps, 200, name);
      assert.equal(c.dated[0].expiry, Date.UTC(2099, 2, 27, 8));
    }
  }
  assert.ok(requests.every((url) => !url.searchParams.has("signature")));
});
test("isolates failed venues and optional contract listings", async (t) => {
  const { failures } = await fixtures(t);
  failures.add("/fapi/v1/exchangeInfo");
  failures.add("/api/v4/spot/tickers");
  const result = await fetchSnapshot("BTC", ["gateio", "binance"]);
  assert.deepEqual(result.errors, ["gateio"]);
  assert.equal(result.curves[0].datedUnavailable, true);
  assert.equal(result.curves[0].dated[0].currency, "USD");
  assert.equal(result.curves[0].dated[0].price, 103);
  failures.add("/dapi/v1/exchangeInfo");
  assert.deepEqual((await fetchQuote("binance")).dated, []);
  await assert.rejects(fetchQuote("unknown"));
});
