// ============================================================
// 銀家麻將 — 雲端與登入設定（GitHub 版）
// 依《LINE 與 Google 登入設定指南》建立 Firebase 專案後，把設定貼到下面。
// 這些值是公開的網頁設定（不是密碼），可以放在 GitHub。
// LINE 的 Channel secret 只填在 Firebase 後台，絕對不要放進這個檔案。
// 留空（firebase: null）時：登入為模擬，資料只存在玩家自己的瀏覽器。
// ============================================================
window.YJ_CONFIG = {
  firebase: {
    apiKey: "AIzaSyDV6NfD3lRgLIluQb3bv3AS9fubScKH-t4",
    authDomain: "enjoy-casual.firebaseapp.com",
    projectId: "enjoy-casual",
    appId: "1:1086529650925:web:bdbc7d120f0127f5704ce4"
  },
  // 範例：
  // firebase: {
  //   apiKey: "AIza...",
  //   authDomain: "yinjia-mj.firebaseapp.com",
  //   projectId: "yinjia-mj",
  //   appId: "1:1234567890:web:abcdef"
  // },
  lineProviderId: 'oidc.line', // Firebase 後台建立的 LINE 供應商 ID，例如 'oidc.line'；留空則 LINE 按鈕維持模擬
  liffId: '2013047300-doCE9vlg',              // LINE Developers 的 LIFF ID（公開編號），填了就啟用「在 LINE 裡一鍵登入」
  lineNoAutoLogin: false,   // true：LINE 不跳 App，在瀏覽器裡登入（避免 missing initial state）
  forcePopup: true         // 保留欄位：目前一律用彈出視窗登入
};
