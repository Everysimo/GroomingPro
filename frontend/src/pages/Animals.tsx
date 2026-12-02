import React, { Fragment, useEffect, useRef, useState } from 'react';
import api from '../api/axios';
import { Plus, Trash, Edit, Save, X, PawPrint } from 'lucide-react';
import { Dialog, Transition } from '@headlessui/react';

interface AnimalType {
  id?: number;
  name: string;
  description: string;
  icon: string;
}

const Animals = () => {
  const [types, setTypes] = useState<AnimalType[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<AnimalType | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [newType, setNewType] = useState<AnimalType>({
    name: '',
    description: '',
    icon: ''
  });
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string>('');
  useEffect(() => {
    if (isCreating) {
      const prevHtml = document.documentElement.style.overflow;
      const prevBody = document.body.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      return () => {
        document.documentElement.style.overflow = prevHtml;
        document.body.style.overflow = prevBody;
      };
    }
  }, [isCreating]);

  useEffect(() => {
    fetchTypes();
  }, []);

  const fetchTypes = async () => {
    try {
      const response = await api.get('/admin/settings/animals');
      setTypes(response.data.types);
    } catch (error) {
      console.error('Errore durante il caricamento dei tipi animali:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Sei sicuro di voler eliminare questo tipo animale?')) return;
    try {
      await api.delete(`/admin/settings/animal-types/${id}`);
      setTypes(types.filter(t => t.id !== id));
    } catch (error) {
      console.error('Errore durante l’eliminazione del tipo animale:', error);
      alert('Eliminazione del tipo animale non riuscita');
    }
  };

  const startEdit = (type: AnimalType) => {
    setEditingId(type.id!);
    setEditForm({ ...type });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditForm(null);
  };

  const saveEdit = async () => {
    if (!editForm) return;
    try {
      const response = await api.put(`/admin/settings/animal-types/${editForm.id}`, editForm);
      setTypes(types.map(t => t.id === editForm.id ? response.data : t));
      setEditingId(null);
      setEditForm(null);
    } catch (error) {
      console.error('Errore durante l’aggiornamento del tipo animale:', error);
      alert('Aggiornamento del tipo animale non riuscito');
    }
  };

  const createType = async () => {
    try {
      setIsSaving(true);
      const payload = { name: newType.name, description: newType.description };
      const response = await api.post('/admin/settings/animal-types', payload);
      setTypes([response.data, ...types]);
      setIsCreating(false);
      setNewType({
        name: '',
        description: '',
        icon: ''
      });
      setSuccessMessage('Tipo animale aggiunto con successo');
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (error) {
      console.error('Errore durante la creazione del tipo animale:', error);
      alert('Creazione del tipo animale non riuscita');
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) return <div className="p-8">Caricamento...</div>;

  return (
    <div className="p-8">
      {successMessage && (
        <div className="mb-4 p-3 rounded-lg bg-green-50 text-green-800 border border-green-200">
          {successMessage}
        </div>
      )}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Tipi Animali</h1>
        <button
          onClick={() => setIsCreating(true)}
          className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
        >
          <Plus size={20} />
          Aggiungi nuovo tipo animale
        </button>
      </div>

      {/* Modal Overlay for Creation */}
      <Transition show={isCreating} as={Fragment}>
        <Dialog
          as="div"
          className="relative z-[100]"
          onClose={() => setIsCreating(false)}
          initialFocus={nameInputRef}
        >
          {/* Accessibility live region */}
          {isCreating && (
            <div className="sr-only" role="status" aria-live="assertive">
              Aperta modale inserimento tipo animale
            </div>
          )}
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-200"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-150"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-black bg-opacity-50" aria-hidden="true" />
          </Transition.Child>

          <div className="fixed inset-0 flex items-center justify-center p-4">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-200"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-150"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-xl mx-auto bg-white rounded-xl shadow-xl border border-gray-100">
                <div className="flex justify-between items-center p-4 border-b border-gray-100">
                  <Dialog.Title className="text-lg font-semibold text-gray-800">
                    Nuovo Tipo Animale
                  </Dialog.Title>
                  <button
                    onClick={() => setIsCreating(false)}
                    className="p-1 rounded-full text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                    aria-label="Chiudi modale"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="p-4">
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Nome tipo animale
                      </label>
                      <input
                        ref={nameInputRef}
                        type="text"
                        required
                        maxLength={50}
                        value={newType.name}
                        onChange={(e) => setNewType({ ...newType, name: e.target.value })}
                        className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                        placeholder="es. Cane"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Descrizione (opzionale)
                      </label>
                      <textarea
                        maxLength={255}
                        value={newType.description}
                        onChange={(e) => setNewType({ ...newType, description: e.target.value })}
                        className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                        rows={3}
                        placeholder="Breve descrizione (max 255 caratteri)"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-4 border-t border-gray-100 flex justify-end gap-2">
                  <button
                    onClick={() => setIsCreating(false)}
                    className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    Annulla
                  </button>
                  <button
                    onClick={createType}
                    disabled={!newType.name || isSaving}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50"
                  >
                    <Save size={18} />
                    Salva
                  </button>
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </Dialog>
      </Transition>

      {/* List */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-50 text-gray-600 font-medium border-b">
            <tr>
              <th className="p-4">Nome</th>
              <th className="p-4">Descrizione</th>
              <th className="p-4">Icona</th>
              <th className="p-4 text-right">Azioni</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {types.map((type) => (
              <tr key={type.id} className="hover:bg-gray-50">
                {editingId === type.id ? (
                  <>
                    <td className="p-4">
                      <input
                        type="text"
                        value={editForm?.name}
                        onChange={(e) => setEditForm(editForm ? { ...editForm, name: e.target.value } : null)}
                        className="w-full p-1 border rounded"
                      />
                    </td>
                    <td className="p-4">
                      <input
                        type="text"
                        value={editForm?.description}
                        onChange={(e) => setEditForm(editForm ? { ...editForm, description: e.target.value } : null)}
                        className="w-full p-1 border rounded"
                      />
                    </td>
                    <td className="p-4">
                      <input
                        type="text"
                        value={editForm?.icon}
                        onChange={(e) => setEditForm(editForm ? { ...editForm, icon: e.target.value } : null)}
                        className="w-full p-1 border rounded"
                      />
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={saveEdit} className="p-1 text-green-600 hover:bg-green-50 rounded">
                          <Save size={18} />
                        </button>
                        <button onClick={cancelEdit} className="p-1 text-gray-400 hover:bg-gray-50 rounded">
                          <X size={18} />
                        </button>
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="p-4 font-medium text-gray-900 flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center text-purple-600">
                        <PawPrint size={16} />
                      </div>
                      {type.name}
                    </td>
                    <td className="p-4 text-gray-600">{type.description}</td>
                    <td className="p-4 text-gray-400 font-mono text-sm">{type.icon}</td>
                    <td className="p-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => startEdit(type)} className="p-1 text-blue-600 hover:bg-blue-50 rounded">
                          <Edit size={18} />
                        </button>
                        <button onClick={() => handleDelete(type.id!)} className="p-1 text-red-600 hover:bg-red-50 rounded">
                          <Trash size={18} />
                        </button>
                      </div>
                    </td>
                  </>
                )}
              </tr>
            ))}
            {types.length === 0 && (
              <tr>
                <td colSpan={4} className="p-8 text-center text-gray-400">
                  Nessun tipo animale trovato. Aggiungine uno per iniziare.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Animals;
