# 引路人 Lumora 搬遷

原始版本來自 `feature/7-ui-fixes`，commit `69098535688115fbad3071f4b53b761c260e6d6c`。Render 的 `render.yaml` 使用同一個 FastAPI 程式提供前端與 API，並把資料保存到外部 PostgreSQL。Neon Free 可提供持久資料庫。Render Free 閒置後會休眠，第一次連線需要等候服務啟動。第三方模型的 API 使用量依原本的供應商方案計費。

## 搬移正式資料

1. 核對 `my-app` 執行中的 commit 和資料庫路徑。部署筆記的預設路徑是 `/home/claude/lumora/lumora.db`。用 SQLite 的線上備份功能產生一致副本，在正式切換前取得最後一份備份並確認沒有未搬移的寫入。
2. 用獨立的 PostgreSQL 資料庫測試，正式匯入時使用目標資料庫的直接 TLS 連線。在執行環境以密鑰設定 `DATABASE_URL`，然後執行 `python -m yinluren.import_sqlite /private/path/lumora-backup.sqlite`。匯入會檢查備份完整性、驗證筆數，並在遇到同鍵但內容不同的資料時回滾。
3. 在新服務設定 `DATABASE_URL`、`LUMORA_BASIC_AUTH_USERNAME`、`LUMORA_BASIC_AUTH_PASSWORD` 和舊站實際使用的模型供應商金鑰與模型設定。正式環境必須能在缺少資料庫或登入設定時拒絕啟動。資料庫副本、密碼和 API 金鑰留在私有環境。
4. 驗證 `/healthz`、首頁、未登入時的存取限制、授權後的讀寫、重啟後的持久性，以及實際模型回應。核對匯入筆數並保留可還原的備份，再切換新網址並處理舊主機計費。

前端把部分對話和偏好存在瀏覽器的 `lumora_v3_state`。切換網域前需要另外保留這些瀏覽器資料。
