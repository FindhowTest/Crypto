# Crypto Hunter AI v14 - Market Structure / Pump / Density Zones

本版以 v12 entry-quality 為基底，先不加入 GPT / RAG / 鏈上數據，補上可由每個幣的 K 線與成交量計算的結構圖層。

## 新增功能

### 1. 交易密集區 Volume Profile
在幣種 K 線頁自動計算最近 K 線的：

- POC：最大成交量價格
- VAH：交易密集區上緣
- VAL：交易密集區下緣
- 價格目前在密集區內 / 站上密集區 / 跌破密集區

圖上會直接畫出 POC / VAH / VAL 水平線。

### 2. 強支撐 / 強阻力
用 swing high / swing low 找出多次被碰到的價格區：

- 強支撐
- 強阻力
- 接近支撐時提醒不要追空
- 接近阻力時提醒不要追多

### 3. 上升 / 下降通道
用最近 pivot high / pivot low 做簡化線性回歸：

- 上升通道
- 下降通道
- 震盪通道
- 通道品質分數

圖上會畫出通道上緣與下緣。

### 4. Breakout / Breakdown Score
每個幣的圖表頁會顯示：

- 突破分
- 跌破分

這可以輔助判斷 BUY / SELL 是否只是追價，或是真的剛突破 / 剛跌破。

### 5. Pump Radar 維持全市場掃描
首頁 Pump Radar 仍以 Binance USDT 永續全市場快速掃描，鏈上數據尚未加入。

## 操作判斷

- 價格在密集區內：容易震盪，不要看到 BUY/SELL 就追。
- 價格站上 VAH 且量能延續：偏多突破。
- 價格跌破 VAL 且量能延續：偏空跌破。
- 接近強阻力：追多品質下降。
- 接近強支撐：追空品質下降。
- 通道方向與訊號同向：訊號可信度提高。

## 部署設定

Node.js：

```text
22.16.0
```

Build command：

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Workers Git Integration：

```bash
npx wrangler deploy
```

Pages output directory 若使用 Pages：

```text
.output/public
```

## 驗證

本版已執行：

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run build
```

build 成功。
