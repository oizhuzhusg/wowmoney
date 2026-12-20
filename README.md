# WoWMoney · 台灣永恆 PvE 聯盟

首頁依可買數量、首檔價差、轉售成本與歷史日低價計算候選。價格以銅幣計算，預設本金 10 金，每次試算扣 5% 手續費。報價可能過期，無成交保證。名稱優先使用暴雪永恆 zh_TW，† 表示經典版同 ID 對照，查不到的物品預設隱藏。

## 從 GitHub 恢復

在專案目錄使用 Python 3.10+。在環境管理介面設定 BLIZZARD_CLIENT_ID 和 BLIZZARD_CLIENT_SECRET。先執行 python3 collect.py 完成首次行情與名稱同步，再啟動單一 python3 collect.py --watch 每 15 分鐘檢查。也可直接執行 --watch 並等候首次載入。請勿與早期 wowmoney_market_check.py 同時執行，早期程式不更新逐檔資料。

另一終端執行 python3 server.py，僅用於受驗證的私人 HTTP 預覽 3000。資料庫位於 ../tw-normal-alliance.sqlite，名稱和備份在 cache/。重新建立環境後，官方行情可重新抓取，個人存檔需由「匯入掃描」再次選取，伺服器只接收數字行情與日期。私人部署可讀取原有 AU.data 及 DF.data 初始比價快取，這份摘要對所有能訪問這個私人預覽的人可見，與個別瀏覽器的備份分開，不會包含在離線匯出。勿公開此開發伺服器。原始插件檔、備份與金鑰不進 Git。

## QA

變更後執行 python3 server.py --export 和 node qa.cjs，需 Playwright 及 /usr/bin/chromium。測試桌面、手機及離線版，包含首頁、篩選、繁中搜尋、匯入、還原及刪除。將測試通過的原始碼提交至 GitHub main 並比對遠端提交。

## 恢復專業製作、綠裝分解與任務分析

1. 執行 python3 collect.py，除了逐檔掛單，也會更新 cache/names.json 裡的裝備品質、物品等級、部位和店售價。若環境只有舊的價格資料庫，必須先執行這一步補齊 depth 表。
2. 執行 python3 recipes.py。透過暴雪官方 zh_TW profession、skill-tier、recipe 端點抓取配方，資料存在 cache/recipes.json，按批寫入。重跑可補齊未完成項目。只計入有確切成品、固定產量、完整材料數量的配方，無法推得出售價格時保留空值。切換版本前請先備份舊快取。
3. 執行 python3 disenchant.py，或 python3 disenchant.py /path/to/goonberg.zip 使用已下載的上游原始碼。從 [Goonberg](https://github.com/gusnino123/goonberg/tree/HEAD/Disenchant) Tables.lua 和 NoDE.lua 提取 cMaNGOS ClassicDB 1.12.1 z2815 的經典版分解表（GPL，授權見上游）。不執行外部 Lua。生成 cache/de.json，不加入版本控制。適用物品等級至 65，盾與副手依武器表，排除上游標註不可分解裝備。永恆版機率與新增物品可分解性須在遊戲確認。
4. 啟動網站後，到首頁查看四個分析入口，並執行 QA。個人插件資料可補充最新掛單及每日低價。任務清單在 opportunities.py，依暴雪永恆版 zh_TW quest/{id} 核對，僅列聯盟可用的部分交付任務。多項需求按單個材料算，任務不保證物品暢銷。

analysis.js 只採用較新的逐檔價格。參考 [DungeonsForever](https://github.com/ayuanbro/DungeonsForever) 的少量低價判斷，在前五檔查找數量占比不超過 5% 且價格至多為後一檔 60% 的斷層。符合時列入異常區，避免將關聯交易直接列為候選。若成品或分解材料只有一件掛單且歷史不足，也只顯示試算。未計入技能、綁定、冷卻、商店折扣、流標押金和成交率。

## 配方取得與技能等級

製作卡顯示技能門檻、教學圖樣、訓練師、商人、掉落、聲望或任務線索。部分 NPC 和地名沿用英文。以 #recipe=58889 開啟蠻皮護甲片。技能篩選排除未知等級和材料版本不同的條目。此篩選不檢查角色的專精、聲望或已學配方。

learning.json 由 learn.py 將 [ForeverAuctionatorLedger](https://github.com/ttik3r/ForeverAuctionatorLedger/tree/943e8989d4bb11d135d51cad98846ad879d2b2fe) 的 RecipeSources 資料整理成繁中取得提示。以專業、產出品、件數及材料組合比對暴雪台服配方，過濾部落限定商人，只對唯一匹配列出來源。材料表不同但同一成品只有一筆對應的提示標記 variant。部分採礦條目及深穴掉落為人工查核補充。可在 recipes.py 完成後執行 python3 learn.py /path/to/ForeverAuctionatorLedger.zip 重建索引。網站的藍圖連結為暴雪配方 ID，不等於教學物品或法術 ID。

來源包含 Blizzard WoW Forever 1.60.1.71309 客戶端資料、wow-classic-items、pfQuest、[Efficient Games](https://efficient.games) 和 [Polestar](https://github.com/fitzforge/polestar) 的玩家觀察紀錄。後兩者為 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，本站對欄位進行篩選、比對及翻譯。完整出處及授權見 notices/。

## 聯盟與黑水

採集器每 15 分鐘檢查台服永恆普通規則集 2 的聯盟 111 和黑水 117，分別保存在 ../tw-normal-alliance.sqlite 和 ../tw-normal-blackwater.sqlite。暴雪發布時間可能落後檢查時間。官方價格改變時才記錄快照，頁面載入近 24 小時最多 48 組，跨市場明細顯示各市場最近 5 筆可用低價。

插件市場鍵中的 Alliance 表示角色陣營。匯入時各檔獨立比對官方快照，副本手冊只用有價格檔位的物品。每個市場取至少 50 個可比物品的最高吻合率，價格容差 2%，至少 55% 吻合並領先另一市場 20 個百分點才可確認。比對是推估，無法拆分同一檔案內混合的歷史。每個瀏覽器分市場、分插件保存最後一次上傳，清除時一併刪除。

網址加 #cross 直接開啟雙向試算。預設聯盟費率 5%、黑水 15% 僅為試算假設，可按遊戲實際費率調整。依賣方市場在售量累減排序。每趟成本按整批扣一次，假設能按件買入並全數售出，請確認整組限制、掛單與交易條件。

## 歷史價格

每個市場依官方發布時間換算台北日期。從已保存的官方快照逐日取最低掛單，同一天只算一筆，缺少官方紀錄的日期才用同市場 Auctionator 補齊。排除報價當日，向前看 30 天，有至少 7 天資料才使用中位價。近 7 天至少 4 天有資料時另列週中位價供比較。無掛單與休眠期間不補零，也不把前一天的價格延用到下一天。這些統計反映觀測到的掛單，無法確認成交。

首頁勾選「只看低於歷史中位價」會排除樣本不足的項目。行情比價也顯示當前買入價和歷史比較。舊的 Auctionator 備份仍可使用，重新匯入可讀取最多前 30 天及當日資料。
