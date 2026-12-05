const bcrypt = require('bcryptjs');
const os     = require('os');
const pool   = require('../../config/db');

const ROLE_LABELS = {
  owner:        '飼主',
  receptionist: '櫃台人員',
  groomer:      '美容師',
  staff:        '工作人員',
  admin:        '管理員'
};

// ==================== 管理員操作日誌 ====================

async function writeAdminLog(adminId, action) {
  try {
    await pool.query(
      'INSERT INTO admin_logs (adminId, action) VALUES (?, ?)',
      [adminId, action]
    );
  } catch (err) {
    console.error('[writeAdminLog]', err);
  }
}

// ==================== 使用者管理 ====================

async function listUsers(req, res) {
  try {
    const [rows] = await pool.query(
      'SELECT id, account, name, role, email, emergencyContact FROM users ORDER BY id ASC'
    );
    return res.json({ success: true, users: rows });
  } catch (err) {
    console.error('[listUsers]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function createUser(req, res) {
  const { account, name, role, email, emergencyContact, password } = req.body;
  if (!account || !name || !role || !email || !emergencyContact || !password) {
    return res.status(400).json({ message: '請填寫所有欄位' });
  }
  if (!ROLE_LABELS[role]) {
    return res.status(400).json({ message: '無效的身分' });
  }
  try {
    const [existing] = await pool.query('SELECT id FROM users WHERE account = ?', [account]);
    if (existing.length > 0) {
      return res.status(409).json({ message: '帳號已存在' });
    }
    const hashed = await bcrypt.hash(password, 10);
    await pool.query(
      'INSERT INTO users (account, name, role, email, emergencyContact, password) VALUES (?, ?, ?, ?, ?, ?)',
      [account, name, role, email, emergencyContact, hashed]
    );
    await writeAdminLog(req.user.id, `新增使用者「${account}」（${ROLE_LABELS[role]}）`);
    return res.status(201).json({ message: '使用者已新增' });
  } catch (err) {
    console.error('[createUser]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function updateUser(req, res) {
  const { id } = req.params;
  const { name, role, email, emergencyContact, password } = req.body;
  if (!name || !role || !email || !emergencyContact) {
    return res.status(400).json({ message: '請填寫所有欄位' });
  }
  if (!ROLE_LABELS[role]) {
    return res.status(400).json({ message: '無效的身分' });
  }
  try {
    const [target] = await pool.query('SELECT account FROM users WHERE id = ?', [id]);
    if (password) {
      const hashed = await bcrypt.hash(password, 10);
      await pool.query(
        'UPDATE users SET name=?, role=?, email=?, emergencyContact=?, password=? WHERE id=?',
        [name, role, email, emergencyContact, hashed, id]
      );
    } else {
      await pool.query(
        'UPDATE users SET name=?, role=?, email=?, emergencyContact=? WHERE id=?',
        [name, role, email, emergencyContact, id]
      );
    }
    const targetAccount = target[0]?.account || `id:${id}`;
    const pwdNote = password ? '（含密碼）' : '';
    await writeAdminLog(req.user.id, `修改使用者「${targetAccount}」資料${pwdNote}`);
    return res.json({ message: '更新成功' });
  } catch (err) {
    console.error('[updateUser]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function deleteUser(req, res) {
  const { id } = req.params;
  if (parseInt(id) === req.user.id) {
    return res.status(400).json({ message: '無法刪除自己的帳號' });
  }
  try {
    const [rows] = await pool.query('SELECT account FROM users WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: '使用者不存在' });
    }
    const targetAccount = rows[0].account;
    await pool.query('DELETE FROM users WHERE id = ?', [id]);
    await writeAdminLog(req.user.id, `刪除使用者「${targetAccount}」`);
    return res.json({ message: '使用者已刪除' });
  } catch (err) {
    console.error('[deleteUser]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 系統監控 ====================

let _lastCpuSample = null;

function sampleCpuPercent() {
  const cpus = os.cpus();
  const current = cpus.map(cpu => {
    const total = Object.values(cpu.times).reduce((a, b) => a + b, 0);
    return { idle: cpu.times.idle, total };
  });

  if (!_lastCpuSample) {
    _lastCpuSample = current;
    return 0;
  }

  let totalDelta = 0;
  let idleDelta  = 0;
  current.forEach((cpu, i) => {
    totalDelta += cpu.total - _lastCpuSample[i].total;
    idleDelta  += cpu.idle  - _lastCpuSample[i].idle;
  });
  _lastCpuSample = current;

  if (totalDelta === 0) return 0;
  return Math.min(100, Math.round((1 - idleDelta / totalDelta) * 100));
}

async function getMonitoring(req, res) {
  try {
    // ── 進程 uptime ──────────────────────────────────────
    const uptimeSec = Math.floor(process.uptime());
    const days  = Math.floor(uptimeSec / 86400);
    const hours = Math.floor((uptimeSec % 86400) / 3600);
    const mins  = Math.floor((uptimeSec % 3600) / 60);

    // ── 記憶體 ───────────────────────────────────────────
    const totalMem   = os.totalmem();
    const freeMem    = os.freemem();
    const usedMem    = totalMem - freeMem;
    const memPercent = Math.round((usedMem / totalMem) * 100);

    // ── CPU ──────────────────────────────────────────────
    const cpuPercent = sampleCpuPercent();

    // ── 資料庫 ping ──────────────────────────────────────
    const dbStart = Date.now();
    let dbOnline  = false;
    try {
      await pool.query('SELECT 1');
      dbOnline = true;
    } catch (_) { /* ignore */ }
    const dbResponseMs = Date.now() - dbStart;

    // ── 業務統計 ─────────────────────────────────────────
    const [[{ userCount }]]    = await pool.query('SELECT COUNT(*) AS userCount FROM users');
    const [[{ petCount }]]     = await pool.query('SELECT COUNT(*) AS petCount FROM pets');
    const [[{ pendingCount }]] = await pool.query(
      "SELECT COUNT(*) AS pendingCount FROM reservations WHERE status = 'pending'"
    );
    const [[{ activeCount }]]  = await pool.query(
      "SELECT COUNT(*) AS activeCount FROM reservations WHERE status IN ('approved','in_service')"
    );
    const [[{ todayCount }]]   = await pool.query(
      'SELECT COUNT(*) AS todayCount FROM reservations WHERE DATE(createdAt) = CURDATE()'
    );

    // ── 活動：新使用者（最近 15 筆）────────────────────
    const [recentUsers] = await pool.query(
      'SELECT name, role, createdAt FROM users ORDER BY createdAt DESC LIMIT 15'
    );

    // ── 活動：異常回報（最近 15 筆）────────────────────
    const [recentIncidents] = await pool.query(`
      SELECT ir.id, u.name AS reporterName, p.name AS petName, ir.createdAt
      FROM incident_reports ir
      JOIN users u ON u.id = ir.reportedBy
      JOIN pets  p ON p.id = ir.petId
      ORDER BY ir.createdAt DESC
      LIMIT 15
    `);

    // ── 活動：管理員操作（最近 20 筆，表不存在時略過）──
    let adminLogs = [];
    try {
      [adminLogs] = await pool.query(`
        SELECT al.action, al.createdAt, u.name AS adminName
        FROM admin_logs al
        JOIN users u ON u.id = al.adminId
        ORDER BY al.createdAt DESC
        LIMIT 20
      `);
    } catch (_) { /* admin_logs 尚未建立時忽略 */ }

    // ── 合併排序，最多 30 筆 ────────────────────────────
    const activities = [
      ...recentUsers.map(u => ({
        icon:      '👤',
        action:    `新使用者「${u.name}」（${ROLE_LABELS[u.role] || u.role}）加入系統`,
        timestamp: u.createdAt,
        tag:       'user'
      })),
      ...recentIncidents.map(i => ({
        icon:      '⚠️',
        action:    `${i.reporterName} 回報寵物「${i.petName}」發生異常狀況`,
        timestamp: i.createdAt,
        tag:       'incident'
      })),
      ...adminLogs.map(l => ({
        icon:      '🔧',
        action:    `${l.adminName}（管理員）${l.action}`,
        timestamp: l.createdAt,
        tag:       'admin'
      }))
    ]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 30);

    return res.json({
      success: true,
      timestamp: new Date(),
      uptime:   { days, hours, mins, totalSec: uptimeSec },
      cpu:      { percent: cpuPercent },
      memory:   {
        percent: memPercent,
        usedMB:  Math.round(usedMem  / 1024 / 1024),
        totalMB: Math.round(totalMem / 1024 / 1024)
      },
      database: { online: dbOnline, responseMs: dbResponseMs },
      stats:    { userCount, petCount, pendingCount, activeCount, todayCount },
      activities
    });
  } catch (err) {
    console.error('[getMonitoring]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 維護管理 ====================

async function listMaintenanceRecords(req, res) {
  try {
    const [rows] = await pool.query(`
      SELECT mr.*, u.name AS performedByName
      FROM maintenance_records mr
      LEFT JOIN users u ON u.id = mr.performedBy
      ORDER BY mr.createdAt DESC
      LIMIT 100
    `);
    return res.json({ success: true, records: rows });
  } catch (err) {
    console.error('[listMaintenanceRecords]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function createMaintenanceRecord(req, res) {
  const { description, taskType, status } = req.body;
  if (!description || !taskType) {
    return res.status(400).json({ message: '請填寫必要欄位' });
  }
  const validStatuses = ['pending', 'in_progress', 'completed', 'failed'];
  const finalStatus = validStatuses.includes(status) ? status : 'completed';
  try {
    const [result] = await pool.query(
      'INSERT INTO maintenance_records (description, taskType, status, performedBy) VALUES (?, ?, ?, ?)',
      [description, taskType, finalStatus, req.user.id]
    );
    await writeAdminLog(req.user.id, `新增維護記錄「${taskType}」（${finalStatus}）`);
    return res.status(201).json({ success: true, id: result.insertId, message: '記錄已新增' });
  } catch (err) {
    console.error('[createMaintenanceRecord]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function deleteMaintenanceRecord(req, res) {
  const { id } = req.params;
  try {
    await pool.query('DELETE FROM maintenance_records WHERE id = ?', [id]);
    await writeAdminLog(req.user.id, `刪除維護記錄 MAINT-${String(id).padStart(6, '0')}`);
    return res.json({ message: '已刪除' });
  } catch (err) {
    console.error('[deleteMaintenanceRecord]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 錯誤日誌 ====================

async function logError(errorCode, message, source = null, level = 'warning') {
  try {
    await pool.query(
      'INSERT INTO error_logs (errorCode, message, source, level) VALUES (?, ?, ?, ?)',
      [errorCode, message, source, level]
    );
  } catch (err) {
    console.error('[logError]', err);
  }
}

async function listErrors(req, res) {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM error_logs ORDER BY time DESC LIMIT 200'
    );
    return res.json({ success: true, errors: rows });
  } catch (err) {
    console.error('[listErrors]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function resolveError(req, res) {
  const { id } = req.params;
  try {
    await pool.query(
      'UPDATE error_logs SET resolved = 1, resolvedBy = ?, resolvedAt = NOW() WHERE id = ?',
      [req.user.id, id]
    );
    await writeAdminLog(req.user.id, `標記錯誤日誌 LOG-${String(id).padStart(6, '0')} 為已解決`);
    return res.json({ message: '已標記為解決' });
  } catch (err) {
    console.error('[resolveError]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function deleteErrorLog(req, res) {
  const { id } = req.params;
  try {
    await pool.query('DELETE FROM error_logs WHERE id = ?', [id]);
    await writeAdminLog(req.user.id, `刪除錯誤日誌 LOG-${String(id).padStart(6, '0')}`);
    return res.json({ message: '已刪除' });
  } catch (err) {
    console.error('[deleteErrorLog]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function clearResolvedErrors(req, res) {
  try {
    const [result] = await pool.query('DELETE FROM error_logs WHERE resolved = 1');
    await writeAdminLog(req.user.id, `清除 ${result.affectedRows} 筆已解決錯誤日誌`);
    return res.json({ success: true, message: `已清除 ${result.affectedRows} 筆記錄` });
  } catch (err) {
    console.error('[clearResolvedErrors]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

module.exports = {
  listUsers, createUser, updateUser, deleteUser, getMonitoring,
  listMaintenanceRecords, createMaintenanceRecord, deleteMaintenanceRecord,
  logError, listErrors, resolveError, deleteErrorLog, clearResolvedErrors
};
