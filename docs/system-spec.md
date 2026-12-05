# 系統規格與操作驗證流程

本文件依目前儲存庫的前後端程式與 `backend/database/schema.sql` 整理，描述既有實作，不代表已通過完整整合測試。

## 架構與資料

- `modules/index.html` 是前端入口；`app.js` 切換頁面並載入各功能模組。前端使用原生 JavaScript，沒有前端套件建置流程。
- `backend/server.js` 使用 Express 提供前端靜態檔與 `/api/*` 路由，JSON request body 上限為 10 MB。
- `backend/config/db.js` 使用 mysql2 連線池，設定 utf8mb4 與 `+08:00` 時區。
- 使用者、寵物、疫苗及預約為核心資料；住宿與美容細節分表儲存，另有服務紀錄、異常報告、通知與管理日誌。
- 密碼透過 bcryptjs 比對；JWT 內含使用者身分資訊，瀏覽器將登入資料及 Token 存於 localStorage。

## 功能對應

| 模組 | 前端位置 | 後端位置 | 已實作內容 |
| --- | --- | --- | --- |
| 登入與註冊 | `modules/login/` | `backend/modules/auth/` | 註冊、登入與登出；新註冊帳號預設為飼主 |
| 帳號資料 | `modules/account-management/` | `backend/modules/account/` | 個人資料、寵物及疫苗資料管理 |
| 預約 | `modules/booking-management/` | `backend/modules/booking/` | 住宿、美容、可用房型、時段、疫苗查詢與櫃台處理 |
| 服務 | `modules/service-management/` | `backend/modules/service/` | 訂單查詢、紀錄、異常回報、完成服務與萌寵日誌 |
| 郵件紀錄 | `modules/notification/` | `backend/modules/notification/` | 非飼主角色可查詢郵件清單與內容 |
| 系統管理 | `modules/system-management/` | `backend/modules/system/` | 帳號、監控、維護與錯誤日誌管理 |

## 預約與服務流程

1. 飼主建立寵物及疫苗資料後，選擇住宿日期與房型，或美容日期、時段及服務項目。
2. 新預約預設為 `pending`，櫃台核准後為 `approved`，拒絕則為 `rejected`。
3. 報到後為 `in_service`，完成後為 `completed`；取消為 `cancelled`。允許的操作仍由各 API 的狀態條件決定。
4. 工作人員填寫美容進度或住宿飲食、活動、健康紀錄，亦可新增異常回報及照片。
5. 飼主可查看所屬寵物的萌寵日誌。服務完成及異常回報會嘗試寄信給飼主，並記錄郵件內容。

房型價格在前後端程式中定義為小房間 600、中房間 900、大房間 1,200 元，房間容量由 `room_capacity` 表提供；美容服務項目由 `grooming_service_catalog` 提供。美容時段查詢的上限在後端設定為每時段 3 筆。這些是目前程式的設定，未宣稱為可由管理介面調整的功能。

疫苗查詢依參考日期檢查是否存在尚未到期的紀錄；此功能不代表完整的醫療或疫苗合規驗證。照片由前端轉為 Base64 傳送，服務紀錄與異常回報前端限制單張 500 KB。

## 手動驗證清單

以下為建議執行流程，尚未在本次整理中完成：

- 初始化獨立測試資料庫，確認四個初始帳號可登入。
- 註冊飼主，新增、修改與刪除測試寵物及疫苗紀錄。
- 各建立一筆住宿與美容預約，核對日期、容量、價格及狀態。
- 測試櫃台的核准、拒絕、報到、完成與取消操作。
- 以美容師及住宿人員建立服務紀錄、異常報告與照片；確認飼主日誌內容。
- 以 SMTP Sandbox 確認通知收件人、內容及郵件紀錄。
- 確認各角色無法讀寫其他使用者的私人資料，特別是疫苗更新與刪除 API。

