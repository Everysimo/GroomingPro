import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { Shield, Trash2, AlertTriangle, Eye, Lock, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const PrivacyTab = () => {
  const [userData, setUserData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [deletionStatus, setDeletionStatus] = useState<'idle' | 'requested' | 'confirmed'>('idle');
  const [requestId, setRequestId] = useState<string | null>(null);
  const [confirmationCode, setConfirmationCode] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const navigate = useNavigate();

  const fetchUserData = async () => {
    try {
      setLoading(true);
      const res = await api.get('/privacy/my-data');
      setUserData(res.data);
    } catch (err: any) {
      setError('Errore nel caricamento dei dati.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestDeletion = async () => {
    if (!window.confirm("Sei sicuro di voler avviare la procedura di eliminazione? Riceverai un codice via email.")) {
        return;
    }
    
    try {
      setLoading(true);
      setError('');
      const res = await api.post('/privacy/delete-request');
      setRequestId(res.data.request_id);
      setDeletionStatus('requested');
      setMessage(res.data.msg);
    } catch (err: any) {
      setError(err.response?.data?.msg || 'Errore nella richiesta.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDeletion = async () => {
    if (!requestId || !confirmationCode) {
        setError("Inserisci il codice di conferma.");
        return;
    }

    if (!window.confirm("ATTENZIONE: Questa operazione è IRREVERSIBILE. Tutti i tuoi dati verranno cancellati permanentemente. Procedere?")) {
        return;
    }

    try {
      setLoading(true);
      setError('');
      const res = await api.post('/privacy/delete-confirm', {
        request_id: requestId,
        code: confirmationCode
      });
      setDeletionStatus('confirmed');
      setMessage(res.data.msg);
      
      // Logout user after success
      setTimeout(() => {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          window.location.href = '/login';
      }, 3000);
      
    } catch (err: any) {
      setError(err.response?.data?.msg || 'Errore nella conferma.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100">
          <h2 className="text-lg font-semibold flex items-center gap-2 mb-1">
            <Shield className="w-5 h-5 text-indigo-600" />
            Privacy e Dati Personali
          </h2>
          <p className="text-gray-500 text-sm">Gestisci i tuoi dati e le opzioni di privacy.</p>
        </div>

        <div className="p-6 space-y-8">
          
          {/* Section 1: View Data */}
          <div>
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-medium text-gray-900 flex items-center gap-2">
                    <Eye className="w-4 h-4 text-gray-500" />
                    I Miei Dati
                </h3>
                <button 
                    onClick={fetchUserData}
                    className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
                >
                    {userData ? 'Aggiorna' : 'Visualizza Dati'}
                </button>
            </div>
            
            {userData && (
                <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 overflow-auto max-h-96 text-sm font-mono">
                    <pre>{JSON.stringify(userData, null, 2)}</pre>
                </div>
            )}
          </div>

          <hr className="border-gray-100" />

          {/* Section 2: Delete Account */}
          <div>
            <h3 className="font-medium text-red-600 flex items-center gap-2 mb-2">
                <Trash2 className="w-4 h-4" />
                Eliminazione Account (Zona Pericolo)
            </h3>
            <p className="text-sm text-gray-500 mb-4">
                L'eliminazione dell'account è permanente e irreversibile. Rimuoverà tutti i tuoi dati personali, le impostazioni del negozio, i clienti e le prenotazioni associate.
            </p>

            {error && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative">
                    <span className="block sm:inline">{error}</span>
                </div>
            )}

            {message && (
                <div className="mb-4 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded relative flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    <span className="block sm:inline">{message}</span>
                </div>
            )}

            {deletionStatus === 'idle' && (
                <button
                    onClick={handleRequestDeletion}
                    disabled={loading}
                    className="px-4 py-2 bg-white border border-red-300 text-red-600 rounded-lg hover:bg-red-50 font-medium transition-colors flex items-center gap-2"
                >
                    <AlertTriangle className="w-4 h-4" />
                    Richiedi Eliminazione Account
                </button>
            )}

            {deletionStatus === 'requested' && (
                <div className="bg-white p-4 border border-indigo-100 rounded-lg shadow-sm max-w-md">
                    <h4 className="text-sm font-bold text-gray-800 mb-2">Verifica Richiesta</h4>
                    <p className="text-xs text-gray-600 mb-3">
                        Abbiamo inviato un codice di conferma alla tua email. Inseriscilo qui sotto per procedere.
                    </p>
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={confirmationCode}
                            onChange={(e) => setConfirmationCode(e.target.value)}
                            placeholder="Codice a 6 cifre"
                            className="flex-1 border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                        />
                        <button
                            onClick={handleConfirmDeletion}
                            disabled={loading}
                            className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 text-sm font-bold"
                        >
                            {loading ? 'Elaborazione...' : 'Conferma Eliminazione'}
                        </button>
                    </div>
                </div>
            )}
            
            {deletionStatus === 'confirmed' && (
                <div className="text-center py-4">
                    <p className="text-green-600 font-medium">Account eliminato con successo. Verrai disconnesso a breve.</p>
                </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};

export default PrivacyTab;
