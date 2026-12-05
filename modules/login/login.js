// ==================== 登入模組 ====================

function switchToLogin() {
  document.getElementById('loginForm-container').classList.add('active');
  document.getElementById('registerForm-container').classList.remove('active');
}

function switchToRegister() {
  document.getElementById('loginForm-container').classList.remove('active');
  document.getElementById('registerForm-container').classList.add('active');
}

function goHome() {
  if (window.showPublicPage) {
    window.showPublicPage('home');
  }
}

async function handleLogin(event) {
  event.preventDefault();

  const account = document.getElementById('loginUserId').value.trim();
  const password = document.getElementById('loginPassword').value.trim();

  if (!account || !password) {
    alert('請填寫帳號和密碼');
    return;
  }

  const btn = event.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = '登入中...';

  try {
    const response = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account, password })
    });

    const data = await response.json();

    if (response.ok) {
      localStorage.setItem('currentUser', JSON.stringify(data.user));
      localStorage.setItem('authToken', data.token);
      document.getElementById('loginForm').reset();
      window.dispatchEvent(new CustomEvent('userLoggedIn', { detail: data.user }));
    } else {
      alert(data.message || '登入失敗，請檢查帳號密碼');
    }
  } catch (error) {
    console.error('登入錯誤:', error);
    alert('無法連線至伺服器，請確認後端是否啟動');
  } finally {
    btn.disabled = false;
    btn.textContent = '登入';
  }
}

async function handleRegister(event) {
  event.preventDefault();

  const account          = document.getElementById('regUserId').value.trim();
  const name             = document.getElementById('regName').value.trim();
  const password         = document.getElementById('regPassword').value.trim();
  const email            = document.getElementById('regEmail').value.trim();
  const emergencyContact = document.getElementById('regEmergencyContact').value.trim();

  if (!account || !name || !password || !email || !emergencyContact) {
    alert('請填寫所有欄位');
    return;
  }
  if (password.length < 8) {
    alert('密碼至少需要 8 位');
    return;
  }
  if (!isValidEmail(email)) {
    alert('請輸入有效的 Email');
    return;
  }

  const btn = event.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = '註冊中...';

  try {
    const response = await fetch(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account, name, password, email, emergencyContact })
    });

    const data = await response.json();

    if (response.ok) {
      alert('註冊成功！請登入');
      document.getElementById('registerForm').reset();
      switchToLogin();
    } else {
      alert(data.message || '註冊失敗，可能帳號已存在');
    }
  } catch (error) {
    console.error('註冊錯誤:', error);
    alert('無法連線至伺服器，請確認後端是否啟動');
  } finally {
    btn.disabled = false;
    btn.textContent = '註冊';
  }
}

async function handleLogout() {
  try {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + localStorage.getItem('authToken')
      }
    });
  } catch (error) {
    console.error('登出錯誤:', error);
  } finally {
    // 無論 API 成敗都清除本地狀態
    localStorage.removeItem('currentUser');
    localStorage.removeItem('authToken');
    window.dispatchEvent(new CustomEvent('userLoggedOut'));
  }
}

// ==================== 初始化 ====================
// 模組以動態注入方式載入，DOMContentLoaded 已觸發，直接綁定
(function initLoginModule() {
  const loginForm = document.getElementById('loginForm');
  if (loginForm) loginForm.addEventListener('submit', handleLogin);

  const registerForm = document.getElementById('registerForm');
  if (registerForm) registerForm.addEventListener('submit', handleRegister);
})();
