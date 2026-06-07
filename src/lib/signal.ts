import type { Kline, LSRatio, Premium, OIHist } from "./binance";

export type SignalSide = "LONG" | "SHORT" | "NEUTRAL";
export type SignalGrade = "A+" | "A" | "B" | "C" | "WAIT";
export type OIPhase = "新多增倉" | "新空增倉" | "空單回補" | "多單止損/去槓桿" | "OI中性";

export interface TimeframeSignal {
  interval: string;
  direction: SignalSide;
  score: number;
  rsi?: number;
  priceChangePct?: number;
  volumeRatio?: number;
  trend: "UP" | "DOWN" | "RANGE";
}

export interface TradingSignal {
  side: SignalSide;
  grade: SignalGrade;
  score: number;
  confidence: number;
  title: string;
  summary: string;
  reasons: string[];
  warnings: string[];
  risk: string;
  scores?: {
    longScore: number;
    shortScore: number;
    riskScore: number;
    signalStrength: number;
    pumpScore: number;
    trendScore: number;
    volumeScore: number;
    oiScore: number;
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
    signalStrength?: number;
    pumpScore?: number;
    oiPhase?: OIPhase;
    multiAgree?: number;
  };
  timeframes?: TimeframeSignal[];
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

function avg(nums: number[]): number {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
}

function recentHigh(ks: Kline[], lookback: number): number | undefined {
  const tail = ks.slice(-lookback - 1, -1);
  return tail.length ? Math.max(...tail.map((k) => k.high)) : undefined;
}

function recentLow(ks: Kline[], lookback: number): number | undefined {
  const tail = ks.slice(-lookback - 1, -1);
  return tail.length ? Math.min(...tail.map((k) => k.low)) : undefined;
}

function candleBodyPct(k?: Kline): number {
  if (!k || !k.open) return 0;
  return Math.abs(((k.close - k.open) / k.open) * 100);
}

function isBullishOiPhase(phase: OIPhase): boolean {
  return phase === "新多增倉" || phase === "空單回補";
}

function isBearishOiPhase(phase: OIPhase): boolean {
  return phase === "新空增倉" || phase === "多單止損/去槓桿";
}

function analyzeTimeframe(interval: string, klines: Kline[]): TimeframeSignal {
  const ks = klines.filter((k) => isFinite(k.close));
  const closes = ks.map((k) => k.close);
  const vols = ks.map((k) => k.volume);
  const last = ks.at(-1);
  const base = ks[Math.max(0, ks.length - 21)];
  const e20 = ema(closes, 20).at(-1);
  const e50 = ema(closes, 50).at(-1);
  const lastRsi = rsi(closes, 14);
  const recentAvgVol = avg(vols.slice(-21, -1));
  const volumeRatio = last && recentAvgVol ? last.volume / recentAvgVol : undefined;
  const priceChangePct = last && base ? pct(last.close, base.close) : undefined;

  let score = 0;
  if (e20 != null && e50 != null) score += e20 > e50 ? 22 : -22;
  if (priceChangePct != null) {
    if (priceChangePct > 1.0) score += 18;
    else if (priceChangePct < -1.0) score -= 18;
  }
  const high20 = recentHigh(ks, 20);
  const low20 = recentLow(ks, 20);
  const high50 = recentHigh(ks, 50);
  const low50 = recentLow(ks, 50);
  const breakout20 = last != null && high20 != null && last.close > high20;
  const breakdown20 = last != null && low20 != null && last.close < low20;
  const breakout50 = last != null && high50 != null && last.close > high50;
  const breakdown50 = last != null && low50 != null && last.close < low50;
  if (breakout50) score += 22;
  else if (breakout20) score += 14;
  if (breakdown50) score -= 22;
  else if (breakdown20) score -= 14;

  if (lastRsi != null) {
    if (lastRsi >= 54 && lastRsi <= 68) score += 12;
    else if (lastRsi > 74) score -= 8;
    else if (lastRsi <= 46 && lastRsi >= 32) score -= 12;
    else if (lastRsi < 28) score += 6;
  }
  if (volumeRatio != null && volumeRatio >= 1.2 && priceChangePct != null) {
    score += priceChangePct >= 0 ? 8 : -8;
  }

  const direction: SignalSide = score >= 24 ? "LONG" : score <= -24 ? "SHORT" : "NEUTRAL";
  const trend = e20 != null && e50 != null ? (e20 > e50 ? "UP" : "DOWN") : "RANGE";
  return {
    interval,
    direction,
    score: Math.round(score),
    rsi: lastRsi,
    priceChangePct,
    volumeRatio,
    trend,
  };
}

function calcOiPhase(priceChangePct?: number, oiChangePct?: number): OIPhase {
  if (priceChangePct == null || oiChangePct == null || Math.abs(oiChangePct) < 1.5) return "OI中性";
  if (priceChangePct > 0 && oiChangePct > 0) return "新多增倉";
  if (priceChangePct < 0 && oiChangePct > 0) return "新空增倉";
  if (priceChangePct > 0 && oiChangePct < 0) return "空單回補";
  return "多單止損/去槓桿";
}

export function simpleTickerSignal(
  priceChangePercent: string,
  funding?: string,
  quoteVolume?: string,
): TradingSignal {
  const change = parseFloat(priceChangePercent);
  const fundingPct = funding ? parseFloat(funding) * 100 : 0;
  const quoteVol = quoteVolume ? parseFloat(quoteVolume) : 0;
  let raw = 0;
  let riskScore = 20;
  const reasons: string[] = [];
  const warnings: string[] = [];

  if (change >= 6) {
    raw += 32;
    reasons.push("24h 漲幅強，短線動能偏多");
    riskScore += 10;
  } else if (change >= 3) {
    raw += 20;
    reasons.push("24h 漲幅偏強，短線動能偏多");
  } else if (change <= -6) {
    raw -= 32;
    reasons.push("24h 跌幅強，短線動能偏空");
    riskScore += 10;
  } else if (change <= -3) {
    raw -= 20;
    reasons.push("24h 跌幅偏大，短線動能偏空");
  } else {
    reasons.push("24h 漲跌幅不大，方向暫不明顯");
  }

  if (fundingPct > 0.06) {
    raw -= 14;
    riskScore += 20;
    warnings.push("Funding 偏高，多方擁擠，追多容易被洗");
  } else if (fundingPct > 0.03) {
    raw -= 8;
    riskScore += 10;
    warnings.push("Funding 略高，追多要降槓桿");
  } else if (fundingPct < -0.04) {
    raw += 12;
    riskScore += 12;
    warnings.push("Funding 偏低，空方擁擠，可能軋空");
  }

  const volumeScore =
    quoteVol >= 500_000_000 ? 80 : quoteVol >= 150_000_000 ? 58 : quoteVol >= 50_000_000 ? 38 : 18;
  if (volumeScore < 35) warnings.push("成交額偏低，訊號容易失真");

  const signalStrength = Math.round(
    clamp(Math.abs(raw) * 0.8 + volumeScore * 0.25 - riskScore * 0.15, 0, 100),
  );
  const side: SignalSide =
    signalStrength >= 45 && raw >= 22
      ? "LONG"
      : signalStrength >= 45 && raw <= -22
        ? "SHORT"
        : "NEUTRAL";
  const grade: SignalGrade =
    side === "NEUTRAL"
      ? "WAIT"
      : signalStrength >= 88 && riskScore <= 55
        ? "A+"
        : signalStrength >= 78 && riskScore <= 70
          ? "A"
          : signalStrength >= 62
            ? "B"
            : "C";
  const title = side === "LONG" ? `${grade}級偏多` : side === "SHORT" ? `${grade}級偏空` : "觀望";

  return {
    side,
    grade,
    score: Math.round(raw),
    confidence: Math.round(clamp(signalStrength, 15, 85)),
    title,
    summary:
      side === "LONG"
        ? "列表快速篩選偏多，需進明細頁確認多週期、OI、量能。"
        : side === "SHORT"
          ? "列表快速篩選偏空，需進明細頁確認是否真空頭增倉。"
          : "列表條件不足，先觀察。",
    reasons,
    warnings,
    risk: "列表訊號只用 24h 漲跌、Funding、成交額快速過濾，不適合單獨下單。",
    scores: {
      longScore: Math.round(clamp(50 + raw, 0, 100)),
      shortScore: Math.round(clamp(50 - raw, 0, 100)),
      riskScore: Math.round(clamp(riskScore, 5, 100)),
      signalStrength,
      pumpScore: Math.round(
        clamp(Math.max(0, change) * 7 + volumeScore * 0.45 - Math.max(0, fundingPct) * 120, 0, 100),
      ),
      trendScore: Math.round(clamp(50 + raw, 0, 100)),
      volumeScore,
      oiScore: 0,
    },
    metrics: {
      priceChangePct: change,
      fundingPct,
      signalStrength,
      pumpScore: Math.round(clamp(Math.max(0, change) * 7 + volumeScore * 0.45, 0, 100)),
    },
  };
}

export function fullMarketTickerSignal(args: {
  priceChangePercent: string;
  funding?: string;
  quoteVolume?: string;
  lastPrice?: string;
  highPrice?: string;
  lowPrice?: string;
}): TradingSignal {
  const change = parseFloat(args.priceChangePercent);
  const fundingPct = args.funding ? parseFloat(args.funding) * 100 : 0;
  const quoteVol = args.quoteVolume ? parseFloat(args.quoteVolume) : 0;
  const last = args.lastPrice ? parseFloat(args.lastPrice) : NaN;
  const high = args.highPrice ? parseFloat(args.highPrice) : NaN;
  const low = args.lowPrice ? parseFloat(args.lowPrice) : NaN;
  const range = Number.isFinite(high) && Number.isFinite(low) && high > low ? high - low : NaN;
  const rangePos =
    Number.isFinite(range) && Number.isFinite(last)
      ? clamp(((last - low) / range) * 100, 0, 100)
      : 50;
  const liquidityScore =
    quoteVol >= 800_000_000
      ? 92
      : quoteVol >= 250_000_000
        ? 78
        : quoteVol >= 80_000_000
          ? 62
          : quoteVol >= 20_000_000
            ? 45
            : quoteVol >= 5_000_000
              ? 32
              : 16;

  let raw = 0;
  let riskScore = 20;
  const reasons: string[] = [];
  const warnings: string[] = [];

  if (change >= 8) {
    raw += 38;
    riskScore += 14;
    reasons.push("24h 漲幅很強，市場正在給多方動能。");
  } else if (change >= 4) {
    raw += 28;
    riskScore += 8;
    reasons.push("24h 漲幅偏強，短線偏多。");
  } else if (change >= 1.5) {
    raw += 14;
    reasons.push("24h 小幅走強，需搭配成交額與位置確認。");
  } else if (change <= -8) {
    raw -= 38;
    riskScore += 14;
    reasons.push("24h 跌幅很深，短線偏空，但低位追空需小心反彈。");
  } else if (change <= -4) {
    raw -= 28;
    riskScore += 8;
    reasons.push("24h 跌幅偏大，短線偏空。");
  } else if (change <= -1.5) {
    raw -= 14;
    reasons.push("24h 小幅走弱，需搭配成交額與位置確認。");
  } else reasons.push("24h 漲跌幅不大，方向暫不明顯。");

  if (rangePos >= 82 && change > 0) {
    raw += 18;
    reasons.push(`價格位於 24h 區間上緣 ${rangePos.toFixed(0)}%，有突破/續強條件。`);
  } else if (rangePos <= 18 && change < 0) {
    raw -= 18;
    reasons.push(`價格位於 24h 區間下緣 ${rangePos.toFixed(0)}%，空方結構較強。`);
  } else if (rangePos >= 88 && change > 10) {
    riskScore += 12;
    warnings.push("價格已接近 24h 高位且漲幅偏大，追高風險增加。");
  }

  if (liquidityScore < 30) {
    riskScore += 22;
    warnings.push("成交額過低，容易被插針或假訊號影響。");
  } else if (liquidityScore < 45) {
    riskScore += 12;
    warnings.push("成交額偏低，若是妖幣請用小倉並嚴設停損。");
  } else reasons.push("成交額達到可監控門檻，訊號可靠度提高。");

  if (fundingPct > 0.09) {
    raw -= 18;
    riskScore += 28;
    warnings.push(`Funding ${fundingPct.toFixed(4)}% 過熱，多方擁擠，可能誘多。`);
  } else if (fundingPct > 0.045) {
    raw -= 8;
    riskScore += 14;
    warnings.push(`Funding ${fundingPct.toFixed(4)}% 偏高，追多降級。`);
  } else if (fundingPct < -0.06) {
    raw += 14;
    riskScore += 12;
    warnings.push(`Funding ${fundingPct.toFixed(4)}% 偏負，空方擁擠，可能軋空。`);
  } else reasons.push("Funding 未明顯過熱，暫不構成主要反向風險。");

  const longScore = Math.round(clamp(50 + raw, 0, 100));
  const shortScore = Math.round(clamp(50 - raw, 0, 100));
  let signalStrength = Math.round(
    clamp(Math.abs(raw) * 0.95 + liquidityScore * 0.32 - riskScore * 0.24, 0, 100),
  );
  if (liquidityScore < 30) signalStrength = Math.min(signalStrength, 46);
  const side: SignalSide =
    signalStrength >= 62 && raw >= 24
      ? "LONG"
      : signalStrength >= 62 && raw <= -24
        ? "SHORT"
        : "NEUTRAL";
  const grade: SignalGrade =
    side === "NEUTRAL"
      ? "WAIT"
      : signalStrength >= 90 && riskScore <= 55
        ? "A+"
        : signalStrength >= 82 && riskScore <= 66
          ? "A"
          : signalStrength >= 70
            ? "B"
            : "C";
  const title =
    side === "LONG" ? `${grade}級強買觀察` : side === "SHORT" ? `${grade}級強賣觀察` : "觀望";
  const pumpScore = Math.round(
    clamp(
      (change > 0 ? Math.min(change, 35) * 1.9 : 0) +
        (rangePos >= 75 ? (rangePos - 70) * 0.9 : 0) +
        (liquidityScore >= 28 && liquidityScore <= 70 ? 26 : liquidityScore > 70 ? 12 : 0) -
        (fundingPct > 0.055 ? fundingPct * 150 : 0) -
        (riskScore > 78 ? 15 : 0),
      0,
      100,
    ),
  );

  return {
    side,
    grade,
    score: Math.round(raw),
    confidence: Math.round(clamp(signalStrength, 12, 95)),
    title,
    summary:
      side === "LONG"
        ? "全市場快速掃描給出偏多強訊號，進場前仍建議進明細頁確認多週期/OI/量能。"
        : side === "SHORT"
          ? "全市場快速掃描給出偏空強訊號，避免在低量或超賣處追空。"
          : "快速掃描條件不足，先觀望。",
    reasons,
    warnings,
    risk: "這是全市場快速訊號，重點是找出候選標的；真正開單前仍需看明細頁 TP/SL、多週期與 OI 四象限。",
    scores: {
      longScore,
      shortScore,
      riskScore: Math.round(clamp(riskScore, 0, 100)),
      signalStrength,
      pumpScore,
      trendScore: longScore,
      volumeScore: liquidityScore,
      oiScore: 0,
    },
    metrics: { priceChangePct: change, fundingPct, signalStrength, pumpScore },
  };
}

export function pumpRadarSignal(args: {
  priceChangePercent: string;
  funding?: string;
  quoteVolume?: string;
  lastPrice?: string;
  highPrice?: string;
  lowPrice?: string;
}): TradingSignal {
  const change = parseFloat(args.priceChangePercent);
  const fundingPct = args.funding ? parseFloat(args.funding) * 100 : 0;
  const quoteVol = args.quoteVolume ? parseFloat(args.quoteVolume) : 0;
  const last = args.lastPrice ? parseFloat(args.lastPrice) : NaN;
  const high = args.highPrice ? parseFloat(args.highPrice) : NaN;
  const low = args.lowPrice ? parseFloat(args.lowPrice) : NaN;
  const range = Number.isFinite(high) && Number.isFinite(low) && high > low ? high - low : NaN;
  const rangePos =
    Number.isFinite(range) && Number.isFinite(last)
      ? clamp(((last - low) / range) * 100, 0, 100)
      : 50;

  const isSmallCapFutures = quoteVol >= 1_000_000 && quoteVol <= 300_000_000;
  const volumeBucketScore =
    quoteVol >= 80_000_000
      ? 72
      : quoteVol >= 20_000_000
        ? 88
        : quoteVol >= 5_000_000
          ? 76
          : quoteVol >= 1_000_000
            ? 58
            : 18;
  const trendScore = change > 0 ? clamp(change * 2.5, 0, 55) : change > -3 ? 10 : 0;
  const breakoutScore = rangePos >= 88 ? 30 : rangePos >= 78 ? 22 : rangePos >= 65 ? 12 : rangePos >= 55 ? 6 : 0;
  const fundingPenalty =
    fundingPct > 0.10 ? 26 : fundingPct > 0.06 ? 13 : fundingPct < -0.04 ? -6 : 0;
  const rugRisk = quoteVol < 1_000_000 ? 28 : quoteVol < 5_000_000 ? 18 : change > 35 ? 26 : 0;
  const earlyBase = volumeBucketScore * 0.45 + trendScore + breakoutScore - fundingPenalty - rugRisk;
  const earlyBonus =
    quoteVol >= 1_000_000 && quoteVol <= 80_000_000 && change > -1.5 && rangePos >= 55 ? 8 : 0;
  const pumpScore = Math.round(clamp(earlyBase + earlyBonus, 0, 100));
  const riskScore = Math.round(
    clamp(
      30 +
        rugRisk +
        (change > 25 ? 16 : 0) +
        (fundingPct > 0.08 ? 22 : 0) -
        (isSmallCapFutures ? 6 : 0),
      5,
      100,
    ),
  );
  const side: SignalSide = pumpScore >= 58 && riskScore <= 86 ? "LONG" : "NEUTRAL";
  const grade: SignalGrade =
    side === "NEUTRAL"
      ? "WAIT"
      : pumpScore >= 88 && riskScore <= 64
        ? "A+"
        : pumpScore >= 78 && riskScore <= 76
          ? "A"
          : pumpScore >= 66
            ? "B"
            : "C";
  const reasons = [
    `Pump Score ${pumpScore}：以全市場 USDT 永續的漲幅、24h 區間位置、成交額與 Funding 綜合評分。`,
    `24h 區間位置 ${rangePos.toFixed(0)}%，55% 以上即列早期觀察，越接近高位越像突破啟動。`,
    `24h 成交額 ${quoteVol.toLocaleString(undefined, { maximumFractionDigits: 0 })} USDT。`,
  ];
  const warnings: string[] = [];
  if (!isSmallCapFutures) warnings.push("成交額已偏大，可能已進入熱門階段，不一定是最早期妖幣。 ");
  if (quoteVol < 1_000_000) warnings.push("成交額太低，容易有流動性與插針風險。 ");
  if (fundingPct > 0.08) warnings.push("Funding 過熱，可能已經太擁擠。 ");
  if (change > 35) warnings.push("24h 漲幅過大，可能已經進入追高區。 ");

  return {
    side,
    grade,
    score: pumpScore,
    confidence: Math.round(clamp(pumpScore - Math.max(0, riskScore - 70) * 0.35, 10, 95)),
    title: side === "LONG" ? `${grade}級早期起飛觀察` : "Pump 觀望",
    summary:
      side === "LONG"
        ? "具備早期異常條件，尚未必然突破；適合放入觀察清單，等待明細頁與結構確認。"
        : "起飛條件不足或風險過高。",
    reasons,
    warnings,
    risk: "Pump Radar 是早期異常偵測，勝率需靠 Strategy Lab 長期驗證；小幣請嚴格控倉。",
    scores: {
      longScore: Math.round(clamp(45 + pumpScore * 0.55, 0, 100)),
      shortScore: Math.round(clamp(50 - pumpScore * 0.25, 0, 100)),
      riskScore,
      signalStrength: pumpScore,
      pumpScore,
      trendScore: Math.round(clamp(trendScore + breakoutScore, 0, 100)),
      volumeScore: volumeBucketScore,
      oiScore: 0,
    },
    metrics: { priceChangePct: change, fundingPct, signalStrength: pumpScore, pumpScore },
  };
}

export function buildTradingSignal(args: {
  klines: Kline[];
  premium?: Premium | null;
  oiHist?: OIHist[];
  topLongShort?: LSRatio[];
  globalLongShort?: LSRatio[];
  multiKlines?: Record<string, Kline[]>;
}): TradingSignal {
  const ks = args.klines.filter((k) => isFinite(k.close));
  const closes = ks.map((k) => k.close);
  const vols = ks.map((k) => k.volume);
  const last = ks.at(-1);
  const prev20 = ks[Math.max(0, ks.length - 21)];
  const e20 = ema(closes, 20).at(-1);
  const e50 = ema(closes, 50).at(-1);
  const lastRsi = rsi(closes, 14);
  const volumeRatio = last ? last.volume / Math.max(avg(vols.slice(-21, -1)), 1e-9) : undefined;
  const priceChangePct = last && prev20 ? pct(last.close, prev20.close) : undefined;
  const bodyPct = candleBodyPct(last);
  const high20 = recentHigh(ks, 20);
  const low20 = recentLow(ks, 20);
  const high50 = recentHigh(ks, 50);
  const low50 = recentLow(ks, 50);
  const breakout20 = last != null && high20 != null && last.close > high20;
  const breakdown20 = last != null && low20 != null && last.close < low20;
  const breakout50 = last != null && high50 != null && last.close > high50;
  const breakdown50 = last != null && low50 != null && last.close < low50;
  const fundingPct = args.premium ? parseFloat(args.premium.lastFundingRate) * 100 : undefined;
  const oiFirst = args.oiHist?.[0];
  const oiLast = args.oiHist?.at(-1);
  const oiChangePct =
    oiFirst && oiLast
      ? pct(parseFloat(oiLast.sumOpenInterest), parseFloat(oiFirst.sumOpenInterest))
      : undefined;
  const latestTop = args.topLongShort?.at(-1);
  const latestGlobal = args.globalLongShort?.at(-1);
  const longShortRatio = latestTop
    ? parseFloat(latestTop.longShortRatio)
    : latestGlobal
      ? parseFloat(latestGlobal.longShortRatio)
      : undefined;
  const oiPhase = calcOiPhase(priceChangePct, oiChangePct);

  const timeframes = args.multiKlines
    ? Object.entries(args.multiKlines).map(([interval, data]) => analyzeTimeframe(interval, data))
    : [analyzeTimeframe("目前週期", ks)];
  const tfWeights: Record<string, number> = {
    "5m": 0.2,
    "15m": 0.3,
    "1h": 0.3,
    "4h": 0.2,
    目前週期: 1,
  };
  const multiRaw = timeframes.reduce(
    (sum, tf) => sum + tf.score * (tfWeights[tf.interval] ?? 0.2),
    0,
  );
  const multiLong = timeframes.filter((t) => t.direction === "LONG").length;
  const multiShort = timeframes.filter((t) => t.direction === "SHORT").length;
  const multiAgree = timeframes.length ? Math.max(multiLong, multiShort) / timeframes.length : 0;

  let raw = multiRaw;
  let riskScore = 18;
  let volumeScore = 35;
  let oiScore = 0;
  const reasons: string[] = [];
  const warnings: string[] = [];

  if (timeframes.length >= 4) {
    reasons.push(`多週期共振：5m/15m/1h/4h 中，多方 ${multiLong} 個、空方 ${multiShort} 個。`);
    if (multiAgree < 0.5) warnings.push("多週期不同步，容易上下洗盤，訊號降級。 ");
  }

  if (e20 != null && e50 != null) {
    if (e20 > e50) reasons.push("EMA20 高於 EMA50，主週期趨勢結構偏多。 ");
    else reasons.push("EMA20 低於 EMA50，主週期趨勢結構偏空。 ");
  }

  if (lastRsi != null) {
    if (lastRsi < 30) {
      raw += 6;
      riskScore += 14;
      warnings.push(`RSI ${lastRsi.toFixed(1)} 已接近超賣，不適合直接追空。`);
    } else if (lastRsi >= 30 && lastRsi < 42) {
      raw -= 10;
      reasons.push(`RSI ${lastRsi.toFixed(1)} 偏弱，但要看量能是否配合。`);
    } else if (lastRsi >= 42 && lastRsi <= 55) {
      reasons.push(`RSI ${lastRsi.toFixed(1)} 中性，方向需由量能/OI 確認。`);
    } else if (lastRsi > 55 && lastRsi <= 68) {
      raw += 12;
      reasons.push(`RSI ${lastRsi.toFixed(1)} 偏強，動能健康。`);
    } else {
      raw -= 6;
      riskScore += 16;
      warnings.push(`RSI ${lastRsi.toFixed(1)} 偏熱，追多風險提高。`);
    }
  }

  if (volumeRatio != null) {
    if (volumeRatio < 0.5) {
      volumeScore = 10;
      riskScore += 18;
      warnings.push(`量能倍率 ${volumeRatio.toFixed(2)}x 太低，禁止給強訊號。`);
    } else if (volumeRatio < 0.9) {
      volumeScore = 35;
      warnings.push(`量能倍率 ${volumeRatio.toFixed(2)}x 不足，訊號降級。`);
    } else if (volumeRatio < 1.5) {
      volumeScore = 55;
      reasons.push(`量能倍率 ${volumeRatio.toFixed(2)}x，屬於普通確認。`);
    } else if (volumeRatio < 3) {
      volumeScore = 78;
      raw += priceChangePct != null && priceChangePct >= 0 ? 10 : -10;
      reasons.push(`量能倍率 ${volumeRatio.toFixed(2)}x 放大，方向確認度提高。`);
    } else {
      volumeScore = 92;
      raw += priceChangePct != null && priceChangePct >= 0 ? 14 : -14;
      riskScore += 12;
      reasons.push(`量能倍率 ${volumeRatio.toFixed(2)}x 極端放大，可能是啟動也可能是出貨。`);
    }
  }

  if (oiChangePct != null) {
    if (oiPhase === "新多增倉") {
      raw += 18;
      oiScore = 85;
      reasons.push(`OI +${oiChangePct.toFixed(2)}%，價格同步上行，屬於新多增倉。`);
    } else if (oiPhase === "新空增倉") {
      raw -= 18;
      oiScore = 85;
      reasons.push(`OI +${oiChangePct.toFixed(2)}%，價格同步下行，屬於新空增倉。`);
    } else if (oiPhase === "空單回補") {
      raw += 6;
      oiScore = 45;
      warnings.push(`OI ${oiChangePct.toFixed(2)}%，價格上行但像空單回補，延續性要保守。`);
    } else if (oiPhase === "多單止損/去槓桿") {
      raw -= 6;
      oiScore = 45;
      warnings.push(`OI ${oiChangePct.toFixed(2)}%，價格下行但像去槓桿，不宜低位追空。`);
    } else {
      oiScore = 35;
      reasons.push("OI 變化不明顯，資金沒有明確增倉方向。 ");
    }
  }

  if (fundingPct != null) {
    if (fundingPct > 0.08) {
      raw -= 16;
      riskScore += 24;
      warnings.push(`Funding ${fundingPct.toFixed(4)}% 過高，多方擁擠，容易誘多。`);
    } else if (fundingPct > 0.04) {
      raw -= 8;
      riskScore += 12;
      warnings.push(`Funding ${fundingPct.toFixed(4)}% 偏高，追多需小心。`);
    } else if (fundingPct < -0.06) {
      raw += 14;
      riskScore += 14;
      warnings.push(`Funding ${fundingPct.toFixed(4)}% 偏低，空方擁擠，軋空條件增加。`);
    }
  }

  if (longShortRatio != null) {
    if (longShortRatio > 1.6) {
      raw -= 12;
      riskScore += 18;
      warnings.push(`多空比 ${longShortRatio.toFixed(2)} 過度偏多，容易被反殺。`);
    } else if (longShortRatio > 1.3) {
      raw -= 6;
      riskScore += 8;
      warnings.push(`多空比 ${longShortRatio.toFixed(2)} 偏多擁擠。`);
    } else if (longShortRatio < 0.7) {
      raw += 10;
      riskScore += 10;
      warnings.push(`多空比 ${longShortRatio.toFixed(2)} 偏空擁擠，軋空機率增加。`);
    }
  }

  const trendScore = Math.round(clamp(50 + multiRaw, 0, 100));
  let longScore = Math.round(clamp(50 + raw, 0, 100));
  let shortScore = Math.round(clamp(50 - raw, 0, 100));
  let signalStrength = Math.round(
    clamp(
      Math.abs(raw) * 0.85 +
        volumeScore * 0.35 +
        oiScore * 0.25 +
        multiAgree * 18 -
        riskScore * 0.22,
      0,
      100,
    ),
  );
  const pumpScore = Math.round(
    clamp(
      (priceChangePct && priceChangePct > 0 ? priceChangePct * 8 : 0) +
        (volumeRatio ? Math.min(volumeRatio, 5) * 13 : 0) +
        (oiChangePct && oiChangePct > 0 ? Math.min(oiChangePct, 25) * 1.4 : 0) -
        (fundingPct && fundingPct > 0.04 ? fundingPct * 140 : 0) -
        (riskScore > 75 ? 18 : 0),
      0,
      100,
    ),
  );

  if ((volumeRatio ?? 1) < 0.5) signalStrength = Math.min(signalStrength, 34);
  if (multiAgree < 0.5) signalStrength = Math.min(signalStrength, 58);
  if (signalStrength < 60) {
    longScore = Math.min(longScore, 64);
    shortScore = Math.min(shortScore, 64);
  }

  const directionOiOk =
    raw >= 0
      ? isBullishOiPhase(oiPhase) || oiPhase === "OI中性"
      : isBearishOiPhase(oiPhase) || oiPhase === "OI中性";
  const directionBreakOk =
    raw >= 0
      ? breakout20 || (e20 != null && e50 != null && e20 > e50)
      : breakdown20 || (e20 != null && e50 != null && e20 < e50);
  const volumeOk = (volumeRatio ?? 1) >= 0.9;
  const strongVolumeOk = (volumeRatio ?? 1) >= 1.2;
  const noTradeReasons: string[] = [];
  if (!volumeOk) noTradeReasons.push("量能不足");
  if (multiAgree < 0.5) noTradeReasons.push("多週期不一致");
  if (!directionBreakOk && Math.abs(priceChangePct ?? 0) < 0.8)
    noTradeReasons.push("沒有突破/跌破結構");
  if (!directionOiOk && oiPhase !== "OI中性") noTradeReasons.push("OI四象限與方向不一致");
  if (riskScore >= 82) noTradeReasons.push("風險分數過高");
  if (noTradeReasons.length) warnings.push(`No Trade 降級：${noTradeReasons.join("、")}。`);

  const side: SignalSide =
    noTradeReasons.length >= 2
      ? "NEUTRAL"
      : signalStrength >= 72 && raw >= 32
        ? "LONG"
        : signalStrength >= 72 && raw <= -32
          ? "SHORT"
          : "NEUTRAL";
  const grade: SignalGrade =
    side === "NEUTRAL"
      ? "WAIT"
      : signalStrength >= 90 &&
          riskScore <= 55 &&
          multiAgree >= 0.75 &&
          strongVolumeOk &&
          directionOiOk &&
          directionBreakOk
        ? "A+"
        : signalStrength >= 82 && riskScore <= 68 && multiAgree >= 0.65 && volumeOk
          ? "A"
          : signalStrength >= 74
            ? "B"
            : "C";
  const confidence = Math.round(
    clamp(signalStrength - Math.max(0, riskScore - 70) * 0.25 - noTradeReasons.length * 6, 18, 95),
  );

  const title =
    side === "LONG"
      ? `${grade}級做多觀察`
      : side === "SHORT"
        ? `${grade}級做空觀察`
        : "觀望 / 訊號不足";
  const summary =
    side === "LONG"
      ? "多方條件較完整，但仍要依 TP/SL 分批處理，不建議無停損追高。"
      : side === "SHORT"
        ? "空方條件較完整，但若 RSI 過低或 OI 下降，容易短線反彈。"
        : "系統已降級為觀望：可能是量能不足、多週期不一致，或風險分數過高。";

  if (signalStrength < 60) warnings.push("Signal Strength 未達 60，不給可交易強訊號。 ");
  if (pumpScore >= 75 && side !== "SHORT")
    reasons.push(`Pump Score ${pumpScore}，具備垃圾幣短線啟動觀察條件。`);

  return {
    side,
    grade,
    score: Math.round(raw),
    confidence,
    title,
    summary,
    reasons: reasons.length ? reasons : ["資料不足或各指標互相抵消，暫不給明確方向。"],
    warnings,
    risk: "這是短線輔助系統，不是自動下單。Signal Strength < 60、量能 < 0.5x、Risk > 80 時，應以觀望或小倉測試為主。",
    scores: {
      longScore,
      shortScore,
      riskScore: Math.round(clamp(riskScore, 5, 100)),
      signalStrength,
      pumpScore,
      trendScore,
      volumeScore,
      oiScore,
    },
    metrics: {
      rsi: lastRsi,
      emaFast: e20,
      emaSlow: e50,
      priceChangePct,
      volumeRatio,
      oiChangePct,
      fundingPct,
      longShortRatio,
      signalStrength,
      pumpScore,
      oiPhase,
      multiAgree,
    },
    timeframes,
  };
}
