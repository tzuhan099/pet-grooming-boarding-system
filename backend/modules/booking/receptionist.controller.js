const pool = require('../../config/db');

// ==================== 取得待審核預約 ====================

async function getPendingReservations(req, res) {
  try {
    const [rows] = await pool.query(`
      SELECT r.id, r.type, r.status, r.notes, r.receptionistNotes, r.createdAt, r.updatedAt,
             u.name AS ownerName, u.account AS ownerAccount, u.emergencyContact
      FROM reservations r
      JOIN users u ON r.userId = u.id
      WHERE r.status = 'pending'
      ORDER BY r.createdAt ASC
    `);

    for (const row of rows) {
      row.pets = await getReservationPets(row.id);
      row.detail = await getReservationDetail(row);
    }

    return res.json(rows);
  } catch (err) {
    console.error('[getPendingReservations]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 取得服務清單 (approved + in_service，可指定 status) ====================

async function getServiceList(req, res) {
  const { date, status } = req.query;

  // 決定要篩選的狀態
  let statusClause;
  let statusParams = [];
  if (!status || status === 'active') {
    statusClause = `r.status IN ('approved', 'in_service')`;
  } else if (status === 'all') {
    statusClause = `r.status IN ('approved', 'in_service', 'completed')`;
  } else {
    // 單一狀態，例如 'approved'、'in_service'、'completed'
    statusClause = `r.status = ?`;
    statusParams.push(status);
  }

  try {
    let sql = `
      SELECT DISTINCT r.id, r.type, r.status, r.notes, r.receptionistNotes, r.createdAt, r.updatedAt,
             u.name AS ownerName, u.account AS ownerAccount, u.emergencyContact
      FROM reservations r
      JOIN users u ON r.userId = u.id
      LEFT JOIN accommodation_bookings ab ON r.type = 'accommodation' AND ab.reservationId = r.id
      LEFT JOIN grooming_bookings gb ON r.type = 'grooming' AND gb.reservationId = r.id
      WHERE ${statusClause}
    `;
    const params = [...statusParams];

    if (date) {
      sql += ` AND (
        (r.type = 'accommodation' AND ab.checkIn <= ? AND ab.checkOut > ?)
        OR (r.type = 'grooming' AND gb.bookingDate = ?)
      )`;
      params.push(date, date, date);
    }

    sql += ' ORDER BY r.updatedAt DESC';
    const [rows] = await pool.query(sql, params);

    for (const row of rows) {
      row.pets = await getReservationPets(row.id);
      row.detail = await getReservationDetail(row);
    }

    return res.json(rows);
  } catch (err) {
    console.error('[getServiceList]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 審核預約 ====================

async function reviewReservation(req, res) {
  const { status, receptionistNotes } = req.body;
  const id = req.params.id;

  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ message: '無效的審核狀態' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT id, status, userId FROM reservations WHERE id = ?', [id]
    );
    if (!rows.length) return res.status(404).json({ message: '找不到此預約' });
    if (rows[0].status !== 'pending') {
      return res.status(400).json({ message: '此預約已不在待審核狀態' });
    }

    await pool.query(
      'UPDATE reservations SET status = ?, receptionistNotes = ? WHERE id = ?',
      [status, receptionistNotes || null, id]
    );

    const title = status === 'approved' ? '預約已通過審核' : '預約審核未通過';
    const msg   = status === 'approved'
      ? `您的預約 #${id} 已通過審核，請準時到來。${receptionistNotes ? '\n備註：' + receptionistNotes : ''}`
      : `您的預約 #${id} 未通過審核。${receptionistNotes ? '\n原因：' + receptionistNotes : ''}`;

    await pool.query(
      'INSERT INTO notifications (userId, title, message) VALUES (?, ?, ?)',
      [rows[0].userId, title, msg]
    );

    return res.json({ message: '審核完成' });
  } catch (err) {
    console.error('[reviewReservation]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 更新備註 ====================

async function updateNotes(req, res) {
  const { receptionistNotes } = req.body;
  const id = req.params.id;

  try {
    const [rows] = await pool.query('SELECT id FROM reservations WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ message: '找不到此預約' });

    await pool.query(
      'UPDATE reservations SET receptionistNotes = ? WHERE id = ?',
      [receptionistNotes || null, id]
    );

    return res.json({ message: '備註已更新' });
  } catch (err) {
    console.error('[updateNotes]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 設定寵物攻擊性 (櫃台專用，可鎖定) ====================

async function updatePetAggression(req, res) {
  const { isAggressive } = req.body;
  const petId = req.params.petId;

  try {
    const [rows] = await pool.query('SELECT id FROM pets WHERE id = ?', [petId]);
    if (!rows.length) return res.status(404).json({ message: '找不到此寵物' });

    if (isAggressive) {
      await pool.query(
        'UPDATE pets SET isAggressive = 1, aggressiveLocked = 1 WHERE id = ?', [petId]
      );
    } else {
      await pool.query(
        'UPDATE pets SET isAggressive = 0, aggressiveLocked = 0 WHERE id = ?', [petId]
      );
    }

    return res.json({ message: '攻擊性狀態已更新' });
  } catch (err) {
    console.error('[updatePetAggression]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 報到 (approved → in_service) ====================

async function checkIn(req, res) {
  const id = req.params.id;

  try {
    const [rows] = await pool.query(
      'SELECT id, status, userId FROM reservations WHERE id = ?', [id]
    );
    if (!rows.length) return res.status(404).json({ message: '找不到此預約' });
    if (rows[0].status !== 'approved') {
      return res.status(400).json({ message: '此預約尚未通過審核，無法報到' });
    }

    await pool.query(
      'UPDATE reservations SET status = "in_service" WHERE id = ?', [id]
    );

    await pool.query(
      'INSERT INTO notifications (userId, title, message) VALUES (?, ?, ?)',
      [rows[0].userId, '寵物已完成報到', `您的預約 #${id} 已完成報到，服務開始。`]
    );

    return res.json({ message: '報到完成，服務中' });
  } catch (err) {
    console.error('[checkIn]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 完成服務 (in_service → completed) ====================

async function completeService(req, res) {
  const id = req.params.id;

  try {
    const [rows] = await pool.query(
      'SELECT id, status, userId FROM reservations WHERE id = ?', [id]
    );
    if (!rows.length) return res.status(404).json({ message: '找不到此預約' });
    if (rows[0].status !== 'in_service') {
      return res.status(400).json({ message: '此預約不在服務中狀態' });
    }

    await pool.query(
      'UPDATE reservations SET status = "completed" WHERE id = ?', [id]
    );

    await pool.query(
      'INSERT INTO notifications (userId, title, message) VALUES (?, ?, ?)',
      [rows[0].userId, '服務已完成', `您的預約 #${id} 服務已完成，感謝您的光臨！`]
    );

    return res.json({ message: '服務已完成' });
  } catch (err) {
    console.error('[completeService]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 取消預約 ====================

async function cancelReservation(req, res) {
  const { receptionistNotes } = req.body;
  const id = req.params.id;

  try {
    const [rows] = await pool.query(
      'SELECT id, status, userId FROM reservations WHERE id = ?', [id]
    );
    if (!rows.length) return res.status(404).json({ message: '找不到此預約' });
    if (['completed', 'cancelled'].includes(rows[0].status)) {
      return res.status(400).json({ message: '此預約無法取消' });
    }

    await pool.query(
      'UPDATE reservations SET status = "cancelled", receptionistNotes = COALESCE(?, receptionistNotes) WHERE id = ?',
      [receptionistNotes || null, id]
    );

    await pool.query(
      'INSERT INTO notifications (userId, title, message) VALUES (?, ?, ?)',
      [rows[0].userId, '預約已取消', `您的預約 #${id} 已被取消。${receptionistNotes ? '\n原因：' + receptionistNotes : ''}`]
    );

    return res.json({ message: '預約已取消' });
  } catch (err) {
    console.error('[cancelReservation]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 共用：取得預約寵物 ====================

async function getReservationPets(reservationId) {
  const [pets] = await pool.query(`
    SELECT p.id, p.name, p.breed, p.weight, p.healthStatus, p.isAggressive, p.aggressiveLocked
    FROM reservation_pets rp
    JOIN pets p ON rp.petId = p.id
    WHERE rp.reservationId = ?
    ORDER BY p.name ASC
  `, [reservationId]);
  return pets;
}

// ==================== 共用：取得預約明細 ====================

async function getReservationDetail(row) {
  if (row.type === 'accommodation') {
    const [detail] = await pool.query(
      'SELECT * FROM accommodation_bookings WHERE reservationId = ?', [row.id]
    );
    return detail[0] || null;
  } else {
    const [grooms] = await pool.query(
      'SELECT * FROM grooming_bookings WHERE reservationId = ?', [row.id]
    );
    for (const g of grooms) {
      const [services] = await pool.query(
        'SELECT * FROM grooming_services WHERE groomingBookingId = ?', [g.id]
      );
      g.services = services;
    }
    return grooms;
  }
}

module.exports = {
  getPendingReservations, getServiceList,
  reviewReservation, updateNotes, updatePetAggression,
  checkIn, completeService, cancelReservation
};
