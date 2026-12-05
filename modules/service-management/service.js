(function () {
  'use strict';

  const API = typeof API_BASE !== 'undefined' ? API_BASE : 'http://localhost:3000';
  let _role = 'groomer';
  let _currentDate = new Date().toISOString().split('T')[0];

  // 我的紀錄狀態
  const PAGE_SIZE = 15;
  let _myAllItems  = [];   // 所有合併後資料（records + incidents）
  let _myFiltered  = [];   // 套用篩選後
  let _myPage      = 1;

  // ==================== 初始化 ====================
  (function init() {
    const user = window.getCurrentUser ? window.getCurrentUser() : null;
    _role = user ? user.role : 'groomer';

    if (_role === 'owner') {
      // 飼主：隱藏員工分頁，顯示萌寵日誌
      document.querySelectorAll('.staff-only').forEach(el => el.classList.add('hidden'));
      document.querySelectorAll('.owner-only').forEach(el => el.classList.remove('hidden'));
      document.getElementById('svc-title').textContent = '萌寵日誌';
      svcSwitchTab('journal');
      svcJnlLoadPets();
      return;
    }

    if (_role === 'staff') {
      document.getElementById('svc-groom-fields').classList.add('hidden');
      document.getElementById('svc-staff-fields').classList.remove('hidden');
      const hint = document.getElementById('svc-assign-hint');
      if (hint) hint.textContent = '顯示住宿訂單';
    } else {
      document.getElementById('svc-groom-fields').classList.remove('hidden');
      document.getElementById('svc-staff-fields').classList.add('hidden');
      const hint = document.getElementById('svc-assign-hint');
      if (hint) hint.textContent = '顯示美容訂單';
    }

    const dateInput = document.getElementById('svc-date-filter');
    if (dateInput) dateInput.value = _currentDate;

    svcLoadAssignments();
    svcBindPhotoPreview('svc-rec-photo', 'svc-rec-preview');
    svcBindPhotoPreview('svc-inc-photo', 'svc-inc-preview');
  })();

  function svcOnDateChange() {
    const dateInput = document.getElementById('svc-date-filter');
    if (dateInput) _currentDate = dateInput.value;
    svcLoadAssignments();
  }

  // ==================== 分頁切換 ====================
  function svcSwitchTab(tab) {
    document.querySelectorAll('.svc-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.svc-tab-panel').forEach(p => p.classList.add('hidden'));

    const btn = document.querySelector(`.svc-tab-btn[data-tab="${tab}"]`);
    const panel = document.getElementById(`svc-tab-${tab}`);
    if (btn) btn.classList.add('active');
    if (panel) panel.classList.remove('hidden');

    if (tab === 'assignments') svcLoadAssignments();
    if (tab === 'myrecords')  svcLoadMyRecords();
  }

  // ==================== 服務清單 ====================
  async function svcLoadAssignments() {
    const container = document.getElementById('svc-assignments');
    if (!container) return;
    container.innerHTML = '<p class="svc-empty">載入中...</p>';

    try {
      const token = localStorage.getItem('authToken');
      const qs = _currentDate ? `?date=${_currentDate}` : '';
      const res = await fetch(`${API}/api/service/assignments${qs}`, {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (!res.ok) throw new Error(await res.text());
      const list = await res.json();

      if (!list.length) {
        container.innerHTML = '<p class="svc-empty">目前沒有待處理的訂單</p>';
        return;
      }

      container.innerHTML = list.map(r => svcRenderAssignment(r)).join('');
    } catch (err) {
      console.error('[svcLoadAssignments]', err);
      container.innerHTML = '<p class="svc-empty svc-error">載入失敗，請重新整理</p>';
    }
  }

  function svcRenderAssignment(r) {
    const statusMap = { approved: '已核准', in_service: '服務中' };
    const statusClass = { approved: 'svc-st-approved', in_service: 'svc-st-inservice' };
    const st = statusMap[r.status] || r.status;
    const stCls = statusClass[r.status] || '';

    const petsHtml = (r.pets || []).map(p => {
      const agg = p.isAggressive
        ? `<span class="svc-agg-tag">⚠️ 攻擊性</span>`
        : '';
      return `<div class="svc-pet-row">
        <span class="svc-pet-name">${escH(p.name)}</span>
        <span class="svc-pet-breed">${escH(p.breed || '')}</span>
        ${p.weight ? `<span class="svc-pet-weight">${p.weight}kg</span>` : ''}
        ${agg}
      </div>`;
    }).join('');

    let detailHtml = '';
    if (_role === 'groomer' && Array.isArray(r.detail)) {
      detailHtml = r.detail.map(g => {
        const svcs = (g.services || []).map(s =>
          `<span class="svc-badge">${escH(s.serviceName || '')}</span>`
        ).join('');
        const dateStr = g.bookingDate ? `<span class="svc-detail-date">${escH(g.bookingDate)}</span>` : '';
        return `<div class="svc-detail-row">${dateStr}${svcs || '<span class="svc-detail-empty">無服務項目</span>'}</div>`;
      }).join('');
    } else if (_role === 'staff' && r.detail) {
      const d = r.detail;
      detailHtml = `<div class="svc-detail-row">
        ${d.checkIn ? `入住：${escH(d.checkIn)}` : ''}
        ${d.checkOut ? ` ～ ${escH(d.checkOut)}` : ''}
      </div>`;
    }

    const canRecord = r.status === 'in_service';
    const petButtonsHtml = (r.pets || []).map(p => `
      <div class="svc-pet-actions">
        <span class="svc-pet-label">${escH(p.name)}</span>
        ${canRecord ? `
          <button class="svc-btn svc-btn-record"
            onclick="svcOpenRecord(${r.id}, ${p.id}, '${escH(p.name)}')">記錄</button>
          <button class="svc-btn svc-btn-incident-sm"
            onclick="svcOpenIncident(${r.id}, ${p.id}, '${escH(p.name)}')">異常狀況</button>
        ` : `<span class="svc-pending-hint">報到後可填寫紀錄</span>`}
      </div>
    `).join('');

    const completeBtn = canRecord
      ? `<div class="svc-card-footer">
           <button class="svc-btn svc-btn-complete" onclick="svcCompleteReservation(${r.id})">通知前台服務完成</button>
         </div>`
      : '';

    return `
      <div class="svc-card" id="svc-card-${r.id}">
        <div class="svc-card-header">
          <span class="svc-card-id">#${r.id}</span>
          <span class="svc-status-tag ${stCls}">${st}</span>
          <span class="svc-owner">${escH(r.ownerName || '')}</span>
          <span class="svc-record-count">已有 ${r.recordCount || 0} 筆紀錄</span>
        </div>
        <div class="svc-pets">${petsHtml}</div>
        <div class="svc-detail">${detailHtml}</div>
        <div class="svc-pet-action-list">${petButtonsHtml}</div>
        ${completeBtn}
      </div>
    `;
  }

  // ==================== 完成訂單 ====================
  async function svcCompleteReservation(resId) {
    if (!confirm(`確認要通知前台訂單 #${resId} 服務已完成？\n系統將發送通知給前台，並傳送 Email 給飼主。`)) return;

    try {
      const token = localStorage.getItem('authToken');
      const res = await fetch(`${API}/api/service/assignments/${resId}/complete`, {
        method: 'PUT',
        headers: { 'Authorization': 'Bearer ' + token }
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.message || '操作失敗');
        return;
      }
      alert('已通知前台，Email 已發送給飼主！');
      svcLoadAssignments();
    } catch (err) {
      console.error('[svcCompleteReservation]', err);
      alert('系統繁忙，請稍後再試');
    }
  }

  // ==================== 我的紀錄 ====================
  async function svcLoadMyRecords() {
    const container = document.getElementById('svc-myrecords');
    if (!container) return;
    container.innerHTML = '<p class="svc-empty">載入中...</p>';

    try {
      const token = localStorage.getItem('authToken');
      const res = await fetch(`${API}/api/service/records`, {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (!res.ok) throw new Error(await res.text());
      const { records, incidents } = await res.json();

      // 合併並加上 itemType 標記，統一用 createdAt 排序
      const combined = [
        ...records.map(r  => ({ ...r,  _type: 'record' })),
        ...incidents.map(i => ({ ...i, _type: 'incident' }))
      ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      _myAllItems = combined;
      _myPage = 1;
      svcApplyMyFilter();
    } catch (err) {
      console.error('[svcLoadMyRecords]', err);
      container.innerHTML = '<p class="svc-empty svc-error">載入失敗，請重新整理</p>';
    }
  }

  function svcApplyMyFilter() {
    const dateVal   = (document.getElementById('svc-my-date')?.value   || '').trim();
    const searchVal = (document.getElementById('svc-my-search')?.value || '').trim().toLowerCase();

    _myFiltered = _myAllItems.filter(item => {
      // 日期篩選：比對 createdAt 的日期部分
      if (dateVal) {
        const itemDate = item.createdAt ? item.createdAt.slice(0, 10) : '';
        if (itemDate !== dateVal) return false;
      }
      // 關鍵字搜尋：寵物名、飼主名、描述/備註
      if (searchVal) {
        const haystack = [
          item.petName   || '',
          item.ownerName || '',
          item.groomingNotes  || '',
          item.groomingProgress || '',
          item.diet      || '',
          item.activity  || '',
          item.healthStatus || '',
          item.description || '',
          item.location  || '',
          item.handling  || '',
          item.handlerName || ''
        ].join(' ').toLowerCase();
        if (!haystack.includes(searchVal)) return false;
      }
      return true;
    });

    _myPage = 1;
    svcRenderMyRecords();
  }

  function svcRenderMyRecords() {
    const container = document.getElementById('svc-myrecords');
    if (!container) return;

    if (!_myFiltered.length) {
      container.innerHTML = '<p class="svc-empty">沒有符合條件的紀錄</p>';
      return;
    }

    const totalPages = Math.ceil(_myFiltered.length / PAGE_SIZE);
    const start = (_myPage - 1) * PAGE_SIZE;
    const pageItems = _myFiltered.slice(start, start + PAGE_SIZE);

    const cardsHtml = pageItems.map(item =>
      item._type === 'record' ? svcRenderRecord(item) : svcRenderIncident(item)
    ).join('');

    const pagerHtml = totalPages > 1 ? `
      <div class="svc-pager">
        <button class="svc-pager-btn" ${_myPage <= 1 ? 'disabled' : ''}
          onclick="svcMyChangePage(${_myPage - 1})">&#8592; 上一頁</button>
        <span class="svc-pager-info">第 ${_myPage} / ${totalPages} 頁（共 ${_myFiltered.length} 筆）</span>
        <button class="svc-pager-btn" ${_myPage >= totalPages ? 'disabled' : ''}
          onclick="svcMyChangePage(${_myPage + 1})">下一頁 &#8594;</button>
      </div>` : `<p class="svc-pager-info-only">共 ${_myFiltered.length} 筆紀錄</p>`;

    container.innerHTML = cardsHtml + pagerHtml;
  }

  function svcMyChangePage(page) {
    _myPage = page;
    svcRenderMyRecords();
    document.getElementById('svc-tab-myrecords')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function svcRenderRecord(rec) {
    const dt = rec.createdAt ? new Date(rec.createdAt).toLocaleString('zh-TW') : '';
    let body = '';
    if (rec.recordType === 'grooming') {
      body = `<div class="svc-rec-field"><b>進度：</b>${escH(rec.groomingProgress || '')}</div>
              <div class="svc-rec-field"><b>備註：</b>${escH(rec.groomingNotes || '')}</div>`;
    } else {
      body = `<div class="svc-rec-field"><b>日期：</b>${escH(rec.recordDate || '')} ${escH(rec.recordTime || '')}</div>
              <div class="svc-rec-field"><b>飲食：</b>${escH(rec.diet || '')}</div>
              <div class="svc-rec-field"><b>活動：</b>${escH(rec.activity || '')}</div>
              <div class="svc-rec-field"><b>健康：</b>${escH(rec.healthStatus || '')}</div>`;
    }
    const photo = rec.photoData
      ? `<div class="svc-rec-photo"><img src="${rec.photoData}" alt="照片"
           onclick="openLightbox && openLightbox('${rec.photoData}','')"></div>`
      : '';
    return `
      <div class="svc-rec-card">
        <div class="svc-rec-header">
          <span class="svc-rec-pet">${escH(rec.petName || '')}</span>
          <span class="svc-rec-owner">${escH(rec.ownerName || '')}</span>
          <span class="svc-rec-time">${dt}</span>
        </div>
        ${body}${photo}
      </div>
    `;
  }

  function svcRenderIncident(inc) {
    const dt = inc.createdAt ? new Date(inc.createdAt).toLocaleString('zh-TW') : '';
    const photo = inc.photoData
      ? `<div class="svc-rec-photo"><img src="${inc.photoData}" alt="照片"
           onclick="openLightbox && openLightbox('${inc.photoData}','')"></div>`
      : '';
    return `
      <div class="svc-rec-card svc-inc-card">
        <div class="svc-rec-header">
          <span class="svc-inc-badge">⚠️ 異常</span>
          <span class="svc-rec-pet">${escH(inc.petName || '')}</span>
          <span class="svc-rec-time">${dt}</span>
        </div>
        <div class="svc-rec-field"><b>時間：</b>${escH(inc.incidentTime || '')}</div>
        <div class="svc-rec-field"><b>描述：</b>${escH(inc.description || '')}</div>
        <div class="svc-rec-field"><b>位置：</b>${escH(inc.location || '')}</div>
        <div class="svc-rec-field"><b>處理：</b>${escH(inc.handling || '')}</div>
        <div class="svc-rec-field"><b>處理人：</b>${escH(inc.handlerName || '')}</div>
        ${photo}
      </div>
    `;
  }

  // ==================== 開啟 Modal ====================
  function svcOpenRecord(resId, petId, petName) {
    document.getElementById('svc-rec-resId').value = resId;
    document.getElementById('svc-rec-petId').value = petId;
    document.getElementById('svc-record-modal-title').textContent = `新增服務紀錄 — ${petName}`;

    if (_role === 'groomer') {
      document.getElementById('svc-groom-progress').value = '';
      document.getElementById('svc-groom-notes').value = '';
    } else {
      const today = new Date().toISOString().split('T')[0];
      const now = new Date().toTimeString().slice(0, 5);
      document.getElementById('svc-staff-date').value = today;
      document.getElementById('svc-staff-time').value = now;
      document.getElementById('svc-staff-diet').value = '';
      document.getElementById('svc-staff-activity').value = '';
      document.getElementById('svc-staff-health').value = '';
    }
    document.getElementById('svc-rec-photo').value = '';
    const prev = document.getElementById('svc-rec-preview');
    prev.innerHTML = '';
    prev.classList.add('hidden');
    svcClearMsg('svc-record-msg');

    document.getElementById('svc-record-modal').classList.remove('hidden');
  }

  function svcOpenIncident(resId, petId, petName) {
    document.getElementById('svc-inc-resId').value = resId;
    document.getElementById('svc-inc-petId').value = petId;

    const now = new Date();
    const localDT = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    document.getElementById('svc-inc-time').value = localDT;
    document.getElementById('svc-inc-desc').value = '';
    document.getElementById('svc-inc-location').value = '';
    document.getElementById('svc-inc-handling').value = '';
    document.getElementById('svc-inc-handler').value = '';
    document.getElementById('svc-inc-photo').value = '';
    const prev = document.getElementById('svc-inc-preview');
    prev.innerHTML = '';
    prev.classList.add('hidden');
    svcClearMsg('svc-incident-msg');

    document.getElementById('svc-incident-modal').classList.remove('hidden');
  }

  function svcCloseModal(id, event) {
    if (event && event.target !== document.getElementById(id)) return;
    document.getElementById(id).classList.add('hidden');
  }

  // ==================== 提交服務紀錄 ====================
  async function svcSubmitRecord() {
    const resId = document.getElementById('svc-rec-resId').value;
    const petId = document.getElementById('svc-rec-petId').value;

    let body = { reservationId: Number(resId), petId: Number(petId) };

    if (_role === 'groomer') {
      const progress = document.getElementById('svc-groom-progress').value;
      const notes = document.getElementById('svc-groom-notes').value.trim();
      if (!progress || !notes) {
        return svcShowMsg('svc-record-msg', '資料不完整，請重新輸入', 'error');
      }
      body.groomingProgress = progress;
      body.groomingNotes = notes;
    } else {
      const date = document.getElementById('svc-staff-date').value;
      const time = document.getElementById('svc-staff-time').value;
      const diet = document.getElementById('svc-staff-diet').value.trim();
      const activity = document.getElementById('svc-staff-activity').value.trim();
      const health = document.getElementById('svc-staff-health').value.trim();
      if (!date || !time || !diet || !activity || !health) {
        return svcShowMsg('svc-record-msg', '資料不完整，請重新輸入', 'error');
      }
      body.recordDate = date;
      body.recordTime = time;
      body.diet = diet;
      body.activity = activity;
      body.healthStatus = health;
    }

    const photoData = await svcReadPhoto('svc-rec-photo');
    if (photoData) body.photoData = photoData;

    try {
      const token = localStorage.getItem('authToken');
      const res = await fetch(`${API}/api/service/records`, {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) {
        return svcShowMsg('svc-record-msg', data.message || '提交失敗', 'error');
      }
      svcShowMsg('svc-record-msg', '紀錄已儲存', 'success');
      setTimeout(() => {
        document.getElementById('svc-record-modal').classList.add('hidden');
        svcLoadAssignments();
      }, 1200);
    } catch (err) {
      console.error('[svcSubmitRecord]', err);
      svcShowMsg('svc-record-msg', '系統繁忙或存取錯誤，請稍後再試', 'error');
    }
  }

  // ==================== 提交異常回報 ====================
  async function svcSubmitIncident() {
    const resId = document.getElementById('svc-inc-resId').value;
    const petId = document.getElementById('svc-inc-petId').value;
    const incidentTime = document.getElementById('svc-inc-time').value;
    const description = document.getElementById('svc-inc-desc').value.trim();
    const location = document.getElementById('svc-inc-location').value.trim();
    const handling = document.getElementById('svc-inc-handling').value.trim();
    const handlerName = document.getElementById('svc-inc-handler').value.trim();

    if (!incidentTime || !description || !location || !handling || !handlerName) {
      return svcShowMsg('svc-incident-msg', '資料不完整，請重新輸入', 'error');
    }

    const photoData = await svcReadPhoto('svc-inc-photo');

    const body = {
      reservationId: Number(resId),
      petId: Number(petId),
      incidentTime,
      description,
      location,
      handling,
      handlerName,
      photoData: photoData || null
    };

    try {
      const token = localStorage.getItem('authToken');
      const res = await fetch(`${API}/api/service/incidents`, {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) {
        return svcShowMsg('svc-incident-msg', data.message || '提交失敗', 'error');
      }
      svcShowMsg('svc-incident-msg', '異常回報已儲存，Email 已通知飼主', 'success');
      setTimeout(() => {
        document.getElementById('svc-incident-modal').classList.add('hidden');
      }, 1500);
    } catch (err) {
      console.error('[svcSubmitIncident]', err);
      svcShowMsg('svc-incident-msg', '系統繁忙或存取錯誤，請稍後再試', 'error');
    }
  }

  // ==================== 工具函式 ====================
  function svcReadPhoto(inputId) {
    return new Promise(resolve => {
      const input = document.getElementById(inputId);
      if (!input || !input.files || !input.files[0]) return resolve(null);
      const file = input.files[0];
      if (file.size > 500 * 1024) {
        alert('照片大小不可超過 500KB');
        return resolve(null);
      }
      const reader = new FileReader();
      reader.onload = e => resolve(e.target.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  function svcBindPhotoPreview(inputId, previewId) {
    const input = document.getElementById(inputId);
    const preview = document.getElementById(previewId);
    if (!input || !preview) return;
    input.addEventListener('change', function () {
      const file = this.files[0];
      if (!file) { preview.innerHTML = ''; preview.classList.add('hidden'); return; }
      if (file.size > 500 * 1024) {
        alert('照片大小不可超過 500KB');
        this.value = '';
        preview.innerHTML = '';
        preview.classList.add('hidden');
        return;
      }
      const reader = new FileReader();
      reader.onload = e => {
        preview.innerHTML = `<img src="${e.target.result}" alt="預覽">`;
        preview.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    });
  }

  function svcShowMsg(id, text, type) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    el.className = 'svc-msg ' + (type === 'error' ? 'svc-msg-error' : 'svc-msg-success');
    el.classList.remove('hidden');
  }

  function svcClearMsg(id) {
    const el = document.getElementById(id);
    if (el) { el.textContent = ''; el.classList.add('hidden'); }
  }

  function escH(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ==================== 萌寵日誌（飼主端）====================

  async function svcJnlLoadPets() {
    const tabsEl = document.getElementById('jnl-pet-tabs');
    if (!tabsEl) return;
    try {
      const token = localStorage.getItem('authToken');
      const res = await fetch(`${API}/api/account/pets`, {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (!res.ok) throw new Error(await res.text());
      const pets = await res.json();

      if (!pets.length) {
        tabsEl.innerHTML = '<span class="jnl-pet-empty">尚無登記寵物</span>';
        document.getElementById('jnl-content').innerHTML =
          '<p class="jnl-empty">請先至帳號管理登記寵物</p>';
        return;
      }

      tabsEl.innerHTML = pets.map(p => `
        <button class="jnl-pet-tab" data-id="${p.id}" onclick="svcJnlSelectPet(${p.id})">
          ${escH(p.name)}
        </button>
      `).join('');

      svcJnlSelectPet(pets[0].id);
    } catch (err) {
      console.error('[svcJnlLoadPets]', err);
      tabsEl.innerHTML = '<span class="jnl-pet-empty jnl-error">載入失敗</span>';
    }
  }

  async function svcJnlSelectPet(petId) {
    document.querySelectorAll('.jnl-pet-tab').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.id) === petId);
    });
    const content = document.getElementById('jnl-content');
    if (!content) return;
    content.innerHTML = '<p class="jnl-empty">載入中...</p>';

    try {
      const token = localStorage.getItem('authToken');
      const res = await fetch(`${API}/api/service/journal/${petId}`, {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (!res.ok) throw new Error(await res.text());
      const { records, incidents } = await res.json();

      if (!records.length && !incidents.length) {
        content.innerHTML = '<p class="jnl-empty">此寵物尚無服務紀錄</p>';
        return;
      }

      const all = [
        ...records.map(r => ({ ...r, _type: 'record' })),
        ...incidents.map(i => ({ ...i, _type: 'incident' }))
      ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      content.innerHTML = all.map(item =>
        item._type === 'record' ? svcJnlRenderRecord(item) : svcJnlRenderIncident(item)
      ).join('');
    } catch (err) {
      console.error('[svcJnlSelectPet]', err);
      content.innerHTML = '<p class="jnl-empty jnl-error">載入失敗，請稍後再試</p>';
    }
  }

  function svcJnlRenderRecord(rec) {
    const dt = rec.createdAt ? new Date(rec.createdAt).toLocaleString('zh-TW') : '';
    const icon = rec.recordType === 'grooming' ? '✂️' : '🏠';
    const typeLabel = rec.recordType === 'grooming' ? '美容紀錄' : '照護紀錄';
    let body = '';
    if (rec.recordType === 'grooming') {
      body = `
        <div class="jnl-field"><span class="jnl-key">美容進度</span><span class="jnl-val">${escH(rec.groomingProgress || '')}</span></div>
        <div class="jnl-field"><span class="jnl-key">美容備註</span><span class="jnl-val">${escH(rec.groomingNotes || '')}</span></div>`;
    } else {
      body = `
        <div class="jnl-field"><span class="jnl-key">照護日期</span><span class="jnl-val">${escH(rec.recordDate || '')} ${escH(rec.recordTime || '')}</span></div>
        <div class="jnl-field"><span class="jnl-key">飲食情況</span><span class="jnl-val">${escH(rec.diet || '')}</span></div>
        <div class="jnl-field"><span class="jnl-key">活動情況</span><span class="jnl-val">${escH(rec.activity || '')}</span></div>
        <div class="jnl-field"><span class="jnl-key">健康狀態</span><span class="jnl-val">${escH(rec.healthStatus || '')}</span></div>`;
    }
    const photo = rec.photoData
      ? `<div class="jnl-photo"><img src="${rec.photoData}" alt="照片"
           onclick="openLightbox && openLightbox('${rec.photoData}','${escH(typeLabel)}')"></div>`
      : '';
    return `
      <div class="jnl-entry jnl-entry-record">
        <div class="jnl-entry-header">
          <span class="jnl-icon">${icon}</span>
          <span class="jnl-entry-type">${typeLabel}</span>
          <span class="jnl-by">紀錄者：${escH(rec.recordedByName || '')}</span>
          <span class="jnl-dt">${dt}</span>
        </div>
        <div class="jnl-body">${body}${photo}</div>
      </div>`;
  }

  function svcJnlRenderIncident(inc) {
    const dt = inc.createdAt ? new Date(inc.createdAt).toLocaleString('zh-TW') : '';
    const photo = inc.photoData
      ? `<div class="jnl-photo"><img src="${inc.photoData}" alt="照片"
           onclick="openLightbox && openLightbox('${inc.photoData}','異常狀況')"></div>`
      : '';
    return `
      <div class="jnl-entry jnl-entry-incident">
        <div class="jnl-entry-header">
          <span class="jnl-icon">⚠️</span>
          <span class="jnl-entry-type jnl-inc-label">異常狀況</span>
          <span class="jnl-by">回報者：${escH(inc.reportedByName || '')}</span>
          <span class="jnl-dt">${dt}</span>
        </div>
        <div class="jnl-body">
          <div class="jnl-field"><span class="jnl-key">發生時間</span><span class="jnl-val">${escH(inc.incidentTime || '')}</span></div>
          <div class="jnl-field"><span class="jnl-key">描述</span><span class="jnl-val">${escH(inc.description || '')}</span></div>
          <div class="jnl-field"><span class="jnl-key">位置</span><span class="jnl-val">${escH(inc.location || '')}</span></div>
          <div class="jnl-field"><span class="jnl-key">處理方式</span><span class="jnl-val">${escH(inc.handling || '')}</span></div>
          <div class="jnl-field"><span class="jnl-key">處理人員</span><span class="jnl-val">${escH(inc.handlerName || '')}</span></div>
          ${photo}
        </div>
      </div>`;
  }

  // ==================== 全域暴露 ====================
  window.svcClearMyDate = function () {
    const d = document.getElementById('svc-my-date');
    if (d) d.value = '';
    svcApplyMyFilter();
  };

  window.svcOnDateChange        = svcOnDateChange;
  window.svcSwitchTab           = svcSwitchTab;
  window.svcLoadAssignments     = svcLoadAssignments;
  window.svcLoadMyRecords       = svcLoadMyRecords;
  window.svcApplyMyFilter       = svcApplyMyFilter;
  window.svcMyChangePage        = svcMyChangePage;
  window.svcOpenRecord          = svcOpenRecord;
  window.svcOpenIncident        = svcOpenIncident;
  window.svcCloseModal          = svcCloseModal;
  window.svcSubmitRecord        = svcSubmitRecord;
  window.svcSubmitIncident      = svcSubmitIncident;
  window.svcCompleteReservation = svcCompleteReservation;
  window.svcJnlSelectPet        = svcJnlSelectPet;

})();
