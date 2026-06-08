// Symbol → sector mapping for sector rotation.
// Symbols use Binance perpetual format without USDT suffix (e.g. "PEPE" for "PEPEUSDT").

export type Sector = "Meme" | "AI" | "RWA" | "Gaming" | "DePIN" | "L1" | "DeFi" | "Other";

export const SECTOR_LIST: Sector[] = ["Meme", "AI", "RWA", "Gaming", "DePIN"];

const MAP: Record<string, Sector> = {
  // Meme
  DOGE: "Meme", SHIB: "Meme", PEPE: "Meme", WIF: "Meme", BONK: "Meme", FLOKI: "Meme",
  MEME: "Meme", BOME: "Meme", BRETT: "Meme", POPCAT: "Meme", MEW: "Meme", TURBO: "Meme",
  MYRO: "Meme", PNUT: "Meme", GOAT: "Meme", ACT: "Meme", MOODENG: "Meme", DOGS: "Meme",
  NEIRO: "Meme", "1000SATS": "Meme", "1000RATS": "Meme", "1000BONK": "Meme", "1000PEPE": "Meme",
  "1000FLOKI": "Meme", "1000SHIB": "Meme", "1000XEC": "Meme", "1000CHEEMS": "Meme",
  TRUMP: "Meme", FARTCOIN: "Meme", PENGU: "Meme", AI16Z: "Meme",
  // AI
  FET: "AI", AGIX: "AI", OCEAN: "AI", RNDR: "AI", RENDER: "AI", TAO: "AI", WLD: "AI",
  AKT: "AI", VIRTUAL: "AI", IO: "AI", ARKM: "AI", PHA: "AI", NMR: "AI", CTXC: "AI",
  GRT: "AI", ZEREBRO: "AI", GRIFFAIN: "AI",
  // RWA
  ONDO: "RWA", MKR: "RWA", PENDLE: "RWA", PLUME: "RWA", OM: "RWA", CHEX: "RWA",
  POLYX: "RWA", TRU: "RWA", CFG: "RWA", REQ: "RWA",
  // Gaming
  AXS: "Gaming", SAND: "Gaming", MANA: "Gaming", GALA: "Gaming", IMX: "Gaming",
  ENJ: "Gaming", APE: "Gaming", PIXEL: "Gaming", BIGTIME: "Gaming", PORTAL: "Gaming",
  RONIN: "Gaming", ACE: "Gaming", BEAMX: "Gaming", MAVIA: "Gaming", XAI: "Gaming",
  // DePIN
  HNT: "DePIN", IOTX: "DePIN", THETA: "DePIN", FIL: "DePIN", AR: "DePIN", LPT: "DePIN",
  AIOZ: "DePIN", JASMY: "DePIN", STORJ: "DePIN", "0G": "DePIN", LIVEPEER: "DePIN",
  // L1 (not part of headline 5 but useful)
  BTC: "L1", ETH: "L1", SOL: "L1", BNB: "L1", AVAX: "L1", NEAR: "L1", ADA: "L1",
  DOT: "L1", APT: "L1", SUI: "L1", SEI: "L1", TIA: "L1", INJ: "L1", TRX: "L1",
  TON: "L1", ATOM: "L1", ICP: "L1", XRP: "L1", LTC: "L1", BCH: "L1",
  // DeFi
  UNI: "DeFi", AAVE: "DeFi", LDO: "DeFi", CRV: "DeFi", DYDX: "DeFi", GMX: "DeFi",
  SNX: "DeFi", SUSHI: "DeFi", JUP: "DeFi", RAY: "DeFi", JTO: "DeFi", ENA: "DeFi",
};

export function sectorOf(symbol: string): Sector {
  // symbol like "PEPEUSDT" → "PEPE"
  const base = symbol.replace(/USDT$/, "");
  return MAP[base] ?? "Other";
}
