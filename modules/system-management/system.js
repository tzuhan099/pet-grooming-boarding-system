// ==================== 系統管理模組 ====================

// ==================== 使用者管理狀態 ====================
let allUsers     = [];
let filteredUsers = [];
let currentPage  = 1;
const PAGE_SIZE  = 20;

const ROLE_LABELS = {
  owner:        '飼主',
  receptionist: '櫃台人員',
  groomer:      '美容師',
  staff:        '工作人員',
  admin:        '管理員'
};

// ==================== 初始化 ====================
(function init() {
  loadUsers();
  setupTabListeners();
})();

// ==================== 標籤頁切換 ====================
function setupTabListeners() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
    });
  });
}

function switchSystemTab(tabName) {
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  const target = document.getElementById(tabName);
  if (target) target.classList.add('active');

  if (tabName === 'monitoring') {
    startMonitoringCycle();
  } else {
    stopMonitoringCycle();
  }

  if (tabName === 'error-handling') {
    loadErrors();
  }

  if (tabName === 'maintenance') {
    loadMaintenanceRecords();
  }
}

// ==================== 使用者載入 ====================
async function loadUsers() {
  const token = localStorage.getItem('authToken');
  try {
    const res  = await fetch(`${API_BASE}/api/system/users`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const data = await res.json();
    if (data.success) {
      allUsers      = data.users;
      filteredUsers = [...allUsers];
      currentPage   = 1;
      renderUserTable();
      renderPagination();
    } else {
      showError(data.message || '載入使用者失敗');
    }
  } catch (err) {
    console.error('[loadUsers]', err);
    showError('載入使用者失敗');
  }
}

// ==================== 搜尋過濾 ====================
function filterUsers() {
  const q    = document.getElementById('userSearch').value.trim().toLowerCase();
  const role = document.getElementById('roleFilter').value;
  filteredUsers = allUsers.filter(u => {
    const matchText = !q ||
      u.account.toLowerCase().includes(q) ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q);
    const matchRole = !role || u.role === role;
    return matchText && matchRole;
  });
  currentPage = 1;
  renderUserTable();
  renderPagination();
}

// ==================== 渲染表格 ====================
function renderUserTable() {
  const tbody    = document.getElementById('userTableBody');
  const start    = (currentPage - 1) * PAGE_SIZE;
  const pageData = filteredUsers.slice(start, start + PAGE_SIZE);

  if (pageData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="um-empty">查無資料</td></tr>';
    return;
  }

  tbody.innerHTML = pageData.map(u => `
    <tr id="row-${u.id}">
      <td class="um-td-account">${esc(u.account)}</td>
      <td>${esc(u.name)}</td>
      <td><span class="role-badge role-${u.role}">${ROLE_LABELS[u.role] || u.role}</span></td>
      <td>${esc(u.email)}</td>
      <td>${esc(u.emergencyContact || '-')}</td>
      <td class="um-actions">
        <button class="btn-row-edit"   onclick="startEditUser(${u.id})">修改</button>
        <button class="btn-row-delete" onclick="deleteUser(${u.id})">刪除</button>
      </td>
    </tr>
  `).join('');
}

// ==================== 分頁 ====================
function renderPagination() {
  const total      = filteredUsers.length;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const pag        = document.getElementById('umPagination');

  if (totalPages <= 1) { pag.innerHTML = ''; return; }

  let html = `<span class="um-page-info">共 ${total} 筆・第 ${currentPage} / ${totalPages} 頁</span>`;
  html += pageBtn('‹', currentPage - 1, currentPage === 1);

  for (let i = 1; i <= totalPages; i++) {
    if (i === currentPage) {
      html += `<button class="um-page-btn active" disabled>${i}</button>`;
    } else if (i === 1 || i === totalPages || Math.abs(i - currentPage) <= 2) {
      html += pageBtn(i, i, false);
    } else if (Math.abs(i - currentPage) === 3) {
      html += `<span class="um-page-ellipsis">…</span>`;
    }
  }

  html += pageBtn('›', currentPage + 1, currentPage === totalPages);
  pag.innerHTML = html;
}

function pageBtn(label, page, disabled) {
  return `<button class="um-page-btn" onclick="changePage(${page})" ${disabled ? 'disabled' : ''}>${label}</button>`;
}

function changePage(page) {
  const totalPages = Math.ceil(filteredUsers.length / PAGE_SIZE);
  if (page < 1 || page > totalPages) return;
  currentPage = page;
  renderUserTable();
  renderPagination();
}

// ==================== 行內修改 ====================
function startEditUser(userId) {
  const user = allUsers.find(u => u.id === userId);
  if (!user) return;

  const roleOptions = Object.entries(ROLE_LABELS)
    .map(([v, l]) => `<option value="${v}" ${v === user.role ? 'selected' : ''}>${l}</option>`)
    .join('');

  const row = document.getElementById(`row-${userId}`);
  row.innerHTML = `
    <td class="um-td-account">${esc(user.account)}</td>
    <td><input class="um-inline-input" id="e-name-${userId}"      type="text"  value="${esc(user.name)}"></td>
    <td>
      <select class="um-inline-select" id="e-role-${userId}">${roleOptions}</select>
    </td>
    <td><input class="um-inline-input" id="e-email-${userId}"     type="email" value="${esc(user.email)}"></td>
    <td><input class="um-inline-input" id="e-phone-${userId}"     type="text"  value="${esc(user.emergencyContact || '')}"></td>
    <td class="um-actions">
      <button class="btn-row-save"   onclick="saveEditUser(${userId})">儲存</button>
      <button class="btn-row-cancel" onclick="renderUserTable()">取消</button>
    </td>
  `;
}

async function saveEditUser(userId) {
  const name             = document.getElementById(`e-name-${userId}`).value.trim();
  const role             = document.getElementById(`e-role-${userId}`).value;
  const email            = document.getElementById(`e-email-${userId}`).value.trim();
  const emergencyContact = document.getElementById(`e-phone-${userId}`).value.trim();

  if (!name || !role || !email || !emergencyContact) {
    showWarning('請填寫所有欄位');
    return;
  }

  const token = localStorage.getItem('authToken');
  try {
    const res  = await fetch(`${API_BASE}/api/system/users/${userId}`, {
      method:  'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body:    JSON.stringify({ name, role, email, emergencyContact })
    });
    const data = await res.json();
    if (res.ok) {
      showSuccess('更新成功');
      await loadUsers();
    } else {
      showError(data.message || '更新失敗');
    }
  } catch (err) {
    console.error('[saveEditUser]', err);
    showError('更新失敗');
  }
}

// ==================== 刪除使用者 ====================
async function deleteUser(userId) {
  if (!confirm('確定要刪除此使用者嗎？此操作無法復原。')) return;

  const token = localStorage.getItem('authToken');
  try {
    const res  = await fetch(`${API_BASE}/api/system/users/${userId}`, {
      method:  'DELETE',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const data = await res.json();
    if (res.ok) {
      showSuccess('使用者已刪除');
      await loadUsers();
    } else {
      showError(data.message || '刪除失敗');
    }
  } catch (err) {
    console.error('[deleteUser]', err);
    showError('刪除失敗');
  }
}

// ==================== 新增使用者 Modal ====================
function openAddUserModal() {
  document.getElementById('addUserForm').reset();
  document.getElementById('addUserModal').classList.remove('hidden');
}

function closeAddUserModal() {
  document.getElementById('addUserModal').classList.add('hidden');
}

function closeAddUserModalBackdrop(e) {
  if (e.target === document.getElementById('addUserModal')) closeAddUserModal();
}

async function submitAddUser(e) {
  e.preventDefault();
  const role             = document.getElementById('newRole').value;
  const name             = document.getElementById('newName').value.trim();
  const account          = document.getElementById('newAccount').value.trim();
  const password         = document.getElementById('newPassword').value;
  const email            = document.getElementById('newEmail').value.trim();
  const emergencyContact = document.getElementById('newEmergencyContact').value.trim();

  if (!role || !name || !account || !password || !email || !emergencyContact) {
    showWarning('請填寫所有欄位');
    return;
  }

  const token = localStorage.getItem('authToken');
  try {
    const res  = await fetch(`${API_BASE}/api/system/users`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body:    JSON.stringify({ role, name, account, password, email, emergencyContact })
    });
    const data = await res.json();
    if (res.ok) {
      showSuccess('使用者已新增');
      closeAddUserModal();
      await loadUsers();
    } else {
      showError(data.message || '新增失敗');
    }
  } catch (err) {
    console.error('[submitAddUser]', err);
    showError('新增失敗');
  }
}

// ==================== 工具函式 ====================
function esc(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ==================== 系統監控 ====================
let _monitorTimer    = null;
let _countdownTimer  = null;
let _countdownValue  = 30;

function startMonitoringCycle() {
  stopMonitoringCycle();
  refreshMonitoring();
  _monitorTimer = setInterval(refreshMonitoring, 30000);
  startCountdown();
}

function stopMonitoringCycle() {
  if (_monitorTimer)   { clearInterval(_monitorTimer);   _monitorTimer   = null; }
  if (_countdownTimer) { clearInterval(_countdownTimer); _countdownTimer = null; }
}

function startCountdown() {
  if (_countdownTimer) clearInterval(_countdownTimer);
  _countdownValue = 30;
  const el = document.getElementById('monCountdown');
  if (el) el.textContent = _countdownValue;
  _countdownTimer = setInterval(() => {
    _countdownValue--;
    const cdEl = document.getElementById('monCountdown');
    if (cdEl) cdEl.textContent = Math.max(0, _countdownValue);
    if (_countdownValue <= 0) startCountdown();
  }, 1000);
}

async function refreshMonitoring() {
  const token = localStorage.getItem('authToken');
  try {
    const res  = await fetch(`${API_BASE}/api/system/monitoring`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const data = await res.json();
    if (data.success) {
      updateMonitoringUI(data);
      startCountdown();
    }
  } catch (err) {
    console.error('[refreshMonitoring]', err);
  }
}

function updateMonitoringUI(d) {
  const $ = id => document.getElementById(id);

  // 最後更新時間
  if ($('monLastUpdate')) $('monLastUpdate').textContent = fmtDate(d.timestamp);

  // 業務概覽
  if ($('statUserCount'))    $('statUserCount').textContent    = d.stats?.userCount    ?? '-';
  if ($('statPetCount'))     $('statPetCount').textContent     = d.stats?.petCount     ?? '-';
  if ($('statTodayCount'))   $('statTodayCount').textContent   = d.stats?.todayCount   ?? '-';
  if ($('statActiveCount'))  $('statActiveCount').textContent  = d.stats?.activeCount  ?? '-';
  if ($('statPendingCount')) $('statPendingCount').textContent = d.stats?.pendingCount ?? '-';

  // 服務器狀態
  if ($('monUptime')) {
    const u = d.uptime || {};
    $('monUptime').textContent = `${u.days || 0} 天 ${u.hours || 0} 時 ${u.mins || 0} 分`;
  }

  // CPU
  const cpu = d.cpu?.percent ?? 0;
  if ($('cpuGaugeValue')) $('cpuGaugeValue').textContent = cpu + '%';
  if ($('cpuBarFill')) {
    $('cpuBarFill').style.width = cpu + '%';
    $('cpuBarFill').className   = 'mon-bar-fill ' + barColorClass(cpu);
  }
  // 記憶體
  const mem = d.memory?.percent ?? 0;
  if ($('memGaugeValue')) $('memGaugeValue').textContent = mem + '%';
  if ($('memBarFill')) {
    $('memBarFill').style.width = mem + '%';
    $('memBarFill').className   = 'mon-bar-fill ' + barColorClass(mem);
  }

  // 資料庫
  const dbOk = d.database?.online;
  if ($('dbDot'))          $('dbDot').className          = 'mon-dot ' + (dbOk ? 'dot-online' : 'dot-offline');
  if ($('dbStatusText'))   $('dbStatusText').textContent = dbOk ? '連線正常' : '連線異常';
  if ($('dbResponseTime')) $('dbResponseTime').textContent = dbOk ? (d.database.responseMs + ' ms') : '-';

  // 近期活動
  renderActivityLog(d.activities || []);
}

function barColorClass(pct) {
  if (pct >= 85) return 'bar-danger';
  if (pct >= 60) return 'bar-warning';
  return 'bar-normal';
}

function fmtMB(mb) {
  if (mb == null) return '-';
  return mb >= 1024
    ? (mb / 1024).toFixed(1) + ' GB'
    : mb + ' MB';
}

function renderActivityLog(activities) {
  const container = document.getElementById('monActivityList');
  if (!container) return;

  if (!activities.length) {
    container.innerHTML = '<div class="mon-activity-empty">暫無活動記錄</div>';
    return;
  }

  const tagClass = { reservation: 'tag-res', user: 'tag-user', incident: 'tag-incident' };
  container.innerHTML = activities.map(a => `
    <div class="mon-activity-item">
      <span class="mon-activity-icon">${esc(a.icon || '📌')}</span>
      <span class="mon-activity-text">${esc(a.action)}</span>
      <span class="mon-activity-time">${fmtDate(a.timestamp)}</span>
    </div>
  `).join('');
}

// ==================== 錯誤處理 ====================
let allErrorLogs      = [];
let filteredErrorLogs = [];

async function loadErrors() {
  const token = localStorage.getItem('authToken');
  try {
    const res  = await fetch(`${API_BASE}/api/system/errors`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const data = await res.json();
    if (data.success) {
      allErrorLogs = data.errors || [];
      filterErrors();
    }
  } catch (err) {
    console.error('[loadErrors]', err);
  }
}

function filterErrors() {
  const level  = document.getElementById('errorLevelFilter')?.value  || '';
  const status = document.getElementById('errorStatusFilter')?.value;

  filteredErrorLogs = allErrorLogs.filter(e => {
    const matchLevel  = !level  || e.level === level;
    const matchStatus = status === undefined || status === ''
      ? true
      : String(e.resolved) === status;
    return matchLevel && matchStatus;
  });

  renderErrors();
  renderErrStats();
}

function renderErrStats() {
  const el = document.getElementById('errStats');
  if (!el) return;

  const total    = allErrorLogs.length;
  const errors   = allErrorLogs.filter(e => e.level === 'error'   && !e.resolved).length;
  const warnings = allErrorLogs.filter(e => e.level === 'warning' && !e.resolved).length;
  const resolved = allErrorLogs.filter(e =>  e.resolved).length;

  el.innerHTML = `
    <div class="err-stat-item">
      <span class="err-stat-num">${total}</span>
      <span class="err-stat-label">總計</span>
    </div>
    <div class="err-stat-item err-stat-error">
      <span class="err-stat-num">${errors}</span>
      <span class="err-stat-label">錯誤（未解決）</span>
    </div>
    <div class="err-stat-item err-stat-warning">
      <span class="err-stat-num">${warnings}</span>
      <span class="err-stat-label">警告（未解決）</span>
    </div>
    <div class="err-stat-item err-stat-resolved">
      <span class="err-stat-num">${resolved}</span>
      <span class="err-stat-label">已解決</span>
    </div>
  `;
}

function renderErrors() {
  const tbody = document.getElementById('errorTableBody');
  if (!tbody) return;

  if (filteredErrorLogs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="um-empty">暫無錯誤記錄</td></tr>';
    return;
  }

  const levelText = { warning: '警告', error: '錯誤' };

  tbody.innerHTML = filteredErrorLogs.map(e => {
    const logId    = 'LOG-' + String(e.id).padStart(6, '0');
    const resolved = e.resolved
      ? '<span class="err-status-badge err-resolved">已解決</span>'
      : '<span class="err-status-badge err-pending">未解決</span>';
    const actionResolve = !e.resolved
      ? `<button class="btn-row-save" onclick="resolveErrorLog(${e.id})">✓ 解決</button>`
      : '';
    return `
      <tr class="${e.resolved ? 'err-row-resolved' : ''}">
        <td class="err-td-logid">${esc(logId)}</td>
        <td><code class="err-code">${esc(e.errorCode)}</code></td>
        <td><span class="error-level level-${e.level}">${levelText[e.level] || e.level}</span></td>
        <td class="err-td-message">${esc(e.message)}</td>
        <td class="err-td-source">${esc(e.source || '-')}</td>
        <td class="err-td-time">${fmtDate(e.time)}</td>
        <td>${resolved}</td>
        <td class="um-actions">
          ${actionResolve}
          <button class="btn-row-delete" onclick="deleteErrorLog(${e.id})">刪除</button>
        </td>
      </tr>`;
  }).join('');
}

async function resolveErrorLog(id) {
  const token = localStorage.getItem('authToken');
  try {
    const res = await fetch(`${API_BASE}/api/system/errors/${id}/resolve`, {
      method:  'PATCH',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (res.ok) { showSuccess('已標記為解決'); await loadErrors(); }
    else { const d = await res.json(); showError(d.message || '操作失敗'); }
  } catch { showError('操作失敗'); }
}

async function deleteErrorLog(id) {
  if (!confirm('確定要刪除此錯誤記錄嗎？')) return;
  const token = localStorage.getItem('authToken');
  try {
    const res = await fetch(`${API_BASE}/api/system/errors/${id}`, {
      method:  'DELETE',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (res.ok) { showSuccess('已刪除'); await loadErrors(); }
    else { const d = await res.json(); showError(d.message || '刪除失敗'); }
  } catch { showError('刪除失敗'); }
}

async function clearResolvedErrors() {
  if (!confirm('確定要清除所有已解決的錯誤記錄嗎？')) return;
  const token = localStorage.getItem('authToken');
  try {
    const res  = await fetch(`${API_BASE}/api/system/errors/clear-resolved`, {
      method:  'DELETE',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const data = await res.json();
    if (res.ok) { showSuccess(data.message || '清除完成'); await loadErrors(); }
    else showError(data.message || '清除失敗');
  } catch { showError('清除失敗'); }
}

// ==================== 維護管理 ====================
let allMntRecords = [];

const MNT_TASK_TYPES = {
  db_maintenance: '資料庫維護',
  backup:         '備份管理',
  cache_clear:    '快取清理',
  update_check:   '更新檢查',
  system_fix:     '系統修復',
  other:          '其他'
};

const MNT_STATUS_LABELS = {
  pending:     '待執行',
  in_progress: '執行中',
  completed:   '已完成',
  failed:      '失敗'
};

async function loadMaintenanceRecords() {
  const token = localStorage.getItem('authToken');
  try {
    const res  = await fetch(`${API_BASE}/api/system/maintenance`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const data = await res.json();
    if (data.success) {
      allMntRecords = data.records || [];
      renderMntTable();
      updateTaskLastTimes();
    }
  } catch (err) {
    console.error('[loadMaintenanceRecords]', err);
  }
}

function renderMntTable() {
  const tbody = document.getElementById('mntTableBody');
  if (!tbody) return;
  if (allMntRecords.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="um-empty">暫無維護記錄</td></tr>';
    return;
  }
  tbody.innerHTML = allMntRecords.map(r => {
    const recordId = 'MAINT-' + String(r.id).padStart(6, '0');
    return `
      <tr>
        <td class="mnt-td-id">${esc(recordId)}</td>
        <td>${esc(MNT_TASK_TYPES[r.taskType] || r.taskType)}</td>
        <td class="mnt-td-desc">${esc(r.description)}</td>
        <td><span class="mnt-status-badge mnt-status-${r.status}">${MNT_STATUS_LABELS[r.status] || r.status}</span></td>
        <td>${esc(r.performedByName || '-')}</td>
        <td class="mnt-td-time">${fmtDate(r.createdAt)}</td>
        <td class="um-actions">
          <button class="btn-row-delete" onclick="deleteMntRecord(${r.id})">刪除</button>
        </td>
      </tr>`;
  }).join('');
}

function updateTaskLastTimes() {
  Object.keys(MNT_TASK_TYPES).forEach(type => {
    const last = allMntRecords.find(r => r.taskType === type && r.status === 'completed');
    const el   = document.getElementById(`mntLast-${type}`);
    if (el) el.textContent = last ? `最後執行：${fmtDate(last.createdAt)}` : '最後執行：-';
  });
}

async function runQuickTask(taskType, description) {
  if (!confirm(`確定要執行「${MNT_TASK_TYPES[taskType] || taskType}」嗎？`)) return;
  const token = localStorage.getItem('authToken');
  try {
    const res  = await fetch(`${API_BASE}/api/system/maintenance`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body:    JSON.stringify({ description, taskType, status: 'completed' })
    });
    const data = await res.json();
    if (res.ok) {
      showSuccess(`${MNT_TASK_TYPES[taskType] || taskType}執行完成`);
      await loadMaintenanceRecords();
    } else {
      showError(data.message || '執行失敗');
    }
  } catch { showError('執行失敗'); }
}

function openAddMntModal() {
  document.getElementById('addMntForm').reset();
  document.getElementById('addMntModal').classList.remove('hidden');
}

function closeAddMntModal() {
  document.getElementById('addMntModal').classList.add('hidden');
}

function closeAddMntModalBackdrop(e) {
  if (e.target === document.getElementById('addMntModal')) closeAddMntModal();
}

async function submitAddMnt(e) {
  e.preventDefault();
  const taskType    = document.getElementById('mntTaskType').value;
  const description = document.getElementById('mntDescription').value.trim();
  const status      = document.getElementById('mntStatus').value;

  if (!taskType || !description || !status) { showWarning('請填寫所有欄位'); return; }

  const token = localStorage.getItem('authToken');
  try {
    const res  = await fetch(`${API_BASE}/api/system/maintenance`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body:    JSON.stringify({ description, taskType, status })
    });
    const data = await res.json();
    if (res.ok) {
      showSuccess('記錄已新增');
      closeAddMntModal();
      await loadMaintenanceRecords();
    } else {
      showError(data.message || '新增失敗');
    }
  } catch { showError('新增失敗'); }
}

async function deleteMntRecord(id) {
  if (!confirm('確定要刪除此維護記錄嗎？')) return;
  const token = localStorage.getItem('authToken');
  try {
    const res = await fetch(`${API_BASE}/api/system/maintenance/${id}`, {
      method:  'DELETE',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (res.ok) { showSuccess('已刪除'); await loadMaintenanceRecords(); }
    else { const d = await res.json(); showError(d.message || '刪除失敗'); }
  } catch { showError('刪除失敗'); }
}

function fmtDate(str) {
  if (!str) return '-';
  return new Date(str).toLocaleString('zh-Hant-TW');
}
