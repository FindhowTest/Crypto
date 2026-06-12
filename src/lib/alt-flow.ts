// Free public altcoin-flow signal. No paid API key required.
// Source: CoinGecko global endpoint. This is real market-cap/dominance data,
// not a fake holder/whale proxy. If unavailable, caller should treat it neutral.

export interface AltFlow {
  score: number; // 0..100, higher = altcoin-friendly environment
  btcDominance?: number;
  ethDominance?: number;
  totalMarketCapChange24h?: number;
  btcDominanceDelta?: number;
  ethDominanceDelta?: number;
  historyPoints?: number;
  source: "coingecko" | "neutral-fallback";
  reason: string;
}

const COINGECKO_GLOBAL = "https://api.coingecko.com/api/v3/global";

const DOM_HISTORY: { ts: number; btc?: number; eth?: number; totalChange?: number }[] = [];
function pushDominancePoint(point: { btc?: number; eth?: number; totalChange?: number }) {
  DOM_HISTORY.push({ ts: Date.now(), ...point });
  while (DOM_HISTORY.length > 96) DOM_HISTORY.shift();
}
function deltaFromHistory(key: "btc" | "eth"): number | undefined {
  const latest = DOM_HISTORY[DOM_HISTORY.length - 1]?.[key];
  const first = DOM_HISTORY.find((x) => Number.isFinite(x[key]))?.[key];
  if (!Number.isFinite(latest) || !Number.isFinite(first)) return undefined;
  return Number(latest) - Number(first);
}

function clamp(n: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, n));
}

function norm(n: number, lo: number, hi: number) {
  if (hi === lo) return 50;
  return clamp(((n - lo) / (hi - lo)) * 100);
}

export async function getAltFlow(): Promise<AltFlow> {
  try {
    const res = await fetch(COINGECKO_GLOBAL, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`CoinGecko global ${res.status}`);
    const json = await res.json();
    const data = json?.data ?? {};
    const btc = Number(data.market_cap_percentage?.btc ?? NaN);
    const eth = Number(data.market_cap_percentage?.eth ?? NaN);
    const change = Number(data.market_cap_change_percentage_24h_usd ?? NaN);

    pushDominancePoint({
      btc: Number.isFinite(btc) ? btc : undefined,
      eth: Number.isFinite(eth) ? eth : undefined,
      totalChange: Number.isFinite(change) ? change : undefined,
    });
    const btcDelta = deltaFromHistory("btc");
    const ethDelta = deltaFromHistory("eth");
    const altDominance = Number.isFinite(btc) && Number.isFinite(eth) ? 100 - btc - eth : 40;
    // Score favors: total market up, healthy non-BTC/ETH share, and falling BTC dominance while app is running.
    const marketScore = Number.isFinite(change) ? norm(change, -4, 5) : 50;
    const altShareScore = norm(altDominance, 25, 55);
    const btcDeltaScore = Number.isFinite(btcDelta) ? clamp(50 - Number(btcDelta) * 28) : 50;
    const ethDeltaScore = Number.isFinite(ethDelta) ? clamp(50 + Number(ethDelta) * 18) : 50;
    const btcCrowdingPenalty = Number.isFinite(btc) ? clamp((btc - 52) * 2.5, 0, 25) : 0;
    const score = clamp(marketScore * 0.35 + altShareScore * 0.3 + btcDeltaScore * 0.25 + ethDeltaScore * 0.1 - btcCrowdingPenalty);

    return {
      score,
      btcDominance: Number.isFinite(btc) ? btc : undefined,
      ethDominance: Number.isFinite(eth) ? eth : undefined,
      totalMarketCapChange24h: Number.isFinite(change) ? change : undefined,
      btcDominanceDelta: Number.isFinite(btcDelta) ? btcDelta : undefined,
      ethDominanceDelta: Number.isFinite(ethDelta) ? ethDelta : undefined,
      historyPoints: DOM_HISTORY.length,
      source: "coingecko",
      reason: `BTC.D ${Number.isFinite(btc) ? btc.toFixed(1) : "—"}% ${Number.isFinite(btcDelta) ? `(${Number(btcDelta) >= 0 ? "+" : ""}${Number(btcDelta).toFixed(2)})` : ""} · ETH.D ${Number.isFinite(eth) ? eth.toFixed(1) : "—"}% · Total ${Number.isFinite(change) ? `${change.toFixed(2)}%` : "—"}`,
    };
  } catch {
    return {
      score: 50,
      source: "neutral-fallback",
      reason: "Alt Flow neutral: CoinGecko global data unavailable",
    };
  }
}
