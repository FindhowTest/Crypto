import { useQuery } from "@tanstack/react-query";
import { computeMTF, alignmentScore } from "./engines/mtf";

export function useMTF(symbol: string | null) {
  return useQuery({
    enabled: !!symbol,
    queryKey: ["mtf", symbol],
    queryFn: async () => {
      const preds = await computeMTF(symbol!);
      return { preds, alignment: alignmentScore(preds) };
    },
    refetchInterval: 90_000,
    staleTime: 60_000,
  });
}
