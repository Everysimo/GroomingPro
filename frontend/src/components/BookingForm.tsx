import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { Calendar, Clock, User, Dog, Check, Search, Plus, Scissors, X, Trash2, ChevronRight, ChevronLeft, Mail, Phone, MapPin, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';
import { it } from 'date-fns/locale';
import './BookingForm.css'; // Import custom styles
import AnimalModal from './AnimalModal';

interface Slot {
  id: string;
  title: string;
  enabled: boolean;
}

interface ReferenceData {
  types: any[];
  sizes: any[];
  coats: any[];
}

interface Client {
  id: number;
  name: string;
  phone: string;
  animals: Animal[];
}

interface Animal {
  id: number;
  name: string;
}

interface Service {
  id: number;
  name: string;
  base_duration_minutes: number;
  base_price: number;
  is_active: boolean;
}

interface BookingFormProps {
  initialDate?: string;
  initialTime?: string;
  bookingToEdit?: any;
  onSuccess?: () => void;
  onCancel?: () => void;
  isModal?: boolean;
}

export default function BookingForm({ 
  initialDate, 
  initialTime, 
  bookingToEdit, 
  onSuccess, 
  onCancel,
  isModal = false
}: BookingFormProps) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  
  // Step 1: Client, Animal & Services
  const [clientMode, setClientMode] = useState<'existing' | 'new'>('existing');
  
  // Existing Client
  const [clients, setClients] = useState<Client[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [selectedAnimalId, setSelectedAnimalId] = useState<string>('');
  const [isNewAnimalForExistingClient, setIsNewAnimalForExistingClient] = useState(false);
  const [isAnimalModalOpen, setIsAnimalModalOpen] = useState(false);
  
  // New Client & Animal
  const [newClientData, setNewClientData] = useState({
    name: '',
    phone: '',
    email: '',
    preferred_channel: '',
    notes: ''
  });
  const [newAnimalData, setNewAnimalData] = useState({
    name: '',
    animal_type_id: '',
    breed_id: '',
    size_id: '',
    coat_type_id: '',
    notes: ''
  });
  
  // Services
  const [services, setServices] = useState<Service[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);
  
  // Step 2: Date & Time
  const [date, setDate] = useState(initialDate || format(new Date(), 'yyyy-MM-dd'));
  const [duration, setDuration] = useState(60); // Calculated
  const [availableSlots, setAvailableSlots] = useState<Slot[]>([]);
  const [selectedTime, setSelectedTime] = useState(initialTime || '');
  const [slotsLoading, setSlotsLoading] = useState(false);
  
  // Duration override tracking
  const [isDurationManuallySet, setIsDurationManuallySet] = useState(false);

  // Reference Data
  const [refData, setRefData] = useState<ReferenceData>({ types: [], sizes: [], coats: [] });

  // Initial Load
  useEffect(() => {
    fetchClients();
    fetchRefData();
    fetchServices();
  }, []);

  // Pre-fill if editing
  useEffect(() => {
    if (bookingToEdit && services.length > 0 && clients.length > 0) {
        // This logic depends on how bookingToEdit data structure looks like
        // Assuming it has extendedProps with originalData or direct fields
        let data = bookingToEdit.extendedProps?.originalData || bookingToEdit;
        
        // If bookingToEdit has a Date object for start (FC Event), use it to override stale originalData
        if (bookingToEdit.start instanceof Date) {
            data = { ...data, start: bookingToEdit.start, datetime: bookingToEdit.start };
        }
        
        // Find client
        // Note: This might be tricky if we don't have full client object in booking
        // But let's try to match by name/phone or use ID if available
        // For now, let's assume we might need to fetch the specific booking details first
        // Or rely on what we have.
        
        // If we have customer_id or similar
        if (data.customer_id) {
            const client = clients.find(c => c.id === data.customer_id);
            if (client) {
                setSelectedClient(client);
                setClientMode('existing');
            }
        } else if (data.customer_name) {
             // Fallback search by name
             const client = clients.find(c => c.name === data.customer_name);
             if (client) {
                 setSelectedClient(client);
                 setClientMode('existing');
             }
        }
        
        if (data.animal_id) {
            setSelectedAnimalId(String(data.animal_id));
        }

        // Services
        if (data.services) {
            const serviceIds = data.services.map((s: any) => s.id);
            setSelectedServiceIds(serviceIds);
        }
        
        // Date/Time
        if (data.datetime) {
            const d = new Date(data.datetime);
            setDate(format(d, 'yyyy-MM-dd'));
            setSelectedTime(format(d, 'HH:mm'));
        } else if (data.start) {
            const d = new Date(data.start);
            setDate(format(d, 'yyyy-MM-dd'));
            setSelectedTime(format(d, 'HH:mm'));
        }
        
        // Duration
        if (data.duration_minutes) {
            setDuration(data.duration_minutes);
            setIsDurationManuallySet(true); // Treat as manual so it doesn't auto-recalculate
        }
    }
  }, [bookingToEdit, services, clients]);

  // Calculate Duration when services change
  useEffect(() => {
    if (!isDurationManuallySet && selectedServiceIds.length > 0) {
        const total = selectedServiceIds.reduce((acc, id) => {
            const s = services.find(srv => srv.id === id);
            return acc + (s ? s.base_duration_minutes : 0);
        }, 0);
        setDuration(total > 0 ? total : 60);
    }
  }, [selectedServiceIds, services, isDurationManuallySet]);

  // Fetch slots when date or duration changes
  useEffect(() => {
    if (step === 2 && date) {
      fetchSlots();
    }
  }, [date, duration, step]);

  const fetchServices = async () => {
    try {
        const res = await api.get('/services?active=true');
        setServices(res.data);
    } catch (error) {
        console.error("Error fetching services", error);
    }
  };

  const fetchSlots = async () => {
    setSlotsLoading(true);
    try {
      const res = await api.get(`/availability/slots?date=${date}&duration=${duration}`);
      let slots = res.data;

      // Filter past slots if date is today
      const today = format(new Date(), 'yyyy-MM-dd');
      if (date === today) {
          const now = new Date();
          const currentTime = format(now, 'HH:mm');
          slots = slots.filter((slot: Slot) => slot.title > currentTime);
      }

      setAvailableSlots(slots);
      // If editing or pre-selected, don't clear selectedTime unless invalid
      // Actually, we might want to keep it even if not in slots (e.g. override)
      // But let's check if it exists in slots or if we are in "manual override" mode
    } catch (error) {
      console.error("Error fetching slots", error);
    } finally {
      setSlotsLoading(false);
    }
  };

  const fetchClients = async () => {
    try {
      const res = await api.get('/admin/customers');
      setClients(res.data);
    } catch (error) {
      console.error("Error fetching clients", error);
    }
  };

  const fetchRefData = async () => {
    try {
      const res = await api.get('/admin/settings/animals');
      setRefData(res.data);
    } catch (error) {
      console.error("Error fetching ref data", error);
    }
  };

  const filteredClients = clients.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.phone.includes(searchTerm)
  );

  const toggleService = (id: number) => {
      setSelectedServiceIds(prev => 
        prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
      );
      // Reset manual duration flag if services change? 
      // User requirement: "proposto solo un tempo stimato... ma sia esclusivamente il toelettatore a definire"
      // So if I change services, I should probably re-calculate the estimate, unless user explicitly said "I want 90 mins regardless".
      // Let's reset manual flag to allow re-calculation, unless we want to be strict.
      // Re-reading: "Campo tempo stimato pre-compilato ma modificabile solo dal toelettatore"
      // It implies it starts with estimate, then user can change.
      // If I add a service, the estimate should probably update.
      setIsDurationManuallySet(false);
  };

  const handleDurationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = parseInt(e.target.value);
      if (!isNaN(val) && val > 0) {
          setDuration(val);
          setIsDurationManuallySet(true);
      }
  };

  const handleDelete = async () => {
      // Deletion is disabled
      alert('La cancellazione definitiva è disabilitata. Usa "Annulla Prenotazione" per cambiare lo stato.');
  };

  const handleSubmit = async () => {
    if (!selectedTime) return alert('Seleziona un orario');
    
    // Prevent past booking
    const bookingDateTime = new Date(`${date}T${selectedTime}`);
    if (bookingDateTime < new Date()) {
        return alert('Non è possibile creare una prenotazione nel passato.');
    }

    const payload: any = {
      date,
      time: selectedTime,
      duration,
      service_ids: selectedServiceIds,
      price: services.filter(s => selectedServiceIds.includes(s.id)).reduce((acc, s) => acc + s.base_price, 0),
      notes: clientMode === 'new' ? newClientData.notes : undefined
    };

    if (clientMode === 'existing') {
      if (!selectedClient) return alert('Seleziona un cliente');
      payload.customer_id = selectedClient.id;
      
      if (!selectedAnimalId) return alert('Seleziona un animale');
      payload.animal_id = parseInt(selectedAnimalId);
    } else {
      if (!newClientData.name || !newClientData.phone) return alert('Nome e telefono cliente obbligatori');
      if (!newAnimalData.name || !newAnimalData.animal_type_id) return alert('Nome e tipo animale obbligatori');
      
      payload.new_customer = newClientData;
      payload.new_animal = newAnimalData;
    }

    setLoading(true);
    try {
      if (bookingToEdit) {
          payload.flow_token = `booking_${bookingToEdit.id}`;
          await api.put(`/admin/bookings/${bookingToEdit.id}`, payload);
      } else {
          await api.post('/admin/bookings', payload);
      }
      if (onSuccess) onSuccess();
      else alert('Operazione completata!');
      
      // Reset if not closing
      if (!onSuccess) {
          setStep(1);
          setSelectedTime('');
          setSelectedClient(null);
          setSelectedAnimalId('');
          setSelectedServiceIds([]);
          setNewClientData({ name: '', phone: '', email: '', preferred_channel: '', notes: '' });
          setNewAnimalData({ name: '', animal_type_id: '', breed_id: '', size_id: '', coat_type_id: '', notes: '' });
      }
    } catch (error: any) {
      console.error("Error saving booking", error);
      alert('Errore salvataggio: ' + (error.response?.data?.error || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleAnimalCreated = async (newAnimal: any) => {
    await fetchClients();
    if (selectedClient) {
        const updatedClient = {
            ...selectedClient,
            animals: [...(selectedClient.animals || []), { id: newAnimal.id, name: newAnimal.name }]
        };
        setClients(prevClients => prevClients.map(c => c.id === updatedClient.id ? updatedClient : c));
        setSelectedClient(updatedClient);
        setSelectedAnimalId(newAnimal.id.toString());
        setIsNewAnimalForExistingClient(false);
    }
  };

  return (
    <div className={`${isModal ? '' : 'p-6 max-w-4xl mx-auto'}`}>
      {!isModal && <h1 className="text-2xl font-bold mb-6 text-gray-800">Nuova Prenotazione Manuale</h1>}
      
      {/* Progress Bar */}
      <div className="mb-8 px-4">
        <div className="relative flex items-center justify-between">
          <div className="absolute left-0 top-1/2 w-full h-1 bg-gray-200 -z-10 rounded-full"></div>
          <div 
            className="absolute left-0 top-1/2 h-1 bg-blue-600 -z-10 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${((step - 1) / 2) * 100}%` }}
          ></div>
          
          {[1, 2, 3].map((s) => (
            <div key={s} className="flex flex-col items-center bg-white px-2">
              <div className={`
                w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-all duration-300 border-2
                ${step >= s 
                  ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-200 scale-110' 
                  : 'bg-white border-gray-300 text-gray-400'}
              `}>
                {step > s ? <Check className="w-5 h-5" /> : s}
              </div>
              <span className={`mt-2 text-xs font-medium transition-colors duration-300 ${step >= s ? 'text-blue-600' : 'text-gray-400'}`}>
                {s === 1 ? 'Dati' : s === 2 ? 'Data' : 'Riepilogo'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* STEP 1: Client, Animal & Services */}
      {step === 1 && (
        <div className={`${isModal ? '' : 'bg-white p-6 md:p-8 rounded-2xl shadow-xl border border-gray-100'} animate-slide-in`}>
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
             <div>
                <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                  <User className="w-6 h-6 text-blue-600" />
                  Dettagli Prenotazione
                </h2>
                <p className="text-gray-500 text-sm mt-1">Seleziona cliente e servizi richiesti</p>
             </div>
             
             {/* Client Mode Toggle */}
             <div className="bg-gray-100 p-1 rounded-xl flex w-full md:w-auto">
                <button 
                  onClick={() => setClientMode('existing')}
                  className={`flex-1 md:flex-none py-2 px-4 rounded-lg text-sm font-medium transition-all duration-200 ${
                    clientMode === 'existing' 
                      ? 'bg-white text-blue-700 shadow-sm ring-1 ring-gray-200' 
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Cliente Esistente
                </button>
                <button 
                  onClick={() => setClientMode('new')}
                  className={`flex-1 md:flex-none py-2 px-4 rounded-lg text-sm font-medium transition-all duration-200 ${
                    clientMode === 'new' 
                      ? 'bg-white text-blue-700 shadow-sm ring-1 ring-gray-200' 
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Nuovo Cliente
                </button>
             </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* LEFT COLUMN: Client & Animal */}
            <div className="space-y-6">
              {clientMode === 'existing' ? (
                <div className="space-y-4">
                    {/* Search Input */}
                    <div className="relative group">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <Search className="h-5 w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors" />
                        </div>
                        <input
                            type="text"
                            className="block w-full pl-10 pr-3 py-3 border border-gray-200 rounded-xl leading-5 bg-gray-50 placeholder-gray-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent sm:text-sm transition-all shadow-sm"
                            placeholder="Cerca per nome o telefono..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                        {searchTerm && !selectedClient && (
                            <div className="absolute z-10 mt-2 w-full bg-white shadow-xl rounded-xl border border-gray-100 max-h-60 overflow-y-auto">
                                {filteredClients.length > 0 ? (
                                    filteredClients.map(client => (
                                        <div
                                            key={client.id}
                                            onClick={() => {
                                                setSelectedClient(client);
                                                setSearchTerm('');
                                                if (client.animals && client.animals.length > 0) {
                                                    setSelectedAnimalId(client.animals[0].id.toString());
                                                } else {
                                                    setSelectedAnimalId('');
                                                }
                                            }}
                                            className="cursor-pointer p-3 hover:bg-blue-50 border-b border-gray-50 last:border-0 transition-colors flex justify-between items-center group/item"
                                        >
                                            <div>
                                                <div className="font-semibold text-gray-900 group-hover/item:text-blue-700">{client.name}</div>
                                                <div className="text-sm text-gray-500 flex items-center gap-1">
                                                    <Phone className="w-3 h-3" /> {client.phone}
                                                </div>
                                            </div>
                                            <span className="bg-gray-100 text-gray-600 text-xs px-2 py-1 rounded-full group-hover/item:bg-blue-100 group-hover/item:text-blue-700 transition-colors">
                                                {client.animals?.length || 0} animali
                                            </span>
                                        </div>
                                    ))
                                ) : (
                                    <div className="p-4 text-center text-gray-500 text-sm">Nessun cliente trovato</div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Selected Client Card */}
                    {selectedClient && (
                        <div className="bg-gradient-to-br from-blue-50 to-white border border-blue-100 rounded-xl p-5 shadow-sm relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-24 h-24 bg-blue-100 rounded-full blur-2xl opacity-50 -mr-10 -mt-10"></div>
                            
                            <div className="flex justify-between items-start relative z-10">
                                <div className="flex items-start gap-4">
                                    <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-lg font-bold shadow-inner">
                                        {selectedClient.name.charAt(0)}
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-gray-900 text-lg">{selectedClient.name}</h3>
                                        <div className="flex items-center gap-3 mt-1 text-sm text-gray-600">
                                            <span className="flex items-center gap-1"><Phone className="w-3 h-3" /> {selectedClient.phone}</span>
                                        </div>
                                    </div>
                                </div>
                                <button 
                                    onClick={() => setSelectedClient(null)}
                                    className="text-sm text-blue-600 hover:text-blue-800 font-medium bg-white px-3 py-1 rounded-lg shadow-sm border border-blue-100 hover:shadow-md transition-all"
                                >
                                    Cambia
                                </button>
                            </div>

                            {/* Animal Selection inside Client Card */}
                            <div className="mt-6 pt-4 border-t border-blue-100/50 relative z-10">
                                <div className="flex justify-between items-center mb-3">
                                    <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                                        <Dog className="w-4 h-4 text-blue-500" /> Seleziona Animale
                                    </label>
                                    <button
                                        onClick={() => setIsAnimalModalOpen(true)}
                                        className="text-xs bg-blue-600 text-white px-2 py-1 rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1 shadow-sm"
                                    >
                                        <Plus size={12} /> Nuovo
                                    </button>
                                </div>
                                
                                <div className="grid grid-cols-2 gap-2">
                                    {selectedClient.animals?.map(animal => (
                                        <div 
                                            key={animal.id}
                                            onClick={() => setSelectedAnimalId(animal.id.toString())}
                                            className={`cursor-pointer p-3 rounded-xl border transition-all duration-200 flex items-center gap-3 ${
                                                selectedAnimalId === animal.id.toString()
                                                ? 'bg-blue-600 text-white border-blue-600 shadow-md transform scale-[1.02]'
                                                : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300 hover:bg-blue-50'
                                            }`}
                                        >
                                            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${selectedAnimalId === animal.id.toString() ? 'bg-white/20' : 'bg-gray-100'}`}>
                                                <Dog className="w-4 h-4" />
                                            </div>
                                            <span className="font-medium text-sm truncate">{animal.name}</span>
                                            {selectedAnimalId === animal.id.toString() && <Check className="w-4 h-4 ml-auto" />}
                                        </div>
                                    ))}
                                    {(!selectedClient.animals || selectedClient.animals.length === 0) && (
                                        <div className="col-span-2 text-center py-4 text-sm text-gray-500 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                                            Nessun animale registrato. Aggiungine uno!
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
              ) : (
                // New Client Form
                <div className="bg-gray-50 p-6 rounded-xl border border-gray-200">
                    <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                        <User className="w-5 h-5 text-blue-600" /> Dati Nuovo Cliente
                    </h3>
                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1 uppercase tracking-wide">Nome Completo *</label>
                            <div className="relative">
                                <User className="absolute left-3 top-3 text-gray-400 w-4 h-4" />
                                <input 
                                    type="text"
                                    value={newClientData.name}
                                    onChange={e => setNewClientData({...newClientData, name: e.target.value})}
                                    className="w-full pl-10 p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                    placeholder="Es. Mario Rossi"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1 uppercase tracking-wide">Telefono *</label>
                            <div className="relative">
                                <Phone className="absolute left-3 top-3 text-gray-400 w-4 h-4" />
                                <input 
                                    type="tel"
                                    value={newClientData.phone}
                                    onChange={e => setNewClientData({...newClientData, phone: e.target.value})}
                                    className="w-full pl-10 p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                    placeholder="Es. 333 1234567"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1 uppercase tracking-wide">Canale Preferito</label>
                            <select
                                value={newClientData.preferred_channel}
                                onChange={e => setNewClientData({...newClientData, preferred_channel: e.target.value})}
                                className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all bg-white"
                            >
                                <option value="">Nessuna preferenza (Usa default)</option>
                                <option value="whatsapp">WhatsApp</option>
                                <option value="telegram">Telegram</option>
                                <option value="sms">SMS</option>
                            </select>
                        </div>
                    </div>
                    
                    <div className="mt-6 pt-6 border-t border-gray-200">
                        <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                            <Dog className="w-5 h-5 text-orange-500" /> Dati Animale
                        </h3>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1 uppercase tracking-wide">Nome Animale *</label>
                                <input 
                                    type="text"
                                    value={newAnimalData.name}
                                    onChange={e => setNewAnimalData({...newAnimalData, name: e.target.value})}
                                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                    placeholder="Es. Fido"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1 uppercase tracking-wide">Tipo *</label>
                                <select 
                                    value={newAnimalData.animal_type_id}
                                    onChange={e => setNewAnimalData({...newAnimalData, animal_type_id: e.target.value})}
                                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all bg-white"
                                >
                                    <option value="">-- Seleziona Tipo --</option>
                                    {refData.types.map(t => (
                                        <option key={t.id} value={t.id}>{t.name}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Services */}
            <div className="flex flex-col h-full">
                <div className="bg-white rounded-xl border border-gray-200 flex-1 flex flex-col shadow-sm overflow-hidden">
                    <div className="bg-gray-50 px-5 py-4 border-b border-gray-200 flex justify-between items-center">
                        <h3 className="font-bold text-gray-900 flex items-center gap-2">
                            <Scissors className="w-5 h-5 text-purple-600" />
                            Servizi Disponibili
                        </h3>
                        <span className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded-full font-medium">
                            {selectedServiceIds.length} selezionati
                        </span>
                    </div>
                    
                    <div className="p-4 overflow-y-auto max-h-[500px] flex-1">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {services.map(service => {
                                const isSelected = selectedServiceIds.includes(service.id);
                                return (
                                    <div 
                                        key={service.id}
                                        onClick={() => toggleService(service.id)}
                                        className={`
                                            relative cursor-pointer p-4 rounded-xl border-2 transition-all duration-200 flex flex-col justify-between group
                                            ${isSelected 
                                                ? 'bg-purple-50 border-purple-500 shadow-md transform scale-[1.02]' 
                                                : 'bg-white border-gray-100 hover:border-purple-200 hover:shadow-lg hover:-translate-y-1'}
                                        `}
                                    >
                                        <div className="flex justify-between items-start mb-2">
                                            <span className={`font-bold text-sm ${isSelected ? 'text-purple-900' : 'text-gray-800'}`}>
                                                {service.name}
                                            </span>
                                            <div className={`
                                                w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors
                                                ${isSelected ? 'bg-purple-500 border-purple-500' : 'border-gray-300 group-hover:border-purple-300'}
                                            `}>
                                                {isSelected && <Check className="w-3 h-3 text-white" />}
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between mt-auto pt-2 border-t border-gray-100/50">
                                            <span className="text-xs text-gray-500 flex items-center gap-1">
                                                <Clock className="w-3 h-3" /> {service.base_duration_minutes} min
                                            </span>
                                            <span className="text-sm font-bold text-purple-600">
                                                €{service.base_price}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="bg-gray-50 p-4 border-t border-gray-200">
                         <div className="flex justify-between items-center text-sm">
                            <span className="text-gray-600">Durata Totale Stimata:</span>
                            <span className="font-bold text-gray-900 bg-white px-3 py-1 rounded-lg border border-gray-200 shadow-sm">
                                {duration} min
                            </span>
                        </div>
                    </div>
                </div>
            </div>
          </div>

          <div className="flex justify-end mt-8 gap-3 pt-6 border-t border-gray-100">
            {onCancel && (
                <button 
                  onClick={onCancel}
                  className="px-6 py-2.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900 rounded-xl text-sm font-medium transition-colors"
                >
                  Annulla
                </button>
            )}
            <button 
              onClick={() => setStep(2)}
              disabled={clientMode === 'existing' ? (!selectedClient || !selectedAnimalId || selectedServiceIds.length === 0) : (!newClientData.name || !newAnimalData.name || selectedServiceIds.length === 0)}
              className="bg-blue-600 text-white px-8 py-2.5 rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 font-bold shadow-lg shadow-blue-200 transition-all transform active:scale-95"
            >
              Prosegui <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Date & Time */}
      {step === 2 && (
        <div className={`${isModal ? '' : 'bg-white p-6 md:p-8 rounded-2xl shadow-xl border border-gray-100'}`}>
          <h2 className="text-2xl font-bold text-gray-900 mb-2 flex items-center gap-2">
            <Calendar className="w-6 h-6 text-blue-600" />
            Data e Orario
          </h2>
          <p className="text-gray-500 text-sm mb-8">Scegli il momento ideale per l'appuntamento</p>
          
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Left Column: Controls */}
            <div className="space-y-6">
                <div className="bg-gray-50 p-5 rounded-xl border border-gray-200 space-y-5">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Seleziona Data</label>
                        <div className="relative">
                            <input 
                                type="date" 
                                value={date}
                                min={format(new Date(), 'yyyy-MM-dd')}
                                onChange={(e) => {
                                    const newDate = e.target.value;
                                    if (newDate < format(new Date(), 'yyyy-MM-dd')) return;
                                    setDate(newDate);
                                }}
                                className="w-full p-3 pl-10 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-gray-900 font-medium shadow-sm transition-all"
                            />
                            <Calendar className="absolute left-3 top-3.5 text-gray-400 w-5 h-5 pointer-events-none" />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Durata (minuti)</label>
                        <div className="relative">
                             <input 
                                type="number" 
                                value={duration}
                                onChange={handleDurationChange}
                                min="15"
                                step="15"
                                className="w-full p-3 pl-10 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-gray-900 font-medium shadow-sm transition-all"
                            />
                            <Clock className="absolute left-3 top-3.5 text-gray-400 w-5 h-5 pointer-events-none" />
                        </div>
                        <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
                            {isDurationManuallySet ? (
                                <><span className="w-2 h-2 rounded-full bg-orange-400"></span> Modificato manualmente</>
                            ) : (
                                <><span className="w-2 h-2 rounded-full bg-green-400"></span> Calcolato dai servizi</>
                            )}
                        </p>
                    </div>
                </div>

                {/* Manual Override */}
                <div className="pt-4 border-t border-gray-100">
                     <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Orario Manuale</label>
                     <div className="relative">
                        <input 
                           type="time" 
                           value={selectedTime}
                           onChange={(e) => setSelectedTime(e.target.value)}
                           className={`w-full p-3 pl-10 border rounded-xl focus:ring-2 focus:ring-blue-500 text-sm font-medium transition-all ${
                               selectedTime && new Date(`${date}T${selectedTime}`) < new Date() 
                               ? 'border-red-300 bg-red-50 text-red-900' 
                               : 'border-gray-300 text-gray-900'
                           }`}
                       />
                       <Clock className="absolute left-3 top-3.5 text-gray-400 w-5 h-5 pointer-events-none" />
                     </div>
                     {selectedTime && new Date(`${date}T${selectedTime}`) < new Date() && (
                         <div className="mt-2 text-xs text-red-600 flex items-center gap-1">
                             <AlertCircle className="w-3 h-3" /> Attenzione: Orario nel passato
                         </div>
                     )}
                </div>
            </div>

            {/* Right Column: Slots */}
            <div className="lg:col-span-2">
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden h-full flex flex-col">
                    <div className="bg-gray-50 px-5 py-4 border-b border-gray-200">
                        <h3 className="font-bold text-gray-900">Orari Disponibili</h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                            {format(new Date(date), 'EEEE d MMMM', { locale: it })}
                        </p>
                    </div>
                    
                    <div className="p-5 overflow-y-auto max-h-[400px] flex-1">
                        {slotsLoading ? (
                            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 animate-pulse">
                                {[...Array(15)].map((_, i) => (
                                    <div key={i} className="h-10 bg-gray-200 rounded-lg"></div>
                                ))}
                            </div>
                        ) : availableSlots.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-40 text-center text-gray-500 bg-gray-50 rounded-xl border border-dashed border-gray-200 p-6">
                                <Clock className="w-8 h-8 text-gray-300 mb-2" />
                                <p>Nessun orario disponibile per questa data/durata.</p>
                                <button 
                                    onClick={() => setDate(format(new Date(new Date(date).setDate(new Date(date).getDate() + 1)), 'yyyy-MM-dd'))}
                                    className="mt-2 text-blue-600 font-medium hover:underline text-sm"
                                >
                                    Cerca domani
                                </button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                                {availableSlots.map(slot => (
                                    <button
                                        key={slot.id}
                                        onClick={() => setSelectedTime(slot.id)}
                                        className={`
                                            py-2 px-1 rounded-lg text-sm font-medium transition-all duration-200 border-2
                                            ${selectedTime === slot.id 
                                                ? 'bg-blue-600 text-white border-blue-600 shadow-md transform scale-105' 
                                                : 'bg-white text-gray-700 border-gray-100 hover:border-blue-300 hover:shadow-sm'}
                                        `}
                                    >
                                        {slot.title}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
          </div>

          <div className="flex justify-between mt-8 pt-6 border-t border-gray-100 items-center">
            <button 
              onClick={() => setStep(1)}
              className="text-gray-500 hover:text-gray-900 px-4 py-2 text-sm font-medium flex items-center gap-2 transition-colors hover:bg-gray-100 rounded-lg"
            >
              <ChevronLeft className="w-4 h-4" /> Indietro
            </button>
            <button 
              onClick={() => setStep(3)}
              disabled={!selectedTime || (selectedTime && new Date(`${date}T${selectedTime}`) < new Date())}
              className="bg-blue-600 text-white px-8 py-2.5 rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 font-bold shadow-lg shadow-blue-200 transition-all transform active:scale-95"
            >
              Riepilogo <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Summary */}
      {step === 3 && (
        <div className={`${isModal ? '' : 'bg-white p-6 rounded-xl shadow-sm border border-gray-100'} animate-slide-in`}>
          
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-12 h-12 bg-blue-50 text-blue-600 rounded-full mb-3 ring-4 ring-blue-50/50">
              <Check className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-gray-900">Riepilogo Prenotazione</h2>
            <p className="text-gray-500 text-sm mt-1">Verifica i dati prima di confermare</p>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
            {/* Header Date/Time */}
            <div className="bg-gray-50 p-6 border-b border-gray-100">
                <div className="flex items-start gap-4">
                   <div className="bg-white p-3 rounded-xl shadow-sm text-blue-600 border border-blue-100 shrink-0">
                      <Calendar className="w-6 h-6" />
                   </div>
                   <div>
                      <div className="text-sm font-medium text-gray-500 uppercase tracking-wide">Data e Ora</div>
                      <div className="text-xl font-bold text-gray-900 capitalize mt-0.5">
                        {format(new Date(date), 'EEEE d MMMM yyyy', { locale: it })}
                      </div>
                      <div className="text-blue-600 font-semibold flex items-center gap-1.5 mt-1">
                        <Clock className="w-4 h-4" />
                        ore {selectedTime}
                      </div>
                   </div>
                </div>
            </div>

            <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                   {/* Client */}
                   <div className="flex items-start gap-3">
                      <div className="mt-1 bg-gray-100 p-1.5 rounded-lg text-gray-500 shrink-0">
                        <User className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Cliente</div>
                        <div className="font-bold text-gray-900 text-base">
                            {clientMode === 'existing' ? selectedClient?.name : newClientData.name}
                        </div>
                        <div className="text-sm text-gray-500 mt-0.5">
                            {clientMode === 'existing' ? selectedClient?.phone : newClientData.phone}
                        </div>
                      </div>
                   </div>

                   {/* Animal */}
                   <div className="flex items-start gap-3">
                      <div className="mt-1 bg-orange-50 p-1.5 rounded-lg text-orange-500 shrink-0">
                        <Dog className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Animale</div>
                        <div className="font-bold text-gray-900 text-base">
                            {clientMode === 'existing' 
                              ? selectedClient?.animals.find(a => a.id.toString() === selectedAnimalId)?.name 
                              : newAnimalData.name}
                        </div>
                      </div>
                   </div>
                </div>

                <div className="border-t border-dashed border-gray-200"></div>

                {/* Services */}
                <div>
                   <div className="flex items-center gap-2 mb-3">
                      <Scissors className="w-4 h-4 text-gray-400" />
                      <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Servizi Selezionati</span>
                   </div>
                   <div className="flex flex-wrap gap-2">
                      {selectedServiceIds.map(id => {
                          const s = services.find(srv => srv.id === id);
                          return s ? (
                              <span key={id} className="bg-purple-50 border border-purple-100 text-purple-700 px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-2">
                                  {s.name}
                                  {s.base_price > 0 && <span className="text-purple-400 text-xs border-l border-purple-200 pl-2">€{s.base_price}</span>}
                              </span>
                          ) : null;
                      })}
                   </div>
                </div>
            </div>

            {/* Footer Totals */}
            <div className="bg-gray-50 p-4 border-t border-gray-200 flex flex-col sm:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-2 text-gray-700 bg-white px-3 py-1.5 rounded-lg border border-gray-200 shadow-sm">
                    <Clock className="w-4 h-4 text-gray-400" />
                    <span className="text-sm font-medium">Durata: <span className="text-gray-900">{duration} min</span></span>
                </div>
                
                <div className="flex items-center gap-3">
                    <span className="text-sm text-gray-500">Totale stimato</span>
                    <span className="text-2xl font-bold text-gray-900">
                        € {services.filter(s => selectedServiceIds.includes(s.id)).reduce((acc, s) => acc + s.base_price, 0).toFixed(2)}
                    </span>
                </div>
            </div>
          </div>

          <div className="flex justify-between mt-8 items-center">
            <button 
              onClick={() => setStep(2)}
              className="text-gray-500 hover:text-gray-800 px-4 py-2 text-sm font-medium transition-colors hover:bg-gray-100 rounded-lg"
            >
              Indietro
            </button>
            
            <div className="flex gap-3">
                {bookingToEdit && (
                    <button
                        onClick={handleDelete}
                        className="bg-white border border-red-200 text-red-600 px-4 py-2 rounded-lg hover:bg-red-50 flex items-center gap-2 text-sm font-medium transition-colors"
                    >
                        <Trash2 className="w-4 h-4" /> Elimina
                    </button>
                )}
                <button 
                  onClick={handleSubmit}
                  disabled={loading}
                  className="bg-blue-600 text-white px-8 py-2.5 rounded-xl hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2 font-bold shadow-lg shadow-blue-200 transition-all transform active:scale-95"
                >
                  {loading ? 'Salvataggio...' : (bookingToEdit ? 'Aggiorna Prenotazione' : 'Conferma Prenotazione')}
                  {!loading && <Check className="w-5 h-5" />}
                </button>
            </div>
          </div>
        </div>
      )}

      {selectedClient && (
        <AnimalModal
          isOpen={isAnimalModalOpen}
          onClose={() => setIsAnimalModalOpen(false)}
          customerId={selectedClient.id}
          onSuccess={handleAnimalCreated}
        />
      )}
    </div>
  );
}