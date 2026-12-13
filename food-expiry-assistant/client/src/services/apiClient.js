const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const SESSION_STORAGE_KEY = 'fea_auth_session';

export function getStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    return;
  }
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

let refreshPromise = null;

async function attemptTokenRefresh() {
  const session = getStoredSession();
  if (!session?.refresh_token) return null;

  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const payload = await res.json().catch(() => null);
        if (payload?.data?.session) {
          setStoredSession(payload.data.session);
          return payload.data;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

/**
 * Shared REST API request helper with automatic Bearer auth & token refresh.
 */
export async function apiRequest(path, options = {}, { skipAuth = false, _retried = false } = {}) {
  const session = skipAuth ? null : getStoredSession();
  const headers = {
    'Content-Type': 'application/json',
    ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401 && !skipAuth && !_retried && session?.refresh_token) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed?.session?.access_token) {
      return apiRequest(path, options, { skipAuth, _retried: true });
    }
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      payload?.error?.message || `Request failed with status ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.code = payload?.error?.code;
    throw error;
  }

  return payload;
}

export async function checkServerHealth() {
  return apiRequest('/health', {}, { skipAuth: true });
}

export async function checkDatabaseHealth() {
  return apiRequest('/health/db', {}, { skipAuth: true });
}

export const authApi = {
  getSetupStatus: () => apiRequest('/auth/setup-status', {}, { skipAuth: true }),
  bootstrapAdmin: (body) =>
    apiRequest(
      '/auth/bootstrap',
      { method: 'POST', body: JSON.stringify(body) },
      { skipAuth: true }
    ),
  login: (body) =>
    apiRequest(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(body) },
      { skipAuth: true }
    ),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  getMe: () => apiRequest('/auth/me'),
  updateMe: (body) =>
    apiRequest('/auth/me', { method: 'PATCH', body: JSON.stringify(body) }),
};

export const storesApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.includeInactive) qs.set('includeInactive', 'true');
    if (params.search) qs.set('search', params.search);
    const query = qs.toString();
    return apiRequest(`/stores${query ? `?${query}` : ''}`);
  },
  create: (body) =>
    apiRequest('/stores', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) =>
    apiRequest(`/stores/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
};

export const usersApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.storeId) qs.set('storeId', params.storeId);
    if (params.role) qs.set('role', params.role);
    if (params.search) qs.set('search', params.search);
    const query = qs.toString();
    return apiRequest(`/users${query ? `?${query}` : ''}`);
  },
  create: (body) =>
    apiRequest('/users', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) =>
    apiRequest(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
};


export const productsApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.storeId) qs.set('storeId', params.storeId);
    if (params.category) qs.set('category', params.category);
    if (params.storageType) qs.set('storageType', params.storageType);
    if (params.search) qs.set('search', params.search);
    if (params.includeInactive) qs.set('includeInactive', 'true');
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return apiRequest(`/products${query ? `?${query}` : ''}`);
  },
  get: (id) => apiRequest(`/products/${id}`),
  create: (body) =>
    apiRequest('/products', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) =>
    apiRequest(`/products/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  remove: (id) => apiRequest(`/products/${id}`, { method: 'DELETE' }),
};

export const batchesApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.storeId) qs.set('storeId', params.storeId);
    if (params.productId) qs.set('productId', params.productId);
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return apiRequest(`/batches${query ? `?${query}` : ''}`);
  },
  create: (body) =>
    apiRequest('/batches', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) =>
    apiRequest(`/batches/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  adjustStock: (id, body) =>
    apiRequest(`/batches/${id}/adjust`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getMovements: (id) => apiRequest(`/batches/${id}/movements`),
};


export const expiryApi = {
  getFefoQueue: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.storeId) qs.set('storeId', params.storeId);
    if (params.category) qs.set('category', params.category);
    if (params.priority) qs.set('priority', params.priority);
    if (params.includeNormal === false) qs.set('includeNormal', 'false');
    const query = qs.toString();
    return apiRequest(`/expiry/fefo${query ? `?${query}` : ''}`);
  },
  recalculate: (storeId) =>
    apiRequest('/expiry/recalculate', {
      method: 'POST',
      body: JSON.stringify(storeId ? { store_id: storeId } : {}),
    }),
  listRules: (storeId) => {
    const qs = new URLSearchParams();
    if (storeId) qs.set('storeId', storeId);
    const query = qs.toString();
    return apiRequest(`/expiry/rules${query ? `?${query}` : ''}`);
  },
  saveRule: (body) =>
    apiRequest('/expiry/rules', { method: 'PUT', body: JSON.stringify(body) }),
  deleteRule: (id) =>
    apiRequest(`/expiry/rules/${id}`, { method: 'DELETE' }),
};


export const ocrApi = {
  scanLabel: async (file) => {
    const formData = new FormData();
    formData.append('image', file);

    const session = getStoredSession();
    const response = await fetch(`${API_BASE_URL}/ocr/scan`, {
      method: 'POST',
      headers: session?.access_token
        ? { Authorization: `Bearer ${session.access_token}` }
        : {},
      body: formData,
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(
        payload?.error?.message || `OCR scan failed with status ${response.status}`
      );
    }
    return payload;
  },
  saveVerifiedBatch: (body) =>
    apiRequest('/ocr/save-batch', { method: 'POST', body: JSON.stringify(body) }),
};


export const alertsApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.storeId) qs.set('storeId', params.storeId);
    if (params.status) qs.set('status', params.status);
    if (params.priority) qs.set('priority', params.priority);
    if (params.alertType) qs.set('alertType', params.alertType);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return apiRequest(`/alerts${query ? `?${query}` : ''}`);
  },
  sync: (storeId) =>
    apiRequest('/alerts/sync', {
      method: 'POST',
      body: JSON.stringify(storeId ? { store_id: storeId } : {}),
    }),
  updateStatus: (id, status) =>
    apiRequest(`/alerts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};


export const aiApi = {
  getStatus: () => apiRequest('/ai/status'),
  ask: (question, storeId) =>
    apiRequest('/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ question, storeId: storeId || undefined }),
    }),
};


export const analyticsApi = {
  getDashboard: (storeId) => {
    const qs = new URLSearchParams();
    if (storeId) qs.set('storeId', storeId);
    const query = qs.toString();
    return apiRequest(`/analytics/dashboard${query ? `?${query}` : ''}`);
  },
  getReport: (type, storeId) => {
    const qs = new URLSearchParams({ type });
    if (storeId) qs.set('storeId', storeId);
    return apiRequest(`/analytics/reports?${qs.toString()}`);
  },
  downloadCsv: async (type, storeId) => {
    const qs = new URLSearchParams({ type });
    if (storeId) qs.set('storeId', storeId);
    const session = getStoredSession();
    const response = await fetch(`${API_BASE_URL}/analytics/reports/export?${qs.toString()}`, {
      headers: session?.access_token
        ? { Authorization: `Bearer ${session.access_token}` }
        : {},
    });
    if (!response.ok) {
      throw new Error(`CSV export failed with status ${response.status}`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `food-expiry-${type}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
