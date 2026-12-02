import { create } from 'zustand';
import api from '../api/axios';

export interface Service {
  id: number;
  name: string;
  description: string;
  base_duration_minutes: number;
  base_price: number;
  color: string;
  is_active: boolean;
}

interface ServiceState {
  services: Service[];
  loading: boolean;
  error: string | null;
  fetchServices: (force?: boolean) => Promise<void>;
  updateService: (updatedService: Service) => void;
  addService: (newService: Service) => void;
  deleteService: (id: number) => void;
}

export const useServiceStore = create<ServiceState>((set, get) => ({
  services: [],
  loading: false,
  error: null,
  fetchServices: async (force = false) => {
    // Return early if we have data and not forcing refresh
    if (!force && get().services.length > 0) return;
    
    set({ loading: true, error: null });
    try {
      const response = await api.get('/services');
      set({ services: response.data, loading: false });
    } catch (error: any) {
      console.error('Failed to fetch services:', error);
      set({ error: error.message || 'Failed to fetch services', loading: false });
    }
  },
  updateService: (updatedService) => set((state) => ({
    services: state.services.map((s) => (s.id === updatedService.id ? updatedService : s))
  })),
  addService: (newService) => set((state) => ({
    services: [...state.services, newService]
  })),
  deleteService: (id) => set((state) => ({
    services: state.services.filter((s) => s.id !== id)
  })),
}));
