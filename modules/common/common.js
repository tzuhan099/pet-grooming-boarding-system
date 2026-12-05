// ==================== 公共工具函數 ====================

const API_BASE = localStorage.getItem('API_BASE') || 'http://localhost:3000';

/**
 * 驗證電子郵件格式
 */
function isValidEmail(email) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * 驗證電話號碼格式
 */
function isValidPhone(phone) {
  const phoneRegex = /^[\d\-\+\(\)\s]{10,}$/;
  return phoneRegex.test(phone);
}

/**
 * 格式化日期時間
 */
function formatDateTime(dateString) {
  if (!dateString) return '-';
  try {
    const date = new Date(dateString);
    return date.toLocaleString('zh-Hant-TW', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (error) {
    return dateString;
  }
}

/**
 * 格式化日期
 */
function formatDate(dateString) {
  if (!dateString) return '-';
  try {
    const date = new Date(dateString);
    return date.toLocaleString('zh-Hant-TW', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  } catch (error) {
    return dateString;
  }
}

/**
 * 格式化時間
 */
function formatTime(dateString) {
  if (!dateString) return '-';
  try {
    const date = new Date(dateString);
    return date.toLocaleString('zh-Hant-TW', {
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (error) {
    return dateString;
  }
}

/**
 * 字符串截斷
 */
function truncateString(str, length = 50) {
  if (!str) return '';
  return str.length > length ? str.substring(0, length) + '...' : str;
}

/**
 * 深度複製物件
 */
function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * 檢查登入狀態
 */
function isLoggedIn() {
  const currentUser = localStorage.getItem('currentUser');
  const authToken = localStorage.getItem('authToken');
  return !!(currentUser && authToken);
}

/**
 * 取得當前使用者
 */
function getCurrentUser() {
  const userJson = localStorage.getItem('currentUser');
  if (userJson) {
    try {
      return JSON.parse(userJson);
    } catch (error) {
      return null;
    }
  }
  return null;
}

/**
 * 取得認證Token
 */
function getAuthToken() {
  return localStorage.getItem('authToken');
}

/**
 * 檢查使用者權限
 */
function hasPermission(permission) {
  const user = getCurrentUser();
  if (!user || !user.permissions) return false;
  return user.permissions.includes(permission);
}

/**
 * 檢查是否為管理員
 */
function isAdmin() {
  const user = getCurrentUser();
  return user && user.role === 'admin';
}

/**
 * 顯示加載中提示
 */
function showLoading(message = '加載中...') {
  // 可擴展為顯示加載動畫
  console.log(message);
}

/**
 * 隱藏加載提示
 */
function hideLoading() {
  // 可擴展為隱藏加載動畫
}

/**
 * 顯示成功提示
 */
function showSuccess(message) {
  alert('✓ ' + message);
}

/**
 * 顯示錯誤提示
 */
function showError(message) {
  alert('✗ ' + message);
}

/**
 * 顯示警告提示
 */
function showWarning(message) {
  alert('⚠ ' + message);
}

/**
 * 延遲函數
 */
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * 節流函數
 */
function throttle(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * 防抖函數
 */
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * 取得URL查詢參數
 */
function getQueryParam(param) {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get(param);
}

/**
 * 檢查網路連線
 */
async function checkConnection() {
  try {
    const response = await fetch(`${API_BASE}/api/health`, {
      method: 'GET',
      cache: 'no-cache'
    });
    return response.ok;
  } catch (error) {
    return false;
  }
}

/**
 * 安全的JSON序列化
 */
function safeStringify(obj) {
  try {
    return JSON.stringify(obj);
  } catch (error) {
    console.error('JSON序列化失敗:', error);
    return '{}';
  }
}

/**
 * API呼叫封裝
 */
async function apiCall(endpoint, method = 'GET', data = null) {
  const token = getAuthToken();
  const options = {
    method: method,
    headers: {
      'Content-Type': 'application/json'
    }
  };
  
  if (token) {
    options.headers['Authorization'] = 'Bearer ' + token;
  }
  
  if (data) {
    options.body = JSON.stringify(data);
  }
  
  try {
    const response = await fetch(endpoint, options);
    const result = await response.json();
    
    if (response.ok) {
      return { success: true, data: result };
    } else {
      return { success: false, error: result.message || '請求失敗' };
    }
  } catch (error) {
    console.error('API呼叫失敗:', error);
    return { success: false, error: '網路錯誤' };
  }
}

/**
 * 全局錯誤處理
 */
window.addEventListener('error', function(event) {
  console.error('全局錯誤:', event.error);
  // 可以發送錯誤日誌到伺服器
});

/**
 * 全局未捕獲Promise拒絕處理
 */
window.addEventListener('unhandledrejection', function(event) {
  console.error('未捕獲的Promise拒絕:', event.reason);
});

/**
 * 初始化應用程式
 */
document.addEventListener('DOMContentLoaded', function() {
  // 檢查登入狀態
  if (!isLoggedIn()) {
    console.log('使用者未登入');
  } else {
    console.log('使用者已登入:', getCurrentUser().name);
  }
  
  // 檢查網路連線（file:// 直接開啟時略過）
  if (location.protocol !== 'file:') {
    checkConnection().then(connected => {
      if (!connected) {
        console.warn('網路連線可能有問題');
      }
    });
  }
});
