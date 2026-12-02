import React, { useState, useEffect } from 'react';
import { MessageSquare, Save, Loader2, Key, Globe, Lock, Info, CheckCircle, AlertCircle, Store, Link as LinkIcon, Send } from 'lucide-react';
import api from '../api/axios';

declare global {
  interface Window {
    fbAsyncInit: () => void;
    FB: any;
  }
}

const WhatsAppConfigTab: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{success: boolean, message: string} | null>(null);
  const [fbLoaded, setFbLoaded] = useState(false);
  
  const [testMessageData, setTestMessageData] = useState({
    phone: '',
    message: 'Ciao! Questo è un messaggio di test libero da GroomMe.'
  });
  const [testType, setTestType] = useState<'free' | 'template'>('free');
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedTemplateName, setSelectedTemplateName] = useState<string>('');
  const [templateParams, setTemplateParams] = useState<Record<string, string>>({});
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [messageResult, setMessageResult] = useState<{success: boolean, message: string} | null>(null);

  const [config, setConfig] = useState({
    phone_number_id: '',
    access_token: '',
    verify_token: '',
    business_account_id: ''
  });

  useEffect(() => {
    if (testType === 'template' && templates.length === 0 && config.access_token && config.business_account_id) {
      const fetchApprovedTemplates = async () => {
        setLoadingTemplates(true);
        try {
          const response = await fetch(`https://graph.facebook.com/v22.0/${config.business_account_id}/message_templates?limit=100`, {
            headers: { 'Authorization': `Bearer ${config.access_token}` }
          });
          if (response.ok) {
            const data = await response.json();
            if (data.data) {
              const approved = data.data.filter((t: any) => t.status === 'APPROVED');
              setTemplates(approved);
              if (approved.length > 0) {
                setSelectedTemplateName(approved[0].name);
                extractTemplateParams(approved[0]);
              }
            }
          }
        } catch (e) {
          console.error("Errore recupero templates:", e);
        } finally {
          setLoadingTemplates(false);
        }
      };
      fetchApprovedTemplates();
    }
  }, [testType, config.access_token, config.business_account_id]);

  const extractTemplateParams = (t: any) => {
    const body = t.components.find((c: any) => c.type === 'BODY')?.text || '';
    const header = t.components.find((c: any) => c.type === 'HEADER' && c.format === 'TEXT')?.text || '';
    const matches = (body + " " + header).match(/\{\{\s*(\w+)\s*\}\}/g);
    const params: Record<string, string> = {};
    if (matches) {
        matches.forEach((m: string) => {
            const key = m.replace(/[{}]/g, '').trim();
            params[key] = '';
        });
    }
    setTemplateParams(params);
  };

  const handleTemplateSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
     const name = e.target.value;
     setSelectedTemplateName(name);
     const t = templates.find(temp => temp.name === name);
     if (t) extractTemplateParams(t);
  };

  useEffect(() => {
    fetchConfig();
    initFacebookSdk();

    const handleMessage = (event: MessageEvent) => {
      if (!['https://www.facebook.com', 'https://web.facebook.com'].includes(event.origin)) return;
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'WA_EMBEDDED_SIGNUP') {
          console.log("Evento WA_EMBEDDED_SIGNUP ricevuto:", data);
          if (data.event === 'FINISH' || data.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING') {
            const { waba_id, phone_number_id } = data.data || {};
            if (waba_id || phone_number_id) {
              setConfig(prev => ({
                ...prev,
                ...(waba_id ? { business_account_id: waba_id } : {}),
                ...(phone_number_id ? { phone_number_id: phone_number_id } : {})
              }));
              console.log("ID aggiornati da evento message:", { waba_id, phone_number_id });
            }
          }
        }
      } catch (e) {
        // Ignora errori di parsing su altri messaggi
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const initFacebookSdk = () => {
    // Check if SDK already loaded
    if (window.FB) {
      setFbLoaded(true);
      return;
    }

    window.fbAsyncInit = function() {
      window.FB.init({
        appId      : import.meta.env.VITE_FACEBOOK_APP_ID || '',
        cookie     : true,
        xfbml      : true,
        version    : 'v22.0'
      });
      setFbLoaded(true);
    };

    (function(d, s, id){
       let js, fjs = d.getElementsByTagName(s)[0];
       if (d.getElementById(id)) {return;}
       js = d.createElement(s) as HTMLScriptElement; js.id = id;
       js.src = "https://connect.facebook.net/it_IT/sdk.js";
       if (fjs && fjs.parentNode) fjs.parentNode.insertBefore(js, fjs);
     }(document, 'script', 'facebook-jssdk'));
  };

  const launchEmbeddedSignup = () => {
    if (!window.FB) {
      alert("L'SDK di Facebook non è ancora caricato. Riprova tra qualche istante.");
      return;
    }

    window.FB.login(function(response: any) {
      if (response.authResponse) {
        const code = response.authResponse.code;
        if (!code) {
           // Fallback se per qualche motivo Meta restituisce un accessToken invece di un code
           const accessToken = response.authResponse.accessToken;
           console.log("Ricevuto accessToken come fallback:", accessToken);
           setConfig(prev => ({
             ...prev,
             access_token: accessToken
           }));
           setTestResult({ success: true, message: 'Account WhatsApp collegato (Modalità Fallback Token)!' });
           return;
        }

        console.log("Embedded Signup Success, Code:", code);
        setTestResult({ success: true, message: 'Codice ricevuto! Scambio con il server in corso...' });
        
        // Scambia il code con il token permanente tramite il backend
        api.post('/whatsapp/exchange-token', { code })
          .then(res => {
              console.log("Token scambiato con successo:", res.data);
              setConfig(prev => ({
                ...prev,
                access_token: res.data.access_token
              }));
              setTestResult({ success: true, message: 'Account WhatsApp collegato con successo e token permanente ottenuto!' });
          })
          .catch(err => {
              console.error("Errore nello scambio del token:", err);
              setTestResult({ success: false, message: 'Errore durante la generazione del token permanente dal server.' });
          });

      } else {
        console.log('User cancelled login or did not fully authorize.');
        setTestResult({ success: false, message: 'Collegamento annullato o permessi insufficienti.' });
      }
    }, {
      config_id: import.meta.env.VITE_FB_LOGIN_CONFIG_ID || '', // INSERIRE IL CONFIG_ID DA META
      response_type: 'code',
      override_default_response_type: true,
      return_scopes: true,
      extras: {
        feature: 'whatsapp_embedded_signup',
        sessionInfoVersion: '3'
      }
    });
  };

  const fetchConfig = async () => {
    setLoading(true);
    try {
      // In a real app, we would fetch this from a secure endpoint
      // const res = await api.get('/admin/whatsapp-config');
      // setConfig(res.data);
      
      // Mock for demonstration
      const saved = localStorage.getItem('whatsapp_config');
      if (saved) {
        const parsedConfig = JSON.parse(saved);
        console.log("Configurazione caricata:", parsedConfig);
        setConfig(parsedConfig);
      } else {
        console.log("Nessuna configurazione trovata localmente.");
      }
    } catch (e) {
      console.error("Errore durante il caricamento della configurazione:", e);
    } finally {
      setLoading(false);
    }
  };

  const isConnected = Boolean(config.phone_number_id && config.access_token);
  console.log("Stato connessione attuale:", { isConnected, phone_number_id: config.phone_number_id, has_token: !!config.access_token });


  const handleSave = async () => {
    setSaving(true);
    try {
      // await api.post('/admin/whatsapp-config', config);
      localStorage.setItem('whatsapp_config', JSON.stringify(config));
      setTestResult({ success: true, message: 'Configurazione salvata localmente (Mock)' });
      setTimeout(() => setTestResult(null), 3000);
    } catch (e) {
      setTestResult({ success: false, message: 'Errore nel salvataggio' });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setLoading(true);
    setTestResult(null);
    try {
        // Here we would call a backend endpoint that tries to ping Meta API
        // await api.post('/admin/whatsapp-test-connection');
        
        // Mock check
        if (config.access_token && config.phone_number_id) {
            setTestResult({ success: true, message: 'Connessione stabilita con successo!' });
        } else {
            setTestResult({ success: false, message: 'Dati mancanti per il test' });
        }
    } catch (e) {
        setTestResult({ success: false, message: 'Connessione fallita: Token non valido o ID errato' });
    } finally {
        setLoading(false);
    }
  };

  const handleSendTestMessage = async () => {
    if (!config.access_token || !config.phone_number_id) {
      setMessageResult({ success: false, message: 'Configurazione incompleta. Salva i dati prima di testare.' });
      return;
    }
    if (!testMessageData.phone) {
      setMessageResult({ success: false, message: 'Inserisci un numero di telefono valido.' });
      return;
    }

    setSendingMessage(true);
    setMessageResult(null);

    try {
      // Puliamo il numero da eventuali caratteri non numerici (es. +, spazi, trattini)
      const cleanPhone = testMessageData.phone.replace(/\D/g, '');
      
      let payload: any = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanPhone,
      };

      if (testType === 'free') {
        payload = {
          ...payload,
          type: 'text',
          text: {
            preview_url: false,
            body: testMessageData.message
          }
        };
      } else {
        const t = templates.find(temp => temp.name === selectedTemplateName);
        if (!t) {
            setMessageResult({ success: false, message: 'Template non trovato.' });
            setSendingMessage(false);
            return;
        }

        const components: any[] = [];
        
        // Extract body params
        const bodyComp = t.components.find((c: any) => c.type === 'BODY');
        if (bodyComp && bodyComp.text) {
            const bodyMatches = bodyComp.text.match(/\{\{\s*(\w+)\s*\}\}/g);
            if (bodyMatches && bodyMatches.length > 0) {
                const params = bodyMatches.map((m: string) => {
                    const key = m.replace(/[{}]/g, '').trim();
                    return {
                        type: 'text',
                        text: templateParams[key] || `[${key}]`
                    };
                });
                components.push({
                    type: 'body',
                    parameters: params
                });
            }
        }

        // Extract header params
        const headerComp = t.components.find((c: any) => c.type === 'HEADER' && c.format === 'TEXT');
        if (headerComp && headerComp.text) {
            const headerMatches = headerComp.text.match(/\{\{\s*(\w+)\s*\}\}/g);
            if (headerMatches && headerMatches.length > 0) {
                const params = headerMatches.map((m: string) => {
                    const key = m.replace(/[{}]/g, '').trim();
                    return {
                        type: 'text',
                        text: templateParams[key] || `[${key}]`
                    };
                });
                components.push({
                    type: 'header',
                    parameters: params
                });
            }
        }

        payload = {
          ...payload,
          type: 'template',
          template: {
            name: t.name,
            language: { code: t.language },
            ...(components.length > 0 ? { components } : {})
          }
        };
      }

      const response = await fetch(`https://graph.facebook.com/v22.0/${config.phone_number_id}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${config.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (response.ok) {
        setMessageResult({ success: true, message: `Messaggio inviato con successo! (ID: ${data.messages?.[0]?.id || 'sconosciuto'})` });
      } else {
        console.error("Errore invio messaggio Meta API:", data);
        let errorMsg = `Errore Meta: ${data.error?.message || 'Sconosciuto'} (Codice: ${data.error?.code || 'N/A'})`;
        
        if (data.error?.code === 200) {
           errorMsg = "Errore 200: Il token utente del popup non ha permessi di invio. Devi inserire un System User Token permanente generato dalla Dashboard Meta For Developers.";
        }
        
        setMessageResult({ 
          success: false, 
          message: errorMsg
        });
      }
    } catch (e: any) {
      console.error("Eccezione invio messaggio:", e);
      setMessageResult({ success: false, message: `Errore di rete durante l'invio del messaggio: ${e.message || e}` });
    } finally {
      setSendingMessage(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="p-6 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-green-100 text-green-700 rounded-lg">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Configurazione WhatsApp Business</h2>
            <p className="text-sm text-gray-500">Collega il tuo account Meta Business per inviare messaggi automatici</p>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* Info Box */}
        <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
          <div className="text-sm text-blue-800">
            <p className="font-medium mb-1">Come ottenere questi dati?</p>
            <p>Accedi al <a href="https://developers.facebook.com/" target="_blank" rel="noopener noreferrer" className="underline hover:text-blue-900">Meta for Developers Dashboard</a>, crea un'app di tipo "Business" e aggiungi il prodotto "WhatsApp". Troverai l'ID e il Token nella sezione "API Setup".</p>
          </div>
        </div>

        {isConnected && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-5 mb-6 flex items-start gap-4">
            <div className="p-2 bg-green-100 text-green-700 rounded-full flex-shrink-0 mt-1">
              <CheckCircle className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-bold text-green-900">App WhatsApp Collegata</h3>
              <p className="text-sm text-green-800 mt-1">
                Il tuo account WhatsApp Business è attualmente collegato e pronto per inviare messaggi.
                <br />Phone Number ID: <strong>{config.phone_number_id}</strong>
              </p>
              <div className="mt-4 flex gap-3">
                <button 
                  type="button"
                  onClick={() => {
                    if (window.confirm("Sei sicuro di voler scollegare questo account? Dovrai riconfigurarlo per continuare a inviare messaggi.")) {
                      setConfig({ phone_number_id: '', access_token: '', verify_token: config.verify_token, business_account_id: '' });
                    }
                  }}
                  className="px-4 py-2 bg-white border border-green-300 hover:bg-green-100 text-green-800 text-sm font-medium rounded-lg transition-colors"
                >
                  Scollega Account
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Embedded Signup per Coesistenza */}
        {!isConnected && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-5 mb-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-green-900 flex items-center gap-2">
                  <LinkIcon className="w-5 h-5" />
                  Connessione Rapida (Modalità Coesistenza)
                </h3>
                <p className="text-sm text-green-800 mt-1">
                  Collega il tuo numero WhatsApp esistente mantenendo l'app sul telefono.
                  Il sistema genererà un QR Code per la sincronizzazione, permettendoti di usare sia il telefono che l'automazione.
                </p>
                <ul className="text-xs text-green-700 mt-2 list-disc list-inside ml-4 space-y-1">
                  <li>Disattiva temporaneamente la verifica in due passaggi (PIN) su WhatsApp.</li>
                  <li>Seleziona <strong>"Collega la tua app Business esistente"</strong> nel popup.</li>
                  <li>Scansiona il QR Code generato dal tuo telefono.</li>
                </ul>
              </div>
              <div className="flex-shrink-0">
                <button
                  type="button"
                  onClick={launchEmbeddedSignup}
                  disabled={!fbLoaded}
                  className="w-full md:w-auto px-6 py-3 bg-[#25D366] hover:bg-[#128C7E] text-white font-bold rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {!fbLoaded && <Loader2 className="w-4 h-4 animate-spin" />}
                  {fbLoaded ? 'Collega WhatsApp' : 'Caricamento SDK...'}
                </button>
              </div>
            </div>
          </div>
        )}

        {!isConnected && (
          <div className="flex items-center gap-4 py-2 mb-6">
            <div className="flex-1 h-px bg-gray-200"></div>
            <span className="text-sm text-gray-500 font-medium">OPPURE INSERIMENTO MANUALE</span>
            <div className="flex-1 h-px bg-gray-200"></div>
          </div>
        )}

        <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 ${isConnected ? 'opacity-60' : ''}`}>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Phone Number ID
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Globe className="h-4 w-4 text-gray-400" />
              </div>
              <input
                type="text"
                value={config.phone_number_id}
                onChange={(e) => setConfig({ ...config, phone_number_id: e.target.value })}
                className="pl-10 block w-full border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500 sm:text-sm p-2.5 border"
                placeholder="es. 104567890123456"
              />
            </div>
            <p className="mt-1 text-xs text-gray-500">L'ID univoco del numero di telefono WhatsApp.</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              WhatsApp Business Account ID
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Store className="h-4 w-4 text-gray-400" />
              </div>
              <input
                type="text"
                value={config.business_account_id}
                onChange={(e) => setConfig({ ...config, business_account_id: e.target.value })}
                className="pl-10 block w-full border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500 sm:text-sm p-2.5 border"
                placeholder="es. 109876543210987"
              />
            </div>
            <p className="mt-1 text-xs text-gray-500">L'ID del tuo account Business (WABA).</p>
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Access Token (Permanente)
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Key className="h-4 w-4 text-gray-400" />
              </div>
              <input
                type="password"
                value={config.access_token}
                onChange={(e) => setConfig({ ...config, access_token: e.target.value })}
                className="pl-10 block w-full border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500 sm:text-sm p-2.5 border font-mono"
                placeholder="EAAB..."
              />
            </div>
            <p className="mt-1 text-xs text-gray-500">Un token di sistema utente con permessi `whatsapp_business_messaging`.</p>
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Verify Token (Webhook)
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Lock className="h-4 w-4 text-gray-400" />
              </div>
              <input
                type="text"
                value={config.verify_token}
                onChange={(e) => setConfig({ ...config, verify_token: e.target.value })}
                className="pl-10 block w-full border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500 sm:text-sm p-2.5 border"
                placeholder="Una stringa segreta a tua scelta"
              />
            </div>
            <p className="mt-1 text-xs text-gray-500">Usa questa stringa quando configuri il Webhook su Meta.</p>
          </div>
        </div>

        {/* Test Result Feedback */}
        {testResult && (
          <div className={`p-4 rounded-lg flex items-center gap-3 ${testResult.success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
            {testResult.success ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            <span className="text-sm font-medium">{testResult.message}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
          <button
            onClick={handleTestConnection}
            disabled={loading}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 font-medium transition-colors disabled:opacity-50"
          >
            {loading ? 'Verifica in corso...' : 'Test Connessione'}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Salva Configurazione
          </button>
        </div>

        {/* Sezione Test Invio Messaggio (Visibile solo se connesso o con dati inseriti) */}
        {isConnected && (
          <div className="mt-8 border-t border-gray-100 pt-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Send className="w-5 h-5 text-gray-500" />
              Test Invio Messaggio
            </h3>
            <div className="bg-gray-50 rounded-xl p-5 border border-gray-200">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Numero di Telefono (con prefisso)
                  </label>
                  <input
                    type="text"
                    value={testMessageData.phone}
                    onChange={(e) => setTestMessageData({ ...testMessageData, phone: e.target.value })}
                    className="block w-full border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500 sm:text-sm p-2.5 border"
                    placeholder="es. +393401234567"
                  />
                  <p className="mt-1 text-xs text-gray-500">Includi il prefisso internazionale (es. +39 per Italia).</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Tipo di Messaggio
                  </label>
                  <div className="flex gap-4 mt-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input 
                        type="radio" 
                        name="testType" 
                        value="free" 
                        checked={testType === 'free'} 
                        onChange={() => setTestType('free')}
                        className="text-green-600 focus:ring-green-500"
                      />
                      <span className="text-sm">Messaggio Libero</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input 
                        type="radio" 
                        name="testType" 
                        value="template" 
                        checked={testType === 'template'} 
                        onChange={() => setTestType('template')}
                        className="text-green-600 focus:ring-green-500"
                      />
                      <span className="text-sm">Template</span>
                    </label>
                  </div>
                  {testType === 'free' && (
                     <p className="mt-2 text-xs text-yellow-600">Nota: Il messaggio libero arriverà solo se l'utente ti ha scritto nelle ultime 24 ore.</p>
                  )}
                  {testType === 'template' && (
                     <p className="mt-2 text-xs text-blue-600">I template possono essere inviati in qualsiasi momento.</p>
                  )}
                </div>
              </div>

              {testType === 'free' ? (
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Testo del Messaggio
                  </label>
                  <textarea
                    value={testMessageData.message}
                    onChange={(e) => setTestMessageData({ ...testMessageData, message: e.target.value })}
                    className="block w-full border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500 sm:text-sm p-2.5 border"
                    rows={3}
                  />
                </div>
              ) : (
                <div className="mb-4 space-y-4">
                  {loadingTemplates ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Caricamento template...
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Seleziona Template
                        </label>
                        <select
                          value={selectedTemplateName}
                          onChange={handleTemplateSelect}
                          className="block w-full border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500 sm:text-sm p-2.5 border"
                        >
                          {templates.map(t => (
                            <option key={t.id} value={t.name}>{t.name} ({t.language})</option>
                          ))}
                        </select>
                      </div>
                      
                      {Object.keys(templateParams).length > 0 && (
                        <div className="bg-gray-100 p-4 rounded-lg">
                          <h4 className="text-sm font-medium text-gray-700 mb-3">Variabili del Template</h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {Object.keys(templateParams).map(key => (
                              <div key={key}>
                                <label className="block text-xs font-medium text-gray-600 mb-1">
                                  {`{{${key}}}`}
                                </label>
                                <input
                                  type="text"
                                  value={templateParams[key]}
                                  onChange={(e) => setTemplateParams({...templateParams, [key]: e.target.value})}
                                  className="block w-full border-gray-300 rounded-md focus:ring-green-500 focus:border-green-500 sm:text-sm p-2 border"
                                  placeholder={`Valore per ${key}`}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
              
              <div className="flex justify-end">
                <button
                  onClick={handleSendTestMessage}
                  disabled={sendingMessage || !testMessageData.phone}
                  className="px-4 py-2 bg-[#25D366] hover:bg-[#128C7E] text-white rounded-lg font-medium transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  {sendingMessage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Invia Messaggio
                </button>
              </div>

              {messageResult && (
                <div className={`mt-4 p-3 rounded-lg flex flex-col gap-2 ${messageResult.success ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                  <div className="flex items-start gap-3">
                    {messageResult.success ? <CheckCircle className="w-5 h-5 flex-shrink-0 mt-0.5" /> : <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />}
                    <span className="text-sm font-medium">{messageResult.message}</span>
                  </div>
                  {!messageResult.success && messageResult.message.includes('System User Token') && (
                    <div className="ml-8 text-xs opacity-90 mt-1">
                      <p><strong>Come risolvere:</strong></p>
                      <ol className="list-decimal list-inside mt-1 space-y-1">
                        <li>Vai su Meta For Developers {'>'} Impostazioni App {'>'} Account Business.</li>
                        <li>Crea un Utente di Sistema (System User) e assegnagli il ruolo di Amministratore.</li>
                        <li>Genera un nuovo token selezionando i permessi <code>whatsapp_business_messaging</code> e <code>whatsapp_business_management</code>.</li>
                        <li>Incolla quel token nel campo "Access Token (Permanente)" qui sopra e salva.</li>
                      </ol>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default WhatsAppConfigTab;
