const pool = require('../../config/db');

// ==================== 個人資料 ====================

async function getProfile(req, res) {
  try {
    const [rows] = await pool.query(
      'SELECT id, account, name, email, emergencyContact, role FROM users WHERE id = ?',
      [req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: '使用者不存在' });
    return res.json(rows[0]);
  } catch (err) {
    console.error('[getProfile]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function updateProfile(req, res) {
  const { name, email, emergencyContact } = req.body;
  if (!name || !email || !emergencyContact) {
    return res.status(400).json({ message: '請填寫所有欄位' });
  }
  try {
    await pool.query(
      'UPDATE users SET name = ?, email = ?, emergencyContact = ? WHERE id = ?',
      [name, email, emergencyContact, req.user.id]
    );
    return res.json({ message: '更新成功' });
  } catch (err) {
    console.error('[updateProfile]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 寵物 ====================

async function getPets(req, res) {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM pets WHERE userId = ? ORDER BY createdAt DESC',
      [req.user.id]
    );
    return res.json(rows);
  } catch (err) {
    console.error('[getPets]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function createPet(req, res) {
  const { name, breed, weight, healthStatus, isAggressive } = req.body;
  if (!name || !breed || !weight || !healthStatus) {
    return res.status(400).json({ message: '請填寫所有必要欄位' });
  }
  try {
    const [result] = await pool.query(
      'INSERT INTO pets (userId, name, breed, weight, healthStatus, isAggressive) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.id, name, breed, weight, healthStatus, isAggressive ? 1 : 0]
    );
    return res.status(201).json({ id: result.insertId, message: '新增成功' });
  } catch (err) {
    console.error('[createPet]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function updatePet(req, res) {
  const { name, breed, weight, healthStatus, isAggressive } = req.body;
  try {
    const [rows] = await pool.query(
      'SELECT id, aggressiveLocked FROM pets WHERE id = ? AND userId = ?',
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: '找不到此寵物' });

    if (rows[0].aggressiveLocked) {
      await pool.query(
        'UPDATE pets SET name = ?, breed = ?, weight = ?, healthStatus = ? WHERE id = ?',
        [name, breed, weight, healthStatus, req.params.id]
      );
    } else {
      await pool.query(
        'UPDATE pets SET name = ?, breed = ?, weight = ?, healthStatus = ?, isAggressive = ? WHERE id = ?',
        [name, breed, weight, healthStatus, isAggressive ? 1 : 0, req.params.id]
      );
    }
    return res.json({ message: '更新成功' });
  } catch (err) {
    console.error('[updatePet]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function deletePet(req, res) {
  try {
    const [rows] = await pool.query(
      'SELECT id FROM pets WHERE id = ? AND userId = ?',
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: '找不到此寵物' });

    await pool.query('DELETE FROM pets WHERE id = ?', [req.params.id]);
    return res.json({ message: '刪除成功' });
  } catch (err) {
    console.error('[deletePet]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

// ==================== 疫苗 ====================

async function getVaccines(req, res) {
  try {
    const [pet] = await pool.query(
      'SELECT id FROM pets WHERE id = ? AND userId = ?',
      [req.params.petId, req.user.id]
    );
    if (pet.length === 0) return res.status(404).json({ message: '找不到此寵物' });

    const [rows] = await pool.query(
      'SELECT * FROM vaccines WHERE petId = ? ORDER BY vaccinatedDate DESC',
      [req.params.petId]
    );
    return res.json(rows);
  } catch (err) {
    console.error('[getVaccines]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function createVaccine(req, res) {
  const { name, vaccinatedDate, expiryDate } = req.body;
  if (!name || !vaccinatedDate || !expiryDate) {
    return res.status(400).json({ message: '請填寫所有欄位' });
  }
  try {
    const [pet] = await pool.query(
      'SELECT id FROM pets WHERE id = ? AND userId = ?',
      [req.params.petId, req.user.id]
    );
    if (pet.length === 0) return res.status(404).json({ message: '找不到此寵物' });

    const [result] = await pool.query(
      'INSERT INTO vaccines (petId, name, vaccinatedDate, expiryDate) VALUES (?, ?, ?, ?)',
      [req.params.petId, name, vaccinatedDate, expiryDate]
    );
    return res.status(201).json({ id: result.insertId, message: '新增成功' });
  } catch (err) {
    console.error('[createVaccine]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function updateVaccine(req, res) {
  const { name, vaccinatedDate, expiryDate } = req.body;
  try {
    await pool.query(
      'UPDATE vaccines SET name = ?, vaccinatedDate = ?, expiryDate = ? WHERE id = ?',
      [name, vaccinatedDate, expiryDate, req.params.id]
    );
    return res.json({ message: '更新成功' });
  } catch (err) {
    console.error('[updateVaccine]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function deleteVaccine(req, res) {
  try {
    await pool.query('DELETE FROM vaccines WHERE id = ?', [req.params.id]);
    return res.json({ message: '刪除成功' });
  } catch (err) {
    console.error('[deleteVaccine]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

module.exports = {
  getProfile, updateProfile,
  getPets, createPet, updatePet, deletePet,
  getVaccines, createVaccine, updateVaccine, deleteVaccine
};
