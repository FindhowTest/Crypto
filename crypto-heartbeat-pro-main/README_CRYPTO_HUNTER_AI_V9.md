# Crypto Hunter AI v9 - Full Market Pump Radar

## 新增重點

- 首頁新增 `Pump Radar｜全市場垃圾幣起飛預測`
- 強買 / 強賣訊號改成全 USDT 永續合約快速掃描
- Pump Radar 全掃 Binance USDT-M 永續，不再只看固定 18 個
- 符合 Pump Score 條件的幣會自動記錄進 Strategy Lab，後續可驗證 15m / 1h / 4h / 24h 結果
- 大額買賣單雷達仍保留，但明確標示為熱門成交額前 18 個合約，避免誤解成全市場大單監控
- 移除 bun.lock，避免 Cloudflare 使用 `bun install --frozen-lockfile` 造成部署失敗
- 補上 `@tanstack/query-core` 依賴，修正 Cloudflare build resolve 錯誤

## 主要頁面

- `/`：全市場 Pump Radar、LIVE 即時訊號榜、短線強訊號榜、大額單雷達、合約列表
- `/symbol/$symbol`：單一幣種多週期 / OI / TP / SL / 圖表標記
- `/strategy-lab`：訊號紀錄與勝率驗證

## 部署

建議 Cloudflare Workers / Nitro：

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run build
npx nitro deploy --prebuilt
```

Cloudflare 環境：

```text
NODE_VERSION=22.16.0
```

如果 Cloudflare 仍自動使用 Bun，確認 repo 裡沒有：

```text
bun.lock
bun.lockb
```

## 注意

Pump Radar 是早期異常偵測，不是保證起飛，也不是自動下單。小幣容易插針、刷量、拉高出貨，請搭配 TP/SL 與倉位控管。
