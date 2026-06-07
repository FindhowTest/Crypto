# V16.2 台股日K明細版

本版基於 V16.1 台股 CORS Proxy 修正版新增台股個股日K頁。

## 新增功能

- 新增 `/tw-stocks/$stockId` 台股個股明細頁
- 台股清單卡片與總表可點擊進入日K頁
- 新增 `/api/twse/stock-history?stockNo=2330&months=14` server proxy
- 日K圖表顯示：
  - Candlestick 日K
  - 成交量
  - MA5 / MA20 / MA60
  - POC / VAH / VAL 交易密集區
  - 強支撐 / 強阻力
  - 上升/下降通道估算線
- 台股技術判斷使用：
  - 成交量異常
  - 均線排列
  - 20日/60日突破
  - 交易密集區位置
  - 支撐壓力距離

## 注意

- 台股版不使用幣圈 OI / Funding / Liquidation。
- 第一版日K主要支援 TWSE 上市股票歷史資料。
- 上櫃個股若 TPEx 歷史資料尚未接入，明細頁可能顯示查無日K。

## 部署

Cloudflare 設定維持：

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Node：

```text
22.16.0
```
