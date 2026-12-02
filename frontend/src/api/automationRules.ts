import api from './axios';

export interface AutomationRule {
  id: number;
  admin_id: number;
  trigger_type: string;
  template_name: string;
  channel?: string;
  trigger_config?: Record<string, any>;
  is_active: boolean;
  created_at?: string;
  last_run_at?: string;
  last_run_status?: string;
  last_run_count?: number;
}

export const automationRulesRepo = {
  async getAll() {
    const res = await api.get<AutomationRule[]>('/auto-messages/rules');
    return res.data;
  },
  
  async create(data: { id?: number; trigger_type: string; template_name: string; channel?: string; trigger_config?: any; is_active: boolean }) {
    const res = await api.post<AutomationRule>('/auto-messages/rules', data);
    return res.data;
  },
  
  async delete(id: number) {
    await api.delete(`/auto-messages/rules/${id}`);
  }
};
