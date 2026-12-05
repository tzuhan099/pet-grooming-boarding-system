const pool = require('../../config/db');
const { sendEmail, logEmail, buildServiceCompleteHtml, buildIncidentHtml } = require('../../services/email.service');

// ==================== 取得負責的預約清單 ====================

async function getAssignments(req, res) {
  const role = req.user.role;
  const type = role === 'groomer' ? 'grooming' : 'accommodation';
  const { date } = req.query; // YYYY-MM-DD，選填

  try {
    let dateClause = '';
    const params = [type];

    if (date) {
      if (type === 'grooming') {
        dateClause = 'AND EXISTS (SELECT 1 FROM grooming_bookings gb2 WHERE gb2.reservationId=r.id AND gb2.bookingDate=?)';
        params.push(date);
      } else {
        dateClause = 'AND EXISTS (SELECT 1 FROM accommodation_bookings ab2 WHERE ab2.reservationId=r.id AND ab2.checkIn<=? AND ab2.checkOut>=?)';
        params.push(date, date);
      }
    }

    const [rows] = await pool.query(`
      SELECT DISTINCT r.id, r.type, r.status, r.notes, r.createdAt,
             u.name AS ownerName, u.emergencyContact
      FROM reservations r
      JOIN users u ON r.userId = u.id
      WHERE r.type = ? AND r.status IN ('approved','in_service')
      ${dateClause}
      ORDER BY r.updatedAt DESC
    `, params);

    for (const row of rows) {
      // 寵物列表
      const [pets] = await pool.query(`
        SELECT p.id, p.name, p.breed, p.weight, p.isAggressive, p.aggressiveLocked
        FROM reservation_pets rp JOIN pets p ON rp.petId=p.id
        WHERE rp.reservationId=?`, [row.id]);
      row.pets = pets;

      // 預約明細
      if (type === 'accommodation') {
        const [d] = await pool.query('SELECT * FROM accommodation_bookings WHERE reservationId=?', [row.id]);
        row.detail = d[0] || null;
      } else {
        const [grooms] = await pool.query('SELECT * FROM grooming_bookings WHERE reservationId=?', [row.id]);
        for (const g of grooms) {
          const [svcs] = await pool.query('SELECT * FROM grooming_services WHERE groomingBookingId=?', [g.id]);
          g.services = svcs;
        }
        row.detail = grooms;
      }

      // 此預約已有的服務紀錄數
      const [cnt] = await pool.query(
        'SELECT COUNT(*) AS cnt FROM service_records WHERE reservationId=?', [row.id]);
      row.recordCount = cnt[0].cnt;
    }

    return res.json(rows);
  } catch (err) {
    console.error('[getAssignments]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 完成訂單 ====================

async function completeReservation(req, res) {
  const { id } = req.params;

  try {
    // 確認訂單存在且為服務中
    const [rows] = await pool.query(
      `SELECT r.id, r.type, r.userId,
              u.name AS ownerName, u.email AS ownerEmail
       FROM reservations r
       JOIN users u ON r.userId = u.id
       WHERE r.id = ? AND r.status = 'in_service'`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ message: '找不到服務中的預約' });

    const reservation = rows[0];

    // 取得服務寵物名稱
    const [pets] = await pool.query(
      'SELECT p.name FROM reservation_pets rp JOIN pets p ON rp.petId = p.id WHERE rp.reservationId = ?',
      [id]
    );
    const petNames = pets.map(p => p.name).join('、') || '您的寵物';

    // 取得員工姓名
    const [staffRow] = await pool.query('SELECT name FROM users WHERE id = ?', [req.user.id]);
    const staffName = staffRow[0]?.name || '員工';

    // 在 receptionistNotes 附加完成標記（不改變訂單狀態，由櫃台決定）
    const readyTag = `[★ 員工通知服務完成 – ${staffName} – ${new Date().toLocaleString('zh-TW')}]`;
    await pool.query(
      `UPDATE reservations
       SET receptionistNotes = CASE
         WHEN receptionistNotes IS NULL OR receptionistNotes = '' THEN ?
         ELSE CONCAT(receptionistNotes, '\n', ?)
       END
       WHERE id = ?`,
      [readyTag, readyTag, id]
    );

    // 通知前台（receptionist + admin）
    const [receptionists] = await pool.query(
      'SELECT id FROM users WHERE role IN ("receptionist","admin")'
    );
    for (const r of receptionists) {
      await pool.query(
        'INSERT INTO notifications (userId, title, message) VALUES (?,?,?)',
        [r.id,
         `訂單 #${id} 服務完成`,
         `${reservation.ownerName} 的寵物（${petNames}）服務已完成，請聯絡飼主前來領回。`]
      );
    }

    // 寄信給飼主
    const subject = '寵物服務完成通知 — Paw-fect 寵物空間';
    const html = buildServiceCompleteHtml({
      ownerName: reservation.ownerName,
      petNames,
      reservationId: id,
      reservationType: reservation.type
    });

    try {
      await sendEmail({ to: reservation.ownerEmail, toName: reservation.ownerName, subject, html });
    } catch (mailErr) {
      console.error('[completeReservation] 寄信失敗:', mailErr.message);
    }

    await logEmail({
      toEmail: reservation.ownerEmail,
      toName: reservation.ownerName,
      subject,
      body: html,
      type: 'service_complete',
      reservationId: id,
      petId: null
    });

    return res.json({ message: '訂單已完成，通知已發送' });
  } catch (err) {
    console.error('[completeReservation]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 建立服務紀錄 ====================

async function createRecord(req, res) {
  const role = req.user.role;
  const {
    reservationId, petId,
    groomingProgress, groomingNotes,
    recordDate, recordTime, diet, activity, healthStatus,
    photoData
  } = req.body;

  if (!reservationId || !petId) {
    return res.status(400).json({ message: '缺少必要欄位' });
  }

  // 角色驗證欄位完整性
  if (role === 'groomer') {
    if (!groomingProgress || !groomingNotes?.trim()) {
      return res.status(400).json({ message: '資料不完整，請重新輸入' });
    }
  } else {
    if (!recordDate || !recordTime || !diet?.trim() || !activity?.trim() || !healthStatus?.trim()) {
      return res.status(400).json({ message: '資料不完整，請重新輸入' });
    }
  }

  const recordType = role === 'groomer' ? 'grooming' : 'accommodation';

  try {
    // 確認預約存在且為負責類型
    const [rows] = await pool.query(
      'SELECT id, userId, status FROM reservations WHERE id=? AND type=? AND status IN ("approved","in_service")',
      [reservationId, recordType]
    );
    if (!rows.length) return res.status(404).json({ message: '找不到此預約或狀態不符' });

    await pool.query(`
      INSERT INTO service_records
        (reservationId, petId, recordedBy, recordType,
         groomingProgress, groomingNotes,
         recordDate, recordTime, diet, activity, healthStatus, photoData)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    `, [
      reservationId, petId, req.user.id, recordType,
      groomingProgress || null, groomingNotes || null,
      recordDate || null, recordTime || null,
      diet || null, activity || null, healthStatus || null,
      photoData || null
    ]);

    // 通知飼主
    const [pet] = await pool.query('SELECT name FROM pets WHERE id=?', [petId]);
    const petName = pet[0]?.name || '您的寵物';
    const title   = role === 'groomer' ? `${petName} 美容進度更新` : `${petName} 照護紀錄更新`;
    const msg     = role === 'groomer'
      ? `美容師已為 ${petName} 更新美容進度，可至萌寵日誌查看。`
      : `工作人員已為 ${petName} 新增照護紀錄，可至萌寵日誌查看。`;

    await pool.query(
      'INSERT INTO notifications (userId, title, message) VALUES (?,?,?)',
      [rows[0].userId, title, msg]
    );

    return res.status(201).json({ message: '紀錄已儲存' });
  } catch (err) {
    console.error('[createRecord]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 建立異常狀況回報 ====================

async function createIncident(req, res) {
  const { reservationId, petId, incidentTime, description, location, handling, handlerName, photoData } = req.body;

  if (!reservationId || !petId || !incidentTime || !description?.trim() ||
      !location?.trim() || !handling?.trim() || !handlerName?.trim()) {
    return res.status(400).json({ message: '資料不完整，請重新輸入' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT r.id, r.userId, u.name AS ownerName, u.email AS ownerEmail FROM reservations r JOIN users u ON r.userId=u.id WHERE r.id=?',
      [reservationId]
    );
    if (!rows.length) return res.status(404).json({ message: '找不到此預約' });

    await pool.query(`
      INSERT INTO incident_reports
        (reservationId, petId, reportedBy, incidentTime, description, location, handling, handlerName, photoData)
      VALUES (?,?,?,?,?,?,?,?,?)
    `, [reservationId, petId, req.user.id, incidentTime, description, location, handling, handlerName, photoData || null]);

    // 通知飼主（app 內通知）
    const [pet] = await pool.query('SELECT name FROM pets WHERE id=?', [petId]);
    const petName = pet[0]?.name || '您的寵物';

    await pool.query(
      'INSERT INTO notifications (userId, title, message) VALUES (?,?,?)',
      [rows[0].userId,
       `⚠️ ${petName} 異常狀況通報`,
       `${petName} 發生異常狀況：${description.substring(0, 50)}...\n請至萌寵日誌查看詳情。`]
    );

    // 寄信給飼主
    const subject = '寵物異常狀況通知 — Paw-fect 寵物空間';
    const html = buildIncidentHtml({
      ownerName: rows[0].ownerName,
      petName,
      incidentTime,
      description,
      location,
      handling,
      handlerName
    });

    try {
      await sendEmail({ to: rows[0].ownerEmail, toName: rows[0].ownerName, subject, html });
    } catch (mailErr) {
      console.error('[createIncident] 寄信失敗:', mailErr.message);
    }

    await logEmail({
      toEmail: rows[0].ownerEmail,
      toName: rows[0].ownerName,
      subject,
      body: html,
      type: 'incident',
      reservationId,
      petId
    });

    return res.status(201).json({ message: '異常回報已儲存' });
  } catch (err) {
    console.error('[createIncident]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 取得服務紀錄 (自己填的) ====================

async function getMyRecords(req, res) {
  try {
    const [records] = await pool.query(`
      SELECT sr.*, p.name AS petName, u.name AS ownerName
      FROM service_records sr
      JOIN pets p ON sr.petId=p.id
      JOIN reservations r ON sr.reservationId=r.id
      JOIN users u ON r.userId=u.id
      WHERE sr.recordedBy=?
      ORDER BY sr.createdAt DESC
      LIMIT 200
    `, [req.user.id]);

    const [incidents] = await pool.query(`
      SELECT ir.*, p.name AS petName, u.name AS ownerName
      FROM incident_reports ir
      JOIN pets p ON ir.petId=p.id
      JOIN reservations r ON ir.reservationId=r.id
      JOIN users u ON r.userId=u.id
      WHERE ir.reportedBy=?
      ORDER BY ir.createdAt DESC
      LIMIT 200
    `, [req.user.id]);

    return res.json({ records, incidents });
  } catch (err) {
    console.error('[getMyRecords]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 取得萌寵日誌 (飼主端) ====================

async function getJournal(req, res) {
  const petId  = req.params.petId;
  const userId = req.user.id;
  const role   = req.user.role;

  try {
    // 飼主只能看自己的寵物
    if (role === 'owner') {
      const [own] = await pool.query('SELECT id FROM pets WHERE id=? AND userId=?', [petId, userId]);
      if (!own.length) return res.status(403).json({ message: '無此寵物的存取權限' });
    }

    const [records] = await pool.query(`
      SELECT sr.id, sr.reservationId, sr.recordType,
             sr.groomingProgress, sr.groomingNotes,
             sr.recordDate, sr.recordTime, sr.diet, sr.activity, sr.healthStatus,
             sr.photoData, sr.createdAt,
             u.name AS recordedByName
      FROM service_records sr
      JOIN users u ON sr.recordedBy=u.id
      WHERE sr.petId=?
      ORDER BY sr.createdAt DESC
    `, [petId]);

    const [incidents] = await pool.query(`
      SELECT ir.id, ir.reservationId,
             ir.incidentTime, ir.description, ir.location, ir.handling, ir.handlerName,
             ir.photoData, ir.createdAt,
             u.name AS reportedByName
      FROM incident_reports ir
      JOIN users u ON ir.reportedBy=u.id
      WHERE ir.petId=?
      ORDER BY ir.createdAt DESC
    `, [petId]);

    return res.json({ records, incidents });
  } catch (err) {
    console.error('[getJournal]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

module.exports = { getAssignments, completeReservation, createRecord, createIncident, getMyRecords, getJournal };
