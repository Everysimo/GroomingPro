import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import ClientModal from '../components/ClientModal';
import AnimalModal from '../components/AnimalModal';
import { useNotifications } from '../context/NotificationContext';
import { 
  Search, 
  Plus, 
  Filter, 
  MoreVertical, 
  Phone, 
  MessageCircle, 
  Calendar,
  Dog,
  Cat,
  MoreHorizontal,
  Users
} from 'lucide-react';

interface Animal {
  id: number;
  name: string;
  type: string;
  breed?: string;
}

interface Customer {
  id: number;
  name: string;
  phone: string;
  email?: string;
  whatsapp_id?: string;
  status: string;
  notes?: string;
  last_visit?: string;
  animals: Animal[];
}

const Clients = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [petTypeFilter, setPetTypeFilter] = useState('All');
  const [sortBy, setSortBy] = useState('name-asc');
  
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isAnimalModalOpen, setIsAnimalModalOpen] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [selectedClientToEdit, setSelectedClientToEdit] = useState<Customer | null>(null);
  const [selectedAnimalToEdit, setSelectedAnimalToEdit] = useState<any | null>(null);

  const { socket, addNotification } = useNotifications();

  useEffect(() => {
    fetchCustomers();
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handleNewCustomer = (data: Customer) => {
        setCustomers(prev => {
            if (prev.some(c => c.id === data.id)) return prev;
            return [data, ...prev];
        });
        addNotification({ message: `Nuovo cliente creato: ${data.name}`, type: 'success' });
    };

    const handleCustomerUpdated = (data: Customer) => {
        setCustomers(prev => prev.map(c => c.id === data.id ? data : c));
    };

    const handleCustomerDeleted = (data: { id: number }) => {
        setCustomers(prev => prev.filter(c => c.id !== data.id));
        addNotification({ message: 'Cliente eliminato', type: 'info' });
    };

    socket.on('new_customer', handleNewCustomer);
    socket.on('customer_updated', handleCustomerUpdated);
    socket.on('customer_deleted', handleCustomerDeleted);

    return () => {
        socket.off('new_customer', handleNewCustomer);
        socket.off('customer_updated', handleCustomerUpdated);
        socket.off('customer_deleted', handleCustomerDeleted);
    };
  }, [socket, addNotification]);

  const fetchCustomers = async () => {
    try {
      const response = await api.get('/admin/customers');
      setCustomers(response.data);
    } catch (error) {
      console.error('Failed to fetch customers:', error);
      addNotification({ message: 'Errore caricamento clienti', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleClientSuccess = (newClient: Customer | null) => {
    // Se newClient è null, significa che è stato eliminato
    fetchCustomers(); // Ricarica tutto per sicurezza
    
    if (newClient) {
        // Reset filters to ensure the new client is visible
        setPetTypeFilter('All');
        setStatusFilter('All');
        setSearchTerm('');

        // Optional: Ask to add pet immediately if new client
        if (!selectedClientToEdit && window.confirm('Cliente creato! Vuoi aggiungere subito un animale per questo cliente?')) {
            setSelectedCustomerId(newClient.id);
            setIsAnimalModalOpen(true);
        }
    }
  };

  const handleAnimalSuccess = (newAnimal: any) => {
    // Refresh customers to get updated animal list
    fetchCustomers();
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'vip':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'active':
      case 'regular':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'new client':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'inactive':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'overdue':
        return 'bg-red-100 text-red-800 border-red-200';
      default:
        return 'bg-green-100 text-green-800 border-green-200';
    }
  };

  const filteredCustomers = customers.filter(customer => {
    const matchesSearch = 
      customer.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      customer.phone.includes(searchTerm) ||
      customer.animals.some(a => a.name.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesStatus = statusFilter === 'All' || customer.status === statusFilter;
    
    // Check if customer has at least one animal of the selected type
    const matchesPetType = petTypeFilter === 'All' || 
      customer.animals.some(a => a.type.toLowerCase() === petTypeFilter.toLowerCase());

    return matchesSearch && matchesStatus && matchesPetType;
  }).sort((a, b) => {
    if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
    if (sortBy === 'name-desc') return b.name.localeCompare(a.name);
    // Add more sort options if needed
    return 0;
  });

  return (
    <div className="p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Gestione Clienti</h1>
          <p className="text-gray-500 mt-1">Gestisci i tuoi clienti, i loro animali e i contatti.</p>
        </div>
        <button 
            onClick={() => setIsClientModalOpen(true)}
            className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm font-medium">
          <Plus className="h-5 w-5 mr-2" />
          Nuovo Cliente
        </button>
      </div>

      <ClientModal 
        isOpen={isClientModalOpen}
        onClose={() => {
            setIsClientModalOpen(false);
            setSelectedClientToEdit(null);
        }}
        onSuccess={handleClientSuccess}
        clientToEdit={selectedClientToEdit}
      />

      {(selectedCustomerId || selectedAnimalToEdit) && (
        <AnimalModal
            isOpen={isAnimalModalOpen}
            onClose={() => {
                setIsAnimalModalOpen(false);
                setSelectedCustomerId(null);
                setSelectedAnimalToEdit(null);
            }}
            customerId={selectedCustomerId || selectedAnimalToEdit?.customer_id}
            onSuccess={handleAnimalSuccess}
            animalToEdit={selectedAnimalToEdit}
        />
      )}

      {/* Filters & Search */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 mb-8">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Cerca per nome, telefono o animale..."
              className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          
          <div className="flex gap-4 overflow-x-auto pb-2 md:pb-0">
            <select 
              className="px-4 py-2 border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm text-gray-700"
              value={petTypeFilter}
              onChange={(e) => setPetTypeFilter(e.target.value)}
            >
              <option value="All">Tutti i Tipi</option>
              <option value="Cane">Cani</option>
              <option value="Gatto">Gatti</option>
            </select>

            <select 
              className="px-4 py-2 border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm text-gray-700"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">Stato: Tutti</option>
              <option value="Active">Stato: Attivo</option>
              <option value="VIP">Stato: VIP</option>
              <option value="New Client">Stato: Nuovo Cliente</option>
              <option value="Inactive">Stato: Inattivo</option>
            </select>

            <select 
              className="px-4 py-2 border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm text-gray-700"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="name-asc">Ordina: Nome A-Z</option>
              <option value="name-desc">Ordina: Nome Z-A</option>
            </select>
          </div>
        </div>
      </div>

      {/* Client Grid */}
      {loading ? (
        <div className="text-center py-12">Caricamento clienti...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredCustomers.map((client) => (
            <div key={client.id} className="bg-white rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow p-5 flex flex-col h-full">
              {/* Card Header */}
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center overflow-hidden border border-gray-200">
                    {/* Placeholder Avatar */}
                    <span className="text-gray-500 font-semibold text-lg">
                      {client.name.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900 truncate max-w-[120px]" title={client.name}>
                      {client.name}
                    </h3>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${getStatusColor(client.status)}`}>
                      {client.status}
                    </span>
                  </div>
                </div>
                <button 
                    onClick={() => {
                        setSelectedClientToEdit(client);
                        setIsClientModalOpen(true);
                    }}
                    className="text-gray-400 hover:text-gray-600 p-1 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <MoreVertical className="h-5 w-5" />
                </button>
              </div>

              {/* Pets Section */}
              <div className="bg-gray-50 rounded-lg p-3 mb-4 flex-grow">
                <div className="flex justify-between items-center mb-2">
                    <p className="text-xs font-semibold text-gray-500 uppercase">Animali</p>
                    <button 
                        onClick={() => {
                            setSelectedCustomerId(client.id);
                            setIsAnimalModalOpen(true);
                        }}
                        className="text-blue-600 hover:text-blue-800 text-xs font-medium flex items-center"
                    >
                        <Plus className="h-3 w-3 mr-1" /> Aggiungi
                    </button>
                </div>
                <div className="space-y-2">
                  {client.animals.length > 0 ? (
                    client.animals.map((pet) => (
                      <div 
                        key={pet.id} 
                        onClick={() => {
                            setSelectedAnimalToEdit(pet);
                            setIsAnimalModalOpen(true);
                        }}
                        className="flex items-center gap-2 bg-white p-2 rounded border border-gray-100 shadow-sm cursor-pointer hover:border-blue-300 transition-colors"
                      >
                        {pet.type.toLowerCase() === 'cat' ? (
                          <Cat className="h-4 w-4 text-orange-500" />
                        ) : (
                          <Dog className="h-4 w-4 text-blue-500" />
                        )}
                        <span className="text-sm font-medium text-gray-700">{pet.name}</span>
                      </div>
                    ))
                  ) : (
                    <span className="text-sm text-gray-400 italic">Nessun animale</span>
                  )}
                </div>
              </div>

              {/* Contact Info */}
              <div className="space-y-3 mb-4">
                <div className="flex items-center text-sm text-gray-600">
                  <Phone className="h-4 w-4 mr-2 text-gray-400" />
                  {client.phone}
                </div>
                {client.whatsapp_id && (
                  <div className="flex items-center text-sm text-green-600 cursor-pointer hover:text-green-700">
                    <MessageCircle className="h-4 w-4 mr-2" />
                    WhatsApp
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="pt-4 border-t border-gray-100 mt-auto flex items-center justify-between text-xs text-gray-500">
                <span className="flex items-center">
                  Ultima visita
                </span>
                <span className="font-medium text-gray-900">
                  {client.last_visit ? new Date(client.last_visit).toLocaleDateString() : 'Mai'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
      
      {!loading && filteredCustomers.length === 0 && (
        <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-300">
          <Users className="h-12 w-12 mx-auto text-gray-300 mb-3" />
          <h3 className="text-lg font-medium text-gray-900">Nessun cliente trovato</h3>
          <p className="text-gray-500">Prova a modificare i filtri o i termini di ricerca.</p>
        </div>
      )}
    </div>
  );
};

export default Clients;
