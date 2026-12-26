import { once } from "node:events";
import { createServer } from "node:http";

const expiry = Date.UTC(2099, 2, 27, 8);
const end = new Date(expiry).toISOString();
const mark = { markPrice: "101", indexPrice: "100" };
const fundingRate = "0.0001";
const spot = "100";
const symbol = "BTCUSDT";
const tick = { symbol, ...mark, fundingRate, fundingIntervalHour: "4" };
const future = { symbol: `${symbol}-27MAR99`, markPrice: "102", deliveryTime: String(expiry) };
const okx = (data) => ({ code: "0", msg: "", data: [data] });
const ok = (data) => ({ status: "ok", data: [data] });
const paths = {
  "/api/v4/spot/tickers": [{ last: spot }],
  "/api/v4/futures/usdt/contracts/BTC_USDT": {
    mark_price: "101",
    index_price: spot,
    funding_rate: fundingRate,
    funding_interval: 14400,
  },
  "/api/v4/delivery/usdt/contracts": [
    { name: "BTC_USDT_990327", mark_price: "102", expire_time: expiry / 1000 },
  ],
  "/api/v1/market/orderbook/level1": { code: "200000", data: { price: spot } },
  "/api/v1/contracts/active": {
    code: "200000",
    data: [
      {
        symbol: "XBTUSDTM",
        baseCurrency: "XBT",
        status: "Open",
        ...mark,
        fundingFeeRate: 0.0001,
        currentFundingRateGranularity: 14400000,
      },
      {
        symbol: "XBTM99",
        baseCurrency: "XBT",
        status: "Open",
        quoteCurrency: "USD",
        markPrice: 102,
        expireDate: expiry,
      },
    ],
  },
  "/api/v3/brokerage/market/products/BTC-USD": { price: spot },
  "/api/v3/brokerage/market/products": {
    products: [
      {
        product_id: "BTC-MAR99",
        price: "102",
        quote_currency_id: "USD",
        future_product_details: { contract_root_unit: "BTC", contract_expiry: end },
      },
    ],
  },
  "/0/public/Ticker": { error: [], result: { XXBTZUSD: { c: [spot, "1"] } } },
  "/derivatives/api/v3/tickers": {
    result: "success",
    tickers: [
      { symbol: "PF_XBTUSD", ...mark, relativeFundingRate: 0.0001, fundingRate: 0.01 },
      { symbol: "FI_XBTUSD_990327", markPrice: 102 },
    ],
  },
  "/derivatives/api/v3/instruments": {
    result: "success",
    instruments: [{ symbol: "FI_XBTUSD_990327", tradeable: true, lastTradingTime: end }],
  },
  "/market/detail/merged": { status: "ok", tick: { close: 100 } },
  "/index/market/history/linear_swap_mark_price_kline": ok({ close: "101" }),
  "/linear-swap-api/v1/swap_index": ok({ index_price: 100 }),
  "/linear-swap-api/v1/swap_funding_rate": { status: "ok", data: { funding_rate: fundingRate } },
  "/linear-swap-api/v1/swap_query_elements": ok({ settle_period: 4 }),
  "/api/v1/contract_contract_info": ok({
    symbol: "BTC",
    contract_status: 1,
    contract_code: "BTC990327",
    delivery_time: String(expiry),
  }),
  "/v2/market/detail/batch_merged": {
    status: "ok",
    ticks: [{ contract_code: "BTC990327", close: "102" }],
  },
  "/api/v3/ticker/price": { symbol, price: spot },
  "/fapi/v1/premiumIndex": [
    { ...mark, symbol, lastFundingRate: fundingRate },
    { symbol: "BTCUSDT_990327", markPrice: "102" },
  ],
  "/fapi/v1/exchangeInfo": {
    symbols: [
      {
        symbol: "BTCUSDT_990327",
        pair: symbol,
        status: "TRADING",
        contractType: "NEXT_QUARTER",
        deliveryDate: expiry,
      },
    ],
  },
  "/dapi/v1/premiumIndex": [{ symbol: "BTCUSD_990627", markPrice: "103" }],
  "/dapi/v1/exchangeInfo": {
    symbols: [
      {
        symbol: "BTCUSD_990627",
        pair: "BTCUSD",
        contractType: "NEXT_QUARTER",
        contractStatus: "TRADING",
        deliveryDate: Date.UTC(2099, 5, 27, 8),
      },
    ],
  },
  "/fapi/v1/fundingInfo": [{ symbol, fundingIntervalHours: 4 }],
  "/api/v5/market/ticker": okx({ last: spot }),
  "/api/v5/public/mark-price": okx({ markPx: "101" }),
  "/api/v5/market/index-tickers": okx({ idxPx: spot }),
  "/api/v5/public/funding-rate": okx({
    fundingRate,
    fundingTime: "1000000",
    nextFundingTime: "15400000",
  }),
  "/api/v5/public/instruments": okx({
    instId: "BTC-USD-990327",
    state: "live",
    uly: "BTC-USD",
    expTime: String(expiry),
  }),
  "/api/v5/market/tickers": okx({ instId: "BTC-USD-990327", last: "102" }),
  "/api/v3/market/current-fund-rate": {
    code: "00000",
    data: [{ fundingRate, fundingRateInterval: "4" }],
  },
};
function response(url, body) {
  const category = url.searchParams.get("category")?.toLowerCase();
  if (
    url.pathname === "/api/v2" &&
    body.method === "public/ticker" &&
    body.params.instrument_name === "BTC_USDC-PERPETUAL"
  )
    return {
      jsonrpc: "2.0",
      id: body.id,
      result: { mark_price: 101, index_price: 100, funding_8h: 0.0001 },
    };
  if (url.pathname === "/info") {
    if (body.type === "spotMetaAndAssetCtxs")
      return [
        {
          tokens: [
            { index: 3, name: "UBTC" },
            { index: 0, name: "USDC" },
          ],
          universe: [{ name: "@7", tokens: [3, 0] }],
        },
        [{ coin: "@7", midPx: spot }],
      ];
    if (body.type === "metaAndAssetCtxs")
      return [
        { universe: [{ name: "ETH" }, { name: "BTC" }] },
        [{}, { markPx: "101", oraclePx: spot, funding: fundingRate }],
      ];
  }
  if (url.pathname === "/v5/market/tickers")
    return {
      retCode: 0,
      result: {
        list:
          category === "spot" ? [{ lastPrice: spot }] : category === "linear" ? [tick, future] : [],
      },
    };
  if (url.pathname === "/api/v3/market/tickers")
    return {
      code: "00000",
      data:
        category === "spot"
          ? [{ lastPrice: spot }]
          : category === "usdt-futures"
            ? [tick]
            : [{ ...future, symbol: "BTCUSD_990327" }],
    };
  return paths[url.pathname];
}
export async function fixtures(t) {
  const requests = [];
  const failures = new Set();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    let body = "";
    for await (const part of req) body += part;
    requests.push(url);
    const data = response(url, body ? JSON.parse(body) : {});
    if (!data) console.error("Unmapped fixture", url.pathname);
    if (!data || failures.has(url.pathname)) res.writeHead(503).end();
    else res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(data));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.MOCK_PORT = String(server.address().port);
  t.after(() => server.close());
  return { requests, failures };
}
