# 銀家麻將（銀家 EnJoy）

台灣 16 張麻將網頁遊戲，屬於「銀家休閒電競平台」的麻將館原型。

- 高齡模式（50 歲以上）：國字大牌、不限時、語音放慢、AI 輔助
- 一般模式（20–50 歲）：快節奏，出牌 15 秒、吃碰 8 秒倒數
- 麻將學堂（大東哥、小如姐教學）、勳章、福氣紅包、每日 10 局上限
- 不含任何博弈內容；每局輸贏有上限

## 線上遊玩

https://peacesu.github.io/casual-mj/

## 銀家其他網站

- 銀家長照日報：https://peacesu.github.io/ltc-daily/
- 銀家・台灣長照與高齡居住地圖：https://peacesu.github.io/ltc-map/

## 資料夾說明

| 路徑 | 內容 |
|---|---|
| `index.html` | 網站首頁（已把所有程式組在一起，直接上傳即可） |
| `assets/` | 頭像、全身圖、大廳背景、Logo |
| `src/` | 原始碼：`engine.js` 對局引擎、`academy-gen.js` 學堂出題、`audio.js` 語音與音樂、`account.js` 帳號與紀錄、`ui.js` 介面、`style.css` 樣式、`template.html` 版型 |
| `src/build.py` | 改了 `src/` 之後，執行 `python src/build.py` 重新產生 `index.html` |

## 注意

- 登入（LINE、Google、手機簡訊）目前是模擬流程，不會連到真實帳號，也不會發簡訊。
- 玩家資料存在各自瀏覽器（localStorage），換手機或清除瀏覽器資料就會重來。
- 牌友語音使用瀏覽器內建語音合成，聲音依裝置而不同。

## 授權

對局規則架構參考開源專案 [chiisen/mahjang-game](https://github.com/chiisen/mahjang-game)（MIT License，Copyright (c) 2026 Eli），授權全文見 `LICENSE-mahjang-game.txt`。
圖像素材（Logo、角色、大廳）為銀家 EnJoy 所有。

## v15：真實登入、雲端紀錄、排行榜、加到桌面

- **config.js**：填入 Firebase 網頁設定後，LINE／Google 會變成真實登入，玩家資料與排行榜存到 Firestore。留空時維持模擬登入、資料只存在瀏覽器。設定步驟見《銀家麻將_LINE與Google登入設定指南》。
- **firestore.rules**：貼到 Firebase 後台的 Firestore 規則（本人資料只有本人可讀寫；排行榜大家可看、只能寫自己）。
- **manifest.webmanifest、sw.js、assets/icon-*.png**：讓手機與電腦可以「加到主畫面／安裝」，點圖示直接進遊戲。
- 資料路徑：`players/<uid>`（基本資料、牌局數據、銀幣明細、任務、勳章）、`lb/<uid>`（排行榜摘要）。

## v16：麻將館（多人連線）

- 8 張牌桌，可開桌當桌長（設定高齡／一般、籌碼、賽制），或入座別人的桌；桌長隨時開局，空位補電腦。
- 第一版由桌長的手機負責洗牌、發牌與判定（src/mp.js）；中途離開由電腦代打完本局、輸贏照算；真人之間用快捷語。
- 需要 Google 登入；Firestore 規則請更新為最新的 firestore.rules。
- 測試：網址加 `?mp=local&mpuid=u1`（另一分頁用 u2），用瀏覽器本機模擬雲端。

## v19 Avatar 造型工作室
- 首次登入：📷 拍照／🖼️ 上傳照片自動做造型，或 🎨 自己搭配，或挑 10 款現成造型
- 照片分析在手機端完成（MediaPipe FaceLandmarker，載入失敗改用膚色區塊估計），照片不上傳、不保存
- 9 類部件：臉型、髮型、髮色、頭飾、臉部裝飾、上衣、下著、鞋子、身體道具（男女各 5 款、髮色 8 款）
- 人物圖暫以加權比對換成最接近的預設造型（方案 C）；部件選擇存在 `profile.look`，未來分層美術（方案 A）可直接沿用
- 規格書：`docs/銀家麻將_Avatar分層美術規格書.docx`

## v20 管理後台（admin.html）
- 網址：https://peacesu.github.io/casual-mj/admin.html（可先按「先看示範資料」預覽）
- 開通管理員：用 Google 登入一次取得 UID → Firebase 後台 Firestore 建立 `admins/<UID>` 文件
- 需發布新版 `firestore.rules`（新增 admins、ctrl、config、adminLog 規則）
- 功能：總覽儀表板（帳號、DAU/MAU、局數、遊戲時間、銀幣發出／回收／流通）、帳號管理（搜尋、詳情、編輯暱稱、補發扣除銀幣、停權、踢出、刪除）、牌桌監控（移出座位、重置整桌）、公告與維護模式、操作紀錄、CSV 匯出（含研究用匿名資料）
- 遊戲端：玩家資料新增 `coinDays` 每日銀幣帳；即時監聽 `ctrl/<uid>` 與 `config/notice`

## v21 客服回報、活動任務設定、留存分析
- 遊戲端：銀家小鎮右上 🙋、設定裡「客服回報」：選問題類型、可補充說明，自動附上畫面、銀幣、裝置資訊；「我的回報」看客服回覆；每天最多 5 次
- 後台 🙋 客服：待處理／處理中／已完成、快速回覆範本、一鍵補償銀幣、卡住可直接踢出；回覆會即時通知玩家
- 後台 🎯 活動任務（config/game）：限時活動（日期、倍數）、本週任務自動或指定、任務池停用、每日銀幣／救濟金／紅包上限與倍率／週任務獎勵
- 後台 📈 留存：次日、第一週回訪、7 日、30 日留存，週世代熱度表、流失風險名單（批次送關懷銀幣、下載名單）、已流失與回流人數
- 需重新發布 `firestore.rules`（新增 reports）
