# Parro 外語跟讀

用 YouTube 影片學英語、日語、韓語的網站和網頁 App（PWA）。

- `index.html`：介紹網站
- `app/`：Parro App，可以從瀏覽器「加到主畫面」安裝
  - 精選 YouTube 影片（用 YouTube 官方播放器播放）
  - 貼上 YouTube 連結和字幕（.srt / .vtt / 轉錄稿），字幕會跟著影片同步
  - 點字查詞、聽寫、跟讀、間隔重複複習
  - 學習紀錄只存在使用者自己的瀏覽器

- `app/config.js`：價格、結帳連結、客服、試用天數。開賣步驟見 [docs/SELLING.md](docs/SELLING.md)
- `admin/`：賣家的發碼工具（私鑰不會離開瀏覽器）
- `app/dict/`：離線英漢字典（約 4.8 萬字），由 `tools/build-dict.mjs` 從 [ECDICT](https://github.com/skywind3000/ECDICT)（MIT 授權）產生，人工修正放在 `tools/dict-fixes.json`
- `terms.html`、`privacy.html`、`refund.html`：條款、隱私權、退款說明

## 測試

```
npm test
```

需要 Node.js 22 和 Playwright。

## 本機預覽

```
npx serve .
```

YouTube 播放器需要用 http(s) 網址開啟，直接點兩下 HTML 檔案無法播放。

## 版權

影片和字幕的版權屬原作者，Parro 只透過 YouTube 官方播放器播放。Parro 與 YouTube、Google 沒有關聯。
