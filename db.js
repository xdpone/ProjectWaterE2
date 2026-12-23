const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');

fs.mkdirSync(DATA_DIR, { recursive: true });

// Format Thai timestamp in Asia/Bangkok (UTC+7)
function getBangkokDate(input) {
  const base = input ? new Date(input) : new Date();
  return new Date(base.getTime() + 7 * 60 * 60 * 1000);
}

function formatThaiDateTime(input) {
  if (!input) return '';
  const months = [
    'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
    'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
  ];
  const bkk = getBangkokDate(input);
  const d = bkk.getUTCDate();
  const m = months[bkk.getUTCMonth()];
  const y = bkk.getUTCFullYear() + 543;
  const hh = String(bkk.getUTCHours()).padStart(2, '0');
  const mm = String(bkk.getUTCMinutes()).padStart(2, '0');
  return `${d} ${m} ${y} ${hh}:${mm} น.`;
}

function formatThaiDateFull(input) {
  const months = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ];
  const bkk = getBangkokDate(input);
  return `${bkk.getUTCDate()} ${months[bkk.getUTCMonth()]} ${bkk.getUTCFullYear() + 543}`;
}

function normalizeSubdistrictName(raw) {
  return String(raw || '').replace(/^ตำบล/, '').trim();
}

function withTambonPrefix(name) {
  const clean = normalizeSubdistrictName(name);
  return clean ? `ตำบล${clean}` : 'ตำบลทะเลชุบศร';
}

const DEFAULT_SUBDISTRICTS = [
  { id: 1, name_th: 'ทะเลชุบศร', amphoe_th: 'เมืองลพบุรี', province_th: 'ลพบุรี', zipcode: '15000', center_lat: 14.7995, center_lng: 100.6534 },
  { id: 2, name_th: 'เขาสามยอด', amphoe_th: 'เมืองลพบุรี', province_th: 'ลพบุรี', zipcode: '15000', center_lat: 14.8126, center_lng: 100.6584 },
  { id: 3, name_th: 'นิคมสร้างตนเอง', amphoe_th: 'เมืองลพบุรี', province_th: 'ลพบุรี', zipcode: '15000', center_lat: 14.8240, center_lng: 100.7030 },
  { id: 4, name_th: 'ท่าแค', amphoe_th: 'เมืองลพบุรี', province_th: 'ลพบุรี', zipcode: '15000', center_lat: 14.8285, center_lng: 100.6290 },
  { id: 5, name_th: 'ถนนใหญ่', amphoe_th: 'เมืองลพบุรี', province_th: 'ลพบุรี', zipcode: '15000', center_lat: 14.8135, center_lng: 100.6315 },
  { id: 6, name_th: 'เขาพระงาม', amphoe_th: 'เมืองลพบุรี', province_th: 'ลพบุรี', zipcode: '15160', center_lat: 14.8555, center_lng: 100.6465 },
  { id: 7, name_th: 'ท่าศาลา', amphoe_th: 'เมืองลพบุรี', province_th: 'ลพบุรี', zipcode: '15000', center_lat: 14.7905, center_lng: 100.6730 }
];

function buildDefaultJsonDb() {
  const now = new Date().toISOString();
  return {
    users: [
      {
        id: 1,
        username: 'admin_lopburi',
        password_hash: bcrypt.hashSync('admin1234', 10),
        role: 'admin',
        phone: '036-411-536',
        is_active: true,
        created_at: now
      },
      {
        id: 2,
        username: 'tech_lopburi',
        password_hash: bcrypt.hashSync('tech1234', 10),
        role: 'technician',
        phone: '081-234-5678',
        is_active: true,
        created_at: now
      }
    ],
    subdistricts: DEFAULT_SUBDISTRICTS,
    reports: [
      {
        id: 1,
        tracking_code: 'LB-2569-0012',
        reporter_phone: '081-445-6789',
        subdistrict_id: 1,
        address_detail: 'หน้าเสาธงวิทยาลัยเทคนิคลพบุรี',
        description: 'น้ำพุ่งสูงจากขอบถนนด้านหน้าประตูทางเข้า',
        severity_level: 'ท่อแตกพุ่งแรง',
        latitude: 14.7995,
        longitude: 100.6534,
        before_image_url: 'https://images.unsplash.com/photo-1574482620811-1aa16ffe3c82?auto=format&fit=crop&w=800&q=80',
        after_image_url: null,
        status: 'กำลังดำเนินการ',
        repair_note: 'ทีมช่างลงพื้นที่ปิดประตูน้ำและเตรียมเปลี่ยนข้อต่อท่อ PVC ขนาด 2 นิ้ว',
        updated_by: 2,
        created_at: now,
        updated_at: now,
        completed_at: null
      },
      {
        id: 2,
        tracking_code: 'LB-2569-0013',
        reporter_phone: '089-112-2334',
        subdistrict_id: 2,
        address_detail: 'ปากซอยพหลโยธิน 8 ใกล้ร้านขายยา',
        description: 'มีน้ำรั่วซึมบริเวณข้อต่อมิเตอร์หน้าบ้านตลอดเวลา',
        severity_level: 'น้ำรั่วซึม',
        latitude: 14.8052,
        longitude: 100.6620,
        before_image_url: 'https://images.unsplash.com/photo-1518241353330-0f7941c2d9b5?auto=format&fit=crop&w=800&q=80',
        after_image_url: null,
        status: 'รอรับเรื่อง',
        repair_note: null,
        updated_by: null,
        created_at: now,
        updated_at: now,
        completed_at: null
      },
      {
        id: 3,
        tracking_code: 'LB-2569-0014',
        reporter_phone: '090-998-8776',
        subdistrict_id: 7,
        address_detail: 'สี่แยกสะพาน 3 หน้าร้านสะดวกซื้อ',
        description: 'ท่อเมนหลักขนาดใหญ่แตกทำให้น้ำไหลอ่อนทั้งซอย',
        severity_level: 'ท่อเมนหลักแตก',
        latitude: 14.7880,
        longitude: 100.6710,
        before_image_url: 'https://images.unsplash.com/photo-1504917599217-d4dc5ebe6122?auto=format&fit=crop&w=800&q=80',
        after_image_url: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
        status: 'ซ่อมแซมเสร็จสิ้น',
        repair_note: 'เปลี่ยนท่อเมน HDPE ขนาด 160 มม. ทดสอบแรงดันและเปิดจ่ายน้ำปกติแล้ว',
        updated_by: 2,
        created_at: now,
        updated_at: now,
        completed_at: now
      },
      {
        id: 4,
        tracking_code: 'LB-2569-0015',
        reporter_phone: '086-778-9900',
        subdistrict_id: 6,
        address_detail: 'หน้าทางเข้ากองบิน 2 ฝั่งถนนใหญ่',
        description: 'น้ำซึมขังบนไหล่ทางฝั่งขาเข้าเมือง',
        severity_level: 'น้ำรั่วซึม',
        latitude: 14.8450,
        longitude: 100.6450,
        before_image_url: 'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=800&q=80',
        after_image_url: null,
        status: 'รอรับเรื่อง',
        repair_note: null,
        updated_by: null,
        created_at: now,
        updated_at: now,
        completed_at: null
      },
      {
        id: 5,
        tracking_code: 'LB-2569-0016',
        reporter_phone: '084-321-5544',
        subdistrict_id: 5,
        address_detail: 'ซอยเทศบาล 4 รายงานซ้ำกับเรื่องเดิม',
        description: 'แจ้งซ้ำซ้อนกับใบแจ้งเหตุก่อนหน้า',
        severity_level: 'น้ำรั่วซึม',
        latitude: 14.8190,
        longitude: 100.6310,
        before_image_url: 'https://images.unsplash.com/photo-1518241353330-0f7941c2d9b5?auto=format&fit=crop&w=800&q=80',
        after_image_url: null,
        status: 'ยกเลิกข้อมูล',
        repair_note: 'ตรวจสอบแล้วซ้ำซ้อนกับใบแจ้งเหตุที่ดำเนินการอยู่',
        updated_by: 1,
        created_at: now,
        updated_at: now,
        completed_at: null
      }
    ],
    announcements: [
      {
        id: 1,
        category: 'ซ่อมด่วนฉุกเฉิน',
        title: 'แจ้งปิดประตูน้ำซ่อมท่อเมน ตำบลเขาสามยอด',
        content: 'บริเวณถนนพหลโยธิน ซอย 12 ส่งผลให้น้ำไหลอ่อนถึงไม่ไหลชั่วคราว คาดว่าจะดำเนินการแล้วเสร็จเวลา 16:00 น.',
        subdistrict_id: 2,
        outage_start: '2026-11-25T09:00:00+07:00',
        outage_end: '2026-11-25T16:00:00+07:00',
        image_url: 'https://images.unsplash.com/photo-1504917599217-d4dc5ebe6122?auto=format&fit=crop&w=600&q=80',
        is_published: true,
        created_by: 1,
        created_at: now
      },
      {
        id: 2,
        category: 'บำรุงรักษาตามแผน',
        title: 'ล้างถังตกตะกอนสถานีจ่ายน้ำ ตำบลท่าศาลา',
        content: 'เพื่อรักษาคุณภาพน้ำประปาให้สะอาดได้มาตรฐาน ดำเนินการเวลา 22:00 น. ถึง 04:00 น. ของวันรุ่งขึ้น',
        subdistrict_id: 7,
        outage_start: '2026-11-27T22:00:00+07:00',
        outage_end: '2026-11-28T04:00:00+07:00',
        image_url: 'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=600&q=80',
        is_published: true,
        created_by: 1,
        created_at: now
      },
      {
        id: 3,
        category: 'พัฒนาโครงข่ายท่อ',
        title: 'วางท่อขยายเขตจำหน่ายน้ำ ตำบลนิคมสร้างตนเอง',
        content: 'เพิ่มแรงดันน้ำและรองรับการขยายตัวของชุมชนในพื้นที่ โดยไม่ส่งผลกระทบต่อการจ่ายน้ำประปาปัจจุบัน',
        subdistrict_id: 3,
        outage_start: null,
        outage_end: null,
        image_url: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=600&q=80',
        is_published: true,
        created_by: 1,
        created_at: now
      }
    ]
  };
}

let pool = null;
let dbMode = 'json';
let dbInitError = null;
let jsonStore = null;

function loadJsonStore() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const defaults = buildDefaultJsonDb();
      fs.writeFileSync(DB_FILE, JSON.stringify(defaults, null, 2), 'utf8');
      return defaults;
    }
    const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (!Array.isArray(raw.users) || !Array.isArray(raw.subdistricts) || !Array.isArray(raw.reports)) {
      const defaults = buildDefaultJsonDb();
      fs.writeFileSync(DB_FILE, JSON.stringify(defaults, null, 2), 'utf8');
      return defaults;
    }
    return raw;
  } catch (err) {
    console.error('[DB-JSON] Load error, resetting to defaults:', err.message);
    const defaults = buildDefaultJsonDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(defaults, null, 2), 'utf8');
    return defaults;
  }
}

function saveJsonStore() {
  fs.writeFileSync(DB_FILE, JSON.stringify(jsonStore, null, 2), 'utf8');
}

function formatReportRow(row) {
  const subName = row.subdistrict_name || 'ทะเลชุบศร';
  return {
    dbId: row.id,
    id: row.tracking_code,
    tracking_code: row.tracking_code,
    subdistrict_id: row.subdistrict_id,
    subdistrict: withTambonPrefix(subName),
    landmark: row.address_detail || '',
    address_detail: row.address_detail || '',
    description: row.description || '',
    severity: row.severity_level,
    severity_level: row.severity_level,
    lat: Number(row.latitude),
    lng: Number(row.longitude),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    phone: row.reporter_phone,
    reporter_phone: row.reporter_phone,
    status: row.status,
    img: row.before_image_url,
    before_image_url: row.before_image_url,
    afterImg: row.after_image_url || '',
    after_image_url: row.after_image_url || null,
    repairNote: row.repair_note || '',
    repair_note: row.repair_note || null,
    updatedBy: row.updated_by || null,
    updatedByUsername: row.updated_by_username || null,
    time: formatThaiDateTime(row.created_at),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at || null
  };
}

function formatAnnouncementRow(row) {
  return {
    id: row.id,
    category: row.category || 'ซ่อมด่วนฉุกเฉิน',
    title: row.title,
    desc: row.content,
    content: row.content,
    subdistrict_id: row.subdistrict_id,
    subdistrict: withTambonPrefix(row.subdistrict_name || 'ทะเลชุบศร'),
    outageStart: row.outage_start || null,
    outageEnd: row.outage_end || null,
    outageStartText: row.outage_start ? formatThaiDateTime(row.outage_start) : '',
    outageEndText: row.outage_end ? formatThaiDateTime(row.outage_end) : '',
    img: row.image_url || 'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=600&q=80',
    isPublished: row.is_published !== false,
    createdBy: row.created_by,
    createdByUsername: row.created_by_username || 'admin_lopburi',
    date: formatThaiDateFull(row.created_at),
    createdAt: row.created_at
  };
}

async function seedPostgresIfEmpty() {
  // Seed default staff accounts if users table is empty
  const userCountRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM users');
  if (userCountRes.rows[0].cnt === 0) {
    const adminHash = await bcrypt.hash('admin1234', 10);
    const techHash = await bcrypt.hash('tech1234', 10);
    await pool.query(
      `INSERT INTO users (username, password_hash, role, phone, is_active)
       VALUES ($1, $2, 'admin', '036-411-536', TRUE),
              ($3, $4, 'technician', '081-234-5678', TRUE)
       ON CONFLICT (username) DO NOTHING`,
      ['admin_lopburi', adminHash, 'tech_lopburi', techHash]
    );
  }

  const defaults = buildDefaultJsonDb();

  // Seed initial reports if reports table is empty
  const repCountRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM reports');
  if (repCountRes.rows[0].cnt === 0) {
    const usersRes = await pool.query('SELECT id, username FROM users');
    const adminId = usersRes.rows.find((u) => u.username === 'admin_lopburi')?.id || null;
    const techId = usersRes.rows.find((u) => u.username === 'tech_lopburi')?.id || adminId;

    for (const r of defaults.reports) {
      const updatedBy = r.updated_by === 1 ? adminId : (r.updated_by === 2 ? techId : null);
      await pool.query(
        `INSERT INTO reports
         (tracking_code, reporter_phone, subdistrict_id, address_detail, description,
          severity_level, latitude, longitude, before_image_url, after_image_url,
          status, repair_note, updated_by, completed_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (tracking_code) DO NOTHING`,
        [
          r.tracking_code, r.reporter_phone, r.subdistrict_id, r.address_detail, r.description,
          r.severity_level, r.latitude, r.longitude, r.before_image_url, r.after_image_url,
          r.status, r.repair_note, updatedBy, r.completed_at
        ]
      );
    }
  }

  // Seed initial announcements if announcements table is empty
  const annCountRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM announcements');
  if (annCountRes.rows[0].cnt === 0) {
    const adminRes = await pool.query("SELECT id FROM users ORDER BY id ASC LIMIT 1");
    const adminId = adminRes.rows[0]?.id || 1;
    for (const a of defaults.announcements) {
      await pool.query(
        `INSERT INTO announcements
         (category, title, content, subdistrict_id, outage_start, outage_end, image_url, is_published, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          a.category, a.title, a.content, a.subdistrict_id,
          a.outage_start, a.outage_end, a.image_url, a.is_published, adminId
        ]
      );
    }
  }
}

async function initDb() {
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  const hasPgEnv = Boolean(databaseUrl || process.env.PGHOST);

  if (hasPgEnv) {
    try {
      const pgConfig = databaseUrl
        ? { connectionString: databaseUrl }
        : {
            host: process.env.PGHOST,
            port: parseInt(process.env.PGPORT || '5432', 10),
            user: process.env.PGUSER,
            password: process.env.PGPASSWORD,
            database: process.env.PGDATABASE
          };

      if (String(process.env.PGSSL || '').toLowerCase() === 'true') {
        pgConfig.ssl = { rejectUnauthorized: false };
      }

      pool = new Pool({ ...pgConfig, connectionTimeoutMillis: 5000 });
      await pool.query('SELECT 1');

      if (fs.existsSync(SCHEMA_FILE)) {
        const schemaSql = fs.readFileSync(SCHEMA_FILE, 'utf8');
        await pool.query(schemaSql);
      }

      await seedPostgresIfEmpty();

      dbMode = 'postgres';
      dbInitError = null;
      console.log('[DB] Connected to PostgreSQL and verified 4 tables (users, subdistricts, reports, announcements)');
      return { mode: 'postgres' };
    } catch (err) {
      dbInitError = err.message;
      console.warn('[DB] PostgreSQL unavailable, falling back to data/db.json:', err.message);
      if (pool) {
        try { await pool.end(); } catch (_) {}
        pool = null;
      }
    }
  } else {
    console.log('[DB] DATABASE_URL not set — running in JSON fallback mode (data/db.json)');
  }

  dbMode = 'json';
  jsonStore = loadJsonStore();
  return { mode: 'json', error: dbInitError };
}

function getDbStatus() {
  return {
    mode: dbMode,
    connected: dbMode === 'postgres',
    databaseUrlConfigured: Boolean((process.env.DATABASE_URL || '').trim() || process.env.PGHOST),
    fallbackReason: dbMode === 'json' ? dbInitError : null
  };
}

async function findUserByUsername(username) {
  const clean = String(username || '').trim();
  if (dbMode === 'postgres') {
    const res = await pool.query('SELECT * FROM users WHERE username = $1 LIMIT 1', [clean]);
    return res.rows[0] || null;
  }
  return jsonStore.users.find((u) => u.username === clean) || null;
}

async function findUserById(id) {
  if (dbMode === 'postgres') {
    const res = await pool.query(
      'SELECT id, username, role, phone, is_active, created_at FROM users WHERE id = $1 LIMIT 1',
      [id]
    );
    return res.rows[0] || null;
  }
  const u = jsonStore.users.find((item) => item.id === Number(id));
  if (!u) return null;
  const { password_hash, ...safe } = u;
  return safe;
}

async function getSubdistricts() {
  if (dbMode === 'postgres') {
    const res = await pool.query('SELECT * FROM subdistricts ORDER BY id ASC');
    return res.rows.map((s) => ({
      ...s,
      center_lat: Number(s.center_lat),
      center_lng: Number(s.center_lng),
      display_name: withTambonPrefix(s.name_th)
    }));
  }
  return jsonStore.subdistricts.map((s) => ({
    ...s,
    display_name: withTambonPrefix(s.name_th)
  }));
}

async function resolveSubdistrictId(subdistrictInput) {
  const subdistricts = await getSubdistricts();
  if (Number.isFinite(Number(subdistrictInput)) && Number(subdistrictInput) > 0) {
    const byId = subdistricts.find((s) => s.id === Number(subdistrictInput));
    if (byId) return byId;
  }
  const clean = normalizeSubdistrictName(subdistrictInput);
  const byName = subdistricts.find((s) => normalizeSubdistrictName(s.name_th) === clean);
  return byName || subdistricts[0];
}

async function getReports() {
  if (dbMode === 'postgres') {
    const res = await pool.query(`
      SELECT r.*, s.name_th AS subdistrict_name, u.username AS updated_by_username
      FROM reports r
      JOIN subdistricts s ON s.id = r.subdistrict_id
      LEFT JOIN users u ON u.id = r.updated_by
      ORDER BY r.id DESC
    `);
    return res.rows.map(formatReportRow);
  }
  return [...jsonStore.reports]
    .sort((a, b) => b.id - a.id)
    .map((r) => {
      const sub = jsonStore.subdistricts.find((s) => s.id === r.subdistrict_id);
      const usr = jsonStore.users.find((u) => u.id === r.updated_by);
      return formatReportRow({
        ...r,
        subdistrict_name: sub?.name_th,
        updated_by_username: usr?.username
      });
    });
}

async function getReportByCode(code) {
  const clean = String(code || '').trim();
  if (dbMode === 'postgres') {
    const res = await pool.query(
      `SELECT r.*, s.name_th AS subdistrict_name, u.username AS updated_by_username
       FROM reports r
       JOIN subdistricts s ON s.id = r.subdistrict_id
       LEFT JOIN users u ON u.id = r.updated_by
       WHERE LOWER(r.tracking_code) = LOWER($1)
       LIMIT 1`,
      [clean]
    );
    return res.rows[0] ? formatReportRow(res.rows[0]) : null;
  }
  const found = jsonStore.reports.find(
    (r) => r.tracking_code.toLowerCase() === clean.toLowerCase()
  );
  if (!found) return null;
  const sub = jsonStore.subdistricts.find((s) => s.id === found.subdistrict_id);
  const usr = jsonStore.users.find((u) => u.id === found.updated_by);
  return formatReportRow({
    ...found,
    subdistrict_name: sub?.name_th,
    updated_by_username: usr?.username
  });
}

async function generateTrackingCode() {
  let maxNum = 16;
  if (dbMode === 'postgres') {
    const res = await pool.query('SELECT tracking_code FROM reports');
    for (const row of res.rows) {
      const m = String(row.tracking_code).match(/(\d+)$/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    }
  } else {
    for (const r of jsonStore.reports) {
      const m = String(r.tracking_code).match(/(\d+)$/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    }
  }
  return `LB-2569-${String(maxNum + 1).padStart(4, '0')}`;
}

async function createReport(payload) {
  const sub = await resolveSubdistrictId(payload.subdistrict_id || payload.subdistrict);
  const trackingCode = await generateTrackingCode();
  const reporterPhone = String(payload.phone || payload.reporter_phone || 'ไม่ได้ระบุหมายเลข').trim();
  const addressDetail = String(payload.landmark || payload.address_detail || '').trim();
  const description = String(payload.description || '').trim() || null;
  const severity = String(payload.severity || payload.severity_level || 'น้ำรั่วซึม').trim();
  const lat = Number.isFinite(Number(payload.lat ?? payload.latitude))
    ? Number(payload.lat ?? payload.latitude)
    : sub.center_lat;
  const lng = Number.isFinite(Number(payload.lng ?? payload.longitude))
    ? Number(payload.lng ?? payload.longitude)
    : sub.center_lng;
  const beforeImg =
    String(payload.img || payload.before_image_url || '').trim() ||
    'https://images.unsplash.com/photo-1574482620811-1aa16ffe3c82?auto=format&fit=crop&w=800&q=80';

  if (dbMode === 'postgres') {
    const res = await pool.query(
      `INSERT INTO reports
       (tracking_code, reporter_phone, subdistrict_id, address_detail, description,
        severity_level, latitude, longitude, before_image_url, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'รอรับเรื่อง')
       RETURNING *`,
      [trackingCode, reporterPhone, sub.id, addressDetail, description, severity, lat, lng, beforeImg]
    );
    return formatReportRow({ ...res.rows[0], subdistrict_name: sub.name_th, updated_by_username: null });
  }

  const now = new Date().toISOString();
  const nextId = jsonStore.reports.reduce((m, r) => Math.max(m, r.id), 0) + 1;
  const newRow = {
    id: nextId,
    tracking_code: trackingCode,
    reporter_phone: reporterPhone,
    subdistrict_id: sub.id,
    address_detail: addressDetail,
    description,
    severity_level: severity,
    latitude: lat,
    longitude: lng,
    before_image_url: beforeImg,
    after_image_url: null,
    status: 'รอรับเรื่อง',
    repair_note: null,
    updated_by: null,
    created_at: now,
    updated_at: now,
    completed_at: null
  };
  jsonStore.reports.push(newRow);
  saveJsonStore();
  return formatReportRow({ ...newRow, subdistrict_name: sub.name_th, updated_by_username: null });
}

async function updateReport(code, { status, repairNote, afterImg, updatedBy }) {
  const cleanCode = String(code || '').trim();
  const now = new Date().toISOString();
  const isCompleted = status === 'ซ่อมแซมเสร็จสิ้น';

  if (dbMode === 'postgres') {
    const existingRes = await pool.query(
      'SELECT * FROM reports WHERE LOWER(tracking_code) = LOWER($1) LIMIT 1',
      [cleanCode]
    );
    if (existingRes.rows.length === 0) return null;
    const prev = existingRes.rows[0];

    const nextStatus = status || prev.status;
    const nextRepairNote = repairNote !== undefined ? (String(repairNote).trim() || null) : prev.repair_note;
    const nextAfterImg = afterImg !== undefined ? (String(afterImg).trim() || null) : prev.after_image_url;
    const nextCompletedAt = isCompleted ? now : (nextStatus !== 'ซ่อมแซมเสร็จสิ้น' ? null : prev.completed_at);

    await pool.query(
      `UPDATE reports
       SET status = $1,
           repair_note = $2,
           after_image_url = $3,
           updated_by = $4,
           updated_at = CURRENT_TIMESTAMP,
           completed_at = $5
       WHERE id = $6`,
      [nextStatus, nextRepairNote, nextAfterImg, updatedBy || prev.updated_by, nextCompletedAt, prev.id]
    );
    return getReportByCode(prev.tracking_code);
  }

  const target = jsonStore.reports.find(
    (r) => r.tracking_code.toLowerCase() === cleanCode.toLowerCase()
  );
  if (!target) return null;

  if (status) target.status = status;
  if (repairNote !== undefined) target.repair_note = String(repairNote).trim() || null;
  if (afterImg !== undefined) target.after_image_url = String(afterImg).trim() || null;
  if (updatedBy) target.updated_by = updatedBy;
  target.updated_at = now;
  target.completed_at = target.status === 'ซ่อมแซมเสร็จสิ้น' ? (target.completed_at || now) : null;

  saveJsonStore();
  return getReportByCode(target.tracking_code);
}

async function getAnnouncements() {
  if (dbMode === 'postgres') {
    const res = await pool.query(`
      SELECT a.*, s.name_th AS subdistrict_name, u.username AS created_by_username
      FROM announcements a
      JOIN subdistricts s ON s.id = a.subdistrict_id
      LEFT JOIN users u ON u.id = a.created_by
      WHERE a.is_published = TRUE
      ORDER BY a.id DESC
    `);
    return res.rows.map(formatAnnouncementRow);
  }
  return [...jsonStore.announcements]
    .filter((a) => a.is_published !== false)
    .sort((a, b) => b.id - a.id)
    .map((a) => {
      const sub = jsonStore.subdistricts.find((s) => s.id === a.subdistrict_id);
      const usr = jsonStore.users.find((u) => u.id === a.created_by);
      return formatAnnouncementRow({
        ...a,
        subdistrict_name: sub?.name_th,
        created_by_username: usr?.username
      });
    });
}

async function createAnnouncement(payload) {
  const sub = await resolveSubdistrictId(payload.subdistrict_id || payload.subdistrict);
  const category = String(payload.category || 'ซ่อมด่วนฉุกเฉิน').trim();
  const title = String(payload.title || '').trim();
  const content = String(payload.content || payload.desc || '').trim();
  const outageStart = payload.outageStart || payload.outage_start || null;
  const outageEnd = payload.outageEnd || payload.outage_end || null;
  const imageUrl =
    String(payload.img || payload.image_url || '').trim() ||
    'https://images.unsplash.com/photo-1584467735871-8e85353a8413?auto=format&fit=crop&w=600&q=80';
  const createdBy = payload.createdBy || 1;

  if (dbMode === 'postgres') {
    const res = await pool.query(
      `INSERT INTO announcements
       (category, title, content, subdistrict_id, outage_start, outage_end, image_url, is_published, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8)
       RETURNING *`,
      [category, title, content, sub.id, outageStart, outageEnd, imageUrl, createdBy]
    );
    const usr = await findUserById(createdBy);
    return formatAnnouncementRow({
      ...res.rows[0],
      subdistrict_name: sub.name_th,
      created_by_username: usr?.username || 'admin_lopburi'
    });
  }

  const now = new Date().toISOString();
  const nextId = jsonStore.announcements.reduce((m, a) => Math.max(m, a.id), 0) + 1;
  const newRow = {
    id: nextId,
    category,
    title,
    content,
    subdistrict_id: sub.id,
    outage_start: outageStart,
    outage_end: outageEnd,
    image_url: imageUrl,
    is_published: true,
    created_by: createdBy,
    created_at: now
  };
  jsonStore.announcements.push(newRow);
  saveJsonStore();
  const usr = jsonStore.users.find((u) => u.id === createdBy);
  return formatAnnouncementRow({
    ...newRow,
    subdistrict_name: sub.name_th,
    created_by_username: usr?.username || 'admin_lopburi'
  });
}

async function getCounts() {
  if (dbMode === 'postgres') {
    const [r, a, u] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS cnt FROM reports'),
      pool.query('SELECT COUNT(*)::int AS cnt FROM announcements'),
      pool.query('SELECT COUNT(*)::int AS cnt FROM users')
    ]);
    return {
      incidents: r.rows[0].cnt,
      announcements: a.rows[0].cnt,
      users: u.rows[0].cnt
    };
  }
  return {
    incidents: jsonStore.reports.length,
    announcements: jsonStore.announcements.length,
    users: jsonStore.users.length
  };
}

module.exports = {
  initDb,
  getDbStatus,
  findUserByUsername,
  findUserById,
  getSubdistricts,
  getReports,
  getReportByCode,
  createReport,
  updateReport,
  getAnnouncements,
  createAnnouncement,
  getCounts
};
