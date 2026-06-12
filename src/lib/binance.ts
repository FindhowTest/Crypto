// Binance USDT-M Futures public API client. No auth required.
// Base: https://fapi.binance.com

const BASE = "https://fapi.binance.com";

async function get<T>(path: string, params?: Record<string, string | number>): Promise<T> {
  const url = new URL(BASE + path);
  if (params) for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Binance ${path} ${res.status}`);
  return res.json() as Promise<T>;
}

export interface Ticker24h {
  symbol: string;
  priceChange: string;
  priceChangePercent: string;
  weightedAvgPrice: string;
  lastPrice: string;
  lastQty: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  volume: string;        // base
  quoteVolume: string;   // USDT
  openTime: number;
  closeTime: number;
  count: number;
}

export interface PremiumIndex {
  symbol: string;
  markPrice: string;
  indexPrice: string;
  estimatedSettlePrice: string;
  lastFundingRate: string;
  nextFundingTime: number;
  interestRate: string;
  time: number;
}

export type Interval = "1m" | "3m" | "5m" | "15m" | "30m" | "1h" | "2h" | "4h" | "6h" | "8h" | "12h" | "1d" | "3d" | "1w";

// [openTime, open, high, low, close, volume, closeTime, quoteVol, trades, takerBuyBase, takerBuyQuote, ignore]
export type RawKline = [number, string, string, string, string, string, number, string, number, string, string, string];

export interface Kline {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  quoteVolume: number;
  takerBuyQuoteVolume: number;
  trades: number;
}

export interface OpenInterestHist {
  symbol: string;
  sumOpenInterest: string;
  sumOpenInterestValue: string;
  timestamp: number;
}

export interface GlobalLongShortRatio {
  symbol: string;
  longShortRatio: string;
  longAccount: string;
  shortAccount: string;
  timestamp: number;
}

export const getAllTickers24h = () =>
  get<Ticker24h[]>("/fapi/v1/ticker/24hr").then(arr => arr.filter(t => t.symbol.endsWith("USDT")));

export const getAllPremiumIndex = () =>
  get<PremiumIndex[]>("/fapi/v1/premiumIndex").then(arr => arr.filter(t => t.symbol.endsWith("USDT")));

export async function getKlines(symbol: string, interval: Interval, limit = 200): Promise<Kline[]> {
  const raw = await get<RawKline[]>("/fapi/v1/klines", { symbol, interval, limit });
  return raw.map(k => ({
    openTime: k[0],
    open: +k[1], high: +k[2], low: +k[3], close: +k[4],
    volume: +k[5],
    quoteVolume: +k[7],
    trades: k[8],
    takerBuyQuoteVolume: +k[10],
  }));
}

export const getOIHist = (symbol: string, period: "5m" | "15m" | "30m" | "1h" | "2h" | "4h" | "6h" | "12h" | "1d" = "5m", limit = 30) =>
  get<OpenInterestHist[]>("/futures/data/openInterestHist", { symbol, period, limit });

export const getGlobalLongShortRatio = (symbol: string, period: "5m" | "15m" | "30m" | "1h" | "2h" | "4h" | "6h" | "12h" | "1d" = "5m", limit = 30) =>
  get<GlobalLongShortRatio[]>("/futures/data/globalLongShortAccountRatio", { symbol, period, limit });
