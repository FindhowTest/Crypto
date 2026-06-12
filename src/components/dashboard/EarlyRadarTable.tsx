import { cn } from "@/lib/utils";
import type { CoinRow } from "@/lib/market-view";
import type { CoinState } from "@/lib/engines/scoring";
import type { useWatchlist } from "@/lib/watchlist";

const STATE_COLOR: Record<CoinState, string> = {
  "New Money": "bg-[color:var(--chart-4)]/15 text-[color:var(--chart-4)]",
  Building: "bg-warn/10 text-[color:var(--warn)]",
  Setup: "bg-primary/15 text-primary",
  Entry: "bg-bull/10 text-bull",
  Weakening: "bg-bear/10 text-bear",
};

export function EarlyRadarTable({
  rows,
  onSelect,
  selected,
  watchlist,
}: {
  rows: CoinRow[];
  onSelect: (sym: string) => void;
  selected: string | null;
  watchlist: ReturnType<typeof useWatchlist>;
}) {
  const top = [...rows].sort((a, b) => b.decision.futureProbability - a.decision.futureProbability).slice(0, 50);
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="px-6 py-4 border-b flex items-baseline justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">
            Full Scan Detail
          </div>
          <h2 className="font-display text-2xl font-semibold">全市場掃描明細</h2>
        </div>
        <div className="text-xs text-muted-foreground font-mono">
          Top 50 · sorted by Future Probability
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/40">
            <tr className="text-[10px] uppercase tracking-widest text-muted-foreground">
              <th className="text-left px-4 py-2">Symbol</th>
              <th className="text-left px-2 py-2">Sector</th>
              <th className="text-right px-2 py-2">24h %</th>
              <th className="text-right px-2 py-2">Future</th>
              <th className="text-right px-2 py-2">Explode</th>
              <th className="text-right px-2 py-2">Current</th>
              <th className="text-right px-2 py-2">Smart</th>
              <th className="text-right px-2 py-2">RS</th>
              <th className="text-right px-2 py-2">Pattern</th>
              <th className="text-right px-2 py-2">OI</th>
              <th className="text-left px-3 py-2">State</th>
              <th className="text-left px-3 py-2">Next</th>
              <th className="text-right px-2 py-2">Exit</th>
              <th className="text-right px-3 py-2">Trade</th>
            </tr>
          </thead>
          <tbody>
            {top.map((r) => {
              const next = r.transitions[0];
              const isSel = r.snap.symbol === selected;
              return (
                <tr
                  key={r.snap.symbol}
                  onClick={() => onSelect(r.snap.symbol)}
                  className={cn(
                    "border-t border-border/50 cursor-pointer hover:bg-accent/30 transition-colors",
                    isSel && "bg-accent/50",
                  )}
                >
                  <td className="px-4 py-2 font-mono font-semibold">
                    <span className="inline-flex items-center gap-2">
                      <span>{r.snap.base}</span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); watchlist.toggle(r.snap.symbol); }}
                        className={cn("text-xs", watchlist.set.has(r.snap.symbol) ? "text-primary" : "text-muted-foreground")}
                        title="加入/移除自選"
                      >
                        {watchlist.set.has(r.snap.symbol) ? "★" : "☆"}
                      </button>
                    </span>
                  </td>
                  <td className="px-2 py-2 text-xs text-muted-foreground">{r.snap.sector}</td>
                  <td
                    className={cn(
                      "px-2 py-2 font-mono text-right",
                      r.snap.pctChange24h >= 0 ? "text-bull" : "text-bear",
                    )}
                  >
                    {r.snap.pctChange24h >= 0 ? "+" : ""}
                    {r.snap.pctChange24h.toFixed(2)}%
                  </td>
                  <td className="px-2 py-2 font-mono text-right font-semibold text-primary">{r.decision.futureProbability.toFixed(0)}</td>
                  <td className="px-2 py-2 font-mono text-right">{r.decision.explosionScore.toFixed(0)}</td>
                  <td className="px-2 py-2 font-mono text-right">{r.decision.currentStrength.toFixed(0)}</td>
                  <td className="px-2 py-2 font-mono text-right">{r.smartMoney.toFixed(0)}</td>
                  <td className="px-2 py-2 font-mono text-right">{r.decision.rsScore.toFixed(0)}</td>
                  <td className="px-2 py-2 font-mono text-right text-primary">{r.pattern.winRate.toFixed(0)}</td>
                  <td className="px-2 py-2 font-mono text-right">{r.derivative.oiAccel.toFixed(0)}</td>
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        "rounded px-2 py-0.5 text-[10px] font-mono uppercase",
                        STATE_COLOR[r.state],
                      )}
                    >
                      {r.state}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground font-mono">
                    {next ? `→ ${next.to} ${(next.prob * 100).toFixed(0)}%` : "—"}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    <span className={cn("rounded px-2 py-0.5 text-[10px] font-bold", r.exitRisk.score >= 75 ? "bg-bear/10 text-bear" : r.exitRisk.score >= 55 ? "bg-warn/10 text-[color:var(--warn)]" : "bg-muted text-muted-foreground")}>{r.exitRisk.score.toFixed(0)}</span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    <span
                      className={cn(
                        "rounded px-2 py-0.5 text-[10px] font-bold",
                        r.decision.action === "ENTRY NOW"
                          ? "bg-primary text-primary-foreground"
                          : r.decision.action === "SETUP"
                            ? "bg-warn/10 text-[color:var(--warn)]"
                            : r.decision.action === "SMART MONEY"
                              ? "bg-primary/10 text-primary"
                              : r.decision.action === "WATCHLIST"
                                ? "bg-muted text-muted-foreground"
                                : "bg-bear/10 text-bear",
                      )}
                    >
                      {r.decision.grade} · {r.decision.futureProbability.toFixed(0)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
