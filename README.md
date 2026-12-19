# WoWMoney 台服永恆 PvE 聯盟插件比價
在專案目錄使用 Python 3.10+。設定 BLIZZARD_CLIENT_ID 和 BLIZZARD_CLIENT_SECRET 後執行 python3 collect.py --watch，每 15 分鐘檢查，資料庫為 ../tw-normal-alliance.sqlite。若已有 wowmoney_market_check.py --watch 在執行，請勿重複啟動。
首次採集成功後，在另一個終端執行 python3 server.py，限私人 HTTP 預覽 3000。瀏覽器金鑰用於存取備份，原始檔留在本機。清除網站資料前請先刪除備份。
變更後執行 python3 server.py --export 和 node qa.cjs，需 Playwright 及 /usr/bin/chromium。
