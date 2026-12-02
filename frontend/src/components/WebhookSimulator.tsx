import React, { useState } from 'react';
import { RefreshCw, CheckCircle, XCircle } from 'lucide-react';
import api from '../api/axios';

interface WebhookSimulatorProps {
  onSuccess: () => void;
}

const WebhookSimulator: React.FC<WebhookSimulatorProps> = ({ onSuccess }) => {
  const [bookingId, setBookingId] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('393330000000');
  const [action, setAction] = useState<'confirm' | 'cancel'>('confirm');
  const [loading, setLoading] = useState(false);

  const simulateWebhook = async () => {
    if (!bookingId) return;
    setLoading(true);
    try {
        // Construct the payload as WhatsApp would send it
        const payload = {
            object: "whatsapp_business_account",
            entry: [{
                changes: [{
                    value: {
                        messages: [{
                            from: phoneNumber, // Simulated user phone
                            id: "wamid.simulated." + Date.now(),
                            type: "interactive",
                            interactive: {
                                type: "button_reply",
                                button_reply: {
                                    id: `${action}_${bookingId}`,
                                    title: action === 'confirm' ? "Conferma" : "Disdici"
                                }
                            }
                        }]
                    }
                }]
            }]
        };

        // Post to the webhook endpoint (mounted at /api/ or /)
        await api.post('/', payload);
        
        // alert(`Webhook simulato: ${action} per prenotazione #${bookingId} da ${phoneNumber}`);
        onSuccess();
    } catch (e: any) {
        console.error(e);
        alert('Errore simulazione: ' + (e.response?.data?.error || e.message));
    } finally {
        setLoading(false);
    }
  };

  return (
    <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm mt-4">
        <h3 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
            <RefreshCw className="w-4 h-4" />
            Simulatore Webhook (Bypass Dev Mode)
        </h3>
        <div className="flex items-center gap-2 flex-wrap">
            <input 
                type="number" 
                placeholder="ID Pren." 
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                className="w-24 px-3 py-2 text-sm border border-gray-300 rounded-lg"
            />
            <input 
                type="text" 
                placeholder="Telefono (es. 39333...)" 
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-40 px-3 py-2 text-sm border border-gray-300 rounded-lg"
            />
            <select 
                value={action} 
                onChange={(e: any) => setAction(e.target.value)}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
            >
                <option value="confirm">Conferma</option>
                <option value="cancel">Disdici</option>
            </select>
            <button 
                onClick={simulateWebhook}
                disabled={loading || !bookingId}
                className={`px-4 py-2 text-white text-sm font-medium rounded-lg flex items-center gap-2 transition-colors ${action === 'confirm' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}`}
            >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : (action === 'confirm' ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />)}
                Simula
            </button>
        </div>
        <p className="text-[10px] text-gray-500 mt-2">
            Usa questo strumento per testare la logica di conferma/cancellazione. Assicurati che il telefono corrisponda a quello del cliente della prenotazione (controllo sicurezza attivo).
        </p>
    </div>
  );
};

export default WebhookSimulator;
