import { cn } from "@/lib/utils";
import type { ManagedPlan } from "@/lib/trade-hook";

const GRADE_STYLE: Record<string, string> = {
  "A+": "bg-primary text-primary-foreground glow-hunter",
  "A":  "bg-primary/80 text-primary-foreground",
  "B":  "bg-muted text-foreground",
  "C":  "bg-muted/60 text-muted-foreground",
};

function fmt(n: number) {
  if (!isFinite(n)) return "—";
  if (n >= 1000) return n.toFixed(2);
  if (n >= 1) return n.toFixed(4);
  return n.toPrecision(5);
}

export function TradePlansPanel({
  plans, isLoading, onSelect,
}: { plans: ManagedPlan[]; isLoading: boolean; onSelect: (sym: string) => void }) {
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="px-6 py-4 border-b flex items-baseline justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Entry Now · Setup · Manage</div>
          <h2 className="font-display text-2xl font-semibold">開單計畫</h2>
        </div>
        <div className="text-xs text-muted-foreground font-mono">
          Top {plans.length} plans · refresh 2m
        </div>
      </div>

      {isLoading && plans.length === 0 && (
        <div className="p-8 text-center text-sm text-muted-foreground">
          正在掃描候選幣並計算 Entry/SL/TP… 約需 10–20 秒
        </div>
      )}

      {!isLoading && plans.length === 0 && (
        <div className="p-8 text-center text-sm text-muted-foreground">
          目前沒有符合 Entry / Setup 條件的幣。先看上方 Watchlist，等 Trade Grade 進 A / B。
        </div>
      )}

      <div className="divide-y divide-border/50">
        {plans.map(p => <PlanRow key={p.symbol} plan={p} onSelect={onSelect} />)}
      </div>
    </div>
  );
}

function PlanRow({ plan, onSelect }: { plan: ManagedPlan; onSelect: (s: string) => void }) {
  const longBias = plan.bias === "long";
  const pnlPct = ((plan.livePrice - plan.entry) / plan.entry) * 100 * (longBias ? 1 : -1);
  const action = plan.actions[0];

  return (
    <div className="px-6 py-4 hover:bg-accent/20 cursor-pointer" onClick={() => onSelect(plan.symbol)}>
      <div className="grid grid-cols-[auto_8rem_1fr_1fr_1fr_auto] items-center gap-4">
        {/* Grade + symbol */}
        <div className="flex items-center gap-3">
          <div className={cn("size-10 rounded-md grid place-items-center font-display font-bold text-sm",
            GRADE_STYLE[plan.grade])}>
            {plan.grade}
          </div>
          <div>
            <div className="font-mono font-semibold">{plan.base}</div>
            <div className={cn("text-[10px] uppercase tracking-widest font-mono",
              longBias ? "text-bull" : "text-bear")}>
              {plan.bias}
            </div>
          </div>
        </div>

        {/* Scores */}
        <div className="font-mono text-xs">
          <div>Setup <span className="text-primary font-semibold">{plan.setupScore}</span></div>
          <div className="text-muted-foreground">Align {plan.alignment.toFixed(0)}</div>
        </div>

        {/* Entry / Stop */}
        <Cell label="ENTRY" value={fmt(plan.entry)} tone="primary" />
        <Cell label="STOP"  value={fmt(plan.stop)}  tone="bear" />

        {/* TP */}
        <div className="font-mono text-xs space-y-0.5">
          <div>TP1 <span className="text-bull">{fmt(plan.tp1)}</span> <span className="text-muted-foreground">· {plan.rr1}R</span></div>
          <div>TP2 <span className="text-bull">{fmt(plan.tp2)}</span> <span className="text-muted-foreground">· {plan.rr2}R</span></div>
        </div>

        {/* Live + action */}
        <div className="text-right font-mono text-xs">
          <div>Live {fmt(plan.livePrice)}</div>
          <div className={cn(pnlPct >= 0 ? "text-bull" : "text-bear")}>
            {pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%
          </div>
        </div>
      </div>

      {/* Action / Manage */}
      <div className="mt-3 flex items-center gap-3">
        <ActionBadge action={action} />
        <div className="text-xs text-muted-foreground truncate flex-1">
          {plan.rationale.slice(0, 2).join(" · ")}
        </div>
      </div>
    </div>
  );
}

function Cell({ label, value, tone }: { label: string; value: string; tone: "primary" | "bear" }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={cn("font-mono text-sm font-semibold",
        tone === "primary" ? "text-primary" : "text-bear")}>{value}</div>
    </div>
  );
}

function ActionBadge({ action }: { action: import("@/lib/engines/trade").ManageAction | undefined }) {
  if (!action) return null;
  const style = {
    "wait":       "bg-muted text-muted-foreground",
    "move-stop":  "bg-warn/15 text-[color:var(--warn)]",
    "partial-tp": "bg-bull/15 text-bull",
    "exit":       "bg-bear/15 text-bear",
  }[action.kind];
  const label = {
    "wait":       "WAIT",
    "move-stop":  "MOVE STOP",
    "partial-tp": action.kind === "partial-tp" ? `PARTIAL TP${(action as { level: number }).level}` : "PARTIAL",
    "exit":       "EXIT",
  }[action.kind];
  return (
    <span className={cn("rounded px-2 py-1 text-[10px] font-mono uppercase tracking-widest", style)}>
      {label} · {action.note}
    </span>
  );
}
