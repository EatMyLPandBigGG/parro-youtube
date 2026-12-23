// Parro 的營運設定。開賣只需要改這個檔案，步驟見 docs/SELLING.md。
// 這個檔案是公開的：不要把私鑰或 API 金鑰放進來。
globalThis.PARRO_CONFIG = {
  // 網站網址，用在啟用連結
  site: 'https://eatmylpandbiggg.github.io/parro-youtube/',

  // 賣家資訊：會顯示在條款、隱私權和退款頁。開賣前必填。
  seller: { name: '', contact: '' },

  // 方案。url 是結帳頁網址（Portaly、Gumroad、綠界收款連結…都可以）；留空代表還沒開賣。
  // days 是開通天數。
  plans: [
    { id: 'year', name: '年票', price: 'NT$1,290', days: 365, note: '平均每月約 NT$108', hot: '最划算', url: '' },
    { id: 'q', name: '季票', price: 'NT$690', days: 90, note: '平均每月 NT$230', hot: '', url: '' },
    { id: 'm', name: '月票', price: 'NT$339', days: 30, note: '先試一個月', hot: '', url: '' },
  ],

  // admin/ 產生的「公鑰」，貼上後 App 才能驗證啟用碼。
  publicKey: null,

  // 每個瀏覽器可以免費試用 Pro 幾天（0 = 不提供試用）
  trialDays: 7,

  // AI 後端網址（部署 server/ 之後填，例如 https://parro-api.你的帳號.workers.dev）。
  // 留空時，App 不會顯示也不會宣傳 AI 功能。
  api: '',

  // GoatCounter 代碼（選填）。填了才會統計匿名瀏覽量，留空就完全不統計。
  goatcounter: '',
};
