import { useMTF } from "@/lib/mtf-hook";
import { cn } from "@/lib/utils";
import type { CoinRow } from "@/lib/market-view";
import type { useWatchlist } from "@/lib/watchlist";

export function CoinDeepDive({ row, watchlist }: { row: CoinRow | null; watchlist: ReturnType<typeof useWatchlist> }) {
  const { data, isLoading } = useMTF(row?.snap.symbol ?? null);

  if (!row) {
    return (
      <div className="rounded-xl border bg-card p-6">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">
          Coin Deep Dive
        </div>
        <div className="mt-4 text-sm text-muted-foreground">
          點擊上方表格中的任一幣種，查看多週期共振分析。
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-card p-6 space-y-5">
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">
            Coin Deep Dive
          </div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-semibold font-mono">{row.snap.base}USDT</h2>
            <button
              type="button"
              onClick={() => watchlist.toggle(row.snap.symbol)}
              className={cn("text-xl", watchlist.set.has(row.snap.symbol) ? "text-primary" : "text-muted-foreground")}
              title="加入/移除自選"
            >
              {watchlist.set.has(row.snap.symbol) ? "★" : "☆"}
            </button>
          </div>
        </div>
        <div className="text-right font-mono">
          <div className="text-lg">${row.snap.price.toFixed(6).replace(/\.?0+$/, "")}</div>
          <div className={cn("text-sm", row.snap.pctChange24h >= 0 ? "text-bull" : "text-bear")}>
            {row.snap.pctChange24h >= 0 ? "+" : ""}
            {row.snap.pctChange24h.toFixed(2)}%
          </div>
        </div>
      </div>

      <div className="rounded-lg bg-muted/30 p-4 grid grid-cols-2 gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Current State
          </div>
          <div className="font-mono text-lg font-semibold mt-1">{row.state}</div>
          <div className="text-[10px] text-muted-foreground mt-1">Signal {row.decision.signal}</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Lazy Trade Decision
          </div>
          <div
            className={cn(
              "font-mono text-lg font-bold mt-1",
              row.decision.action === "ENTRY NOW"
                ? "text-primary"
                : row.decision.action === "SETUP"
                  ? "text-[color:var(--warn)]"
                  : row.decision.action === "NO TRADE"
                    ? "text-bear"
                    : "text-muted-foreground",
            )}
          >
            {row.decision.grade} · {row.decision.action}
          </div>
        </div>
        <div className="col-span-2 text-xs text-muted-foreground">
          {row.decision.reasons.slice(0, 3).join(" · ")}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <Metric label="Future" value={row.decision.futureProbability} highlight />
        <Metric label="Explosion" value={row.decision.explosionScore} highlight={row.decision.explosionScore >= 75} />
        <Metric label="Current" value={row.decision.currentStrength} />
        <Metric label="Smart" value={row.smartMoney} highlight={row.decision.action === "SMART MONEY"} />
        <Metric label="Confidence" value={row.decision.confidence} />
        <Metric label="Exit" value={row.exitRisk.score} highlight={row.exitRisk.score >= 70} />
        <Metric label="Pattern" value={row.pattern.winRate} highlight={row.pattern.winRate >= 68} />
        <Metric label="OI Hist" value={row.derivative.oiAccel} highlight={row.derivative.oiAccel >= 70} />
        <Metric label="L/S" value={row.derivative.longShortScore} highlight={row.derivative.longShortScore >= 70} />
      </div>

      <div className="rounded-lg bg-muted/30 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Pattern Win Rate</div>
            <div className={cn("font-mono text-lg font-bold mt-1", row.pattern.winRate >= 68 ? "text-primary" : row.pattern.winRate >= 55 ? "text-[color:var(--warn)]" : "text-muted-foreground")}>
              {row.pattern.winRate.toFixed(0)}%
            </div>
          </div>
          <div className="text-right text-xs text-muted-foreground max-w-[65%]">
            {row.pattern.label}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-mono text-muted-foreground">
          <div>OI change {row.derivative.oiChangePct >= 0 ? "+" : ""}{row.derivative.oiChangePct.toFixed(2)}%</div>
          <div className="text-right">L/S {row.derivative.longShortRatio ? row.derivative.longShortRatio.toFixed(2) : "—"}</div>
        </div>
      </div>

      <div className={cn("rounded-lg p-4", row.exitRisk.score >= 85 ? "bg-bear/15 ring-1 ring-bear/40" : row.exitRisk.score >= 70 ? "bg-bear/10" : row.exitRisk.score >= 45 ? "bg-warn/10" : "bg-muted/30")}>
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Exit Engine</div>
            <div className={cn("font-mono text-lg font-bold mt-1", row.exitRisk.score >= 70 ? "text-bear" : row.exitRisk.score >= 45 ? "text-[color:var(--warn)]" : "text-bull")}>
              {row.exitRisk.action} · {row.exitRisk.score.toFixed(0)}
            </div>
          </div>
          <div className="text-xs text-muted-foreground text-right max-w-[60%]">
            {row.exitRisk.reasons.slice(0, 2).join(" · ")}
          </div>
        </div>
      </div>

      {row.exitRisk.score >= 55 && (
        <div className="rounded-lg border border-bear/30 bg-bear/5 p-4">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Exit Engine</div>
          <div className="font-mono text-lg font-bold mt-1 text-bear">
            {row.exitRisk.action} · {row.exitRisk.score.toFixed(0)}
          </div>
          <div className="text-xs text-muted-foreground mt-1">{row.exitRisk.reasons.join(" · ")}</div>
        </div>
      )}

      <div>
        <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
          Transition Prediction
        </div>
        <div className="space-y-1.5">
          {row.transitions.map((t) => (
            <div key={t.to} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-3">
              <div className="text-sm font-mono">→ {t.to}</div>
              <div className="relative h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-primary"
                  style={{ width: `${t.prob * 100}%` }}
                />
              </div>
              <div className="font-mono text-xs text-right">{(t.prob * 100).toFixed(0)}%</div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-baseline justify-between mb-2">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">
            Multi-Timeframe Prediction
          </div>
          {data && (
            <div className="text-xs font-mono">
              Alignment{" "}
              <span className="text-primary font-semibold">{data.alignment.toFixed(0)}</span>/100
            </div>
          )}
        </div>
        {isLoading && <div className="text-xs text-muted-foreground">Loading klines…</div>}
        {data && (
          <div className="space-y-1.5">
            {data.preds.map((p) => (
              <div key={p.tf} className="grid grid-cols-[3rem_1fr_3rem] items-center gap-3">
                <div className="text-xs font-mono text-muted-foreground">{p.tf}</div>
                <div className="flex h-2 rounded-full overflow-hidden bg-muted">
                  <div className="bg-bull" style={{ width: `${p.bull}%` }} />
                  <div className="bg-neutral/60" style={{ width: `${p.neutral}%` }} />
                  <div className="bg-bear" style={{ width: `${p.bear}%` }} />
                </div>
                <div
                  className={cn(
                    "font-mono text-xs text-right",
                    p.score > 10 ? "text-bull" : p.score < -10 ? "text-bear" : "text-neutral",
                  )}
                >
                  {p.score > 0 ? "+" : ""}
                  {p.score.toFixed(0)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {data && <PredictionCandle row={row} bull1h={data.preds.find((p) => p.tf === "1h")?.bull ?? 33} bear1h={data.preds.find((p) => p.tf === "1h")?.bear ?? 33} />}
    </div>
  );
}

function PredictionCandle({ row, bull1h, bear1h }: { row: CoinRow; bull1h: number; bear1h: number }) {
  const neutral = Math.max(0, 100 - bull1h - bear1h);
  const confidence = Math.max(bull1h, bear1h, neutral);
  const dir = bull1h >= bear1h ? 1 : -1;
  const modelBias = (row.decision.futureProbability * 0.3 + row.decision.explosionScore * 0.25 + row.smartMoney * 0.18 + row.decision.rsScore * 0.12 + row.pattern.winRate * 0.15) / 100;
  const volatility = Math.max(0.012, Math.min(0.08, Math.abs(row.snap.pctChange24h) / 100 / 3 + row.nms / 3500));
  const expectedMove = volatility * (0.25 + confidence / 220 + modelBias * 0.35);
  const mid = row.snap.price * (1 + dir * expectedMove);
  const high = Math.max(row.snap.price, mid) * (1 + volatility * 0.7);
  const low = Math.min(row.snap.price, mid) * (1 - volatility * 0.7);
  const fmt = (n: number) => (n >= 1 ? n.toFixed(4) : n.toPrecision(5));

  return (
    <div className="rounded-lg bg-muted/30 p-4">
      <div className="flex items-baseline justify-between mb-3">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Prediction Candle</div>
          <div className="font-display text-lg font-semibold">未來 1H 預測區間</div>
        </div>
        <div className="font-mono text-xs text-right">
          <div className="text-bull">↑ {bull1h.toFixed(0)}%</div>
          <div className="text-neutral">→ {neutral.toFixed(0)}%</div>
          <div className="text-bear">↓ {bear1h.toFixed(0)}%</div>
        </div>
      </div>

      <div className="relative h-16 rounded-lg bg-background/60 overflow-hidden border border-border/50">
        <div className="absolute inset-y-0 left-[58%] w-px bg-border" />
        <div className="absolute top-3 bottom-3 left-[58%] right-4 rounded-r-full bg-primary/10 border border-primary/30" />
        <div className="absolute top-1/2 left-[58%] right-4 h-0.5 bg-primary" />
        <div className="absolute top-2 right-3 text-[10px] font-mono text-bull">H {fmt(high)}</div>
        <div className="absolute top-1/2 -translate-y-1/2 right-3 text-[10px] font-mono text-primary">M {fmt(mid)}</div>
        <div className="absolute bottom-2 right-3 text-[10px] font-mono text-bear">L {fmt(low)}</div>
        <div className="absolute top-1/2 -translate-y-1/2 left-3 text-[10px] font-mono text-muted-foreground">Now {fmt(row.snap.price)}</div>
      </div>
      <div className="mt-2 text-[11px] text-muted-foreground">
        Truth Mode：使用真實 Binance 價格/量/OI/Funding、Long/Short、免費 Alt Flow 與 Pattern Win Rate 產生模型偏移；不是保證走勢，用來輔助 TP/SL 與是否追價。
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg p-3",
        highlight ? "bg-primary/10 ring-1 ring-primary/40" : "bg-muted/40",
      )}
    >
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div
        className={cn(
          "font-mono text-2xl font-semibold mt-0.5",
          highlight ? "text-primary" : "text-foreground",
        )}
      >
        {value.toFixed(0)}
      </div>
    </div>
  );
}
