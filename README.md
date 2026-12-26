# multi-exchange-basis-term-widget

```sh
npm install multi-exchange-basis-term-widget
npx multi-exchange-basis-term-widget serve
```

Open [the monitor](http://127.0.0.1:8787/) or [the iframe demo](http://127.0.0.1:8787/demo).
Use Node.js 22.18+ and a current browser. The registry commands require a published version.
To install from GitHub, use

```sh
npm install github:LostInSpacexoxo/multi-exchange-basis-term-widget
```

Compare BTC or ETH spot, perpetual marks and dated futures on ten venues. The Node process reads public markets through the SDKs. The browser only needs the widget script and a running proxy. There is no account setup, order flow, credential configuration, telemetry or postinstall hook.

## CLI

```sh
npx multi-exchange-basis-term-widget snapshot
npx multi-exchange-basis-term-widget snapshot --asset ETH --format json --venues bybit,binance,okx
npx multi-exchange-basis-term-widget snapshot --format ndjson
npx multi-exchange-basis-term-widget watch --interval 15 --count 3
npx multi-exchange-basis-term-widget serve --port 8787
npx multi-exchange-basis-term-widget embed --asset BTC --theme dark
```

- `snapshot` defaults to the BTC table. JSON includes every active maturity found, failed venue IDs and the carry ranking. A total outage gives a nonzero exit.
- `watch` emits one complete NDJSON snapshot per poll. Omit `--count` to continue until interrupted. The default is 10 seconds, with a minimum of 5 seconds. CLI venue filters restrict SDK calls.
- `serve` binds to IPv4 loopback. Port 0 selects a free port. Run the other commands in another terminal.
- `embed` prints two snippets. Set `--origin` to the HTTP or HTTPS origin serving the widget, without a path. Loopback addresses refer to each viewer's own computer. For remote viewers use a trusted HTTPS origin and comply with browser mixed-content and local network restrictions.

## Example output

First lines of a keyless live snapshot on 26 December 2026:

```sh
npx multi-exchange-basis-term-widget snapshot --asset BTC --venues bybit,binance,okx
```

```text
BTC 2026-12-26T20:23:26.880Z
VENUE    CCY       SPOT      CONTRACT                 MARK/LAST       BASIS bp  CARRY %/yr  REGIME         EXPIRY UTC
bybit    USDT      49397     PERP                     49374.59        -4.54     0.55        backwardation  –
bybit    USDT      49397     BTCUSDT-01JAN27          49462.3         13.22     8.80        contango       2027-01-01T08:00:00.000Z
bybit    USDT      49397     BTCUSDT-08JAN27          49403.8         1.38      0.40        contango       2027-01-08T08:00:00.000Z
bybit    USDT      49397     BTCUSDT-15JAN27          49499.3         20.71     3.88        contango       2027-01-15T08:00:00.000Z
```

## Embed

Choose one method. The script registers a custom element using Shadow DOM. It reads from the origin of the script, refreshes every ten seconds and stops when removed.

```html
<script src="http://127.0.0.1:8787/widget.js" crossorigin="anonymous" referrerpolicy="no-referrer"></script>
<basis-term asset="BTC" venues="binance,bybit,kraken" theme="dark"></basis-term>
```

Or call the mount helper after loading the same script.

```html
<div id="carry"></div>
<script>
  const monitor = window.BasisTerm.mount("#carry", { asset: "ETH", theme: "light" });
  // Call monitor.remove() to stop polling and unmount.
</script>
```

The iframe needs no script on the host page.

```html
<iframe title="Basis monitor" width="100%" height="1040" referrerpolicy="no-referrer"
  src="http://127.0.0.1:8787/iframe?asset=BTC&amp;theme=dark"></iframe>
```

Use the chart selector to isolate a venue. The horizontal axis orders spot, perp and unique expiries as categories. Hover over points for individual carry values. The strip ranks annualized funding or the nearest dated roll on each venue. The table shows front contracts, with a dash where no expiry is available. The highest carry label considers **all** maturities. A retry status indicates the last displayed snapshot may be stale.

## HTTP API

```sh
curl 'http://127.0.0.1:8787/api/basis?asset=ETH&venues=gateio,kucoin'
curl -N -H 'Accept: text/event-stream' 'http://127.0.0.1:8787/api/basis?asset=BTC'
```

GET returns a snapshot as JSON. Use `stream=1` or the SSE accept header for repeated `data` events. Each contains the same shape. `stream=0` forces JSON. The handler shares in-flight reads and caches all ten venues by asset for ten seconds. The HTTP `venues` filter only changes the response. A handler allows 60 API requests per minute per socket IP and 32 concurrent streams in total. Over-limit requests return 429.

The proxy permits anonymous cross-origin reads. Keep it on a dedicated, cookieless origin. Never supply credentials. The widget omits credentials and referrers from API requests. The server rejects credential headers, unknown query parameters and bodies. Client input cannot set exchange URLs. HTTP status 200 may include partial or complete upstream outages. Inspect `errors`, `datedUnavailable` and `asOf` before using results. No synthetic quotes replace failed feeds.

## Typed ESM

```js
import { createServer } from "node:http";
import {
  fetchQuote, fetchSnapshot, computeCurve, rankCarry, createProxyHandler
} from "multi-exchange-basis-term-widget";

const quote = await fetchQuote("binance", "BTC");
const curve = computeCurve(quote, Date.now());
console.log(curve.perp.basisBps, rankCarry([curve]));

const { curves, ranking, errors } = await fetchSnapshot("ETH", ["okx", "kraken"]);
console.log(curves.length, ranking[0], errors);
createServer(createProxyHandler()).listen(8788, "127.0.0.1");
```

`fetchQuote` rejects for a missing or invalid spot, mark, index or funding input. `fetchSnapshot` isolates failures and computes all curves at the same local `asOf` time. Timestamps are UTC Unix milliseconds. `currency` is the spot quote unit. Each leg carries its own unit. TypeScript consumers should include Node types.

| Export | Calculation |
| --- | --- |
| `basisBps(spot, price)` | (price − spot) / spot × 10,000 |
| `annualizedFunding(rate, intervalHours)` | Signed fractional rate per interval × 8,760 / interval hours × 100 |
| `annualizedRoll(spot, price, expiry, asOf)` | (price − spot) / spot × 31,536,000,000 / (expiry − asOf) × 100 |

Carry is a simple ACT/365 percentage, from the long-spot, short-derivative perspective. A positive basis is labeled contango, a negative one backwardation and zero flat. Expired contracts are excluded. The ranking sorts signed percentages highest first. Annualizing a short remaining term can amplify small price differences dramatically.

**Interpretation limits.** Observations are asynchronous. Funding can change, last trades may be stale and marks are indicative. USD, USDT and USDC are compared at parity. Wrapped assets, inverse contracts, exchange-specific settlement, borrowing, fees, liquidity, slippage and basis risk can materially change realized results. This is a market data display with no execution or return guarantees.

## SDK coverage

This project uses the Siebly SDKs because they are easy to use: they provide consistent signing, reconnect handling, and TypeScript types. This widget uses their unsigned public REST methods. Availability varies by region and listing. The adapters use these market families.

| Venue ID | npm | GitHub | Market inputs |
| --- | --- | --- | --- |
| gateio | [gateio-api](https://www.npmjs.com/package/gateio-api) | [source](https://github.com/sieblyio/gateio-api) | USDT spot, perpetual and delivery contracts |
| kucoin | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [source](https://github.com/sieblyio/kucoin-api) | USDT spot and active contracts including XBT |
| coinbase | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [source](https://github.com/sieblyio/coinbase-api) | USD spot and expiring futures, Global USDC perpetual with projected eight-hour funding |
| hyperliquid | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [source](https://github.com/sieblyio/hyperliquid-api) | USDC spot mid or mark including UBTC/UETH, perp oracle and [hourly funding](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/funding), no dated leg |
| kraken | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [source](https://github.com/sieblyio/kraken-api) | USD spot, [relative hourly funding](https://support.kraken.com/in/articles/4844359082772-linear-multi-collateral-derivatives-contract-specifications) and fixed maturities |
| htx | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [source](https://github.com/sieblyio/htx-api) | USDT spot, latest one-minute linear mark close, index, funding and coin-margined delivery |
| binance | [binance](https://www.npmjs.com/package/binance) | [source](https://github.com/sieblyio/binance) | USDT spot and perp, USDⓈ-M and COIN-M dated marks. Eight-hour funding unless adjusted |
| bybit | [bybit-api](https://www.npmjs.com/package/bybit-api) | [source](https://github.com/sieblyio/bybit-api) | USDT spot, linear and inverse tickers |
| okx | [okx-api](https://www.npmjs.com/package/okx-api) | [source](https://github.com/sieblyio/okx-api) | USDT spot and swap, USD and USDT futures |
| bitget | [bitget-api](https://www.npmjs.com/package/bitget-api) | [source](https://github.com/sieblyio/bitget-api) | v3 public spot, USDT and coin futures |

## Development

```sh
npm ci
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
```

Tests run the real clients against loopback HTTP fixtures with external connections blocked. Package verification requires npm and tar. It packs, scans and installs into a temporary project and checks the binary, imports, assets and strict consumer types.

Live testing is separate. Only `RUN_LIVE_TESTS=1 npm run test:live` enables real public exchange requests. It prints a PASS or FAIL per venue and exits nonzero on any failure or missing opt-in. It sends no orders and requires no credentials.

[MIT license](LICENSE)
