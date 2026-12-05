const express = require('express');
const router  = express.Router();
const { authMiddleware } = require('../../middleware/auth');
const ctrl = require('./notification.controller');

router.use(authMiddleware);

function nonOwnerOnly(req, res, next) {
  if (req.user?.role === 'owner') {
    return res.status(403).json({ message: '無存取權限' });
  }
  next();
}

router.get('/email-logs',     nonOwnerOnly, ctrl.getEmailLogs);
router.get('/email-logs/:id', nonOwnerOnly, ctrl.getEmailBody);

module.exports = router;
