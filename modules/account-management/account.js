// ==================== 帳號管理模組 ====================
(function () {

const EDITABLE_FIELDS = ['name', 'email', 'emergencyContact'];
let profileData = null;
let petsList    = [];

function authHeaders() {
  return {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer ' + localStorage.getItem('authToken')
  };
}

// ==================== 錯誤日誌 ====================
function logError(context, err, response) {
  const entry = {
    time:    new Date().toISOString(),
    context: context,
    status:  response ? response.status : 'NETWORK_ERROR',
    message: err.message || String(err),
    stack:   err.stack  || ''
  };
  console.error('[ERROR LOG]', JSON.stringify(entry, null, 2));
}

// ==================== 初始化 ====================
(function initByRole() {
  const user = getCurrentUser ? getCurrentUser() : null;
  const role = user ? user.role : 'owner';
  if (role !== 'owner') {
    // 非飼主角色：隱藏寵物/疫苗相關 UI
    document.querySelectorAll('.owner-only').forEach(el => el.classList.add('hidden'));
  }
})();

loadProfile();
const _user = getCurrentUser ? getCurrentUser() : null;
if (!_user || _user.role === 'owner') {
  loadPets();
}

// ==================== 子導航切換 ====================
function switchPanel(name) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.subnav-item').forEach(i => i.classList.remove('active'));
  document.getElementById('panel-' + name).classList.add('active');
  document.querySelector(`.subnav-item[data-panel="${name}"]`).classList.add('active');
}

// ==================== 個人帳號管理 ====================
async function loadProfile() {
  try {
    const res = await fetch(`${API_BASE}/api/account/profile`, { headers: authHeaders() });
    if (!res.ok) {
      const err = new Error('HTTP ' + res.status);
      err.status = res.status;
      logError('loadProfile', err, res);
      throw err;
    }
    profileData = await res.json();
    renderProfile();
  } catch (err) {
    showMsg('profileMsg', '無法載入帳號資料，請重新整理', 'error');
  }
}

function renderProfile() {
  if (!profileData) return;
  document.getElementById('val-account').textContent          = profileData.account          || '—';
  document.getElementById('val-name').textContent             = profileData.name             || '—';
  document.getElementById('val-email').textContent            = profileData.email            || '—';
  document.getElementById('val-emergencyContact').textContent = profileData.emergencyContact || '—';
}

function enterEditMode() {
  EDITABLE_FIELDS.forEach(field => {
    document.getElementById('val-' + field).classList.add('hidden');
    const inp = document.getElementById('inp-' + field);
    inp.value = profileData ? (profileData[field] || '') : '';
    inp.classList.remove('hidden');
  });
  document.getElementById('editBtnWrap').classList.add('hidden');
  document.getElementById('editActions').classList.remove('hidden');
  hideMsg('profileMsg');
}

function cancelEditMode() {
  EDITABLE_FIELDS.forEach(field => {
    document.getElementById('val-' + field).classList.remove('hidden');
    document.getElementById('inp-' + field).classList.add('hidden');
  });
  document.getElementById('editBtnWrap').classList.remove('hidden');
  document.getElementById('editActions').classList.add('hidden');
  hideMsg('profileMsg');
}

async function saveProfile() {
  const name             = document.getElementById('inp-name').value.trim();
  const email            = document.getElementById('inp-email').value.trim();
  const emergencyContact = document.getElementById('inp-emergencyContact').value.trim();

  if (!name || !email || !emergencyContact) {
    showMsg('profileMsg', '資料不完整，請重新輸入', 'error');
    return;
  }
  if (!isValidEmail(email)) {
    showMsg('profileMsg', 'Email 格式不正確', 'error');
    return;
  }

  const saveBtn = document.querySelector('#editActions .btn-save');
  saveBtn.disabled = true; saveBtn.textContent = '儲存中...';

  try {
    const res = await fetch(`${API_BASE}/api/account/profile`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ name, email, emergencyContact })
    });
    const data = await res.json();
    if (res.ok) {
      profileData = { ...profileData, name, email, emergencyContact };
      localStorage.setItem('currentUser', JSON.stringify(profileData));
      renderProfile();
      cancelEditMode();
      showMsg('profileMsg', '帳號資訊已更新', 'success');
    } else {
      const err = new Error(data.message || 'API error');
      logError('saveProfile', err, res);
      showMsg('profileMsg', '系統繁忙或存取錯誤，請稍後再試', 'error');
    }
  } catch (err) {
    logError('saveProfile', err, null);
    showMsg('profileMsg', '系統繁忙或存取錯誤，請稍後再試', 'error');
  } finally {
    saveBtn.disabled = false; saveBtn.textContent = '儲存';
  }
}

// ==================== 寵物資料管理 ====================
async function loadPets() {
  try {
    const res = await fetch(`${API_BASE}/api/account/pets`, { headers: authHeaders() });
    if (!res.ok) {
      const err = new Error('HTTP ' + res.status);
      logError('loadPets', err, res);
      throw err;
    }
    petsList = await res.json();
    renderPets();
    refreshVaccinePetSelect();
    loadAllVaccines();
  } catch (err) {
    document.getElementById('petList').innerHTML = '<p class="empty-hint">無寵物資料</p>';
    const isNetwork = !err.status;
    showMsg('petMsg',
      isNetwork ? '無法連線至伺服器，請確認後端與資料庫是否啟動' : '載入寵物資料失敗（' + err.message + '）',
      'error');
  }
}

function renderPets() {
  const el = document.getElementById('petList');
  if (petsList.length === 0) {
    el.innerHTML = '<p class="empty-hint">無寵物資料</p>';
    return;
  }
  el.innerHTML = petsList.map(p => `
    <div class="pet-card">
      <div class="pet-card-badge">${p.name.charAt(0)}</div>
      <div class="pet-card-name">${p.name}</div>
      <div class="pet-card-body">
        <div class="pet-card-row"><span class="pck-label">品種</span><span>${p.breed}</span></div>
        <div class="pet-card-row"><span class="pck-label">體重</span><span>${p.weight} kg</span></div>
        <div class="pet-card-row"><span class="pck-label">健康狀況</span><span>${p.healthStatus}</span></div>
        <div class="pet-card-row"><span class="pck-label">具攻擊性</span>
          <span class="${p.isAggressive ? 'tag-danger' : 'tag-safe'}">${p.isAggressive ? '是' : '否'}</span>
        </div>
      </div>
      <div class="pet-card-actions">
        <button class="btn-card btn-edit" onclick="editPet(${p.id})">修改</button>
        <button class="btn-card btn-delete" onclick="deletePet(${p.id}, '${p.name.replace(/'/g, "\\'")}')">刪除</button>
      </div>
    </div>
  `).join('');
}

function showPetForm(pet) {
  const isEdit = !!pet;
  document.getElementById('petFormTitle').textContent  = isEdit ? '修改寵物資料' : '新增寵物';
  document.getElementById('editPetId').value           = isEdit ? pet.id : '';
  document.getElementById('petName').value             = isEdit ? pet.name : '';
  document.getElementById('petBreed').value            = isEdit ? pet.breed : '';
  document.getElementById('petWeight').value           = isEdit ? pet.weight : '';
  document.getElementById('petHealth').value           = isEdit ? pet.healthStatus : '';
  document.getElementById('petAggressive').checked     = isEdit ? !!pet.isAggressive : false;
  document.getElementById('petFormWrap').classList.remove('hidden');
  document.getElementById('petName').focus();
  hideMsg('petMsg');
}

function hidePetForm() {
  document.getElementById('petFormWrap').classList.add('hidden');
}

function editPet(id) {
  const pet = petsList.find(p => p.id === id);
  if (pet) showPetForm(pet);
}

async function submitPetForm() {
  const id           = document.getElementById('editPetId').value;
  const name         = document.getElementById('petName').value.trim();
  const breed        = document.getElementById('petBreed').value.trim();
  const weight       = document.getElementById('petWeight').value.trim();
  const healthStatus = document.getElementById('petHealth').value.trim();
  const isAggressive = document.getElementById('petAggressive').checked;

  if (!name || !breed || !weight || !healthStatus) {
    showMsg('petMsg', '資料不完整，請重新輸入', 'error');
    return;
  }
  if (isNaN(weight) || parseFloat(weight) <= 0) {
    showMsg('petMsg', '體重請填入有效數值', 'error');
    return;
  }

  const body   = { name, breed, weight: parseFloat(weight), healthStatus, isAggressive };
  const isEdit = !!id;
  const url    = isEdit ? `${API_BASE}/api/account/pets/${id}` : `${API_BASE}/api/account/pets`;
  const method = isEdit ? 'PUT' : 'POST';

  const saveBtn = document.querySelector('#petFormWrap .btn-save');
  saveBtn.disabled = true; saveBtn.textContent = '儲存中...';

  try {
    const res  = await fetch(url, { method, headers: authHeaders(), body: JSON.stringify(body) });
    const data = await res.json();
    if (res.ok) {
      hidePetForm();
      await loadPets();
      showMsg('petMsg', isEdit ? '寵物資料已更新' : '寵物已新增', 'success');
    } else {
      const err = new Error(data.message || 'API error');
      logError('submitPetForm', err, res);
      showMsg('petMsg', '系統繁忙或存取錯誤，請稍後再試', 'error');
    }
  } catch (err) {
    logError('submitPetForm', err, null);
    showMsg('petMsg', '系統繁忙或存取錯誤，請稍後再試', 'error');
  } finally {
    saveBtn.disabled = false; saveBtn.textContent = '儲存';
  }
}

async function deletePet(id, name) {
  if (!confirm(`確定要刪除「${name}」？相關疫苗紀錄也會一併刪除。`)) return;
  try {
    const res = await fetch(`${API_BASE}/api/account/pets/${id}`, {
      method: 'DELETE', headers: authHeaders()
    });
    if (res.ok) {
      await loadPets();
      showMsg('petMsg', '寵物已刪除', 'success');
    } else {
      const data = await res.json();
      const err  = new Error(data.message || 'API error');
      logError('deletePet', err, res);
      showMsg('petMsg', '系統繁忙或存取錯誤，請稍後再試', 'error');
    }
  } catch (err) {
    logError('deletePet', err, null);
    showMsg('petMsg', '系統繁忙或存取錯誤，請稍後再試', 'error');
  }
}

// ==================== 疫苗記錄管理 ====================
async function loadAllVaccines() {
  const el = document.getElementById('vaccineList');
  if (petsList.length === 0) {
    el.innerHTML = '<p class="empty-hint">請先新增寵物後再管理疫苗</p>';
    return;
  }
  try {
    const all = [];
    for (const pet of petsList) {
      const res = await fetch(`${API_BASE}/api/account/pets/${pet.id}/vaccines`, { headers: authHeaders() });
      if (res.ok) {
        const vaccines = await res.json();
        vaccines.forEach(v => { v._petName = pet.name; v.petId = pet.id; });
        all.push(...vaccines);
      }
    }
    renderVaccines(all);
  } catch (err) {
    logError('loadAllVaccines', err, null);
    showMsg('vaccineMsg', '載入疫苗紀錄失敗', 'error');
  }
}

function renderVaccines(list) {
  const el = document.getElementById('vaccineList');
  if (list.length === 0) {
    el.innerHTML = '<p class="empty-hint">尚無疫苗紀錄</p>';
    return;
  }
  el.innerHTML = list.map(v => `
    <div class="vaccine-card">
      <div class="vc-name">💉 ${v.name}</div>
      <div class="vc-grid">
        <div class="vc-cell">
          <span class="vc-label">寵物</span>
          <span class="vc-val">${v._petName}</span>
        </div>
        <div class="vc-cell">
          <span class="vc-label">接種日期</span>
          <span class="vc-val">${(v.vaccinatedDate || '').split('T')[0]}</span>
        </div>
        <div class="vc-cell">
          <span class="vc-label">有效期限</span>
          <span class="vc-val">${(v.expiryDate || '').split('T')[0]}</span>
        </div>
      </div>
      <div class="vc-actions">
        <button class="btn-card btn-edit" onclick="editVaccine(${v.id}, ${v.petId})">修改</button>
        <button class="btn-card btn-delete" onclick="deleteVaccine(${v.id}, ${v.petId})">刪除</button>
      </div>
    </div>
  `).join('');
}

function refreshVaccinePetSelect() {
  const sel = document.getElementById('vaccinePetId');
  if (!sel) return;
  sel.innerHTML = '<option value="">請選擇寵物</option>' +
    petsList.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
}

function showVaccineForm(vaccine, petId) {
  const isEdit = !!vaccine;
  document.getElementById('vaccineFormTitle').textContent = isEdit ? '修改疫苗記錄' : '新增疫苗記錄';
  document.getElementById('editVaccineId').value          = isEdit ? vaccine.id : '';
  document.getElementById('vaccinePetId').value           = isEdit ? petId : '';
  document.getElementById('vaccineName').value            = isEdit ? vaccine.name : '';
  document.getElementById('vaccineDate').value            = isEdit ? ((vaccine.vaccinatedDate || '').split('T')[0]) : '';
  document.getElementById('vaccineExpiry').value          = isEdit ? ((vaccine.expiryDate || '').split('T')[0]) : '';
  document.getElementById('vaccineFormWrap').classList.remove('hidden');
  document.getElementById('vaccineName').focus();
  hideMsg('vaccineMsg');
}

function hideVaccineForm() {
  document.getElementById('vaccineFormWrap').classList.add('hidden');
}

async function editVaccine(vaccineId, petId) {
  try {
    const res  = await fetch(`${API_BASE}/api/account/pets/${petId}/vaccines`, { headers: authHeaders() });
    const list = await res.json();
    const v    = list.find(x => x.id === vaccineId);
    if (v) showVaccineForm({ ...v, petId }, petId);
  } catch (err) {
    logError('editVaccine', err, null);
  }
}

async function submitVaccineForm() {
  const id             = document.getElementById('editVaccineId').value;
  const petId          = document.getElementById('vaccinePetId').value;
  const name           = document.getElementById('vaccineName').value.trim();
  const vaccinatedDate = document.getElementById('vaccineDate').value;
  const expiryDate     = document.getElementById('vaccineExpiry').value;

  if (!petId || !name || !vaccinatedDate || !expiryDate) {
    showMsg('vaccineMsg', '資料不完整，請重新輸入', 'error');
    return;
  }

  const body   = { name, vaccinatedDate, expiryDate };
  const isEdit = !!id;
  const url    = isEdit ? `${API_BASE}/api/account/vaccines/${id}` : `${API_BASE}/api/account/pets/${petId}/vaccines`;
  const method = isEdit ? 'PUT' : 'POST';

  const saveBtn = document.querySelector('#vaccineFormWrap .btn-save');
  saveBtn.disabled = true; saveBtn.textContent = '儲存中...';

  try {
    const res  = await fetch(url, { method, headers: authHeaders(), body: JSON.stringify(body) });
    const data = await res.json();
    if (res.ok) {
      hideVaccineForm();
      await loadAllVaccines();
      showMsg('vaccineMsg', isEdit ? '疫苗記錄已更新' : '疫苗記錄已新增', 'success');
    } else {
      const err = new Error(data.message || 'API error');
      logError('submitVaccineForm', err, res);
      showMsg('vaccineMsg', '系統繁忙或存取錯誤，請稍後再試', 'error');
    }
  } catch (err) {
    logError('submitVaccineForm', err, null);
    showMsg('vaccineMsg', '系統繁忙或存取錯誤，請稍後再試', 'error');
  } finally {
    saveBtn.disabled = false; saveBtn.textContent = '儲存';
  }
}

async function deleteVaccine(vaccineId, petId) {
  if (!confirm('確定要刪除此疫苗紀錄？')) return;
  try {
    const res = await fetch(`${API_BASE}/api/account/vaccines/${vaccineId}`, {
      method: 'DELETE', headers: authHeaders()
    });
    if (res.ok) {
      await loadAllVaccines();
      showMsg('vaccineMsg', '疫苗紀錄已刪除', 'success');
    } else {
      const data = await res.json();
      const err  = new Error(data.message || 'API error');
      logError('deleteVaccine', err, res);
      showMsg('vaccineMsg', '系統繁忙或存取錯誤，請稍後再試', 'error');
    }
  } catch (err) {
    logError('deleteVaccine', err, null);
    showMsg('vaccineMsg', '系統繁忙或存取錯誤，請稍後再試', 'error');
  }
}

// ==================== 訊息提示 ====================
function showMsg(elId, text, type) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent = text;
  el.className   = 'section-msg ' + type;
  el.classList.remove('hidden');
}

function hideMsg(elId) {
  const el = document.getElementById(elId);
  if (el) el.classList.add('hidden');
}

// 暴露 onclick 需要的函式
window.switchPanel       = switchPanel;
window.enterEditMode     = enterEditMode;
window.cancelEditMode    = cancelEditMode;
window.saveProfile       = saveProfile;
window.showPetForm       = showPetForm;
window.hidePetForm       = hidePetForm;
window.editPet           = editPet;
window.deletePet         = deletePet;
window.submitPetForm     = submitPetForm;
window.showVaccineForm   = showVaccineForm;
window.hideVaccineForm   = hideVaccineForm;
window.editVaccine       = editVaccine;
window.deleteVaccine     = deleteVaccine;
window.submitVaccineForm = submitVaccineForm;

})();
