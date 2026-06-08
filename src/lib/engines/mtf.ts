// Multi-timeframe directional prediction + alignment score.
import { getKlines, type Interval } from "../binance";
import { ema, rsi } from "./indicators";
import { clamp } from "./indicators";

export type TF = "5m" | "15m" | "1h" | "4h" | "1d";
export const TFS: TF[] = ["5m", "15m", "1h", "4h", "1d"];

export interface TfPrediction {
  tf: TF;
  bull: number;     // 0..100
  neutral: number;
  bear: number;
  score: number;    // -100..+100
}

function predictOne(closes: number[]): Omit<TfPrediction, "tf"> {
  const e20 = ema(closes, 20);
  const e50 = ema(closes, 50);
  const last = closes.length - 1;
  const price = closes[last];
  const r = rsi(closes, 14);

  let s = 0;
  if (price > e20[last]) s += 25; else s -= 25;
  if (e20[last] > e50[last]) s += 30; else s -= 30;
  // slope
  const slope = (e20[last] - e20[Math.max(0, last - 10)]) / e20[Math.max(0, last - 10)];
  s += Math.max(-20, Math.min(20, slope * 1000));
  if (r > 60) s += 15; else if (r < 40) s -= 15; else s += (r - 50) * 0.3;

  s = Math.max(-100, Math.min(100, s));

  // Map score → bull/neutral/bear via softmax-ish split
  const absS = Math.abs(s);
  const conf = absS / 100;     // 0..1
  const dirP = 0.45 + conf * 0.45;  // dominant direction prob
  const neuP = 1 - dirP - 0.1;
  const bull = s > 0 ? dirP : 0.1 + (1 - conf) * 0.2;
  const bear = s < 0 ? dirP : 0.1 + (1 - conf) * 0.2;
  // normalize
  const total = bull + bear + neuP;
  return {
    bull: (bull / total) * 100,
    neutral: (neuP / total) * 100,
    bear: (bear / total) * 100,
    score: s,
  };
}

export async function computeMTF(symbol: string): Promise<TfPrediction[]> {
  const fetched = await Promise.all(
    TFS.map(async tf => {
      const k = await getKlines(symbol, tf as Interval, 200);
      return { tf, closes: k.map(x => x.close) };
    }),
  );
  return fetched.map(({ tf, closes }) => ({ tf, ...predictOne(closes) }));
}

// Alignment 0..100 — how aligned the timeframes are.
export function alignmentScore(preds: TfPrediction[]): number {
  if (preds.length === 0) return 0;
  const dirs = preds.map(p => Math.sign(p.score));
  // % agreement on direction
  const pos = dirs.filter(d => d > 0).length;
  const neg = dirs.filter(d => d < 0).length;
  const dominant = Math.max(pos, neg);
  const pct = (dominant / preds.length) * 100;
  // strength bonus: avg abs score
  const strength = preds.reduce((a, b) => a + Math.abs(b.score), 0) / preds.length;
  return clamp(pct * 0.7 + strength * 0.3);
}
