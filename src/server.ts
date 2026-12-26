import { readFileSync } from "node:fs";
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import { type Asset, rankCarry, type Venue, venues } from "./math.js";
import { fetchSnapshot, parseAsset, parseVenues, type Snapshot } from "./snapshot.js";

const refreshMs = 10000;
function publicRequest(req: IncomingMessage) {
  return !Object.keys(req.headers).some((key) =>
    /authoriz|cookie|secret|signature|token|key|password|passphrase|transfer-encoding|content-length/i.test(
      key,
    ),
  );
}
function respond(res: ServerResponse, status: number, text: string, mime = "text/plain") {
  res.writeHead(status, { "Content-Type": `${mime}; charset=utf-8` });
  res.end(text);
}

function page(demo: boolean, asset: Asset, theme: string, selection: string) {
  const widget = demo
    ? `<iframe title="Basis monitor" src="/iframe?asset=${asset}&amp;theme=${theme}&amp;venues=${selection}"></iframe>`
    : `<basis-term asset="${asset}" theme="${theme}" venues="${selection}"></basis-term><script src="/widget.js"></script>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="referrer" content="no-referrer"><title>Basis monitor</title>
    <style>body{margin:0}iframe{display:block;border:0;width:100%;height:100vh}</style></head>
    <body>${widget}</body></html>`;
}

export function createProxyHandler(): RequestListener {
  const script = readFileSync(new URL("../public/widget.js", import.meta.url), "utf8");
  const cache = new Map<Asset, { expires: number; promise: Promise<Snapshot> }>();
  // Keep the cache key space independent of client permutations and join concurrent reads.
  function read(asset: Asset) {
    const cached = cache.get(asset);
    if (cached && cached.expires > Date.now()) return cached.promise;
    const entry = { expires: Infinity, promise: fetchSnapshot(asset) };
    cache.set(asset, entry);
    entry.promise.then(
      () => {
        entry.expires = Date.now() + refreshMs;
      },
      () => cache.delete(asset),
    );
    return entry.promise;
  }
  let reset = 0;
  let streams = 0;
  const counts = new Map<string, number>();
  function limited(ip: string) {
    if (Date.now() >= reset) {
      counts.clear();
      reset = Date.now() + 60000;
    }
    const count = counts.get(ip) ?? 0;
    if (count >= 60 || (!count && counts.size >= 1024)) return true;
    counts.set(ip, count + 1);
    return false;
  }
  return (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; frame-src 'self'; connect-src 'self'; base-uri 'none'",
    );
    if (req.method !== "GET" && req.method !== "OPTIONS") return respond(res, 405, "GET only");
    const bad = () => respond(res, 400, "Invalid request");
    if (
      !publicRequest(req) ||
      !req.url?.startsWith("/") ||
      req.url.startsWith("//") ||
      req.url.includes("\\") ||
      req.url.includes("#") ||
      req.url.length > 512
    )
      return bad();
    if (req.method === "OPTIONS") return respond(res, 204, "");

    const { pathname, searchParams: query } = new URL(req.url, "http://localhost");
    const api = pathname === "/api/basis";
    const allowed = api ? ["asset", "venues", "stream"] : ["asset", "venues", "theme"];
    for (const key of query.keys())
      if (!allowed.includes(key) || query.getAll(key).length !== 1) return bad();
    if (pathname === "/widget.js")
      return query.size ? bad() : respond(res, 200, script, "text/javascript");
    if (!api && !["/", "/iframe", "/iframe.html", "/demo"].includes(pathname))
      return respond(res, 404, "Not found");
    let asset: Asset;
    let selected: readonly Venue[];
    try {
      asset = parseAsset(query.get("asset") ?? "BTC");
      selected = query.has("venues") ? parseVenues(query.get("venues") ?? "") : venues;
    } catch {
      return bad();
    }
    if (!api) {
      const theme = query.get("theme") ?? "dark";
      if (!["light", "dark"].includes(theme)) return bad();
      return respond(
        res,
        200,
        page(pathname === "/demo", asset, theme, selected.join(",")),
        "text/html",
      );
    }
    const stream = query.get("stream");
    if (stream !== null && stream !== "1" && stream !== "0") return bad();
    const sse =
      stream === "1" || (stream === null && req.headers.accept?.includes("text/event-stream"));
    if (limited(req.socket.remoteAddress ?? "") || (sse && streams >= 32)) {
      res.setHeader("Retry-After", "60");
      return respond(res, 429, "Too many requests");
    }
    const selection = selected;
    let timer: NodeJS.Timeout;
    if (sse) {
      streams++;
      res.once("close", () => {
        clearTimeout(timer);
        streams--;
      });
      res.writeHead(200, { "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
      res.flushHeaders();
    }
    async function send() {
      try {
        const result = await read(asset);
        if (res.destroyed) return;
        const curves = result.curves.filter((c) => selection.includes(c.venue));
        const errors = result.errors.filter((v) => selection.includes(v));
        const body = JSON.stringify({ ...result, curves, errors, ranking: rankCarry(curves) });
        if (!sse) return respond(res, 200, body, "application/json");
        if (!res.write(`data: ${body}\n\n`)) return res.end();
        timer = setTimeout(send, refreshMs);
      } catch {
        if (!res.headersSent) respond(res, 503, "Unable to read markets");
        else res.end();
      }
    }
    void send();
  };
}
