-- =====================================================================
-- PostgreSQL Schema: ระบบเว็บไซต์เพื่อการรายงานท่อประปาแตก
-- การประปาส่วนภูมิภาคสาขาลพบุรี (PWA Lopburi)
-- อ้างอิงตาม data_dictionary_postgresql.xlsx (4 ตารางหลัก)
-- =====================================================================

-- ตารางที่ 1: ข้อมูลเจ้าหน้าที่ (users)
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'technician',
  phone VARCHAR(20) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ตารางที่ 2: ข้อมูลเขตพื้นที่ตำบล (subdistricts)
CREATE TABLE IF NOT EXISTS subdistricts (
  id SERIAL PRIMARY KEY,
  name_th VARCHAR(100) NOT NULL UNIQUE,
  amphoe_th VARCHAR(100) NOT NULL DEFAULT 'เมืองลพบุรี',
  province_th VARCHAR(100) NOT NULL DEFAULT 'ลพบุรี',
  zipcode VARCHAR(10) NOT NULL DEFAULT '15000',
  center_lat DECIMAL(10, 7) NOT NULL,
  center_lng DECIMAL(10, 7) NOT NULL
);

-- ตารางที่ 3: ข้อมูลใบแจ้งเหตุท่อประปาแตก (reports)
CREATE TABLE IF NOT EXISTS reports (
  id SERIAL PRIMARY KEY,
  tracking_code VARCHAR(30) NOT NULL UNIQUE,
  reporter_phone VARCHAR(20) NOT NULL,
  subdistrict_id INT NOT NULL REFERENCES subdistricts(id) ON UPDATE CASCADE,
  address_detail VARCHAR(255),
  description TEXT,
  severity_level VARCHAR(30) NOT NULL DEFAULT 'น้ำรั่วซึม',
  latitude DECIMAL(10, 7) NOT NULL,
  longitude DECIMAL(10, 7) NOT NULL,
  before_image_url TEXT NOT NULL,
  after_image_url TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'รอรับเรื่อง',
  repair_note TEXT,
  updated_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_reports_tracking_code ON reports(tracking_code);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_subdistrict_id ON reports(subdistrict_id);

-- ตารางที่ 4: ข้อมูลข่าวประชาสัมพันธ์ (announcements)
CREATE TABLE IF NOT EXISTS announcements (
  id SERIAL PRIMARY KEY,
  category VARCHAR(50) NOT NULL DEFAULT 'ซ่อมด่วนฉุกเฉิน',
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  subdistrict_id INT NOT NULL REFERENCES subdistricts(id) ON UPDATE CASCADE,
  outage_start TIMESTAMP,
  outage_end TIMESTAMP,
  image_url TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_by INT NOT NULL REFERENCES users(id) ON UPDATE CASCADE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_announcements_subdistrict_id ON announcements(subdistrict_id);

-- ข้อมูลเริ่มต้น: 7 ตำบลในเขตพื้นที่บริการ กปภ. สาขาลพบุรี
INSERT INTO subdistricts (id, name_th, amphoe_th, province_th, zipcode, center_lat, center_lng)
VALUES
  (1, 'ทะเลชุบศร', 'เมืองลพบุรี', 'ลพบุรี', '15000', 14.7995000, 100.6534000),
  (2, 'เขาสามยอด', 'เมืองลพบุรี', 'ลพบุรี', '15000', 14.8126000, 100.6584000),
  (3, 'นิคมสร้างตนเอง', 'เมืองลพบุรี', 'ลพบุรี', '15000', 14.8240000, 100.7030000),
  (4, 'ท่าแค', 'เมืองลพบุรี', 'ลพบุรี', '15000', 14.8285000, 100.6290000),
  (5, 'ถนนใหญ่', 'เมืองลพบุรี', 'ลพบุรี', '15000', 14.8135000, 100.6315000),
  (6, 'เขาพระงาม', 'เมืองลพบุรี', 'ลพบุรี', '15160', 14.8555000, 100.6465000),
  (7, 'ท่าศาลา', 'เมืองลพบุรี', 'ลพบุรี', '15000', 14.7905000, 100.6730000)
ON CONFLICT (name_th) DO NOTHING;

SELECT setval(pg_get_serial_sequence('subdistricts', 'id'), COALESCE((SELECT MAX(id) FROM subdistricts), 7));
