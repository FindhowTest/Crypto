// BTC Regime engine. Produces Bull / Range / Bear / Panic from BTC structure.
import { getKlines, type Kline } from "../binance";
import { ema, rsi, atr } from "./indicators";

export type Regime = "Bull" | "Range" | "Bear" | "Panic";

export interface TrendSlice {
  tf: "1h" | "4h" | "1d";
  price: number;
  ema20: number;
  ema50: number;
  ema200: number;
  rsi14: number;
  trend: "up" | "down" | "flat";
  score: number; // -100 bear .. +100 bull
}

function sliceFor(klines: Kline[]): Omit<TrendSlice, "tf"> {
  const closes = klines.map(k => k.close);
  const e20 = ema(closes, 20);
  const e50 = ema(closes, 50);
  const e200 = ema(closes, 200);
  const last = closes.length - 1;
  const price = closes[last];
  const r = rsi(closes, 14);

  let score = 0;
  if (price > e20[last]) score += 20; else score -= 20;
  if (e20[last] > e50[last]) score += 25; else score -= 25;
  if (e50[last] > e200[last]) score += 30; else score -= 30;
  if (r > 55) score += 15; else if (r < 45) score -= 15;
  // slope of ema20
  const slope = (e20[last] - e20[Math.max(0, last - 10)]) / e20[Math.max(0, last - 10)];
  score += Math.max(-10, Math.min(10, slope * 500));

  const trend: "up" | "down" | "flat" = score > 25 ? "up" : score < -25 ? "down" : "flat";
  return { price, ema20: e20[last], ema50: e50[last], ema200: e200[last], rsi14: r, trend, score };
}

export interface BtcRegime {
  regime: Regime;
  score: number;       // -100..+100 (composite)
  confidence: number;  // 0..100
  slices: TrendSlice[];
  atr1h: number;
  reasons: string[];
}

export async function computeBtcRegime(): Promise<BtcRegime> {
  const [k1h, k4h, k1d] = await Promise.all([
    getKlines("BTCUSDT", "1h", 300),
    getKlines("BTCUSDT", "4h", 300),
    getKlines("BTCUSDT", "1d", 300),
  ]);
  const s1h = { tf: "1h" as const, ...sliceFor(k1h) };
  const s4h = { tf: "4h" as const, ...sliceFor(k4h) };
  const s1d = { tf: "1d" as const, ...sliceFor(k1d) };

  // Weighted: 1d 50%, 4h 30%, 1h 20%
  const score = s1d.score * 0.5 + s4h.score * 0.3 + s1h.score * 0.2;

  // Panic detection: 1h ATR spike + RSI < 30 + price << ema20
  const a = atr(k1h, 14);
  const closes1h = k1h.map(k => k.close);
  const atrPct = a / closes1h[closes1h.length - 1];
  const panic = atrPct > 0.012 && s1h.rsi14 < 32 && s1h.price < s1h.ema20 * 0.985;

  let regime: Regime;
  if (panic) regime = "Panic";
  else if (score > 30) regime = "Bull";
  else if (score < -30) regime = "Bear";
  else regime = "Range";

  const reasons: string[] = [];
  reasons.push(`1D ${s1d.trend.toUpperCase()} (score ${s1d.score.toFixed(0)})`);
  reasons.push(`4H ${s4h.trend.toUpperCase()} (score ${s4h.score.toFixed(0)})`);
  reasons.push(`1H ${s1h.trend.toUpperCase()} (score ${s1h.score.toFixed(0)})`);
  reasons.push(`BTC ATR(1H) ${(atrPct * 100).toFixed(2)}%`);
  if (panic) reasons.push("Panic detected: ATR spike + RSI<32");

  const confidence = Math.min(100, Math.abs(score) + (panic ? 30 : 0));

  return {
    regime,
    score,
    confidence,
    slices: [s1h, s4h, s1d],
    atr1h: a,
    reasons,
  };
}

// Regime weighting applied to long-bias scores. >1 amplifies, <1 attenuates.
export function regimeMultiplier(regime: Regime): number {
  return { Bull: 1.15, Range: 1.0, Bear: 0.7, Panic: 0.4 }[regime];
}
