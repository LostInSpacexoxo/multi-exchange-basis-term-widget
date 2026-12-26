import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { name } = require("../package.json");
const temp = mkdtempSync(join(tmpdir(), "basis-pack-"));
const run = (file, args, cwd = temp) => execFileSync(file, args, { cwd, encoding: "utf8" });
const forbidden = [
  /[/\\](?:workspace|home|Users|root|tmp|private|var[/\\]folders|mnt|opt[/\\]builds)\b/i,
  /(?:file:\/\/|[a-z]:\\|~\/|\.npmrc\b|\.env(?:\.|$))/im,
  /-----BEGIN [\w ]*PRIVATE KEY-----|\b(?:gh[pousr]_|github_pat_|npm_|sk[-_](?:live_)?|AKIA|ASIA)[\w-]{14,}/,
  /(?:api[_-]?(?:secret|key)|access[_-]?token|password|passphrase|secret|private[_-]?key|authorization|_authToken|token)["']?\s*[:=]\s*["']?[^\s'"]+/i,
  /\bBearer\s+[\w.-]{10,}|https?:\/\/[^/\s]+:[^/\s]+@/i,
];
try {
  run("npm", ["pack", "--pack-destination", temp, "--quiet"], process.cwd());
  const tarball = readdirSync(temp).find((f) => f.endsWith(".tgz"));
  assert.ok(tarball);
  run("tar", ["-xzf", tarball]);
  const files = readdirSync(join(temp, "package"), { recursive: true, withFileTypes: true });
  let scanned = 0;
  for (const file of files) {
    if (file.isDirectory()) continue;
    assert.ok(file.isFile());
    const path = join(file.parentPath, file.name);
    const content = readFileSync(path, "utf8");
    const relative = path.slice(temp.length);
    assert.ok(
      !forbidden.some((re) => re.test(relative) || re.test(content)),
      `Privacy scan failed for ${relative}`,
    );
    scanned++;
  }
  console.log(`Scanned ${scanned} packed files`);
  writeFileSync(
    join(temp, "package.json"),
    JSON.stringify({ name: "basis-consumer", private: true, type: "module" }),
  );
  run("npm", [
    "install",
    "--no-audit",
    "--no-fund",
    "--ignore-scripts",
    "--prefer-offline",
    join(temp, tarball),
    ...["typescript", "@types/node"].map(
      (dep) => `${dep}@${require(`${dep}/package.json`).version}`,
    ),
  ]);
  const help = run(join(temp, "node_modules", ".bin", name), ["--help"]);
  for (const cmd of ["snapshot", "watch", "serve", "embed"]) assert.ok(help.includes(cmd));
  const code = `import { fetchQuote, fetchSnapshot, computeCurve, basisBps, rankCarry, annualizedFunding, annualizedRoll, createProxyHandler } from "${name}";
import { createServer } from "node:http";
createServer(createProxyHandler());
if (basisBps(100,101)!==100) throw Error();
async function consume(){
  const quote=await fetchQuote("binance","BTC");
  const curve=computeCurve(quote);
  const {curves}=await fetchSnapshot("ETH");
  return rankCarry([...curves,curve]);
}
annualizedFunding(0.0001,8);
annualizedRoll(100,101,3600000,0);`;
  writeFileSync(join(temp, "consumer.mts"), code);
  run("node", ["--input-type=module", "-e", code]);
  run("node", [
    "node_modules/typescript/bin/tsc",
    "--strict",
    "--noEmit",
    "--module",
    "NodeNext",
    "--target",
    "ES2022",
    "consumer.mts",
  ]);
  console.log("Installed CLI, ESM imports, widget assets and strict consumer types passed");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
