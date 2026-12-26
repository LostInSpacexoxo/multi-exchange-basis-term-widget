#!/usr/bin/env node
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import {
  createProxyHandler,
  fetchSnapshot,
  parseAsset,
  parseVenues,
  type Snapshot,
  venues,
} from "./index.js";

const help = `multi-exchange-basis-term-widget 0.1.0

  snapshot [--asset BTC|ETH] [--venues binance,okx] [--format table|json|ndjson]
  watch    [--asset BTC|ETH] [--venues binance,okx] [--interval 10] [--count N]
  serve    [--port 8787]
  embed    [--origin http://127.0.0.1:8787] [--asset BTC|ETH] [--theme dark|light]

Watch emits one NDJSON snapshot per interval (minimum 5 seconds).
Public data only. Venues: ${venues.join(", ")}`;

function integer(value: string, min: number, max: number) {
  const n = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n < min || n > max) throw new Error();
  return n;
}
function table(data: Snapshot) {
  console.log(data.asset, new Date(data.asOf).toISOString());
  const rows = [
    [
      "VENUE",
      "CCY",
      "SPOT",
      "CONTRACT",
      "MARK/LAST",
      "BASIS bp",
      "CARRY %/yr",
      "REGIME",
      "EXPIRY UTC",
    ],
  ];
  for (const { venue, spot, currency, perp, dated, datedUnavailable } of data.curves) {
    for (const leg of [{ ...perp, symbol: "PERP", price: perp.mark, expiry: 0 }, ...dated]) {
      rows.push([
        venue,
        leg.currency === currency ? currency : `${currency}/${leg.currency}`,
        spot.toString(),
        leg.symbol,
        leg.price.toString(),
        leg.basisBps.toFixed(2),
        leg.carryPct.toFixed(2),
        leg.regime,
        leg.expiry ? new Date(leg.expiry).toISOString() : "–",
      ]);
    }
    if (datedUnavailable) console.error(venue, "dated feed incomplete");
  }
  const widths = rows[0]?.map((_, i) => Math.max(...rows.map((row) => row[i]?.length ?? 0)));
  for (const row of rows)
    console.log(
      row
        .map((s, i) => s.padEnd(widths?.[i] ?? 0))
        .join("  ")
        .trimEnd(),
    );
  const best = data.ranking[0];
  if (best)
    console.log(
      "Highest annualized carry",
      best.venue,
      best.symbol,
      `${best.carryPct.toFixed(2)}%`,
    );
  if (data.errors.length) console.error("Unavailable", data.errors.join(", "));
}
async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  if (!cmd || ["help", "--help", "-h"].includes(cmd) || args.includes("--help"))
    return console.log(help);
  const flags: Record<string, string[]> = {
    snapshot: ["asset", "venues", "format"],
    watch: ["asset", "venues", "interval", "count"],
    serve: ["port"],
    embed: ["origin", "asset", "theme"],
  };
  if (!Object.hasOwn(flags, cmd)) throw new Error();
  const options = Object.fromEntries(
    (flags[cmd] ?? []).map((name) => [name, { type: "string" as const }]),
  );
  const { values } = parseArgs({ args, options });
  const asset = parseAsset(values.asset ?? "BTC");
  if (cmd === "serve") {
    const port = integer(values.port ?? "8787", 0, 65535);
    const server = createServer(createProxyHandler());
    server.listen(port, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (address && typeof address !== "string")
      console.log(`Basis monitor at http://127.0.0.1:${address.port}/`);
    return;
  }
  if (cmd === "embed") {
    const origin = values.origin ?? "http://127.0.0.1:8787";
    const theme = values.theme ?? "dark";
    if (!/^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(origin) || !["dark", "light"].includes(theme))
      throw new Error();
    const url = new URL(origin).origin;
    console.log(`<script src="${url}/widget.js" crossorigin="anonymous" referrerpolicy="no-referrer"></script>
<basis-term asset="${asset}" theme="${theme}"></basis-term>

<iframe title="Basis monitor" width="100%" height="980" referrerpolicy="no-referrer" src="${url}/iframe?asset=${asset}&amp;theme=${theme}"></iframe>`);
    return;
  }
  const names = values.venues === undefined ? venues : parseVenues(values.venues);
  const format = values.format ?? (cmd === "watch" ? "ndjson" : "table");
  if (!["table", "json", "ndjson"].includes(format)) throw new Error();
  const count =
    cmd === "snapshot"
      ? 1
      : values.count === undefined
        ? Infinity
        : integer(values.count, 1, Number.MAX_SAFE_INTEGER);
  const interval = integer(values.interval ?? "10", 5, 86400);
  for (let i = 0; i < count; i++) {
    if (i) await delay(interval * 1000);
    const data = await fetchSnapshot(asset, names);
    if (format === "table") table(data);
    else if (!process.stdout.write(`${JSON.stringify(data, null, format === "json" ? 2 : 0)}\n`))
      await once(process.stdout, "drain");
    if (!data.curves.length && cmd === "snapshot") process.exitCode = 1;
  }
}
main().catch(() => {
  console.error("Invalid command, options or unavailable port. See --help.");
  process.exitCode = 1;
});
