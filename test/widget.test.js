import "./offline.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { fetchSnapshot } from "../dist/index.js";
import { fixtures } from "./fixtures.js";

test("browser mount, controls, missing venues, credential omission and teardown", async (t) => {
  const { failures } = await fixtures(t);
  failures.add("/api/v4/spot/tickers");
  const data = await fetchSnapshot("BTC", ["binance", "gateio", "okx"]);
  const { window } = new JSDOM("<div id='target'></div>", {
    runScripts: "outside-only",
    url: "http://127.0.0.1/",
  });
  t.after(() => window.close());
  window.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  window.AbortSignal = AbortSignal;
  window.AbortController = AbortController;
  const calls = [];
  window.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => data };
  };
  window.eval(readFileSync("public/widget.js", "utf8"));
  assert.throws(() => window.BasisTerm.mount("#target", { unknown: "" }));
  const el = window.BasisTerm.mount("#target", { venues: "binance,gateio,okx" });
  await setImmediate();
  const root = el.shadowRoot;
  assert.equal(calls[0].options.credentials, "omit");
  assert.equal(calls[0].options.referrerPolicy, "no-referrer");
  assert.equal(calls[0].url.pathname, "/api/basis");
  assert.equal(root.querySelectorAll("polyline").length, 2);
  assert.match(root.querySelector("tbody").textContent, /Venue unavailable/);
  assert.equal(root.querySelectorAll(".contango").length, 2);
  const [venue, mode] = root.querySelectorAll("select");
  venue.value = "okx";
  venue.onchange();
  assert.equal(root.querySelectorAll("polyline").length, 1);
  mode.value = "roll";
  mode.onchange();
  assert.equal(root.querySelectorAll(".bar").length, 2);
  root.querySelector(".theme").click();
  assert.equal(el.getAttribute("theme"), "light");
  root.querySelector(".switch button:last-child").click();
  assert.equal(calls[1].url.searchParams.get("asset"), "ETH");
  el.remove();
  assert.ok(calls.every(({ options }) => options.signal.aborted));
});
