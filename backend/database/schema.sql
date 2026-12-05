-- ============================================================
--  Paw-fect 資料庫結構
--  資料庫名稱: pawfect
-- ============================================================

CREATE DATABASE IF NOT EXISTS pawfect
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pawfect;

SET NAMES 'utf8mb4';
SET CHARACTER SET utf8mb4;

-- ============================================================
--  使用者
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id               INT          NOT NULL AUTO_INCREMENT,
  account          VARCHAR(50)  NOT NULL,
  name             VARCHAR(100) NOT NULL,
  password         VARCHAR(255) NOT NULL,
  email            VARCHAR(100) NOT NULL,
  emergencyContact VARCHAR(20)  NOT NULL,
  role             ENUM('owner','receptionist','groomer','staff','admin') NOT NULL DEFAULT 'owner',
  createdAt        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_account (account),
  UNIQUE KEY uq_email   (email)
);

-- 預設管理員帳號 (密碼: password)
INSERT IGNORE INTO users (account, name, password, email, emergencyContact, role)
VALUES ('admin', '系統管理員', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin@pawfect.com', '0912345678', 'admin');

-- 預設櫃台帳號 (密碼: password)
INSERT IGNORE INTO users (account, name, password, email, emergencyContact, role)
VALUES ('receptionist', '櫃台人員', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'receptionist@pawfect.com', '0912345679', 'receptionist');

-- 預設美容師帳號 (密碼同 password)
INSERT IGNORE INTO users (account, name, password, email, emergencyContact, role)
VALUES ('groomer01', '美容師小美', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'groomer@pawfect.com', '0912345680', 'groomer');

-- 預設工作人員帳號 (密碼同 password)
INSERT IGNORE INTO users (account, name, password, email, emergencyContact, role)
VALUES ('staff01', '工作人員小明', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'staff@pawfect.com', '0912345681', 'staff');

-- ============================================================
--  現有資料庫升級 (執行於已有資料庫)
-- ============================================================
-- ALTER TABLE pets ADD COLUMN IF NOT EXISTS aggressiveLocked TINYINT(1) NOT NULL DEFAULT 0;
-- ALTER TABLE reservations ADD COLUMN IF NOT EXISTS receptionistNotes TEXT;
-- ALTER TABLE reservations MODIFY COLUMN status ENUM('pending','approved','rejected','in_service','completed','cancelled') NOT NULL DEFAULT 'pending';

-- ============================================================
--  寵物
-- ============================================================
CREATE TABLE IF NOT EXISTS pets (
  id               INT            NOT NULL AUTO_INCREMENT,
  userId           INT            NOT NULL,
  name             VARCHAR(50)    NOT NULL,
  breed            VARCHAR(100)   NOT NULL,
  weight           DECIMAL(5,2)   NOT NULL,
  healthStatus     VARCHAR(200)   NOT NULL DEFAULT '健康',
  isAggressive     TINYINT(1)     NOT NULL DEFAULT 0,
  aggressiveLocked TINYINT(1)     NOT NULL DEFAULT 0,
  createdAt        TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt        TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_pets_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
--  疫苗紀錄
-- ============================================================
CREATE TABLE IF NOT EXISTS vaccines (
  id             INT         NOT NULL AUTO_INCREMENT,
  petId          INT         NOT NULL,
  name           VARCHAR(100) NOT NULL,
  vaccinatedDate DATE        NOT NULL,
  expiryDate     DATE        NOT NULL,
  createdAt      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_vaccines_pet FOREIGN KEY (petId) REFERENCES pets(id) ON DELETE CASCADE
);

-- ============================================================
--  預約主表
-- ============================================================
CREATE TABLE IF NOT EXISTS reservations (
  id                INT  NOT NULL AUTO_INCREMENT,
  userId            INT  NOT NULL,
  type              ENUM('accommodation','grooming') NOT NULL,
  status            ENUM('pending','approved','rejected','in_service','completed','cancelled') NOT NULL DEFAULT 'pending',
  notes             TEXT,
  receptionistNotes TEXT,
  createdAt         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_res_user FOREIGN KEY (userId) REFERENCES users(id)
);

-- ============================================================
--  預約 ↔ 寵物 (多對多)
-- ============================================================
CREATE TABLE IF NOT EXISTS reservation_pets (
  id            INT NOT NULL AUTO_INCREMENT,
  reservationId INT NOT NULL,
  petId         INT NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_rp_reservation FOREIGN KEY (reservationId) REFERENCES reservations(id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_pet         FOREIGN KEY (petId)         REFERENCES pets(id)
);

-- ============================================================
--  住宿預約明細
-- ============================================================
CREATE TABLE IF NOT EXISTS accommodation_bookings (
  id            INT          NOT NULL AUTO_INCREMENT,
  reservationId INT          NOT NULL,
  roomType      VARCHAR(20)  NOT NULL,
  quantity      INT          NOT NULL DEFAULT 1,
  checkIn       DATE         NOT NULL,
  checkOut      DATE         NOT NULL,
  totalPrice    DECIMAL(10,2),
  PRIMARY KEY (id),
  CONSTRAINT fk_accom_res FOREIGN KEY (reservationId) REFERENCES reservations(id) ON DELETE CASCADE
);

-- ============================================================
--  美容預約明細 (每個時段一筆)
-- ============================================================
CREATE TABLE IF NOT EXISTS grooming_bookings (
  id            INT  NOT NULL AUTO_INCREMENT,
  reservationId INT  NOT NULL,
  bookingDate   DATE NOT NULL,
  timeSlot      ENUM('morning','afternoon','evening','daytime','other','allday') NOT NULL,
  serviceType   ENUM('package','addon') NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_groom_res FOREIGN KEY (reservationId) REFERENCES reservations(id) ON DELETE CASCADE
);

-- ============================================================
--  美容選用服務項目
-- ============================================================
CREATE TABLE IF NOT EXISTS grooming_services (
  id               INT          NOT NULL AUTO_INCREMENT,
  groomingBookingId INT         NOT NULL,
  serviceName      VARCHAR(100) NOT NULL,
  serviceCategory  ENUM('package','addon') NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_gs_booking FOREIGN KEY (groomingBookingId) REFERENCES grooming_bookings(id) ON DELETE CASCADE
);

-- ============================================================
--  服務紀錄 (美容師 / 工作人員填寫)
-- ============================================================
CREATE TABLE IF NOT EXISTS service_records (
  id               INT NOT NULL AUTO_INCREMENT,
  reservationId    INT NOT NULL,
  petId            INT NOT NULL,
  recordedBy       INT NOT NULL,
  recordType       ENUM('grooming','accommodation') NOT NULL,
  -- 美容欄位
  groomingProgress VARCHAR(50),
  groomingNotes    TEXT,
  -- 住宿欄位
  recordDate       DATE,
  recordTime       VARCHAR(10),
  diet             TEXT,
  activity         TEXT,
  healthStatus     TEXT,
  -- 共用
  photoData        MEDIUMTEXT,
  createdAt        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_sr_res  FOREIGN KEY (reservationId) REFERENCES reservations(id),
  CONSTRAINT fk_sr_pet  FOREIGN KEY (petId)         REFERENCES pets(id),
  CONSTRAINT fk_sr_user FOREIGN KEY (recordedBy)    REFERENCES users(id)
);

-- ============================================================
--  異常狀況回報
-- ============================================================
CREATE TABLE IF NOT EXISTS incident_reports (
  id            INT NOT NULL AUTO_INCREMENT,
  reservationId INT NOT NULL,
  petId         INT NOT NULL,
  reportedBy    INT NOT NULL,
  incidentTime  DATETIME NOT NULL,
  description   TEXT NOT NULL,
  location      VARCHAR(200) NOT NULL,
  handling      TEXT NOT NULL,
  handlerName   VARCHAR(100) NOT NULL,
  photoData     MEDIUMTEXT,
  createdAt     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_ir_res  FOREIGN KEY (reservationId) REFERENCES reservations(id),
  CONSTRAINT fk_ir_pet  FOREIGN KEY (petId)         REFERENCES pets(id),
  CONSTRAINT fk_ir_user FOREIGN KEY (reportedBy)    REFERENCES users(id)
);

-- ============================================================
--  通知
-- ============================================================
CREATE TABLE IF NOT EXISTS notifications (
  id        INT          NOT NULL AUTO_INCREMENT,
  userId    INT          NOT NULL,
  title     VARCHAR(200) NOT NULL,
  message   TEXT         NOT NULL,
  isRead    TINYINT(1)   NOT NULL DEFAULT 0,
  createdAt TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_notif_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
--  房間容量
-- ============================================================
CREATE TABLE IF NOT EXISTS room_capacity (
  roomType VARCHAR(20) NOT NULL,
  capacity INT         NOT NULL DEFAULT 3,
  PRIMARY KEY (roomType)
);

INSERT IGNORE INTO room_capacity (roomType, capacity) VALUES
  ('小房間', 16),
  ('中房間', 9),
  ('大房間', 6);

-- ============================================================
--  Email 發送紀錄
-- ============================================================
CREATE TABLE IF NOT EXISTS email_logs (
  id            INT           NOT NULL AUTO_INCREMENT,
  toEmail       VARCHAR(100)  NOT NULL,
  toName        VARCHAR(100)  NOT NULL,
  subject       VARCHAR(200)  NOT NULL,
  body          MEDIUMTEXT    NOT NULL,
  type          ENUM('service_complete','incident') NOT NULL,
  reservationId INT,
  petId         INT,
  sentAt        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);

-- ============================================================
--  管理員操作日誌
-- ============================================================
CREATE TABLE IF NOT EXISTS admin_logs (
  id        INT          NOT NULL AUTO_INCREMENT,
  adminId   INT          NOT NULL,
  action    VARCHAR(300) NOT NULL,
  createdAt TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_al_admin FOREIGN KEY (adminId) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
--  維護記錄
-- ============================================================
CREATE TABLE IF NOT EXISTS maintenance_records (
  id          INT          NOT NULL AUTO_INCREMENT,
  description TEXT         NOT NULL,
  status      ENUM('pending','in_progress','completed','failed') NOT NULL DEFAULT 'pending',
  taskType    VARCHAR(50)  NOT NULL DEFAULT 'other',
  performedBy INT          DEFAULT NULL,
  createdAt   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_mr_user FOREIGN KEY (performedBy) REFERENCES users(id) ON DELETE SET NULL
);

-- ============================================================
--  錯誤日誌
-- ============================================================
CREATE TABLE IF NOT EXISTS error_logs (
  id          INT           NOT NULL AUTO_INCREMENT,
  errorCode   VARCHAR(50)   NOT NULL,
  message     TEXT          NOT NULL,
  level       ENUM('warning','error') NOT NULL DEFAULT 'warning',
  source      VARCHAR(200)  DEFAULT NULL,
  resolved    TINYINT(1)    NOT NULL DEFAULT 0,
  resolvedBy  INT           DEFAULT NULL,
  resolvedAt  TIMESTAMP     NULL DEFAULT NULL,
  time        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_el_resolver FOREIGN KEY (resolvedBy) REFERENCES users(id) ON DELETE SET NULL
);

-- ============================================================
--  美容服務目錄
-- ============================================================
CREATE TABLE IF NOT EXISTS grooming_service_catalog (
  id       INT          NOT NULL AUTO_INCREMENT,
  name     VARCHAR(100) NOT NULL,
  category ENUM('package','addon') NOT NULL,
  price    DECIMAL(8,2) NOT NULL DEFAULT 0,
  isActive TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id)
);

INSERT IGNORE INTO grooming_service_catalog (id, name, category, price) VALUES
  (1, '基礎美容（洗澡+吹乾+修剪毛）',           'package', 800),
  (2, '完整美容（洗澡+吹乾+修剪毛+剪指甲+清耳朵）',      'package', 1200),
  (3, '洗澡', 'addon', 400),
  (4, '剪指甲',     'addon', 100),
  (5, '清耳朵',     'addon', 100),
  (6, '修剪毛', 'addon', 200),
  (7, '去除打結',   'addon', 200),
  (8, '牙齒清潔', 'addon', 200),
  (9, '除臭護理',   'addon', 200),
  (10, '深層護毛',  'addon', 300),
  (11, '藥浴護理',  'addon', 500),
  (12, '除蚤洗護',  'addon', 450);
