# 2026/12 東京＆橫濱 7 天 6 夜旅遊手帳網頁

這是一個純靜態網頁專案（HTML / CSS / JS），無需任何建置工具即可直接開啟或上傳到 GitHub Pages，在手機與電腦上都能順暢閱讀、零水平卷軸（無 X 軸）。

## 檔案結構

- `index.html`：主頁面架構
- `styles.css`：薰衣草紫 × 霧藍清透風 RWD 樣式表（防 X 軸溢出設定）
- `data.js`：7 天行程、每日穿衣順序、餐廳、Saucy Dog 物販、打包清單與速查資料（想微調行程可直接改這支檔案）
- `app.js`：天數切換（全部 / D1–D7）、物販預算計算機、打包清單進度儲存（`localStorage`）與一鍵複製地址功能

## 如何上傳到 GitHub Pages（免費發佈給手機看＆分享）

1. 登入 [GitHub](https://github.com/)，右上角按 **+** ➔ **New repository**，輸入名稱（例如 `tokyo-trip-2026`），設為 **Public** 或依需求建立。
2. 點選 **uploading an existing file**，把 `web/` 資料夾內的 **5 個檔案**（`index.html`、`styles.css`、`data.js`、`app.js`、`README.md`）直接拖曳上傳到 repository 根目錄並按 **Commit changes**。
3. 到該 repository 的 **Settings** ➔ 左側 **Pages** ➔ **Source** 選 **Deploy from a branch** ➔ Branch 選 **main**（資料夾選 `/ (root)`）➔ 按 **Save**。
4. 等待約 1～2 分鐘重新整理頁面，上方就會出現你的專屬網址（`https://<你的帳號>.github.io/tokyo-trip-2026/`），加到手機主畫面就可以當作旅遊小 App 使用！
