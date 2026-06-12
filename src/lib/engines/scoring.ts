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
  openPrice: number;
  highPrice: number;
  lowPrice: number;
  pctChange24h: number;
  quoteVolume24h: number;
  fundingRate: number;
  markPrice: number;
  ts: number;
}

export function buildSnapshots(tickers: Ticker24h[], premiums: PremiumIndex[]): CoinSnapshot[] {
  const pmap = new Map(premiums.map((p) => [p.symbol, p]));
  return tickers
    .filter((t) => t.symbol.endsWith("USDT") && pmap.has(t.symbol))
    .map((t) => {
      const p = pmap.get(t.symbol)!;
      return {
        symbol: t.symbol,
        base: t.symbol.replace(/USDT$/, ""),
        sector: sectorOf(t.symbol),
        price: +t.lastPrice,
        openPrice: +t.openPrice,
        highPrice: +t.highPrice,
        lowPrice: +t.lowPrice,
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
  prev?: CoinSnapshot; // ~5m ago
  prev15?: CoinSnapshot; // ~15m ago
  btcCur?: CoinSnapshot;
  btcPrev?: CoinSnapshot;
}

export function computeNms({ cur, prev, prev15, btcCur, btcPrev }: NmsInput): number {
  // Without prior we estimate from 24h volume vs typical (use 1.0 baseline)
  let velo5 = 0,
    velo15 = 0;
  if (prev) {
    const dt = Math.max(1, (cur.ts - prev.ts) / 1000);
    // Volume rate is 24h rolling so delta over dt ~ flow
    const dq = cur.quoteVolume24h - prev.quoteVolume24h;
    velo5 = dq / dt; // USD/sec recent
    const expected = cur.quoteVolume24h / 86400; // avg USD/sec over 24h
    if (expected > 0) velo5 = velo5 / expected; // ratio
  }
  if (prev15) {
    const dt = Math.max(1, (cur.ts - prev15.ts) / 1000);
    const dq = cur.quoteVolume24h - prev15.quoteVolume24h;
    const expected = cur.quoteVolume24h / 86400;
    if (expected > 0) velo15 = dq / dt / expected;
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
  const sVelo5 = norm(velo5, 0.5, 6); // 1x = no acceleration, 6x = strong
  const sVelo15 = norm(velo15, 0.5, 4);
  const sRs = norm(rs, -5, 15);
  const sRsAccel = norm(rsAccel, -2, 4);

  const score = sVelo5 * 0.35 + sVelo15 * 0.25 + sRs * 0.2 + sRsAccel * 0.2;
  return clamp(score);
}

// ---------- Momentum ----------
export function computeMomentum(
  cur: CoinSnapshot,
  prev?: CoinSnapshot,
  prev15?: CoinSnapshot,
): number {
  const p24 = norm(cur.pctChange24h, -8, 20);
  let p5 = 50,
    p15 = 50;
  if (prev) p5 = norm(((cur.price - prev.price) / prev.price) * 100, -2, 5);
  if (prev15) p15 = norm(((cur.price - prev15.price) / prev15.price) * 100, -3, 8);
  return clamp(p5 * 0.4 + p15 * 0.35 + p24 * 0.25);
}

// ---------- Potential ----------
// Lower-cap (proxy by lower quoteVolume) + funding not-overheated + RS positive
export function computePotential(cur: CoinSnapshot, btcCur?: CoinSnapshot): number {
  // smaller volume → more upside room (capped)
  const liq = Math.log10(Math.max(1e5, cur.quoteVolume24h));
  const sLiq = clamp(100 - norm(liq, 5, 9)); // 1M USD = ~100, 1B USD = ~0
  // funding sweet spot: -0.01% .. +0.02% best; > 0.05% overheated
  const fr = cur.fundingRate * 100; // percent
  const sFund =
    fr > 0.05 ? clamp(100 - (fr - 0.05) * 1000) : fr < -0.05 ? clamp(60 + fr * 1000) : 100;
  const rs = btcCur ? cur.pctChange24h - btcCur.pctChange24h : 0;
  const sRs = norm(rs, -3, 12);
  return clamp(sLiq * 0.35 + sFund * 0.3 + sRs * 0.35);
}


// ---------- Breakout / Future / Explosion (Truth Mode, free public data) ----------
// These scores use only Binance public data + optional free alt-flow data.
// No whale/holder/chain metric is fabricated. Missing unavailable data is treated as neutral.
export interface AltFlowLite {
  score: number; // 0..100
  btcDominance?: number;
  ethDominance?: number;
  source?: string;
}

export function computeResistanceDistanceScore(cur: CoinSnapshot): number {
  const range = Math.max(1e-12, cur.highPrice - cur.lowPrice);
  const distanceToHigh = Math.max(0, cur.highPrice - cur.price) / range;
  // Near high but not too extended = better breakout proximity.
  return clamp(100 - distanceToHigh * 140);
}

export function computeTrendQuality(cur: CoinSnapshot): number {
  const fromOpen = cur.openPrice > 0 ? ((cur.price - cur.openPrice) / cur.openPrice) * 100 : 0;
  const range = Math.max(1e-12, cur.highPrice - cur.lowPrice);
  const closeLocation = (cur.price - cur.lowPrice) / range;
  return clamp(norm(fromOpen, -4, 10) * 0.45 + closeLocation * 100 * 0.55);
}

export function computeBreakoutScore(args: {
  cur: CoinSnapshot;
  nms: number;
  btcCur?: CoinSnapshot;
  prev?: CoinSnapshot;
  btcPrev?: CoinSnapshot;
}): number {
  const { cur, nms, btcCur, prev, btcPrev } = args;
  const compression = computePriceCompression(cur);
  const volumeExpansion = nms;
  const resistanceDistance = computeResistanceDistanceScore(cur);
  let rsAccel = computeRelativeStrengthScore(cur, btcCur);
  if (btcCur && btcPrev && prev) {
    const myDelta = ((cur.price - prev.price) / prev.price) * 100;
    const btcDelta = ((btcCur.price - btcPrev.price) / btcPrev.price) * 100;
    rsAccel = norm(myDelta - btcDelta, -1.5, 4.5);
  }
  const trendQuality = computeTrendQuality(cur);
  return clamp(
    compression * 0.35 +
      volumeExpansion * 0.25 +
      resistanceDistance * 0.2 +
      rsAccel * 0.1 +
      trendQuality * 0.1,
  );
}

export function computeCurrentStrength(args: {
  cur: CoinSnapshot;
  momentum: number;
  btcCur?: CoinSnapshot;
}): number {
  const { cur, momentum, btcCur } = args;
  const rs = computeRelativeStrengthScore(cur, btcCur);
  const trend = computeTrendQuality(cur);
  return clamp(momentum * 0.4 + rs * 0.35 + trend * 0.25);
}

export function computeFutureProbabilityV2(args: {
  smartMoney: number;
  breakout: number;
  rsScore: number;
  altFlow?: AltFlowLite;
  regime: Regime;
  sectorRank?: number;
  patternWinRate?: number;
}): number {
  const { smartMoney, breakout, rsScore, altFlow, regime, sectorRank } = args;
  const pattern = args.patternWinRate ?? 50;
  const regimeScore = regime === "Bull" ? 85 : regime === "Range" ? 62 : regime === "Bear" ? 42 : 25;
  const sectorFlow = sectorRank === 1 ? 90 : sectorRank === 2 ? 78 : sectorRank === 3 ? 68 : sectorRank ? 55 : 50;
  const alt = altFlow?.score ?? 50;
  // Free-data version: future probability avoids fake holder/whale inputs.
  return clamp(
    smartMoney * 0.28 +
      breakout * 0.23 +
      alt * 0.15 +
      rsScore * 0.14 +
      pattern * 0.1 +
      sectorFlow * 0.07 +
      regimeScore * 0.03,
  );
}

export function computeExplosionScore(args: {
  cur: CoinSnapshot;
  nms: number;
  breakout: number;
  rsScore: number;
}): number {
  const { cur, nms, breakout, rsScore } = args;
  const compression = computePriceCompression(cur);
  const surge = nms;
  const latePenalty = cur.pctChange24h > 15 ? 25 : cur.pctChange24h > 9 ? 12 : 0;
  return clamp(surge * 0.35 + breakout * 0.25 + compression * 0.2 + rsScore * 0.2 - latePenalty);
}

// ---------- Smart Money Score ----------
// Pre-pump detector: looks for money entering before price has already run.
// This intentionally rewards accumulation/compression and penalizes overheated 24h moves.
export interface SmartMoneyComponents {
  oiAccel: number; // 0..100; neutral unless real OI history is supplied
  volumeAccel: number; // 0..100 real Binance volume acceleration
  rsAccel: number; // 0..100 real relative-strength acceleration
  fundingQuality: number; // 0..100
  priceCompression: number; // 0..100, high = price has not run too far yet
}

export function computePriceCompression(cur: CoinSnapshot): number {
  // Best candidates have not already run 15%~30% in 24h.
  const absMove = Math.abs(cur.pctChange24h);
  if (cur.pctChange24h > 18) return 10;
  if (cur.pctChange24h > 12) return 30;
  if (cur.pctChange24h > 8) return 55;
  if (cur.pctChange24h > 4) return 85;
  if (cur.pctChange24h >= -4) return 100;
  return 65; // falling but not necessarily invalid; let RS/NMS decide
}

export function computeFundingQuality(cur: CoinSnapshot): number {
  const fr = cur.fundingRate * 100; // percent
  if (fr > 0.08) return 15;
  if (fr > 0.05) return 40;
  if (fr > 0.025) return 70;
  if (fr >= -0.03) return 100;
  if (fr >= -0.08) return 75;
  return 45;
}

export function computeSmartMoneyScore(args: {
  cur: CoinSnapshot;
  nms: number;
  momentum: number;
  btcCur?: CoinSnapshot;
  prev?: CoinSnapshot;
  btcPrev?: CoinSnapshot;
  oiAccel?: number;
}): { score: number; components: SmartMoneyComponents } {
  const { cur, nms, momentum, btcCur, prev, btcPrev } = args;
  const fundingQuality = computeFundingQuality(cur);
  const priceCompression = computePriceCompression(cur);
  const rsScore = computeRelativeStrengthScore(cur, btcCur);

  let rsAccelScore = rsScore;
  if (btcCur && btcPrev && prev) {
    const myDelta = ((cur.price - prev.price) / prev.price) * 100;
    const btcDelta = ((btcCur.price - btcPrev.price) / btcPrev.price) * 100;
    rsAccelScore = norm(myDelta - btcDelta, -1.5, 4.5);
  }

  // Truth Mode: use real Binance OI history when supplied; otherwise neutral at 50.
  const oiAccel = args.oiAccel ?? 50;
  const volumeAccel = nms;

  // Smart Money emphasizes real observable flow before price runs.
  const latePenalty = cur.pctChange24h > 12 || momentum > 88 ? 22 : cur.pctChange24h > 8 ? 12 : 0;
  const score = clamp(
    oiAccel * 0.3 +
      volumeAccel * 0.25 +
      rsAccelScore * 0.2 +
      fundingQuality * 0.15 +
      priceCompression * 0.1 -
      latePenalty,
  );

  return {
    score,
    components: { oiAccel, volumeAccel, rsAccel: rsAccelScore, fundingQuality, priceCompression },
  };
}

// ---------- Early Score ----------
export interface EarlyComponents {
  nms: number;
  momentum: number;
  potential: number;
}
export function computeEarly(c: EarlyComponents): number {
  // V22: Early Score is now pre-pump oriented. Momentum is useful,
  // but too much momentum often means the move already started.
  return clamp(c.nms * 0.5 + c.potential * 0.3 + c.momentum * 0.2);
}

// ---------- State Engine ----------
export type CoinState = "New Money" | "Building" | "Setup" | "Entry" | "Weakening";

export function classifyState(c: EarlyComponents, prevEarly?: number): CoinState {
  const { nms, momentum, potential } = c;
  const early = computeEarly(c);
  const dropping = prevEarly !== undefined && early < prevEarly - 8;

  if (dropping && momentum < 50) return "Weakening";
  if (nms > 70 && momentum < 55) return "New Money"; // money flowing, price not yet moving
  if (nms > 55 && momentum > 55 && momentum < 75) return "Building";
  if (momentum > 70 && potential > 45 && nms > 50) return "Setup";
  if (momentum > 80 && nms > 60) return "Entry";
  if (early < 35) return "Weakening";
  return "Building";
}

// ---------- Transition Prediction ----------
// Markov-style transition matrix conditioned on (state, momentum trend, regime).
// Returns probabilities for next state in the natural progression.
export interface Transition {
  to: CoinState | "Stay";
  prob: number;
}

const BASE_MATRIX: Record<CoinState, Partial<Record<CoinState, number>>> = {
  "New Money": { Building: 0.55, "New Money": 0.3, Weakening: 0.15 },
  Building: { Setup: 0.5, Building: 0.3, Weakening: 0.2 },
  Setup: { Entry: 0.55, Setup: 0.25, Weakening: 0.2 },
  Entry: { Entry: 0.45, Weakening: 0.35, Setup: 0.2 },
  Weakening: { Weakening: 0.55, Building: 0.25, "New Money": 0.2 },
};

export function predictTransition(
  state: CoinState,
  c: EarlyComponents,
  regime: Regime,
  prevEarly?: number,
): Transition[] {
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
  const out: Transition[] = (Object.entries(base) as [CoinState, number][]).map(([k, v]) => ({
    to: (k === state ? "Stay" : k) as CoinState | "Stay",
    prob: v / total,
  }));
  out.sort((a, b) => b.prob - a.prob);
  return out;
}

// ---------- Lazy Trade Decision / Relative Strength Override ----------
export type TradeGrade = "A+" | "A" | "B" | "C" | "D";
export type TradeAction = "ENTRY NOW" | "SETUP" | "SMART MONEY" | "WATCHLIST" | "NO TRADE";

export interface TradeDecision {
  grade: TradeGrade;
  action: TradeAction;
  finalScore: number;
  rsScore: number;
  inverseStrength: boolean;
  regimeAdjusted: number;
  reasons: string[];
  smartMoneyScore: number;
  futureProbability: number;
  explosionScore: number;
  currentStrength: number;
  patternWinRate: number;
  signal: "STRONG BUY" | "BUY" | "WATCH" | "REDUCE" | "STRONG SELL";
  confidence: number;
}

export interface ExitRisk {
  score: number;
  action: "HOLD" | "WATCH" | "REDUCE" | "EXIT";
  reasons: string[];
}

export function computeRelativeStrengthScore(cur: CoinSnapshot, btcCur?: CoinSnapshot): number {
  if (!btcCur) return 50;
  const rs = cur.pctChange24h - btcCur.pctChange24h;
  return norm(rs, -4, 14);
}

function topTransitionProb(transitions: Transition[], name: CoinState | "Stay"): number {
  return transitions.find((t) => t.to === name)?.prob ?? 0;
}

export function buildTradeDecision(args: {
  snap: CoinSnapshot;
  early: number;
  nms: number;
  momentum: number;
  potential: number;
  smartMoney: number;
  breakoutScore?: number;
  futureProbability?: number;
  explosionScore?: number;
  currentStrength?: number;
  state: CoinState;
  transitions: Transition[];
  regime: Regime;
  btcCur?: CoinSnapshot;
  sectorRank?: number;
  altFlow?: AltFlowLite;
  patternWinRate?: number;
}): TradeDecision {
  const {
    snap,
    early,
    nms,
    momentum,
    potential,
    smartMoney,
    state,
    transitions,
    regime,
    btcCur,
    sectorRank,
  } = args;
  const rsScore = computeRelativeStrengthScore(snap, btcCur);
  const breakoutScore = args.breakoutScore ?? computeBreakoutScore({ cur: snap, nms, btcCur });
  const currentStrength = args.currentStrength ?? computeCurrentStrength({ cur: snap, momentum, btcCur });
  const patternWinRate = args.patternWinRate ?? 50;
  const futureProbability = args.futureProbability ?? computeFutureProbabilityV2({ smartMoney, breakout: breakoutScore, rsScore, altFlow: args.altFlow, regime, sectorRank, patternWinRate });
  const explosionScore = args.explosionScore ?? computeExplosionScore({ cur: snap, nms, breakout: breakoutScore, rsScore });
  const setupProb =
    topTransitionProb(transitions, "Setup") + topTransitionProb(transitions, "Entry");
  const weakProb = topTransitionProb(transitions, "Weakening");
  const transitionScore = clamp(setupProb * 100 - weakProb * 45 + 35);
  const sectorBonus = sectorRank === 1 ? 10 : sectorRank === 2 ? 7 : sectorRank === 3 ? 4 : 0;

  // 大盤是風險係數，不是硬封鎖。逆勢強幣允許豁免，但不給 A+。
  const inverseStrength =
    (regime === "Bear" || regime === "Panic") && rsScore >= 82 && smartMoney >= 68 && nms >= 58;
  const regimeAdj =
    regime === "Bull"
      ? 12
      : regime === "Range"
        ? 0
        : regime === "Bear"
          ? inverseStrength
            ? -6
            : -20
          : inverseStrength
            ? -12
            : -35;

  // V31 Truth Mode ranking: prioritize next-step probability over current strength.
  const raw =
    futureProbability * 0.38 +
    explosionScore * 0.23 +
    transitionScore * 0.14 +
    patternWinRate * 0.1 +
    rsScore * 0.08 +
    smartMoney * 0.07;
  const finalScore = clamp(raw + regimeAdj * 0.6 + sectorBonus);
  const regimeAdjusted = clamp(raw + regimeAdj * 0.6);

  const badState = state === "Weakening" || weakProb > 0.48;
  let grade: TradeGrade = "D";
  let action: TradeAction = "NO TRADE";

  const notAlreadyRunning = snap.pctChange24h < 10 && momentum < 82;
  const confidence = clamp(
    Math.max(futureProbability, explosionScore) * 0.45 +
      (100 - Math.abs(futureProbability - explosionScore)) * 0.2 +
      transitionScore * 0.2 +
      rsScore * 0.15,
  );

  let signal: TradeDecision["signal"] = "WATCH";
  if (weakProb >= 0.55 || args.snap.pctChange24h < -12) signal = "STRONG SELL";
  else if (args.snap.pctChange24h < -6 || confidence < 35) signal = "REDUCE";
  else if (futureProbability >= 78 && explosionScore >= 75 && confidence >= 65 && !badState) signal = "STRONG BUY";
  else if (futureProbability >= 68 && explosionScore >= 62 && confidence >= 55 && !badState) signal = "BUY";

  if (signal === "STRONG BUY" && finalScore >= 80 && setupProb >= 0.38) {
    grade = inverseStrength ? "A" : "A+";
    action = "ENTRY NOW";
  } else if (signal === "BUY" && finalScore >= 68) {
    grade = "A";
    action = "ENTRY NOW";
  } else if (!badState && futureProbability >= 64 && explosionScore >= 58 && notAlreadyRunning) {
    grade = "B";
    action = "SMART MONEY";
  } else if (!badState && (futureProbability >= 56 || setupProb >= 0.34 || state === "Setup")) {
    grade = "B";
    action = "SETUP";
  } else if ((finalScore >= 45 || smartMoney >= 55) && state !== "Weakening") {
    grade = "C";
    action = "WATCHLIST";
  }

  const reasons: string[] = [];
  reasons.push(`Regime ${regime}${inverseStrength ? " · RS override" : ""}`);
  reasons.push(
    `Future ${futureProbability.toFixed(0)} · Explosion ${explosionScore.toFixed(0)} · Pattern ${patternWinRate.toFixed(0)} · Current ${currentStrength.toFixed(0)} · RS ${rsScore.toFixed(0)}`,
  );
  reasons.push(
    `Transition ${(setupProb * 100).toFixed(0)}% setup/entry vs ${(weakProb * 100).toFixed(0)}% weakening`,
  );
  if (sectorBonus > 0) reasons.push(`Sector top ${sectorRank}`);
  if (badState) reasons.push("Weakening risk high");
  if (smartMoney >= 72 && snap.pctChange24h < 8)
    reasons.push("Smart Money:資金先進、價格未明顯反應");
  if (potential < 45) reasons.push("Potential low / may be late");
  if (snap.pctChange24h > 12) reasons.push("24h move already extended");

  return {
    grade,
    action,
    finalScore,
    rsScore,
    inverseStrength,
    regimeAdjusted,
    reasons,
    smartMoneyScore: smartMoney,
    futureProbability,
    explosionScore,
    currentStrength,
    patternWinRate,
    signal,
    confidence,
  };
}


// ---------- Exit Engine ----------
// Detects giant-volume pullback / distribution risk. This is intentionally simple
// because it runs on the full 600+ symbol scan using only ticker + cached snapshot data.
export function computeExitRisk(args: {
  cur: CoinSnapshot;
  prev?: CoinSnapshot;
  btcCur?: CoinSnapshot;
  btcPrev?: CoinSnapshot;
  state: CoinState;
  momentum: number;
  nms: number;
  smartMoney: number;
}): ExitRisk {
  const { cur, prev, btcCur, btcPrev, state, momentum, nms, smartMoney } = args;
  let priceDelta = 0;
  let btcDelta = 0;
  let volumeFlowRatio = 0;

  if (prev) {
    priceDelta = ((cur.price - prev.price) / prev.price) * 100;
    const dt = Math.max(1, (cur.ts - prev.ts) / 1000);
    const dq = cur.quoteVolume24h - prev.quoteVolume24h;
    const expected = cur.quoteVolume24h / 86400;
    volumeFlowRatio = expected > 0 ? Math.max(0, dq / dt / expected) : 0;
  }
  if (btcCur && btcPrev) btcDelta = ((btcCur.price - btcPrev.price) / btcPrev.price) * 100;

  const volumeExhaustion = norm(volumeFlowRatio, 1.5, 8);
  const pullbackAfterSpike = volumeExhaustion > 70 && priceDelta < -0.8 ? 100 : volumeExhaustion > 55 && priceDelta < 0 ? 70 : 20;
  const fundingOverheat = cur.fundingRate * 100 > 0.08 ? 100 : cur.fundingRate * 100 > 0.05 ? 70 : cur.fundingRate * 100 > 0.025 ? 35 : 10;
  const rsWeakening = priceDelta - btcDelta < -1.2 ? 85 : priceDelta - btcDelta < -0.4 ? 55 : 15;
  const structureBreak = state === "Weakening" ? 95 : momentum < 35 && nms < 45 ? 70 : 20;
  const smartMoneyFade = smartMoney < 35 && momentum < 45 ? 70 : 15;

  const score = clamp(
    pullbackAfterSpike * 0.28 +
      volumeExhaustion * 0.18 +
      fundingOverheat * 0.18 +
      rsWeakening * 0.16 +
      structureBreak * 0.14 +
      smartMoneyFade * 0.06,
  );

  let action: ExitRisk["action"] = "HOLD";
  if (score >= 90) action = "EXIT";
  else if (score >= 75) action = "REDUCE";
  else if (score >= 55) action = "WATCH";

  const reasons: string[] = [];
  if (pullbackAfterSpike >= 70) reasons.push("巨量後回撤風險");
  if (fundingOverheat >= 70) reasons.push("Funding 過熱");
  if (rsWeakening >= 55) reasons.push("相對 BTC 轉弱");
  if (structureBreak >= 70) reasons.push("結構轉弱");
  if (reasons.length === 0) reasons.push("未見明顯出場警訊");
  return { score, action, reasons };
}

// ---------- Sector Rotation ----------
export interface SectorRollup {
  sector: Sector;
  score: number; // 0..100 (avg of top-quartile coins)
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
    const avg = (key: "early" | "momentum" | "nms") =>
      top.reduce((a, b) => a + b[key], 0) / top.length;
    out.push({
      sector: sec,
      score: avg("early"),
      momentum: avg("momentum"),
      nms: avg("nms"),
      count: items.length,
      rank: 0,
      topCoins: top.slice(0, 3).map((t) => ({ symbol: t.snap.symbol, early: t.early })),
    });
  }
  out.sort((a, b) => b.score - a.score).forEach((s, i) => (s.rank = i + 1));
  return out;
}
