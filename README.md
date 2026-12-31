# ONEE TAROT

[開啟 ONEE TAROT 牌桌](https://xiaoyao-www.github.io/onee_tarot/)

繁體中文靜態塔羅牌桌，支援自由排列、翻牌、檢視、標示物、圖片匯出與網址分享。

## 本機使用

開啟 `index.html`。若瀏覽器限制本機圖片匯出或分享，可在專案資料夾啟動靜態網頁伺服器。

```powershell
python -m http.server 8000
```

接著開啟 [http://localhost:8000](http://localhost:8000)。

## 牌款

牌組類型目前為偉特塔羅。選單中的「選擇牌款」可切換同一牌組類型的牌面與牌背。

- 偉特經典彩色
- 哥特手繪羊皮
- 哥特手繪羊皮的黑卡背版本

牌款選擇會寫入分享網址。調整牌圖後可執行 `node generate-cards.cjs` 重新產生索引。

### 圖片畫質

牌圖保留原檔，網站使用 `optimized/` 下的五級 WebP。新增或更換原圖後，先更新牌款索引，再執行 `node generate-image-quality.cjs`。產生工具需要 PATH 中有支援 libwebp 的 FFmpeg。五級寬度上限為 96、160、320、640、1800 像素，不會放大原圖。

網站先載入畫面附近的低畫質圖片，依實際下載速度、裝置顯示大小與省流量設定逐步提升。未翻開的牌面不會預載。畫質自動調整，不寫入分享網址。匯出圖片使用當時網路條件允許的畫質。

載入時會依各級圖片的實際檔案大小與網速選擇畫質，必要時可直接跳級。牌桌與檢視共用每張牌已載入的最高畫質，升級後釋放舊版本。記憶體不足時會優先清除不在畫面上的圖片。省流量模式會限制畫質。

## 操作

- 點擊牌堆，在最後點擊的桌面位置發牌。單擊翻面，雙擊檢視，直接拖動卡牌或桌面。
- 檢視時單指／左鍵拖曳旋轉，滾輪／雙指縮放，中鍵／雙指拖曳平移。
- 雙擊空白桌面可放置標示物。拖曳可移動，雙擊可消散。
- 浮動選單提供洗牌、置中、清除標示、選擇牌款、匯出與分享。

## 分享網址

`key` 使用 URL-safe Base64 編碼的 JSON。

```text
[縮放倍率, [桌面中心 X, 桌面中心 Y], [牌組類型, 洗牌種子], 物品清單, 牌款 ID, 可選的卡背 ID]
物品清單中的每項為 [物品 ID, 中心 X, 中心 Y, 狀態]
```

物品清單由底層排到頂層。牌款 ID 為 `classic` 或 `gothic`。哥特黑卡背使用 `black`，標準卡背省略此欄。未抽出的牌由洗牌種子重建，舊版網址仍可還原。

## 版權與使用

© ONEE TAROT. All rights reserved.

完整使用條款見 [COPYRIGHT.md](COPYRIGHT.md)。

本專案為非開源專案。程式、專案設計及原創美術保留權利，未經權利人書面許可，不得複製、散布、改作或商業利用。哥特手繪羊皮牌款為 ONEE TAROT 使用生成式 AI 輔助製作與整理的美術素材。

偉特經典彩色的牌面沿用 Pamela Colman Smith 於 1909 年繪製的 Rider–Waite–Smith 原始牌面，來源為 [TarotCards](https://github.com/mixvlad/TarotCards/tree/main/tarot/rider-waite)，其[來源說明](https://github.com/mixvlad/TarotCards/blob/main/tarot/rider-waite/metadata.json)列出 Wikimedia Commons 掃描來源。上述聲明不改變原始公有領域作品的權利狀態。
