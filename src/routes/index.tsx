import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMarketView } from "@/lib/market-view";
import { MarketCard } from "@/components/dashboard/MarketCard";
import { SectorRotation } from "@/components/dashboard/SectorRotation";
import { EarlyRadarTable } from "@/components/dashboard/EarlyRadarTable";
import { LazyDecisionBoard } from "@/components/dashboard/LazyDecisionBoard";
import { CoinDeepDive } from "@/components/dashboard/CoinDeepDive";
import { TradePlansPanel } from "@/components/dashboard/TradePlansPanel";
import { useTradePlans } from "@/lib/trade-hook";
import { useWatchlist } from "@/lib/watchlist";
import { PwaInstallButton } from "@/components/PwaInstallButton";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Hunter AI V21 — Smart Money Lazy Trade" },
      {
        name: "description",
        content:
          "Predict the next move: BTC Regime, Sector Rotation, Early Radar, MTF alignment, transition probabilities — powered by Binance public data.",
      },
      { property: "og:title", content: "Hunter AI V21" },
      {
        property: "og:description",
        content: "Predictive trading system on Binance USDT-M futures.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { data, isLoading, dataUpdatedAt, isFetching } = useMarketView();
  const watchlist = useWatchlist();
  const [selected, setSelected] = useState<string | null>(null);
  const selectedRow = useMemo(
    () => data?.rows.find((r) => r.snap.symbol === selected) ?? null,
    [data, selected],
  );
  const { plans, isLoading: plansLoading } = useTradePlans(data?.rows, data?.regime.regime);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/60 bg-card/50 backdrop-blur sticky top-0 z-10">
        <div className="max-w-[1400px] mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="size-9 rounded-md grid place-items-center font-display font-bold text-primary-foreground"
              style={{ background: "var(--grad-hunter)" }}
            >
              H
            </div>
            <div>
              <div className="font-display text-lg font-bold tracking-tight">
                Hunter AI <span className="text-primary">V31</span>
              </div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Truth Data Prediction System
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono text-muted-foreground">
            <span>{isFetching ? "⟳ syncing" : "● live"}</span>
            <span>{dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString() : "—"}</span>
            <span>{data ? `${data.rows.length} symbols` : "—"}</span>
            <PwaInstallButton />
          </div>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto px-6 py-6 space-y-6">
        {isLoading && (
          <div className="text-sm text-muted-foreground">
            正在從 Binance 抓取全市場資料… 第一次計算需 5–10 秒。
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.3fr] gap-6">
          <MarketCard regime={data?.regime} altFlow={data?.altFlow} />
          <SectorRotation sectors={data?.sectors} />
        </div>

        <LazyDecisionBoard rows={data?.rows ?? []} onSelect={setSelected} watchlist={watchlist} />

        <TradePlansPanel plans={plans} isLoading={plansLoading} onSelect={setSelected} />

        <div className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-6">
          <EarlyRadarTable rows={data?.rows ?? []} onSelect={setSelected} selected={selected} watchlist={watchlist} />
          <CoinDeepDive row={selectedRow} watchlist={watchlist} />
        </div>

        <footer className="text-[10px] text-muted-foreground text-center pt-4 pb-8 font-mono">
          Data: Binance USDT-M Futures public API · Polling 60s · V31 truth mode: free public data only · Binance price/volume/OI/funding + CoinGecko BTC.D/TOTAL · no fake whale/holder proxy
        </footer>
      </main>
    </div>
  );
}
