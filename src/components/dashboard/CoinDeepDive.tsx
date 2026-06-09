import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMTF } from "@/lib/mtf-hook";
import { getKlines, type Interval, type Kline } from "@/lib/binance";
import { ema, atr } from "@/lib/engines/indicators";
import { cn } from "@/lib/utils";
import type { CoinRow } from "@/lib/market-view";
import type { useWatchlist } from "@/lib/watchlist";

type ChartTf = "5m" | "15m" | "1h" | "4h" | "1d";
const CHART_TFS: ChartTf[] = ["5m", "15m", "1h", "4h", "1d"];
const FUTURE_CANDLES: Record<ChartTf, number> = { "5m": 12, "15m": 8, "1h": 6, "4h": 4, "1d": 3 };

export function CoinDeepDive({ row, watchlist }: { row: CoinRow | null; watchlist?: ReturnType<typeof useWatchlist> }) {
  const [tf, setTf] = useState<ChartTf>("15m");
  const { data, isLoading } = useMTF(row?.snap.symbol ?? null);
  const chartQuery = useQuery({
    enabled: !!row?.snap.symbol,
    queryKey: ["deep-chart", row?.snap.symbol, tf],
    queryFn: () => getKlines(row!.snap.symbol, tf as Interval, 220),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  if (!row) {
    return (
      <div className="rounded-xl border bg-card p-6">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Coin Deep Dive</div>
        <div className="mt-4 text-sm text-muted-foreground">點擊上方表格中的任一幣種，查看 K 線、支撐壓力、預測蠟燭與進出場分析。</div>
      </div>
    );
  }

  const tfPred = data?.preds.find((p) => p.tf === tf);
  const bull = tfPred?.bull ?? 50;
  const bear = tfPred?.bear ?? 25;
  const neutral = Math.max(0, 100 - bull - bear);

  return (
    <div className="rounded-xl border bg-card p-6 space-y-5">
      <Header row={row} watchlist={watchlist} />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)] gap-5">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground">Hunter TradeView</div>
              <div className="text-sm text-muted-foreground">K 線 + EMA / VWAP / 支撐壓力 / 預測蠟燭 / 出場警示</div>
            </div>
            <div className="flex rounded-lg border bg-muted/30 p-1">
              {CHART_TFS.map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={() => setTf(x)}
                  className={cn(
                    "rounded-md px-3 py-1 text-xs font-mono transition",
                    tf === x ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {x}
                </button>
              ))}
            </div>
          </div>

          <HunterTradeView
            row={row}
            tf={tf}
            candles={chartQuery.data ?? []}
            bull={bull}
            bear={bear}
            loading={chartQuery.isLoading || chartQuery.isFetching}
          />
        </div>

        <div className="space-y-3">
          <DecisionCard row={row} />
          <TradeLevels row={row} candles={chartQuery.data ?? []} />
          <ExitCard row={row} />
          <PredictionSummary tf={tf} bull={bull} neutral={neutral} bear={bear} row={row} />
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <Metric label="Future" value={row.future} highlight={row.future >= 72} />
        <Metric label="Explosion" value={row.explosion} highlight={row.explosion >= 72} />
        <Metric label="Smart" value={row.smartMoney} highlight={row.decision.action === "SMART MONEY"} />
        <Metric label="RS" value={row.decision.rsScore} highlight={row.decision.inverseStrength} />
        <Metric label="Trade" value={row.decision.finalScore} highlight />
        <Metric label="Exit" value={row.exitRisk.score} highlight={row.exitRisk.score >= 70} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <TransitionPanel row={row} />
        <MtfPanel data={data} isLoading={isLoading} />
      </div>
    </div>
  );
}

function Header({ row, watchlist }: { row: CoinRow; watchlist?: ReturnType<typeof useWatchlist> }) {
  const isFav = watchlist?.set?.has(row.snap.symbol) ?? false;
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-3">
      <div>
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Coin Deep Dive</div>
        <div className="flex items-center gap-2">
          <h2 className="font-display text-2xl font-semibold font-mono">{row.snap.base}USDT</h2>
          <button
            type="button"
            onClick={() => watchlist?.toggle?.(row.snap.symbol)}
            className={cn("text-xl", isFav ? "text-primary" : "text-muted-foreground")}
            title="加入/移除自選"
          >
            {isFav ? "★" : "☆"}
          </button>
        </div>
      </div>
      <div className="text-right font-mono">
        <div className="text-lg">${fmt(row.snap.price)}</div>
        <div className={cn("text-sm", row.snap.pctChange24h >= 0 ? "text-bull" : "text-bear")}>
          {row.snap.pctChange24h >= 0 ? "+" : ""}{row.snap.pctChange24h.toFixed(2)}%
        </div>
      </div>
    </div>
  );
}

function DecisionCard({ row }: { row: CoinRow }) {
  return (
    <div className="rounded-lg bg-muted/30 p-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Current State</div>
          <div className="font-mono text-lg font-semibold mt-1">{row.state}</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Lazy Decision</div>
          <div className={cn("font-mono text-lg font-bold mt-1", gradeColor(row.decision.grade))}>
            {row.decision.grade} · {row.decision.action}
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-mono">
        <div className="rounded-md bg-background/55 p-2"><span className="text-muted-foreground">Future</span><span className="float-right text-primary">{row.future.toFixed(0)}</span></div>
        <div className="rounded-md bg-background/55 p-2"><span className="text-muted-foreground">Explosion</span><span className="float-right text-bull">{row.explosion.toFixed(0)}</span></div>
      </div>
      <div className="mt-3 text-xs text-muted-foreground">{row.decision.reasons.slice(0, 4).join(" · ")}</div>
    </div>
  );
}

function HunterTradeView({
  row,
  tf,
  candles,
  bull,
  bear,
  loading,
}: {
  row: CoinRow;
  tf: ChartTf;
  candles: Kline[];
  bull: number;
  bear: number;
  loading: boolean;
}) {
  const model = useMemo(() => buildChartModel(candles, row, tf, bull, bear), [candles, row, tf, bull, bear]);
  if (loading && candles.length === 0) {
    return <div className="h-[420px] rounded-xl border bg-muted/20 grid place-items-center text-sm text-muted-foreground">Loading chart…</div>;
  }
  if (!model) {
    return <div className="h-[420px] rounded-xl border bg-muted/20 grid place-items-center text-sm text-muted-foreground">K 線資料不足</div>;
  }

  const { view, chart, levels, future, last } = model;
  const w = 980;
  const h = 520;
  const pad = { l: 58, r: 86, t: 28, b: 44 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const total = chart.length + future.length;
  const gap = plotW / Math.max(1, total - 1);
  const candleW = Math.max(2, Math.min(8, gap * 0.55));
  const x = (i: number) => pad.l + i * gap;
  const y = (v: number) => pad.t + (view.max - v) / (view.max - view.min || 1) * plotH;

  return (
    <div className="rounded-xl border bg-background overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <div className="text-xs text-muted-foreground">
          <span className="font-mono text-foreground">{row.snap.symbol}</span> · {tf} · EMA20/50/200 · VWAP
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <Legend color="bg-bull" label="Bull Candle" />
          <Legend color="bg-primary" label="Prediction" />
          <Legend color="bg-bear" label="Exit Risk" />
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[520px] block bg-[#07111f]">
        <defs>
          <linearGradient id="smartZone" x1="0" x2="1">
            <stop offset="0" stopColor="#2563eb" stopOpacity="0.10" />
            <stop offset="1" stopColor="#f59e0b" stopOpacity="0.18" />
          </linearGradient>
          <filter id="chartGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="1.2" result="blur" />
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>
        <rect x="0" y="0" width={w} height={h} fill="#07111f" />
        {[0, 0.25, 0.5, 0.75, 1].map((g) => {
          const yy = pad.t + g * plotH;
          const val = view.max - g * (view.max - view.min);
          return (
            <g key={g}>
              <line x1={pad.l} x2={w - pad.r} y1={yy} y2={yy} stroke="#334155" strokeOpacity="0.55" />
              <text x={w - pad.r + 8} y={yy + 4} fontSize="10" fill="#94a3b8" fontFamily="monospace">{fmt(val)}</text>
            </g>
          );
        })}

        <rect x={x(Math.max(0, chart.length - 22))} y={y(levels.breakout)} width={x(total - 1) - x(Math.max(0, chart.length - 22))} height={Math.max(2, y(levels.invalidation) - y(levels.breakout))} fill="url(#smartZone)" rx="8" />
        <text x={x(Math.max(0, chart.length - 20)) + 6} y={y(levels.breakout) - 7} fontSize="10" fill="#f59e0b" fontFamily="monospace">Smart Money / Setup Zone</text>

        <LevelLine x1={pad.l} x2={w - pad.r} y={y(levels.resistance1)} label={`R1 ${fmt(levels.resistance1)}`} color="#fb7185" />
        <LevelLine x1={pad.l} x2={w - pad.r} y={y(levels.resistance2)} label={`R2 ${fmt(levels.resistance2)}`} color="#f43f5e" opacity={0.65} />
        <LevelLine x1={pad.l} x2={w - pad.r} y={y(levels.support1)} label={`S1 ${fmt(levels.support1)}`} color="#34d399" />
        <LevelLine x1={pad.l} x2={w - pad.r} y={y(levels.support2)} label={`S2 ${fmt(levels.support2)}`} color="#22c55e" opacity={0.65} />
        <LevelLine x1={pad.l} x2={w - pad.r} y={y(levels.breakout)} label={`Breakout ${fmt(levels.breakout)}`} color="#f59e0b" dashed />
        <LevelLine x1={pad.l} x2={w - pad.r} y={y(levels.invalidation)} label={`Invalid ${fmt(levels.invalidation)}`} color="#ef4444" dashed />
        <LevelLine x1={pad.l} x2={w - pad.r} y={y(levels.channelUpper)} label={`Upper Ch ${fmt(levels.channelUpper)}`} color="#60a5fa" dashed opacity={0.55} />
        <LevelLine x1={pad.l} x2={w - pad.r} y={y(levels.channelLower)} label={`Lower Ch ${fmt(levels.channelLower)}`} color="#60a5fa" dashed opacity={0.55} />

        <Polyline data={chart.map((c, i) => [x(i), y(c.ema20)])} color="#f59e0b" opacity={0.95} />
        <Polyline data={chart.map((c, i) => [x(i), y(c.ema50)])} color="#60a5fa" opacity={0.9} />
        <Polyline data={chart.map((c, i) => [x(i), y(c.ema200)])} color="#a78bfa" opacity={0.85} />
        <Polyline data={chart.map((c, i) => [x(i), y(c.vwap)])} color="#fb923c" opacity={0.9} dashed />

        {chart.map((c, i) => <Candle key={c.openTime} cx={x(i)} y={y} c={c} w={candleW} />)}
        {future.map((c, j) => <PredCandle key={j} cx={x(chart.length + j)} y={y} c={c} w={candleW} />)}

        <line x1={x(chart.length - 1)} x2={x(chart.length - 1)} y1={pad.t} y2={h - pad.b} stroke="#64748b" strokeDasharray="4 4" />
        <text x={x(chart.length - 1) + 6} y={pad.t + 14} fontSize="10" fill="#94a3b8" fontFamily="monospace">Now</text>

        {row.exitRisk.score >= 70 && (
          <g>
            <rect x={x(chart.length - 12)} y={pad.t + 10} width="165" height="26" rx="8" fill="hsl(var(--destructive))" opacity="0.15" stroke="hsl(var(--destructive))" />
            <text x={x(chart.length - 12) + 10} y={pad.t + 28} fontSize="11" fill="hsl(var(--destructive))" fontFamily="monospace">⚠ Exit Risk {row.exitRisk.score.toFixed(0)}</text>
          </g>
        )}

        <text x={pad.l} y={h - 12} fontSize="10" fill="#94a3b8" fontFamily="monospace">Prediction candles: {FUTURE_CANDLES[tf]} future {tf} bars · Bull {bull.toFixed(0)}% / Bear {bear.toFixed(0)}%</text>
        <text x={w - pad.r - 150} y={h - 12} fontSize="10" fill="#94a3b8" fontFamily="monospace">Last {fmt(last.close)}</text>
      </svg>
    </div>
  );
}

function buildChartModel(candles: Kline[], row: CoinRow, tf: ChartTf, bull: number, bear: number) {
  if (candles.length < 60) return null;
  // Mobile-first zoom: last 96 bars are enough for structure, avoid old outliers crushing the chart.
  const visible = candles.slice(-96);
  const closes = visible.map((c) => c.close);
  const e20 = ema(closes, 20);
  const e50 = ema(closes, 50);
  const e200 = ema(closes, Math.min(80, closes.length));
  let cumPV = 0;
  let cumV = 0;
  const chart = visible.map((c, i) => {
    const typical = (c.high + c.low + c.close) / 3;
    cumPV += typical * c.volume;
    cumV += c.volume;
    return { ...c, ema20: e20[i], ema50: e50[i], ema200: e200[i], vwap: cumV ? cumPV / cumV : c.close };
  });
  const recent = visible.slice(-56);
  const highs = recent.map((c) => c.high).sort((a, b) => b - a);
  const lows = recent.map((c) => c.low).sort((a, b) => a - b);
  const resistance1 = highs[Math.min(3, highs.length - 1)];
  const resistance2 = highs[Math.min(9, highs.length - 1)] ?? resistance1;
  const support1 = lows[Math.min(3, lows.length - 1)];
  const support2 = lows[Math.min(9, lows.length - 1)] ?? support1;
  const breakout = Math.max(...recent.slice(-28).map((c) => c.high));
  const invalidation = Math.min(...recent.slice(-28).map((c) => c.low));
  const a = Math.max(atr(visible, 14), visible[visible.length - 1].close * 0.006);
  const last = visible[visible.length - 1];
  const future = buildFutureCandles(last.close, a, tf, bull, bear, FUTURE_CANDLES[tf]);
  const channelUpper = last.close + a * 3.2;
  const channelLower = last.close - a * 3.2;
  const focusPrices = [
    ...visible.slice(-72).flatMap((c) => [c.high, c.low, c.close]),
    ...future.flatMap((c) => [c.high, c.low, c.close]),
    resistance1, resistance2, support1, support2, breakout, invalidation, channelUpper, channelLower, last.close,
  ].filter(Number.isFinite).sort((a, b) => a - b);
  const q = (pct: number) => focusPrices[Math.min(focusPrices.length - 1, Math.max(0, Math.floor(focusPrices.length * pct)))];
  let min = q(0.02);
  let max = q(0.98);
  const center = last.close;
  const minRange = Math.max(a * 7, center * 0.025);
  if (max - min < minRange) {
    min = center - minRange / 2;
    max = center + minRange / 2;
  }
  const pad = (max - min) * 0.10 || last.close * 0.02;
  return { chart, future, last, view: { min: min - pad, max: max + pad }, levels: { resistance1, resistance2, support1, support2, breakout, invalidation, channelUpper, channelLower } };
}

function buildFutureCandles(lastPrice: number, a: number, tf: ChartTf, bull: number, bear: number, count: number) {
  const dir = (bull - bear) / 100;
  const tfScale: Record<ChartTf, number> = { "5m": 0.6, "15m": 0.85, "1h": 1.25, "4h": 1.6, "1d": 2.2 };
  const step = Math.min(0.035, (a / lastPrice) * tfScale[tf] * (0.18 + Math.abs(dir) * 0.55));
  const candles: Array<Pick<Kline, "open" | "high" | "low" | "close">> = [];
  let open = lastPrice;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin((i + 1) * 1.15) * step * 0.28;
    const drift = dir * step * (0.55 + i / (count * 1.8));
    const close = open * (1 + drift + wave);
    const wick = Math.max(a * 0.45, open * step * 0.35);
    const high = Math.max(open, close) + wick * (0.7 + i / count);
    const low = Math.min(open, close) - wick * (0.7 + (count - i) / count * 0.25);
    candles.push({ open, high, low, close });
    open = close;
  }
  return candles;
}

function Candle({ cx, y, c, w }: { cx: number; y: (v: number) => number; c: Kline; w: number }) {
  const up = c.close >= c.open;
  const color = up ? "#22c55e" : "#ef4444";
  const yOpen = y(c.open);
  const yClose = y(c.close);
  const bodyY = Math.min(yOpen, yClose);
  const bodyH = Math.max(2, Math.abs(yOpen - yClose));
  return (
    <g>
      <line x1={cx} x2={cx} y1={y(c.high)} y2={y(c.low)} stroke={color} strokeWidth="1.6" />
      <rect x={cx - w / 2} y={bodyY} width={w} height={bodyH} rx="1" fill={color} opacity="1" filter="url(#chartGlow)" />
    </g>
  );
}

function PredCandle({ cx, y, c, w }: { cx: number; y: (v: number) => number; c: Pick<Kline, "open" | "high" | "low" | "close">; w: number }) {
  const up = c.close >= c.open;
  const color = up ? "#f59e0b" : "#fb7185";
  const yOpen = y(c.open);
  const yClose = y(c.close);
  return (
    <g opacity="0.82">
      <line x1={cx} x2={cx} y1={y(c.high)} y2={y(c.low)} stroke={color} strokeWidth="1.4" strokeDasharray="3 3" />
      <rect x={cx - w / 2} y={Math.min(yOpen, yClose)} width={w} height={Math.max(2, Math.abs(yOpen - yClose))} rx="1" fill={color} opacity="0.28" stroke={color} strokeDasharray="3 2" />
    </g>
  );
}

function LevelLine({ x1, x2, y, label, color, dashed, opacity = 0.78 }: { x1: number; x2: number; y: number; label: string; color: string; dashed?: boolean; opacity?: number }) {
  return (
    <g opacity={opacity}>
      <line x1={x1} x2={x2} y1={y} y2={y} stroke={color} strokeWidth="1" strokeDasharray={dashed ? "6 4" : undefined} />
      <text x={x2 - 4} y={y - 5} textAnchor="end" fontSize="10" fill={color} fontFamily="monospace">{label}</text>
    </g>
  );
}

function Polyline({ data, color, opacity = 1, dashed }: { data: number[][]; color: string; opacity?: number; dashed?: boolean }) {
  const points = data.filter((p) => Number.isFinite(p[1])).map((p) => p.join(",")).join(" ");
  return <polyline points={points} fill="none" stroke={color} strokeWidth="1.3" opacity={opacity} strokeDasharray={dashed ? "5 4" : undefined} />;
}

function TradeLevels({ row, candles }: { row: CoinRow; candles: Kline[] }) {
  const levels = useMemo(() => estimateTradeLevels(row, candles), [row, candles]);
  return (
    <div className="rounded-lg border bg-card/70 p-4">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Entry / SL / TP</div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-mono">
        <Info label="Entry" value={fmt(levels.entry)} cls="text-primary" />
        <Info label="SL" value={fmt(levels.stop)} cls="text-bear" />
        <Info label="TP1" value={fmt(levels.tp1)} cls="text-bull" />
        <Info label="TP2" value={fmt(levels.tp2)} cls="text-bull" />
      </div>
      <div className="mt-3 rounded-md bg-muted/40 p-2 text-xs text-muted-foreground flex justify-between">
        <span>RR</span><span className="font-mono text-foreground">{levels.rr.toFixed(2)}</span>
      </div>
    </div>
  );
}

function estimateTradeLevels(row: CoinRow, candles: Kline[]) {
  const price = row.snap.price;
  const recent = candles.length ? candles.slice(-48) : [];
  const support = recent.length ? Math.min(...recent.slice(-24).map((c) => c.low)) : price * 0.97;
  const resistance = recent.length ? Math.max(...recent.slice(-24).map((c) => c.high)) : price * 1.05;
  const entry = row.decision.action === "ENTRY NOW" ? price : Math.max(price, resistance);
  const stop = Math.min(price * 0.985, support * 0.997);
  const risk = Math.max(1e-12, entry - stop);
  const tp1 = Math.max(resistance, entry + risk * 1.6);
  const tp2 = entry + risk * 2.8;
  return { entry, stop, tp1, tp2, rr: (tp2 - entry) / risk };
}

function ExitCard({ row }: { row: CoinRow }) {
  return (
    <div className={cn("rounded-lg p-4", row.exitRisk.score >= 85 ? "bg-bear/15 ring-1 ring-bear/40" : row.exitRisk.score >= 70 ? "bg-bear/10" : row.exitRisk.score >= 45 ? "bg-warn/10" : "bg-muted/30")}>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Exit Engine</div>
          <div className={cn("font-mono text-lg font-bold mt-1", row.exitRisk.score >= 70 ? "text-bear" : row.exitRisk.score >= 45 ? "text-[color:var(--warn)]" : "text-bull")}>
            {row.exitRisk.level} · {row.exitRisk.score.toFixed(0)}
          </div>
        </div>
        <div className="text-xs text-muted-foreground text-right max-w-[62%]">{row.exitRisk.action}</div>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">{row.exitRisk.reasons.slice(0, 3).join(" · ")}</div>
    </div>
  );
}

function PredictionSummary({ tf, bull, neutral, bear, row }: { tf: ChartTf; bull: number; neutral: number; bear: number; row: CoinRow }) {
  return (
    <div className="rounded-lg border bg-card/70 p-4">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Prediction Summary</div>
      <div className="mt-2 font-display text-lg font-semibold">未來 {tf} 蠟燭預測</div>
      <div className="mt-3 space-y-1.5">
        <Bar label="Bull" v={bull} cls="bg-bull" />
        <Bar label="Neutral" v={neutral} cls="bg-neutral/60" />
        <Bar label="Bear" v={bear} cls="bg-bear" />
      </div>
      <div className="mt-3 text-xs text-muted-foreground">{row.decision.grade} 級 · {row.state} · Exit Risk {row.exitRisk.score.toFixed(0)}</div>
    </div>
  );
}

function TransitionPanel({ row }: { row: CoinRow }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Transition Prediction</div>
      <div className="space-y-1.5">
        {row.transitions.map((t) => (
          <div key={t.to} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-3">
            <div className="text-sm font-mono">→ {t.to}</div>
            <div className="relative h-1.5 rounded-full bg-muted overflow-hidden"><div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${t.prob * 100}%` }} /></div>
            <div className="font-mono text-xs text-right">{(t.prob * 100).toFixed(0)}%</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MtfPanel({ data, isLoading }: { data: ReturnType<typeof useMTF>["data"]; isLoading: boolean }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Multi-Timeframe Prediction</div>
        {data && <div className="text-xs font-mono">Alignment <span className="text-primary font-semibold">{data.alignment.toFixed(0)}</span>/100</div>}
      </div>
      {isLoading && <div className="text-xs text-muted-foreground">Loading klines…</div>}
      {data && <div className="space-y-1.5">{data.preds.map((p) => <div key={p.tf} className="grid grid-cols-[3rem_1fr_3rem] items-center gap-3"><div className="text-xs font-mono text-muted-foreground">{p.tf}</div><div className="flex h-2 rounded-full overflow-hidden bg-muted"><div className="bg-bull" style={{ width: `${p.bull}%` }} /><div className="bg-neutral/60" style={{ width: `${p.neutral}%` }} /><div className="bg-bear" style={{ width: `${p.bear}%` }} /></div><div className={cn("font-mono text-xs text-right", p.score > 10 ? "text-bull" : p.score < -10 ? "text-bear" : "text-neutral")}>{p.score > 0 ? "+" : ""}{p.score.toFixed(0)}</div></div>)}</div>}
    </div>
  );
}

function Metric({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return <div className={cn("rounded-lg p-3", highlight ? "bg-primary/10 ring-1 ring-primary/40" : "bg-muted/40")}><div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div><div className={cn("font-mono text-2xl font-semibold mt-0.5", highlight ? "text-primary" : "text-foreground")}>{value.toFixed(0)}</div></div>;
}
function Info({ label, value, cls }: { label: string; value: string; cls?: string }) { return <div className="rounded-md bg-muted/40 p-2"><div className="text-[10px] text-muted-foreground uppercase tracking-widest">{label}</div><div className={cn("mt-1", cls)}>{value}</div></div>; }
function Bar({ label, v, cls }: { label: string; v: number; cls: string }) { return <div className="grid grid-cols-[4.5rem_1fr_3rem] items-center gap-2 text-xs"><span className="font-mono text-muted-foreground">{label}</span><span className="h-2 rounded-full bg-muted overflow-hidden"><span className={cn("block h-full rounded-full", cls)} style={{ width: `${v}%` }} /></span><span className="font-mono text-right">{v.toFixed(0)}%</span></div>; }
function Legend({ color, label }: { color: string; label: string }) { return <span className="inline-flex items-center gap-1"><span className={cn("h-2 w-2 rounded-full", color)} />{label}</span>; }
function gradeColor(g: string) { if (g === "A+") return "text-primary"; if (g === "A") return "text-bull"; if (g === "B") return "text-[color:var(--warn)]"; if (g === "D") return "text-bear"; return "text-muted-foreground"; }
function fmt(n: number) { if (!Number.isFinite(n)) return "-"; return n >= 100 ? n.toFixed(2) : n >= 1 ? n.toFixed(4).replace(/\.0+$/, "") : n.toPrecision(5); }
