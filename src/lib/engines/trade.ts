// Setup / Entry / Manage engines.
// All pure functions; inputs are pre-computed CoinRows + klines.
import { getKlines, type Kline } from "../binance";
import { atr, ema } from "./indicators";
import { alignmentScore, computeMTF, type TfPrediction } from "./mtf";
import type { CoinRow } from "../market-view";
import type { Regime } from "./regime";

export type Bias = "long" | "short";
export type SetupGrade = "A+" | "A" | "B" | "C";

export interface TradePlan {
  symbol: string;
  base: string;
  bias: Bias;
  grade: SetupGrade;
  entry: number;
  stop: number;
  tp1: number;
  tp2: number;
  rr1: number;            // tp1 risk-reward
  rr2: number;            // tp2 risk-reward
  atr1h: number;
  alignment: number;
  setupScore: number;     // 0..100 — how good the structural setup is
  rationale: string[];
}

/**
 * Build a TradePlan from the latest 1H klines, MTF predictions, and CoinRow.
 * Long bias when MTF score is bullish; short bias when bearish.
 * Entry: pull-back to EMA20 on 1H (or current if already at EMA).
 * Stop:  1.5 * ATR(1H) beyond the EMA20 anchor.
 * TP1:   1R  (= stop distance)
 * TP2:   2R
 */
export function buildTradePlan(
  row: CoinRow,
  klines1h: Kline[],
  mtf: TfPrediction[],
  regime: Regime,
): TradePlan | null {
  if (klines1h.length < 50) return null;
  const closes = klines1h.map(k => k.close);
  const e20 = ema(closes, 20);
  const last = closes.length - 1;
  const ema20 = e20[last];
  const price = closes[last];
  const a = atr(klines1h, 14);
  if (a <= 0) return null;

  const align = alignmentScore(mtf);
  const mtfAvg = mtf.reduce((s, p) => s + p.score, 0) / mtf.length;
  const bias: Bias = mtfAvg >= 0 ? "long" : "short";

  // Regime is risk coefficient, not a hard block.
  // If BTC is weak but this coin is inverse-strength (decision.rsScore high), allow A grade but not A+.
  const regimeFavorsLong = regime === "Bull" || regime === "Range";
  const regimeFavorsShort = regime === "Bear" || regime === "Panic";
  const inverseStrengthOverride = row.decision.inverseStrength && row.decision.rsScore >= 82 && row.nms >= 55;
  const regimeOk =
    (bias === "long" && regimeFavorsLong) ||
    (bias === "short" && regimeFavorsShort) ||
    inverseStrengthOverride;

  // Entry: prefer pull-back to EMA20 when price has run; otherwise market
  const distFromEma = Math.abs(price - ema20) / a; // in ATRs
  const entry =
    bias === "long"
      ? distFromEma > 0.8 && price > ema20 ? ema20 : price
      : distFromEma > 0.8 && price < ema20 ? ema20 : price;

  const stop =
    bias === "long" ? Math.min(ema20, entry) - a * 1.5 : Math.max(ema20, entry) + a * 1.5;

  const risk = Math.abs(entry - stop);
  const tp1 = bias === "long" ? entry + risk * 1.5 : entry - risk * 1.5;
  const tp2 = bias === "long" ? entry + risk * 3.0 : entry - risk * 3.0;
  const rr1 = 1.5;
  const rr2 = 3.0;

  // Setup score: weighted combo
  const earlyWt = row.early * 0.35;
  const alignWt = align * 0.35;
  const regimeWt = (regimeOk ? 100 : 30) * 0.20;
  const mtfStrengthWt = Math.min(100, Math.abs(mtfAvg)) * 0.10;
  const setupScore = Math.round(earlyWt + alignWt + regimeWt + mtfStrengthWt);

  let grade: SetupGrade = "C";
  if (setupScore >= 82 && align >= 75 && regimeOk && !inverseStrengthOverride) grade = "A+";
  else if (setupScore >= 70 && regimeOk) grade = "A";
  else if (setupScore >= 55) grade = "B";

  const rationale: string[] = [
    `${bias.toUpperCase()} bias · MTF avg ${mtfAvg.toFixed(0)}`,
    `Alignment ${align.toFixed(0)}/100`,
    `Early ${row.early.toFixed(0)} · ${row.state}`,
    inverseStrengthOverride ? `Regime ${regime} but RS override allows ${bias}` : regimeOk ? `Regime ${regime} supports ${bias}` : `Regime ${regime} fights ${bias}`,
    distFromEma > 0.8 ? `Entry on pull-back to EMA20 (${distFromEma.toFixed(1)} ATR away)` : `Market entry — near EMA20`,
  ];

  return {
    symbol: row.snap.symbol, base: row.snap.base, bias, grade,
    entry, stop, tp1, tp2, rr1, rr2,
    atr1h: a, alignment: align, setupScore, rationale,
  };
}

// -------- Manage --------
export type ManageAction =
  | { kind: "wait"; note: string }
  | { kind: "move-stop"; to: number; note: string }
  | { kind: "partial-tp"; level: 1 | 2; note: string }
  | { kind: "exit"; note: string };

export function manage(plan: TradePlan, livePrice: number): ManageAction[] {
  const out: ManageAction[] = [];
  const { bias, entry, stop, tp1, tp2 } = plan;
  const inProfit = bias === "long" ? livePrice > entry : livePrice < entry;
  const hitTp1 = bias === "long" ? livePrice >= tp1 : livePrice <= tp1;
  const hitTp2 = bias === "long" ? livePrice >= tp2 : livePrice <= tp2;
  const broken = bias === "long" ? livePrice <= stop : livePrice >= stop;

  if (broken) {
    out.push({ kind: "exit", note: `Stop hit @ ${stop.toPrecision(6)} — exit full` });
    return out;
  }
  if (hitTp2) {
    out.push({ kind: "partial-tp", level: 2, note: "TP2 reached — close remainder / trail" });
    return out;
  }
  if (hitTp1) {
    out.push({ kind: "partial-tp", level: 1, note: "TP1 reached — take 50% off" });
    out.push({ kind: "move-stop", to: entry, note: "Move stop to break-even" });
    return out;
  }
  if (inProfit) {
    // halfway to TP1 → trail to entry
    const halfway = bias === "long" ? entry + (tp1 - entry) * 0.5 : entry - (entry - tp1) * 0.5;
    const reached = bias === "long" ? livePrice >= halfway : livePrice <= halfway;
    if (reached) out.push({ kind: "move-stop", to: entry, note: "Halfway to TP1 — trail to entry" });
    else out.push({ kind: "wait", note: "In profit, waiting for TP1" });
    return out;
  }
  out.push({ kind: "wait", note: "Setup armed — waiting for trigger" });
  return out;
}

// -------- Orchestrator: build plans for top N candidates --------
export async function buildPlansForTopCandidates(
  rows: CoinRow[],
  regime: Regime,
  topN = 6,
): Promise<TradePlan[]> {
  // Candidate filter: use the lazy decision layer first.
  // This keeps trade plans aligned with ENTRY NOW / SETUP instead of raw Early score.
  const candidates = rows
    .filter(r => ["ENTRY NOW", "SETUP"].includes(r.decision.action))
    .sort((a, b) => b.decision.finalScore - a.decision.finalScore)
    .slice(0, topN);

  const plans = await Promise.all(
    candidates.map(async row => {
      try {
        const [k1h, mtf] = await Promise.all([
          getKlines(row.snap.symbol, "1h", 200),
          computeMTF(row.snap.symbol),
        ]);
        return buildTradePlan(row, k1h, mtf, regime);
      } catch {
        return null;
      }
    }),
  );
  return plans.filter((p): p is TradePlan => p !== null)
    .sort((a, b) => b.setupScore - a.setupScore);
}
