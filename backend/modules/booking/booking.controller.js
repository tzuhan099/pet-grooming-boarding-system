const pool = require('../../config/db');

const ROOM_PRICE = { '小房間': 600, '中房間': 900, '大房間': 1200 };

// ==================== 查詢預約 ====================

async function getReservations(req, res) {
  const { type, status } = req.query;

  try {
    let sql = `
      SELECT
        r.id, r.type, r.status, r.notes, r.receptionistNotes, r.createdAt, r.updatedAt,
        GROUP_CONCAT(DISTINCT p.name ORDER BY p.name SEPARATOR '、') AS petNames
      FROM reservations r
      LEFT JOIN reservation_pets rp ON r.id = rp.reservationId
      LEFT JOIN pets p              ON rp.petId = p.id
      WHERE r.userId = ?
    `;
    const params = [req.user.id];

    if (type)   { sql += ' AND r.type = ?';   params.push(type); }
    if (status) { sql += ' AND r.status = ?'; params.push(status); }
    sql += ' GROUP BY r.id ORDER BY r.createdAt DESC';

    const [rows] = await pool.query(sql, params);

    for (const row of rows) {
      if (row.type === 'accommodation') {
        const [detail] = await pool.query(
          'SELECT * FROM accommodation_bookings WHERE reservationId = ?', [row.id]
        );
        row.detail = detail[0] || null;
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
        row.detail = grooms;
      }
    }

    return res.json(rows);
  } catch (err) {
    console.error('[getReservations]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 查詢可用房間 ====================

async function checkRoomAvailability(req, res) {
  const { checkIn, checkOut, roomType } = req.query;
  if (!checkIn || !checkOut || !roomType) {
    return res.status(400).json({ message: '參數不足' });
  }

  try {
    const [cap] = await pool.query(
      'SELECT capacity FROM room_capacity WHERE roomType = ?', [roomType]
    );
    if (!cap.length) return res.status(400).json({ message: '無效的房型' });

    const [booked] = await pool.query(`
      SELECT COALESCE(SUM(ab.quantity), 0) AS total
      FROM accommodation_bookings ab
      JOIN reservations r ON ab.reservationId = r.id
      WHERE ab.roomType = ?
        AND r.status NOT IN ('cancelled', 'rejected')
        AND ab.checkIn < ? AND ab.checkOut > ?
    `, [roomType, checkOut, checkIn]);

    const bookedCount = Number(booked[0].total) || 0;
    const available   = Math.max(0, cap[0].capacity - bookedCount);

    return res.json({ available, capacity: cap[0].capacity, roomType });
  } catch (err) {
    console.error('[checkRoomAvailability]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 查詢可用美容時段 ====================

async function checkGroomingSlots(req, res) {
  const { date, timeSlot } = req.query;
  if (!date || !timeSlot) return res.status(400).json({ message: '參數不足' });

  const MAX_PER_SLOT = 3;

  try {
    const [booked] = await pool.query(`
      SELECT COUNT(*) AS count
      FROM grooming_bookings gb
      JOIN reservations r ON gb.reservationId = r.id
      WHERE gb.bookingDate = ? AND gb.timeSlot = ?
        AND r.status NOT IN ('cancelled', 'rejected')
    `, [date, timeSlot]);

    const count = Number(booked[0].count);
    return res.json({ available: count < MAX_PER_SLOT, booked: count, max: MAX_PER_SLOT });
  } catch (err) {
    console.error('[checkGroomingSlots]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 疫苗驗證 ====================

async function checkVaccines(req, res) {
  const { petIds, refDate } = req.query;
  if (!petIds || !refDate) return res.status(400).json({ message: '參數不足' });

  const ids = petIds.split(',').map(Number).filter(n => !isNaN(n) && n > 0);
  const expired = [];

  try {
    for (const petId of ids) {
      const [pet] = await pool.query(
        'SELECT name FROM pets WHERE id = ? AND userId = ?',
        [petId, req.user.id]
      );
      if (!pet.length) continue;

      const [valid] = await pool.query(
        'SELECT id FROM vaccines WHERE petId = ? AND expiryDate >= ?',
        [petId, refDate]
      );
      if (!valid.length) expired.push(pet[0].name);
    }

    return res.json({ expired });
  } catch (err) {
    console.error('[checkVaccines]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 美容服務目錄 ====================

async function getServices(req, res) {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM grooming_service_catalog WHERE isActive = 1 ORDER BY category DESC, id ASC'
    );
    return res.json(rows);
  } catch (err) {
    console.error('[getServices]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 住宿預約 ====================

async function createAccommodation(req, res) {
  const { petIds, checkIn, checkOut, roomType, quantity, notes } = req.body;

  if (!petIds?.length || !checkIn || !checkOut || !roomType || !quantity) {
    return res.status(400).json({ message: '請填寫所有必要欄位' });
  }

  const price = ROOM_PRICE[roomType];
  if (!price) return res.status(400).json({ message: '無效的房型' });

  const days = Math.ceil((new Date(checkOut) - new Date(checkIn)) / 86400000);
  if (days <= 0) return res.status(400).json({ message: '退房日期須晚於入住日期' });

  const totalPrice = price * Number(quantity) * days;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [r] = await conn.query(
      'INSERT INTO reservations (userId, type, notes) VALUES (?, "accommodation", ?)',
      [req.user.id, notes || null]
    );
    const reservationId = r.insertId;

    await conn.query(
      'INSERT INTO accommodation_bookings (reservationId, roomType, quantity, checkIn, checkOut, totalPrice) VALUES (?, ?, ?, ?, ?, ?)',
      [reservationId, roomType, quantity, checkIn, checkOut, totalPrice]
    );

    for (const petId of petIds) {
      await conn.query(
        'INSERT INTO reservation_pets (reservationId, petId) VALUES (?, ?)',
        [reservationId, petId]
      );
    }

    await conn.commit();
    return res.status(201).json({ id: reservationId, totalPrice, message: '預約成功，等待審核' });
  } catch (err) {
    await conn.rollback();
    console.error('[createAccommodation]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  } finally {
    conn.release();
  }
}

// ==================== 美容預約 ====================

async function createGrooming(req, res) {
  const { petIds, date, timeSlots, serviceType, packageName, addons, singleServices, notes } = req.body;

  if (!petIds?.length || !date || !timeSlots?.length || !serviceType) {
    return res.status(400).json({ message: '請填寫所有必要欄位' });
  }
  if (serviceType === 'package' && !packageName) {
    return res.status(400).json({ message: '請選擇套餐' });
  }
  if (serviceType === 'addon' && !singleServices?.length) {
    return res.status(400).json({ message: '請選擇至少一項服務' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [r] = await conn.query(
      'INSERT INTO reservations (userId, type, notes) VALUES (?, "grooming", ?)',
      [req.user.id, notes || null]
    );
    const reservationId = r.insertId;

    for (const petId of petIds) {
      await conn.query(
        'INSERT INTO reservation_pets (reservationId, petId) VALUES (?, ?)',
        [reservationId, petId]
      );
    }

    for (const slot of timeSlots) {
      const [g] = await conn.query(
        'INSERT INTO grooming_bookings (reservationId, bookingDate, timeSlot, serviceType) VALUES (?, ?, ?, ?)',
        [reservationId, date, slot, serviceType]
      );
      const groomingBookingId = g.insertId;

      if (serviceType === 'package') {
        await conn.query(
          'INSERT INTO grooming_services (groomingBookingId, serviceName, serviceCategory) VALUES (?, ?, "package")',
          [groomingBookingId, packageName]
        );
        for (const addon of (addons || [])) {
          await conn.query(
            'INSERT INTO grooming_services (groomingBookingId, serviceName, serviceCategory) VALUES (?, ?, "addon")',
            [groomingBookingId, addon]
          );
        }
      } else {
        for (const svc of singleServices) {
          await conn.query(
            'INSERT INTO grooming_services (groomingBookingId, serviceName, serviceCategory) VALUES (?, ?, "addon")',
            [groomingBookingId, svc]
          );
        }
      }
    }

    await conn.commit();
    return res.status(201).json({ id: reservationId, message: '預約成功，等待審核' });
  } catch (err) {
    await conn.rollback();
    console.error('[createGrooming]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  } finally {
    conn.release();
  }
}

// ==================== 取消預約 ====================

async function cancelReservation(req, res) {
  try {
    const [rows] = await pool.query(
      'SELECT id, status FROM reservations WHERE id = ? AND userId = ?',
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: '找不到此預約' });

    if (['completed', 'cancelled'].includes(rows[0].status)) {
      return res.status(400).json({ message: '此預約狀態無法取消' });
    }

    await pool.query(
      'UPDATE reservations SET status = "cancelled" WHERE id = ?',
      [req.params.id]
    );
    return res.json({ message: '已取消預約' });
  } catch (err) {
    console.error('[cancelReservation]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

module.exports = {
  getReservations, createAccommodation, createGrooming, cancelReservation,
  checkRoomAvailability, checkGroomingSlots, checkVaccines, getServices
};
