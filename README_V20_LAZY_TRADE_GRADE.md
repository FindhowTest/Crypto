# Hunter AI V20 — Lazy Trade Grade + RS Override

## 這版重點

這版把首頁整理成比較適合「懶人開單」的流程：

1. Market：先看 BTC 大盤環境
2. Sector Rotation：再看資金流向板塊
3. Entry Now：A / A+ 可開單候選
4. Setup：準備開單候選
5. Watchlist：只觀察
6. Full Scan Detail：完整全市場掃描明細

## 新增邏輯

### Trade Grade

每顆幣會得到：

- A+：順風強單，最優先
- A：可開單，包含逆勢強勢豁免
- B：Setup，等待突破或回踩
- C：Watchlist，只觀察
- D：No Trade，不碰

### RS Override 逆勢強勢豁免

BTC 弱勢時不會直接封鎖所有多單。

如果某顆幣：

- RS 相對 BTC 很強
- NMS 有資金進來
- Momentum 沒有轉弱

就允許進入 A 級，但不給 A+。

核心觀念：

> 大盤是風險係數，不是絕對禁止條件。個幣逆勢吸金可以例外，但要降級處理。

## 操作方式

### Entry Now

只看這區。出現 A / A+ 才考慮開單。

再往下看「開單計畫」取得：

- Entry
- Stop
- TP1
- TP2
- RR

### Setup

不要直接開。等它進 Entry Now，或到明細頁確認多週期共振。

### Watchlist

只觀察，不下單。

## 部署

Cloudflare Worker 設定：

```json
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "predictive-pulse",
  "compatibility_date": "2026-06-08",
  "compatibility_flags": ["nodejs_compat"],
  "main": "./dist/server/server.js",
  "assets": {
    "directory": "./dist/client"
  }
}
```

Build command:

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Deploy command:

```bash
npx wrangler deploy
```

## Build 驗證

本版已在本地跑過：

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run build
```

Build 成功。
