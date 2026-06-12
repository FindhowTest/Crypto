import { cn } from "@/lib/utils";
import type { CoinRow } from "@/lib/market-view";
import type { TradeAction, TradeGrade } from "@/lib/engines/scoring";
import type { useWatchlist } from "@/lib/watchlist";

const GRADE_STYLE: Record<TradeGrade, string> = {
  "A+": "bg-primary text-primary-foreground glow-hunter",
  A: "bg-primary/80 text-primary-foreground",
  B: "bg-warn/15 text-[color:var(--warn)]",
  C: "bg-muted text-muted-foreground",
  D: "bg-bear/10 text-bear",
};

const ACTION_META: Record<TradeAction, { title: string; desc: string; empty: string }> = {
  "ENTRY NOW": {
    title: "⭐ Entry Now · 懶人可開單",
    desc: "只列 A / A+，代表大盤風險、個幣強度、轉換機率都通過。仍需依 Entry / SL / TP 控倉。",
    empty: "目前沒有 A 級以上可直接開單標的。",
  },
  SETUP: {
    title: "🚀 Setup · 準備開單",
    desc: "條件正在形成，等突破 / 回踩 / Entry 計畫出現，不要急著市價追。",
    empty: "目前沒有明確 Setup。",
  },
  "SMART MONEY": {
    title: "🧲 Smart Money · 起漲前雷達",
    desc: "專門找資金先進、價格還沒明顯噴出的幣。這區是提早布局觀察，不是無腦市價追。",
    empty: "目前沒有明顯 Smart Money 早期標的。",
  },
  WATCHLIST: {
    title: "👀 Watchlist · 只觀察",
    desc: "有潛力但資金或共振還不夠，放著追蹤即可。",
    empty: "目前沒有值得觀察的新早期標的。",
  },
  "NO TRADE": {
    title: "🔴 No Trade · 不碰",
    desc: "弱化、逆風或分數不足的標的，不顯示在首頁主要區塊。",
    empty: "—",
  },
};

function fmtPct(n: number) {
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
}

function topRows(rows: CoinRow[], action: TradeAction, limit: number) {
  return rows
    .filter((r) => r.decision.action === action)
    .sort((a, b) => b.decision.futureProbability - a.decision.futureProbability)
    .slice(0, limit);
}

export function LazyDecisionBoard({
  rows,
  onSelect,
  watchlist,
}: {
  rows: CoinRow[];
  onSelect: (sym: string) => void;
  watchlist: ReturnType<typeof useWatchlist>;
}) {
  const entries = topRows(rows, "ENTRY NOW", 6);
  const setups = topRows(rows, "SETUP", 8);
  const smart = topRows(rows, "SMART MONEY", 8);
  const watch = topRows(rows, "WATCHLIST", 8);
  const exits = rows
    .filter((r) => r.exitRisk.score >= 70)
    .sort((a, b) => b.exitRisk.score - a.exitRisk.score)
    .slice(0, 8);

  const top = [...entries, ...smart]
    .sort((a, b) => b.decision.futureProbability - a.decision.futureProbability)
    .slice(0, 3);
  const watched = rows
    .filter((r) => watchlist.set.has(r.snap.symbol))
    .sort((a, b) => b.decision.futureProbability - a.decision.futureProbability);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border bg-card overflow-hidden">
        <div className="px-5 py-4 border-b">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Lazy Mode</div>
          <h2 className="font-display text-2xl font-semibold">⭐ 今日前三機會</h2>
          <p className="text-xs text-muted-foreground mt-1">
            先看這裡：A/A+ 可直接依 Entry 計畫，Smart Money 代表起漲前觀察。
          </p>
        </div>
        {top.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground text-center">
            目前沒有足夠品質的 Entry / Smart Money 標的。
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border/50">
            {top.map((r) => (
              <DecisionCard key={`top-${r.snap.symbol}`} row={r} onSelect={onSelect} watchlist={watchlist} />
            ))}
          </div>
        )}
      </div>

      <WatchlistPanel rows={watched} onSelect={onSelect} watchlist={watchlist} />

      <ExitAlertsPanel rows={exits} onSelect={onSelect} watchlist={watchlist} />

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        <DecisionColumn action="ENTRY NOW" rows={entries} onSelect={onSelect} watchlist={watchlist} />
        <DecisionColumn action="SETUP" rows={setups} onSelect={onSelect} watchlist={watchlist} />
        <DecisionColumn action="SMART MONEY" rows={smart} onSelect={onSelect} watchlist={watchlist} />
        <DecisionColumn action="WATCHLIST" rows={watch} onSelect={onSelect} watchlist={watchlist} />
      </div>
    </div>
  );
}


function ExitAlertsPanel({
  rows,
  onSelect,
  watchlist,
}: {
  rows: CoinRow[];
  onSelect: (sym: string) => void;
  watchlist: ReturnType<typeof useWatchlist>;
}) {
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="px-5 py-4 border-b flex items-baseline justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Exit Engine</div>
          <h2 className="font-display text-2xl font-semibold">🚨 出場 / 減碼警報</h2>
          <p className="text-xs text-muted-foreground mt-1">巨量後回撤、Funding 過熱、RS 轉弱或結構破壞會進來。持倉時這區優先看。</p>
        </div>
        <div className="text-xs font-mono text-muted-foreground">{rows.length} alerts</div>
      </div>
      {rows.length === 0 ? (
        <div className="p-6 text-sm text-muted-foreground text-center">目前沒有明顯出場警報。</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-border/50">
          {rows.map((r) => (
            <DecisionCard key={`exit-${r.snap.symbol}`} row={r} onSelect={onSelect} watchlist={watchlist} />
          ))}
        </div>
      )}
    </div>
  );
}

function WatchlistPanel({
  rows,
  onSelect,
  watchlist,
}: {
  rows: CoinRow[];
  onSelect: (sym: string) => void;
  watchlist: ReturnType<typeof useWatchlist>;
}) {
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="px-5 py-4 border-b flex items-baseline justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">My Watchlist AI</div>
          <h2 className="font-display text-2xl font-semibold">⭐ 我的自選幣方向</h2>
          <p className="text-xs text-muted-foreground mt-1">從全市場點星號加入。這區專門追蹤你在意的幣：方向、狀態、下一階段、開單等級、出場風險。</p>
        </div>
        <div className="text-xs font-mono text-muted-foreground">{rows.length} coins</div>
      </div>
      {rows.length === 0 ? (
        <div className="p-6 text-sm text-muted-foreground text-center">尚未加入自選。點任一幣旁邊的 ☆ 加入。</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-border/50">
          {rows.slice(0, 12).map((r) => (
            <DecisionCard key={`watch-${r.snap.symbol}`} row={r} onSelect={onSelect} watchlist={watchlist} />
          ))}
        </div>
      )}
    </div>
  );
}

function DecisionColumn({
  action,
  rows,
  onSelect,
  watchlist,
}: {
  action: TradeAction;
  rows: CoinRow[];
  onSelect: (sym: string) => void;
  watchlist: ReturnType<typeof useWatchlist>;
}) {
  const meta = ACTION_META[action];
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="px-5 py-4 border-b">
        <h2 className="font-display text-xl font-semibold">{meta.title}</h2>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{meta.desc}</p>
      </div>
      {rows.length === 0 ? (
        <div className="p-6 text-sm text-muted-foreground text-center">{meta.empty}</div>
      ) : (
        <div className="divide-y divide-border/50">
          {rows.map((r) => (
            <DecisionCard key={r.snap.symbol} row={r} onSelect={onSelect} watchlist={watchlist} />
          ))}
        </div>
      )}
    </div>
  );
}

function DecisionCard({ row, onSelect, watchlist }: { row: CoinRow; onSelect: (sym: string) => void; watchlist: ReturnType<typeof useWatchlist> }) {
  const d = row.decision;
  const next = row.transitions[0];
  const strong = d.grade === "A+" || d.grade === "A";
  return (
    <button
      className="w-full text-left px-5 py-4 hover:bg-accent/25 transition-colors"
      onClick={() => onSelect(row.snap.symbol)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "size-9 rounded-md grid place-items-center font-display font-bold text-sm",
                GRADE_STYLE[d.grade],
              )}
            >
              {d.grade}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold truncate">{row.snap.base}</span>
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => { e.stopPropagation(); watchlist.toggle(row.snap.symbol); }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.stopPropagation(); watchlist.toggle(row.snap.symbol); } }}
                  className={cn("text-sm", watchlist.set.has(row.snap.symbol) ? "text-primary" : "text-muted-foreground")}
                  title="加入/移除自選"
                >
                  {watchlist.set.has(row.snap.symbol) ? "★" : "☆"}
                </span>
              </div>
              <div
                className={cn(
                  "text-xs font-mono",
                  row.snap.pctChange24h >= 0 ? "text-bull" : "text-bear",
                )}
              >
                {fmtPct(row.snap.pctChange24h)} · {row.snap.sector}
              </div>
            </div>
          </div>
        </div>
        <div className="text-right font-mono">
          <div className={cn("text-2xl font-bold", strong ? "text-primary" : "text-foreground")}>
            {d.futureProbability.toFixed(0)}
          </div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Future</div>
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-4">
        <Mini label="Future" value={d.futureProbability} highlight />
        <Mini label="Explode" value={d.explosionScore} highlight={d.explosionScore >= 75} />
        <Mini label="Pattern" value={row.pattern.winRate} highlight={row.pattern.winRate >= 68} />
        <Mini label="Conf" value={d.confidence} />
        <Mini label="OI" value={row.derivative.oiAccel} highlight={row.derivative.oiAccel >= 70} />
        <Mini label="Exit" value={row.exitRisk.score} highlight={row.exitRisk.score >= 70} />
      </div>

      <div className="mt-3 text-xs font-mono text-muted-foreground flex flex-wrap gap-x-3 gap-y-1">
        <span>
          Signal <b className="text-foreground">{d.signal}</b> · State <b className="text-foreground">{row.state}</b>
        </span>
        {next && (
          <span>
            Next{" "}
            <b className="text-foreground">
              {next.to} {(next.prob * 100).toFixed(0)}%
            </b>
          </span>
        )}
        {d.inverseStrength && <span className="text-primary">RS Override</span>}
        {row.pattern.source === "binance-klines" && <span>Pattern {row.pattern.winRate.toFixed(0)}%</span>}
      </div>

      <div className="mt-2 text-[11px] text-muted-foreground line-clamp-2">
        {d.reasons.slice(0, 2).join(" · ")}
        {row.exitRisk.score >= 70 ? ` · Exit ${row.exitRisk.action}: ${row.exitRisk.reasons[0]}` : ""}
      </div>
    </button>
  );
}

function Mini({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-md bg-muted/40 px-2 py-2",
        highlight && "ring-1 ring-primary/50 bg-primary/10",
      )}
    >
      <div className="text-[9px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={cn("font-mono text-sm font-semibold", highlight && "text-primary")}>
        {value.toFixed(0)}
      </div>
    </div>
  );
}
