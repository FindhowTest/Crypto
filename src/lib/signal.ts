import type { Kline, LSRatio, Premium, OIHist } from "./binance";

export type SignalSide = "LONG" | "SHORT" | "NEUTRAL";

export interface TradingSignal {
  side: SignalSide;
  score: number;
  confidence: number;
  title: string;
  summary: string;
  reasons: string[];
  risk: string;
  scores?: {
    longScore: number;
    shortScore: number;
    riskScore: number;
  };
  metrics: {
    rsi?: number;
    emaFast?: number;
    emaSlow?: number;
    priceChangePct?: number;
    volumeRatio?: number;
    oiChangePct?: number;
    fundingPct?: number;
    longShortRatio?: number;
  };
}

function ema(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const out: number[] = [];
  let prev = values[0];
  for (let i = 0; i < values.length; i++) {
    prev = i === 0 ? values[i] : values[i] * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

function rsi(values: number[], period = 14): number | undefined {
  if (values.length <= period) return undefined;
  let gains = 0;
  let losses = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

function pct(a: number, b: number): number | undefined {
  if (!isFinite(a) || !isFinite(b) || b === 0) return undefined;
  return ((a - b) / b) * 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function simpleTickerSignal(priceChangePercent: string, funding?: string): TradingSignal {
  const change = parseFloat(priceChangePercent);
  const fundingPct = funding ? parseFloat(funding) * 100 : 0;
  let score = 0;
  let riskScore = 18;
  const reasons: string[] = [];

  if (change >= 3) { score += 25; reasons.push("24h 漲幅偏強，短線動能偏多"); }
  else if (change <= -3) { score -= 25; reasons.push("24h 跌幅偏大，短線動能偏空"); }
  else { reasons.push("24h 漲跌幅不大，方向暫不明顯"); }

  if (fundingPct > 0.03) { score -= 12; reasons.push("資金費率偏高，多方擁擠，追多風險增加"); }
  else if (fundingPct < -0.03) { score += 12; reasons.push("資金費率偏低，空方擁擠，反彈條件增加"); }

  const side: SignalSide = score >= 18 ? "LONG" : score <= -18 ? "SHORT" : "NEUTRAL";
  return {
    side,
    score,
    confidence: Math.round(clamp(Math.abs(score), 15, 70)),
    title: side === "LONG" ? "偏多" : side === "SHORT" ? "偏空" : "觀望",
    summary: side === "LONG" ? "短線動能偏多，但仍需看 K 線確認。" : side === "SHORT" ? "短線動能偏空，避免逆勢追多。" : "訊號不足，先觀察。",
    reasons,
    risk: "列表訊號只用 24h 漲跌與資金費率，屬於快速篩選，不適合單獨下單。",
    scores: {
      longScore: Math.round(clamp(score + 50, 0, 100)),
      shortScore: Math.round(clamp(50 - score, 0, 100)),
      riskScore: Math.round(clamp(Math.abs(fundingPct) * 900 + Math.abs(change) * 2, 10, 95)),
    },
    metrics: { priceChangePct: change, fundingPct },
  };
}

export function buildTradingSignal(args: {
  klines: Kline[];
  premium?: Premium | null;
  oiHist?: OIHist[];
  topLongShort?: LSRatio[];
  globalLongShort?: LSRatio[];
}): TradingSignal {
  const ks = args.klines.filter((k) => isFinite(k.close));
  const closes = ks.map((k) => k.close);
  const vols = ks.map((k) => k.volume);
  const last = ks[ks.length - 1];
  const prev20 = ks[Math.max(0, ks.length - 21)];
  const e20 = ema(closes, 20).at(-1);
  const e50 = ema(closes, 50).at(-1);
  const lastRsi = rsi(closes, 14);
  const recentVol = vols.slice(-20);
  const avgVol = recentVol.length ? recentVol.reduce((a, b) => a + b, 0) / recentVol.length : 0;
  const volumeRatio = last && avgVol ? last.volume / avgVol : undefined;
  const priceChangePct = last && prev20 ? pct(last.close, prev20.close) : undefined;
  const fundingPct = args.premium ? parseFloat(args.premium.lastFundingRate) * 100 : undefined;
  const oiFirst = args.oiHist?.[0];
  const oiLast = args.oiHist?.at(-1);
  const oiChangePct = oiFirst && oiLast ? pct(parseFloat(oiLast.sumOpenInterest), parseFloat(oiFirst.sumOpenInterest)) : undefined;
  const latestTop = args.topLongShort?.at(-1);
  const latestGlobal = args.globalLongShort?.at(-1);
  const longShortRatio = latestTop ? parseFloat(latestTop.longShortRatio) : latestGlobal ? parseFloat(latestGlobal.longShortRatio) : undefined;

  let score = 0;
  let riskScore = 20;
  const reasons: string[] = [];

  if (e20 != null && e50 != null) {
    if (e20 > e50) { score += 24; reasons.push("EMA20 高於 EMA50，趨勢結構偏多"); }
    else { score -= 24; reasons.push("EMA20 低於 EMA50，趨勢結構偏空"); }
  }

  if (lastRsi != null) {
    if (lastRsi >= 55 && lastRsi <= 72) { score += 16; reasons.push(`RSI ${lastRsi.toFixed(1)}，多方動能仍在可接受區間`); }
    else if (lastRsi > 75) { score -= 10; riskScore += 18; reasons.push(`RSI ${lastRsi.toFixed(1)} 過熱，追多風險升高`); }
    else if (lastRsi <= 45 && lastRsi >= 28) { score -= 16; reasons.push(`RSI ${lastRsi.toFixed(1)}，空方動能較強`); }
    else if (lastRsi < 25) { score += 10; riskScore += 14; reasons.push(`RSI ${lastRsi.toFixed(1)} 過冷，短線反彈機率增加`); }
  }

  if (priceChangePct != null) {
    if (priceChangePct > 1.2) { score += 14; reasons.push(`近 20 根 K 線上漲 ${priceChangePct.toFixed(2)}%，價格動能偏多`); }
    else if (priceChangePct < -1.2) { score -= 14; reasons.push(`近 20 根 K 線下跌 ${priceChangePct.toFixed(2)}%，價格動能偏空`); }
  }

  if (volumeRatio != null && volumeRatio >= 1.4) {
    riskScore += Math.min(16, (volumeRatio - 1) * 8);
    if (priceChangePct != null && priceChangePct >= 0) { score += 10; reasons.push("成交量高於近期平均，且價格上行，買盤確認度提高"); }
    else if (priceChangePct != null) { score -= 10; reasons.push("成交量高於近期平均，且價格下行，賣壓確認度提高"); }
  }

  if (oiChangePct != null) {
    if (oiChangePct > 3 && priceChangePct != null && priceChangePct > 0) { score += 12; reasons.push(`OI 增加 ${oiChangePct.toFixed(2)}%，價格同步上行，偏多增倉`); }
    else if (oiChangePct > 3 && priceChangePct != null && priceChangePct < 0) { score -= 12; reasons.push(`OI 增加 ${oiChangePct.toFixed(2)}%，價格同步下行，偏空增倉`); }
    else if (oiChangePct < -3) { reasons.push(`OI 下降 ${Math.abs(oiChangePct).toFixed(2)}%，部分倉位離場，趨勢延續性需保守看待`); }
  }

  if (fundingPct != null) {
    if (fundingPct > 0.06) { score -= 10; riskScore += 18; reasons.push(`Funding ${fundingPct.toFixed(4)}% 偏高，多方擁擠，容易回調`); }
    else if (fundingPct < -0.04) { score += 10; riskScore += 12; reasons.push(`Funding ${fundingPct.toFixed(4)}% 偏低，空方擁擠，容易反彈`); }
  }

  if (longShortRatio != null) {
    if (longShortRatio > 1.35) { score -= 8; riskScore += 12; reasons.push(`多空比 ${longShortRatio.toFixed(2)} 偏多擁擠，追多需小心`); }
    else if (longShortRatio < 0.75) { score += 8; riskScore += 10; reasons.push(`多空比 ${longShortRatio.toFixed(2)} 偏空擁擠，軋空機率增加`); }
  }

  const side: SignalSide = score >= 28 ? "LONG" : score <= -28 ? "SHORT" : "NEUTRAL";
  const longScore = Math.round(clamp(50 + score, 0, 100));
  const shortScore = Math.round(clamp(50 - score, 0, 100));
  riskScore = Math.round(clamp(riskScore + Math.max(0, Math.abs(score) - 55) * 0.35, 5, 100));
  const confidence = Math.round(clamp(Math.abs(score), 20, 92));
  return {
    side,
    score: Math.round(score),
    confidence,
    title: side === "LONG" ? "偏多訊號" : side === "SHORT" ? "偏空訊號" : "觀望訊號",
    summary: side === "LONG"
      ? "目前多方條件較完整，可等待回踩支撐或突破確認。"
      : side === "SHORT"
        ? "目前空方條件較完整，可等待反彈壓力或跌破確認。"
        : "多空條件沒有明顯優勢，建議先等待方向確認。",
    reasons: reasons.length ? reasons : ["資料不足或各指標互相抵消，暫不給明確方向。"],
    risk: "這是行情輔助訊號，不是保證獲利。下單前仍要搭配停損、倉位控管與更高週期趨勢。",
    scores: { longScore, shortScore, riskScore },
    metrics: { rsi: lastRsi, emaFast: e20, emaSlow: e50, priceChangePct, volumeRatio, oiChangePct, fundingPct, longShortRatio },
  };
}
