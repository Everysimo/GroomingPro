import React, { useEffect, useState } from 'react';
import { Users, Settings as SettingsIcon, CheckCircle, XCircle } from 'lucide-react';
import api from '../api/axios';

interface Groomer {
    id: number;
    username: string;
    email: string;
    created_at: string;
    store_settings?: {
        is_whatsapp_enabled: boolean;
        is_telegram_enabled: boolean;
        is_sms_enabled: boolean;
    };
}

const SystemGroomers = () => {
    const [groomers, setGroomers] = useState<Groomer[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        fetchGroomers();
    }, []);

    const fetchGroomers = async () => {
        try {
            const res = await api.get('/system-admin/groomers');
            setGroomers(res.data);
            setError(null);
        } catch (err: any) {
            setError('Errore nel caricamento dei tolettatori');
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const toggleChannel = async (adminId: number, channel: 'is_whatsapp_enabled' | 'is_telegram_enabled' | 'is_sms_enabled', currentValue: boolean) => {
        try {
            await api.put(`/system-admin/groomers/${adminId}/settings`, {
                [channel]: !currentValue
            });
            // Update local state
            setGroomers(groomers.map(g => {
                if (g.id === adminId) {
                    return {
                        ...g,
                        store_settings: {
                            ...g.store_settings,
                            [channel]: !currentValue
                        }
                    } as Groomer;
                }
                return g;
            }));
        } catch (err) {
            alert("Errore nell'aggiornamento delle impostazioni");
        }
    };

    if (loading) return <div className="p-8">Caricamento...</div>;
    if (error) return <div className="p-8 text-red-500">{error}</div>;

    return (
        <div className="max-w-6xl mx-auto">
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Gestione Tolettatori</h1>
                    <p className="text-gray-500 mt-1">Supervisiona e gestisci le configurazioni di messaggistica degli iscritti.</p>
                </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tolettatore</th>
                            <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">WhatsApp</th>
                            <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Telegram</th>
                            <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">SMS</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {groomers.map((groomer) => (
                            <tr key={groomer.id}>
                                <td className="px-6 py-4 whitespace-nowrap">
                                    <div className="flex items-center">
                                        <div className="h-10 w-10 flex-shrink-0 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold">
                                            {groomer.username.substring(0, 2).toUpperCase()}
                                        </div>
                                        <div className="ml-4">
                                            <div className="text-sm font-medium text-gray-900">{groomer.username}</div>
                                            <div className="text-sm text-gray-500">{groomer.email}</div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-center">
                                    <button 
                                        onClick={() => toggleChannel(groomer.id, 'is_whatsapp_enabled', groomer.store_settings?.is_whatsapp_enabled ?? true)}
                                        className={`inline-flex items-center justify-center w-12 h-6 rounded-full transition-colors ${groomer.store_settings?.is_whatsapp_enabled !== false ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}
                                        title="Clicca per cambiare"
                                    >
                                        {groomer.store_settings?.is_whatsapp_enabled !== false ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                    </button>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-center">
                                     <button 
                                        onClick={() => toggleChannel(groomer.id, 'is_telegram_enabled', groomer.store_settings?.is_telegram_enabled ?? true)}
                                        className={`inline-flex items-center justify-center w-12 h-6 rounded-full transition-colors ${groomer.store_settings?.is_telegram_enabled !== false ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}
                                        title="Clicca per cambiare"
                                    >
                                        {groomer.store_settings?.is_telegram_enabled !== false ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                    </button>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-center">
                                     <button 
                                        onClick={() => toggleChannel(groomer.id, 'is_sms_enabled', groomer.store_settings?.is_sms_enabled ?? true)}
                                        className={`inline-flex items-center justify-center w-12 h-6 rounded-full transition-colors ${groomer.store_settings?.is_sms_enabled !== false ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}
                                        title="Clicca per cambiare"
                                    >
                                        {groomer.store_settings?.is_sms_enabled !== false ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {groomers.length === 0 && (
                            <tr>
                                <td colSpan={4} className="px-6 py-4 text-center text-gray-500">
                                    Nessun tolettatore trovato.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default SystemGroomers;