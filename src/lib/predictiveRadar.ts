export type PredictiveStage = "WATCH" | "SETUP" | "ENTRY" | "FADING";

export interface PredictiveInput {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  quoteVolume: string;
  highPrice?: string;
  lowPrice?: string;
  funding?: string;
  btcChangePct?: number;
}

export interface PredictiveSnapshot {
  symbol: string;
  time: number;
  price: number;
  changePct: number;
  quoteVolume: number;
}

export interface PredictiveRadarResult {
  symbol: string;
  price: number;
  currentScore: number;
  momentumScore: number;
  potentialScore: number;
  setupScore: number;
  stage: PredictiveStage;
  stageLabel: string;
  actionHint: string;
  reasons: string[];
  warnings: string[];
  breakoutPrice?: number;
  supportPrice?: number;
  invalidPrice?: number;
  rr?: number;
  rangePosition: number;
  volumeDeltaPct: number;
  changeAcceleration: number;
  relativeStrength: number;
  isTooLate: boolean;
}

const STORAGE_KEY = "crypto_hunter_predictive_snapshots_v1";
const MAX_AGE_MS = 90 * 60 * 1000;

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function toNumber(v?: string): number {
  const n = v == null ? NaN : parseFloat(v);
  return Number.isFinite(n) ? n : NaN;
}

function readSnapshots(): Record<string, PredictiveSnapshot[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeSnapshots(data: Record<string, PredictiveSnapshot[]>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota/private mode
  }
}

export function updatePredictiveSnapshots(inputs: PredictiveInput[], now = Date.now()) {
  const db = readSnapshots();
  const alive = new Set(inputs.map((x) => x.symbol));
  for (const input of inputs) {
    const price = toNumber(input.lastPrice);
    const changePct = toNumber(input.priceChangePercent);
    const quoteVolume = toNumber(input.quoteVolume);
    if (!Number.isFinite(price) || !Number.isFinite(changePct) || !Number.isFinite(quoteVolume)) continue;
    const list = db[input.symbol] ?? [];
    const last = list.at(-1);
    if (!last || now - last.time >= 45_000 || Math.abs(last.price - price) / Math.max(price, 1e-12) > 0.0005) {
      list.push({ symbol: input.symbol, time: now, price, changePct, quoteVolume });
    }
    db[input.symbol] = list.filter((x) => now - x.time <= MAX_AGE_MS).slice(-80);
  }
  for (const key of Object.keys(db)) {
    if (!alive.has(key)) db[key] = db[key].filter((x) => now - x.time <= MAX_AGE_MS);
    if (db[key].length === 0) delete db[key];
  }
  writeSnapshots(db);
}

function findPast(list: PredictiveSnapshot[], now: number, ageMs: number): PredictiveSnapshot | undefined {
  const target = now - ageMs;
  let best: PredictiveSnapshot | undefined;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const item of list) {
    const diff = Math.abs(item.time - target);
    if (diff < bestDiff) {
      best = item;
      bestDiff = diff;
    }
  }
  return best;
}

export function calculatePredictiveRadar(input: PredictiveInput, now = Date.now()): PredictiveRadarResult | null {
  const price = toNumber(input.lastPrice);
  const changePct = toNumber(input.priceChangePercent);
  const quoteVolume = toNumber(input.quoteVolume);
  const high = toNumber(input.highPrice);
  const low = toNumber(input.lowPrice);
  const fundingPct = input.funding ? parseFloat(input.funding) * 100 : 0;
  if (!Number.isFinite(price) || !Number.isFinite(changePct) || !Number.isFinite(quoteVolume)) return null;

  const range = Number.isFinite(high) && Number.isFinite(low) && high > low ? high - low : NaN;
  const rangePosition = Number.isFinite(range) ? clamp(((price - low) / range) * 100, 0, 100) : 50;
  const db = readSnapshots();
  const list = db[input.symbol] ?? [];
  const past15 = findPast(list, now, 15 * 60 * 1000) ?? list[0];
  const past45 = findPast(list, now, 45 * 60 * 1000) ?? list[0];

  const changeAcceleration = past15 ? changePct - past15.changePct : 0;
  const longerAcceleration = past45 ? changePct - past45.changePct : changeAcceleration;
  const volumeDeltaPct = past15 && past15.quoteVolume > 0 ? ((quoteVolume - past15.quoteVolume) / past15.quoteVolume) * 100 : 0;
  const longerVolumeDeltaPct = past45 && past45.quoteVolume > 0 ? ((quoteVolume - past45.quoteVolume) / past45.quoteVolume) * 100 : volumeDeltaPct;
  const relativeStrength = changePct - (input.btcChangePct ?? 0);

  const liquidityEarlyScore =
    quoteVolume >= 2_000_000 && quoteVolume <= 120_000_000
      ? 78
      : quoteVolume > 120_000_000 && quoteVolume <= 450_000_000
        ? 60
        : quoteVolume > 450_000_000
          ? 38
          : quoteVolume >= 700_000
            ? 50
            : 16;

  const currentScore = Math.round(
    clamp(
      Math.max(0, changePct) * 2.1 +
        (rangePosition >= 55 ? (rangePosition - 50) * 0.55 : 0) +
        liquidityEarlyScore * 0.35 -
        (changePct > 18 ? 16 : 0) -
        (fundingPct > 0.08 ? 14 : 0),
      0,
      100,
    ),
  );

  const momentumScore = Math.round(
    clamp(
      42 +
        changeAcceleration * 9 +
        longerAcceleration * 4 +
        Math.min(35, Math.max(0, volumeDeltaPct) * 1.2) +
        Math.min(18, Math.max(0, longerVolumeDeltaPct) * 0.35) +
        Math.max(0, relativeStrength) * 2.2 -
        (changeAcceleration < -1 ? 18 : 0) -
        (volumeDeltaPct < -8 ? 12 : 0),
      0,
      100,
    ),
  );

  const potentialScore = Math.round(
    clamp(
      liquidityEarlyScore * 0.22 +
        momentumScore * 0.42 +
        Math.max(0, relativeStrength) * 3.2 +
        (rangePosition >= 45 && rangePosition <= 82 ? 20 : rangePosition > 88 ? 4 : 8) +
        (changePct >= -1 && changePct <= 12 ? 16 : 0) -
        (changePct > 20 ? 28 : 0) -
        (fundingPct > 0.09 ? 16 : 0),
      0,
      100,
    ),
  );

  const isTooLate = changePct >= 18 || rangePosition >= 94 || (changePct >= 12 && momentumScore < 58);
  const setupScore = Math.round(
    clamp(
      potentialScore * 0.35 +
        momentumScore * 0.35 +
        currentScore * 0.2 +
        (rangePosition >= 62 && rangePosition <= 88 ? 12 : 0) -
        (isTooLate ? 25 : 0),
      0,
      100,
    ),
  );

  let stage: PredictiveStage = "WATCH";
  if (isTooLate || momentumScore < 35 || (potentialScore >= 55 && changeAcceleration < -2)) stage = "FADING";
  else if (setupScore >= 78 && currentScore >= 55 && rangePosition >= 62) stage = "ENTRY";
  else if (potentialScore >= 72 && momentumScore >= 62) stage = "SETUP";
  else stage = "WATCH";

  const stageLabel =
    stage === "ENTRY" ? "⭐ 可準備開單" :
    stage === "SETUP" ? "🚀 準備突破/發酵" :
    stage === "FADING" ? "⚠ 可能已晚/轉弱" :
    "👀 早期觀察";

  const actionHint =
    stage === "ENTRY" ? "可進明細頁確認 TP/SL，符合風控才小倉進場。" :
    stage === "SETUP" ? "先加入觀察，等突破位或回踩確認，不要直接追。" :
    stage === "FADING" ? "不追，等待下一輪結構或回踩。" :
    "只觀察，不下單。";

  const breakoutPrice = Number.isFinite(high) ? high * 1.002 : price * 1.012;
  const supportPrice = Number.isFinite(low) ? Math.max(low, price * 0.94) : price * 0.94;
  const invalidPrice = stage === "SETUP" || stage === "ENTRY" ? Math.min(price * 0.965, supportPrice) : undefined;
  const rr = invalidPrice && breakoutPrice > price && price > invalidPrice
    ? Number(((breakoutPrice - price) / (price - invalidPrice)).toFixed(2))
    : undefined;

  const reasons: string[] = [];
  if (potentialScore >= 70) reasons.push("Potential 高：具備早期發酵條件。 ");
  if (momentumScore >= 65) reasons.push("Momentum 增強：漲幅/成交額相對前段時間正在加速。 ");
  if (relativeStrength > 2) reasons.push(`相對 BTC 強 ${relativeStrength.toFixed(1)}%。 `);
  if (rangePosition >= 55 && rangePosition <= 88) reasons.push("價格位於可發動區，尚未完全衝到 24h 極高位。 ");
  if (liquidityEarlyScore >= 60) reasons.push("成交額落在可監控區間，具備短線異動條件。 ");

  const warnings: string[] = [];
  if (isTooLate) warnings.push("24h 漲幅或區間位置偏高，可能已錯過第一段。 ");
  if (fundingPct > 0.08) warnings.push("Funding 偏熱，追多風險提高。 ");
  if (momentumScore < 40) warnings.push("動能轉弱，不宜追。 ");
  if (quoteVolume < 700_000) warnings.push("成交額過低，容易插針。 ");

  return {
    symbol: input.symbol,
    price,
    currentScore,
    momentumScore,
    potentialScore,
    setupScore,
    stage,
    stageLabel,
    actionHint,
    reasons,
    warnings,
    breakoutPrice,
    supportPrice,
    invalidPrice,
    rr,
    rangePosition: Math.round(rangePosition),
    volumeDeltaPct,
    changeAcceleration,
    relativeStrength,
    isTooLate,
  };
}
