import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface StoreSettings {
  id: number;
  admin_id: number;
  store_name?: string;
  store_logo_url?: string;
  store_description?: string;
  store_address?: string;
  store_phone?: string;
  store_email?: string;
  whatsapp_business_account_id?: string;
  whatsapp_access_token?: string;
  whatsapp_configured?: boolean;
  telegram_bot_token?: string;
  telegram_bot_username?: string;
  telegram_configured?: boolean;
  updated_at?: string;
}

export interface User {
  id: number;
  username: string;
  email: string;
  role?: string;
  store_settings?: StoreSettings;
}

interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
  updateUser: (user: Partial<User>) => void;
  updateStoreSettings: (settings: StoreSettings) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      isAuthenticated: false,
      login: (token, user) => set({ token, user, isAuthenticated: true }),
      logout: () => set({ token: null, user: null, isAuthenticated: false }),
      updateUser: (updatedUser) => set((state) => ({
        user: state.user ? { ...state.user, ...updatedUser } : null
      })),
      updateStoreSettings: (settings) => set((state) => ({
        user: state.user ? { ...state.user, store_settings: settings } : null
      })),
    }),
    {
      name: 'auth-storage',
    }
  )
);
