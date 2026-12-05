# Paw-fect 寵物住宿美容管理系統

寵物住宿與美容服務的全端預約管理系統，整合飼主預約、櫃台審核、現場服務紀錄與通知，讓店務人員與飼主在同一個平台追蹤寵物的服務進度。

採用 HTML、CSS 與原生 JavaScript 建立前端，搭配 Node.js、Express 與 MySQL 實作後端 API、資料儲存及角色權限管理。

## 目錄

- [主要功能](#主要功能)
- [技術架構](#技術架構)
- [專案結構](#專案結構)
- [本機安裝與啟動](#本機安裝與啟動)
- [示範帳號與操作流程](#示範帳號與操作流程)
- [API 模組](#api-模組)
- [對外展示與前後端分開啟動](#對外展示與前後端分開啟動)
- [常見問題](#常見問題)
- [公開與部署注意事項](#公開與部署注意事項)

## 主要功能

| 角色 | 功能 |
| --- | --- |
| 飼主 `owner` | 註冊與登入、個人資料管理、寵物與疫苗紀錄管理、住宿與美容預約、預約狀態查詢、萌寵日誌 |
| 櫃台 `receptionist` | 預約核准與拒絕、報到、完成與取消預約、備註維護、寵物攻擊性標記管理 |
| 美容師 `groomer` | 查看當日美容訂單、填寫服務紀錄、上傳照片、回報異常、完成服務 |
| 住宿工作人員 `staff` | 查看當日住宿訂單、填寫照護紀錄、上傳照片、回報異常、完成服務 |
| 管理員 `admin` | 使用者帳號管理、系統監控、維護紀錄管理、錯誤日誌處理 |

其他功能包含：

- **住宿預約**：選擇入住與退房日期、房型，查詢可用房間。
- **美容預約**：選擇服務項目、日期與時段，查詢時段名額。
- **疫苗檢核**：預約時檢查寵物疫苗資料。
- **服務通知**：服務完成與異常回報時寄送 Email 給飼主，並保留郵件紀錄供工作人員查閱。
- **身分驗證**：使用 JWT 驗證 API 請求，依角色限制操作權限；密碼使用 bcrypt 雜湊儲存。

## 技術架構

| 層級 | 技術與用途 |
| --- | --- |
| 前端 | HTML5、CSS3、Vanilla JavaScript；動態載入功能頁面 |
| 後端 | Node.js、Express 4；提供 REST API 與前端靜態檔案 |
| 資料庫 | MySQL、mysql2；使用 InnoDB 與 utf8mb4 |
| 驗證 | jsonwebtoken、bcryptjs |
| 郵件 | Nodemailer；範本使用 Mailtrap 測試 SMTP |
| 開發工具 | nodemon、dotenv |

瀏覽器透過 API 存取後端，再由後端連接 MySQL 與 SMTP。前端不需要建置步驟，啟動 Express 後即可開啟網站。

## 專案結構

```text
.
├── README.md
├── .gitignore                    # 排除本機設定、依賴與備份
├── .env.example                  # 根目錄環境變數範本
├── docs/
│   ├── system-spec.md            # 依程式碼整理的系統規格
│   └── security-review.md        # 公開前檢查結果與待處理事項
├── modules/                      # 前端頁面、樣式與互動邏輯
│   ├── index.html                # 網站入口
│   ├── app.js
│   ├── app.css
│   ├── common/                   # 共用工具與樣式
│   ├── login/                    # 登入與註冊
│   ├── account-management/       # 帳號、寵物與疫苗資料
│   ├── booking-management/       # 預約與櫃台作業
│   ├── service-management/       # 服務紀錄與異常回報
│   ├── notification/             # 郵件紀錄
│   └── system-management/        # 管理員功能
└── backend/
    ├── .env.example              # 環境變數範本
    ├── package.json
    ├── package-lock.json
    ├── server.js                 # Express 入口與路由設定
    ├── config/db.js              # MySQL 連線池
    ├── database/schema.sql       # 資料表與初始資料
    ├── middleware/auth.js        # JWT 與權限驗證
    ├── modules/                  # 各功能的路由與控制器
    └── services/email.service.js # 郵件寄送與內容範本
```

## 本機安裝與啟動

### 1. 準備環境

- Node.js 與 npm（請使用仍受支援的 LTS 版本）。
- MySQL 8，並準備可建立資料庫與資料表的帳號。
- 選用：SMTP 測試服務，用來驗證 Email 通知。

下載或複製此儲存庫後，在專案根目錄執行以下步驟。

### 2. 初始化資料庫

開啟 MySQL 命令列：

```bash
mysql -u root -p
```

登入後執行以下 SQL，將路徑換成專案的實際位置；Windows 路徑可使用 `/`：

```sql
SOURCE C:/path/to/project/backend/database/schema.sql;
```

此腳本會建立 `pawfect` 資料庫、資料表與初始帳號。也可以透過 MySQL Workbench 開啟並執行 [schema.sql](backend/database/schema.sql)。

### 3. 設定環境變數

在專案根目錄複製 [環境變數範本](.env.example)。

**Windows PowerShell：**

```powershell
Copy-Item .env.example backend/.env
```

**macOS / Linux：**

```bash
cp .env.example backend/.env
```

編輯 `backend/.env`，至少設定資料庫連線、JWT 密鑰與本機網站網址：

```dotenv
DB_HOST=localhost
DB_PORT=3306
DB_USER=your_database_user
DB_PASSWORD=replace_with_your_database_password
DB_NAME=pawfect

JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d
PORT=3000
FRONTEND_URL=http://localhost:3000

# 選用：測試郵件通知
MAIL_HOST=sandbox.smtp.mailtrap.io
MAIL_PORT=2525
MAIL_USER=
MAIL_PASS=
MAIL_FROM=noreply@example.com
```

請將範例中的密碼與密鑰替換成自己的設定。`DB_NAME` 預設對應初始化腳本建立的 `pawfect`；若更改名稱，也需要調整資料庫初始化設定。

未設定 `MAIL_USER` 時，系統會略過實際寄信，仍可操作其他功能。使用 Mailtrap Sandbox 時，請在測試收件匣查看郵件。

### 4. 安裝套件並啟動

```bash
cd backend
npm ci
npm run dev
```

開啟 **http://localhost:3000** 即可使用網站，無需另外啟動前端伺服器。

若不需要自動重新啟動，可改用：

```bash
npm start
```

可透過 **http://localhost:3000/api/health** 確認 HTTP 服務是否啟動，預期回傳：

```json
{ "status": "ok" }
```

此端點只確認 HTTP 服務有回應，資料庫連線仍需透過登入或其他資料操作確認。

## 示範帳號與操作流程

初始化資料庫後，可使用以下帳號體驗不同角色；初始密碼皆為 `password`。

| 角色 | 帳號 |
| --- | --- |
| 管理員 | `admin` |
| 櫃台 | `receptionist` |
| 美容師 | `groomer01` |
| 住宿工作人員 | `staff01` |

飼主帳號請從網站的註冊功能建立。這些初始帳號僅供本機測試，對外開放前請修改密碼。

建議依下列順序體驗完整流程：

1. 以飼主身分註冊，新增寵物及疫苗資料。
2. 選擇住宿或美容服務，提交預約。
3. 以櫃台身分登入，審核預約並辦理報到。
4. 以對應工作人員身分登入，填寫服務紀錄並完成服務。
5. 回到飼主帳號查看預約與萌寵日誌；若已設定 SMTP，可一併驗證郵件通知。

## API 模組

| 路徑前綴 | 用途 |
| --- | --- |
| `/api/auth` | 註冊、登入、登出 |
| `/api/account` | 個人資料、寵物與疫苗管理 |
| `/api/booking` | 住宿與美容預約、房間與時段查詢 |
| `/api/receptionist` | 櫃台預約審核、報到與狀態管理 |
| `/api/service` | 服務訂單、服務紀錄與異常回報 |
| `/api/notification` | 郵件紀錄查詢 |
| `/api/system` | 使用者、監控、維護紀錄與錯誤日誌 |
| `/api/health` | HTTP 服務健康檢查 |

各 API 的參數、HTTP 方法與權限條件，請參考 [後端模組](backend/modules/) 中的 `*.routes.js` 與 `*.controller.js`。

## 對外展示與前後端分開啟動

### 分開啟動前端

如需獨立提供前端，可在專案根目錄執行（需安裝 Python）：

```bash
python -m http.server 8080 --directory modules
```

開啟 `http://localhost:8080`。前端預設連接 `http://localhost:3000`，後端已允許本機 `8080` 連接埠的跨來源請求。

### 對外展示

可自行使用 ngrok 等工具將本機 `3000` 連接埠提供給外部訪客。取得公開網址後：

1. 將 `backend/.env` 的 `FRONTEND_URL` 設為公開網址，並重新啟動後端。
2. 在公開網站的瀏覽器開發者工具 Console 設定 API 位址，然後重新整理：

```javascript
localStorage.setItem('API_BASE', 'https://your-public-domain.example');
location.reload();
```

目前前端的 API 預設值固定為 `http://localhost:3000`，不會自動跟隨網站網址。上述設定儲存在各瀏覽器的網站儲存空間，每位訪客需各自設定；若要提供可直接使用的公開版本，需先調整 [共用 API 設定](modules/common/common.js)。

回復預設 API 位址：

```javascript
localStorage.removeItem('API_BASE');
location.reload();
```

**GitHub Pages 只能提供靜態前端**，完整系統仍需要另行部署 Node.js 後端與 MySQL，並設定 API 位址及後端允許的來源。

## 常見問題

| 狀況 | 檢查方式 |
| --- | --- |
| 網站可開啟，但登入或載入資料失敗 | 確認 MySQL 已啟動、資料庫已初始化，且 `.env` 連線設定正確；查看後端終端機訊息。 |
| 前端無法連接 API | 確認後端執行中，並檢查瀏覽器 `localStorage` 的 `API_BASE` 是否留有舊網址。 |
| 修改 `.env` 後沒有生效 | 重新啟動後端；請在 `backend` 目錄執行啟動指令。 |
| 沒有收到 Email | 確認 `MAIL_USER`、`MAIL_PASS` 與 SMTP 設定；使用 Sandbox 時請查看測試收件匣。 |
| 照片無法上傳 | 服務紀錄與異常回報的照片，前端限制每張最多 500 KB。 |

## 公開與部署注意事項

- GitHub 儲存庫請保留 `.env.example` 作為設定範本，排除實際的 `.env`、`node_modules/`、資料庫備份與真實個資；本專案已提供對應的 [.gitignore](.gitignore)。
- 對外部署前，請更換初始帳號密碼、設定獨立的 JWT 密鑰，並依部署網址調整 API 與 CORS 設定。
- JWT 儲存在瀏覽器 `localStorage`；正式部署時需評估前端腳本安全與憑證儲存策略。
- 目前 `package.json` 提供 `start` 與 `dev` 指令，尚未提供自動化測試指令。

## 系統文件與檢查紀錄

- [系統規格與操作驗證流程](docs/system-spec.md)
- [公開前敏感資訊與部署檢查](docs/security-review.md)

本專案可使用 `pet-grooming-boarding-system` 作為 GitHub 儲存庫名稱。根目錄及 `backend` 的 `.env.example` 提供相同設定範本；實際設定只放在 `backend/.env`，兩份範本修改時請同步更新。

目前已進行 JavaScript 語法與檔案整理檢查；未完成資料庫、SMTP 與瀏覽器端的完整整合驗證，詳見檢查紀錄。圖片來源與使用授權仍待確認；專案尚未提供 LICENSE，未宣告開源授權。
