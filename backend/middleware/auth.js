const jwt = require('jsonwebtoken');

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: '未授權，請先登入' });
  }

  const token = header.slice(7);
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ message: 'Token 無效或已過期，請重新登入' });
  }
}

function adminOnly(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ message: '需要管理員權限' });
  }
  next();
}

function receptionistOnly(req, res, next) {
  if (!['receptionist', 'admin'].includes(req.user?.role)) {
    return res.status(403).json({ message: '需要櫃台或管理員權限' });
  }
  next();
}

function staffOnly(req, res, next) {
  if (!['groomer', 'staff', 'admin'].includes(req.user?.role)) {
    return res.status(403).json({ message: '需要服務人員或管理員權限' });
  }
  next();
}

module.exports = { authMiddleware, adminOnly, receptionistOnly, staffOnly };
