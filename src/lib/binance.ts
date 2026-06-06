// Binance USDT-M Futures public REST helpers. CORS-enabled, called from browser.
const BASE = "https://fapi.binance.com";

async function j<T>(path: string): Promise<T> {
  const r = await fetch(BASE + path);
  if (!r.ok) throw new Error(`Binance ${path} ${r.status}`);
  return r.json() as Promise<T>;
}

export interface Ticker24h {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  quoteVolume: string;
  volume: string;
  highPrice: string;
  lowPrice: string;
}
export interface PriceTick { symbol: string; price: string; time: number }
export interface ExchangeSymbol {
  symbol: string; pair: string; contractType: string; status: string;
  baseAsset: string; quoteAsset: string;
}
export interface Kline {
  openTime: number; open: number; high: number; low: number; close: number;
  volume: number; closeTime: number;
}
export interface Premium { symbol: string; markPrice: string; indexPrice: string; lastFundingRate: string; nextFundingTime: number; time: number }
export interface OI { symbol: string; openInterest: string; time: number }
export interface OIHist { symbol: string; sumOpenInterest: string; sumOpenInterestValue: string; timestamp: number }
export interface LSRatio { symbol: string; longShortRatio: string; longAccount: string; shortAccount: string; timestamp: number }
export interface LeverageBracket { bracket: number; initialLeverage: number; notionalCap: number; notionalFloor: number; maintMarginRatio: number; cum: number }

export const getExchangeInfo = () => j<{ symbols: ExchangeSymbol[] }>("/fapi/v1/exchangeInfo");
export const getAll24h = () => j<Ticker24h[]>("/fapi/v1/ticker/24hr");
export const getAllPrices = () => j<PriceTick[]>("/fapi/v1/ticker/price");
export const getPrice = (s: string) => j<PriceTick>(`/fapi/v1/ticker/price?symbol=${s}`);
export const getPremium = (s: string) => j<Premium>(`/fapi/v1/premiumIndex?symbol=${s}`);
export const getAllPremium = () => j<Premium[]>("/fapi/v1/premiumIndex");
export const getOpenInterest = (s: string) => j<OI>(`/fapi/v1/openInterest?symbol=${s}`);
export const getOIHist = (s: string, period = "5m", limit = 96) =>
  j<OIHist[]>(`/futures/data/openInterestHist?symbol=${s}&period=${period}&limit=${limit}`);
export const getTopLongShortAccount = (s: string, period = "5m", limit = 96) =>
  j<LSRatio[]>(`/futures/data/topLongShortAccountRatio?symbol=${s}&period=${period}&limit=${limit}`);
export const getGlobalLongShort = (s: string, period = "5m", limit = 96) =>
  j<LSRatio[]>(`/futures/data/globalLongShortAccountRatio?symbol=${s}&period=${period}&limit=${limit}`);

export async function getKlines(symbol: string, interval = "15m", limit = 300): Promise<Kline[]> {
  const raw = await j<unknown[][]>(`/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`);
  return raw.map((k) => ({
    openTime: k[0] as number,
    open: +(k[1] as string), high: +(k[2] as string), low: +(k[3] as string), close: +(k[4] as string),
    volume: +(k[5] as string), closeTime: k[6] as number,
  }));
}

export function fmtNum(n: number | string, digits = 2): string {
  const v = typeof n === "string" ? parseFloat(n) : n;
  if (!isFinite(v)) return "-";
  if (Math.abs(v) >= 1e9) return (v / 1e9).toFixed(digits) + "B";
  if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(digits) + "M";
  if (Math.abs(v) >= 1e3) return (v / 1e3).toFixed(digits) + "K";
  return v.toLocaleString(undefined, { maximumFractionDigits: digits });
}

export function fmtPrice(p: number | string): string {
  const v = typeof p === "string" ? parseFloat(p) : p;
  if (!isFinite(v)) return "-";
  if (v >= 1000) return v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (v >= 1) return v.toFixed(3);
  if (v >= 0.01) return v.toFixed(4);
  return v.toPrecision(4);
}
