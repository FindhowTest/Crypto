# V16.3 台股日K可點擊修正版

這版以 v16.1 CORS Proxy 版為基底修正台股明細頁：

- 保留幣圈首頁與 Crypto Engine，不改原本 Crypto 邏輯。
- 台股清單卡片與表格股票代號可點擊。
- 新增 `/tw-stocks/$stockId` 個股日 K 明細頁。
- 新增 `/api/twse/stock-history?stockNo=2330&market=上市` Proxy。
- 台股日 K 頁包含：
  - 日 K
  - 成交量
  - MA5 / MA20 / MA60
  - POC / VAH / VAL
  - 強支撐 / 強阻力
  - 上升 / 下降通道

## 部署設定

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Cloudflare Node 版本請使用：

```text
NODE_VERSION=22.16.0
```

Workers Git Integration 可以維持：

```bash
Deploy command: npx wrangler deploy
```

## 注意

上市股票日 K 走 TWSE 官方月資料，支援較穩。上櫃股票有接 TPEx 歷史端點，但 TPEx 格式若調整，頁面會顯示來源錯誤訊息，不會影響 Crypto 功能。
