const pool = require('../../config/db');

// 取得已發送的 email 紀錄（所有非飼主角色可查看）
async function getEmailLogs(req, res) {
  const { page = 1, limit = 20, type } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  try {
    let where = '';
    const params = [];
    if (type && ['service_complete', 'incident'].includes(type)) {
      where = 'WHERE type = ?';
      params.push(type);
    }

    const [rows] = await pool.query(
      `SELECT id, toEmail, toName, subject, type, reservationId, petId, sentAt
       FROM email_logs
       ${where}
       ORDER BY sentAt DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM email_logs ${where}`,
      params
    );

    return res.json({ logs: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    console.error('[getEmailLogs]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// 取得單封 email 內文
async function getEmailBody(req, res) {
  try {
    const [[row]] = await pool.query(
      'SELECT id, toEmail, toName, subject, body, type, reservationId, petId, sentAt FROM email_logs WHERE id=?',
      [req.params.id]
    );
    if (!row) return res.status(404).json({ message: '找不到此紀錄' });
    return res.json(row);
  } catch (err) {
    console.error('[getEmailBody]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

module.exports = { getEmailLogs, getEmailBody };
