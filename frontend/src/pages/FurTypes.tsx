import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { Plus, Trash, Edit, Save, X } from 'lucide-react';

interface CoatType {
  id?: number;
  name: string;
  description: string;
  time_multiplier: number;
  estimated_price: number;
  estimated_cost: number;
}

const FurTypes = () => {
  const [coats, setCoats] = useState<CoatType[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<CoatType | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [newCoat, setNewCoat] = useState<CoatType>({
    name: '',
    description: '',
    time_multiplier: 1.0,
    estimated_price: 0.0,
    estimated_cost: 0.0
  });

  useEffect(() => {
    fetchCoats();
  }, []);

  const fetchCoats = async () => {
    try {
      const response = await api.get('/admin/settings/animals');
      setCoats(response.data.coats);
    } catch (error) {
      console.error('Error fetching coats:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Sei sicuro di voler eliminare questo tipo di pelo?')) return;
    try {
      await api.delete(`/admin/settings/coat-types/${id}`);
      setCoats(coats.filter(c => c.id !== id));
    } catch (error) {
      console.error('Error deleting coat type:', error);
      alert('Impossibile eliminare il tipo di pelo');
    }
  };

  const startEdit = (coat: CoatType) => {
    setEditingId(coat.id!);
    setEditForm({ ...coat });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditForm(null);
  };

  const saveEdit = async () => {
    if (!editForm) return;
    try {
      const response = await api.put(`/admin/settings/coat-types/${editForm.id}`, editForm);
      setCoats(coats.map(c => c.id === editForm.id ? response.data : c));
      setEditingId(null);
      setEditForm(null);
    } catch (error) {
      console.error('Error updating coat type:', error);
      alert('Impossibile aggiornare il tipo di pelo');
    }
  };

  const createCoat = async () => {
    try {
      const response = await api.post('/admin/settings/coat-types', newCoat);
      setCoats([...coats, response.data]);
      setIsCreating(false);
      setNewCoat({
        name: '',
        description: '',
        time_multiplier: 1.0,
        estimated_price: 0.0,
        estimated_cost: 0.0
      });
    } catch (error) {
      console.error('Error creating coat type:', error);
      alert('Impossibile creare il tipo di pelo');
    }
  };

  if (loading) return <div className="p-8">Caricamento...</div>;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Gestione Tipi Pelo</h1>
        <button 
          onClick={() => setIsCreating(true)}
          className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <Plus className="h-5 w-5 mr-2" /> Aggiungi Tipo Pelo
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nome</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Descrizione</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Molt. Tempo</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Prezzo Stimato (€)</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Costo Stimato (€)</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Azioni</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {isCreating && (
              <tr className="bg-blue-50">
                <td className="px-6 py-4"><input className="border p-1 w-full" value={newCoat.name} onChange={e => setNewCoat({...newCoat, name: e.target.value})} placeholder="Nome" /></td>
                <td className="px-6 py-4"><input className="border p-1 w-full" value={newCoat.description} onChange={e => setNewCoat({...newCoat, description: e.target.value})} placeholder="Descrizione" /></td>
                <td className="px-6 py-4"><input className="border p-1 w-20" type="number" step="0.1" value={newCoat.time_multiplier} onChange={e => setNewCoat({...newCoat, time_multiplier: parseFloat(e.target.value)})} /></td>
                <td className="px-6 py-4"><input className="border p-1 w-24" type="number" step="0.5" value={newCoat.estimated_price} onChange={e => setNewCoat({...newCoat, estimated_price: parseFloat(e.target.value)})} /></td>
                <td className="px-6 py-4"><input className="border p-1 w-24" type="number" step="0.5" value={newCoat.estimated_cost} onChange={e => setNewCoat({...newCoat, estimated_cost: parseFloat(e.target.value)})} /></td>
                <td className="px-6 py-4 text-right">
                  <button onClick={createCoat} className="text-blue-600 hover:text-blue-900 mr-2"><Save className="h-5 w-5" /></button>
                  <button onClick={() => setIsCreating(false)} className="text-red-600 hover:text-red-900"><X className="h-5 w-5" /></button>
                </td>
              </tr>
            )}
            {coats.map((coat) => (
              <tr key={coat.id}>
                {editingId === coat.id ? (
                    <>
                        <td className="px-6 py-4"><input className="border p-1 w-full" value={editForm!.name} onChange={e => setEditForm({...editForm!, name: e.target.value})} /></td>
                        <td className="px-6 py-4"><input className="border p-1 w-full" value={editForm!.description} onChange={e => setEditForm({...editForm!, description: e.target.value})} /></td>
                        <td className="px-6 py-4"><input className="border p-1 w-20" type="number" step="0.1" value={editForm!.time_multiplier} onChange={e => setEditForm({...editForm!, time_multiplier: parseFloat(e.target.value)})} /></td>
                        <td className="px-6 py-4"><input className="border p-1 w-24" type="number" step="0.5" value={editForm!.estimated_price} onChange={e => setEditForm({...editForm!, estimated_price: parseFloat(e.target.value)})} /></td>
                        <td className="px-6 py-4"><input className="border p-1 w-24" type="number" step="0.5" value={editForm!.estimated_cost} onChange={e => setEditForm({...editForm!, estimated_cost: parseFloat(e.target.value)})} /></td>
                        <td className="px-6 py-4 text-right">
                        <button onClick={saveEdit} className="text-blue-600 hover:text-blue-900 mr-2"><Save className="h-5 w-5" /></button>
                        <button onClick={cancelEdit} className="text-gray-600 hover:text-gray-900"><X className="h-5 w-5" /></button>
                        </td>
                    </>
                ) : (
                    <>
                        <td className="px-6 py-4 text-sm font-medium text-gray-900">{coat.name}</td>
                        <td className="px-6 py-4 text-sm text-gray-500 truncate max-w-xs">{coat.description}</td>
                        <td className="px-6 py-4 text-sm text-gray-500">x{coat.time_multiplier}</td>
                        <td className="px-6 py-4 text-sm text-gray-500">€{coat.estimated_price}</td>
                        <td className="px-6 py-4 text-sm text-gray-500">€{coat.estimated_cost}</td>
                        <td className="px-6 py-4 text-right text-sm font-medium">
                        <button onClick={() => startEdit(coat)} className="p-1 text-blue-600 hover:bg-blue-50 rounded mr-2" aria-label="Modifica tipo pelo"><Edit className="h-4 w-4" /></button>
                        <button onClick={() => handleDelete(coat.id!)} className="p-1 text-red-600 hover:bg-red-50 rounded" aria-label="Elimina tipo pelo"><Trash className="h-4 w-4" /></button>
                        </td>
                    </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default FurTypes;
