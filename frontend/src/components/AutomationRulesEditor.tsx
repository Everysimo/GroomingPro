import React, { useEffect, useState } from 'react';
import { AutomationRule, automationRulesRepo } from '../api/automationRules';
import { autoMessagesRepo } from '../repositories/autoMessagesRepo';
import { Trash2, Plus, Zap, ArrowRight, MessageSquare, AlertCircle, Clock, Edit2, RefreshCw } from 'lucide-react';

const TRIGGER_TYPES = [
  { value: 'booking_created', label: 'Prenotazione Creata' },
  { value: 'booking_updated', label: 'Prenotazione Modificata' },
  { value: 'booking_cancelled', label: 'Prenotazione Cancellata' },
  { value: 'booking_reminder', label: 'Promemoria (Relativo all\'orario)' },
  { value: 'batch_reminder', label: 'Promemoria Batch (Orario Fisso)' },
];

const AutomationRulesEditor: React.FC = () => {
  const [rules, setRules] = useState<AutomationRule[]>([]);

  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New Rule State
  const [isAdding, setIsAdding] = useState(false);
  const [newRule, setNewRule] = useState<{ id?: number, trigger_type: string, channel: string, template_name: string, trigger_config: Record<string, any>, is_active: boolean }>({
    trigger_type: 'booking_created',
    channel: 'whatsapp',
    template_name: '',
    trigger_config: {},
    is_active: true
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [rulesData, templatesData] = await Promise.all([
        automationRulesRepo.getAll(),
        autoMessagesRepo.getTemplates()
      ]);
      setRules(rulesData);
      
      // Filter approved templates? Usually good idea.
      const validTemplates = templatesData.data || templatesData;
      setTemplates(Array.isArray(validTemplates) ? validTemplates : []);
      
    } catch (e: any) {
      console.error(e);
      setError('Errore caricamento dati');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!newRule.template_name && newRule.channel === 'whatsapp') {
      alert('Seleziona un template');
      return;
    }
    // For telegram, use a dummy template name if empty
    const ruleToSave = { ...newRule };
    if (ruleToSave.channel === 'telegram' && !ruleToSave.template_name) {
        ruleToSave.template_name = 'telegram_default';
    }

    try {
      await automationRulesRepo.create(ruleToSave);
      setIsAdding(false);
      setNewRule({ trigger_type: 'booking_created', channel: 'whatsapp', template_name: '', trigger_config: {}, is_active: true });
      fetchData(); // Refresh
    } catch (e: any) {
      alert('Errore salvataggio regola: ' + e.message);
    }
  };

  const handleEdit = (rule: AutomationRule) => {
    setNewRule({
      id: rule.id,
      trigger_type: rule.trigger_type,
      channel: rule.channel || 'whatsapp',
      template_name: rule.template_name,
      trigger_config: rule.trigger_config || {},
      is_active: rule.is_active
    });
    setIsAdding(true);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Eliminare questa regola?')) return;
    try {
      await automationRulesRepo.delete(id);
      setRules(rules.filter(r => r.id !== id));
    } catch (e: any) {
      alert('Errore eliminazione: ' + e.message);
    }
  };

  const getTriggerLabel = (type: string, config?: any) => {
    const base = TRIGGER_TYPES.find(t => t.value === type)?.label || type;
    if (type === 'booking_reminder' && config?.offset_minutes) {
        const mins = config.offset_minutes;
        const timeStr = mins >= 60 ? `${mins / 60} ore` : `${mins} minuti`;
        return `${base} (${timeStr} prima)`;
    }
    if (type === 'batch_reminder' && config?.scheduled_time) {
        return `${base} (Alle ${config.scheduled_time})`;
    }
    return base;
  };

  if (loading) return <div className="p-4 text-center text-gray-500">Caricamento regole...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-gray-800">Regole di Automazione</h3>
        <div className="flex gap-2">
            <button 
              onClick={fetchData}
              className="flex items-center gap-2 text-gray-600 bg-white border border-gray-300 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
              title="Aggiorna stato"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button 
              onClick={() => setIsAdding(true)}
              className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
            >
              <Plus size={16} /> Nuova Regola
            </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 text-red-600 p-4 rounded-lg flex items-center gap-2">
          <AlertCircle size={20} />
          {error}
        </div>
      )}

      {/* List of Rules */}
      <div className="grid gap-4">
        {rules.length === 0 && !isAdding && (
          <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg border border-dashed border-gray-300">
            Nessuna regola attiva. Clicca su "Nuova Regola" per iniziare.
          </div>
        )}

        {rules.map(rule => (
          <div key={rule.id} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4 flex-1">
              <div className="bg-blue-100 text-blue-600 p-3 rounded-full">
                <Zap size={20} />
              </div>
              
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">QUANDO</span>
                <span className="font-medium text-gray-800">{getTriggerLabel(rule.trigger_type, rule.trigger_config)}</span>
              </div>

              <ArrowRight className="text-gray-300" />

              <div className="flex flex-col">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">INVIA</span>
                <div className="flex items-center gap-2">
                    <MessageSquare size={14} className={rule.channel === 'telegram' ? 'text-blue-500' : 'text-green-600'} />
                    <span className="font-medium text-gray-800">
                      {rule.channel === 'telegram' ? 'Messaggio Telegram' : rule.template_name}
                    </span>
                </div>
                {/* Show status for ALL rules if they have run data */}
                {(rule.last_run_at || rule.trigger_type === 'batch_reminder') && (
                  <div className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                    <Clock size={12} /> 
                    Ultimo avvio: {rule.last_run_at ? new Date(rule.last_run_at).toLocaleString('it-IT') : 'Mai'}
                    {rule.last_run_count !== undefined && rule.last_run_status === 'success' && (
                      <span className="text-green-600 ml-1">({rule.last_run_count} msg)</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-1">
              <button 
                onClick={() => handleEdit(rule)}
                className="text-gray-400 hover:text-blue-500 p-2 transition-colors"
                title="Modifica regola"
              >
                <Edit2 size={18} />
              </button>
              <button 
                onClick={() => handleDelete(rule.id)}
                className="text-gray-400 hover:text-red-500 p-2 transition-colors"
                title="Elimina regola"
              >
                <Trash2 size={18} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add New Rule Modal/Form */}
      {isAdding && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 animate-in fade-in zoom-in duration-200">
            <h3 className="text-xl font-bold mb-4 text-gray-800">
              {newRule.id ? 'Modifica Automazione' : 'Crea Nuova Automazione'}
            </h3>
            
            <div className="space-y-4">
              {/* Trigger Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Quando succede questo...</label>
                <div className="relative">
                    <Zap className="absolute left-3 top-3 text-gray-400" size={18} />
                    <select 
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none appearance-none bg-white"
                      value={newRule.trigger_type}
                      onChange={e => setNewRule({...newRule, trigger_type: e.target.value})}
                    >
                      {TRIGGER_TYPES.map(t => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                </div>
              </div>

              {newRule.trigger_type === 'booking_reminder' && (
                  <div className="bg-blue-50 p-3 rounded-lg border border-blue-100">
                    <label className="block text-xs font-semibold text-blue-800 mb-2 uppercase tracking-wide">Quanto tempo prima?</label>
                    <div className="grid grid-cols-2 gap-2">
                        {[
                            { label: '30 Minuti', val: 30 },
                            { label: '1 Ora', val: 60 },
                            { label: '2 Ore', val: 120 },
                            { label: '24 Ore (1 Giorno)', val: 1440 },
                            { label: '48 Ore (2 Giorni)', val: 2880 },
                        ].map(opt => (
                            <button
                                key={opt.val}
                                onClick={() => setNewRule({ ...newRule, trigger_config: { offset_minutes: opt.val } })}
                                className={`px-3 py-2 text-sm rounded-md border transition-all ${
                                    newRule.trigger_config?.offset_minutes === opt.val
                                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                    : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                    {/* Custom input */}
                    <div className="mt-3 flex items-center gap-2">
                        <span className="text-sm text-gray-600">O inserisci minuti:</span>
                        <input 
                            type="number" 
                            className="w-20 px-2 py-1 border border-gray-300 rounded text-sm"
                            value={newRule.trigger_config?.offset_minutes || ''}
                            onChange={(e) => setNewRule({ ...newRule, trigger_config: { offset_minutes: parseInt(e.target.value) || 0 } })}
                        />
                    </div>
                  </div>
              )}

              {newRule.trigger_type === 'batch_reminder' && (
                  <div className="bg-purple-50 p-3 rounded-lg border border-purple-100">
                    <label className="block text-xs font-semibold text-purple-800 mb-2 uppercase tracking-wide">Orario di Invio (Esatto)</label>
                    <div className="flex items-center gap-2">
                        <input 
                            type="time" 
                            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                            value={newRule.trigger_config?.scheduled_time || '10:00'}
                            onChange={(e) => setNewRule({ ...newRule, trigger_config: { ...newRule.trigger_config, scheduled_time: e.target.value } })}
                        />
                        <span className="text-sm text-gray-600">Ogni giorno, verranno elaborati i clienti in "attesa" (oggi e domani).</span>
                    </div>
                    <label className="block text-xs font-semibold text-purple-800 mt-3 mb-2 uppercase tracking-wide">Stato Prenotazione</label>
                    <select
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none text-sm bg-white"
                        value={newRule.trigger_config?.status_filter || 'attesa'}
                        onChange={(e) => setNewRule({ ...newRule, trigger_config: { ...newRule.trigger_config, status_filter: e.target.value } })}
                    >
                        <option value="attesa">In Attesa</option>
                        <option value="confermata">Confermata</option>
                    </select>
                  </div>
              )}

              <div className="flex justify-center">
                <ArrowRight className="text-gray-400 rotate-90 my-1" />
              </div>

              {/* Channel Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Canale di Invio</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input 
                      type="radio" 
                      name="channel" 
                      value="whatsapp" 
                      checked={newRule.channel === 'whatsapp'} 
                      onChange={() => setNewRule({...newRule, channel: 'whatsapp'})}
                      className="text-green-600 focus:ring-green-500"
                    />
                    <span className="text-sm">WhatsApp</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input 
                      type="radio" 
                      name="channel" 
                      value="telegram" 
                      checked={newRule.channel === 'telegram'} 
                      onChange={() => setNewRule({...newRule, channel: 'telegram'})}
                      className="text-blue-500 focus:ring-blue-500"
                    />
                    <span className="text-sm">Telegram</span>
                  </label>
                </div>
              </div>

              {/* Action/Template Selection */}
              {newRule.channel === 'whatsapp' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Invia questo template...</label>
                  <div className="relative">
                      <MessageSquare className="absolute left-3 top-3 text-gray-400" size={18} />
                      <select 
                        className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none appearance-none bg-white"
                        value={newRule.template_name}
                        onChange={e => setNewRule({...newRule, template_name: e.target.value})}
                      >
                        <option value="">-- Seleziona un Template --</option>
                        {templates.map((t: any) => (
                          <option key={t.name} value={t.name}>
                            {t.name} ({t.language}) - {t.status}
                          </option>
                        ))}
                      </select>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Nota: Assicurati che il template selezionato supporti le variabili standard (es. nome_cliente, data_prenotazione).
                  </p>
                </div>
              )}
              {newRule.channel === 'telegram' && (
                <div className="bg-blue-50 p-3 rounded-lg border border-blue-100">
                  <p className="text-sm text-blue-800">
                    I messaggi Telegram verranno generati automaticamente dal sistema senza l'uso di template predefiniti.
                  </p>
                </div>
              )}

            </div>

            <div className="flex justify-end gap-3 mt-8">
              <button 
                onClick={() => {
                  setIsAdding(false);
                  setNewRule({ trigger_type: 'booking_created', channel: 'whatsapp', template_name: '', trigger_config: {}, is_active: true });
                }}
                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                Annulla
              </button>
              <button 
                onClick={handleSave}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium shadow-sm"
              >
                {newRule.id ? 'Salva Modifiche' : 'Salva Regola'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AutomationRulesEditor;
