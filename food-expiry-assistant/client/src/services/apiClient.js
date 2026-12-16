const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const SESSION_KEY = 'fea_session';

export function getStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

let refreshPromise = null;

async function refreshSessionToken() {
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
        const json = await res.json().catch(() => null);
        if (json?.data?.session) {
          setStoredSession(json.data.session);
          return json.data;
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
    const refreshed = await refreshSessionToken();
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

export const authApi = {
  getSetupStatus: () => apiRequest('/auth/setup-status', {}, { skipAuth: true }),
  setupAccount: (body) =>
    apiRequest('/auth/setup', { method: 'POST', body: JSON.stringify(body) }, { skipAuth: true }),
  login: (body) =>
    apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(body) }, { skipAuth: true }),
  getMe: () => apiRequest('/auth/me'),
  updateMe: (body) =>
    apiRequest('/auth/me', { method: 'PATCH', body: JSON.stringify(body) }),
};

export const dashboardApi = {
  getSummary: () => apiRequest('/dashboard'),
};


export const inventoryApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.category) qs.set('category', params.category);
    const query = qs.toString();
    return apiRequest(`/inventory${query ? `?${query}` : ''}`);
  },
  quickAdd: (body) =>
    apiRequest('/inventory/quick-add', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  addBatch: (productId, body) =>
    apiRequest(`/inventory/products/${productId}/batches`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateProduct: (productId, body) =>
    apiRequest(`/inventory/products/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteProduct: (productId) =>
    apiRequest(`/inventory/products/${productId}`, { method: 'DELETE' }),
};


export const batchesApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.productId) qs.set('productId', params.productId);
    if (params.priority) qs.set('priority', params.priority);
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    const query = qs.toString();
    return apiRequest(`/batches${query ? `?${query}` : ''}`);
  },
  update: (batchId, body) =>
    apiRequest(`/batches/${batchId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  recordSale: (batchId, quantity) =>
    apiRequest(`/batches/${batchId}/sell`, {
      method: 'POST',
      body: JSON.stringify({ quantity }),
    }),
  remove: (batchId) =>
    apiRequest(`/batches/${batchId}`, { method: 'DELETE' }),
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
  confirmAndSave: (body) =>
    apiRequest('/ocr/save', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};


export const alertsApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.priority) qs.set('priority', params.priority);
    if (params.includeSafe) qs.set('includeSafe', 'true');
    if (params.includeHandled) qs.set('includeHandled', 'true');
    if (params.urgentDays !== undefined) qs.set('urgentDays', String(params.urgentDays));
    if (params.warningDays !== undefined) qs.set('warningDays', String(params.warningDays));
    const query = qs.toString();
    return apiRequest(`/alerts${query ? `?${query}` : ''}`);
  },
  performAction: (batchId, action) =>
    apiRequest(`/alerts/${batchId}/action`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    }),
};


export const aiApi = {
  getStatus: () => apiRequest('/ai/status'),
  ask: (question) =>
    apiRequest('/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
};
