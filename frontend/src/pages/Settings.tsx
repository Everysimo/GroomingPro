import React, { useEffect, useState } from 'react';
import { useAuthStore } from '../store/authStore';
import { useNotifications } from '../context/NotificationContext';
import { Bell, Volume2, Monitor, User, Store, MessageSquare, Zap, Shield } from 'lucide-react';
import UserProfileForm from '../components/UserProfileForm';
import StoreSettingsForm from '../components/StoreSettingsForm';
import AutoMessagesTab from '../components/AutoMessagesTab';
import WhatsAppConfigTab from '../components/WhatsAppConfigTab';
import DebugTab from '../components/DebugTab';
import PrivacyTab from '../components/PrivacyTab';

const Settings = () => {
  const { user } = useAuthStore();
  const { requestNotificationPermission, customSound, customIcon, setCustomSound, setCustomIcon } = useNotifications();
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<'profile' | 'store' | 'notifications' | 'autoMessages' | 'whatsapp' | 'debug' | 'privacy'>('profile');

  // Local state for inputs to avoid too many re-renders/context updates on keystroke
  const [soundUrl, setSoundUrl] = useState(customSound);
  const [iconUrl, setIconUrl] = useState(customIcon);

  useEffect(() => {
    if ('Notification' in window) {
      setPermission(Notification.permission);
    }
  }, []);

  const handleSaveAssets = () => {
    try {
        setCustomSound(soundUrl);
        setCustomIcon(iconUrl);
        alert('Impostazioni salvate!');
    } catch (e: any) {
        console.error("Errore salvataggio:", e);
        if (e.name === 'QuotaExceededError' || e.message.includes('quota')) {
            alert('Errore: Immagine o audio troppo grandi per il salvataggio nel browser. Prova con file più piccoli (es. < 1MB).');
        } else {
            alert('Errore durante il salvataggio: ' + e.message);
        }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, type: 'icon' | 'sound') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) { // 2MB limit
        alert('File troppo grande! Il limite è 2MB per salvare nel browser.');
        return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
        const result = ev.target?.result as string;
        if (type === 'icon') {
            setIconUrl(result);
        } else {
            setSoundUrl(result);
        }
    };
    reader.readAsDataURL(file);
  };

  const handleRequestPermission = async () => {
    await requestNotificationPermission();
    setPermission(Notification.permission);
  };

  const handlePlaySound = () => {
    if (!soundUrl) return;
    try {
        const audio = new Audio(soundUrl);
        audio.play().catch(e => alert("Impossibile riprodurre l'audio: " + e));
    } catch (e) {
        alert("Errore audio: " + e);
    }
  };

  const handleTestNotification = async () => {
    // Play custom audio for testing
    if (customSound) {
        try {
            const audio = new Audio(customSound);
            audio.play().catch(e => console.warn("Audio test failed", e));
        } catch (e) {
            console.error("Audio creation failed", e);
        }
    }

    if (permission === 'granted') {
        try {
          const n = new Notification('Test Notifica', {
              body: 'Se vedi questa, le notifiche funzionano!',
              icon: customIcon,
              requireInteraction: true // Keeps notification visible until clicked
          });
          n.onclick = () => { window.focus(); };
        } catch (e) {
          console.error("Errore creazione notifica test:", e);
          alert("Errore: " + e);
        }
      } else {
        alert("Permessi non concessi! Clicca su 'Attiva Notifiche' o sblocca dal browser.");
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-6 text-gray-800">Impostazioni</h1>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 mb-6">
        <button
          onClick={() => setActiveTab('profile')}
          className={`pb-3 px-4 text-sm font-medium transition-colors relative ${
            activeTab === 'profile' 
              ? 'text-blue-600 border-b-2 border-blue-600' 
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          <div className="flex items-center gap-2">
            <User className="w-4 h-4" />
            Profilo
          </div>
        </button>
        <button
          onClick={() => setActiveTab('store')}
          className={`pb-3 px-4 text-sm font-medium transition-colors relative ${
            activeTab === 'store' 
              ? 'text-purple-600 border-b-2 border-purple-600' 
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4" />
            Negozio
          </div>
        </button>
        <button
          onClick={() => setActiveTab('notifications')}
          className={`pb-3 px-4 text-sm font-medium transition-colors relative ${
            activeTab === 'notifications' 
              ? 'text-green-600 border-b-2 border-green-600' 
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4" />
            Notifiche
          </div>
        </button>
        <button
          onClick={() => setActiveTab('autoMessages')}
          className={`pb-3 px-4 text-sm font-medium transition-colors relative ${
            activeTab === 'autoMessages' 
              ? 'text-blue-600 border-b-2 border-blue-600' 
              : 'text-gray-500 hover:text-gray-700'
          }`}
          aria-label="Apri la scheda Messaggi Automatici"
        >
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4" />
            Messaggi Automatici
          </div>
        </button>
        {user?.role === 'system_admin' && (
          <>
            <button
              onClick={() => setActiveTab('whatsapp')}
              className={`pb-3 px-4 text-sm font-medium transition-colors relative ${
                activeTab === 'whatsapp' 
                  ? 'text-green-600 border-b-2 border-green-600' 
                  : 'text-gray-500 hover:text-gray-700'
              }`}
              aria-label="Apri la scheda Configurazione WhatsApp"
            >
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4" />
                WhatsApp API
              </div>
            </button>
            <button
              onClick={() => setActiveTab('debug')}
              className={`pb-3 px-4 text-sm font-medium transition-colors relative ${
                activeTab === 'debug' 
                  ? 'text-red-600 border-b-2 border-red-600' 
                  : 'text-gray-500 hover:text-gray-700'
              }`}
              aria-label="Apri la scheda Debug"
            >
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-red-500" />
                Debug
              </div>
            </button>
          </>
        )}
        <button
          onClick={() => setActiveTab('privacy')}
          className={`pb-3 px-4 text-sm font-medium transition-colors relative ${
            activeTab === 'privacy' 
              ? 'text-indigo-600 border-b-2 border-indigo-600' 
              : 'text-gray-500 hover:text-gray-700'
          }`}
          aria-label="Apri la scheda Privacy"
        >
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4" />
            Privacy
          </div>
        </button>
      </div>

      {/* Content */}
      <div className="space-y-6">
        {activeTab === 'profile' && <UserProfileForm />}
        
        {activeTab === 'store' && <StoreSettingsForm />}

        {activeTab === 'whatsapp' && <WhatsAppConfigTab />}

        {activeTab === 'debug' && <DebugTab />}

        {activeTab === 'privacy' && <PrivacyTab />}
        
        {activeTab === 'notifications' && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-6 border-b border-gray-100">
              <h2 className="text-lg font-semibold flex items-center gap-2 mb-1">
                <Bell className="w-5 h-5 text-green-600" />
                Configurazione Notifiche
              </h2>
              <p className="text-gray-500 text-sm">Gestisci come ricevere le notifiche di nuove prenotazioni.</p>
            </div>

            <div className="p-6 space-y-6">
              {/* Desktop Notifications */}
              <div className="flex items-center justify-between">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-blue-50 rounded-lg text-blue-600">
                    <Monitor className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-medium text-gray-900">Notifiche Desktop</h3>
                    <p className="text-sm text-gray-500">
                      Ricevi notifiche anche quando il browser è in background.
                    </p>
                    <div className="mt-1">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        permission === 'granted' 
                          ? 'bg-green-100 text-green-700' 
                          : permission === 'denied' 
                            ? 'bg-red-100 text-red-700' 
                            : 'bg-yellow-100 text-yellow-700'
                      }`}>
                        Stato: {permission === 'granted' ? 'Attive' : permission === 'denied' ? 'Bloccate' : 'Da attivare'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {permission === 'granted' ? (
                    <button 
                      onClick={handleTestNotification}
                      className="px-4 py-2 text-sm text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 font-medium transition-colors"
                    >
                      Invia Test
                    </button>
                  ) : (
                    <button
                      onClick={handleRequestPermission}
                      disabled={permission === 'denied'}
                      className={`px-4 py-2 text-sm text-white rounded-lg font-medium transition-colors ${
                        permission === 'denied' 
                          ? 'bg-gray-400 cursor-not-allowed' 
                          : 'bg-blue-600 hover:bg-blue-700'
                      }`}
                    >
                      {permission === 'denied' ? 'Bloccate dal Browser' : 'Attiva Notifiche'}
                    </button>
                  )}
                </div>
              </div>

              <hr className="border-gray-100" />

              {/* Audio Notifications */}
              <div className="flex items-center justify-between">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-purple-50 rounded-lg text-purple-600">
                    <Volume2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-medium text-gray-900">Suoni</h3>
                    <p className="text-sm text-gray-500">
                      Riproduci un suono all'arrivo di una nuova prenotazione.
                    </p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input 
                    type="checkbox" 
                    className="sr-only peer"
                    checked={audioEnabled}
                    onChange={() => setAudioEnabled(!audioEnabled)}
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {/* Custom Assets */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-100">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Icona Notifica</label>
                  <div className="flex gap-2 mb-2">
                     <input 
                        type="file" 
                        accept="image/*"
                        onChange={(e) => handleFileUpload(e, 'icon')}
                        className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                     />
                  </div>
                  <input 
                    type="text" 
                    value={iconUrl}
                    onChange={(e) => setIconUrl(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-gray-50"
                    placeholder="URL o Base64..."
                    readOnly
                  />
                  <p className="text-xs text-gray-500 mt-1">Carica un'immagine (max 2MB).</p>
                  {iconUrl && <img src={iconUrl} alt="Preview" className="mt-2 w-8 h-8 rounded border" />}
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Suono Notifica</label>
                   <div className="flex gap-2 mb-2">
                     <input 
                        type="file" 
                        accept="audio/*"
                        onChange={(e) => handleFileUpload(e, 'sound')}
                        className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                     />
                  </div>
                  <input 
                    type="text" 
                    value={soundUrl}
                    onChange={(e) => setSoundUrl(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-gray-50"
                    placeholder="URL o Base64..."
                    readOnly
                  />
                  <div className="flex justify-between items-center mt-1">
                    <p className="text-xs text-gray-500">Carica un file audio (max 2MB).</p>
                    {soundUrl && (
                        <button 
                            onClick={handlePlaySound}
                            className="text-xs flex items-center gap-1 text-blue-600 font-medium hover:text-blue-800"
                        >
                            <Volume2 className="w-3 h-3" /> Prova Audio
                        </button>
                    )}
                  </div>
                </div>
              </div>
              
              <div className="flex justify-end pt-2">
                <button 
                  onClick={handleSaveAssets}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium transition-colors"
                >
                  Salva Personalizzazioni
                </button>
              </div>
            </div>
          </div>
        )}
        {activeTab === 'autoMessages' && <AutoMessagesTab />}
      </div>
    </div>
  );
};

export default Settings;
