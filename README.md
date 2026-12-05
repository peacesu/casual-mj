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
