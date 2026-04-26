import { create } from 'zustand';
import { api } from '../lib/api';

export const useAuthStore = create((set, get) => ({
  user: null,
  loading: true,

  init: async () => {
    const token = localStorage.getItem('qa_token');
    if (!token) { set({ loading: false }); return; }
    try {
      const { data } = await api.get('/auth/me');
      set({ user: data, loading: false });
    } catch {
      localStorage.removeItem('qa_token');
      set({ loading: false });
    }
  },

  login: async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('qa_token', data.token);
    const { data: user } = await api.get('/auth/me');
    set({ user });
    return user;
  },

  logout: () => {
    localStorage.removeItem('qa_token');
    set({ user: null });
    window.location.href = '/login';
  },

  isAdmin: () => get().user?.role === 'admin',
}));
