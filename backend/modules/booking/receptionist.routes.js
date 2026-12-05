const express    = require('express');
const router     = express.Router();
const { authMiddleware, receptionistOnly } = require('../../middleware/auth');
const ctrl       = require('./receptionist.controller');

router.use(authMiddleware, receptionistOnly);

router.get ('/reservations/pending',        ctrl.getPendingReservations);
router.get ('/reservations/list',           ctrl.getServiceList);
router.put ('/reservations/:id/review',     ctrl.reviewReservation);
router.put ('/reservations/:id/notes',      ctrl.updateNotes);
router.put ('/reservations/:id/checkin',    ctrl.checkIn);
router.put ('/reservations/:id/complete',   ctrl.completeService);
router.put ('/reservations/:id/cancel',     ctrl.cancelReservation);
router.put ('/pets/:petId/aggression',      ctrl.updatePetAggression);

module.exports = router;
