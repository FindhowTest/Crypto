# Crypto Hunter AI v14.7 - 市場情報跑馬燈版

本版以 v14.6 pump loose test 為基底，新增首頁人性化市場資訊區塊。

## 新增功能

### 1. 首頁市場情報跑馬燈
首頁最上方會自動輪播：

- 最佳開單候選
- Pump Radar 候選
- 最大成交額標的
- 最強板塊
- 最弱板塊
- 漲跌家數
- 最後更新時間

### 2. 今日市場情報摘要卡
新增四張摘要卡：

- 市場情緒 / 市場溫度
- 板塊輪動
- 最佳開單候選
- 最大異常 / Pump

### 3. 板塊輪動
依據幣種名稱簡易分類：

- Meme
- AI
- DeFi
- Layer1
- Layer2
- Gaming
- RWA
- Other

用 24h 平均漲跌計算最強與最弱板塊。

## 注意

這版不新增 GPT、不新增 RAG、不新增鏈上數據，只用目前 Binance Futures 行情、Funding、Pump Radar、Open Score 計算。

## 部署

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run build
```

Cloudflare：

```text
Node: 22.16.0
Build command: npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

如果是 Cloudflare Workers Git Integration，Deploy command 維持：

```bash
npx wrangler deploy
```
