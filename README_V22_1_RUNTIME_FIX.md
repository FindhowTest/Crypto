# V22.1 Runtime Fix

修正內容：

- 修正 `CoinDeepDive.tsx` 開啟個幣明細時出現：
  `TypeError: Cannot read properties of undefined (reading 'set')`
- 原因：`CoinDeepDive` 需要 `watchlist` 物件，但首頁呼叫時沒有傳入，導致 `watchlist.set.has(...)` 讀取 undefined。
- 修正：首頁傳入 `watchlist`，並在 `CoinDeepDive` 加上 optional guard，避免未來資料未初始化時直接 crash。

驗證：

```bash
npm run build
```

Build 成功。
