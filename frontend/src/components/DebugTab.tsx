import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { useNotifications } from '../context/NotificationContext';
import { RefreshCw, Play, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';

const DebugTab = () => {
  const { isConnected, socket } = useNotifications();
  const [queueStatus, setQueueStatus] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [processResult, setProcessResult] = useState<string | null>(null);

  useEffect(() => {
    fetchQueueStatus();
  }, []);

  const fetchQueueStatus = async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/debug/queue');
      setQueueStatus(res.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleProcessQueue = async () => {
    try {
      setLoading(true);
      const res = await api.post('/admin/debug/process-queue');
      setProcessResult(`Success: ${res.data.msg}`);
      fetchQueueStatus();
    } catch (e: any) {
      setProcessResult(`Error: ${e.response?.data?.error || e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleTestNotification = async () => {
    try {
        await api.post('/admin/debug/test-notification');
        alert("Notifica inviata! Controlla la campanella.");
    } catch (e: any) {
        alert("Errore invio notifica: " + e.message);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="p-6 border-b border-gray-100">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-1">
          <AlertTriangle className="w-5 h-5 text-orange-500" />
          Debug & Diagnostica
        </h2>
        <p className="text-gray-500 text-sm">Strumenti per verificare il funzionamento del sistema.</p>
      </div>

      <div className="p-6 space-y-8">
        {/* Socket Status */}
        <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
            <div className="flex items-center gap-3">
                {isConnected ? <CheckCircle className="text-green-500" /> : <XCircle className="text-red-500" />}
                <div>
                    <h3 className="font-medium text-gray-900">Stato WebSocket</h3>
                    <p className="text-sm text-gray-500">
                        {isConnected ? "Connesso al server real-time." : "Disconnesso. Le notifiche non arriveranno in tempo reale."}
                    </p>
                </div>
            </div>
            <button 
                onClick={handleTestNotification}
                className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg text-sm font-medium hover:bg-blue-200"
            >
                Invia Notifica Test
            </button>
        </div>

        <hr className="border-gray-100" />

        {/* Queue Status */}
        <div>
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-medium text-gray-900">Coda Messaggi WhatsApp</h3>
                <button 
                    onClick={fetchQueueStatus}
                    className="p-2 text-gray-400 hover:text-gray-600 rounded-full"
                >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
                    <div className="text-sm text-blue-600 font-medium">In Attesa</div>
                    <div className="text-2xl font-bold text-blue-800">{queueStatus?.pending_count ?? '-'}</div>
                </div>
            </div>

            {queueStatus?.pending?.length > 0 && (
                <div className="mb-6">
                    <h4 className="text-sm font-medium text-gray-700 mb-2">Messaggi in attesa:</h4>
                    <div className="bg-gray-50 rounded-lg p-3 text-xs font-mono overflow-auto max-h-40">
                        {queueStatus.pending.map((m: any) => (
                            <div key={m.id} className="border-b border-gray-200 last:border-0 py-1">
                                [ID: {m.id}] {m.message_type} (Sched: {m.scheduled_at})
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {queueStatus?.failed_recent?.length > 0 && (
                <div className="mb-6">
                    <h4 className="text-sm font-medium text-red-700 mb-2">Ultimi Errori:</h4>
                    <div className="bg-red-50 rounded-lg p-3 text-xs font-mono overflow-auto max-h-40">
                        {queueStatus.failed_recent.map((m: any) => (
                            <div key={m.id} className="border-b border-red-200 last:border-0 py-1 text-red-800">
                                [ID: {m.id}] {m.message_type}: {m.failure_reason}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div className="flex items-center justify-between bg-gray-50 p-4 rounded-lg border border-gray-200">
                <div>
                    <h4 className="font-medium text-gray-900">Forza Elaborazione Coda</h4>
                    <p className="text-xs text-gray-500">Se i messaggi sono bloccati, prova a forzare l'invio.</p>
                </div>
                <button 
                    onClick={handleProcessQueue}
                    disabled={loading}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium disabled:opacity-50"
                >
                    <Play className="w-4 h-4" /> Esegui Ora
                </button>
            </div>
            
            {processResult && (
                <div className={`mt-4 p-3 rounded-lg text-sm ${processResult.startsWith('Success') ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                    {processResult}
                </div>
            )}
        </div>
      </div>
    </div>
  );
};

export default DebugTab;
