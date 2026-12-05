const express = require('express');
const router  = express.Router();
const ctrl    = require('./account.controller');
const { authMiddleware } = require('../../middleware/auth');

router.use(authMiddleware);

// 個人資料
router.get('/profile', ctrl.getProfile);
router.put('/profile', ctrl.updateProfile);

// 寵物管理
router.get('/pets',        ctrl.getPets);
router.post('/pets',       ctrl.createPet);
router.put('/pets/:id',    ctrl.updatePet);
router.delete('/pets/:id', ctrl.deletePet);

// 疫苗管理
router.get('/pets/:petId/vaccines',    ctrl.getVaccines);
router.post('/pets/:petId/vaccines',   ctrl.createVaccine);
router.put('/vaccines/:id',            ctrl.updateVaccine);
router.delete('/vaccines/:id',         ctrl.deleteVaccine);

module.exports = router;
