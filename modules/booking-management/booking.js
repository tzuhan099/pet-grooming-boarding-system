(function () {
  // ==================== 狀態 ====================
  let petsList       = [];
  let servicesCatalog = { packages: [], addons: [] };
  let accomData      = {};
  let groomData      = {};
  let accomAvailable = 0;
  let currentQty     = 1;
  let currentSvcType = 'package';

  const SLOT_LABEL = {
    morning:   '上午（09:00–12:00）',
    afternoon: '下午（13:00–17:00）',
    evening:   '晚間（17:00–20:00）',
    daytime:   '日間（09:00–17:00）',
    other:     '其他（13:00–21:00）',
    allday:    '全天（09:00–21:00）'
  };

  const STATUS_LABEL = {
    pending: '待審核', approved: '已通過', rejected: '未通過',
    in_service: '服務中', completed: '已完成', cancelled: '已取消'
  };
  const STATUS_CLASS = {
    pending: 'st-pending', approved: 'st-approved', rejected: 'st-rejected',
    in_service: 'st-inservice', completed: 'st-completed', cancelled: 'st-cancelled'
  };
  const ROOM_PRICE = { '小房間': 600, '中房間': 900, '大房間': 1200 };

  function authHeaders() {
    return {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + localStorage.getItem('authToken')
    };
  }

  function logError(ctx, err, res) {
    console.error('[BOOKING ERROR]', JSON.stringify({
      time: new Date().toISOString(), context: ctx,
      status: res ? res.status : 'NETWORK',
      message: err.message || String(err),
      stack: err.stack || ''
    }, null, 2));
  }

  function showMsg(id, type, text) {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'bk-msg ' + type;
    el.textContent = text;
    el.classList.remove('hidden');
  }

  function hideMsg(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  }

  // ==================== 初始化 ====================
  async function init() {
    const role = (getCurrentUser ? getCurrentUser() : null)?.role || 'owner';

    if (role === 'receptionist') {
      // 隱藏飼主專用，顯示櫃台專用
      document.querySelectorAll('.owner-only').forEach(el => el.classList.add('hidden'));
      document.querySelectorAll('.rec-only').forEach(el => el.classList.remove('hidden'));
      document.getElementById('bookingPage').querySelector('h1').textContent = '預約管理';
      switchBkTab('review');
      return;
    }

    // 飼主初始化
    const today = new Date().toISOString().split('T')[0];
    ['accom-checkIn', 'accom-checkOut', 'groom-date'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.min = today;
    });

    document.querySelectorAll('[name="accom-room"]').forEach(radio => {
      radio.addEventListener('change', () => {
        document.querySelectorAll('.room-card-body').forEach(b => b.classList.remove('selected'));
        if (radio.checked) {
          radio.closest('.room-card').querySelector('.room-card-body').classList.add('selected');
        }
      });
    });

    await Promise.all([loadPets(), loadServices()]);
  }

  // ==================== 載入寵物 ====================
  async function loadPets() {
    try {
      const res = await fetch(`${API_BASE}/api/account/pets`, { headers: authHeaders() });
      if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { _res: res });
      petsList = await res.json();
      renderPetCbx('accom-pets', 'accom-pet');
      renderPetCbx('groom-pets', 'groom-pet');
    } catch (err) {
      logError('loadPets', err, err._res);
    }
  }

  function renderPetCbx(containerId, name) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!petsList.length) {
      el.innerHTML = '<p class="empty-hint" style="padding:8px 0;text-align:left">尚無寵物資料，請先至帳號管理新增</p>';
      return;
    }
    el.innerHTML = petsList.map(p => `
      <label class="pet-cb-item">
        <input type="checkbox" name="${name}" value="${p.id}">
        <span class="pcb-name">${p.name}</span>
        <span class="pcb-breed">${p.breed}</span>
      </label>
    `).join('');

    // 相容不支援 :has 的瀏覽器
    el.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', () => {
        cb.closest('.pet-cb-item').classList.toggle('selected', cb.checked);
      });
    });
  }

  // ==================== 載入服務目錄 ====================
  async function loadServices() {
    try {
      const res = await fetch(`${API_BASE}/api/booking/services`, { headers: authHeaders() });
      if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { _res: res });
      const data = await res.json();
      servicesCatalog.packages = data.filter(s => s.category === 'package');
      servicesCatalog.addons   = data.filter(s => s.category === 'addon');
      renderServices();
    } catch (err) {
      logError('loadServices', err, err._res);
    }
  }

  function renderServices() {
    const pkgList = document.getElementById('pkg-list');
    if (pkgList) {
      pkgList.innerHTML = servicesCatalog.packages.map(s => `
        <label class="svc-option">
          <input type="radio" name="pkg-select" value="${s.name}" data-price="${s.price}">
          <span class="svc-n">${s.name}</span>
        </label>
      `).join('');
      pkgList.querySelectorAll('input[type="radio"]').forEach(r => {
        r.addEventListener('change', () => {
          pkgList.querySelectorAll('.svc-option').forEach(o => o.classList.remove('selected'));
          if (r.checked) {
            r.closest('.svc-option').classList.add('selected');
            filterAddonsByPackage(r.value);
          }
        });
      });
    }

    ['addon-pkg-list', 'addon-single-list'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      const inputName = id === 'addon-pkg-list' ? 'addon-pkg' : 'addon-single';
      el.innerHTML = servicesCatalog.addons.map(s => `
        <label class="svc-option">
          <input type="checkbox" name="${inputName}" value="${s.name}" data-price="${s.price}">
          <span class="svc-n">${s.name}</span>
        </label>
      `).join('');
      el.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.addEventListener('change', () => {
          cb.closest('.svc-option').classList.toggle('selected', cb.checked);
        });
      });
    });
  }

  // ==================== 分頁切換 ====================
  function switchBkTab(tab) {
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    const panel = document.getElementById('tab-' + tab);
    const btn   = document.querySelector(`.tab-btn[data-tab="${tab}"]`);
    if (panel) panel.classList.remove('hidden');
    if (btn)   btn.classList.add('active');
    if (tab === 'history') loadHistory();
    if (tab === 'review')  recLoadPending();
    if (tab === 'list')    recInitList();
  }

  // ==================== 精靈控制 ====================
  function resetWizard() {
    document.getElementById('type-selector').classList.remove('hidden');
    document.getElementById('accom-wizard').classList.add('hidden');
    document.getElementById('groom-wizard').classList.add('hidden');
    currentQty = 1;
    accomData  = {};
    groomData  = {};
  }

  function startWizard(type) {
    document.getElementById('type-selector').classList.add('hidden');
    if (type === 'accommodation') {
      document.getElementById('accom-wizard').classList.remove('hidden');
      hideMsg('accom-msg');
      setAccomStep(1);
    } else {
      document.getElementById('groom-wizard').classList.remove('hidden');
      hideMsg('groom-msg');
      setGroomStep(1);
    }
  }

  // ==================== 住宿步驟 ====================
  function setAccomStep(n) {
    for (let i = 1; i <= 3; i++) {
      document.getElementById(`accom-s${i}`).classList.toggle('hidden', i !== n);
      const dot = document.getElementById(`accom-dot-${i}`);
      if (dot) {
        dot.classList.toggle('active', i <= n);
        dot.classList.toggle('done', i < n);
      }
    }
  }

  async function checkAccomAvailability() {
    hideMsg('accom-msg');

    const petIds   = getChecked('[name="accom-pet"]');
    const checkIn  = document.getElementById('accom-checkIn').value;
    const checkOut = document.getElementById('accom-checkOut').value;
    const roomType = document.querySelector('[name="accom-room"]:checked')?.value;

    if (!petIds.length)      return showMsg('accom-msg', 'error', '請選擇至少一隻寵物');
    if (!checkIn)            return showMsg('accom-msg', 'error', '請填寫入住日期');
    if (!checkOut)           return showMsg('accom-msg', 'error', '請填寫退房日期');
    if (checkIn >= checkOut) return showMsg('accom-msg', 'error', '退房日期須晚於入住日期');
    if (!roomType)           return showMsg('accom-msg', 'error', '請選擇房型');

    // 疫苗驗證（以退房日為基準）
    const vaccOk = await validateVaccines(petIds, checkOut, 'accom-msg');
    if (!vaccOk) return;

    // 查詢可用房間
    try {
      const res = await fetch(
        `${API_BASE}/api/booking/rooms/available?checkIn=${checkIn}&checkOut=${checkOut}&roomType=${encodeURIComponent(roomType)}`,
        { headers: authHeaders() }
      );
      if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { _res: res });
      const data = await res.json();

      accomData      = { petIds, checkIn, checkOut, roomType, notes: document.getElementById('accom-notes').value };
      accomAvailable = data.available;
      currentQty     = 1;
      document.getElementById('accom-qty').textContent = '1';

      const resultEl = document.getElementById('accom-avail-result');
      const nextBtn  = document.getElementById('accom-next-btn');
      const qtyWrap  = document.getElementById('accom-qty-wrap');

      if (data.available <= 0) {
        resultEl.innerHTML = `<div class="avail-none"><span>😔</span><p>所選日期的 <strong>${roomType}</strong> 已無空房，請選擇其他時段或房型</p></div>`;
        qtyWrap.classList.add('hidden');
        if (nextBtn) nextBtn.style.display = 'none';
      } else {
        resultEl.innerHTML = `<div class="avail-ok"><span>✅</span><p><strong>${roomType}</strong> 尚有 <strong>${data.available}</strong> 間可預約</p></div>`;
        qtyWrap.classList.remove('hidden');
        if (nextBtn) nextBtn.style.display = '';
      }
      setAccomStep(2);
    } catch (err) {
      logError('checkAccomAvailability', err, err._res);
      showMsg('accom-msg', 'error', '系統繁忙或存取錯誤');
    }
  }

  function changeQty(delta) {
    const next = currentQty + delta;
    if (next < 1 || next > accomAvailable) return;
    currentQty = next;
    document.getElementById('accom-qty').textContent = currentQty;
  }

  function goAccomConfirm() {
    accomData.quantity = currentQty;
    document.getElementById('accom-confirm-card').innerHTML = buildAccomConfirm();
    setAccomStep(3);
  }

  function buildAccomConfirm() {
    const days = Math.ceil((new Date(accomData.checkOut) - new Date(accomData.checkIn)) / 86400000);
    const price = ROOM_PRICE[accomData.roomType] * currentQty * days;
    const petNames = petsList
      .filter(p => accomData.petIds.includes(String(p.id)))
      .map(p => p.name).join('、');

    return `
      <h3 class="conf-title">請確認預約資訊</h3>
      <div class="conf-grid">
        <div class="conf-row"><span>類型</span><span>🏠 寵物住宿</span></div>
        <div class="conf-row"><span>寵物</span><span>${petNames}</span></div>
        <div class="conf-row"><span>入住日期</span><span>${accomData.checkIn}</span></div>
        <div class="conf-row"><span>退房日期</span><span>${accomData.checkOut}</span></div>
        <div class="conf-row"><span>天數</span><span>${days} 天</span></div>
        <div class="conf-row"><span>房型</span><span>${accomData.roomType}</span></div>
        <div class="conf-row"><span>數量</span><span>${currentQty} 間</span></div>
        <div class="conf-row price-row"><span>預估費用</span><span>$${price.toLocaleString()}</span></div>
        ${accomData.notes ? `<div class="conf-row"><span>備註</span><span>${accomData.notes}</span></div>` : ''}
      </div>
      <p class="conf-note">送出後，待工作人員審核通過即完成預約</p>
    `;
  }

  async function submitAccommodation() {
    const btn = document.querySelector('#accom-s3 .btn-primary');
    btn.disabled = true;
    btn.textContent = '送出中...';
    try {
      const res = await fetch(`${API_BASE}/api/booking/accommodation`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          petIds:   accomData.petIds.map(Number),
          checkIn:  accomData.checkIn,
          checkOut: accomData.checkOut,
          roomType: accomData.roomType,
          quantity: accomData.quantity,
          notes:    accomData.notes || ''
        })
      });
      const data = await res.json();
      if (!res.ok) throw Object.assign(new Error(data.message || '提交失敗'), { _res: res });
      showSuccessScreen('accom-wizard', 'accommodation', data.totalPrice);
    } catch (err) {
      logError('submitAccommodation', err, err._res);
      document.getElementById('accom-confirm-card').insertAdjacentHTML('afterbegin',
        '<div class="bk-msg error" style="margin-bottom:12px">系統繁忙或存取錯誤，請稍後再試</div>');
    } finally {
      btn.disabled = false;
      btn.textContent = '確認送出';
    }
  }

  // ==================== 美容步驟 ====================
  function setGroomStep(n) {
    for (let i = 1; i <= 2; i++) {
      document.getElementById(`groom-s${i}`).classList.toggle('hidden', i !== n);
      const dot = document.getElementById(`groom-dot-${i}`);
      if (dot) {
        dot.classList.toggle('active', i <= n);
        dot.classList.toggle('done', i < n);
      }
    }
  }

  function selectSvcType(type) {
    currentSvcType = type;
    document.getElementById('btn-pkg').classList.toggle('active',    type === 'package');
    document.getElementById('btn-single').classList.toggle('active', type === 'addon');
    document.getElementById('pkg-section').classList.toggle('hidden',    type !== 'package');
    document.getElementById('single-section').classList.toggle('hidden', type !== 'addon');
  }

  async function checkGroomSlot() {
    hideMsg('groom-msg');

    const petIds = getChecked('[name="groom-pet"]');
    const date   = document.getElementById('groom-date').value;
    const slot   = document.getElementById('groom-slot').value;

    if (!petIds.length) return showMsg('groom-msg', 'error', '請選擇至少一隻寵物');
    if (!date)          return showMsg('groom-msg', 'error', '請填寫預約日期');
    if (!slot)          return showMsg('groom-msg', 'error', '請選擇時段');

    let packageName = null;
    let addons      = [];
    let singleSvcs  = [];

    if (currentSvcType === 'package') {
      packageName = document.querySelector('[name="pkg-select"]:checked')?.value;
      if (!packageName) return showMsg('groom-msg', 'error', '請選擇套餐');
      addons = getChecked('[name="addon-pkg"]');
    } else {
      singleSvcs = getChecked('[name="addon-single"]');
      if (!singleSvcs.length) return showMsg('groom-msg', 'error', '請至少選擇一項服務');
      const singleTotal = [...document.querySelectorAll('[name="addon-single"]:checked')]
        .reduce((sum, el) => sum + Number(el.dataset.price || 0), 0);
      if (singleTotal < 300) {
        return showMsg('groom-msg', 'warn', `單點服務最低消費為 $300，目前所選未達標準，請加選服務項目`);
      }
    }

    // 疫苗驗證（以預約日為基準）
    const vaccOk = await validateVaccines(petIds, date, 'groom-msg');
    if (!vaccOk) return;

    // 查詢時段可用性
    try {
      const res = await fetch(
        `${API_BASE}/api/booking/grooming/slots?date=${date}&timeSlot=${slot}`,
        { headers: authHeaders() }
      );
      if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { _res: res });
      const data = await res.json();

      if (!data.available) {
        return showMsg('groom-msg', 'error', '所選時段已滿，請選擇其他時段');
      }

      groomData = {
        petIds, date, timeSlot: slot, serviceType: currentSvcType,
        packageName, addons, singleSvcs,
        notes: document.getElementById('groom-notes').value
      };
      document.getElementById('groom-confirm-card').innerHTML = buildGroomConfirm();
      setGroomStep(2);
    } catch (err) {
      logError('checkGroomSlot', err, err._res);
      showMsg('groom-msg', 'error', '系統繁忙或存取錯誤');
    }
  }

  function buildGroomConfirm() {
    const petNames = petsList
      .filter(p => groomData.petIds.includes(String(p.id)))
      .map(p => p.name).join('、');

    let serviceDesc;
    if (groomData.serviceType === 'package') {
      serviceDesc = groomData.packageName +
        (groomData.addons.length ? '＋' + groomData.addons.join('、') : '');
    } else {
      serviceDesc = groomData.singleSvcs.join('、');
    }

    return `
      <h3 class="conf-title">請確認預約資訊</h3>
      <div class="conf-grid">
        <div class="conf-row"><span>類型</span><span>✂️ 寵物美容</span></div>
        <div class="conf-row"><span>寵物</span><span>${petNames}</span></div>
        <div class="conf-row"><span>日期</span><span>${groomData.date}</span></div>
        <div class="conf-row"><span>時段</span><span>${SLOT_LABEL[groomData.timeSlot]}</span></div>
        <div class="conf-row"><span>服務</span><span>${serviceDesc}</span></div>
        ${groomData.notes ? `<div class="conf-row"><span>備註</span><span>${groomData.notes}</span></div>` : ''}
      </div>
      <p class="conf-note">送出後，待工作人員審核通過即完成預約</p>
    `;
  }

  async function submitGrooming() {
    const btn = document.querySelector('#groom-s2 .btn-primary');
    btn.disabled = true;
    btn.textContent = '送出中...';
    try {
      const res = await fetch(`${API_BASE}/api/booking/grooming`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          petIds:         groomData.petIds.map(Number),
          date:           groomData.date,
          timeSlots:      [groomData.timeSlot],
          serviceType:    groomData.serviceType,
          packageName:    groomData.packageName,
          addons:         groomData.addons,
          singleServices: groomData.singleSvcs,
          notes:          groomData.notes || ''
        })
      });
      const data = await res.json();
      if (!res.ok) throw Object.assign(new Error(data.message || '提交失敗'), { _res: res });
      showSuccessScreen('groom-wizard', 'grooming', null);
    } catch (err) {
      logError('submitGrooming', err, err._res);
      document.getElementById('groom-confirm-card').insertAdjacentHTML('afterbegin',
        '<div class="bk-msg error" style="margin-bottom:12px">系統繁忙或存取錯誤，請稍後再試</div>');
    } finally {
      btn.disabled = false;
      btn.textContent = '確認送出';
    }
  }

  // ==================== 疫苗驗證 ====================
  async function validateVaccines(petIds, refDate, msgId) {
    try {
      const res = await fetch(
        `${API_BASE}/api/booking/vaccines/check?petIds=${petIds.join(',')}&refDate=${refDate}`,
        { headers: authHeaders() }
      );
      if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { _res: res });
      const data = await res.json();
      if (data.expired?.length) {
        showMsg(msgId, 'error', `以下寵物疫苗過期，請更新疫苗紀錄：${data.expired.join('、')}`);
        return false;
      }
      return true;
    } catch (err) {
      logError('validateVaccines', err, err._res);
      showMsg(msgId, 'error', '系統繁忙或存取錯誤');
      return false;
    }
  }

  // ==================== 成功畫面 ====================
  function showSuccessScreen(wizardId, type, totalPrice) {
    const el = document.getElementById(wizardId);
    const typeLabel = type === 'accommodation' ? '住宿' : '美容';
    el.innerHTML = `
      <div class="success-card">
        <div class="success-icon">🎉</div>
        <h3>預約已送出！</h3>
        <p>您的${typeLabel}預約已提交<br>請等待工作人員審核通知</p>
        ${totalPrice ? `<p class="success-price">預估費用：<strong>$${Number(totalPrice).toLocaleString()}</strong></p>` : ''}
        <div class="success-btns">
          <button class="btn btn-primary" onclick="switchBkTab('history')">查看預約紀錄</button>
          <button class="btn btn-outline" onclick="loadModule('booking')">繼續預約</button>
        </div>
      </div>
    `;
  }

  // ==================== 預約紀錄 ====================
  async function loadHistory() {
    const list = document.getElementById('history-list');
    if (!list) return;
    list.innerHTML = '<p class="empty-hint">載入中...</p>';
    try {
      const res = await fetch(`${API_BASE}/api/booking/reservations`, { headers: authHeaders() });
      if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { _res: res });
      window._bkHistory = await res.json();
      filterHistory();
    } catch (err) {
      logError('loadHistory', err, err._res);
      list.innerHTML = '<p class="empty-hint" style="color:#c62828">載入失敗，請重試</p>';
    }
  }

  function filterHistory() {
    const list = document.getElementById('history-list');
    if (!list || !window._bkHistory) return;
    const sf = document.getElementById('filter-status')?.value || '';
    const tf = document.getElementById('filter-type')?.value   || '';
    let data = window._bkHistory;
    if (sf) data = data.filter(r => r.status === sf);
    if (tf) data = data.filter(r => r.type   === tf);
    if (!data.length) {
      list.innerHTML = '<p class="empty-hint">暫無預約紀錄</p>';
      return;
    }
    list.innerHTML = data.map(r => renderHistCard(r)).join('');
  }

  function renderHistCard(r) {
    let detail = '';
    if (r.type === 'accommodation' && r.detail) {
      const d    = r.detail;
      const days = Math.ceil((new Date(d.checkOut) - new Date(d.checkIn)) / 86400000);
      detail = `
        <div class="hd-row"><span>入住日期</span><span>${d.checkIn}</span></div>
        <div class="hd-row"><span>退房日期</span><span>${d.checkOut}</span></div>
        <div class="hd-row"><span>房型</span><span>${d.roomType} × ${d.quantity} 間 / ${days} 天</span></div>
        ${d.totalPrice ? `<div class="hd-row price-row"><span>費用</span><span>$${Number(d.totalPrice).toLocaleString()}</span></div>` : ''}
      `;
    } else if (r.type === 'grooming' && r.detail?.length) {
      const g          = r.detail[0];
      const svcs       = g.services?.map(s => s.serviceName).join('、') || '—';
      const bookingDate = String(g.bookingDate || '').substring(0, 10) || '—';
      const slotLabel   = SLOT_LABEL[g.timeSlot] || g.timeSlot || '—';
      detail = `
        <div class="hd-row"><span>日期</span><span>${bookingDate}</span></div>
        <div class="hd-row"><span>時段</span><span>${slotLabel}</span></div>
        <div class="hd-row"><span>服務</span><span>${svcs}</span></div>
      `;
    }

    const typeLabel = r.type === 'accommodation' ? '🏠 住宿' : '✂️ 美容';
    const dateStr   = r.createdAt ? String(r.createdAt).substring(0, 10) : '';

    return `
      <div class="hist-card">
        <div class="hist-header">
          <span class="hist-type">${typeLabel}</span>
          <span class="hist-status ${STATUS_CLASS[r.status] || ''}">${STATUS_LABEL[r.status] || r.status}</span>
        </div>
        <div class="hist-pets">${r.petNames || '—'}</div>
        <div class="hist-detail">${detail}</div>
        ${r.notes ? `<div class="hist-notes">我的備註：${r.notes}</div>` : ''}
        ${r.receptionistNotes ? `<div class="hist-notes hist-notes-rec">📋 櫃台備註：${r.receptionistNotes}</div>` : ''}
        <div class="hist-meta"><span>#${r.id}</span><span>${dateStr}</span></div>
        ${r.status === 'pending' ? `<button class="btn-cancel-res" onclick="cancelReservation(${r.id})">取消預約</button>` : ''}
      </div>
    `;
  }

  async function cancelReservation(id) {
    if (!confirm('確定要取消此預約嗎？')) return;
    try {
      const res = await fetch(`${API_BASE}/api/booking/reservations/${id}/cancel`, {
        method: 'PATCH', headers: authHeaders()
      });
      const data = await res.json();
      if (!res.ok) throw Object.assign(new Error(data.message), { _res: res });
      loadHistory();
    } catch (err) {
      logError('cancelReservation', err, err._res);
      alert('取消失敗，請稍後再試');
    }
  }

  // ==================== 櫃台：預約審核 ====================

  async function recLoadPending() {
    const list = document.getElementById('rec-pending-list');
    if (!list) return;
    list.innerHTML = '<p class="empty-hint">載入中...</p>';
    try {
      const res  = await fetch(`${API_BASE}/api/receptionist/reservations/pending`, { headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      const countEl = document.getElementById('rec-pending-count');
      if (countEl) countEl.textContent = data.length;
      list.innerHTML = data.length
        ? data.map(r => recRenderReviewCard(r)).join('')
        : '<p class="empty-hint">目前無待審核預約</p>';
    } catch (err) {
      logError('recLoadPending', err, null);
      list.innerHTML = '<p class="empty-hint" style="color:#c62828">載入失敗，請重試</p>';
    }
  }

  function recRenderReviewCard(r) {
    const typeLabel = r.type === 'accommodation' ? '🏠 住宿' : '✂️ 美容';
    const detail    = recBuildDetail(r);
    const petsHtml  = recBuildPets(r.pets, true);
    const dateStr   = String(r.createdAt || '').substring(0, 10);
    return `
      <div class="rec-card" id="rcrd-${r.id}">
        <div class="rec-card-hd">
          <div><span class="rec-type">${typeLabel}</span><span class="rec-cid">#${r.id}</span></div>
          <span class="rec-st rst-pending">${STATUS_LABEL.pending}</span>
        </div>
        <div class="rec-owner-row">
          <span class="rec-lbl">飼主</span>
          <span>${escH(r.ownerName)} (${escH(r.ownerAccount)})</span>
          <span class="rec-phone">${escH(r.emergencyContact || '')}</span>
        </div>
        <div class="rec-sec-title">預約寵物</div>${petsHtml}
        <div class="rec-sec-title">預約內容</div>
        <div class="rec-detail">${detail}</div>
        ${r.notes ? `<div class="rec-owner-note">飼主備註：${escH(r.notes)}</div>` : ''}
        ${r.receptionistNotes ? `<div class="rec-rec-note">備註：${escH(r.receptionistNotes)}</div>` : ''}
        <div class="rec-meta">${dateStr} 提交</div>
        <div class="rec-actions">
          <button class="btn-rec btn-approve" onclick="recApprove(${r.id})">通過</button>
          <button class="btn-rec btn-reject"  onclick="recReject(${r.id})">拒絕</button>
          <button class="btn-rec btn-note"    onclick="recOpenNotes(${r.id},'${escH(r.receptionistNotes||'')}')">備註</button>
        </div>
      </div>`;
  }

  async function recApprove(id) {
    const note = recGetCardNote(id);
    await recSubmitReview(id, 'approved', note);
  }

  async function recReject(id) {
    const reason = prompt('拒絕原因（可留空）：');
    if (reason === null) return;
    await recSubmitReview(id, 'rejected', reason || recGetCardNote(id));
  }

  function recGetCardNote(id) {
    const el = document.querySelector(`#rcrd-${id} .rec-rec-note`);
    return el ? el.textContent.replace('備註：', '').trim() : '';
  }

  async function recSubmitReview(id, status, notes) {
    try {
      const res  = await fetch(`${API_BASE}/api/receptionist/reservations/${id}/review`, {
        method: 'PUT', headers: authHeaders(),
        body: JSON.stringify({ status, receptionistNotes: notes })
      });
      const data = await res.json();
      res.ok ? recLoadPending() : alert(data.message || '操作失敗');
    } catch { alert('系統錯誤，請稍後再試'); }
  }

  // ==================== 櫃台：預約清單 ====================

  function recInitList() {
    const picker = document.getElementById('rec-date-pick');
    if (picker && !picker.value) {
      picker.value = new Date().toISOString().split('T')[0];
    }
    recLoadServiceList();
  }

  async function recLoadServiceList() {
    const list   = document.getElementById('rec-service-list');
    const date   = document.getElementById('rec-date-pick')?.value   || '';
    const status = document.getElementById('rec-status-filter')?.value || 'active';
    if (!list) return;
    list.innerHTML = '<p class="empty-hint">載入中...</p>';
    try {
      const qs  = new URLSearchParams({ status });
      if (date) qs.set('date', date);
      const url  = `${API_BASE}/api/receptionist/reservations/list?${qs.toString()}`;
      const res  = await fetch(url, { headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      list.innerHTML = data.length
        ? data.map(r => recRenderServiceCard(r)).join('')
        : `<p class="empty-hint">${date ? date + ' 無符合預約' : '無符合預約'}</p>`;
    } catch (err) {
      logError('recLoadServiceList', err, null);
      list.innerHTML = '<p class="empty-hint" style="color:#c62828">載入失敗，請重試</p>';
    }
  }

  function recRenderServiceCard(r) {
    const typeLabel  = r.type === 'accommodation' ? '🏠 住宿' : '✂️ 美容';
    const detail     = recBuildDetail(r);
    const petsHtml   = recBuildPets(r.pets, false);
    const dateStr    = String(r.createdAt || '').substring(0, 10);

    // 偵測員工已通知服務完成的標記
    const staffReady = (r.receptionistNotes || '').includes('[★ 員工通知服務完成');
    const readyBadge = staffReady
      ? `<span class="rec-badge-ready">★ 待接回</span>`
      : '';

    let actionBtns = '';
    if (r.status === 'approved') {
      actionBtns = `
        <button class="btn-rec btn-checkin"    onclick="recCheckIn(${r.id})">報到</button>
        <button class="btn-rec btn-cancel-rec" onclick="recCancelRes(${r.id})">取消</button>
        <button class="btn-rec btn-note"       onclick="recOpenNotes(${r.id},'${escH(r.receptionistNotes||'')}')">備註</button>`;
    } else if (r.status === 'in_service') {
      actionBtns = `
        <button class="btn-rec btn-complete" onclick="recComplete(${r.id})">完成</button>
        <button class="btn-rec btn-note"     onclick="recOpenNotes(${r.id},'${escH(r.receptionistNotes||'')}')">備註</button>`;
    }

    return `
      <div class="rec-card${staffReady ? ' rec-card-ready' : ''}" id="rcrd-${r.id}">
        <div class="rec-card-hd">
          <div><span class="rec-type">${typeLabel}</span><span class="rec-cid">#${r.id}</span>${readyBadge}</div>
          <span class="rec-st ${STATUS_CLASS[r.status] || ''}">${STATUS_LABEL[r.status] || r.status}</span>
        </div>
        <div class="rec-owner-row">
          <span class="rec-lbl">飼主</span>
          <span>${escH(r.ownerName)} (${escH(r.ownerAccount)})</span>
          <span class="rec-phone">${escH(r.emergencyContact || '')}</span>
        </div>
        <div class="rec-sec-title">預約寵物</div>${petsHtml}
        <div class="rec-sec-title">預約內容</div>
        <div class="rec-detail">${detail}</div>
        ${r.notes ? `<div class="rec-owner-note">飼主備註：${escH(r.notes)}</div>` : ''}
        ${r.receptionistNotes ? `<div class="rec-rec-note">備註：${escH(r.receptionistNotes)}</div>` : ''}
        <div class="rec-meta">${dateStr} 提交</div>
        <div class="rec-actions">${actionBtns}</div>
      </div>`;
  }

  async function recCheckIn(id) {
    if (!confirm(`確定為預約 #${id} 辦理報到？`)) return;
    try {
      const res  = await fetch(`${API_BASE}/api/receptionist/reservations/${id}/checkin`, {
        method: 'PUT', headers: authHeaders(), body: '{}'
      });
      const data = await res.json();
      res.ok ? recLoadServiceList() : alert(data.message || '操作失敗');
    } catch { alert('系統錯誤，請稍後再試'); }
  }

  async function recComplete(id) {
    if (!confirm(`確定完成預約 #${id} 的服務？`)) return;
    try {
      const res  = await fetch(`${API_BASE}/api/receptionist/reservations/${id}/complete`, {
        method: 'PUT', headers: authHeaders(), body: '{}'
      });
      const data = await res.json();
      res.ok ? recLoadServiceList() : alert(data.message || '操作失敗');
    } catch { alert('系統錯誤，請稍後再試'); }
  }

  async function recCancelRes(id) {
    const reason = prompt('取消原因（可留空）：');
    if (reason === null) return;
    try {
      const res  = await fetch(`${API_BASE}/api/receptionist/reservations/${id}/cancel`, {
        method: 'PUT', headers: authHeaders(),
        body: JSON.stringify({ receptionistNotes: reason })
      });
      const data = await res.json();
      res.ok ? recLoadServiceList() : alert(data.message || '取消失敗');
    } catch { alert('系統錯誤，請稍後再試'); }
  }

  async function recToggleAggression(petId, currentVal) {
    const newVal = !currentVal;
    const msg    = newVal ? '標記為具攻擊性（飼主將無法更改）' : '取消攻擊性標記';
    if (!confirm(msg + '？')) return;
    try {
      const res  = await fetch(`${API_BASE}/api/receptionist/pets/${petId}/aggression`, {
        method: 'PUT', headers: authHeaders(),
        body: JSON.stringify({ isAggressive: newVal })
      });
      const data = await res.json();
      if (res.ok) {
        const activeTab = document.querySelector('.tab-btn.active')?.dataset?.tab;
        activeTab === 'review' ? recLoadPending() : recLoadServiceList();
      } else { alert(data.message || '操作失敗'); }
    } catch { alert('系統錯誤，請稍後再試'); }
  }

  // ==================== 櫃台：備註對話框 ====================

  function recOpenNotes(id, current) {
    document.getElementById('rec-notes-res-id').value = id;
    document.getElementById('rec-notes-input').value  = current || '';
    const cur = document.getElementById('rec-notes-current');
    cur.innerHTML = current
      ? `<div class="rec-note-bubble">${escH(current)}</div>`
      : '<p style="font-size:13px;color:#aaa">尚無備註</p>';
    document.getElementById('rec-notes-modal').classList.remove('hidden');
  }

  function recCloseNotes(e) {
    if (!e || e.target === document.getElementById('rec-notes-modal')) {
      document.getElementById('rec-notes-modal').classList.add('hidden');
    }
  }

  async function recSaveNotes() {
    const id    = document.getElementById('rec-notes-res-id').value;
    const notes = document.getElementById('rec-notes-input').value.trim();
    try {
      const res  = await fetch(`${API_BASE}/api/receptionist/reservations/${id}/notes`, {
        method: 'PUT', headers: authHeaders(),
        body: JSON.stringify({ receptionistNotes: notes })
      });
      const data = await res.json();
      if (res.ok) {
        recCloseNotes();
        const activeTab = document.querySelector('.tab-btn.active')?.dataset?.tab;
        activeTab === 'review' ? recLoadPending() : recLoadServiceList();
      } else { alert(data.message || '儲存失敗'); }
    } catch { alert('系統錯誤，請稍後再試'); }
  }

  // ==================== 櫃台：共用 HTML 建構 ====================

  function recBuildPets(pets, showToggle) {
    if (!pets || !pets.length) return '<p class="empty-hint" style="padding:6px 0">無寵物資料</p>';
    return pets.map(p => {
      const isAgg    = !!p.isAggressive;
      const isLocked = !!p.aggressiveLocked;
      const warn     = isAgg
        ? `<div class="rec-agg-warn">⚠️ 具攻擊性警告${isLocked ? '（已由櫃台鎖定）' : ''} — 請謹慎接客</div>`
        : '';
      const tag      = isAgg
        ? `<span class="rec-tag-agg">⚠️ 具攻擊性${isLocked ? ' 🔒' : ''}</span>`
        : `<span class="rec-tag-safe">安全</span>`;
      const toggleBtn = `<button class="btn-rec-agg ${isAgg ? 'btn-agg-off' : 'btn-agg-on'}"
          onclick="recToggleAggression(${p.id},${isAgg})">${isAgg ? '取消攻擊性' : '標記攻擊性'}</button>`;
      return `
        <div class="rec-pet-row ${isAgg ? 'rec-pet-agg' : ''}">
          ${warn}
          <div class="rec-pet-info">
            <span class="rec-pet-name">${escH(p.name)}</span>
            <span class="rec-pet-breed">${escH(p.breed)} · ${p.weight}kg</span>
            ${tag}${toggleBtn}
          </div>
        </div>`;
    }).join('');
  }

  function recBuildDetail(r) {
    if (!r.detail) return '—';
    if (r.type === 'accommodation') {
      const d  = r.detail;
      const ci = String(d.checkIn  || '').substring(0, 10);
      const co = String(d.checkOut || '').substring(0, 10);
      return `
        <div class="rec-drow"><span>房型</span><span>${escH(d.roomType || '')}</span></div>
        <div class="rec-drow"><span>數量</span><span>${d.quantity} 間</span></div>
        <div class="rec-drow"><span>入住</span><span>${ci}</span></div>
        <div class="rec-drow"><span>退房</span><span>${co}</span></div>
        ${d.totalPrice ? `<div class="rec-drow"><span>金額</span><span>NT$ ${Number(d.totalPrice).toLocaleString()}</span></div>` : ''}`;
    }
    return (Array.isArray(r.detail) ? r.detail : []).map(g => {
      const svcs = (g.services || []).map(s => escH(s.serviceName)).join('、');
      return `
        <div class="rec-drow"><span>日期</span><span>${String(g.bookingDate||'').substring(0,10)}</span></div>
        <div class="rec-drow"><span>時段</span><span>${SLOT_LABEL[g.timeSlot] || g.timeSlot}</span></div>
        <div class="rec-drow"><span>服務</span><span>${svcs||'—'}</span></div>`;
    }).join('<div class="rec-drow-sep"></div>') || '—';
  }

  function escH(s) {
    return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  // ==================== 套餐加點過濾 ====================
  function filterAddonsByPackage(pkgName) {
    // 從套餐名稱的括號中解析已含項目，例：「基礎美容（洗澡+吹乾+修剪毛）」→ ['洗澡','吹乾','修剪毛']
    const match = pkgName.match(/[（(]([^）)]+)[）)]/);
    const included = match ? match[1].split('+').map(s => s.trim()) : [];

    const el = document.getElementById('addon-pkg-list');
    if (!el) return;
    el.querySelectorAll('.svc-option').forEach(opt => {
      const name = opt.querySelector('.svc-n')?.textContent?.trim();
      const hide = included.includes(name);
      opt.style.display = hide ? 'none' : '';
      if (hide) {
        const cb = opt.querySelector('input[type="checkbox"]');
        if (cb) { cb.checked = false; opt.classList.remove('selected'); }
      }
    });
  }

  // ==================== 工具 ====================
  function getChecked(selector) {
    return [...document.querySelectorAll(selector)]
      .filter(e => e.checked)
      .map(e => e.value);
  }

  // ==================== 掛載到 window ====================
  window.switchBkTab            = switchBkTab;
  window.resetWizard            = resetWizard;
  window.startWizard            = startWizard;
  window.setAccomStep           = setAccomStep;
  window.checkAccomAvailability = checkAccomAvailability;
  window.changeQty              = changeQty;
  window.goAccomConfirm         = goAccomConfirm;
  window.submitAccommodation    = submitAccommodation;
  window.selectSvcType          = selectSvcType;
  window.setGroomStep           = setGroomStep;
  window.checkGroomSlot         = checkGroomSlot;
  window.submitGrooming         = submitGrooming;
  window.filterHistory          = filterHistory;
  window.cancelReservation      = cancelReservation;
  // 櫃台專用
  window.recLoadPending         = recLoadPending;
  window.recLoadServiceList     = recLoadServiceList;
  window.recApprove             = recApprove;
  window.recReject              = recReject;
  window.recCheckIn             = recCheckIn;
  window.recComplete            = recComplete;
  window.recCancelRes           = recCancelRes;
  window.recToggleAggression    = recToggleAggression;
  window.recOpenNotes           = recOpenNotes;
  window.recCloseNotes          = recCloseNotes;
  window.recSaveNotes           = recSaveNotes;

  init();
})();
