const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const pool   = require('../../config/db');

async function login(req, res) {
  const { account, password } = req.body;
  if (!account || !password) {
    return res.status(400).json({ message: '請填寫帳號和密碼' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT * FROM users WHERE account = ?', [account]
    );
    if (rows.length === 0) {
      return res.status(401).json({ message: '帳號密碼錯誤或未加入會員' });
    }

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ message: '帳號密碼錯誤或未加入會員' });
    }

    const token = jwt.sign(
      { id: user.id, account: user.account, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    return res.json({
      token,
      user: {
        id:               user.id,
        account:          user.account,
        name:             user.name,
        email:            user.email,
        emergencyContact: user.emergencyContact,
        role:             user.role
      }
    });
  } catch (err) {
    console.error('[login]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function register(req, res) {
  const { account, name, password, email, emergencyContact } = req.body;

  if (!account || !name || !password || !email || !emergencyContact) {
    return res.status(400).json({ message: '請填寫所有欄位' });
  }
  if (password.length < 8) {
    return res.status(400).json({ message: '密碼至少需要 8 位' });
  }

  try {
    const [existing] = await pool.query(
      'SELECT id FROM users WHERE account = ? OR email = ?', [account, email]
    );
    if (existing.length > 0) {
      return res.status(409).json({ message: '帳號或 Email 已存在' });
    }

    const hashed = await bcrypt.hash(password, 10);
    await pool.query(
      'INSERT INTO users (account, name, password, email, emergencyContact) VALUES (?, ?, ?, ?, ?)',
      [account, name, hashed, email, emergencyContact]
    );

    return res.status(201).json({ message: '註冊成功，請登入' });
  } catch (err) {
    console.error('[register]', err);
    return res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
  }
}

async function logout(req, res) {
  // JWT 無狀態，登出只需前端清除 token
  return res.json({ message: '已登出' });
}

module.exports = { login, register, logout };
