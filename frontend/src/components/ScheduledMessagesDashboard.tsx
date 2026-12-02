import React, { useEffect, useState } from 'react';
import { Loader2, RefreshCw, Send, CheckCircle, AlertCircle, Clock, Eye, Activity, Filter, Info } from 'lucide-react';
import api from '../api/axios';

interface MessagePreview {
  id: number;
  message_type: string;
  status: string;
  scheduled_at: string | null;
  content_snapshot: string | null;
}

interface DashboardBooking {
  booking_id: number;
  customer_name: string;
  customer_phone: string;
  datetime: string | null;
  status: string;
  messages: MessagePreview[];
}

interface SystemMetrics {
  pending_count: number;
  failed_count: number;
  sent_count: number;
  timestamp: string;
  rules_metrics: any[];
  scheduler_logs: any[];
}

const ScheduledMessagesDashboard: React.FC = () => {
  const [bookings, setBookings] = useState<DashboardBooking[]>([]);
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  
  // Filtri
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [msgStatusFilter, setMsgStatusFilter] = useState('');

  // Anteprima
  const [selectedMessage, setSelectedMessage] = useState<MessagePreview | null>(null);

  // Invio manuale batch
  const [sendingBatch, setSendingBatch] = useState(false);
  const [batchResult, setBatchResult] = useState<{processed: number, success: number, failed: number, total_found: number} | null>(null);
  
  // Use local date for default to match user expectation
  const [manualBatchDate, setManualBatchDate] = useState(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams();
      if (statusFilter) queryParams.append('status', statusFilter);
      if (dateFilter) queryParams.append('date', dateFilter);
      if (msgStatusFilter) queryParams.append('msg_status', msgStatusFilter);

      const [bookingsRes, metricsRes] = await Promise.all([
        api.get(`/auto-messages/dashboard-bookings?${queryParams.toString()}`),
        api.get('/auto-messages/system-metrics')
      ]);
      setBookings(bookingsRes.data);
      setMetrics(metricsRes.data);
    } catch (e) {
      console.error('Errore nel caricamento della dashboard', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [statusFilter, dateFilter, msgStatusFilter]);

  const handleTriggerBatch = async () => {
    if (!manualBatchDate) {
      alert("Seleziona una data valida per il batch.");
      return;
    }
    if (!window.confirm(`Sei sicuro di voler avviare il batch manuale per il giorno ${manualBatchDate}? Questo invierà i reminder per le prenotazioni di quel giorno e del successivo.`)) return;
    
    setSendingBatch(true);
    setBatchResult(null);
    try {
      const res = await api.post('/auto-messages/trigger-batch-reminder', { date: manualBatchDate });
      setBatchResult(res.data);
      await fetchData();
    } catch (e: any) {
      alert("Errore durante l'invio batch: " + (e.response?.data?.error || e.message));
    } finally {
      setSendingBatch(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch(status) {
      case 'pending': return <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 bg-blue-50 px-2 py-1 rounded-full"><Clock size={12} /> In Attesa</span>;
      case 'sent': return <span className="inline-flex items-center gap-1 text-xs font-medium text-green-600 bg-green-50 px-2 py-1 rounded-full"><CheckCircle size={12} /> Inviato</span>;
      case 'failed': return <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600 bg-red-50 px-2 py-1 rounded-full"><AlertCircle size={12} /> Fallito</span>;
      default: return <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-full">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Azioni Rapide */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-800">Dashboard Messaggi Automatici</h2>
          <p className="text-sm text-gray-500 mt-1">Monitora e gestisci i messaggi programmati per le prenotazioni</p>
        </div>
        
        <div className="flex items-center gap-3 w-full md:w-auto">
          {/* Manual Batch Controls */}
          <div className="flex items-center gap-2 border-r border-gray-200 pr-3 mr-1">
             <input 
               type="date" 
               className="text-sm border border-gray-300 rounded px-2 py-1.5"
               value={manualBatchDate}
               onChange={(e) => setManualBatchDate(e.target.value)}
             />
             <button 
               onClick={handleTriggerBatch}
               disabled={sendingBatch}
               className="flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
             >
               {sendingBatch ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
               Batch Manuale
             </button>
          </div>

          <button 
            onClick={fetchData} 
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Aggiorna dati"
          >
            <RefreshCw size={20} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>
      
      {/* Batch Result Notification */}
      {batchResult && (
        <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg flex flex-col gap-2">
            <div className="flex items-center justify-between">
                <span className="font-semibold text-blue-800">Risultato Batch Manuale</span>
                <span className="text-xs text-blue-600">{new Date().toLocaleTimeString()}</span>
            </div>
            <div className="grid grid-cols-4 gap-4 text-sm">
                <div>Totale Trovati: <span className="font-bold">{batchResult.total_found}</span></div>
                <div>Processati: <span className="font-bold">{batchResult.processed}</span></div>
                <div className="text-green-600">Successi: <span className="font-bold">{batchResult.success}</span></div>
                <div className="text-red-600">Falliti: <span className="font-bold">{batchResult.failed}</span></div>
            </div>
        </div>
      )}

      {/* Metriche di Sistema */}
      {metrics && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex items-center gap-4">
              <div className="p-3 bg-blue-50 text-blue-600 rounded-lg"><Clock size={24} /></div>
              <div>
                <p className="text-sm text-gray-500 font-medium">In Coda</p>
                <p className="text-2xl font-bold text-gray-800">{metrics.pending_count}</p>
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex items-center gap-4">
              <div className="p-3 bg-green-50 text-green-600 rounded-lg"><CheckCircle size={24} /></div>
              <div>
                <p className="text-sm text-gray-500 font-medium">Inviati</p>
                <p className="text-2xl font-bold text-gray-800">{metrics.sent_count}</p>
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex items-center gap-4">
              <div className="p-3 bg-red-50 text-red-600 rounded-lg"><AlertCircle size={24} /></div>
              <div>
                <p className="text-sm text-gray-500 font-medium">Falliti</p>
                <p className="text-2xl font-bold text-gray-800">{metrics.failed_count}</p>
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex items-center gap-4">
              <div className="p-3 bg-gray-50 text-gray-600 rounded-lg"><Activity size={24} /></div>
              <div>
                <p className="text-sm text-gray-500 font-medium">Ultimo Controllo Globale</p>
                <p className="text-sm font-bold text-gray-800">{new Date(metrics.timestamp).toLocaleTimeString()}</p>
              </div>
            </div>
          </div>
          
          {metrics.rules_metrics && metrics.rules_metrics.length > 0 && (
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200">
              <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                <Activity size={16} className="text-gray-400" /> Stato Esecuzione Regole (Scheduler)
              </h4>
              <div className="flex flex-wrap gap-3">
                {metrics.rules_metrics.map((r, i) => (
                  <div key={i} className="flex flex-col bg-gray-50 border border-gray-100 rounded-lg p-2 px-3 text-xs">
                    <span className="text-gray-500 uppercase tracking-wider text-[10px] font-bold">
                      Regola #{r.rule_id} ({r.trigger_type})
                    </span>
                    <span className="text-gray-800 mt-1">
                      {r.last_run_at ? new Date(r.last_run_at).toLocaleString('it-IT') : 'Mai eseguita'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filtri & Tabella */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col md:flex-row h-[600px]">
        {/* Main List */}
        <div className="flex-1 flex flex-col border-r border-gray-200">
          <div className="p-4 border-b border-gray-200 bg-gray-50 flex gap-2 overflow-x-auto">
            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-300 text-sm">
              <Filter size={16} className="text-gray-400" />
              <input 
                type="date" 
                value={dateFilter} 
                onChange={e => setDateFilter(e.target.value)}
                className="outline-none text-gray-700 bg-transparent"
              />
            </div>
            <select 
              value={statusFilter} 
              onChange={e => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm outline-none bg-white"
            >
              <option value="">Tutti gli stati (Prenotazione)</option>
              <option value="pending">In Attesa</option>
              <option value="confirmed">Confermata</option>
            </select>
            <select 
              value={msgStatusFilter} 
              onChange={e => setMsgStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm outline-none bg-white"
            >
              <option value="">Tutti gli stati (Messaggio)</option>
              <option value="pending">In Attesa</option>
              <option value="sent">Inviato</option>
              <option value="failed">Fallito</option>
            </select>
          </div>
          
          <div className="flex-1 overflow-y-auto p-0">
            {loading ? (
              <div className="p-12 flex justify-center text-gray-500">
                <Loader2 className="animate-spin w-8 h-8" />
              </div>
            ) : bookings.length === 0 ? (
              <div className="p-12 text-center text-gray-500">
                Nessuna prenotazione trovata per i filtri selezionati.
              </div>
            ) : (
              <table className="w-full text-left">
                <thead className="bg-white sticky top-0 border-b border-gray-200 shadow-sm z-10">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">ID Prenotazione</th>
                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Cliente</th>
                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Scadenza</th>
                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Messaggi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {bookings.map(b => (
                    <tr key={b.booking_id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">#{b.booking_id}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {b.customer_name} <br/>
                        <span className="text-xs text-gray-400">{b.customer_phone}</span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {b.datetime ? new Date(b.datetime).toLocaleString('it-IT') : '-'}
                        <br/>
                        <span className={`text-xs px-1.5 py-0.5 rounded-full ${b.status === 'attesa' || b.status === 'pending' ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'}`}>
                          {b.status === 'pending' || b.status === 'attesa' ? 'In Attesa' : b.status === 'confirmed' ? 'Confermata' : b.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-2">
                          {b.messages.length === 0 ? (
                            <span className="text-xs text-gray-400">Nessun messaggio</span>
                          ) : (
                            b.messages.map(m => (
                              <div key={m.id} className="flex items-center justify-between bg-white border border-gray-200 p-2 rounded-lg shadow-sm">
                                <div className="flex flex-col gap-1">
                                  <span className="text-xs font-semibold text-gray-700 uppercase">{m.message_type}</span>
                                  {getStatusBadge(m.status)}
                                </div>
                                <div className="flex flex-col items-end gap-1">
                                  <span className="text-xs text-gray-500">
                                    {m.scheduled_at ? new Date(m.scheduled_at).toLocaleTimeString('it-IT', {hour: '2-digit', minute:'2-digit'}) : ''}
                                  </span>
                                  <button 
                                    onClick={() => setSelectedMessage(m)}
                                    className="text-purple-600 hover:text-purple-800 bg-purple-50 p-1 rounded-md transition-colors"
                                    title="Anteprima Messaggio"
                                  >
                                    <Eye size={16} />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Preview Panel */}
        <div className="w-full md:w-80 bg-gray-50 flex flex-col">
          <div className="p-4 border-b border-gray-200 bg-white">
            <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider flex items-center gap-2">
              <Eye size={16} className="text-purple-600" /> Anteprima Messaggio
            </h3>
          </div>
          <div className="flex-1 p-4 overflow-y-auto">
            {selectedMessage ? (
              <div className="space-y-4">
                <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
                  <p className="text-xs text-gray-500 mb-1 uppercase font-semibold">Tipo Messaggio</p>
                  <p className="text-sm font-medium text-gray-800">{selectedMessage.message_type}</p>
                </div>
                
                <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
                  <p className="text-xs text-gray-500 mb-1 uppercase font-semibold">Stato</p>
                  {getStatusBadge(selectedMessage.status)}
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
                  <p className="text-xs text-gray-500 mb-1 uppercase font-semibold">Orario Schedulato</p>
                  <p className="text-sm text-gray-800">
                    {selectedMessage.scheduled_at ? new Date(selectedMessage.scheduled_at).toLocaleString('it-IT') : 'Non impostato'}
                  </p>
                </div>

                <div className="bg-[#e5ddd5] p-4 rounded-xl shadow-sm relative">
                  <p className="text-xs text-gray-500 mb-2 uppercase font-semibold text-center">Anteprima Contenuto</p>
                  <div className="bg-white p-3 rounded-lg text-sm text-gray-800 whitespace-pre-wrap relative shadow-sm border border-gray-100">
                    {selectedMessage.content_snapshot ? (
                      selectedMessage.content_snapshot
                    ) : (
                      <span className="text-gray-400 italic">Nessuna anteprima disponibile (il contenuto verrà generato al momento dell'invio).</span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-gray-400 text-center space-y-3">
                <Eye size={32} className="text-gray-300" />
                <p className="text-sm">Seleziona un messaggio dalla lista per visualizzarne l'anteprima esatta.</p>
              </div>
            )}
          </div>
        </div>
        {/* Scheduler Logs */}
        {metrics?.scheduler_logs && metrics.scheduler_logs.length > 0 && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-600" /> Log Schedulazione Recenti
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-2 font-medium text-gray-500">Data Run</th>
                    <th className="px-4 py-2 font-medium text-gray-500">Tipo</th>
                    <th className="px-4 py-2 font-medium text-gray-500">Stato</th>
                    <th className="px-4 py-2 font-medium text-gray-500">Processati</th>
                    <th className="px-4 py-2 font-medium text-gray-500">Errori</th>
                    <th className="px-4 py-2 font-medium text-gray-500">Completato</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {metrics.scheduler_logs.map((log, idx) => (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="px-4 py-2 text-gray-900">{log.run_date}</td>
                      <td className="px-4 py-2 text-gray-600 capitalize">{log.trigger_type}</td>
                      <td className="px-4 py-2">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          log.status === 'success' ? 'bg-green-100 text-green-800' :
                          log.status === 'running' ? 'bg-blue-100 text-blue-800' :
                          log.status === 'failed' ? 'bg-red-100 text-red-800' :
                          'bg-yellow-100 text-yellow-800'
                        }`}>
                          {log.status}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-gray-600">{log.processed}</td>
                      <td className="px-4 py-2 text-gray-600">{log.errors > 0 ? <span className="text-red-600 font-bold">{log.errors}</span> : '0'}</td>
                      <td className="px-4 py-2 text-gray-500">{log.completed_at ? new Date(log.completed_at).toLocaleTimeString() : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default ScheduledMessagesDashboard;
