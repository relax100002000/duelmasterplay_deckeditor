# duelmasterplay_deckeditor

DUEL MASTERS PLAY'S（デュエル・マスターズ プレイス／デュエプレ）的組牌器，以 WIXOSS_deckeditor 系列為基礎。**非官方**愛好者工具，非營利。

## 使用方式
直接用瀏覽器開啟 `index.html`（卡圖從官網讀取，需要連網；讀不到時改用文字卡）。

- 左上選「環境」：New Division（預設）／All Division
- 搜尋結果點一下 → 加入，サイキック・ドラグハート自動放進超次元ゾーン
- 牌組中點一下 → 移除；右鍵 → 再加一張
- 滑鼠移到卡片上顯示大圖與效果；按住 ALT 可鎖定預覽
- 點預覽大圖（或 ALT＋點牌組的卡）→ 選擇該卡的其他卡圖（シークレット／再錄／聯名）
- 有背面或合體後的卡，預覽下方有小圖，點一下換成大圖
- 關鍵字：空白 = AND，`-字` = 排除，`"片語"` 用引號；卡名、讀音、種族、日文與中文效果都找得到
- Deck Code：匯出／匯入、下載 CSV、存到 Deck List (localStorage)；也能貼上「`4 カード名`」格式的文字牌表
- Comment：每張卡可寫備註，可匯出／匯入 JSON

舊版（v1.00 的兩個頁面）存的牌組會在第一次開啟時自動轉進 Deck List，舊版的 Deck Code 也能匯入。

## 卡片搜尋頁（search/index.html）
手機友善，可安裝成 App；牌組與註解和 `index.html` 共用（localStorage）。

- 搜尋語法：`t:`種類 `c:`文明 `r:`種族 `k:`キーワード `ra:`レアリティ `s:`收錄彈 `is:`標記；`cost` `pow` 可用 `= > >= < <= !=`。例：`c:火 t:進化 cost<=4`、`k:ブロッカー -c:光`
- 底部牌組列：展開時點卡＝加入，長按＝看詳細；長按牌組裡的卡＝換卡圖
- 更新檔案後要把 `search/sw.js` 的 `CACHE` 版本往上加

## 構築規則
- 加卡時擋下：主牌組 40 張、超次元ゾーン 8 張、同名卡 4 張、DP殿堂 1 張、寫明不限張數的卡除外
- 只提示不阻擋：New Division 不能使用的卡（紫色虛線框）、未滿 40 張
- 橘色虛線框＝只能放 1 張的卡
- DP殿堂與 New Division 依[官方公告](https://dmps.takaratomy.co.jp/news/32348)（2026/12/16）；New Division 以卡名判斷，只要有任一版本可用就算可用
- 「このカードは《X》として扱う」的聯名卡視為 X 的其他版本，合計張數

## 資料
- [公式カードリスト](https://dmps.takaratomy.co.jp/card/) 2026/12/23：5632 個版本，合併為 4303 種
- 官網卡表沒有背面・合體後卡片的文字，所以只顯示圖片；ツインパクト官網只提供生物側的費用與力量，也沒有種族
- 中文效果取自[簡易決鬥王卡牌效果搜尋器](https://duelmasterscardsearchtaiwan.onrender.com/)（3022 種）。內容是台灣實體卡的敘述，和 PLAY'S 版效果可能不同，以日文為準

更新資料（Node 18.14+）：

```
node tools/fetch_cards.js
node tools/fetch_tw_text.js
node tools/build_card_info.js
```

原始資料存在 `tools/raw/`（不進 git）。

## 檔案
- `js/card_info.js`、`js/tw_text.js`：由 `tools/build_card_info.js` 產生，勿手改
- `js/common.js`：兩頁共用的構築規則、卡圖、Deck Code 解析
- `js/function.js`：`index.html` 專用；`search/app.js`：搜尋頁專用

## Release note
20261231 v2.06
1. search/：牌組面板新增「刪除」按鈕，可刪除已儲存的牌組（與 deckeditor 主頁共用）

20261230 v2.05
1. search/：卡圖依捲動位置優先讀取（進入畫面才讀，快速捲過還沒讀完的卡圖會取消，讓頻寬留給目前看得到的卡）

20261228 v2.04
1. search/：黑暗模式下卡片資料表內的按鈕（如「列出專用卡」「關聯卡」）看不到字，改為淺色底深色字

20261228 v2.03
1. search/：新增 JP／TW 語言切換，效果文字依目前語言顯示（TW 顯示台灣實體卡中文效果，沒有時顯示日文）

20261228 v2.02
1. 禁限卡外框統一樣式（禁止＝紅色實線、制限＝橘色虛線、牌組中不符合構築規則＝紫色虛線）；search/ 外框樣式統一

20261224 v2.01
1. search/：卡圖讀取失敗時自動重試（隔 1.5／4／8 秒，仍失敗則捲回畫面時再試），修正手機快速滑動時部分卡圖讀不出來

20261223 v2.00
1. 版面與操作改成和其他組牌器一致，取代原本的 `index.html` 與 `index_wixoss.html`。
2. 新增 `search/index.html`：手機版卡片搜尋＋組牌。
3. 卡片資料更新到 2026/12/23（DMPB-10、DMPS-18、DMPS-19、12/16 的 New Division 與 DP殿堂）。

20261126 v1.00
1. 初版。
