import React, { useEffect, useState, useMemo } from 'react';
import { Search, RefreshCw, Smartphone, Eye, Send, AlertCircle, CheckCircle, Loader2, LayoutGrid, List as ListIcon, Info, ExternalLink, Copy, Trash2, Edit, Save, X } from 'lucide-react';
import { autoMessagesRepo } from '../repositories/autoMessagesRepo';
import api from '../api/axios';

interface TemplateComponent {
  type: 'BODY' | 'HEADER' | 'FOOTER' | 'BUTTONS';
  text?: string;
  format?: string;
  buttons?: any[];
  example?: {
    body_text?: string[][];
    header_text?: string[];
  };
}

interface WhatsAppTemplate {
  id: string;
  name: string;
  status: string;
  category: string;
  language: string;
  components: TemplateComponent[];
  last_updated_time?: string; // Sometimes provided
}

const TemplatesManager: React.FC = () => {
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [cloning, setCloning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  
  const [selectedTemplate, setSelectedTemplate] = useState<WhatsAppTemplate | null>(null);
  const [previewParams, setPreviewParams] = useState<Record<string, string>>({});
  const [buttonActions, setButtonActions] = useState<Record<number, string>>({});
  const [flowActions, setFlowActions] = useState<Record<number, { flow_token: string, flow_action_data: string }>>({});
  
  const [testPhone, setTestPhone] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [currentWabaId, setCurrentWabaId] = useState<string | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [editedComponents, setEditedComponents] = useState<TemplateComponent[]>([]);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [deletingTemplate, setDeletingTemplate] = useState(false);

  useEffect(() => {
    fetchTemplates();
  }, []);

  const fetchTemplates = async () => {
    setLoading(true);
    setError(null);
    try {
      // 1. Prova a caricare i template direttamente dall'account configurato nel frontend (localStorage)
      const savedConfig = localStorage.getItem('whatsapp_config');
      let config = null;
      if (savedConfig) {
          try { config = JSON.parse(savedConfig); } catch (e) {}
      }

      if (config && config.access_token && config.business_account_id) {
          console.log("Caricamento template direttamente da Meta API per WABA:", config.business_account_id);
          setCurrentWabaId(config.business_account_id);
          const response = await fetch(`https://graph.facebook.com/v22.0/${config.business_account_id}/message_templates?limit=100`, {
              headers: {
                  'Authorization': `Bearer ${config.access_token}`
              }
          });
          
          if (response.ok) {
              const data = await response.json();
              if (data.data) {
                  setTemplates(data.data);
                  setLoading(false);
                  return; // Esci se il caricamento diretto ha successo
              }
          } else {
              console.warn("Fallito caricamento diretto da Meta, tento fallback su backend...", await response.text());
          }
      }

      // 2. Fallback: Carica dal backend se non c'è configurazione locale o se ha fallito
      console.log("Caricamento template da backend fallback...");
      setCurrentWabaId(null);
      const res = await autoMessagesRepo.getTemplates(); 
      if (res.data) {
        setTemplates(res.data);
      } else if (Array.isArray(res)) {
         setTemplates(res);
      } else {
         setTemplates([]); 
      }
    } catch (err: any) {
      console.error(err);
      setError('Errore durante il recupero dei template. Assicurati che il token e il WABA ID siano validi.');
    } finally {
      setLoading(false);
    }
  };

  const filteredTemplates = useMemo(() => {
    return templates.filter(t => 
        t.name.toLowerCase().includes(search.toLowerCase()) ||
        t.components.some(c => c.type === 'BODY' && c.text?.toLowerCase().includes(search.toLowerCase()))
    );
  }, [templates, search]);

  const handleCloneTemplates = async () => {
    if (!currentWabaId) {
      alert("Nessun WABA ID connesso trovato.");
      return;
    }
    
    const savedConfig = localStorage.getItem('whatsapp_config');
    if (!savedConfig) {
      alert("Configurazione WhatsApp mancante.");
      return;
    }

    let config;
    try {
      config = JSON.parse(savedConfig);
    } catch (e) {
      alert("Configurazione WhatsApp non valida.");
      return;
    }

    if (!confirm("Sei sicuro di voler clonare i template master in questo account?")) {
      return;
    }

    setCloning(true);
    try {
      // Usiamo il client API per includere automaticamente il JWT token
      const response = await api.post('/auto-messages/templates/clone', {
        target_waba_id: currentWabaId,
        access_token: config.access_token
      });
      
      const result = response.data;
      
      let message = "Risultato clonazione:\n";
      if (result.success && result.success.length > 0) {
        message += `\n✅ ${result.success.length} template clonati con successo.`;
      }
      if (result.errors && result.errors.length > 0) {
        message += `\n❌ ${result.errors.length} errori riscontrati.`;
        message += `\n\nNota: Se l'errore è dovuto a template già esistenti, eliminali prima dal Business Manager cliccando su 'WhatsApp Manager' in alto a destra, poi riprova.`;
        console.error("Errori di clonazione:", result.errors);
      }
      
      alert(message);
      
      // Ricarica i template
      fetchTemplates();
    } catch (err: any) {
      console.error(err);
      alert("Errore durante la clonazione: " + (err.response?.data?.error || err.message || "Errore sconosciuto"));
    } finally {
      setCloning(false);
    }
  };

  const handleTemplateSelect = (t: WhatsAppTemplate) => {
    setSelectedTemplate(t);
    setPreviewParams({});
    setButtonActions({});
    setFlowActions({});
    setIsEditing(false);
    
    // Identify params in BODY
    const body = t.components.find(c => c.type === 'BODY')?.text || '';
    // Regex to match {{1}}, {{2}} or {{ 1 }}, {{ 2 }}
    const bodyMatches = body.match(/{{\s*(\w+)\s*}}/g);
    
    // Identify params in HEADER (if format is TEXT)
    const header = t.components.find(c => c.type === 'HEADER' && c.format === 'TEXT')?.text || '';
    const headerMatches = header.match(/{{\s*(\w+)\s*}}/g);

    const params: Record<string, string> = {};

    if (bodyMatches) {
        bodyMatches.forEach(m => {
            const key = m.replace(/[{}]/g, '').trim();
            params[key] = '';
        });
    }
    
    if (headerMatches) {
        headerMatches.forEach(m => {
            const key = m.replace(/[{}]/g, '').trim();
            params[key] = ''; // Note: Header params might clash with body params if they use same index?
                              // Actually WhatsApp API documentation says params are component specific.
                              // But our simple UI assumes global index. 
                              // Ideally we should separate them. But let's start with this.
        });
    }

    setPreviewParams(params);
  };

  const renderPreview = (t: WhatsAppTemplate) => {
    const bodyComp = t.components.find(c => c.type === 'BODY');
    let body = bodyComp?.text || '';
    
    // Replace params
    Object.entries(previewParams).forEach(([key, val]) => {
        body = body.replace(`{{${key}}}`, val || `{{${key}}}`);
    });

    const headerComp = t.components.find(c => c.type === 'HEADER');
    const footerComp = t.components.find(c => c.type === 'FOOTER');

    return (
        <div className="bg-[#E5DDD5] p-4 rounded-lg shadow-inner min-h-[300px] flex flex-col items-center justify-center font-sans">
            <div className="bg-white rounded-lg p-2 shadow-sm max-w-[300px] w-full relative">
                {headerComp && headerComp.format === 'TEXT' && (
                    <div className="font-bold text-sm mb-1 text-gray-800">{headerComp.text}</div>
                )}
                {headerComp && headerComp.format === 'IMAGE' && (
                     <div className="bg-gray-200 h-32 rounded mb-2 flex items-center justify-center text-gray-500 text-xs">IMMAGINE</div>
                )}
                
                <div className="text-sm text-gray-800 whitespace-pre-wrap leading-snug">
                    {body.split('\n').map((line, i) => (
                        <React.Fragment key={i}>
                            {line}
                            <br/>
                        </React.Fragment>
                    ))}
                </div>
                
                {footerComp && (
                    <div className="text-[10px] text-gray-500 mt-1">{footerComp.text}</div>
                )}
                
                <div className="text-[10px] text-gray-400 text-right mt-1">12:00</div>
            </div>
            
            {t.components.find(c => c.type === 'BUTTONS') && (
                <div className="w-full max-w-[300px] mt-2 space-y-1">
                    {t.components.find(c => c.type === 'BUTTONS')?.buttons?.map((b: any, i: number) => (
                        <div key={i} className="bg-white text-blue-500 text-center py-2 rounded shadow-sm text-sm font-medium cursor-pointer">
                            {b.text}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
  };

  const handleDeleteTemplate = async () => {
    if (!selectedTemplate || !currentWabaId) return;
    
    if (!confirm(`Sei sicuro di voler eliminare definitivamente il template "${selectedTemplate.name}"?\nQuesta operazione non è reversibile.`)) {
        return;
    }

    const savedConfig = localStorage.getItem('whatsapp_config');
    let config = null;
    if (savedConfig) {
        try { config = JSON.parse(savedConfig); } catch (e) {}
    }

    if (!config || !config.access_token) {
        alert("Configurazione WhatsApp mancante.");
        return;
    }

    setDeletingTemplate(true);
    try {
        const response = await fetch(`https://graph.facebook.com/v22.0/${currentWabaId}/message_templates?name=${selectedTemplate.name}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${config.access_token}`
            }
        });

        if (response.ok) {
            alert("Template eliminato con successo.");
            setSelectedTemplate(null);
            fetchTemplates();
        } else {
            const data = await response.json();
            alert(`Errore durante l'eliminazione: ${data.error?.message || 'Errore sconosciuto'}`);
        }
    } catch (err: any) {
        console.error(err);
        alert(`Errore di rete: ${err.message}`);
    } finally {
        setDeletingTemplate(false);
    }
  };

  const startEditing = () => {
    if (!selectedTemplate) return;
    // Deep copy components to edit
    setEditedComponents(JSON.parse(JSON.stringify(selectedTemplate.components)));
    setIsEditing(true);
  };

  const handleEditedComponentChange = (type: string, text: string) => {
    setEditedComponents(prev => 
        prev.map(c => c.type === type ? { ...c, text } : c)
    );
  };

  const handleSaveTemplate = async () => {
    if (!selectedTemplate || !currentWabaId) return;

    const savedConfig = localStorage.getItem('whatsapp_config');
    let config = null;
    if (savedConfig) {
        try { config = JSON.parse(savedConfig); } catch (e) {}
    }

    if (!config || !config.access_token) {
        alert("Configurazione WhatsApp mancante.");
        return;
    }

    setSavingTemplate(true);
    try {
        // Rimuoviamo l'id dai componenti e dai bottoni per evitare errori Meta
        const cleanedComponents = editedComponents.map(comp => {
            const c = { ...comp } as any;
            delete c.id;
            if (c.type === 'BUTTONS' && c.buttons) {
                c.buttons = c.buttons.map((b: any) => {
                    const btn = { ...b };
                    delete btn.id;
                    return btn;
                });
            }
            return c;
        });

        const payload = {
            components: cleanedComponents
        };

        const response = await fetch(`https://graph.facebook.com/v22.0/${selectedTemplate.id}`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${config.access_token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            alert("Template modificato con successo.");
            setIsEditing(false);
            fetchTemplates();
        } else {
            const data = await response.json();
            alert(`Errore durante la modifica: ${data.error?.error_user_msg || data.error?.message || 'Errore sconosciuto'}`);
        }
    } catch (err: any) {
        console.error(err);
        alert(`Errore di rete: ${err.message}`);
    } finally {
        setSavingTemplate(false);
    }
  };

  const sendTest = async () => {
    if (!testPhone || !selectedTemplate) return;
    setSendingTest(true);
    try {
        // Recupera la configurazione salvata localmente nel tab WhatsAppConfigTab
        const savedConfig = localStorage.getItem('whatsapp_config');
        let config = null;
        if (savedConfig) {
            try { config = JSON.parse(savedConfig); } catch (e) {}
        }
        
        if (!config || !config.access_token || !config.phone_number_id) {
            alert('Configurazione WhatsApp mancante. Vai nel tab "Configurazione WhatsApp Business", collega l\'account e salva i dati prima di inviare un test.');
            setSendingTest(false);
            return;
        }

        const cleanPhone = testPhone.replace(/\D/g, '');
        const components: any[] = [];
        
        // --- 1. Parametri BODY ---
        if (Object.keys(previewParams).length > 0) {
            const parametersArray = [];
            // Assicuriamoci che i parametri siano in ordine (es. {{1}}, {{2}}) se sono numerici, 
            // ma con parameter_format="NAMED" la chiave potrebbe essere "nome_cliente"
            const keys = Object.keys(previewParams);
            const isNumeric = keys.every(k => !isNaN(Number(k)));
            
            if (isNumeric) {
                const sortedKeys = keys.sort((a, b) => parseInt(a) - parseInt(b));
                for (const key of sortedKeys) {
                    parametersArray.push({
                        type: 'text',
                        text: previewParams[key] || `{{${key}}}`
                    });
                }
            } else {
                for (const key of keys) {
                    parametersArray.push({
                        type: 'text',
                        parameter_name: key,
                        text: previewParams[key] || `{{${key}}}`
                    });
                }
            }
            
            if (parametersArray.length > 0) {
                components.push({
                    type: 'body',
                    parameters: parametersArray
                });
            }
        }

        // --- 2. Parametri PULSANTI (Quick Reply e Flow) ---
        const buttonsComp = selectedTemplate.components.find(c => c.type === 'BUTTONS');
        let hasFlowButton = false;
        
        if (buttonsComp && buttonsComp.buttons) {
            Object.entries(buttonActions).forEach(([indexStr, action]) => {
                const index = parseInt(indexStr);
                const button = buttonsComp.buttons?.[index];
                if (button && button.type?.toUpperCase() === 'QUICK_REPLY' && action) {
                    components.push({
                        type: 'button',
                        sub_type: 'quick_reply',
                        index: index.toString(),
                        parameters: [
                            {
                                type: 'payload',
                                payload: `${action}_999` // ID prenotazione fittizio per il test
                            }
                        ]
                    });
                }
            });

            Object.entries(flowActions).forEach(([indexStr, actionData]) => {
                const index = parseInt(indexStr);
                const button = buttonsComp.buttons?.[index];
                if (button && button.type?.toUpperCase() === 'FLOW' && actionData.flow_token) {
                     hasFlowButton = true;
                     let parsedData = {};
                     try {
                        parsedData = typeof actionData.flow_action_data === 'string' 
                            ? JSON.parse(actionData.flow_action_data || '{}') 
                            : actionData.flow_action_data;
                     } catch (e) {
                        console.error("Invalid JSON for flow action data", e);
                     }
                     
                     components.push({
                        type: 'button',
                        sub_type: 'flow',
                        index: index.toString(),
                        parameters: [
                            {
                                type: 'action',
                                action: {
                                    flow_token: actionData.flow_token,
                                    flow_action_data: parsedData
                                }
                            }
                        ]
                     });
                } else if (button && button.type?.toUpperCase() === 'FLOW') {
                     hasFlowButton = true;
                }
            });
        }
        
        if (hasFlowButton) {
            // Meta non permette di inviare test di Flow se il Flow ID non è copiato o associato al WABA corrente.
            // Spesso i Flow sono legati al Master WABA. Invece di far fallire tutto il messaggio, avvisiamo l'utente
            console.warn("Template contiene un bottone FLOW. L'invio potrebbe fallire se il Flow non è associato a questo WABA.");
        }

        // --- 3. Invio Diretto a Meta API ---
        
        // Utilizziamo STRETTAMENTE la lingua scaricata dall'API senza alterazioni o fallback
        const templateLangCode = selectedTemplate.language;
        
        const payload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: cleanPhone,
            type: 'template',
            template: {
                name: selectedTemplate.name,
                language: { code: templateLangCode },
                ...(components.length > 0 ? { components } : {})
            }
        };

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
            alert(`Messaggio inviato con successo! (ID: ${data.messages?.[0]?.id || 'sconosciuto'})`);
        } else {
            console.error("Errore invio messaggio Meta API:", data);
            const errorDetail = data.error?.error_data?.details ? `\nDettaglio: ${data.error.error_data.details}` : '';
            let extraInfo = '';
            if (hasFlowButton && data.error?.code === 131009) {
                extraInfo = `\n\n💡 Nota: Questo errore è tipico quando si invia un template con bottone FLOW e il Flow ID non appartiene al Business Account corrente (WABA). I Flow creati nel Master Account non possono essere testati da un altro WABA finché non vengono copiati.`;
            }
            alert(`Errore Meta: ${data.error?.message || 'Sconosciuto'} (Codice: ${data.error?.code || 'N/A'})${errorDetail}${extraInfo}`);
        }
    } catch (e: any) {
        console.error(e);
        alert('Errore di rete durante l\'invio: ' + (e.message || e));
    } finally {
        setSendingTest(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-200px)] min-h-[600px]">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div className="relative flex-1 w-full md:max-w-md">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Cerca template..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        
        <div className="flex items-center gap-2">
            <button
                onClick={handleCloneTemplates}
                disabled={cloning || !currentWabaId}
                className="flex items-center gap-1 px-3 py-1.5 bg-green-50 text-green-700 hover:bg-green-100 rounded-lg text-sm font-medium transition-colors border border-green-200 disabled:opacity-50"
                title="Clona i template dal Master WABA in questo account"
            >
                {cloning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                <span className="hidden sm:inline">{cloning ? 'Clonazione...' : 'Clona Template'}</span>
            </button>
            {currentWabaId && (
                <a 
                    href={`https://business.facebook.com/wa/manage/message-templates/?waba_id=${currentWabaId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-sm font-medium transition-colors border border-blue-200"
                    title="Apri nel Business Manager"
                >
                    <ExternalLink className="w-4 h-4" />
                    <span className="hidden sm:inline">WhatsApp Manager</span>
                </a>
            )}
            <div className="flex bg-gray-100 p-1 rounded-lg">
                <button 
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded ${viewMode === 'grid' ? 'bg-white shadow-sm text-gray-800' : 'text-gray-500 hover:text-gray-700'}`}
                >
                    <LayoutGrid className="w-4 h-4" />
                </button>
                <button 
                    onClick={() => setViewMode('list')}
                    className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-white shadow-sm text-gray-800' : 'text-gray-500 hover:text-gray-700'}`}
                >
                    <ListIcon className="w-4 h-4" />
                </button>
            </div>
            <button 
                onClick={fetchTemplates} 
                className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                title="Aggiorna lista"
            >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 text-red-700 rounded-lg flex items-center gap-2 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {error}
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6 flex-1 overflow-hidden">
        {/* Template List */}
        <div className={`flex-1 overflow-y-auto pr-2 ${selectedTemplate ? 'lg:w-1/2' : 'w-full'}`}>
          {loading ? (
             <div className="flex justify-center py-20">
                 <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
             </div>
          ) : templates.length === 0 ? (
             <div className="text-center py-20 text-gray-500">
                 Nessun template trovato.
             </div>
          ) : viewMode === 'grid' ? (
             <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                 {filteredTemplates.map(t => (
                     <div 
                        key={t.id}
                        onClick={() => handleTemplateSelect(t)}
                        className={`cursor-pointer border rounded-lg p-4 hover:shadow-md transition-all ${selectedTemplate?.id === t.id ? 'border-blue-500 ring-1 ring-blue-500 bg-blue-50' : 'border-gray-200 bg-white'}`}
                     >
                         <div className="flex justify-between items-start mb-2">
                             <h3 className="font-semibold text-gray-800 truncate" title={t.name}>{t.name}</h3>
                             <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${t.status === 'APPROVED' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                 {t.status}
                             </span>
                         </div>
                         <p className="text-xs text-gray-500 mb-3 line-clamp-2">
                             {t.components.find(c => c.type === 'BODY')?.text || 'No content'}
                         </p>
                         <div className="flex items-center justify-between text-xs text-gray-400">
                             <span>{t.category}</span>
                             <span>{t.language}</span>
                         </div>
                     </div>
                 ))}
             </div>
          ) : (
             <div className="space-y-2">
                 {filteredTemplates.map(t => (
                     <div 
                        key={t.id}
                        onClick={() => handleTemplateSelect(t)}
                        className={`cursor-pointer flex items-center justify-between border rounded-lg p-3 hover:bg-gray-50 ${selectedTemplate?.id === t.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}`}
                     >
                         <div className="flex items-center gap-3">
                             <div className={`w-2 h-2 rounded-full ${t.status === 'APPROVED' ? 'bg-green-500' : 'bg-yellow-500'}`} />
                             <span className="font-medium text-sm text-gray-700">{t.name}</span>
                         </div>
                         <span className="text-xs text-gray-400">{t.language}</span>
                     </div>
                 ))}
             </div>
          )}
        </div>

        {/* Preview Panel */}
        {selectedTemplate && (
            <div className="w-full lg:w-[400px] xl:w-[450px] bg-white border-l border-gray-200 flex flex-col h-full overflow-hidden shadow-xl lg:shadow-none z-10 fixed lg:static inset-0 lg:inset-auto">
                <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-white">
                    <h3 className="font-semibold text-gray-800">Dettagli Template</h3>
                    <div className="flex items-center gap-2">
                        {currentWabaId && !isEditing && (
                            <>
                                <button 
                                    onClick={startEditing}
                                    className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                                    title="Modifica template"
                                >
                                    <Edit className="w-4 h-4" />
                                </button>
                                <button 
                                    onClick={handleDeleteTemplate}
                                    disabled={deletingTemplate}
                                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-md transition-colors disabled:opacity-50"
                                    title="Elimina template"
                                >
                                    {deletingTemplate ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                </button>
                            </>
                        )}
                        <button onClick={() => setSelectedTemplate(null)} className="lg:hidden p-1 text-gray-500"><X className="w-5 h-5"/></button>
                    </div>
                </div>
                
                <div className="flex-1 overflow-y-auto p-4 space-y-6">
                    {isEditing ? (
                        <div className="space-y-4">
                            <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-200 text-sm text-yellow-800 mb-4">
                                <Info className="w-4 h-4 inline mr-1" />
                                Attenzione: la modifica del template richiede una nuova approvazione da parte di Meta.
                            </div>
                            
                            {editedComponents.map((comp, idx) => {
                                if (comp.type === 'BODY' || comp.type === 'HEADER' || comp.type === 'FOOTER') {
                                    return (
                                        <div key={idx}>
                                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 block">
                                                {comp.type} Testo
                                            </label>
                                            {comp.format === 'IMAGE' || comp.format === 'DOCUMENT' || comp.format === 'VIDEO' ? (
                                                <div className="text-sm text-gray-500 italic">Modifica multimediale non supportata qui.</div>
                                            ) : (
                                                <textarea
                                                    value={comp.text || ''}
                                                    onChange={(e) => handleEditedComponentChange(comp.type, e.target.value)}
                                                    rows={comp.type === 'BODY' ? 5 : 2}
                                                    className="w-full p-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                                                />
                                            )}
                                        </div>
                                    );
                                }
                                return null;
                            })}
                            
                            <div className="flex items-center gap-3 pt-4 border-t border-gray-100">
                                <button 
                                    onClick={() => setIsEditing(false)}
                                    className="flex-1 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors"
                                >
                                    Annulla
                                </button>
                                <button 
                                    onClick={handleSaveTemplate}
                                    disabled={savingTemplate}
                                    className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {savingTemplate ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                    Salva Modifiche
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* Preview */}
                            <div>
                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 block">Anteprima</label>
                                {renderPreview(selectedTemplate)}
                            </div>

                            {/* Variables Form */}
                            {Object.keys(previewParams).length > 0 && (
                        <div>
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 block">Variabili</label>
                            <div className="space-y-3">
                                {Object.keys(previewParams).map(key => (
                                    <div key={key}>
                                        <label className="block text-xs text-gray-600 mb-1">Parametro {'{{' + key + '}}'}</label>
                                        <input 
                                            type="text"
                                            value={previewParams[key]}
                                            onChange={(e) => setPreviewParams(prev => ({...prev, [key]: e.target.value}))}
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                            placeholder={`Valore per {{${key}}}`}
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    
                    {/* Buttons Actions Configuration */}
                    {selectedTemplate.components.find(c => c.type === 'BUTTONS') && (
                        <div className="mt-6">
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 block">Azioni Pulsanti (Test)</label>
                            <div className="space-y-3">
                                {selectedTemplate.components.find(c => c.type === 'BUTTONS')?.buttons?.map((b: any, i: number) => {
                                    if (b.type === 'QUICK_REPLY') {
                                        return (
                                            <div key={i}>
                                                <label className="block text-xs text-gray-600 mb-1">Pulsante (Quick Reply): <strong>{b.text}</strong></label>
                                                <select
                                                    value={buttonActions[i] || ''}
                                                    onChange={(e) => setButtonActions(prev => ({...prev, [i]: e.target.value}))}
                                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                                                >
                                                    <option value="">Nessuna Azione</option>
                                                    <option value="confirm">Conferma Prenotazione</option>
                                                    <option value="cancel">Cancella Prenotazione</option>
                                                </select>
                                            </div>
                                        );
                                    } else if (b.type === 'FLOW') {
                                        return (
                                            <div key={i} className="bg-blue-50 p-2 rounded border border-blue-100">
                                                <label className="block text-xs text-blue-800 font-medium mb-1">Pulsante Flow: <strong>{b.text}</strong></label>
                                                <div className="space-y-2">
                                                    <div>
                                                        <label className="text-[10px] text-gray-500 block mb-0.5">Flow Token (Initial)</label>
                                                        <input 
                                                            type="text"
                                                            value={flowActions[i]?.flow_token || ''}
                                                            onChange={(e) => setFlowActions(prev => ({
                                                                ...prev, 
                                                                [i]: { ...prev[i], flow_token: e.target.value }
                                                            }))}
                                                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs bg-white"
                                                            placeholder="es. flow_init_token"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="text-[10px] text-gray-500 block mb-0.5">Flow Action Data (JSON)</label>
                                                        <textarea 
                                                            value={flowActions[i]?.flow_action_data as string || ''}
                                                            onChange={(e) => setFlowActions(prev => ({
                                                                ...prev, 
                                                                [i]: { ...prev[i], flow_action_data: e.target.value }
                                                            }))}
                                                            className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs font-mono h-16 bg-white"
                                                            placeholder='{"screen": "INIT"}'
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    } else {
                                        return (
                                            <div key={i} className="opacity-70">
                                                <label className="block text-xs text-gray-600 mb-1">Pulsante ({b.type || 'Altro'}): <strong>{b.text}</strong></label>
                                                <div className="text-[10px] text-gray-400 italic px-3 py-2 border border-gray-100 bg-gray-50 rounded-lg">
                                                    Nessuna azione di test configurabile per questo tipo di pulsante.
                                                </div>
                                            </div>
                                        );
                                    }
                                })}
                            </div>
                            <p className="text-[10px] text-gray-400 mt-2">
                                Seleziona l'azione che verrà simulata quando l'utente preme il pulsante. Il sistema assocerà l'ultima prenotazione disponibile.
                            </p>
                        </div>
                    )}
                    
                    {/* Info */}
                    <div className="bg-gray-50 p-3 rounded-lg text-xs text-gray-600 space-y-1">
                        <div className="flex justify-between">
                            <span>ID:</span>
                            <span className="font-mono">{selectedTemplate.id}</span>
                        </div>
                        <div className="flex justify-between">
                            <span>Lingua:</span>
                            <span>{selectedTemplate.language}</span>
                        </div>
                        <div className="flex justify-between">
                            <span>Categoria:</span>
                            <span>{selectedTemplate.category}</span>
                        </div>
                    </div>
                    </>
                    )}
                </div>

                {/* Test Actions */}
                {!isEditing && (
                <div className="p-4 border-t border-gray-100 bg-gray-50">
                    <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 block">Invia Test</label>
                    <div className="flex gap-2">
                        <input 
                            type="text"
                            placeholder="Numero (es. 39333...)"
                            value={testPhone}
                            onChange={(e) => setTestPhone(e.target.value)}
                            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                        />
                        <button 
                            onClick={sendTest}
                            disabled={sendingTest || !testPhone}
                            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 text-sm font-medium"
                        >
                            {sendingTest ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                            Invia
                        </button>
                    </div>
                </div>
                )}
            </div>
        )}
      </div>
    </div>
  );
};

export default TemplatesManager;
