const express = require('express');
const router  = express.Router();
const ctrl    = require('./auth.controller');
const { authMiddleware } = require('../../middleware/auth');

router.post('/login',    ctrl.login);
router.post('/register', ctrl.register);
router.post('/logout',   authMiddleware, ctrl.logout);

module.exports = router;
