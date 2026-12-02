import api from './axios';

export interface AutoMessage {
  id: string;
  title: string;
  content: string;
  is_active: boolean;
  offset_minutes?: number;
  message_type?: string;
  frequency?: string;
  scheduled_time?: string;
  recipients_type?: string;
  manual_recipients?: string;
  scheduled_datetime?: string;
  created_at?: string;
}

export interface MessageCounters {
  quotaTotal: number;
  sentCount: number;
}

const LS_KEY = 'autoMessages:items';
const LS_SERVICE = 'autoMessages:serviceEnabled';
const LS_QUEUE = 'autoMessages:queue';
const LS_COUNTERS = 'autoMessages:counters';

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // throw error;
  }
}

export async function fetchAll() {
  try {
    const res = await api.get('/auto-messages');
    const { serviceEnabled, messages } = res.data || {};
    writeLocal(LS_KEY, messages || []);
    writeLocal(LS_SERVICE, serviceEnabled ?? true);
    return { serviceEnabled: Boolean(serviceEnabled), messages: (messages || []) as AutoMessage[] };
  } catch {
    const messages = readLocal<AutoMessage[]>(LS_KEY, []);
    const serviceEnabled = readLocal<boolean>(LS_SERVICE, true);
    return { serviceEnabled, messages };
  }
}

export async function toggleService(enabled: boolean) {
  try {
    const res = await api.put('/auto-messages/service', { enabled });
    writeLocal(LS_SERVICE, enabled);
    return res.data;
  } catch {
    writeLocal(LS_SERVICE, enabled);
    const q = readLocal<any[]>(LS_QUEUE, []);
    q.push({ type: 'toggleService', payload: { enabled } });
    writeLocal(LS_QUEUE, q);
    return { ok: true };
  }
}

export async function fetchCounters(): Promise<MessageCounters> {
  try {
    const res = await api.get('/auto-messages/counters');
    const counters: MessageCounters = res.data || { quotaTotal: 50, sentCount: 0 };
    writeLocal(LS_COUNTERS, counters);
    return counters;
  } catch {
    return readLocal<MessageCounters>(LS_COUNTERS, { quotaTotal: 50, sentCount: 0 });
  }
}

export async function refreshCounters(): Promise<MessageCounters> {
  return fetchCounters();
}

export async function createMessage(payload: Omit<AutoMessage, 'id' | 'created_at'>) {
  try {
    const res = await api.post('/auto-messages', payload);
    const items = readLocal<AutoMessage[]>(LS_KEY, []);
    const msg = res.data as AutoMessage;
    writeLocal(LS_KEY, [msg, ...items]);
    return msg;
  } catch {
    const id = `${Date.now()}`;
    const msg: AutoMessage = { ...payload, id, created_at: new Date().toISOString() };
    const items = readLocal<AutoMessage[]>(LS_KEY, []);
    writeLocal(LS_KEY, [msg, ...items]);
    const q = readLocal<any[]>(LS_QUEUE, []);
    q.push({ type: 'create', payload: msg });
    writeLocal(LS_QUEUE, q);
    return msg;
  }
}

export async function updateMessage(id: string, payload: Partial<AutoMessage>) {
  try {
    const res = await api.put(`/auto-messages/${id}`, payload);
    const items = readLocal<AutoMessage[]>(LS_KEY, []);
    const updated = items.map(i => i.id === id ? { ...i, ...res.data } : i);
    writeLocal(LS_KEY, updated);
    return res.data as AutoMessage;
  } catch {
    const items = readLocal<AutoMessage[]>(LS_KEY, []);
    const updated = items.map(i => i.id === id ? { ...i, ...payload } : i);
    writeLocal(LS_KEY, updated);
    const q = readLocal<any[]>(LS_QUEUE, []);
    q.push({ type: 'update', id, payload });
    writeLocal(LS_QUEUE, q);
    return updated.find(i => i.id === id) as AutoMessage;
  }
}

export async function deleteMessage(id: string) {
  try {
    await api.delete(`/auto-messages/${id}`);
    const items = readLocal<AutoMessage[]>(LS_KEY, []);
    writeLocal(LS_KEY, items.filter(i => i.id !== id));
    return { ok: true };
  } catch {
    const items = readLocal<AutoMessage[]>(LS_KEY, []);
    writeLocal(LS_KEY, items.filter(i => i.id !== id));
    const q = readLocal<any[]>(LS_QUEUE, []);
    q.push({ type: 'delete', id });
    writeLocal(LS_QUEUE, q);
    return { ok: true };
  }
}

export async function syncQueue() {
  const q = readLocal<any[]>(LS_QUEUE, []);
  if (!q.length) return;
  const remaining: any[] = [];
  for (const item of q) {
    try {
      if (item.type === 'toggleService') {
        await api.put('/auto-messages/service', item.payload);
      } else if (item.type === 'create') {
        const { id, ...data } = item.payload;
        await api.post('/auto-messages', data);
      } else if (item.type === 'update') {
        await api.put(`/auto-messages/${item.id}`, item.payload);
      } else if (item.type === 'delete') {
        await api.delete(`/auto-messages/${item.id}`);
      }
    } catch {
      remaining.push(item);
    }
  }
  writeLocal(LS_QUEUE, remaining);
}

export async function sendTestMessage(payload: { 
  phone: string; 
  content: string; 
  message_type: string;
  template_name?: string;
  template_language?: string;
  parameters?: Record<string, string>;
  button_actions?: Record<number, string>;
  flow_actions?: Record<number, { flow_token: string, flow_action_data: any }>;
}) {
  return api.post('/auto-messages/test', payload);
}
