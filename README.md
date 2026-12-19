# WoWMoney · 台灣永恆 PvE 聯盟

首頁依可買數量、首檔價差、轉售成本與歷史日低價計算候選。價格以銅幣計算，預設本金 10 金，每次試算扣 5% 手續費。報價可能過期，無成交保證。名稱優先使用暴雪永恆 zh_TW，† 表示經典版同 ID 對照，查不到的物品預設隱藏。

## 從 GitHub 恢復

在專案目錄使用 Python 3.10+。在環境管理介面設定 BLIZZARD_CLIENT_ID 和 BLIZZARD_CLIENT_SECRET。先執行 python3 collect.py 完成首次行情與名稱同步，再啟動單一 python3 collect.py --watch 每 15 分鐘檢查。也可直接執行 --watch 並等候首次載入。請勿與早期 wowmoney_market_check.py 同時執行，早期程式不更新逐檔資料。

另一終端執行 python3 server.py，僅用於受驗證的私人 HTTP 預覽 3000。資料庫位於 ../tw-normal-alliance.sqlite，名稱和備份在 cache/。重新建立環境後，官方行情可重新抓取，個人存檔需由「匯入掃描」再次選取，伺服器只接收數字行情與日期。私人部署可讀取原有 AU.data 及 DF.data 初始比價快取，這份摘要對所有能訪問這個私人預覽的人可見，與個別瀏覽器的備份分開，不會包含在離線匯出。勿公開此開發伺服器。原始插件檔、備份與金鑰不進 Git。

## QA

變更後執行 python3 server.py --export 和 node qa.cjs，需 Playwright 及 /usr/bin/chromium。測試桌面、手機及離線版，包含首頁、篩選、繁中搜尋、匯入、還原及刪除。將測試通過的原始碼提交至 GitHub main 並比對遠端提交。
