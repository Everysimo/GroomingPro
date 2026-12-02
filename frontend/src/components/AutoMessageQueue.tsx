import React, { useEffect, useState } from 'react';
import { Loader2, Trash2, Clock, CheckCircle, AlertCircle, RefreshCw, Edit2 } from 'lucide-react';
import api from '../api/axios';

interface QueuedMessage {
  id: number;
  message_type: string;
  recipient_phone: string;
  recipient_name?: string;
  status: string;
  scheduled_at: string;
  created_at: string;
  error_message?: string;
  retry_count: number;
}

const AutoMessageQueue: React.FC = () => {
  const [messages, setMessages] = useState<QueuedMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'failed' | 'sent'>('pending');
  const [editingMsg, setEditingMsg] = useState<QueuedMessage | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');

  useEffect(() => {
    fetchQueue();
  }, [statusFilter]);

  const fetchQueue = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/auto-messages/queue?status=${statusFilter}`);
      setMessages(res.data);
    } catch (e: any) {
      console.error('Error fetching queue', e);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Sei sicuro di voler eliminare questo messaggio dalla coda?')) return;
    try {
      await api.delete(`/auto-messages/queue/${id}`);
      setMessages(messages.filter(m => m.id !== id));
    } catch (e: any) {
      alert('Errore durante l\'eliminazione: ' + (e.response?.data?.msg || e.message));
    }
  };

  const handleEdit = (m: QueuedMessage) => {
    setEditingMsg(m);
    if (m.scheduled_at) {
        const d = new Date(m.scheduled_at);
        setEditDate(d.toISOString().split('T')[0]);
        setEditTime(d.toTimeString().substring(0, 5));
    } else {
        setEditDate('');
        setEditTime('');
    }
  };

  const saveEdit = async () => {
    if (!editingMsg || !editDate || !editTime) return;
    try {
        const d = new Date(`${editDate}T${editTime}:00`);
        const res = await api.put(`/auto-messages/queue/${editingMsg.id}`, { scheduled_at: d.toISOString() });
        setMessages(messages.map(m => m.id === editingMsg.id ? { ...m, scheduled_at: res.data.scheduled_at } : m));
        setEditingMsg(null);
    } catch (e: any) {
        alert('Errore modifica: ' + (e.response?.data?.msg || e.message));
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="p-4 border-b border-gray-200 flex justify-between items-center bg-gray-50">
        <div className="flex gap-2">
          {(['pending', 'failed', 'sent'] as const).map(status => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors capitalize ${statusFilter === status ? 'bg-blue-600 text-white shadow-sm' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'}`}
            >
              {status === 'pending' ? 'In Attesa' : status === 'failed' ? 'Falliti' : 'Inviati'}
            </button>
          ))}
        </div>
        <button onClick={fetchQueue} className="p-2 text-gray-500 hover:bg-gray-200 rounded-lg transition-colors">
          <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="p-0">
        {loading ? (
          <div className="p-8 flex justify-center text-gray-500">
            <Loader2 className="animate-spin w-6 h-6 mr-2" /> Caricamento...
          </div>
        ) : messages.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            Nessun messaggio {statusFilter} trovato.
          </div>
        ) : (
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Tipo</th>
                <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Destinatario</th>
                <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Programmato Per</th>
                <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Stato</th>
                <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {messages.map(m => (
                <tr key={m.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <span className="text-sm font-medium text-gray-900">{m.message_type}</span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {m.recipient_name ? `${m.recipient_name} (${m.recipient_phone})` : m.recipient_phone}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {m.scheduled_at ? new Date(m.scheduled_at).toLocaleString('it-IT') : '-'}
                  </td>
                  <td className="px-6 py-4">
                    {m.status === 'pending' && <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 bg-blue-50 px-2 py-1 rounded-full"><Clock size={12} /> In Attesa</span>}
                    {m.status === 'sent' && <span className="inline-flex items-center gap-1 text-xs font-medium text-green-600 bg-green-50 px-2 py-1 rounded-full"><CheckCircle size={12} /> Inviato</span>}
                    {m.status === 'failed' && (
                      <div className="flex flex-col gap-1">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600 bg-red-50 px-2 py-1 rounded-full w-fit"><AlertCircle size={12} /> Fallito ({m.retry_count} retry)</span>
                        {m.error_message && <span className="text-xs text-red-500 max-w-xs truncate" title={m.error_message}>{m.error_message}</span>}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    {(m.status === 'pending' || m.status === 'failed') && (
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => handleEdit(m)}
                          className="text-gray-400 hover:text-blue-600 p-2 transition-colors rounded-full hover:bg-blue-50"
                          title="Modifica Orario"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button
                          onClick={() => handleDelete(m.id)}
                          className="text-gray-400 hover:text-red-600 p-2 transition-colors rounded-full hover:bg-red-50"
                          title="Elimina"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editingMsg && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6">
            <h3 className="text-lg font-bold mb-4 text-gray-800">Modifica Orario di Invio</h3>
            <p className="text-sm text-gray-600 mb-4">
              Modifica l'orario programmato per il messaggio a <strong>{editingMsg.recipient_name || editingMsg.recipient_phone}</strong>.
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Data</label>
                <input
                  type="date"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Ora</label>
                <input
                  type="time"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  value={editTime}
                  onChange={(e) => setEditTime(e.target.value)}
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setEditingMsg(null)}
                className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              >
                Annulla
              </button>
              <button
                onClick={saveEdit}
                className="px-4 py-2 text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors"
              >
                Salva
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AutoMessageQueue;