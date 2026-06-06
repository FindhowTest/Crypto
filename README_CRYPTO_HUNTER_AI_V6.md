# Crypto Hunter AI v6 - Signal Verify / Backtest Lite

這版是在 v5 全面優化版上新增「訊號驗證」功能，讓你可以確認 AI 訊號跟後續結果是否一致。

## 新增功能

### 1. 圖上 BUY / SELL 標記
幣種明細頁的 K 線圖會讀取本機訊號紀錄，顯示：

- BUY：綠色向上箭頭
- SELL：紅色向下箭頭
- 文字顯示訊號強度，例如 `BUY 78`

### 2. 訊號紀錄
當幣種明細頁出現強訊號時，系統會自動記錄：

- symbol
- BUY / SELL
- entry price
- signal strength
- confidence
- long score / short score / risk score / pump score
- TP1 / TP2 / TP3 / SL
- reasons / warnings

你也可以在明細頁手動按「記錄這筆訊號」。

### 3. Strategy Lab
新增路由：

```text
/strategy-lab
```

可以查看：

- 15m / 1h / 4h / 24h 後結果
- 勝率
- 平均報酬
- TP1 達成率
- SL 觸發率
- A/B/C 級訊號勝率
- 每一筆訊號紀錄

### 4. 不需要資料庫
這版先用瀏覽器 localStorage 儲存，不需要 Cloudflare D1。

優點：

- 不用建資料庫
- 不用改 Cloudflare binding
- 部署比較簡單

限制：

- 換手機 / 換瀏覽器資料不會同步
- 清除瀏覽器資料後紀錄會消失
- 這是 Backtest Lite，不是完整雲端交易日誌

## 部署

建議 Node.js：

```text
>= 22.12.0
```

本機：

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run dev
```

Build：

```bash
npm run build
```

Cloudflare Worker 部署：

```bash
npm run deploy:cloudflare
```

## Cloudflare 注意

這個專案是 TanStack Start + Nitro SSR，不是純 Vite SPA。

如果走 Cloudflare Pages 靜態站，不能填 `dist`，因為實際輸出是：

```text
.output/public
.output/server
```

建議走 Cloudflare Workers / Nitro：

```bash
npm run build
npx nitro deploy --prebuilt
```

## 後續可以升級

v7 可加入 Cloudflare D1：

- 多裝置同步訊號紀錄
- 長期勝率統計
- 雲端回測
- Telegram 推播
- 每日自動報表
