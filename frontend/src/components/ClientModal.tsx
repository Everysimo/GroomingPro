import React, { useState } from 'react';
import api from '../api/axios';
import { X } from 'lucide-react';

interface ClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (client: any) => void;
  clientToEdit?: any;
}

const ClientModal: React.FC<ClientModalProps> = ({ isOpen, onClose, onSuccess, clientToEdit }) => {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    whatsapp_id: '',
    preferred_channel: '',
    status: 'Active',
    notes: ''
  });

  // Effect per popolare i dati in caso di edit
  React.useEffect(() => {
    if (isOpen) {
      if (clientToEdit) {
        setFormData({
          name: clientToEdit.name || '',
          phone: clientToEdit.phone || '',
          email: clientToEdit.email || '',
          whatsapp_id: clientToEdit.whatsapp_id || '',
          preferred_channel: clientToEdit.preferred_channel || '',
          status: clientToEdit.status || 'Active',
          notes: clientToEdit.notes || ''
        });
      } else {
        // Reset
        setFormData({
          name: '',
          phone: '',
          email: '',
          whatsapp_id: '',
          preferred_channel: '',
          status: 'Active',
          notes: ''
        });
      }
    }
  }, [isOpen, clientToEdit]);

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      let response;
      if (clientToEdit) {
        response = await api.put(`/admin/customers/${clientToEdit.id}`, formData);
      } else {
        response = await api.post('/admin/customers', formData);
      }
      onSuccess(response.data);
      onClose();
    } catch (error) {
      console.error('Errore salvataggio cliente:', error);
      alert('Impossibile salvare il cliente');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!clientToEdit || !window.confirm('Sei sicuro di voler eliminare questo cliente? (Verrà solo nascosto)')) return;
    setLoading(true);
    try {
      await api.delete(`/admin/customers/${clientToEdit.id}`);
      onSuccess(null); // Passa null per indicare cancellazione/refresh
      onClose();
    } catch (error) {
      console.error('Errore eliminazione cliente:', error);
      alert('Impossibile eliminare il cliente');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden">
        <div className="flex justify-between items-center p-6 border-b border-gray-100">
          <h2 className="text-xl font-bold text-gray-900">
            {clientToEdit ? 'Modifica Cliente' : 'Aggiungi Nuovo Cliente'}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={24} />
          </button>
        </div>
        
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nome *</label>
            <input
              type="text"
              name="name"
              required
              value={formData.name}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Mario Rossi"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Telefono *</label>
            <input
              type="text"
              name="phone"
              required
              value={formData.phone}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="+39 333 123 4567"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="mario@email.com"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">WhatsApp ID</label>
              <input
                type="text"
                name="whatsapp_id"
                value={formData.whatsapp_id}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Opzionale"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Stato</label>
            <select
              name="status"
              value={formData.status}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="Active">Attivo</option>
              <option value="VIP">VIP</option>
              <option value="New Client">Nuovo Cliente</option>
              <option value="Inactive">Inattivo</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Canale Preferito</label>
            <select
              name="preferred_channel"
              value={formData.preferred_channel}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Nessuna preferenza (Usa default)</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="telegram">Telegram</option>
              <option value="sms">SMS</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Note</label>
            <textarea
              name="notes"
              value={formData.notes}
              onChange={handleChange}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Note specifiche sul cliente..."
            />
          </div>

          <div className="pt-4 flex justify-between gap-3">
             {clientToEdit ? (
                <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-2 text-red-600 bg-red-50 rounded-lg hover:bg-red-100 border border-red-200"
                >
                Elimina
                </button>
            ) : (
                <div></div>
            )}
            <div className="flex gap-3">
                <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                >
                Annulla
                </button>
                <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                {loading ? 'Salvataggio...' : (clientToEdit ? 'Salva Modifiche' : 'Crea Cliente')}
                </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ClientModal;
