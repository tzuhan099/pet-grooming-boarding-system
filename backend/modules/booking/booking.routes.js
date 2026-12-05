const express = require('express');
const router  = express.Router();
const ctrl    = require('./booking.controller');
const { authMiddleware } = require('../../middleware/auth');

router.use(authMiddleware);

router.get('/reservations',              ctrl.getReservations);
router.post('/accommodation',            ctrl.createAccommodation);
router.post('/grooming',                 ctrl.createGrooming);
router.patch('/reservations/:id/cancel', ctrl.cancelReservation);

router.get('/rooms/available',           ctrl.checkRoomAvailability);
router.get('/grooming/slots',            ctrl.checkGroomingSlots);
router.get('/vaccines/check',            ctrl.checkVaccines);
router.get('/services',                  ctrl.getServices);

module.exports = router;
