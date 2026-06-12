// Lightweight free historical-pattern engine.
// It backtests recent Binance klines locally in-browser/server runtime; no paid API.
import { getKlines } from "./binance";
import { atr, clamp, norm } from "./engines/indicators";

export interface PatternWinRate {
  symbol: string;
  winRate: number; // 0..100
  sampleSize: number;
  avgForwardReturn: number;
  horizonHours: number;
  source: "binance-klines" | "neutral";
  label: string;
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx] ?? 0;
}

export async function computePatternWinRate(symbol: string): Promise<PatternWinRate> {
  try {
    const k = await getKlines(symbol, "1h", 300);
    if (k.length < 100) throw new Error("not enough klines");
    const events: { ret: number }[] = [];
    const horizon = 12;
    for (let i = 50; i < k.length - horizon; i++) {
      const window = k.slice(i - 36, i + 1);
      const vols = window.map((x) => x.quoteVolume);
      const avgVol = vols.slice(0, -1).reduce((a, b) => a + b, 0) / Math.max(1, vols.length - 1);
      const volRatio = avgVol > 0 ? window[window.length - 1].quoteVolume / avgVol : 1;
      const recent = k.slice(i - 24, i + 1);
      const high = Math.max(...recent.map((x) => x.high));
      const low = Math.min(...recent.map((x) => x.low));
      const close = k[i].close;
      const rangePct = low > 0 ? ((high - low) / low) * 100 : 0;
      const a = atr(k.slice(Math.max(0, i - 40), i + 1), 14);
      const atrPct = close > 0 ? (a / close) * 100 : 0;
      const closeLocation = high > low ? (close - low) / (high - low) : 0.5;

      // Pattern: compressed range + fresh volume expansion + close near upper half.
      const compressed = rangePct < percentile(k.slice(Math.max(0, i - 160), i + 1).map((_, j, arr) => {
        const idx = i - arr.length + 1 + j;
        const r = k.slice(Math.max(0, idx - 24), idx + 1);
        const h = Math.max(...r.map((x) => x.high));
        const l = Math.min(...r.map((x) => x.low));
        return l > 0 ? ((h - l) / l) * 100 : 0;
      }), 0.45) || atrPct < 2.2;
      const volumeExpansion = volRatio > 1.45;
      const constructiveClose = closeLocation > 0.55;
      if (compressed && volumeExpansion && constructiveClose) {
        const futureClose = k[i + horizon].close;
        events.push({ ret: ((futureClose - close) / close) * 100 });
      }
    }

    if (events.length < 8) {
      return { symbol, winRate: 50, sampleSize: events.length, avgForwardReturn: 0, horizonHours: horizon, source: "neutral", label: "Pattern neutral：樣本不足" };
    }
    const wins = events.filter((e) => e.ret > 1.2).length;
    const avg = events.reduce((a, b) => a + b.ret, 0) / events.length;
    const rawWin = (wins / events.length) * 100;
    const adjusted = clamp(rawWin * 0.75 + norm(avg, -2, 5) * 0.25);
    return { symbol, winRate: adjusted, sampleSize: events.length, avgForwardReturn: avg, horizonHours: horizon, source: "binance-klines", label: `${events.length} samples · avg ${avg.toFixed(2)}% / ${horizon}h` };
  } catch {
    return { symbol, winRate: 50, sampleSize: 0, avgForwardReturn: 0, horizonHours: 12, source: "neutral", label: "Pattern neutral：歷史資料不可用" };
  }
}

export async function getPatternWinRates(symbols: string[]): Promise<Map<string, PatternWinRate>> {
  const unique = [...new Set(symbols)].slice(0, 50);
  const out = new Map<string, PatternWinRate>();
  await Promise.allSettled(
    unique.map(async (symbol) => {
      out.set(symbol, await computePatternWinRate(symbol));
    }),
  );
  for (const symbol of unique) {
    if (!out.has(symbol)) out.set(symbol, { symbol, winRate: 50, sampleSize: 0, avgForwardReturn: 0, horizonHours: 12, source: "neutral", label: "Pattern neutral" });
  }
  return out;
}
