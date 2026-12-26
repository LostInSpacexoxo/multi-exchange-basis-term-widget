import { FuturesClient as HtxFutures, SpotClient as HtxSpot } from "@siebly/htx-api";
import { RestClient as Hyperliquid } from "@siebly/hyperliquid-api";
import { DerivativesClient, SpotClient as KrakenSpot } from "@siebly/kraken-api";
import { CoinMClient, MainClient, USDMClient } from "binance";
import { RestClientV3 } from "bitget-api";
import { RestClientV5 } from "bybit-api";
import { CBAdvancedTradeClient, CBAdvancedTradeGlobalClient } from "coinbase-api";
import { RestClient as Gate } from "gateio-api";
import { FuturesClient, SpotClient } from "kucoin-api";
import { RestClient as Okx } from "okx-api";
import {
  type Asset,
  type Currency,
  type Future,
  positive,
  type Quote,
  type Venue,
} from "./math.js";

const network = { timeout: 8000, maxRedirects: 0, maxContentLength: 16 * 1024 * 1024 };
const hour = 3600000;
function number(value: unknown) {
  if (typeof value === "number" || (typeof value === "string" && value.trim())) {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  throw new Error("Missing market value");
}
function market(
  spot: unknown,
  mark: unknown,
  index: unknown,
  rate: unknown,
  hours: number,
  currency: Currency = "USDT",
  perpCurrency: Currency = currency,
) {
  return {
    currency,
    spot: positive(number(spot)),
    perp: {
      currency: perpCurrency,
      mark: positive(number(mark)),
      index: positive(number(index)),
      fundingRate: number(rate),
      intervalHours: positive(hours),
    },
  };
}
function future(
  symbol: string | undefined,
  price: unknown,
  expiry: number,
  currency: Currency = "USDT",
): Future[] {
  if (
    !symbol ||
    !/^[A-Za-z0-9._-]{1,64}$/.test(symbol) ||
    !Number.isSafeInteger(expiry) ||
    expiry <= Date.now() ||
    expiry > 8640000000000000
  )
    return [];
  const n = Number(price);
  return Number.isFinite(n) && n > 0 ? [{ symbol, price: n, expiry, currency }] : [];
}
// An optional contract catalogue outage must not hide a usable spot/perp pair.
async function optional<T>(promise: Promise<T>) {
  try {
    return await promise;
  } catch {
    return undefined;
  }
}
function strip(dated: Future[] | undefined) {
  return dated ? { dated } : { dated: [], datedUnavailable: true };
}
async function gateio(asset: Asset) {
  const c = new Gate({}, network);
  const contract = `${asset}_USDT`;
  const [spot, p, contracts] = await Promise.all([
    c.getSpotTicker({ currency_pair: contract }),
    c.getFuturesContract({ settle: "usdt", contract }),
    optional(c.getAllDeliveryContracts({ settle: "usdt" })),
  ]);
  return {
    ...market(
      spot[0]?.last,
      p.mark_price,
      p.index_price,
      p.funding_rate,
      number(p.funding_interval) / 3600,
    ),
    ...strip(
      contracts
        ?.filter(
          (f) =>
            !f.in_delisting && (f.underlying === contract || f.name?.startsWith(`${contract}_`)),
        )
        .flatMap((f) => future(f.name, f.mark_price, Number(f.expire_time) * 1000)),
    ),
  };
}
async function kucoin(asset: Asset) {
  const [spot, contracts] = await Promise.all([
    new SpotClient({}, network).getTicker({ symbol: `${asset}-USDT` }),
    new FuturesClient({}, network).getSymbols(),
  ]);
  const base = asset === "BTC" ? "XBT" : asset;
  const active = contracts.data.filter(
    (f) => f.status === "Open" && (f.baseCurrency === base || f.baseCurrency === asset),
  );
  const p = active.find((f) => f.symbol === `${base}USDTM`);
  return {
    ...market(
      spot.data.price,
      p?.markPrice,
      p?.indexPrice,
      p?.fundingFeeRate,
      number(p?.currentFundingRateGranularity ?? p?.fundingRateGranularity) / hour,
    ),
    dated: active.flatMap((f) =>
      f.expireDate && (f.quoteCurrency === "USDT" || f.quoteCurrency === "USD")
        ? future(f.symbol, f.markPrice, f.expireDate, f.quoteCurrency)
        : [],
    ),
  };
}
async function coinbase(asset: Asset) {
  const c = new CBAdvancedTradeClient({}, network);
  const [spot, p, contracts] = await Promise.all([
    c.getPublicProduct({ product_id: `${asset}-USD` }),
    new CBAdvancedTradeGlobalClient({}, network).getTicker({
      instrument_name: `${asset}_USDC-PERPETUAL`,
    }),
    optional(
      c.getPublicProducts({
        product_type: "FUTURE",
        contract_expiry_type: "EXPIRING",
        expiring_contract_status: "STATUS_UNEXPIRED",
        get_all_products: true,
      }),
    ),
  ]);
  return {
    ...market(spot.price, p.mark_price, p.index_price, p.funding_8h, 8, "USD", "USDC"),
    ...strip(
      contracts?.products.flatMap((f) => {
        const d = f.future_product_details;
        return d?.contract_root_unit === asset &&
          !f.trading_disabled &&
          f.quote_currency_id === "USD"
          ? future(f.product_id, f.price, Date.parse(d.contract_expiry), "USD")
          : [];
      }),
    ),
  };
}
async function hyperliquid(asset: Asset) {
  const c = new Hyperliquid({}, network);
  const [[meta, spots], [perps, ctx]] = await Promise.all([
    c.getSpotAssetContexts(),
    c.getPerpAssetContexts(),
  ]);
  const tokenName = (id: number) => meta.tokens.find((t) => t.index === id)?.name;
  const pair = meta.universe.find(
    (u) =>
      [asset, `U${asset}`].includes(tokenName(u.tokens[0]) ?? "") &&
      tokenName(u.tokens[1]) === "USDC",
  );
  const spot = spots.find((s) => s.coin === pair?.name);
  const p = ctx[perps.universe.findIndex((u) => u.name === asset)];
  return {
    ...market(spot?.midPx ?? spot?.markPx, p?.markPx, p?.oraclePx, p?.funding, 1, "USDC", "USDT"),
    dated: [],
  };
}
async function kraken(asset: Asset) {
  const c = new DerivativesClient({}, network);
  const pair = `${asset === "BTC" ? "XBT" : asset}USD`;
  const [spot, { tickers }, info] = await Promise.all([
    new KrakenSpot({}, network).getTicker({ pair }),
    c.getTickers(),
    optional(c.getInstruments()),
  ]);
  const active = tickers.filter((t) => !t.suspended);
  const p = active.find((t) => t.symbol.toUpperCase() === `PF_${pair}`);
  return {
    ...market(
      Object.values(spot.result)[0]?.c[0],
      p?.markPrice,
      p?.indexPrice,
      p?.relativeFundingRate,
      1,
      "USD",
    ),
    ...strip(
      info?.instruments.flatMap((f) =>
        f.tradeable &&
        f.lastTradingTime &&
        (f.symbol.startsWith(`FI_${pair}_`) || f.symbol.startsWith(`FF_${pair}_`))
          ? future(
              f.symbol,
              active.find((t) => t.symbol === f.symbol)?.markPrice,
              Date.parse(f.lastTradingTime),
              "USD",
            )
          : [],
      ),
    ),
  };
}
async function htx(asset: Asset) {
  const c = new HtxFutures({}, network);
  const params = { contract_code: `${asset}-USDT` };
  const [spot, mark, index, rate, elements, contracts, tickers] = await Promise.all([
    new HtxSpot({}, network).getTicker({ symbol: `${asset.toLowerCase()}usdt` }),
    c.getLinearSwapMarkKlines({ ...params, size: 1, period: "1min" }),
    c.getLinearSwapIndexPrice(params),
    c.getLinearSwapFundingRate(params),
    optional(c.getLinearSwapContractElements(params)),
    optional(c.getCoinMDeliveryContractInfo({ symbol: asset })),
    optional(c.getCoinMDeliveryTickers({ symbol: asset })),
  ]);
  const r = rate.data;
  const hours = r.next_funding_time
    ? (number(r.next_funding_time) - number(r.funding_time)) / hour
    : number(elements?.data[0]?.settle_period);
  return {
    ...market(
      spot.tick.close,
      mark.data[0]?.close,
      index.data[0]?.index_price,
      r.funding_rate,
      hours,
    ),
    ...strip(
      tickers &&
        contracts?.data.flatMap((f) =>
          f.contract_status === 1 && f.symbol === asset
            ? future(
                f.contract_code,
                tickers.ticks.find((t) => t.contract_code === f.contract_code)?.close,
                Number(f.delivery_time),
                "USD",
              )
            : [],
        ),
    ),
  };
}
async function binance(asset: Asset) {
  const c = new USDMClient({}, network);
  const coin = new CoinMClient({}, network);
  const symbol = `${asset}USDT`;
  const [spot, marks, rates, info, coinInfo, coinPrices] = await Promise.all([
    new MainClient({}, network).getSymbolPriceTicker({ symbol }),
    c.getMarkPrice(),
    c.getFundingRates(),
    optional(c.getExchangeInfo()),
    optional(coin.getExchangeInfo()),
    optional(coin.getMarkPrice()),
  ]);
  const p = marks.find((t) => t.symbol === symbol);
  const coinMarks = Array.isArray(coinPrices) ? coinPrices : [coinPrices];
  const hours = rates.find((r) => r.symbol === symbol)?.fundingIntervalHours ?? 8;
  return {
    ...market(
      Array.isArray(spot) ? spot[0]?.price : spot.price,
      p?.markPrice,
      p?.indexPrice,
      p?.lastFundingRate,
      hours,
    ),
    dated: [
      ...(info?.symbols ?? []).flatMap((f) =>
        f.pair === symbol && f.contractType !== "PERPETUAL" && f.status === "TRADING"
          ? future(f.symbol, marks.find((t) => t.symbol === f.symbol)?.markPrice, f.deliveryDate)
          : [],
      ),
      ...(coinInfo?.symbols ?? []).flatMap((f) =>
        f.pair === `${asset}USD` && f.contractType !== "PERPETUAL" && f.contractStatus === "TRADING"
          ? future(
              f.symbol,
              coinMarks.find((t) => t?.symbol === f.symbol)?.markPrice,
              f.deliveryDate,
              "USD",
            )
          : [],
      ),
    ],
    ...((!info || !coinInfo || !coinPrices) && { datedUnavailable: true }),
  };
}
async function bybit(asset: Asset) {
  const c = new RestClientV5({}, network);
  const symbol = `${asset}USDT`;
  const [spot, linear, inverse] = await Promise.all([
    c.getTickers({ category: "spot", symbol }),
    c.getTickers({ category: "linear" }),
    optional(c.getTickers({ category: "inverse" })),
  ]);
  const p = linear.result.list.find((t) => t.symbol === symbol);
  const dated = [...linear.result.list, ...(inverse?.result?.list ?? [])].flatMap((t) => {
    const currency = t.symbol.startsWith(symbol)
      ? "USDT"
      : t.symbol.startsWith(`${asset}USDC`)
        ? "USDC"
        : t.symbol.startsWith(`${asset}USD`)
          ? "USD"
          : undefined;
    return currency ? future(t.symbol, t.markPrice, Number(t.deliveryTime), currency) : [];
  });
  return {
    ...market(
      spot.result.list[0]?.lastPrice,
      p?.markPrice,
      p?.indexPrice,
      p?.fundingRate,
      number(p?.fundingIntervalHour),
    ),
    dated,
    ...(!inverse?.result && { datedUnavailable: true }),
  };
}
async function okx(asset: Asset) {
  const c = new Okx({}, network);
  const pair = `${asset}-USDT`;
  const instId = `${pair}-SWAP`;
  const [spot, marks, index, rates, contracts, prices] = await Promise.all([
    c.getTicker({ instId: pair }),
    c.getMarkPrice({ instType: "SWAP", instId }),
    c.getIndexTickers({ instId: pair }),
    c.getFundingRate({ instId }),
    optional(c.getInstruments({ instType: "FUTURES" })),
    optional(c.getTickers({ instType: "FUTURES" })),
  ]);
  const rate = rates[0];
  return {
    ...market(
      spot[0]?.last,
      marks[0]?.markPx,
      index[0]?.idxPx,
      rate?.fundingRate,
      (number(rate?.nextFundingTime) - number(rate?.fundingTime)) / hour,
    ),
    ...strip(
      prices &&
        contracts?.flatMap((f) =>
          f.state === "live" && (f.uly === pair || f.uly === `${asset}-USD`)
            ? future(
                f.instId,
                prices.find((t) => t.instId === f.instId)?.last,
                Number(f.expTime),
                f.uly === pair ? "USDT" : "USD",
              )
            : [],
        ),
    ),
  };
}
async function bitget(asset: Asset) {
  const c = new RestClientV3({}, network);
  const symbol = `${asset}USDT`;
  const [spot, linear, inverse, rates] = await Promise.all([
    c.getTickers({ category: "SPOT", symbol }),
    c.getTickers({ category: "USDT-FUTURES" }),
    optional(c.getTickers({ category: "COIN-FUTURES" })),
    c.getCurrentFundingRate({ category: "USDT-FUTURES", symbol }),
  ]);
  const p = linear.data.find((t) => t.symbol === symbol);
  const rate = rates.data[0];
  const dated = [...linear.data, ...(inverse?.data ?? [])].flatMap((t) =>
    t.symbol.startsWith(`${asset}USD`)
      ? future(
          t.symbol,
          t.markPrice || t.lastPrice,
          Number(t.deliveryTime),
          t.symbol.startsWith(symbol) ? "USDT" : "USD",
        )
      : [],
  );
  return {
    ...market(
      spot.data[0]?.lastPrice,
      p?.markPrice,
      p?.indexPrice,
      rate?.fundingRate,
      number(rate?.fundingRateInterval),
    ),
    dated,
    ...(!inverse && { datedUnavailable: true }),
  };
}
export const adapters = {
  gateio,
  kucoin,
  coinbase,
  hyperliquid,
  kraken,
  htx,
  binance,
  bybit,
  okx,
  bitget,
} satisfies Record<Venue, (a: Asset) => Promise<Omit<Quote, "venue" | "asset">>>;
