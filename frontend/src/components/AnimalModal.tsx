import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { X, Upload } from 'lucide-react';

interface AnimalModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerId: number;
  onSuccess: (animal: any) => void;
  animalToEdit?: any;
}

const AnimalModal: React.FC<AnimalModalProps> = ({ isOpen, onClose, customerId, onSuccess, animalToEdit }) => {
  const [loading, setLoading] = useState(false);
  const [settings, setSettings] = useState<{
    types: any[],
    sizes: any[],
    coats: any[]
  }>({ types: [], sizes: [], coats: [] });
  
  const [formData, setFormData] = useState({
    name: '',
    animal_type_id: '',
    breed_id: '',
    size_id: '',
    coat_type_id: '',
    birth_date: '',
    notes: '',
    is_active: true
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchSettings();
      if (animalToEdit) {
        setFormData({
            name: animalToEdit.name || '',
            animal_type_id: settings.types.find(t => t.name === animalToEdit.type)?.id || '',
            breed_id: '', // Difficile mappare senza ID esplicito dal backend, per ora reset
            size_id: settings.sizes.find(s => s.name === animalToEdit.size)?.id || '',
            coat_type_id: settings.coats.find(c => c.name === animalToEdit.coat_type)?.id || '',
            birth_date: animalToEdit.birth_date || '',
            notes: animalToEdit.notes || '',
            is_active: animalToEdit.is_active !== false
        });
        setPhotoPreview(animalToEdit.photo_url || null);
      } else {
        // Reset form
        setFormData({
            name: '',
            animal_type_id: '',
            breed_id: '',
            size_id: '',
            coat_type_id: '',
            birth_date: '',
            notes: '',
            is_active: true
        });
        setPhotoPreview(null);
        setPhoto(null);
      }
    }
  }, [isOpen, animalToEdit]); // Dipendenza settings rimossa per evitare loop, ma attenzione al caricamento asincrono

  // Effect per popolare i dati quando settings e animalToEdit sono entrambi pronti
  useEffect(() => {
    if (isOpen && animalToEdit && settings.types.length > 0) {
        // Cerca gli ID basandosi sui nomi restituiti dal backend (che restituisce i nomi nelle stringhe per ora)
        // Nota: Idealmente il backend dovrebbe restituire anche gli ID originali nel to_dict dell'animale
        const typeObj = settings.types.find(t => t.name === animalToEdit.type);
        const sizeObj = settings.sizes.find(s => s.name === animalToEdit.size);
        const coatObj = settings.coats.find(c => c.name === animalToEdit.coat_type);
        
        // Per la razza è più complesso perché dipende dal tipo. 
        // Se il backend restituisse breed_id sarebbe meglio.
        // Assumiamo che breed name sia unico per ora o cerchiamo nel tipo corrente
        let breedId = '';
        if (typeObj && animalToEdit.breed) {
            const breedObj = typeObj.breeds?.find((b: any) => b.name === animalToEdit.breed);
            if (breedObj) breedId = breedObj.id;
        }

        setFormData({
            name: animalToEdit.name || '',
            animal_type_id: typeObj?.id || '',
            breed_id: breedId,
            size_id: sizeObj?.id || '',
            coat_type_id: coatObj?.id || '',
            birth_date: animalToEdit.birth_date || '',
            notes: animalToEdit.notes || '',
            is_active: animalToEdit.is_active !== false
        });
        setPhotoPreview(animalToEdit.photo_url || null);
    }
  }, [settings, animalToEdit, isOpen]);

  const fetchSettings = async () => {
    try {
      const response = await api.get('/admin/settings/animals');
      setSettings(response.data);
    } catch (error) {
      console.error('Errore nel caricamento impostazioni:', error);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  
  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setPhoto(file);
      setPhotoPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    const data = new FormData();
    data.append('name', formData.name);
    data.append('animal_type_id', formData.animal_type_id);
    if (formData.breed_id) data.append('breed_id', formData.breed_id);
    data.append('size_id', formData.size_id);
    data.append('coat_type_id', formData.coat_type_id);
    if (formData.birth_date) data.append('birth_date', formData.birth_date);
    data.append('notes', formData.notes);
    data.append('is_active', String(formData.is_active));
    if (photo) {
      data.append('photo', photo);
    }

    try {
      // Non impostare manualmente Content-Type per FormData, Axios/Browser lo faranno correttamente con il boundary
      let response;
      if (animalToEdit) {
          response = await api.put(`/admin/animals/${animalToEdit.id}`, data);
      } else {
          response = await api.post(`/admin/customers/${customerId}/animals`, data);
      }
      onSuccess(response.data);
      onClose();
    } catch (error: any) {
      console.error('Errore salvataggio animale:', error);
      const msg = error.response?.data?.error || 'Impossibile salvare l\'animale';
      alert(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
      if (!animalToEdit || !window.confirm('Sei sicuro di voler eliminare questo animale?')) return;
      setLoading(true);
      try {
          await api.delete(`/admin/animals/${animalToEdit.id}`);
          onSuccess(null); // Passa null o id eliminato per refresh
          onClose();
      } catch (error) {
          console.error('Errore eliminazione:', error);
          alert('Errore durante l\'eliminazione');
      } finally {
          setLoading(false);
      }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center p-6 border-b border-gray-100">
          <h2 className="text-xl font-bold text-gray-900">
            {animalToEdit ? 'Modifica Animale' : 'Aggiungi Nuovo Animale'}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={24} />
          </button>
        </div>
        
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {/* Photo Upload */}
            <div className="flex justify-center mb-4">
                <div className="relative h-24 w-24 rounded-full bg-gray-100 border-2 border-dashed border-gray-300 flex items-center justify-center overflow-hidden">
                    {photoPreview ? (
                        <img src={photoPreview} alt="Anteprima" className="h-full w-full object-cover" />
                    ) : (
                        <Upload className="text-gray-400" />
                    )}
                    <input 
                        type="file" 
                        accept="image/png, image/jpeg, image/jpg, image/gif"
                        onChange={handlePhotoChange}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                </div>
            </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nome *</label>
            <input
              type="text"
              name="name"
              required
              value={formData.name}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Fido"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tipo *</label>
                <select
                name="animal_type_id"
                required
                value={formData.animal_type_id}
                onChange={(e) => {
                    setFormData(prev => ({ ...prev, animal_type_id: e.target.value, breed_id: '' }));
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                <option value="">Seleziona Tipo</option>
                {settings.types.map((t: any) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                ))}
                </select>
            </div>
             <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Razza</label>
                <select
                name="breed_id"
                value={formData.breed_id}
                onChange={handleChange}
                disabled={!formData.animal_type_id}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                >
                <option value="">Seleziona Razza (Opzionale)</option>
                {formData.animal_type_id && settings.types.find((t: any) => t.id === Number(formData.animal_type_id))?.breeds?.map((b: any) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                ))}
                </select>
            </div>
          </div>

           <div className="grid grid-cols-2 gap-4">
             <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Taglia *</label>
                <select
                name="size_id"
                required
                value={formData.size_id}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                <option value="">Seleziona Taglia</option>
                {settings.sizes.map((s: any) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                ))}
                </select>
            </div>
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tipo Pelo *</label>
                <select
                name="coat_type_id"
                required
                value={formData.coat_type_id}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                <option value="">Seleziona Pelo</option>
                {settings.coats.map((c: any) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                ))}
                </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
             <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Data di Nascita</label>
                <input
                    type="date"
                    name="birth_date"
                    value={formData.birth_date}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Note</label>
            <textarea
              name="notes"
              value={formData.notes}
              onChange={handleChange}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Allergie, comportamento, ecc."
            />
          </div>

          <div className="pt-4 flex justify-between gap-3">
            {animalToEdit ? (
                <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-2 text-red-600 bg-red-50 rounded-lg hover:bg-red-100 border border-red-200"
                >
                Elimina
                </button>
            ) : (
                <div></div> // Spacer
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
                {loading ? 'Salvataggio...' : (animalToEdit ? 'Salva Modifiche' : 'Aggiungi Animale')}
                </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AnimalModal;
