// Free Binance Futures derivative supplements. No API key required.
// These are real public Binance endpoints, not paid/proxy chain metrics.
import { getGlobalLongShortRatio, getOIHist, type GlobalLongShortRatio, type OpenInterestHist } from "./binance";
import { clamp, norm } from "./engines/indicators";

export interface DerivativeSupplement {
  symbol: string;
  oiAccel: number; // 0..100
  oiChangePct: number;
  oiSource: "binance-open-interest-hist" | "neutral";
  longShortScore: number; // 0..100; 50 neutral, too crowded long is lower
  longShortRatio?: number;
}


export function computeLongShortScore(hist: GlobalLongShortRatio[] | undefined): { score: number; ratio?: number } {
  if (!hist || hist.length === 0) return { score: 50 };
  const ordered = [...hist].sort((a, b) => a.timestamp - b.timestamp);
  const last = Number(ordered[ordered.length - 1]?.longShortRatio ?? NaN);
  if (!Number.isFinite(last) || last <= 0) return { score: 50 };
  // Sweet spot: mild long bias is acceptable; extreme crowding is dangerous.
  let score = 50;
  if (last < 0.75) score = 70;
  else if (last < 1.05) score = 90;
  else if (last < 1.35) score = 76;
  else if (last < 1.75) score = 55;
  else score = 25;
  return { score: clamp(score), ratio: last };
}

export function computeOiAcceleration(hist: OpenInterestHist[] | undefined): { score: number; changePct: number } {
  if (!hist || hist.length < 4) return { score: 50, changePct: 0 };
  const ordered = [...hist].sort((a, b) => a.timestamp - b.timestamp);
  const first = Number(ordered[0]?.sumOpenInterestValue || ordered[0]?.sumOpenInterest || 0);
  const mid = Number(ordered[Math.max(0, Math.floor(ordered.length * 0.55))]?.sumOpenInterestValue || ordered[Math.max(0, Math.floor(ordered.length * 0.55))]?.sumOpenInterest || 0);
  const last = Number(ordered[ordered.length - 1]?.sumOpenInterestValue || ordered[ordered.length - 1]?.sumOpenInterest || 0);
  if (!Number.isFinite(first) || !Number.isFinite(last) || first <= 0) return { score: 50, changePct: 0 };
  const totalChange = ((last - first) / first) * 100;
  const recentChange = mid > 0 ? ((last - mid) / mid) * 100 : totalChange;
  // Reward acceleration: recent OI expansion matters more than old OI expansion.
  const score = clamp(norm(totalChange, -6, 18) * 0.45 + norm(recentChange, -3, 10) * 0.55);
  return { score, changePct: totalChange };
}

export async function getDerivativeSupplements(symbols: string[], period: "5m" | "15m" | "1h" = "5m"): Promise<Map<string, DerivativeSupplement>> {
  const unique = [...new Set(symbols)].slice(0, 80);
  const out = new Map<string, DerivativeSupplement>();
  await Promise.allSettled(
    unique.map(async (symbol) => {
      const [hist, ratioHist] = await Promise.allSettled([getOIHist(symbol, period, 30), getGlobalLongShortRatio(symbol, period, 30)]);
      const { score, changePct } = computeOiAcceleration(hist.status === "fulfilled" ? hist.value : undefined);
      const longShort = computeLongShortScore(ratioHist.status === "fulfilled" ? ratioHist.value : undefined);
      out.set(symbol, { symbol, oiAccel: score, oiChangePct: changePct, oiSource: "binance-open-interest-hist", longShortScore: longShort.score, longShortRatio: longShort.ratio });
    }),
  );
  for (const symbol of unique) {
    if (!out.has(symbol)) out.set(symbol, { symbol, oiAccel: 50, oiChangePct: 0, oiSource: "neutral", longShortScore: 50 });
  }
  return out;
}
