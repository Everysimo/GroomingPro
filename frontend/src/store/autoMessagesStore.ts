import { create } from 'zustand';

export interface MessageCounters {
  quotaTotal: number;
  sentCount: number;
}

export interface AutoMessage {
  id: string;
  title?: string;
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

interface AutoMessagesState {
  editingLocked: boolean;
  setEditingLocked: (locked: boolean) => void;
  counters: MessageCounters;
  setCounters: (c: Partial<MessageCounters>) => void;
  messages: AutoMessage[];
  setMessages: (items: AutoMessage[] | ((prev: AutoMessage[]) => AutoMessage[])) => void;
  serviceEnabled: boolean;
  setServiceEnabled: (enabled: boolean) => void;
}

export const useAutoMessagesStore = create<AutoMessagesState>((set) => ({
  editingLocked: false,
  setEditingLocked: (locked) => set({ editingLocked: locked }),
  counters: { quotaTotal: 50, sentCount: 0 },
  setCounters: (c) => set((state) => ({
    counters: { ...state.counters, ...c }
  })),
  messages: [],
  setMessages: (items) => {
    if (typeof items === 'function') {
      set((state) => ({ messages: (items as (prev: AutoMessage[]) => AutoMessage[])(state.messages) }));
    } else {
      set({ messages: items });
    }
  },
  serviceEnabled: true,
  setServiceEnabled: (enabled) => set({ serviceEnabled: enabled }),
}));
