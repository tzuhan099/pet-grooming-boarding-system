(function () {
  'use strict';

  const API = typeof API_BASE !== 'undefined' ? API_BASE : 'http://localhost:3000';
  const PAGE_SIZE = 20;
  let _page = 1;
  let _total = 0;
  let _filterType = '';
  let _filterDate = '';

  // ==================== 初始化 ====================
  (function init() {
    ntfLoad();
  })();

  // ==================== 載入郵件紀錄 ====================
  async function ntfLoad() {
    _page = 1;
    await ntfFetch();
  }

  async function ntfFetch() {
    const list   = document.getElementById('ntf-list');
    const pager  = document.getElementById('ntf-pager');
    const stats  = document.getElementById('ntf-stats');
    if (!list) return;

    list.innerHTML = '<p class="ntf-empty">載入中...</p>';
    if (pager) pager.classList.add('hidden');
    if (stats) stats.classList.add('hidden');

    try {
      const token = localStorage.getItem('authToken');
      const qs = new URLSearchParams({
        page: _page,
        limit: PAGE_SIZE,
        ...(  _filterType ? { type: _filterType } : {}),
      }).toString();

      const res = await fetch(`${API}/api/notification/email-logs?${qs}`, {
        headers: { 'Authorization': 'Bearer ' + token }
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        list.innerHTML = `<p class="ntf-empty ntf-error">${escH(data.message || '載入失敗，請重新整理')}</p>`;
        return;
      }

      const { logs, total } = await res.json();
      _total = total;

      // 前端再套日期篩選（後端未做日期篩選）
      const filtered = _filterDate
        ? logs.filter(l => (l.sentAt || '').slice(0, 10) === _filterDate)
        : logs;

      if (!filtered.length) {
        list.innerHTML = '<p class="ntf-empty">目前沒有已發送的郵件紀錄</p>';
        return;
      }

      // 統計
      if (stats) {
        const completeCount = filtered.filter(l => l.type === 'service_complete').length;
        const incidentCount = filtered.filter(l => l.type === 'incident').length;
        stats.textContent = `本頁：服務完成 ${completeCount} 封 | 異常狀況 ${incidentCount} 封`;
        stats.classList.remove('hidden');
      }

      list.innerHTML = filtered.map(log => ntfRenderLog(log)).join('');

      // 分頁
      const totalPages = Math.ceil(total / PAGE_SIZE);
      if (pager && totalPages > 1) {
        pager.classList.remove('hidden');
        pager.innerHTML = `
          <button class="ntf-pager-btn" ${_page <= 1 ? 'disabled' : ''}
            onclick="ntfChangePage(${_page - 1})">&#8592; 上一頁</button>
          <span class="ntf-pager-info">第 ${_page} / ${totalPages} 頁（共 ${total} 筆）</span>
          <button class="ntf-pager-btn" ${_page >= totalPages ? 'disabled' : ''}
            onclick="ntfChangePage(${_page + 1})">下一頁 &#8594;</button>
        `;
      }
    } catch (err) {
      console.error('[ntfFetch]', err);
      list.innerHTML = '<p class="ntf-empty ntf-error">載入失敗，請重新整理</p>';
    }
  }

  function ntfRenderLog(log) {
    const isIncident = log.type === 'incident';
    const typeLabel  = isIncident ? '⚠️ 異常狀況' : '✅ 服務完成';
    const typeCls    = isIncident ? 'ntf-badge-incident' : 'ntf-badge-complete';
    const sentAt     = log.sentAt ? new Date(log.sentAt).toLocaleString('zh-TW') : '-';

    return `
      <div class="ntf-item ${isIncident ? 'ntf-item-incident' : ''}">
        <div class="ntf-item-header">
          <span class="ntf-badge ${typeCls}">${typeLabel}</span>
          <span class="ntf-subject">${escH(log.subject)}</span>
        </div>
        <div class="ntf-item-meta">
          <span>收件人：${escH(log.toName)} &lt;${escH(log.toEmail)}&gt;</span>
          ${log.reservationId ? `<span>訂單 #${log.reservationId}</span>` : ''}
          <span class="ntf-sent-at">${sentAt}</span>
        </div>
        <button class="ntf-btn-view" onclick="ntfViewEmail(${log.id})">查看內容</button>
      </div>
    `;
  }

  // ==================== 篩選 ====================
  function ntfApplyFilter() {
    _filterType = document.getElementById('ntf-type-filter')?.value || '';
    _filterDate = document.getElementById('ntf-date-filter')?.value || '';
    _page = 1;
    ntfFetch();
  }

  function ntfClearFilters() {
    const typeEl = document.getElementById('ntf-type-filter');
    const dateEl = document.getElementById('ntf-date-filter');
    if (typeEl) typeEl.value = '';
    if (dateEl) dateEl.value = '';
    _filterType = '';
    _filterDate = '';
    _page = 1;
    ntfFetch();
  }

  // ==================== 分頁 ====================
  function ntfChangePage(page) {
    _page = page;
    ntfFetch();
    document.getElementById('notificationPage')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ==================== 查看郵件內文 ====================
  async function ntfViewEmail(id) {
    try {
      const token = localStorage.getItem('authToken');
      const res = await fetch(`${API}/api/notification/email-logs/${id}`, {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (!res.ok) { alert('載入失敗'); return; }
      const log = await res.json();

      document.getElementById('ntf-modal-subject').textContent = log.subject;
      const sentAt = log.sentAt ? new Date(log.sentAt).toLocaleString('zh-TW') : '-';
      document.getElementById('ntf-modal-meta').textContent =
        `收件人：${log.toName} <${log.toEmail}>　發送時間：${sentAt}`;
      document.getElementById('ntf-modal-body').innerHTML = log.body;
      document.getElementById('ntf-modal-bd').classList.remove('hidden');
    } catch (err) {
      console.error('[ntfViewEmail]', err);
      alert('載入失敗，請稍後再試');
    }
  }

  function ntfCloseModal(event) {
    const bd = document.getElementById('ntf-modal-bd');
    if (!event || event.target === bd) {
      bd.classList.add('hidden');
    }
  }

  // ==================== 工具 ====================
  function escH(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==================== 全域暴露 ====================
  window.ntfLoad         = ntfLoad;
  window.ntfApplyFilter  = ntfApplyFilter;
  window.ntfClearFilters = ntfClearFilters;
  window.ntfChangePage   = ntfChangePage;
  window.ntfViewEmail    = ntfViewEmail;
  window.ntfCloseModal   = ntfCloseModal;

})();
