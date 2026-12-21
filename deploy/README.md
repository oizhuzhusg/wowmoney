# 常駐 Linux 主機上的私人 WoWMoney

適用於已開機並可連至暴雪的 Linux 主機，使用 systemd 與 /usr/bin/python3（3.10 或更新版）。網站只監聽 127.0.0.1，透過 SSH 通道使用。這些檔案不會自動建立主機。勿把開發伺服器直接公開到網際網路。

以下為首次安裝範例。在已核對版本的 Git 工作目錄執行。只匯出 Git 已提交的程式，個人存檔、快取、金鑰及市場歷史均不在其中。

```sh
sudo useradd --system --user-group --home-dir /var/lib/wowmoney --shell /usr/sbin/nologin wowmoney
sudo install -d -o wowmoney -g wowmoney -m 0700 /var/lib/wowmoney
sudo install -d -m 0755 /var/lib/wowmoney/app
git archive HEAD | sudo tar -x -C /var/lib/wowmoney/app
sudo install -d -o wowmoney -g wowmoney -m 0700 /var/lib/wowmoney/app/cache
sudo install -d -m 0700 /etc/wowmoney
sudo install -m 0600 /dev/null /etc/wowmoney/collector.env
sudoedit /etc/wowmoney/collector.env
```

只在該主機的 collector.env 分兩行填入 BLIZZARD_CLIENT_ID 和 BLIZZARD_CLIENT_SECRET，格式為「名稱=值」，不要加 export。請勿在聊天或 Git 填寫金鑰。網站程序無需這兩個變數。

```sh
sudo systemd-analyze verify deploy/wowmoney-collect.service deploy/wowmoney-collect.timer deploy/wowmoney-site.service
sudo install -m 0644 deploy/wowmoney-*.service deploy/wowmoney-collect.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start wowmoney-collect.service
sudo systemctl enable --now wowmoney-collect.timer wowmoney-site.service
systemctl list-timers wowmoney-collect.timer
sudo journalctl -u wowmoney-collect.service -n 20
curl --fail --silent --output /dev/null http://127.0.0.1:3000/
```

每小時 02、17、32、47 分執行單次採集。若上次仍在進行，systemd 不會重複啟動同一服務。不要另跑 collect.py --watch。斷電後可補一次檢查，無法還原錯過的歷史。首次採集需補物品資料，可能耗時數分鐘。資料庫在 /var/lib/wowmoney/，快取在 /var/lib/wowmoney/app/cache/。需要在新站沿用資料時，先停止兩端寫入，使用 SQLite 備份及私人通道移轉兩份市場資料庫，另移轉 names.json、recipes.json 和 de.json 並確認 wowmoney 帳號可寫。配方與分解資料未包含於 Git，重建方式見主 README。請勿搬移其他使用者的備份。

Windows PowerShell 執行 `ssh -N -L 127.0.0.1:3300:127.0.0.1:3000 user@host`，將 user@host 換成主機登入資訊，保持通道開啟並瀏覽 http://127.0.0.1:3300/ 。關閉通道只會停止本機連線。不同網址的瀏覽器紀錄互不共用。

暫停服務可執行 `sudo systemctl disable --now wowmoney-collect.timer wowmoney-site.service`。如單次採集尚未結束，先等它完成再搬移資料庫。
