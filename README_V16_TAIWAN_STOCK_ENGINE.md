# Crypto Hunter AI V16 - Taiwan Stock Engine

本版以目前運行中的 Crypto v15 為基底新增台股分頁，幣圈功能維持原狀。

## 新增路由

- `/tw-stocks`：台股 Hunter AI 分頁

## 台股邏輯與幣圈不同

Crypto 保留 Pump / OI / Funding / Radar Lifecycle。
台股使用獨立 Taiwan Stock Engine：

- 成交量 / 成交金額異常
- 法人買賣超（外資、投信、自營商；若 OpenAPI 當日尚未可用則以中性分數處理）
- 相對大盤強度 RS
- 突破結構 Breakout
- 族群資金流
- 台股生命週期

## 台股分頁內容

- 🔥 台股市場情報跑馬燈
- 市場情緒
- 族群資金流
- ⭐ 台股可研究清單
- 🚀 Breakout Radar
- 💰 法人資金流雷達
- 👀 值得觀察
- 台股總表

## 免費資料來源

- TWSE OpenAPI：上市股票日行情
- TPEx OpenAPI：上櫃股票日行情
- TWSE OpenAPI：法人資料預留/嘗試讀取

## 部署

Cloudflare Build command：

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Node：

```text
22.16.0
```

## 注意

本版台股不是即時 Tick，而是官方公開日行情與盤後資料為主，因此適合做「選股雷達 / 強勢股 / 法人與族群觀察」，不是高頻當沖工具。
