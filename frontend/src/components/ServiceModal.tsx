import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { X } from 'lucide-react';
import ColorPicker from './ColorPicker';
import { useServiceStore } from '../store/serviceStore';

interface ServiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (service: any) => void;
  serviceToEdit?: any;
}

const ServiceModal: React.FC<ServiceModalProps> = ({ isOpen, onClose, onSuccess, serviceToEdit }) => {
  const { fetchServices } = useServiceStore();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    base_duration_minutes: 30,
    base_price: 0.0,
    color: '#3B82F6',
    is_active: true
  });

  useEffect(() => {
    if (isOpen) {
      if (serviceToEdit) {
        setFormData({
          name: serviceToEdit.name || '',
          description: serviceToEdit.description || '',
          base_duration_minutes: serviceToEdit.base_duration_minutes || 30,
          base_price: serviceToEdit.base_price || 0.0,
          color: serviceToEdit.color || '#3B82F6',
          is_active: serviceToEdit.is_active !== undefined ? serviceToEdit.is_active : true
        });
      } else {
        setFormData({
          name: '',
          description: '',
          base_duration_minutes: 30,
          base_price: 0.0,
          color: '#3B82F6',
          is_active: true
        });
      }
    }
  }, [isOpen, serviceToEdit]);

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
        const checked = (e.target as HTMLInputElement).checked;
        setFormData(prev => ({ ...prev, [name]: checked }));
    } else {
        setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      let response;
      const payload = {
          ...formData,
          base_duration_minutes: Number(formData.base_duration_minutes),
          base_price: Number(formData.base_price)
      };

      if (serviceToEdit) {
        response = await api.put(`/services/${serviceToEdit.id}`, payload);
      } else {
        response = await api.post('/services', payload);
      }
      onSuccess(response.data);
      fetchServices(true); // Force refresh services in store
      onClose();
    } catch (error: any) {
      console.error('Error saving service:', error);
      alert(error.response?.data?.error || 'Errore nel salvataggio del servizio');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden">
        <div className="flex justify-between items-center p-6 border-b border-gray-100">
          <h2 className="text-xl font-bold text-gray-900">
            {serviceToEdit ? 'Modifica Servizio' : 'Aggiungi Servizio'}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nome Servizio</label>
            <input
              type="text"
              name="name"
              required
              value={formData.name}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Descrizione</label>
            <textarea
              name="description"
              rows={3}
              value={formData.description}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Durata (min)</label>
              <input
                type="number"
                name="base_duration_minutes"
                required
                min="0"
                value={formData.base_duration_minutes}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Prezzo Base (€)</label>
              <input
                type="number"
                name="base_price"
                required
                min="0"
                step="0.01"
                value={formData.base_price}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
            </div>
          </div>
          
          <div>
             <ColorPicker 
               value={formData.color}
               onChange={(color) => setFormData(prev => ({ ...prev, color }))}
             />
          </div>

          <div className="flex items-center">
            <input
              type="checkbox"
              id="is_active"
              name="is_active"
              checked={formData.is_active}
              onChange={handleChange}
              className="h-4 w-4 text-purple-600 focus:ring-purple-500 border-gray-300 rounded"
            />
            <label htmlFor="is_active" className="ml-2 block text-sm text-gray-900">
              Servizio Attivo
            </label>
          </div>

          <div className="pt-4 flex justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 rounded-lg disabled:opacity-50"
            >
              {loading ? 'Salvataggio...' : 'Salva'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ServiceModal;
