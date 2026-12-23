const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const mqtt = require('mqtt');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

// Simple .env loader (no external dependency needed)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  }
}

function parseBool(val, defaultVal = true) {
  if (val === undefined || val === '') return defaultVal;
  return !['false', '0', 'no', 'off'].includes(String(val).toLowerCase());
}

const CONFIG = {
  primaryPort: parseInt(process.env.PORT || '3000', 10),
  extraPorts: (process.env.EXTRA_PORTS || '')
    .split(',')
    .map((p) => parseInt(p.trim(), 10))
    .filter((p) => Number.isFinite(p) && p > 0),
  jwtSecret: process.env.JWT_SECRET || 'pwa-lopburi-secret-key-change-me-2569',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  enableMqtt: parseBool(process.env.ENABLE_MQTT, true),
  mqttUrl: process.env.MQTT_URL || 'wss://mqtt.pichyy.qzz.io:443/mqtt',
  mqttUser: process.env.MQTT_USER || '67219090009',
  mqttPass: process.env.MQTT_PASS || '124578',
  topicSensor: process.env.MQTT_TOPIC_SENSOR || 'project/67219090009/sensor',
  topicControl: process.env.MQTT_TOPIC_CONTROL || 'project/67219090009/control',
  topicSub: process.env.MQTT_TOPIC_SUB || 'project/67219090009/#',
  enableInflux: parseBool(process.env.ENABLE_INFLUX, true),
  influxUrl: process.env.INFLUX_URL || 'https://influx.pichyy.qzz.io',
  influxOrg: process.env.INFLUX_ORG || 'std-67219090009',
  influxBucket: process.env.INFLUX_BUCKET || 'telemetry',
  influxToken:
    process.env.INFLUX_TOKEN ||
    'VzsnNvSrTwgZENnKbNsP_qxyM4JuUsOsKehP9IaryzWEdyRngjYPdmp4cHNMLIG5rP61vuozj-_KFP_4LWXtsQ=='
};

// Persistent upload directory
const UPLOAD_DIR = path.join(__dirname, 'uploads', 'pipes');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Runtime cloud telemetry state
const cloudState = {
  mqttEnabled: CONFIG.enableMqtt,
  mqttConnected: false,
  mqttLastMessageAt: null,
  influxEnabled: CONFIG.enableInflux,
  influxLastWriteOk: null,
  influxLastWriteAt: null,
  latestSensor: null,
  listeningPorts: []
};

// InfluxDB v2 Line Protocol Helper
function escapeTag(val) {
  return String(val || 'unknown')
    .replace(/\\/g, '\\\\')
    .replace(/,/g, '\\,')
    .replace(/=/g, '\\=')
    .replace(/ /g, '\\ ');
}

function escapeFieldStr(val) {
  return String(val || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function severityToLevel(sev) {
  if (sev === 'ท่อเมนหลักแตก') return 3;
  if (sev === 'ท่อแตกพุ่งแรง') return 2;
  return 1;
}

function writeInfluxLine(lineProtocol) {
  if (!CONFIG.enableInflux) return Promise.resolve(false);
  return new Promise((resolve) => {
    try {
      const targetUrl = new URL(
        `/api/v2/write?org=${encodeURIComponent(CONFIG.influxOrg)}&bucket=${encodeURIComponent(
          CONFIG.influxBucket
        )}&precision=s`,
        CONFIG.influxUrl
      );
      const transport = targetUrl.protocol === 'https:' ? https : http;
      const body = Buffer.from(lineProtocol, 'utf8');

      const req = transport.request(
        targetUrl,
        {
          method: 'POST',
          timeout: 5000,
          headers: {
            Authorization: `Token ${CONFIG.influxToken}`,
            'Content-Type': 'text/plain; charset=utf-8',
            'Content-Length': body.length
          }
        },
        (res) => {
          let respBody = '';
          res.on('data', (chunk) => (respBody += chunk));
          res.on('end', () => {
            const ok = res.statusCode >= 200 && res.statusCode < 300;
            cloudState.influxLastWriteOk = ok;
            cloudState.influxLastWriteAt = new Date().toISOString();
            if (!ok) {
              console.warn(`[InfluxDB] Write failed (${res.statusCode}):`, respBody);
            }
            resolve(ok);
          });
        }
      );

      req.on('error', (err) => {
        cloudState.influxLastWriteOk = false;
        console.warn('[InfluxDB] Network error:', err.message);
        resolve(false);
      });
      req.on('timeout', () => {
        req.destroy();
        cloudState.influxLastWriteOk = false;
        resolve(false);
      });

      req.write(body);
      req.end();
    } catch (_) {
      cloudState.influxLastWriteOk = false;
      resolve(false);
    }
  });
}

function logIncidentToInflux(incident, eventType) {
  if (!CONFIG.enableInflux) return Promise.resolve(false);
  const ts = Math.floor(Date.now() / 1000);
  const line =
    `pipe_incident,student=67219090009,event=${escapeTag(eventType)},subdistrict=${escapeTag(
      incident.subdistrict
    )},severity=${escapeTag(incident.severity)},status=${escapeTag(incident.status)} ` +
    `incident_id="${escapeFieldStr(incident.id)}",lat=${Number(incident.lat) || 14.7995},lng=${
      Number(incident.lng) || 100.6534
    },severity_level=${severityToLevel(incident.severity)}i ${ts}`;
  return writeInfluxLine(line);
}

// Optional MQTT client
let mqttClient = null;
if (CONFIG.enableMqtt) {
  mqttClient = mqtt.connect(CONFIG.mqttUrl, {
    username: CONFIG.mqttUser,
    password: CONFIG.mqttPass,
    clientId: `pwa_lopburi_srv_67219090009_${Math.random().toString(16).slice(2, 8)}`,
    reconnectPeriod: 8000,
    connectTimeout: 8000
  });

  mqttClient.on('connect', () => {
    cloudState.mqttConnected = true;
    console.log('[MQTT] Connected to', CONFIG.mqttUrl);
    mqttClient.subscribe(CONFIG.topicSub, { qos: 1 }, (err) => {
      if (err) console.warn('[MQTT] Subscribe error:', err.message);
    });
  });

  mqttClient.on('reconnect', () => {
    cloudState.mqttConnected = false;
  });

  mqttClient.on('close', () => {
    cloudState.mqttConnected = false;
  });

  mqttClient.on('error', (err) => {
    console.warn('[MQTT] Error:', err.message);
  });

  mqttClient.on('message', (topic, payloadBuf) => {
    cloudState.mqttLastMessageAt = new Date().toISOString();
    try {
      const data = JSON.parse(payloadBuf.toString('utf8'));
      if (topic === CONFIG.topicSensor && (data.pressure_bar !== undefined || data.flow_lpm !== undefined)) {
        cloudState.latestSensor = { ...data, receivedAt: cloudState.mqttLastMessageAt };
        const ts = Math.floor(Date.now() / 1000);
        const fields = [];
        if (Number.isFinite(Number(data.pressure_bar))) fields.push(`pressure_bar=${Number(data.pressure_bar)}`);
        if (Number.isFinite(Number(data.flow_lpm))) fields.push(`flow_lpm=${Number(data.flow_lpm)}`);
        if (fields.length > 0) {
          const node = escapeTag(data.node || 'lopburi_main_01');
          writeInfluxLine(`pipe_sensor,student=67219090009,node=${node} ${fields.join(',')} ${ts}`);
        }
      }
    } catch (_) {}
  });
}

function publishMqtt(topic, payloadObj) {
  if (!mqttClient || !mqttClient.connected) return false;
  mqttClient.publish(topic, JSON.stringify(payloadObj), { qos: 1 });
  return true;
}

// Express App
const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, 'public')));

// Multer setup for persistent photo uploads
const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOAD_DIR),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    const prefix = file.fieldname === 'afterPhoto' ? 'repaired' : 'pipe';
    cb(null, `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${safeExt}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 8 * 1024 * 1024 } });

// JWT Auth Middleware for Staff endpoints
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ ok: false, error: 'unauthorized', message: 'กรุณาเข้าสู่ระบบเจ้าหน้าที่ก่อนทำรายการ' });
  }
  try {
    const decoded = jwt.verify(token, CONFIG.jwtSecret);
    req.user = decoded;
    return next();
  } catch (_) {
    return res.status(401).json({ ok: false, error: 'invalid_token', message: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' });
  }
}

// ==================== AUTH ROUTES ====================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ ok: false, error: 'missing_credentials', message: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
    }
    const user = await db.findUserByUsername(username);
    if (!user || !user.is_active) {
      return res.status(401).json({ ok: false, error: 'invalid_credentials', message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }
    const match = await bcrypt.compare(String(password), user.password_hash);
    if (!match) {
      return res.status(401).json({ ok: false, error: 'invalid_credentials', message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    const tokenPayload = { id: user.id, username: user.username, role: user.role };
    const token = jwt.sign(tokenPayload, CONFIG.jwtSecret, { expiresIn: CONFIG.jwtExpiresIn });

    res.json({
      ok: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        phone: user.phone
      }
    });
  } catch (err) {
    console.error('[AUTH] Login error:', err);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const user = await db.findUserById(req.user.id);
    if (!user || !user.is_active) {
      return res.status(401).json({ ok: false, error: 'user_inactive' });
    }
    res.json({ ok: true, user });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

// ==================== PUBLIC & HEALTH ROUTES ====================
app.get('/api/health', async (_, res) => {
  try {
    const counts = await db.getCounts();
    res.json({
      ok: true,
      service: 'pwa-lopburi-broken-pipe-reporting',
      uptimeSec: Math.floor(process.uptime()),
      db: db.getDbStatus(),
      cloud: cloudState,
      counts
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/subdistricts', async (_, res) => {
  try {
    const data = await db.getSubdistricts();
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/incidents', async (_, res) => {
  try {
    const data = await db.getReports();
    res.json({ ok: true, data });
  } catch (err) {
    console.error('[API] GET /api/incidents error:', err);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/incidents/:id', async (req, res) => {
  try {
    const target = await db.getReportByCode(req.params.id);
    if (!target) return res.status(404).json({ ok: false, error: 'not_found' });
    res.json({ ok: true, data: target });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/upload', upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ ok: false, error: 'no_file' });
  res.json({
    ok: true,
    url: `/uploads/pipes/${req.file.filename}`,
    filename: req.file.filename
  });
});

app.post('/api/incidents', async (req, res) => {
  try {
    const { subdistrict, subdistrict_id, landmark, address_detail, description, severity, lat, lng, phone, img } = req.body || {};
    if ((!subdistrict && !subdistrict_id) || (!landmark && !address_detail)) {
      return res.status(400).json({ ok: false, error: 'missing_required_fields' });
    }

    const newItem = await db.createReport({
      subdistrict,
      subdistrict_id,
      landmark: landmark || address_detail,
      description,
      severity,
      lat,
      lng,
      phone,
      img
    });

    const mqttSent = publishMqtt(CONFIG.topicSensor, {
      event: 'new_incident',
      student: '67219090009',
      ...newItem
    });
    const influxOk = await logIncidentToInflux(newItem, 'new_incident');

    res.status(201).json({
      ok: true,
      data: newItem,
      telemetry: { mqttSent, influxOk }
    });
  } catch (err) {
    console.error('[API] POST /api/incidents error:', err);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

// ==================== STAFF-PROTECTED ROUTES ====================
const VALID_STATUSES = ['รอรับเรื่อง', 'กำลังดำเนินการ', 'ซ่อมแซมเสร็จสิ้น', 'ยกเลิกข้อมูล'];

app.patch('/api/incidents/:id/status', requireAuth, async (req, res) => {
  try {
    const { status, repairNote, repair_note, afterImg, after_image_url } = req.body || {};
    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ ok: false, error: 'invalid_status' });
    }

    const updated = await db.updateReport(req.params.id, {
      status,
      repairNote: repairNote !== undefined ? repairNote : repair_note,
      afterImg: afterImg !== undefined ? afterImg : after_image_url,
      updatedBy: req.user.id
    });

    if (!updated) return res.status(404).json({ ok: false, error: 'not_found' });

    const mqttSent = publishMqtt(CONFIG.topicControl, {
      event: 'status_updated',
      student: '67219090009',
      id: updated.id,
      status: updated.status,
      subdistrict: updated.subdistrict,
      updatedAt: updated.updatedAt
    });
    const influxOk = await logIncidentToInflux(updated, 'status_updated');

    res.json({
      ok: true,
      data: updated,
      telemetry: { mqttSent, influxOk }
    });
  } catch (err) {
    console.error('[API] PATCH /api/incidents/:id/status error:', err);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/announcements', async (_, res) => {
  try {
    const data = await db.getAnnouncements();
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/announcements', requireAuth, async (req, res) => {
  try {
    const { category, title, desc, content, subdistrict, subdistrict_id, outageStart, outageEnd, img } = req.body || {};
    if (!title || (!desc && !content)) {
      return res.status(400).json({ ok: false, error: 'missing_required_fields' });
    }

    const newAnn = await db.createAnnouncement({
      category,
      title,
      content: content || desc,
      subdistrict,
      subdistrict_id,
      outageStart,
      outageEnd,
      img,
      createdBy: req.user.id
    });

    publishMqtt(CONFIG.topicControl, {
      event: 'new_announcement',
      student: '67219090009',
      ...newAnn
    });

    res.status(201).json({ ok: true, data: newAnn });
  } catch (err) {
    console.error('[API] POST /api/announcements error:', err);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

// Fallback to index.html
app.get('*', (_, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Boot sequence: initialize DB first, then start HTTP listeners
async function startServer() {
  const dbResult = await db.initDb();
  const allPorts = Array.from(new Set([CONFIG.primaryPort, ...CONFIG.extraPorts]));
  for (const port of allPorts) {
    const srv = http.createServer(app);
    srv.on('error', (err) => {
      console.warn(`[HTTP] Port ${port} unavailable (${err.code})`);
    });
    srv.listen(port, '0.0.0.0', () => {
      cloudState.listeningPorts.push(port);
      console.log(`[HTTP] PWA Lopburi Server listening on http://0.0.0.0:${port} (DB mode: ${dbResult.mode})`);
    });
  }
}

startServer().catch((err) => {
  console.error('[BOOT] Fatal error:', err);
  process.exit(1);
});
