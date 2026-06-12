# Hunter AI V31 Truth Mode

This version is adjusted to use only free/public real data sources for model inputs.

## Real data used

- Binance USDT-M Futures 24h ticker: price, 24h range, volume, quote volume
- Binance Premium Index: mark price and funding rate
- Binance Klines: multi-timeframe price/volume for MTF prediction
- Binance Open Interest endpoint remains available for future per-symbol enrichment
- CoinGecko Global: BTC dominance, ETH dominance, global market-cap 24h change, used as Altcoin Flow

## What is intentionally not faked

The model no longer pretends to have real whale accumulation, holder growth, active address, or exchange-flow data. Without Glassnode/Santiment/CryptoQuant/Coinglass keys, those values are not fabricated.

## New model logic

- Future Probability: next-step strength probability, not current strength
- Explosion Score: pre-pump pressure using volume acceleration, compression, breakout proximity, RS
- Current Strength: current trend/RS/momentum, separated from Future Probability
- Altcoin Flow: free CoinGecko global dominance/market-cap environment
- Prediction Candle: still a model estimate, now biased by Future/Explosion/Smart Money/RS rather than only ATR

## Build verified

`npm run build` completed successfully in this environment.
