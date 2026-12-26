import "./offline.js";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import test from "node:test";
import { promisify } from "node:util";
import { fixtures } from "./fixtures.js";

const run = (...args) =>
  promisify(execFile)(process.execPath, ["--import", "./test/offline.js", "dist/cli.js", ...args], {
    timeout: 10000,
  });
test("CLI prints parseable snapshots, a table and bounded watch output", async (t) => {
  await fixtures(t);
  for (const args of [
    ["snapshot", "--format", "json"],
    ["snapshot", "--format", "ndjson"],
    ["watch", "--count", "1"],
  ]) {
    const { stdout } = await run(...args, "--venues", "binance");
    assert.equal(JSON.parse(stdout).curves[0].perp.mark, 101);
    if (!args.includes("json")) assert.equal(stdout.trim().split("\n").length, 1);
  }
  assert.match((await run("snapshot", "--venues", "binance")).stdout, /PERP\s+101\s+100.00/);
});
test("embed snippets and rejected inputs", async () => {
  const { stdout } = await run("embed", "--asset", "ETH", "--theme", "light");
  assert.match(stdout, /<script src="http:\/\/127.0.0.1:8787\/widget.js"/);
  assert.match(stdout, /<iframe .*asset=ETH&amp;theme=light/);
  for (const args of [
    ["embed", "--origin", "https://invalid.test/path"],
    ["watch", "--interval", "0"],
    ["snapshot", "--asset", "fake"],
    ["serve", "--port", "65536"],
  ])
    await assert.rejects(run(...args));
});
test("serve binds loopback and serves SDK data on an automatically assigned port", async (t) => {
  await fixtures(t);
  const child = execFile(
    process.execPath,
    ["--import", "./test/offline.js", "dist/cli.js", "serve", "--port", "0"],
    { timeout: 10000 },
  );
  t.after(() => child.kill());
  const line = await new Promise((resolve, reject) => {
    child.stdout.once("data", resolve);
    child.once("exit", () => reject(new Error("Server failed to start")));
  });
  const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(url);
  const res = await fetch(new URL("api/basis?venues=coinbase", url));
  const result = await res.json();
  assert.equal(result.curves[0].currency, "USD");
  assert.equal(result.curves[0].perp.currency, "USDC");
});
