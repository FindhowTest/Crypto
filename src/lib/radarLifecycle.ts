export type RadarLifecycleStage = "WATCH" | "NEW" | "BUILDING" | "NEAR_BREAKOUT" | "CONFIRMED" | "FADING";

export interface RadarLifecycleInput {
  symbol: string;
  pumpScore: number;
  risk?: number;
  price?: number;
  side?: string;
  source?: string;
}

export interface RadarLifecycleState {
  symbol: string;
  firstDetectedAt: number;
  lastSeenAt: number;
  lastUpdatedAt: number;
  currentPumpScore: number;
  previousPumpScore: number;
  highestPumpScore: number;
  lowestPumpScore: number;
  stage: RadarLifecycleStage;
  previousStage?: RadarLifecycleStage;
  risk?: number;
  price?: number;
  side?: string;
  source?: string;
  observations: number;
}

const KEY = "crypto_hunter_radar_lifecycle_v1";
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

function canUseStorage() {
  return typeof window !== "undefined" && !!window.localStorage;
}

function nowMs() {
  return Date.now();
}

function clampScore(n: number) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function getLifecycleStage(score: number, previousScore?: number): RadarLifecycleStage {
  const s = clampScore(score);
  const p = previousScore == null ? s : clampScore(previousScore);
  if (p - s >= 12 && s < 88) return "FADING";
  if (s < 45) return "WATCH";
  if (s < 60) return "NEW";
  if (s < 75) return "BUILDING";
  if (s < 88) return "NEAR_BREAKOUT";
  return "CONFIRMED";
}

export function getLifecycleStageMeta(stage: RadarLifecycleStage) {
  switch (stage) {
    case "NEW":
      return { label: "剛出現", icon: "🆕", tone: "text-sky-400" };
    case "BUILDING":
      return { label: "增強中", icon: "📈", tone: "text-amber-300" };
    case "NEAR_BREAKOUT":
      return { label: "接近突破", icon: "🚀", tone: "text-orange-300" };
    case "CONFIRMED":
      return { label: "已確認", icon: "🔥", tone: "text-bull" };
    case "FADING":
      return { label: "轉弱中", icon: "⚠", tone: "text-muted-foreground" };
    default:
      return { label: "觀察中", icon: "👀", tone: "text-muted-foreground" };
  }
}

export function formatLifecycleDuration(ms: number) {
  if (!Number.isFinite(ms) || ms < 0) return "0m";
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 24) return rest ? `${hours}h${rest}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  const restH = hours % 24;
  return restH ? `${days}d${restH}h` : `${days}d`;
}

export function getRadarLifecycles(): RadarLifecycleState[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRadarLifecycles(states: RadarLifecycleState[]) {
  if (!canUseStorage()) return;
  window.localStorage.setItem(KEY, JSON.stringify(states));
}

export function clearRadarLifecycles() {
  if (!canUseStorage()) return;
  window.localStorage.removeItem(KEY);
}

export function updateRadarLifecycles(inputs: RadarLifecycleInput[]) {
  const now = nowMs();
  const existing = new Map(
    getRadarLifecycles()
      .filter((x) => now - x.lastSeenAt <= MAX_AGE_MS)
      .map((x) => [x.symbol, x]),
  );

  for (const input of inputs) {
    const score = clampScore(input.pumpScore);
    if (!input.symbol || score < 45) continue;
    const old = existing.get(input.symbol);
    const stage = getLifecycleStage(score, old?.currentPumpScore);
    const next: RadarLifecycleState = {
      symbol: input.symbol,
      firstDetectedAt: old?.firstDetectedAt ?? now,
      lastSeenAt: now,
      lastUpdatedAt: now,
      currentPumpScore: score,
      previousPumpScore: old?.currentPumpScore ?? score,
      highestPumpScore: Math.max(old?.highestPumpScore ?? score, score),
      lowestPumpScore: Math.min(old?.lowestPumpScore ?? score, score),
      stage,
      previousStage: old?.stage,
      risk: input.risk,
      price: input.price,
      side: input.side,
      source: input.source,
      observations: (old?.observations ?? 0) + 1,
    };
    existing.set(input.symbol, next);
  }

  const next = [...existing.values()]
    .filter((x) => now - x.lastSeenAt <= MAX_AGE_MS)
    .sort((a, b) => b.currentPumpScore - a.currentPumpScore || a.firstDetectedAt - b.firstDetectedAt)
    .slice(0, 250);
  saveRadarLifecycles(next);
  return next;
}
