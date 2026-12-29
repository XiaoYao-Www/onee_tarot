# ONEE TAROT

純 HTML、CSS 與 JavaScript 製作的偉特塔羅無限牌桌。78 張牌面存於 `cards/`。

## 使用方式

開啟 `index.html`。若瀏覽器限制本機圖片匯出或分享功能，可在此資料夾啟動靜態網頁伺服器。

```powershell
python -m http.server 8000
```

接著開啟 [http://localhost:8000](http://localhost:8000)。

## 操作

- 點擊牌堆，將牌卡正中心放在最後點擊的桌面位置。位置已有牌卡時會向右錯開。點擊牌堆不會更新定位點。
- 單擊翻面，雙擊檢視。直接拖動牌卡，放下後移至最上層。
- 檢視時拖曳旋轉，滾輪或雙指縮放。停止旋轉後卡牌會緩慢回正。雙擊或按 Escape 返回。
- 直接拖動空白桌面可平移。使用滾輪或雙指縮放桌面。
- 浮動按鈕展開洗牌、匯出圖片與複製分享網址工具。洗牌會先翻至背面，再將牌卡收回牌堆。
- 圖片由程式依牌桌狀態繪製。
- 網址的 `key` 參數以 Base64 URL 安全格式保存牌堆順序、位置、層次、正逆位、翻面狀態與桌面視角。分享時請使用部署後的網站網址。

## 牌面來源

牌面為 Pamela Colman Smith 為 1909 年 Rider–Waite–Smith 塔羅繪製的作品。本專案使用 [TarotCards 的 Rider–Waite 牌圖](https://github.com/mixvlad/TarotCards/tree/main/tarot/rider-waite)，其[來源說明](https://github.com/mixvlad/TarotCards/blob/main/tarot/rider-waite/metadata.json)列出 Wikimedia Commons 掃描來源。牌背為本專案的向量設計。

調整牌圖後，可執行 `node generate-cards.cjs` 重新產生索引。

## 分享網址

`key` 使用 URL-safe Base64 編碼的 JSON，依序包含

```text
[縮放倍率, [桌面中心 X, 桌面中心 Y], [牌組類型, 洗牌種子], 物品清單]
物品清單中的每項為 [物品 ID, 中心 X, 中心 Y, 狀態]
```

清單由底層排到頂層。數字 ID 為牌卡，`n1` 至 `n6` 為牌序標示，`gI` 至 `gVI` 為牌組標示。牌卡狀態的第 0 位代表正面朝上，第 1 位代表逆位。標示物狀態目前為 0。

未抽出的牌由洗牌種子重建。舊版網址仍可還原，舊版牌堆順序會保留於新格式的牌組欄位。

## 檢視平移

檢視時使用滾輪或雙指放大後，可直接拖曳平移畫面。未放大時，按住 Shift 拖曳也可平移。
