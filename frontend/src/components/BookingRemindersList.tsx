import React, { useEffect, useState } from 'react';
import { format, addDays, startOfToday } from 'date-fns';
import { it } from 'date-fns/locale';
import { Search, Calendar, Send, CheckCircle, AlertCircle, Loader2, RefreshCw, Filter } from 'lucide-react';
import api from '../api/axios';

import WebhookSimulator from './WebhookSimulator';

interface Booking {
  id: number;
  datetime: string;
  customer_name: string;
  customer_phone: string;
  status: string;
  notes?: string;
  // We might need to infer services from somewhere if the API doesn't return them directly in the top level
  // The get_bookings API returns a dict. Let's assume we can get service info or just display generic info.
  // Actually the get_bookings in routes.py enriches with customer_name but doesn't explicitly list services in the top level dict
  // unless to_dict() of Booking includes them. 
  // Let's assume to_dict() includes 'services' or similar.
  services?: any[]; 
}

const BookingRemindersList: React.FC = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'tomorrow' | 'week'>('tomorrow');
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetchBookings();
  }, [dateFilter]);

  const fetchBookings = async () => {
    setLoading(true);
    try {
      const params: any = {};
      const today = startOfToday();
      
      if (dateFilter === 'today') {
        params.from = format(today, 'yyyy-MM-dd');
        params.to = format(today, 'yyyy-MM-dd');
      } else if (dateFilter === 'tomorrow') {
        const tmr = addDays(today, 1);
        params.from = format(tmr, 'yyyy-MM-dd');
        params.to = format(tmr, 'yyyy-MM-dd');
      } else if (dateFilter === 'week') {
        params.from = format(today, 'yyyy-MM-dd');
        params.to = format(addDays(today, 7), 'yyyy-MM-dd');
      } else {
        // Active/Future bookings
        params.from = format(today, 'yyyy-MM-dd');
      }

      if (search) {
          params.search = search;
      }

      const res = await api.get('/admin/bookings', { params });
      
      // Filter out cancelled or completed if needed, though API might return all.
      // We are interested in 'confirmed' or 'pending' mainly for reminders.
      const activeBookings = res.data.filter((b: Booking) => 
        b.status !== 'cancelled' && b.status !== 'completed' && b.status !== 'deleted'
      );
      
      setBookings(activeBookings);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const sendReminder = async (id: number) => {
    setSendingId(id);
    try {
        await api.post(`/admin/bookings/${id}/send-reminder`);
        alert(`Promemoria inviato per la prenotazione #${id}`);
    } catch (e: any) {
        console.error(e);
        alert('Errore: ' + (e.response?.data?.error || 'Errore sconosciuto'));
    } finally {
        setSendingId(null);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
      e.preventDefault();
      fetchBookings();
  };

  return (
    <div className="flex flex-col h-full bg-gray-50 rounded-lg border border-gray-200 overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 bg-white border-b border-gray-200 flex flex-col md:flex-row justify-between gap-4">
          
          {/* Filters */}
          <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-lg self-start">
              <button 
                onClick={() => setDateFilter('today')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${dateFilter === 'today' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
              >
                  Oggi
              </button>
              <button 
                onClick={() => setDateFilter('tomorrow')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${dateFilter === 'tomorrow' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
              >
                  Domani
              </button>
              <button 
                onClick={() => setDateFilter('week')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${dateFilter === 'week' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
              >
                  Prossimi 7 gg
              </button>
              <button 
                onClick={() => setDateFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${dateFilter === 'all' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
              >
                  Tutti Attivi
              </button>
          </div>

          {/* Search */}
          <form onSubmit={handleSearch} className="relative w-full md:w-64">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
              <input 
                  type="text" 
                  placeholder="Cerca cliente..." 
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              />
          </form>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
          {loading ? (
              <div className="flex flex-col items-center justify-center h-40 text-gray-400">
                  <Loader2 className="w-8 h-8 animate-spin mb-2" />
                  <span className="text-sm">Caricamento prenotazioni...</span>
              </div>
          ) : bookings.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-40 text-gray-400">
                  <Calendar className="w-8 h-8 mb-2 opacity-50" />
                  <span className="text-sm">Nessuna prenotazione trovata per il periodo selezionato.</span>
              </div>
          ) : (
              <table className="w-full text-left border-collapse">
                  <thead className="bg-gray-50 sticky top-0 z-10">
                      <tr>
                          <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-200">ID</th>
                          <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-200">Data e Ora</th>
                          <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-200">Cliente</th>
                          <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-200">Stato</th>
                          <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-200 text-right">Azioni</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                      {bookings.map((b) => (
                          <tr key={b.id} className="hover:bg-gray-50 transition-colors">
                              <td className="px-6 py-4 text-sm text-gray-500 font-mono">#{b.id}</td>
                              <td className="px-6 py-4 text-sm text-gray-900 font-medium">
                                  {format(new Date(b.datetime), 'dd MMM yyyy', { locale: it })}
                                  <span className="ml-2 text-gray-500 font-normal">
                                      {format(new Date(b.datetime), 'HH:mm')}
                                  </span>
                              </td>
                              <td className="px-6 py-4">
                                  <div className="text-sm font-medium text-gray-900">{b.customer_name}</div>
                                  <div className="text-xs text-gray-500">{b.customer_phone}</div>
                              </td>
                              <td className="px-6 py-4">
                                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium
                                      ${b.status === 'confirmed' ? 'bg-green-100 text-green-800' : 
                                        b.status === 'pending' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800'}`}>
                                      {b.status === 'confirmed' ? 'Confermata' : 
                                       b.status === 'pending' ? 'In Attesa' : b.status}
                                  </span>
                              </td>
                              <td className="px-6 py-4 text-right">
                                  <button 
                                      onClick={() => sendReminder(b.id)}
                                      disabled={sendingId === b.id}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 text-purple-700 hover:bg-purple-100 rounded-md text-xs font-medium transition-colors disabled:opacity-50"
                                  >
                                      {sendingId === b.id ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                          <Send className="w-3.5 h-3.5" />
                                      )}
                                      Invia Promemoria
                                  </button>
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          )}
      </div>
      
      <div className="p-3 bg-gray-50 border-t border-gray-200 text-xs text-gray-500 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-blue-500" />
            <span>Vengono mostrate solo le prenotazioni attive (non cancellate/completate). Il promemoria userà il template standard "booking_reminder".</span>
          </div>
          
          <WebhookSimulator onSuccess={fetchBookings} />
      </div>
    </div>
  );
};

// Simple Icon component for the info footer
function Info(props: any) {
    return (
        <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
    )
}

export default BookingRemindersList;
