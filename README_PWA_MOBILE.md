# Hunter AI V19 PWA / 手機加入主畫面

這版已補上 PWA 基礎設定，手機可以用「加入主畫面」方式像 App 一樣開啟。

## 已新增

- `public/manifest.webmanifest`
- `public/sw.js`
- `public/icons/icon-192.png`
- `public/icons/icon-512.png`
- `public/icons/apple-touch-icon.png`
- Root head metadata：theme-color、apple mobile web app、manifest link
- Service Worker 註冊

## 手機使用方式

### iPhone Safari

1. 用 Safari 開啟網站
2. 點分享按鈕
3. 選「加入主畫面」
4. 之後可像 App 一樣從桌面開啟

### Android Chrome / Edge

1. 用 Chrome 或 Edge 開啟網站
2. 點右上角選單
3. 選「安裝應用程式」或「加入主畫面」

## 注意

- 即時行情 / API 請求不會被 Service Worker 快取，避免顯示過期交易資料。
- 如果之前有舊版 `sw.js` 錯誤，部署後建議清一次：
  - Chrome/Edge DevTools → Application → Service Workers → Unregister
  - Application → Storage → Clear site data
