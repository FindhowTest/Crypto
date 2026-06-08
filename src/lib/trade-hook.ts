import { useQuery } from "@tanstack/react-query";
import { buildPlansForTopCandidates, manage, type TradePlan, type ManageAction } from "./engines/trade";
import type { CoinRow } from "./market-view";
import type { Regime } from "./engines/regime";

export interface ManagedPlan extends TradePlan {
  livePrice: number;
  actions: ManageAction[];
}

export function useTradePlans(rows: CoinRow[] | undefined, regime: Regime | undefined) {
  const enabled = !!rows && rows.length > 0 && !!regime;
  // Stable cache key from top symbols + regime
  const topKey = rows
    ? rows.filter(r => r.early >= 55).slice(0, 12).map(r => r.snap.symbol).sort().join(",")
    : "";
  const query = useQuery({
    enabled,
    queryKey: ["trade-plans", regime, topKey],
    queryFn: () => buildPlansForTopCandidates(rows!, regime!, 6),
    refetchInterval: 120_000,
    staleTime: 90_000,
  });

  // Decorate with live price + manage actions on every render
  const decorated: ManagedPlan[] = (query.data ?? []).map(plan => {
    const row = rows?.find(r => r.snap.symbol === plan.symbol);
    const livePrice = row?.snap.price ?? plan.entry;
    return { ...plan, livePrice, actions: manage(plan, livePrice) };
  });

  return { ...query, plans: decorated };
}
