// ==================== 模組配置 ====================
const modules = {
  login: {
    name: '登入',
    path: 'login/login.html',
    requireAuth: false,
    showInSidebar: false,
    icon: '🔐'
  },
  account: {
    name: '帳號管理',
    path: 'account-management/account.html',
    requireAuth: true,
    showInSidebar: false,
    icon: '👤'
  },
  booking: {
    name: '線上預約',
    path: 'booking-management/booking.html',
    requireAuth: true,
    showInSidebar: false,
    icon: '📅'
  },
  service: {
    name: '服務管理',
    path: 'service-management/service.html',
    requireAuth: true,
    icon: '🔧'
  },
  system: {
    name: '系統管理',
    path: 'system-management/system.html',
    requireAuth: true,
    adminOnly: true,
    icon: '⚙️'
  },
  notification: {
    name: '通知管理',
    path: 'notification/notification.html',
    requireAuth: true,
    showInSidebar: false,
    icon: '🔔'
  }
};

let currentModule = null;
let currentUser = null;

// 輪播狀態
let slideIndex = 0;
let slideTimer = null;
let totalSlides = 0;

// ==================== 初始化 ====================
document.addEventListener('DOMContentLoaded', async function () {
  checkAuthStatus();
  initNavbar();
  updateUserSection();
  updateSidebar();
  setupEventListeners();

  // 預設顯示首頁
  showPublicPage('home');

  window.addEventListener('userLoggedIn', function () {
    currentUser = getCurrentUser();
    updateUserSection();
    updateSidebar();
    initNavbar();
    if (currentUser && currentUser.role === 'receptionist') {
      goToBookingTab('review');
    } else if (currentUser && (currentUser.role === 'groomer' || currentUser.role === 'staff')) {
      loadModule('service');
    } else {
      showPublicPage('home');
    }
  });

  window.addEventListener('userLoggedOut', function () {
    currentUser = null;
    updateUserSection();
    updateSidebar();
    initNavbar();
    showPublicPage('home');
  });
});

// ==================== 認證管理 ====================
function checkAuthStatus() {
  const token = getAuthToken();
  const user = getCurrentUser();
  if (token && user) {
    currentUser = user;
  }
}

// ==================== 公開頁面導航 ====================
function showPublicPage(pageId) {
  document.getElementById('publicContent').classList.remove('hidden');
  document.getElementById('appContent').classList.add('hidden');

  document.querySelectorAll('.public-page').forEach(p => {
    p.classList.add('hidden');
  });

  const target = document.getElementById(pageId);
  if (target) {
    target.classList.remove('hidden');
  }

  currentModule = null;
  updateNavbarActive(pageId);
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (pageId === 'home') {
    startCarousel();
  } else {
    stopCarousel();
  }
}

async function goToBooking() {
  await loadModule(currentUser ? 'booking' : 'login');
  if (currentUser && window.switchBkTab) window.switchBkTab('new');
}

async function goToBookingHistory() {
  await loadModule(currentUser ? 'booking' : 'login');
  if (currentUser && window.switchBkTab) window.switchBkTab('history');
}

// ==================== 輪播 ====================
function startCarousel() {
  const slides = document.querySelectorAll('.slide');
  totalSlides = slides.length;
  if (totalSlides === 0) return;

  buildDots();
  goToSlide(0);
  stopCarousel();
  slideTimer = setInterval(nextSlide, 4000);
}

function stopCarousel() {
  if (slideTimer) {
    clearInterval(slideTimer);
    slideTimer = null;
  }
}

function buildDots() {
  const dotsContainer = document.getElementById('carouselDots');
  if (!dotsContainer) return;
  dotsContainer.innerHTML = '';
  for (let i = 0; i < totalSlides; i++) {
    const dot = document.createElement('span');
    dot.className = 'carousel-dot' + (i === 0 ? ' active' : '');
    dot.onclick = () => goToSlide(i);
    dotsContainer.appendChild(dot);
  }
}

function goToSlide(index) {
  const slides = document.querySelectorAll('.slide');
  const dots = document.querySelectorAll('.carousel-dot');
  if (slides.length === 0) return;

  slides.forEach(s => s.classList.remove('active'));
  dots.forEach(d => d.classList.remove('active'));

  slideIndex = (index + totalSlides) % totalSlides;
  slides[slideIndex].classList.add('active');
  if (dots[slideIndex]) dots[slideIndex].classList.add('active');
}

function nextSlide() {
  goToSlide(slideIndex + 1);
}

function prevSlide() {
  goToSlide(slideIndex - 1);
  // 手動切換後重置計時器
  stopCarousel();
  slideTimer = setInterval(nextSlide, 4000);
}

// ==================== 手風琴 ====================
function toggleAccordion(header) {
  const body = header.nextElementSibling;
  const isOpen = header.classList.contains('open');

  // 收合同一個 accordion 內所有展開項
  const accordion = header.closest('.accordion');
  if (accordion) {
    accordion.querySelectorAll('.accordion-header.open').forEach(h => {
      h.classList.remove('open');
      const b = h.nextElementSibling;
      if (b && b.classList.contains('accordion-body')) {
        b.classList.remove('show');
      }
    });
  }

  if (!isOpen && body && body.classList.contains('accordion-body')) {
    header.classList.add('open');
    body.classList.add('show');
  }
}

// ==================== 導航欄 ====================
function initNavbar() {
  const navbar = document.getElementById('navbarMenu');
  if (!navbar) return;

  navbar.innerHTML = `
    <li><a class="nav-link" onclick="showPublicPage('home')">關於我們</a></li>
    <li><a class="nav-link" onclick="showPublicPage('hotel')">寵物住宿</a></li>
    <li><a class="nav-link" onclick="showPublicPage('grooming')">寵物美容</a></li>
    <li><a class="nav-link" onclick="goToBooking()">線上預約</a></li>
  `;
}

function updateNavbarActive(activeKey) {
  const map = { home: '關於我們', hotel: '寵物住宿', grooming: '寵物美容', booking: '線上預約' };
  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.remove('active');
    if (map[activeKey] && link.textContent.trim() === map[activeKey]) {
      link.classList.add('active');
    }
  });
}

// ==================== 使用者區塊 ====================
function updateUserSection() {
  const userSection = document.getElementById('userSection');
  if (!userSection) return;

  if (currentUser) {
    const userName = currentUser.name || '使用者';
    const initial = userName.charAt(0).toUpperCase();
    const role = currentUser.role || 'owner';

    let dropdownItems = '';
    if (role === 'admin') {
      dropdownItems = `
        <a onclick="loadModule('account')">👤 帳號管理</a>
        <a onclick="loadModule('system')">⚙️ 系統管理</a>
        <hr>
        <a onclick="handleLogout()" class="logout-link">🚪 登出</a>
      `;
    } else if (role === 'receptionist') {
      dropdownItems = `
        <a onclick="loadModule('account')">👤 帳號管理</a>
        <a onclick="goToBookingTab('review')">📋 預約審核</a>
        <a onclick="goToBookingTab('list')">📅 預約清單</a>
        <a onclick="loadModule('notification')">🔔 通知紀錄</a>
        <hr>
        <a onclick="handleLogout()" class="logout-link">🚪 登出</a>
      `;
    } else if (role === 'groomer' || role === 'staff') {
      dropdownItems = `
        <a onclick="loadModule('account')">👤 帳號管理</a>
        <a onclick="loadModule('service')">📋 服務紀錄</a>
        <a onclick="loadModule('notification')">🔔 服務通知</a>
        <hr>
        <a onclick="handleLogout()" class="logout-link">🚪 登出</a>
      `;
    } else {
      dropdownItems = `
        <a onclick="loadModule('account')">🏠 管理中心</a>
        <a onclick="goToBookingHistory()">📅 預約紀錄</a>
        <a onclick="loadModule('service')">📖 萌寵日誌</a>
        <hr>
        <a onclick="handleLogout()" class="logout-link">🚪 登出</a>
      `;
    }

    userSection.innerHTML = `
      <div class="user-dropdown-wrapper" onclick="toggleUserDropdown(event)">
        <div class="user-avatar">${initial}</div>
        <span class="user-name">${userName}</span>
        <span class="dropdown-arrow">▾</span>
        <div class="user-dropdown hidden" id="userDropdown">
          ${dropdownItems}
        </div>
      </div>
    `;
  } else {
    userSection.innerHTML = `
      <button class="login-btn" onclick="loadModule('login')">
        <img src="images/login.png" class="login-icon" alt="">
        <span>登入</span>
      </button>
    `;
  }
}

function toggleUserDropdown(e) {
  e.stopPropagation();
  const dropdown = document.getElementById('userDropdown');
  if (dropdown) {
    dropdown.classList.toggle('hidden');
  }
}

document.addEventListener('click', function () {
  const dropdown = document.getElementById('userDropdown');
  if (dropdown) dropdown.classList.add('hidden');
});

// ==================== 側邊欄 ====================
function initSidebar() {
  const sidebar = document.getElementById('sidebar');
  const sidebarMenu = document.getElementById('sidebarMenu');
  if (!sidebar) return;

  if (!currentUser) {
    sidebar.style.display = 'none';
    return;
  }

  let html = '';
  for (const [key, mod] of Object.entries(modules)) {
    if (mod.showInSidebar === false) continue;
    if (mod.requireAuth && !currentUser) continue;
    if (mod.adminOnly && !isAdmin()) continue;
    html += `
      <div class="sidebar-menu-item" onclick="loadModule('${key}')">
        <span>${mod.icon} ${mod.name}</span>
      </div>
    `;
  }
  if (!html) {
    sidebar.style.display = 'none';
    return;
  }
  sidebar.style.display = 'block';
  sidebarMenu.innerHTML = html;
}

function updateSidebar() {
  initSidebar();
}

// ==================== 登出 ====================
async function handleLogout() {
  try {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + localStorage.getItem('authToken') }
    });
  } catch (_) {
    // 網路錯誤不阻擋本地登出
  }
  localStorage.removeItem('currentUser');
  localStorage.removeItem('authToken');
  currentUser = null;
  window.dispatchEvent(new Event('userLoggedOut'));
  showSuccess('已登出');
}

// ==================== 模組加載 ====================
async function loadModule(moduleKey) {
  if (!modules[moduleKey]) {
    showError('模組不存在');
    return;
  }

  const mod = modules[moduleKey];

  if (mod.requireAuth && !currentUser) {
    showWarning('請先登入');
    loadModule('login');
    return;
  }

  if (mod.adminOnly && !isAdmin()) {
    showError('只有管理員可以訪問此模組');
    return;
  }

  if (mod.roles && !mod.roles.includes(currentUser?.role)) {
    showError('您沒有此頁面的存取權限');
    return;
  }

  // 切換到模組內容區
  document.getElementById('publicContent').classList.add('hidden');
  document.getElementById('appContent').classList.remove('hidden');
  stopCarousel();

  updateNavbarActive(moduleKey);

  try {
    const response = await fetch(`./${mod.path}?v=` + Date.now());
    if (response.ok) {
      const html = await response.text();
      const container = document.getElementById('moduleContainer');
      container.innerHTML = html;

      await loadScript(`./${mod.path.replace('.html', '.js')}`);
      await loadCSS(`./${mod.path.replace('.html', '.css')}`);

      currentModule = moduleKey;
      updateSidebarActive(moduleKey);
    } else {
      showError('無法加載模組');
    }
  } catch (error) {
    console.error('加載模組失敗:', error);
    if (location.protocol === 'file:') {
      const container = document.getElementById('moduleContainer');
      if (container) {
        container.innerHTML = `
          <div style="text-align:center;padding:60px 20px;color:#9d6d45;">
            <div style="font-size:48px;margin-bottom:16px;">🖥️</div>
            <h3 style="margin-bottom:10px;">請使用本地伺服器開啟</h3>
            <p style="color:#888;line-height:1.8;">
              直接以 file:// 開啟時，瀏覽器會封鎖動態載入功能。<br>
              請使用 <strong>VS Code Live Server</strong> 或 <strong>python -m http.server</strong> 啟動後再操作。
            </p>
          </div>`;
      }
    } else {
      showError('加載模組失敗: ' + error.message);
    }
  }
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src + '?v=' + Date.now();
    script.onload = resolve;
    script.onerror = reject;
    document.body.appendChild(script);
  });
}

function loadCSS(href) {
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href + '?v=' + Date.now();
    link.onload = resolve;
    link.onerror = reject;
    document.head.appendChild(link);
  });
}

// ==================== UI 更新 ====================
function updateSidebarActive(moduleKey) {
  document.querySelectorAll('.sidebar-menu-item').forEach(item => {
    item.classList.remove('active');
    if (item.textContent.includes(modules[moduleKey]?.name)) {
      item.classList.add('active');
    }
  });
}

// ==================== 事件監聽器 ====================
function setupEventListeners() {
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeLightbox();
    }
    if (e.ctrlKey && e.key === 'l' && currentUser) {
      handleLogout();
    }
  });
}

// ==================== Lightbox ====================
function openLightbox(src, caption) {
  const lb = document.getElementById('lightbox');
  const img = document.getElementById('lightboxImg');
  const cap = document.getElementById('lightboxCaption');
  img.src = src;
  cap.textContent = caption || '';
  lb.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  const lb = document.getElementById('lightbox');
  lb.classList.remove('active');
  document.body.style.overflow = '';
}

function closeLightboxBackdrop(e) {
  if (e.target === document.getElementById('lightbox')) {
    closeLightbox();
  }
}

// ==================== 預約分頁導航 ====================
async function goToBookingTab(tab) {
  await loadModule('booking');
  if (window.switchBkTab) window.switchBkTab(tab);
}

// ==================== 全局暴露 ====================
window.loadModule = loadModule;
window.goToBookingTab = goToBookingTab;
window.handleLogout = handleLogout;
window.showPublicPage = showPublicPage;
window.goToBooking = goToBooking;
window.goToBookingHistory = goToBookingHistory;
window.nextSlide = nextSlide;
window.prevSlide = prevSlide;
window.toggleAccordion = toggleAccordion;
window.toggleUserDropdown = toggleUserDropdown;
window.openLightbox = openLightbox;
window.closeLightbox = closeLightbox;
window.closeLightboxBackdrop = closeLightboxBackdrop;

console.log('Paw-fect 應用程式已初始化');
