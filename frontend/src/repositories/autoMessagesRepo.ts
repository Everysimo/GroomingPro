import { fetchAll, toggleService, createMessage, updateMessage, deleteMessage, fetchCounters, syncQueue, AutoMessage } from '../api/autoMessages'
import api from '../api/axios'

export type AutoMessageDTO = {
  id: number
  admin_id: number
  title?: string
  content: string
  offset_minutes?: number
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export type CountersDTO = {
  quotaTotal: number
  sentCount: number
}

async function retry<T>(fn: () => Promise<T>, attempts = 2, delayMs = 250): Promise<T> {
  let lastErr: unknown
  for (let i = 0; i <= attempts; i++) {
    try {
      return await fn()
    } catch (err: unknown) {
      lastErr = err
      if (i === attempts) break
      await new Promise(res => setTimeout(res, delayMs * Math.pow(2, i)))
    }
  }
  throw lastErr
}

export const autoMessagesRepo = {
  async getAll(): Promise<{ serviceEnabled: boolean, messages: AutoMessage[] }> {
    const res = await retry(() => fetchAll())
    return {
      serviceEnabled: res.serviceEnabled,
      messages: res.messages.map(m => ({ ...m, id: String(m.id) })),
    }
  },
  async setServiceEnabled(enabled: boolean): Promise<void> {
    await retry(() => toggleService(enabled))
  },
  async getCounters(): Promise<CountersDTO> {
    return await retry(() => fetchCounters())
  },
  async create(payload: Omit<AutoMessage, 'id' | 'created_at'>): Promise<AutoMessage> {
    const msg = await retry(() => createMessage(payload))
    return { ...msg, id: String(msg.id) }
  },

  getTemplates: async (): Promise<any> => {
    const res = await api.get(`/auto-messages/templates`);
    return res.data;
  },

  async update(id: string, payload: Partial<AutoMessage>): Promise<AutoMessage> {
    const msg = await retry(() => updateMessage(id, payload))
    return { ...msg, id: String(msg.id) }
  },
  async remove(id: string): Promise<void> {
    await retry(() => deleteMessage(id))
  },
  async syncPending(): Promise<void> {
    await syncQueue()
  },
  async sendTest(payload: { 
    phone: string; 
    content: string; 
    message_type: string;
    template_name?: string;
    template_language?: string;
    parameters?: Record<string, string>;
    button_actions?: Record<number, string>;
    flow_actions?: Record<number, { flow_token: string, flow_action_data: any }>;
  }): Promise<void> {
    await retry(() => import('../api/autoMessages').then(mod => mod.sendTestMessage(payload)));
  }
}
