# Crypto Hunter AI v12 - Entry Quality 開單決策卡

本版在幣種明細頁新增「Entry Quality · 開單決策」區塊，用來回答：

- 現在能不能開單？
- 是直接開、等回踩/反彈，還是不要開？
- 目前是否已離訊號點太遠？
- 風報比是否值得做？
- 建議倉位多少？

## 顯示規則

### 🟢 可開單
同時符合高強度訊號、進場品質、風報比與風險條件時顯示。

### 🟡 等回踩/反彈
方向有，但進場位置不漂亮，避免追高或追空。

### 🔴 不開單
訊號品質不足、風報比不足、風險過高、或已錯過最佳入場點。

## 操作原則

- 只把 🟢 可開單 視為可進場候選。
- 🟡 等回踩/反彈 不要追價，等下一根確認或回踩/反彈壓力不過。
- 🔴 不開單 直接跳過。
- 任何單都必須使用 SL，TP1 先出 30%，TP2 再出 30%。

## Cloudflare

Build command:

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Worker Build deploy command 可保留：

```bash
npx wrangler deploy
```
