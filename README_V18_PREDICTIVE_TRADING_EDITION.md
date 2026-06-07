# Crypto Hunter AI V18 - Predictive Trading Edition

基底：v16.1 TW CORS Proxy Fix。

## 新增重點

### 1. New Money Radar｜資金剛進來
目的不是下單，而是提早發現資金剛開始流入的幣。

看的是：
- New Money Speed：資金速度
- Potential：未來潛力
- Momentum：動能是否加速
- Current：目前是否已經太強/太晚

### 2. Watchlist｜提早關注
這區不代表買點，只代表值得盯。

適合操作：
- 加入觀察
- 等 Setup 出現
- 不要直接追價

### 3. Setup｜可掛單 / 等突破
這區會顯示：
- Breakout / 突破位
- Retest / 回踩位
- Invalidation / 失效位
- RR

適合操作：
- 等突破站上
- 或等回踩不破
- 還不是無腦市價單

### 4. Entry Candidate｜接近可開單
這區才比較接近「可以開單」。
會顯示：
- Entry
- Stop Loss
- Target1
- Target2
- RR

## 使用方式

### Watchlist
只觀察，不開單。

### Setup
準備掛單，等突破或回踩確認。

### Entry Candidate / 原本可直接開單
才考慮小倉進場。

建議條件：
- RR >= 2
- Momentum >= 70
- Potential >= 60
- 沒有 Funding 過熱
- 沒有「已漲一段」警告

## 重要提醒

這版的核心是把「提早關注」和「真正開單」分開。
New Money Radar 提早，但誤報較多；Entry Candidate 較晚，但可執行性較高。
