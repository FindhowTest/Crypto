import { cn } from "@/lib/utils";
import type { SectorRollup } from "@/lib/engines/scoring";

export function SectorRotation({ sectors }: { sectors: SectorRollup[] | undefined }) {
  if (!sectors) return <div className="rounded-xl border p-6 bg-card animate-pulse h-64" />;
  return (
    <div className="rounded-xl border p-6 bg-card">
      <div className="flex items-baseline justify-between mb-4">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Sector Rotation</div>
          <h2 className="font-display text-2xl font-semibold">資金板塊流向</h2>
        </div>
        <div className="text-xs text-muted-foreground">avg of top quartile</div>
      </div>
      <div className="space-y-3">
        {sectors.map(s => (
          <div key={s.sector} className="grid grid-cols-[2.5rem_5rem_1fr_auto] items-center gap-3">
            <div className={cn("text-lg font-mono font-bold",
              s.rank === 1 ? "text-primary" : s.rank === 2 ? "text-foreground" : "text-muted-foreground")}>
              #{s.rank}
            </div>
            <div className="font-display font-semibold">{s.sector}</div>
            <div className="relative h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 rounded-full"
                style={{
                  width: `${s.score}%`,
                  background: s.rank === 1 ? "var(--grad-hunter)" :
                              s.score > 55 ? "var(--grad-bull)" :
                              s.score < 35 ? "var(--grad-bear)" : "var(--muted-foreground)",
                }}
              />
            </div>
            <div className="font-mono text-sm w-12 text-right">{s.score.toFixed(0)}</div>
          </div>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-5 gap-2">
        {sectors.map(s => (
          <div key={s.sector} className="rounded-lg bg-muted/40 px-2 py-2">
            <div className="text-[10px] uppercase text-muted-foreground">{s.sector}</div>
            <div className="text-[10px] font-mono text-muted-foreground mt-1">{s.count} coins</div>
            {s.topCoins.slice(0, 2).map(c => (
              <div key={c.symbol} className="text-[11px] font-mono mt-0.5 truncate">
                {c.symbol.replace("USDT", "")} <span className="text-primary">{c.early.toFixed(0)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
