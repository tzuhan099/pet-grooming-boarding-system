# GitHub 公開前檢查紀錄

檢查日期：2026-12-05。範圍為工作目錄中的專案檔案、隱藏設定、前後端程式、SQL 初始資料與圖片檔案清單。

## 敏感資訊與處理結果

| 位置 | 發現 | 處理與建議 |
| --- | --- | --- |
| `backend/.env:16–17` | 存在非空的 SMTP 使用者名稱與密碼 | 已以 `.gitignore` 排除，未改動本機設定。建議到 SMTP 提供者重設該組憑證；若曾分享或上傳，應立即撤銷舊憑證。 |
| `backend/.env:7` | 使用固定且容易猜測的 JWT 密鑰 | 保留本機檔案；請更換為長隨機值，更換會使既有 Token 失效。原範本相同固定值已替換。 |
| `backend/.env:1–5` | 資料庫連線設定，密碼欄位目前為空 | 未發現非空資料庫密碼；實際設定仍不可公開。正式使用建議建立有限權限的專用資料庫帳號。 |
| `backend/.env:20` | 個人 ngrok 展示網址 | 實際檔案已排除；範本已改為 localhost，README 使用通用佔位網址。網址不是 API Key，但不宜當成永久展示入口。 |
| `.env.example`、`backend/.env.example` | 公開環境範本 | 已同步建立安全範本，DB 密碼與 JWT 使用佔位值，SMTP 帳密留空，寄件人使用 example.com。 |
| `backend/database/schema.sql:33–47` | 四組初始帳號、共同已知密碼的 bcrypt 雜湊、姓名、Email、電話 | SQL 註解標示為初始帳號；資料看似示範用途，仍無法確認電話與網域是否屬於真實使用者。保留原始 SQL，建議確認資料來源，並在對外部署前更換密碼與聯絡資料。 |
| `backend/services/email.service.js:19` | 程式有固定品牌寄件地址作為備援值 | 地址不含憑證。範本已提供 `MAIL_FROM=noreply@example.com` 覆寫；正式寄信應使用經驗證且有權使用的地址。 |
| `modules/common/common.js:3`、`modules/login/login.js:45` | API 位址及登入 Token 儲存在 localStorage | 這些是執行時變數，未發現寫死的有效 JWT 或 API Key。不要將瀏覽器儲存內容、Network 匯出或含 Token 的截圖上傳。 |
| `modules/images/` | 現有 JPG 與 PNG 素材 | 已保留全部素材。尚未逐張確認人物、個資、圖片中繼資料或來源授權；公開前需自行確認，未宣稱所有素材均可自由散布。 |

本次文字搜尋未在實際 `.env` 以外的程式檔中辨識到其他已寫死的有效 API Key、SMTP 密碼或 JWT。此結論不等於保證不存在敏感資訊，也未檢查外部資料庫、雲端帳號或既有遠端儲存庫。

## 已完成的整理

- 更新根目錄 README，移除失效文件參照，加入安裝、角色、API、部署限制與文件連結。
- 新增 `.gitignore`，排除各層環境檔、Node 依賴、日誌、建置產物、資料庫備份、私鑰、本機編輯器與代理工具設定。
- 明確保留根目錄與後端 `.env.example`、套件鎖定檔及 `backend/database/schema.sql`。
- 新增系統規格與本檢查紀錄。未移動、刪除或修改系統原始碼、圖片與實際 `.env`。
- 未建立 Git 儲存庫，未執行 Git Commit 或 Git Push。目前工作目錄沒有 `.git`，因此無法檢查過去的提交紀錄；若另有舊儲存庫，需另外稽核。

`.gitignore` 不會移除已被 Git 追蹤的檔案，也不能撤銷已洩漏的憑證。若曾把 `.env` 推到其他儲存庫，需先輪替憑證，再處理追蹤與歷史記錄。

## 程式碼檢查發現的待改善事項

以下保留原有程式，只記錄建議，不將系統描述為已可安全正式上線：

- `backend/modules/account/account.controller.js` 的 `updateVaccine` 與 `deleteVaccine` 依疫苗 ID 更新或刪除，未如查詢、新增流程般檢查寵物所屬使用者；建議補上物件層級授權及跨帳號測試。
- `backend/modules/service/service.controller.js` 的服務紀錄與異常回報，應進一步驗證 `petId` 是否屬於對應 `reservationId`，以及操作者可處理該筆訂單的權限。
- Token 存於 localStorage；登出主要是清除前端資料，後端未提供 Token 撤銷機制。公開部署前應評估 XSS 防護、Token 儲存及有效期限。
- 前端 API 預設固定指向 localhost。外部訪客須另設 `API_BASE`，不能直接把目前本機網址當成可用的公開展示。
- 缺少自動化測試指令；本次未進行第三方依賴漏洞掃描，未宣稱套件無漏洞。
- 未提供 LICENSE；公開儲存庫不等於授權他人使用全部程式與圖片，請依實際權利選擇授權。

## 驗證範圍

本次以 Node.js 檢查專案 JavaScript 語法，核對文件中的本機連結、兩份環境範本及忽略規則，並比對原始碼與資源雜湊確認未被更動。結果以實際工具輸出為準。

目前環境找不到 `mysql` 命令列工具；未初始化資料庫、執行登入與預約整合測試、寄送郵件或進行完整瀏覽器驗證。上線前請依系統規格的手動驗證清單完成測試。
