const express = require('express');
const router  = express.Router();
const { authMiddleware, adminOnly } = require('../../middleware/auth');
const {
  listUsers, createUser, updateUser, deleteUser, getMonitoring,
  listMaintenanceRecords, createMaintenanceRecord, deleteMaintenanceRecord,
  listErrors, resolveError, deleteErrorLog, clearResolvedErrors
} = require('./system.controller');

router.use(authMiddleware, adminOnly);

router.get('/users',        listUsers);
router.post('/users',       createUser);
router.put('/users/:id',    updateUser);
router.delete('/users/:id', deleteUser);

router.get('/monitoring',   getMonitoring);

router.get('/maintenance',       listMaintenanceRecords);
router.post('/maintenance',      createMaintenanceRecord);
router.delete('/maintenance/:id', deleteMaintenanceRecord);

router.get('/errors',                   listErrors);
router.patch('/errors/:id/resolve',     resolveError);
router.delete('/errors/clear-resolved', clearResolvedErrors);
router.delete('/errors/:id',            deleteErrorLog);

module.exports = router;
