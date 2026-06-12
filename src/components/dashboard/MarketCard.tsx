import { cn } from "@/lib/utils";
import type { BtcRegime, Regime } from "@/lib/engines/regime";
import type { AltFlow } from "@/lib/alt-flow";

const STYLE: Record<Regime, { bg: string; border: string; text: string; label: string }> = {
  Bull:  { bg: "bg-bull/10", border: "border-[color:var(--bull)]/40",    text: "text-bull",  label: "BULL" },
  Range: { bg: "bg-warn/10", border: "border-[color:var(--warn)]/40",    text: "text-[color:var(--warn)]", label: "RANGE" },
  Bear:  { bg: "bg-bear/10", border: "border-[color:var(--bear)]/40",    text: "text-bear",  label: "BEAR" },
  Panic: { bg: "bg-bear/10", border: "border-[color:var(--panic)]/60",   text: "text-[color:var(--panic)]", label: "PANIC" },
};

export function MarketCard({ regime, altFlow }: { regime: BtcRegime | undefined; altFlow?: AltFlow }) {
  if (!regime) return <Skeleton />;
  const st = STYLE[regime.regime];
  return (
    <div className={cn("rounded-xl border p-6 bg-card", st.border)}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">BTC Market Regime</div>
          <div className={cn("font-display text-5xl font-bold mt-1", st.text)}>{st.label}</div>
          <div className="text-sm text-muted-foreground mt-2">
            Composite score <span className="font-mono text-foreground">{regime.score.toFixed(0)}</span>
            <span className="mx-2">·</span>
            Confidence <span className="font-mono text-foreground">{regime.confidence.toFixed(0)}%</span>
          </div>
        </div>
        <div className={cn("rounded-lg px-3 py-2 text-xs font-mono uppercase", st.bg, st.text)}>
          {regime.regime}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mt-5">
        {regime.slices.map(s => (
          <div key={s.tf} className="rounded-lg bg-muted/40 px-3 py-2">
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{s.tf}</div>
            <div className={cn("text-sm font-mono mt-0.5",
              s.trend === "up" ? "text-bull" : s.trend === "down" ? "text-bear" : "text-neutral")}>
              {s.trend.toUpperCase()} · {s.score.toFixed(0)}
            </div>
            <div className="text-[10px] text-muted-foreground mt-1 font-mono">
              RSI {s.rsi14.toFixed(0)}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-lg border border-border/50 bg-muted/30 px-3 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Altcoin Flow</div>
            <div className="font-mono text-lg font-bold text-primary">{altFlow ? altFlow.score.toFixed(0) : "—"}</div>
          </div>
          <div className="text-right text-[10px] text-muted-foreground max-w-[70%]">
            {altFlow?.reason ?? "CoinGecko global market data loading…"}
          </div>
        </div>
      </div>

      <ul className="mt-4 space-y-1 text-xs text-muted-foreground">
        {regime.reasons.map((r, i) => <li key={i}>· {r}</li>)}
      </ul>
    </div>
  );
}

function Skeleton() {
  return <div className="rounded-xl border p-6 bg-card animate-pulse h-64" />;
}
