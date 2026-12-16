import axios from 'axios';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export const api = axios.create({
  baseURL: `${API_BASE}/api`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 65000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('cravecloud_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    const status = error.response?.status;
    const isTransient = !error.response || status === 502 || status === 503 || status === 504;
    if (config && config.method === 'get' && isTransient) {
      config.__retryCount = (config.__retryCount || 0) + 1;
      if (config.__retryCount <= 2) {
        await new Promise((r) => setTimeout(r, 2500));
        return api(config);
      }
    }
    return Promise.reject(error);
  }
);

export function resolveImageUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${API_BASE}${url}`;
}

export const authAPI = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  me: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/profile', data),
  addAddress: (data) => api.post('/auth/addresses', data),
  updateAddress: (id, data) => api.put(`/auth/addresses/${id}`, data),
  deleteAddress: (id) => api.delete(`/auth/addresses/${id}`),
};

export const restaurantAPI = {
  list: (params) => api.get('/restaurants', { params }),
  get: (id) => api.get(`/restaurants/${id}`),
  ownerRestaurants: () => api.get('/restaurants/owner/me'),
  create: (data) => api.post('/restaurants', data),
  update: (id, data) => api.put(`/restaurants/${id}`, data),
  analytics: (params) => api.get('/restaurants/owner/analytics', { params }),
};

export const foodAPI = {
  list: (params) => api.get('/foods', { params }),
  create: (data) => api.post('/foods', data),
  update: (id, data) => api.put(`/foods/${id}`, data),
  remove: (id) => api.delete(`/foods/${id}`),
  uploadImage: (file) => {
    const formData = new FormData();
    formData.append('image', file);
    return api.post('/foods/upload-image', formData);
  },
};

export const cartAPI = {
  get: () => api.get('/cart'),
  addItem: (data) => api.post('/cart/items', data),
  updateItem: (foodId, quantity) => api.put(`/cart/items/${foodId}`, { quantity }),
  removeItem: (foodId) => api.delete(`/cart/items/${foodId}`),
  clear: () => api.delete('/cart'),
  applyCoupon: (coupon_code) => api.post('/cart/coupon', { coupon_code }),
  removeCoupon: () => api.delete('/cart/coupon'),
};

export const orderAPI = {
  place: (data) => api.post('/orders', data),
  pay: (id, data) => api.post(`/orders/${id}/pay`, data),
  list: (params) => api.get('/orders', { params }),
  get: (id) => api.get(`/orders/${id}`),
  updateStatus: (id, data) => api.put(`/orders/${id}/status`, data),
  cancel: (id, reason) => api.post(`/orders/${id}/cancel`, { reason }),
  simulateNext: (id) => api.post(`/orders/${id}/simulate-next`),
};

export const deliveryAPI = {
  profile: () => api.get('/delivery/profile'),
  updateAvailability: (data) => api.put('/delivery/availability', data),
  available: () => api.get('/delivery/available'),
  active: () => api.get('/delivery/active'),
  history: () => api.get('/delivery/history'),
  earnings: () => api.get('/delivery/earnings'),
  acceptOrder: (id) => api.post(`/delivery/orders/${id}/accept`),
  updateStatus: (id, status) => api.put(`/delivery/orders/${id}/status`, { status }),
};

export const reviewAPI = {
  byRestaurant: (id) => api.get(`/reviews/restaurant/${id}`),
  create: (data) => api.post('/reviews', data),
};

export const notificationAPI = {
  list: () => api.get('/notifications'),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
};
