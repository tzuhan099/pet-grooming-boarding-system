require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');

const app = express();

const allowedOrigins = [
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : [])
];
app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));

// 提供前端靜態檔案（ngrok 單 tunnel 模式）
app.use(express.static(path.join(__dirname, '../modules')));

// 路由
app.use('/api/auth',         require('./modules/auth/auth.routes'));
app.use('/api/account',      require('./modules/account/account.routes'));
app.use('/api/booking',      require('./modules/booking/booking.routes'));
app.use('/api/receptionist', require('./modules/booking/receptionist.routes'));
app.use('/api/service',      require('./modules/service/service.routes'));
app.use('/api/notification',  require('./modules/notification/notification.routes'));
app.use('/api/system',        require('./modules/system/system.routes'));

// 健康檢查
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// 404
app.use((req, res) => res.status(404).json({ message: '路由不存在' }));

// 全域錯誤處理
app.use(async (err, req, res, next) => {
  console.error(err);
  try {
    const { logError } = require('./modules/system/system.controller');
    await logError(
      err.code || 'INTERNAL_ERROR',
      err.message || '伺服器內部錯誤',
      `${req.method} ${req.path}`,
      'error'
    );
  } catch (_) { /* ignore logging failure */ }
  res.status(500).json({ message: '系統繁忙或存取錯誤，請稍後再試' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Paw-fect backend running on http://localhost:${PORT}`);
});
