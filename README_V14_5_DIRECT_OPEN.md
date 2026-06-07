# Crypto Hunter AI V14.5 - Direct Open Board

本版以 v14 market-structure 為基底，補回首頁「⭐ 可直接開單｜Open Score 排行」與「🟡 等回踩 / 等反彈」。

## 新增首頁區塊

### ⭐ 可直接開單
放寬版門檻：

- Open Score >= 80
- Signal Strength >= 75
- Entry Quality >= 65
- Risk Reward >= 2.0R
- Risk Score <= 82
- 不能被判定為「已錯過/不追」

卡片會顯示：

- 幣種
- 做多 / 做空
- Open Score
- Signal
- Entry Quality
- Risk Reward
- 成功率估計
- 現價 / TP1 / TP2 / SL
- 是否可追 / 等回踩 / 已錯過

### 🟡 等回踩 / 等反彈
條件較寬，顯示方向有機會、但目前進場品質不夠好的標的。

## 操作建議

- 🟢 可直接開單：可以考慮小倉或分批進場，但仍需守 SL。
- 🟡 等回踩 / 等反彈：不要追價，等價格回到更好的位置。
- 🔴 已錯過 / 不追：方向可能對，但進場點不佳。

## 部署設定

Cloudflare Worker / Pages Build command：

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Node version：

```text
22.16.0
```

如果使用 Pages 並需要 output directory：

```text
.output/public
```
