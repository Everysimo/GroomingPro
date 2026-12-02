import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Search, Edit2, Trash2, Check, Loader2, Clock, AlertCircle, MoreHorizontal, Info, Plus, Calendar, Users, Zap, LayoutTemplate, Bell, Activity } from 'lucide-react';
import { autoMessagesRepo } from '../repositories/autoMessagesRepo';
import { useAutoMessagesStore, AutoMessage } from '../store/autoMessagesStore';
import TemplatesManager from './TemplatesManager';
import BookingRemindersList from './BookingRemindersList';
import AutomationRulesEditor from './AutomationRulesEditor';
import AutoMessageQueue from './AutoMessageQueue';
import ScheduledMessagesDashboard from './ScheduledMessagesDashboard';

type FormState = {
  id?: string;
  content: string;
  offset_minutes?: number;
  message_type: 'reminder' | 'scheduled' | 'confirmation';
  frequency?: 'daily' | 'weekly' | 'monthly' | 'once';
  scheduled_time?: string;
  recipients_type?: 'all' | 'manual';
  manual_recipients?: string;
  is_active: boolean;
};

const QUICK_OPTIONS = [
  { label: '30 min prima', value: 30 },
  { label: '1 ora prima', value: 60 },
  { label: '12 ore prima', value: 720 },
  { label: '24 ore prima', value: 1440 },
];

function formatSchedule(m: AutoMessage) {
  if (m.message_type === 'scheduled') {
    const freq = m.frequency === 'daily' ? 'Giornaliero' : m.frequency === 'weekly' ? 'Settimanale' : 'Mensile';
    return `${freq} alle ${m.scheduled_time || '??:??'}`;
  }
  if (typeof m.offset_minutes === 'number') {
    if (m.offset_minutes === 30) return '30 min prima';
    if (m.offset_minutes === 60) return '1 ora prima';
    if (m.offset_minutes === 720) return '12 ore prima';
    if (m.offset_minutes === 1440) return '24 ore prima';
    return `${m.offset_minutes} min prima`;
  }
  return 'Non impostato';
}

const AutoMessagesTab: React.FC = () => {
  const { serviceEnabled, setServiceEnabled, messages, setMessages, editingLocked, setEditingLocked, counters, setCounters } = useAutoMessagesStore();
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<'rules' | 'templates' | 'reminders' | 'automation' | 'queue' | 'dashboard'>('dashboard');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showConfirmId, setShowConfirmId] = useState<string | null>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [testPhoneNumber, setTestPhoneNumber] = useState('');
  const [sendingTest, setSendingTest] = useState(false);

  const onSendTest = async () => {
    if (!testPhoneNumber) {
        showToast('Inserisci un numero di telefono');
        return;
    }
    if (!form.content.trim()) {
        showToast('Inserisci un contenuto per il messaggio');
        return;
    }
    
    setSendingTest(true);
    try {
        // We need a booking ID to test against, or a mock booking.
        // For simplicity, let's ask the backend to use the LAST booking or a dummy one.
        // But since we don't have a specific endpoint for "test render and send", 
        // we might need to create one or use a "preview" endpoint.
        
        // Strategy: Call a new endpoint /admin/auto-messages/test
        await autoMessagesRepo.sendTest({
            phone: testPhoneNumber,
            content: form.content,
            message_type: form.message_type
        });
        showToast('Messaggio di test inviato!');
    } catch (e) {
        console.error(e);
        showToast('Errore invio test');
    } finally {
        setSendingTest(false);
    }
  };

  const [actionsOpenId, setActionsOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({
    content: '',
    offset_minutes: 30,
    message_type: 'reminder',
    is_active: true,
  });

  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    const init = async () => {
      setServiceEnabled(true);
      setMessages(() => []);
      const res = await autoMessagesRepo.getAll();
      setServiceEnabled(res.serviceEnabled);
      setMessages(() => res.messages);
      setLoading(false);
      const c = await autoMessagesRepo.getCounters();
      setCounters(c);
    };
    init();
  }, []);

  useEffect(() => {
    const handler = async () => {
      await autoMessagesRepo.syncPending();
    };
    window.addEventListener('online', handler);
    return () => window.removeEventListener('online', handler);
  }, []);

  useEffect(() => {
    // LocalStorage sync
    const draftKey = 'autoMessages:draft';
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const d = JSON.parse(raw) as FormState;
        // Basic validation of draft
        if (d.content || d.message_type) {
            setForm(prev => ({ ...prev, ...d }));
        }
      }
    } catch {}
    intervalRef.current = window.setInterval(() => {
      try {
        localStorage.setItem(draftKey, JSON.stringify(form));
      } catch {}
    }, 30000);
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(m => (m.title || '').toLowerCase().includes(q) || (m.content || '').toLowerCase().includes(q));
  }, [messages, search]);

  const disabledClass = serviceEnabled ? '' : 'opacity-50 pointer-events-none';

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2500);
  };

  const resetForm = () => {
    setForm({
      content: '',
      offset_minutes: 30,
      message_type: 'reminder',
      frequency: undefined,
      scheduled_time: undefined,
      recipients_type: undefined,
      manual_recipients: undefined,
      is_active: true,
    });
  };

  const onEdit = (m: AutoMessage) => {
    setSelectedMessageId(m.id);
    setEditingLocked(true);
    setForm({
      id: m.id,
      content: m.content || '',
      offset_minutes: m.offset_minutes || 30,
      message_type: (m.message_type as any) || 'reminder',
      frequency: (m.frequency as any),
      scheduled_time: m.scheduled_time,
      recipients_type: (m.recipients_type as any),
      manual_recipients: m.manual_recipients,
      is_active: m.is_active,
    });
    setLoadingEdit(false);
  };

  const onDelete = async (id: string) => {
    await autoMessagesRepo.remove(id);
    setMessages(prev => prev.filter(m => m.id !== id));
    setShowConfirmId(null);
    showToast('Messaggio eliminato');
    const c = await autoMessagesRepo.getCounters();
    setCounters(c);
  };

  const onToggleService = async () => {
    const next = !serviceEnabled;
    setServiceEnabled(next);
    await autoMessagesRepo.setServiceEnabled(next);
    const c = await autoMessagesRepo.getCounters();
    setCounters(c);
  };

  const onToggleItem = async (m: AutoMessage) => {
    const next = !m.is_active;
    setMessages(prev => prev.map(i => i.id === m.id ? { ...i, is_active: next } : i));
    await autoMessagesRepo.update(m.id, { is_active: next });
    const c = await autoMessagesRepo.getCounters();
    setCounters(c);
  };

  const templateText = (val: number) => {
    if (val === 30) return 'Ciao {nome_cliente}! Ricordati del tuo appuntamento per {servizi} oggi alle {ora_prenotazione} (tra 30 min).';
    if (val === 60) return 'Ciao {nome_cliente}! Ricordati del tuo appuntamento per {servizi} oggi alle {ora_prenotazione} (tra 1 ora).';
    if (val === 720) return 'Ciao {nome_cliente}! Domani hai un appuntamento per {servizi} alle {ora_prenotazione}. A presto!';
    if (val === 1440) return 'Ciao {nome_cliente}! Ti aspettiamo domani alle {ora_prenotazione} per il tuo appuntamento ({servizi}).';
    return `Ciao {nome_cliente}! Promemoria: il tuo appuntamento è tra ${val} minuti.`;
  };
  const templateTitle = (val?: number, type?: string) => {
    if (type === 'confirmation') return 'Conferma Prenotazione';
    if (type === 'scheduled') return 'Messaggio Programmato';
    return 'Promemoria appuntamento';
  };

  const onSelectQuick = (val: number) => {
    setForm(f => ({
      ...f,
      offset_minutes: val,
      content: templateText(val),
    }));
  };

  const onNewMessage = () => {
    setSelectedMessageId(null);
    setEditingLocked(true);
    resetForm();
    setLoadingEdit(false);
  };

  const onSave = async () => {
    if (!form.content.trim()) return;
    if (form.content.length > 500) return;
    
    // Additional validation
    if (form.message_type === 'scheduled') {
        if (!form.frequency) { showToast('Seleziona frequenza'); return; }
        if (!form.scheduled_time) { showToast('Seleziona orario'); return; }
    }

    setSaving(true);
    try {
      const current = form.id ? messages.find(m => m.id === form.id) : undefined;
      const title = current?.title || templateTitle(form.offset_minutes, form.message_type);
      
      const payload: any = {
        title,
        content: form.content.trim(),
        is_active: form.is_active,
        message_type: form.message_type,
      };

      if (form.message_type === 'reminder') {
          payload.offset_minutes = form.offset_minutes;
          payload.frequency = null;
          payload.scheduled_time = null;
      } else if (form.message_type === 'confirmation') {
          payload.offset_minutes = null;
          payload.frequency = null;
          payload.scheduled_time = null;
          payload.recipients_type = 'all';
      } else {
          payload.offset_minutes = null;
          payload.frequency = form.frequency;
          payload.scheduled_time = form.scheduled_time;
          payload.recipients_type = form.recipients_type || 'all';
          payload.manual_recipients = form.manual_recipients;
      }

      if (form.id) {
        const updated = await autoMessagesRepo.update(form.id, payload);
        setMessages(prev => prev.map(m => m.id === form.id ? updated : m));
        showToast('Messaggio salvato con successo');
      } else {
        const created = await autoMessagesRepo.create(payload);
        setMessages(prev => [created, ...prev]);
        showToast('Messaggio salvato con successo');
      }
      resetForm();
      setEditingLocked(false);
      const c = await autoMessagesRepo.getCounters();
      setCounters(c);
    } finally {
      setSaving(false);
    }
  };

  const onCancel = () => {
    resetForm();
    setEditingLocked(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onSave();
    }
  };

  const canSave = Boolean(form.content.trim()) && (form.content.length <= 500);
  const quotaReached = counters.sentCount >= counters.quotaTotal;
  const usagePct = counters.quotaTotal > 0 ? Math.round((counters.sentCount / counters.quotaTotal) * 100) : 0;
  const usageColor = usagePct < 50 ? 'text-green-700 bg-green-100' : usagePct < 80 ? 'text-yellow-700 bg-yellow-100' : 'text-red-700 bg-red-100';

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="p-6 border-b border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <MessageSquare className="w-5 h-5 text-blue-600" />
          <h2 className="text-lg font-semibold">Messaggi Automatici</h2>
          <span role="status" aria-live="polite" className={`text-xs font-medium px-2 py-0.5 rounded-full ${usageColor}`}>
            {counters.sentCount}/{counters.quotaTotal} inviati - {usagePct}%
          </span>
        </div>
        <div className="flex items-center gap-3">
          <label className="relative inline-flex items-center cursor-pointer select-none" title="Attiva/disattiva l'invio automatico dei messaggi">
            <span className="text-sm mr-2">Attiva servizio di invio automatico</span>
            <input
              aria-label="Attiva servizio di invio automatico"
              type="checkbox"
              checked={serviceEnabled}
              onChange={onToggleService}
              className="sr-only peer"
              disabled={quotaReached}
            />
            <div className={`w-12 h-7 rounded-full relative transition-all duration-300 ease-in-out ${quotaReached ? 'bg-gray-300' : 'bg-gray-200 peer-checked:bg-blue-600'} peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300`}>
              <div
                className="absolute top-0.5 h-6 w-6 bg-white rounded-full shadow transition-all duration-300 ease-in-out"
                style={{ left: serviceEnabled ? 'calc(100% - 1.5rem - 0.125rem)' : '0.125rem' }}
              />
            </div>
          </label>
          <button
            aria-label="Informazioni servizio di invio automatico"
            title="Quando attivo, i messaggi vengono inviati automaticamente secondo la programmazione impostata"
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-gray-100"
          >
            <Info className="w-4 h-4 text-gray-600" />
          </button>
        </div>
      </div>
      <div className="px-6 pt-2 text-xs text-gray-600">
        Quando attivo, i messaggi vengono inviati automaticamente secondo la programmazione impostata
      </div>

      {/* Sub-Tabs */}
      <div className="px-6 pt-4 border-b border-gray-100 flex gap-6 overflow-x-auto">
        <button
            onClick={() => setActiveView('dashboard')}
            className={`pb-3 text-sm font-medium transition-colors whitespace-nowrap relative ${activeView === 'dashboard' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
        >
            <div className="flex items-center gap-2">
                <Activity className="w-4 h-4" />
                Dashboard Prenotazioni
            </div>
        </button>
        <button
            onClick={() => setActiveView('automation')}
            className={`pb-3 text-sm font-medium transition-colors whitespace-nowrap relative ${activeView === 'automation' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
        >
            <div className="flex items-center gap-2">
                <Zap className="w-4 h-4" />
                Automazioni
            </div>
        </button>
        <button
            onClick={() => setActiveView('rules')}
            className={`pb-3 text-sm font-medium transition-colors whitespace-nowrap relative ${activeView === 'rules' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
        >
            Regole Messaggi
        </button>
        <button
            onClick={() => setActiveView('templates')}
            className={`pb-3 text-sm font-medium transition-colors whitespace-nowrap relative ${activeView === 'templates' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
        >
            <div className="flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4" />
                Libreria Template
            </div>
        </button>
        <button
            onClick={() => setActiveView('reminders')}
            className={`pb-3 text-sm font-medium transition-colors whitespace-nowrap relative ${activeView === 'reminders' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
        >
            <div className="flex items-center gap-2">
                <Bell className="w-4 h-4" />
                Test Promemoria
            </div>
        </button>
        <button
            onClick={() => setActiveView('queue')}
            className={`pb-3 text-sm font-medium transition-colors whitespace-nowrap relative ${activeView === 'queue' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
        >
            <div className="flex items-center gap-2">
                <Clock className="w-4 h-4" />
                Coda Messaggi
            </div>
        </button>
      </div>

      <div className={`p-6 transition-all duration-300 ${disabledClass}`}>
        {activeView === 'dashboard' ? (
            <ScheduledMessagesDashboard />
        ) : activeView === 'templates' ? (
            <TemplatesManager />
        ) : activeView === 'reminders' ? (
            <BookingRemindersList />
        ) : activeView === 'automation' ? (
            <AutomationRulesEditor />
        ) : activeView === 'queue' ? (
            <AutoMessageQueue />
        ) : loading ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Caricamento...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-6 lg:grid-cols-7 gap-6">
              <div className="md:col-span-3 lg:col-span-3 min-w-[320px]">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2 flex-1">
                    <Search className="w-4 h-4 text-gray-500" />
                    <input
                      aria-label="Cerca messaggi"
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all duration-300 ease-in-out"
                      placeholder="Cerca per titolo o contenuto"
                    />
                  </div>
                  <button
                    onClick={onNewMessage}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-blue-600 text-white text-sm hover:bg-blue-700 transition-colors"
                    aria-label="Nuovo messaggio"
                    title="Crea un nuovo messaggio"
                  >
                    <Plus className="w-4 h-4" /> Nuovo messaggio
                  </button>
                </div>
                {filtered.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center bg-gray-50 rounded-lg p-6 border border-dashed border-gray-200" style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                    <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center mb-4">
                      <MessageSquare className="w-8 h-8 text-blue-600" />
                    </div>
                    <p className="text-gray-700 font-medium">Nessun messaggio automatico creato</p>
                    <p className="text-gray-500 text-sm mt-1">Crea il tuo primo messaggio</p>
                  </div>
                ) : (
                  <div className="max-h-[560px] overflow-y-auto pr-1">
                    <div className="space-y-4">
                      {filtered.map(m => {
                        const isSelected = selectedMessageId === m.id;
                        const disableActions = false;
                        return (
                        <div
                          key={m.id}
                          className={`relative border ${isSelected ? 'border-blue-300' : 'border-gray-200'} rounded-lg p-4 transition-all duration-300 ease-in-out ${m.is_active ? 'hover:shadow-md' : ''} ${editingLocked ? '' : 'cursor-pointer'}`}
                          style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}
                          role="button"
                          tabIndex={0}
                          onClick={() => { onEdit(m); }}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onEdit(m); } }}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-gray-900">{m.title}</span>
                                <span className={`text-xs px-2 py-0.5 rounded-full ${m.is_active ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                  {m.is_active ? 'Attivo' : 'Disattivo'}
                                </span>
                              </div>
                              <div className="mt-1">
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">{formatSchedule(m)}</span>
                              </div>
                              <div className={`text-xs mt-1 ${m.is_active ? 'text-gray-600' : 'text-gray-400'}`}>
                                {(m.content || '').slice(0, 140)}
                              </div>
                              <div className="mt-1">
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-green-100 text-green-700">Salvato</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <label className={`inline-flex items-center justify-center w-11 h-11 ${disableActions ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`} title="Attiva/disattiva messaggio">
                                <input
                                  aria-label="Attiva messaggio"
                                  type="checkbox"
                                  checked={m.is_active}
                                  onChange={() => onToggleItem(m)}
                                  className="sr-only peer"
                                  disabled={disableActions}
                                />
                                <div className={`w-12 h-7 rounded-full relative transition-all duration-300 ease-in-out ${m.is_active ? 'bg-green-600' : 'bg-gray-300 ring-2 ring-gray-400'}`}>
                                  <div className={`absolute top-0.5 left-0.5 h-6 w-6 bg-white rounded-full shadow transition-all duration-300 ease-in-out ${m.is_active ? 'translate-x-5' : ''}`} />
                                </div>
                              </label>
                              <button
                                aria-label="Apri menu azioni"
                                onClick={() => setActionsOpenId(prev => prev === m.id ? null : m.id)}
                                className={`w-11 h-11 rounded-lg flex items-center justify-center hover:bg-gray-100 transition-all duration-300 ease-in-out ${disableActions ? 'opacity-50 cursor-not-allowed' : ''}`}
                                disabled={disableActions}
                              >
                                <MoreHorizontal className="w-5 h-5 text-gray-700" />
                              </button>
                            </div>
                            {actionsOpenId === m.id && (
                              <div className="absolute right-2 top-12 z-10 bg-white border border-gray-200 rounded-lg shadow-md w-40">
                                <button
                                  onClick={() => { setActionsOpenId(null); onEdit(m); }}
                                  className="w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors flex items-center gap-2"
                                  disabled={disableActions}
                                >
                                  <Edit2 className="w-4 h-4 text-gray-700" />
                                  Modifica
                                </button>
                                <button
                                  onClick={() => { setActionsOpenId(null); setShowConfirmId(m.id); }}
                                  className="w-full text-left px-4 py-3 hover:bg-red-50 transition-colors flex items-center gap-2"
                                  disabled={disableActions}
                                >
                                  <Trash2 className="w-4 h-4 text-red-600" />
                                  Elimina
                                </button>
                              </div>
                            )}
                          </div>
                          {showConfirmId === m.id && (
                            <div className="mt-3 bg-red-50 border border-red-100 rounded-lg p-3 flex items-center justify-between" style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                              <div className="text-sm text-red-700">Confermi l'eliminazione?</div>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => onDelete(m.id)}
                                  className="px-3 py-1.5 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 transition-all duration-300 ease-in-out"
                                >
                                  Elimina
                                </button>
                                <button
                                  onClick={() => setShowConfirmId(null)}
                                  className="px-3 py-1.5 text-sm bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-all duration-300 ease-in-out"
                                >
                                  Annulla
                                </button>
                              </div>
                            </div>
                          )}
                          
                        </div>
                      )})}
                    </div>
                  </div>
                )}
              </div>

              <div className="md:col-span-3 lg:col-span-4">
                <div className="border border-gray-200 rounded-lg p-4 bg-white" style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-base font-semibold text-gray-900">{form.id ? 'Modifica Messaggio' : 'Nuovo Messaggio'}</h2>
                    {loadingEdit && (
                      <div className="inline-flex items-center gap-2 text-sm text-gray-500" aria-busy="true">
                        <Loader2 className="w-4 h-4 animate-spin" /> Caricamento...
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-4" onKeyDown={onKeyDown} aria-busy={loadingEdit}>
                    
                    {/* Message Type Selector */}
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Zap className="w-4 h-4 text-blue-600" />
                        <span className="text-sm font-medium text-gray-700">Tipo Messaggio</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setForm(f => ({ ...f, message_type: 'reminder' }))}
                          className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg border transition-all ${
                            form.message_type === 'reminder' 
                              ? 'bg-blue-50 border-blue-200 text-blue-700 ring-1 ring-blue-200' 
                              : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                          }`}
                        >
                          Promemoria
                        </button>
                        <button
                          onClick={() => setForm(f => ({ ...f, message_type: 'confirmation' }))}
                          className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg border transition-all ${
                            form.message_type === 'confirmation' 
                              ? 'bg-blue-50 border-blue-200 text-blue-700 ring-1 ring-blue-200' 
                              : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                          }`}
                        >
                          Conferma Prenotazione
                        </button>
                        <button
                          onClick={() => setForm(f => ({ ...f, message_type: 'scheduled' }))}
                          className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg border transition-all ${
                            form.message_type === 'scheduled' 
                              ? 'bg-blue-50 border-blue-200 text-blue-700 ring-1 ring-blue-200' 
                              : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                          }`}
                        >
                          Programmato
                        </button>
                      </div>
                    </div>

                    {form.message_type === 'reminder' ? (
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-blue-600" />
                            <span className="text-sm font-medium text-gray-700">Tempistica (prima dell'appuntamento)</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {QUICK_OPTIONS.map(opt => {
                            const selected = form.offset_minutes === opt.value;
                            return (
                              <button
                                key={opt.value}
                                onClick={() => onSelectQuick(opt.value)}
                                className={`px-3 py-2 rounded-lg border text-sm transition-all duration-300 ${
                                  selected ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-800 border-gray-300 hover:bg-blue-50'
                                }`}
                                aria-pressed={selected}
                              >
                                <span className="inline-flex items-center gap-1">
                                  {selected && <Check className="w-4 h-4" />}
                                  {opt.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : form.message_type === 'confirmation' ? (
                        <div className="bg-blue-50 p-4 rounded-lg border border-blue-100 text-sm text-blue-800 flex items-start gap-2">
                            <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
                            <p>Questo messaggio verrà inviato automaticamente subito dopo la creazione di una nuova prenotazione.</p>
                        </div>
                    ) : (
                      <div className="space-y-4 bg-gray-50 p-4 rounded-lg border border-gray-200">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">Frequenza</label>
                            <div className="relative">
                                <Calendar className="absolute left-2.5 top-2.5 w-4 h-4 text-gray-400" />
                                <select 
                                    value={form.frequency || ''}
                                    onChange={e => setForm(f => ({ ...f, frequency: e.target.value as any }))}
                                    className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                    <option value="" disabled>Seleziona...</option>
                                    <option value="daily">Giornaliero</option>
                                    <option value="weekly">Settimanale</option>
                                    <option value="monthly">Mensile</option>
                                    <option value="once">Una tantum</option>
                                </select>
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">Orario Invio</label>
                            <div className="relative">
                                <Clock className="absolute left-2.5 top-2.5 w-4 h-4 text-gray-400" />
                                <input 
                                    type="time" 
                                    value={form.scheduled_time || ''}
                                    onChange={e => setForm(f => ({ ...f, scheduled_time: e.target.value }))}
                                    className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                          </div>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">Destinatari</label>
                            <div className="flex gap-4">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input 
                                        type="radio" 
                                        name="recipients" 
                                        checked={!form.recipients_type || form.recipients_type === 'all'}
                                        onChange={() => setForm(f => ({ ...f, recipients_type: 'all' }))}
                                        className="text-blue-600"
                                    />
                                    <span className="text-sm">Tutti i clienti attivi</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input 
                                        type="radio" 
                                        name="recipients" 
                                        checked={form.recipients_type === 'manual'}
                                        onChange={() => setForm(f => ({ ...f, recipients_type: 'manual' }))}
                                        className="text-blue-600"
                                    />
                                    <span className="text-sm">Inserimento manuale</span>
                                </label>
                            </div>
                            
                            {form.recipients_type === 'manual' && (
                                <div className="mt-2">
                                    <textarea 
                                        placeholder="Inserisci numeri di telefono separati da virgola (es. 393330000000, 393331111111)"
                                        value={form.manual_recipients || ''}
                                        onChange={e => setForm(f => ({ ...f, manual_recipients: e.target.value }))}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        rows={3}
                                    />
                                    <p className="text-xs text-gray-500 mt-1">Formato internazionale senza +</p>
                                </div>
                            )}
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <MessageSquare className="w-4 h-4 text-blue-600" />
                        <span className="text-sm font-medium text-gray-700">Contenuto messaggio</span>
                      </div>
                      <textarea
                        aria-label="Contenuto messaggio"
                        value={form.content}
                        onChange={(e) => setForm(f => ({ ...f, content: e.target.value.slice(0, 500) }))}
                        rows={6}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all duration-300 ease-in-out"
                        placeholder="Testo del messaggio..."
                        required
                      />
                      <div className={`text-xs mt-1 ${form.content.length > 500 ? 'text-red-600' : 'text-gray-500'}`} aria-live="polite">
                        {form.content.length}/500
                      </div>
                      <div className="mt-2 text-xs text-gray-500 bg-gray-50 p-2 rounded border border-gray-100">
                        <span className="font-semibold">Variabili disponibili:</span> {'{nome_cliente}'}, {'{telefono_cliente}'}, {'{data_prenotazione}'}, {'{ora_prenotazione}'}, {'{servizi}'}, {'{totale}'}, {'{note}'}
                      </div>
                      {(!form.content.trim() || form.content.length > 500) && (
                        <div className="text-xs text-red-600 mt-1 inline-flex items-center gap-1" aria-live="assertive">
                          <AlertCircle className="w-3 h-3" /> Campo obbligatorio, max 500 caratteri
                        </div>
                      )}
                      
                      {/* Visual Preview */}
                      {form.content && (
                        <div className="mt-4 p-4 bg-[#E5DDD5] rounded-lg border border-gray-200">
                            <div className="text-xs text-gray-500 mb-2 font-medium">Anteprima Messaggio (WhatsApp)</div>
                            <div className="bg-white rounded-lg p-3 shadow-sm max-w-[80%] relative">
                                <div className="text-sm text-gray-800 whitespace-pre-wrap">
                                  {form.content
                                    .replace(/{nome_cliente}/g, 'Mario Rossi')
                                    .replace(/{telefono_cliente}/g, '3331234567')
                                    .replace(/{data_prenotazione}/g, '25/10/2023')
                                    .replace(/{ora_prenotazione}/g, '14:30')
                                    .replace(/{servizi}/g, 'Taglio, Lavaggio')
                                    .replace(/{totale}/g, '50.00€')
                                    .replace(/{note}/g, '')
                                  }
                                </div>
                                <div className="text-[10px] text-gray-400 text-right mt-1">10:00</div>
                            </div>
                        </div>
                      )}
                      
                      {/* Test Send Section */}
                      <div className="mt-4 pt-4 border-t border-gray-100">
                          <label className="block text-xs font-medium text-gray-700 mb-2">Invia messaggio di test</label>
                          <div className="flex gap-2">
                              <input 
                                  type="text" 
                                  placeholder="Numero di telefono (es. 393330000000)" 
                                  value={testPhoneNumber}
                                  onChange={e => setTestPhoneNumber(e.target.value)}
                                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                              />
                              <button
                                  onClick={onSendTest}
                                  disabled={sendingTest || !testPhoneNumber}
                                  className="px-3 py-2 bg-gray-800 text-white text-sm rounded-lg hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                              >
                                  {sendingTest ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                                  Invia Test
                              </button>
                          </div>
                          <p className="text-[10px] text-gray-500 mt-1">Il messaggio verrà inviato utilizzando i dati dell'ultima prenotazione disponibile o dati fittizi.</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2">
                        <span className="text-sm">Attiva messaggio</span>
                        <input
                          aria-label="Attiva messaggio"
                          type="checkbox"
                          checked={form.is_active}
                          onChange={() => setForm(f => ({ ...f, is_active: !f.is_active }))}
                          className="w-5 h-5 accent-blue-600"
                        />
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={onCancel}
                          className="px-4 py-2 text-sm bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-all duration-300 ease-in-out"
                        >
                          Annulla
                        </button>
                        <button
                          onClick={onSave}
                          disabled={saving || !canSave}
                          className={`px-4 py-2 text-sm rounded-lg font-medium transition-colors ${
                            saving
                              ? 'bg-blue-400 text-white cursor-not-allowed'
                              : (canSave ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-gray-300 text-gray-600 cursor-not-allowed')
                          }`}
                        >
                          {saving ? (
                            <span className="inline-flex items-center gap-2">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Salvataggio...
                            </span>
                          ) : (
                            form.id ? 'Salva Modifiche' : 'Salva messaggio'
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {toast && (
        <div className="fixed top-4 right-4 z-50">
          <div className="bg-gray-900 text-white text-sm px-4 py-2 rounded-lg shadow-lg transition-all duration-300" role="status" aria-live="polite">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
};

export default AutoMessagesTab;