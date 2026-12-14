# 萬隆會所電器室整理

聚會後，服事人員用手機勾選電器室整理項目、拍一張收好的麥克風照片，按「傳送到 LINE」把文字與照片傳到群組「萬隆會所電器室」。

網址：https://jyj8f6h6z6-hub.github.io/wanlong_av/

## 檔案
- `index.html`：畫面
- `style.css`：樣式
- `app.js`：事由、麥克風、LINE 文字與照片上的字（可修改的內容在檔案最上方）
- `service-worker.js`：離線快取。改版時要更新 `CACHE_VERSION`
- `manifest.webmanifest`、`icons/`：加到主畫面用

## 修改事由或麥克風
打開 `app.js`，改最上方的 `PURPOSES`（事由全名與照片簡稱）、`MICS`（麥克風代號）；按鈕文字在 `index.html`。改完同時把 `service-worker.js` 的 `CACHE_VERSION` 和頁尾版號改成新版本，手機才會換成新內容。
