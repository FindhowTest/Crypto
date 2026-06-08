// Broad-market scoring derived from a single ticker24hr + premiumIndex snapshot
// plus per-coin computed prior snapshot for acceleration. We cache prior snapshot
// in-memory at the call site to derive 5m/15m deltas across polls.
import type { Ticker24h, PremiumIndex } from "../binance";
import { sectorOf, type Sector, SECTOR_LIST } from "../sectors";
import { clamp, norm } from "./indicators";
import type { Regime } from "./regime";
import { regimeMultiplier } from "./regime";

export interface CoinSnapshot {
  symbol: string;
  base: string;
  sector: Sector;
  price: number;
  pctChange24h: number;
  quoteVolume24h: number;
  fundingRate: number;
  markPrice: number;
  ts: number;
}

export function buildSnapshots(
  tickers: Ticker24h[],
  premiums: PremiumIndex[],
): CoinSnapshot[] {
  const pmap = new Map(premiums.map(p => [p.symbol, p]));
  return tickers
    .filter(t => t.symbol.endsWith("USDT") && pmap.has(t.symbol))
    .map(t => {
      const p = pmap.get(t.symbol)!;
      return {
        symbol: t.symbol,
        base: t.symbol.replace(/USDT$/, ""),
        sector: sectorOf(t.symbol),
        price: +t.lastPrice,
        pctChange24h: +t.priceChangePercent,
        quoteVolume24h: +t.quoteVolume,
        fundingRate: +p.lastFundingRate,
        markPrice: +p.markPrice,
        ts: Date.now(),
      };
    });
}

// ---------- NMS 2.0 ----------
// Compares current snapshot to a prior snapshot ~5m or ~15m ago.
// Volume acceleration: extrapolate per-second quoteVolume change.
export interface NmsInput {
  cur: CoinSnapshot;
  prev?: CoinSnapshot;       // ~5m ago
  prev15?: CoinSnapshot;     // ~15m ago
  btcCur?: CoinSnapshot;
  btcPrev?: CoinSnapshot;
}

export function computeNms({ cur, prev, prev15, btcCur, btcPrev }: NmsInput): number {
  // Without prior we estimate from 24h volume vs typical (use 1.0 baseline)
  let velo5 = 0, velo15 = 0;
  if (prev) {
    const dt = Math.max(1, (cur.ts - prev.ts) / 1000);
    // Volume rate is 24h rolling so delta over dt ~ flow
    const dq = cur.quoteVolume24h - prev.quoteVolume24h;
    velo5 = dq / dt;                              // USD/sec recent
    const expected = cur.quoteVolume24h / 86400;  // avg USD/sec over 24h
    if (expected > 0) velo5 = velo5 / expected;   // ratio
  }
  if (prev15) {
    const dt = Math.max(1, (cur.ts - prev15.ts) / 1000);
    const dq = cur.quoteVolume24h - prev15.quoteVolume24h;
    const expected = cur.quoteVolume24h / 86400;
    if (expected > 0) velo15 = (dq / dt) / expected;
  }

  // Relative strength vs BTC: pct change diff
  let rs = 0;
  if (btcCur) rs = cur.pctChange24h - btcCur.pctChange24h;
  let rsAccel = 0;
  if (btcCur && btcPrev && prev) {
    const myDelta = ((cur.price - prev.price) / prev.price) * 100;
    const btcDelta = ((btcCur.price - btcPrev.price) / btcPrev.price) * 100;
    rsAccel = myDelta - btcDelta;
  }

  // Score components (each 0..100)
  const sVelo5 = norm(velo5, 0.5, 6);    // 1x = no acceleration, 6x = strong
  const sVelo15 = norm(velo15, 0.5, 4);
  const sRs = norm(rs, -5, 15);
  const sRsAccel = norm(rsAccel, -2, 4);

  const score = sVelo5 * 0.35 + sVelo15 * 0.25 + sRs * 0.2 + sRsAccel * 0.2;
  return clamp(score);
}

// ---------- Momentum ----------
export function computeMomentum(cur: CoinSnapshot, prev?: CoinSnapshot, prev15?: CoinSnapshot): number {
  const p24 = norm(cur.pctChange24h, -8, 20);
  let p5 = 50, p15 = 50;
  if (prev) p5 = norm(((cur.price - prev.price) / prev.price) * 100, -2, 5);
  if (prev15) p15 = norm(((cur.price - prev15.price) / prev15.price) * 100, -3, 8);
  return clamp(p5 * 0.4 + p15 * 0.35 + p24 * 0.25);
}

// ---------- Potential ----------
// Lower-cap (proxy by lower quoteVolume) + funding not-overheated + RS positive
export function computePotential(cur: CoinSnapshot, btcCur?: CoinSnapshot): number {
  // smaller volume → more upside room (capped)
  const liq = Math.log10(Math.max(1e5, cur.quoteVolume24h));
  const sLiq = clamp(100 - norm(liq, 5, 9));   // 1M USD = ~100, 1B USD = ~0
  // funding sweet spot: -0.01% .. +0.02% best; > 0.05% overheated
  const fr = cur.fundingRate * 100; // percent
  const sFund = fr > 0.05 ? clamp(100 - (fr - 0.05) * 1000) : fr < -0.05 ? clamp(60 + fr * 1000) : 100;
  const rs = btcCur ? cur.pctChange24h - btcCur.pctChange24h : 0;
  const sRs = norm(rs, -3, 12);
  return clamp(sLiq * 0.35 + sFund * 0.3 + sRs * 0.35);
}

// ---------- Early Score ----------
export interface EarlyComponents { nms: number; momentum: number; potential: number; }
export function computeEarly(c: EarlyComponents): number {
  return clamp(c.nms * 0.4 + c.momentum * 0.35 + c.potential * 0.25);
}

// ---------- State Engine ----------
export type CoinState = "New Money" | "Building" | "Setup" | "Entry" | "Weakening";

export function classifyState(c: EarlyComponents, prevEarly?: number): CoinState {
  const { nms, momentum, potential } = c;
  const early = computeEarly(c);
  const dropping = prevEarly !== undefined && early < prevEarly - 8;

  if (dropping && momentum < 50) return "Weakening";
  if (nms > 70 && momentum < 55) return "New Money";        // money flowing, price not yet moving
  if (nms > 55 && momentum > 55 && momentum < 75) return "Building";
  if (momentum > 70 && potential > 45 && nms > 50) return "Setup";
  if (momentum > 80 && nms > 60) return "Entry";
  if (early < 35) return "Weakening";
  return "Building";
}

// ---------- Transition Prediction ----------
// Markov-style transition matrix conditioned on (state, momentum trend, regime).
// Returns probabilities for next state in the natural progression.
export interface Transition { to: CoinState | "Stay"; prob: number; }

const BASE_MATRIX: Record<CoinState, Partial<Record<CoinState, number>>> = {
  "New Money": { Building: 0.55, "New Money": 0.30, Weakening: 0.15 },
  "Building":  { Setup: 0.50, Building: 0.30, Weakening: 0.20 },
  "Setup":     { Entry: 0.55, Setup: 0.25, Weakening: 0.20 },
  "Entry":     { Entry: 0.45, Weakening: 0.35, Setup: 0.20 },
  "Weakening": { Weakening: 0.55, Building: 0.25, "New Money": 0.20 },
};

export function predictTransition(state: CoinState, c: EarlyComponents, regime: Regime, prevEarly?: number): Transition[] {
  const base = { ...BASE_MATRIX[state] };
  const early = computeEarly(c);
  const trend = prevEarly !== undefined ? early - prevEarly : 0;
  const mult = regimeMultiplier(regime);

  // Adjust by momentum trend
  for (const k of Object.keys(base) as CoinState[]) {
    const isForward = ["Building", "Setup", "Entry"].includes(k);
    if (isForward) base[k]! *= (1 + Math.max(-0.5, Math.min(0.5, trend / 30))) * mult;
    if (k === "Weakening") base[k]! *= (1 - Math.max(-0.4, Math.min(0.4, trend / 30))) / mult;
  }

  // Normalize
  const total = Object.values(base).reduce((a, b) => a! + b!, 0)!;
  const out: Transition[] = (Object.entries(base) as [CoinState, number][])
    .map(([k, v]) => ({ to: (k === state ? "Stay" : k) as CoinState | "Stay", prob: v / total }));
  out.sort((a, b) => b.prob - a.prob);
  return out;
}



// ---------- Lazy Trade Decision / Relative Strength Override ----------
export type TradeGrade = "A+" | "A" | "B" | "C" | "D";
export type TradeAction = "ENTRY NOW" | "SETUP" | "WATCHLIST" | "NO TRADE";

export interface TradeDecision {
  grade: TradeGrade;
  action: TradeAction;
  finalScore: number;
  rsScore: number;
  inverseStrength: boolean;
  regimeAdjusted: number;
  reasons: string[];
}

export function computeRelativeStrengthScore(cur: CoinSnapshot, btcCur?: CoinSnapshot): number {
  if (!btcCur) return 50;
  const rs = cur.pctChange24h - btcCur.pctChange24h;
  return norm(rs, -4, 14);
}

function topTransitionProb(transitions: Transition[], name: CoinState | "Stay"): number {
  return transitions.find(t => t.to === name)?.prob ?? 0;
}

export function buildTradeDecision(args: {
  snap: CoinSnapshot;
  early: number;
  nms: number;
  momentum: number;
  potential: number;
  state: CoinState;
  transitions: Transition[];
  regime: Regime;
  btcCur?: CoinSnapshot;
  sectorRank?: number;
}): TradeDecision {
  const { snap, early, nms, momentum, potential, state, transitions, regime, btcCur, sectorRank } = args;
  const rsScore = computeRelativeStrengthScore(snap, btcCur);
  const setupProb = topTransitionProb(transitions, "Setup") + topTransitionProb(transitions, "Entry");
  const weakProb = topTransitionProb(transitions, "Weakening");
  const transitionScore = clamp(setupProb * 100 - weakProb * 45 + 35);
  const sectorBonus = sectorRank === 1 ? 10 : sectorRank === 2 ? 7 : sectorRank === 3 ? 4 : 0;

  // 大盤是風險係數，不是硬封鎖。逆勢強幣允許豁免，但不給 A+。
  const inverseStrength = (regime === "Bear" || regime === "Panic") && rsScore >= 82 && nms >= 60 && momentum >= 60;
  const regimeAdj =
    regime === "Bull" ? 12 :
    regime === "Range" ? 0 :
    regime === "Bear" ? (inverseStrength ? -6 : -20) :
    inverseStrength ? -12 : -35;

  const raw = early * 0.32 + nms * 0.22 + momentum * 0.20 + rsScore * 0.16 + transitionScore * 0.10;
  const finalScore = clamp(raw + regimeAdj + sectorBonus);
  const regimeAdjusted = clamp(raw + regimeAdj);

  const badState = state === "Weakening" || weakProb > 0.48;
  let grade: TradeGrade = "D";
  let action: TradeAction = "NO TRADE";

  if (!badState && regime !== "Panic" && finalScore >= 88 && nms >= 68 && momentum >= 70 && setupProb >= 0.55 && !inverseStrength) {
    grade = "A+";
    action = "ENTRY NOW";
  } else if (!badState && finalScore >= 78 && nms >= 55 && momentum >= 58 && setupProb >= 0.42) {
    grade = inverseStrength ? "A" : "A";
    action = "ENTRY NOW";
  } else if (!badState && finalScore >= 64 && (state === "Building" || state === "Setup" || setupProb >= 0.34)) {
    grade = "B";
    action = "SETUP";
  } else if (finalScore >= 48 && state !== "Weakening") {
    grade = "C";
    action = "WATCHLIST";
  }

  const reasons: string[] = [];
  reasons.push(`Regime ${regime}${inverseStrength ? " · RS override" : ""}`);
  reasons.push(`RS ${rsScore.toFixed(0)} · NMS ${nms.toFixed(0)} · MOM ${momentum.toFixed(0)}`);
  reasons.push(`Transition ${(setupProb * 100).toFixed(0)}% setup/entry vs ${(weakProb * 100).toFixed(0)}% weakening`);
  if (sectorBonus > 0) reasons.push(`Sector top ${sectorRank}`);
  if (badState) reasons.push("Weakening risk high");
  if (potential < 45) reasons.push("Potential low / may be late");

  return { grade, action, finalScore, rsScore, inverseStrength, regimeAdjusted, reasons };
}

// ---------- Sector Rotation ----------
export interface SectorRollup {
  sector: Sector;
  score: number;     // 0..100 (avg of top-quartile coins)
  momentum: number;
  nms: number;
  count: number;
  rank: number;
  topCoins: { symbol: string; early: number }[];
}

export function rollupSectors(
  rows: { snap: CoinSnapshot; nms: number; momentum: number; potential: number; early: number }[],
): SectorRollup[] {
  const by: Record<string, typeof rows> = {};
  for (const r of rows) {
    if (!SECTOR_LIST.includes(r.snap.sector)) continue;
    (by[r.snap.sector] ||= []).push(r);
  }
  const out: SectorRollup[] = [];
  for (const sec of SECTOR_LIST) {
    const items = by[sec] ?? [];
    if (items.length === 0) {
      out.push({ sector: sec, score: 0, momentum: 0, nms: 0, count: 0, rank: 0, topCoins: [] });
      continue;
    }
    items.sort((a, b) => b.early - a.early);
    const top = items.slice(0, Math.max(3, Math.ceil(items.length * 0.25)));
    const avg = (key: "early" | "momentum" | "nms") => top.reduce((a, b) => a + b[key], 0) / top.length;
    out.push({
      sector: sec,
      score: avg("early"),
      momentum: avg("momentum"),
      nms: avg("nms"),
      count: items.length,
      rank: 0,
      topCoins: top.slice(0, 3).map(t => ({ symbol: t.snap.symbol, early: t.early })),
    });
  }
  out.sort((a, b) => b.score - a.score).forEach((s, i) => s.rank = i + 1);
  return out;
}
