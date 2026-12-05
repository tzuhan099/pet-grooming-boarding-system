const express  = require('express');
const router   = express.Router();
const { authMiddleware, staffOnly } = require('../../middleware/auth');
const ctrl     = require('./service.controller');

router.use(authMiddleware);

// 服務人員專用（美容師/工作人員/管理員）
router.get ('/assignments',              staffOnly, ctrl.getAssignments);
router.put ('/assignments/:id/complete', staffOnly, ctrl.completeReservation);
router.get ('/records',                  staffOnly, ctrl.getMyRecords);
router.post('/records',                  staffOnly, ctrl.createRecord);
router.post('/incidents',                staffOnly, ctrl.createIncident);

// 萌寵日誌（飼主及服務人員均可）
router.get('/journal/:petId', ctrl.getJournal);

module.exports = router;
