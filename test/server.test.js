import "./offline.js";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { createProxyHandler } from "../dist/index.js";
import { fixtures } from "./fixtures.js";

async function start(t) {
  const server = createServer(createProxyHandler());
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return (path, options) => fetch(`http://127.0.0.1:${server.address().port}${path}`, options);
}
test("static widget, iframe, and strict public routes", async (t) => {
  const get = await start(t);
  for (const [path, match] of [
    ["/", /<basis-term/],
    ["/iframe?theme=light&asset=ETH", /asset="ETH" theme="light"/],
    ["/demo", /<iframe/],
    ["/widget.js", /customElements/],
  ]) {
    const res = await get(path);
    assert.equal(res.status, 200);
    assert.match(await res.text(), match);
  }
  for (const query of [
    "asset=all",
    "asset=BTC&asset=ETH",
    "venues=other",
    "venues=okx,okx",
    "stream=3",
    "apiKey=",
  ]) {
    assert.equal((await get(`/api/basis?${query}`)).status, 400);
  }
  for (const header of ["Authorization", "X-API-Key", "Cookie"])
    assert.equal((await get("/api/basis", { headers: { [header]: "" } })).status, 400);
  assert.equal((await get("/api/basis", { method: "POST" })).status, 405);
  assert.equal((await get("/iframe?theme=bad")).status, 400);
  assert.equal((await get("/private")).status, 404);
  assert.equal((await get("/api/basis", { method: "OPTIONS" })).status, 204);
});
test("JSON and SSE share in-flight work, filter rankings and limit requests", async (t) => {
  const { requests } = await fixtures(t);
  const get = await start(t);
  const [a, b] = await Promise.all([get("/api/basis"), get("/api/basis?venues=okx")]);
  assert.equal(a.headers.get("access-control-allow-origin"), "*");
  const full = await a.json();
  assert.equal(full.curves.length, 10);
  const subset = await b.json();
  assert.equal(subset.curves.length, 1);
  assert.ok(subset.ranking.every((r) => r.venue === "okx"));
  const stream = await get("/api/basis", { headers: { accept: "text/event-stream" } });
  assert.match(stream.headers.get("content-type"), /event-stream/);
  const reader = stream.body.getReader();
  const chunk = await reader.read();
  assert.deepEqual(JSON.parse(new TextDecoder().decode(chunk.value).slice(6)), full);
  await reader.cancel();
  for (let i = 3; i < 60; i++) await (await get("/api/basis")).text();
  assert.equal((await get("/api/basis")).status, 429);
  assert.equal(requests.filter((u) => u.pathname === "/fapi/v1/premiumIndex").length, 1);
});
