# Crypto Hunter AI v7 - 即時訊號 + 歷史回測標記

這版重點是把「能不能在當下考慮下單」與「之後能不能回頭驗證準確度」拆開處理。

## 新增功能

### 1. K 線歷史 BUY / SELL 標記
在幣種明細頁的 K 線圖上，系統會依照目前選擇週期重新掃描歷史 K 線：

- 1m / 5m / 15m / 1h / 4h / 1d
- 每根 K 線只使用「當時以前」的價格與量能
- 符合條件就標示 BUY 或 SELL
- 標記文字：`BUY A 82`、`SELL B 74`

意思：如果當時這根 K 線收完出現訊號，下一根 K 線開盤附近可考慮進場。

### 2. 即時 LIVE 訊號記錄
明細頁原本的 AI 訊號卡仍會每 30 秒更新：

- Signal Strength
- Long Score / Short Score
- Risk Score
- Pump Score
- Entry / SL / TP1 / TP2 / TP3

當訊號夠強時會自動記錄，也可以手動按「記錄這筆訊號」。

### 3. Strategy Lab 驗證
路徑：

```text
/strategy-lab
```

會統計瀏覽器 localStorage 中的即時訊號：

- 15m
- 1h
- 4h
- 24h
- 勝率
- 平均報酬
- A/B/C 級訊號表現

## 歷史標記與 LIVE 標記差異

### 歷史 BUY/SELL
用 K 線回推，適合看策略過去是否合理。

### LIVE BUY/SELL
你實際開著 App 時產生的訊號，會存到瀏覽器，適合之後驗證實戰準確度。

## 不需要資料庫
這版仍然不需要資料庫。

- 歷史標記：每次打開圖表即時計算
- LIVE 紀錄：存在瀏覽器 localStorage

缺點：換手機、清除瀏覽器資料後，LIVE 記錄會消失。

## 部署

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run build
```

Cloudflare 建議使用 Workers + Nitro：

```bash
npx nitro deploy --prebuilt
```

Node 版本建議：

```text
>=22.12.0
```

## 重要提醒
BUY / SELL 是交易輔助訊號，不是保證獲利。
建議只把 A 級或 B 級訊號當成觀察對象，並一定要搭配 SL / TP 分批處理。
