# Hunter AI V32 — Free Truth Plus

這版從 V31 truth mode 延伸，目標是：**只用免費/公開且可驗證的資料源，提升預測與進退場判斷**。

## 新增/調整

### 1. Binance OI History
- 使用 Binance public endpoint：`/futures/data/openInterestHist`
- 計算 `OI Acceleration` 與 `OI change %`
- 不再用 OI proxy 假裝真實資料
- 為避免 rate limit，只對高成交量/核心幣做 enrichment，其餘幣保持 neutral

### 2. Binance Long/Short Ratio
- 使用 Binance public endpoint：`/futures/data/globalLongShortAccountRatio`
- 作為免費版 Coinglass 替代資料
- 過度擁擠多頭會降低風險評價

### 3. BTC.D / ETH.D history-lite
- 使用 CoinGecko global API
- 追蹤 app 運行期間 BTC.D / ETH.D 變化
- 產生 Altcoin Flow Score
- 不是付費歷史資料，但是真實 CoinGecko 市值占比資料

### 4. Pattern Win Rate
- 使用 Binance 1H K 線做本地輕量回測
- 偵測：Compression + Volume Expansion + Constructive Close
- 統計 12H 後勝率與平均報酬
- 樣本不足時顯示 neutral，不亂灌分

### 5. Future Probability V2.1
權重調整為：

- Smart Money 28%
- Breakout 23%
- Altcoin Flow 15%
- RS 14%
- Pattern Win Rate 10%
- Sector 7%
- Market Regime 3%

### 6. UI 顯示
- 全市場掃描表新增 Pattern / OI
- Coin Deep Dive 新增 Pattern Win Rate、OI History、Long/Short Ratio
- Lazy Card 新增 Pattern / OI
- Prediction Candle 參考 Pattern Win Rate

## 免費資料邊界

已使用真實免費資料：
- Binance Kline
- Binance 24h ticker
- Binance Funding
- Binance OI History
- Binance Long/Short Ratio
- CoinGecko BTC.D / ETH.D / total market change

未使用付費資料：
- Glassnode Holder Growth
- Whale wallet count
- CryptoQuant exchange flow
- Coinglass liquidation heatmap

這些未來可以接入，但本版不會用 proxy 假裝真實鏈上資料。
