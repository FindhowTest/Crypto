import { useMTF } from "@/lib/mtf-hook";
import { cn } from "@/lib/utils";
import type { CoinRow } from "@/lib/market-view";

export function CoinDeepDive({ row }: { row: CoinRow | null }) {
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
          <h2 className="font-display text-2xl font-semibold font-mono">{row.snap.base}USDT</h2>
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

      <div className="grid grid-cols-5 gap-3">
        <Metric label="NMS" value={row.nms} />
        <Metric label="Momentum" value={row.momentum} />
        <Metric label="Potential" value={row.potential} />
        <Metric label="RS" value={row.decision.rsScore} highlight={row.decision.inverseStrength} />
        <Metric label="Trade" value={row.decision.finalScore} highlight />
      </div>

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
