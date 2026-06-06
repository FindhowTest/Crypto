# Crypto Hunter AI - 修正版

此版修正：

- 修正明細頁 `Can't find variable: breakout50` Runtime Error。
- `analyzeTimeframe` 已補齊 20/50 根突破/跌破判斷。
- 補 `.node-version` / `.nvmrc`：22.16.0。
- `npx tsc --noEmit` 通過。
- `npm run build` 通過。

Cloudflare Pages 設定：

- Framework preset: None
- Build command: `npm install --legacy-peer-deps --no-audit --no-fund && npm run build`
- Build output directory: `.output/public`
- NODE_VERSION: `22.16.0`

操作提醒：

- A+：重點觀察，仍需依 SL/TP 風控。
- A：可小倉嘗試。
- B / C / WAIT：只觀察，不建議開單。
- TP1 出 30%，TP2 再出 30%，TP3 留小倉，SL 到就出，不攤平。
