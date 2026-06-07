export type PredictiveSide = "BUY" | "SELL" | "WATCH";
export type PredictiveStage = "WATCHLIST" | "SETUP" | "ENTRY" | "FADING";

export interface PredictiveTickerInput {
  symbol: string;
  lastPrice: string;
  highPrice?: string;
  lowPrice?: string;
  priceChangePercent?: string;
  quoteVolume?: string;
  funding?: string;
}

export interface PredictiveRadarItem {
  symbol: string;
  side: PredictiveSide;
  stage: PredictiveStage;
  price: number;
  current: number;
  momentum: number;
  potential: number;
  newMoneySpeed: number;
  rangePosition: number;
  changePct: number;
  quoteVolume: number;
  fundingPct: number;
  breakoutPrice: number;
  retestPrice: number;
  invalidationPrice: number;
  entryPrice: number;
  stopLoss: number;
  target1: number;
  target2: number;
  rr: number;
  reasonTags: string[];
  warningTags: string[];
  ageLabel: string;
}

interface PredictiveMemorySnapshot {
  symbol: string;
  ts: number;
  price: number;
  quoteVolume: number;
  changePct: number;
  rangePosition: number;
  potential: number;
  newMoneySpeed: number;
}

const KEY = "crypto_hunter_predictive_radar_v1";
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

function clamp(n: number, min = 0, max = 100) {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function parseNum(v?: string, fallback = 0) {
  const n = v == null ? NaN : Number.parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

function getMemory(): Map<string, PredictiveMemorySnapshot> {
  if (typeof window === "undefined") return new Map();
  try {
    const raw = window.localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    const now = Date.now();
    return new Map(
      (Array.isArray(arr) ? arr : [])
        .filter((x) => x && typeof x.symbol === "string" && now - Number(x.ts ?? 0) < MAX_AGE_MS)
        .map((x) => [x.symbol, x as PredictiveMemorySnapshot]),
    );
  } catch {
    return new Map();
  }
}

function saveMemory(map: Map<string, PredictiveMemorySnapshot>) {
  if (typeof window === "undefined") return;
  const now = Date.now();
  const arr = [...map.values()]
    .filter((x) => now - x.ts < MAX_AGE_MS)
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 500);
  window.localStorage.setItem(KEY, JSON.stringify(arr));
}

function qualityByQuoteVolume(quoteVolume: number) {
  if (quoteVolume >= 800_000_000) return 86;
  if (quoteVolume >= 250_000_000) return 75;
  if (quoteVolume >= 80_000_000) return 66;
  if (quoteVolume >= 20_000_000) return 58;
  if (quoteVolume >= 5_000_000) return 48;
  if (quoteVolume >= 1_000_000) return 35;
  return 16;
}

function formatAge(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60000));
  if (m < 1) return "剛出現";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h${r}m` : `${h}h`;
}

function buildTradePlan(args: {
  side: PredictiveSide;
  price: number;
  high: number;
  low: number;
  rangePosition: number;
  potential: number;
}) {
  const { side, price, high, low, potential } = args;
  const range = high > low ? high - low : price * 0.04;
  const volPct = clamp((range / price) * 100, 1.8, 12);
  const riskPct = clamp(volPct * 0.42, 1.2, 5.8);
  const rewardPct = clamp(volPct * (potential >= 85 ? 1.55 : 1.2), 2.2, 18);

  if (side === "SELL") {
    const entry = price;
    const stop = price * (1 + riskPct / 100);
    const target1 = price * (1 - rewardPct * 0.48 / 100);
    const target2 = price * (1 - rewardPct / 100);
    const breakout = low * 0.998;
    const retest = price * 1.006;
    return {
      entryPrice: entry,
      stopLoss: stop,
      target1,
      target2,
      rr: Math.abs(target2 - entry) / Math.max(Math.abs(entry - stop), price * 0.001),
      breakoutPrice: breakout,
      retestPrice: retest,
      invalidationPrice: stop,
    };
  }

  const entry = price;
  const stop = price * (1 - riskPct / 100);
  const target1 = price * (1 + rewardPct * 0.48 / 100);
  const target2 = price * (1 + rewardPct / 100);
  const breakout = high * 1.002;
  const retest = price * 0.994;
  return {
    entryPrice: entry,
    stopLoss: stop,
    target1,
    target2,
    rr: Math.abs(target2 - entry) / Math.max(Math.abs(entry - stop), price * 0.001),
    breakoutPrice: breakout,
    retestPrice: retest,
    invalidationPrice: stop,
  };
}

export function buildPredictiveRadar(items: PredictiveTickerInput[]): PredictiveRadarItem[] {
  const memory = getMemory();
  const now = Date.now();
  const out: PredictiveRadarItem[] = [];

  for (const item of items) {
    const symbol = item.symbol;
    const price = parseNum(item.lastPrice);
    const high = parseNum(item.highPrice, price);
    const low = parseNum(item.lowPrice, price);
    const quoteVolume = parseNum(item.quoteVolume);
    const changePct = parseNum(item.priceChangePercent);
    const fundingPct = parseNum(item.funding) * 100;
    if (!symbol || !Number.isFinite(price) || price <= 0 || !symbol.endsWith("USDT")) continue;

    const range = high > low ? high - low : price * 0.04;
    const rangePosition = clamp(((price - low) / range) * 100, 0, 100);
    const prev = memory.get(symbol);
    const elapsedMin = prev ? Math.max(1, (now - prev.ts) / 60000) : 0;

    const volumeAccel = prev
      ? clamp(((quoteVolume - prev.quoteVolume) / Math.max(prev.quoteVolume, 1)) * 900 / elapsedMin + 35, 0, 100)
      : qualityByQuoteVolume(quoteVolume) * 0.65;
    const changeAccel = prev
      ? clamp((changePct - prev.changePct) * 18 + 45, 0, 100)
      : clamp(changePct * 5 + 45, 0, 100);
    const rsAccel = prev
      ? clamp((rangePosition - prev.rangePosition) * 2.1 + 45, 0, 100)
      : clamp(rangePosition * 0.7, 0, 100);
    const fundingSafe = fundingPct > 0.09 ? 15 : fundingPct > 0.055 ? 42 : fundingPct < -0.055 ? 78 : 66;
    const smallMidCapBonus = quoteVolume >= 1_000_000 && quoteVolume <= 120_000_000 ? 12 : 0;

    const newMoneySpeed = Math.round(
      clamp(volumeAccel * 0.38 + changeAccel * 0.26 + rsAccel * 0.22 + fundingSafe * 0.14 + smallMidCapBonus, 0, 100),
    );

    const current = Math.round(
      clamp(
        qualityByQuoteVolume(quoteVolume) * 0.28 +
          clamp(Math.max(changePct, 0) * 4.2, 0, 50) +
          (rangePosition >= 78 ? 20 : rangePosition >= 62 ? 12 : 0) -
          (fundingPct > 0.08 ? 16 : 0),
        0,
        100,
      ),
    );

    const momentum = Math.round(
      clamp(
        prev
          ? (newMoneySpeed - prev.newMoneySpeed) * 0.8 + (current - prev.potential) * 0.35 + 56
          : newMoneySpeed * 0.74,
        0,
        100,
      ),
    );

    const potential = Math.round(
      clamp(newMoneySpeed * 0.46 + momentum * 0.34 + (100 - current) * 0.12 + (rangePosition >= 48 && rangePosition <= 78 ? 8 : 0), 0, 100),
    );

    const side: PredictiveSide = changePct < -2.5 && rangePosition < 35 ? "SELL" : "BUY";
    const stage: PredictiveStage =
      prev && potential + 10 < prev.potential
        ? "FADING"
        : potential >= 82 && momentum >= 68 && current >= 55
          ? "SETUP"
          : potential >= 62 && current <= 88
            ? "WATCHLIST"
            : current >= 82 && momentum >= 65
              ? "ENTRY"
              : "WATCHLIST";

    const plan = buildTradePlan({ side, price, high, low, rangePosition, potential });
    const reasonTags: string[] = [];
    const warningTags: string[] = [];
    if (newMoneySpeed >= 75) reasonTags.push("資金速度快");
    if (momentum >= 70) reasonTags.push("動能增強");
    if (potential >= 80) reasonTags.push("潛力高");
    if (rangePosition >= 55 && rangePosition <= 78) reasonTags.push("尚未明顯追高");
    if (rangePosition > 88 && changePct > 12) warningTags.push("可能已漲一段");
    if (fundingPct > 0.08) warningTags.push("Funding過熱");
    if (prev && potential + 10 < prev.potential) warningTags.push("轉弱中");

    const firstTs = prev?.ts ?? now;
    out.push({
      symbol,
      side,
      stage,
      price,
      current,
      momentum,
      potential,
      newMoneySpeed,
      rangePosition: Math.round(rangePosition),
      changePct,
      quoteVolume,
      fundingPct,
      ageLabel: formatAge(now - firstTs),
      ...plan,
      rr: Number(plan.rr.toFixed(2)),
      reasonTags,
      warningTags,
    });

    memory.set(symbol, {
      symbol,
      ts: now,
      price,
      quoteVolume,
      changePct,
      rangePosition,
      potential,
      newMoneySpeed,
    });
  }

  saveMemory(memory);
  return out.sort((a, b) => b.potential - a.potential || b.momentum - a.momentum || b.newMoneySpeed - a.newMoneySpeed);
}
