import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { Plus, Trash, Edit, Save, X } from 'lucide-react';

interface Size {
  id?: number;
  name: string;
  min_weight_kg: number;
  max_weight_kg: number;
  price_multiplier: number;
  estimated_price: number;
  estimated_cost: number;
}

const Sizes = () => {
  const [sizes, setSizes] = useState<Size[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<Size | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [newSize, setNewSize] = useState<Size>({
    name: '',
    min_weight_kg: 0,
    max_weight_kg: 0,
    price_multiplier: 1.0,
    estimated_price: 0.0,
    estimated_cost: 0.0
  });

  useEffect(() => {
    fetchSizes();
  }, []);

  const fetchSizes = async () => {
    try {
      const response = await api.get('/admin/settings/animals');
      setSizes(response.data.sizes);
    } catch (error) {
      console.error('Error fetching sizes:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Sei sicuro di voler eliminare questa taglia?')) return;
    try {
      await api.delete(`/admin/settings/sizes/${id}`);
      setSizes(sizes.filter(s => s.id !== id));
    } catch (error) {
      console.error('Error deleting size:', error);
      alert('Impossibile eliminare la taglia');
    }
  };

  const startEdit = (size: Size) => {
    setEditingId(size.id!);
    setEditForm({ ...size });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditForm(null);
  };

  const saveEdit = async () => {
    if (!editForm) return;
    try {
      const response = await api.put(`/admin/settings/sizes/${editForm.id}`, editForm);
      setSizes(sizes.map(s => s.id === editForm.id ? response.data : s));
      setEditingId(null);
      setEditForm(null);
    } catch (error) {
      console.error('Error updating size:', error);
      alert('Impossibile aggiornare la taglia');
    }
  };

  const createSize = async () => {
    try {
      const response = await api.post('/admin/settings/sizes', newSize);
      setSizes([...sizes, response.data]);
      setIsCreating(false);
      setNewSize({
        name: '',
        min_weight_kg: 0,
        max_weight_kg: 0,
        price_multiplier: 1.0,
        estimated_price: 0.0,
        estimated_cost: 0.0
      });
    } catch (error) {
      console.error('Error creating size:', error);
      alert('Impossibile creare la taglia');
    }
  };

  if (loading) return <div className="p-8">Caricamento...</div>;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Gestione Taglie</h1>
        <button 
          onClick={() => setIsCreating(true)}
          className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <Plus className="h-5 w-5 mr-2" /> Aggiungi Taglia
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nome</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fascia Peso (kg)</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Molt. Prezzo</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Prezzo Stimato (€)</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Costo Stimato (€)</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Azioni</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {isCreating && (
              <tr className="bg-blue-50">
                <td className="px-6 py-4"><input className="border p-1 w-full" value={newSize.name} onChange={e => setNewSize({...newSize, name: e.target.value})} placeholder="Nome" /></td>
                <td className="px-6 py-4 flex gap-2">
                    <input className="border p-1 w-20" type="number" value={newSize.min_weight_kg} onChange={e => setNewSize({...newSize, min_weight_kg: parseFloat(e.target.value)})} placeholder="Min" />
                    -
                    <input className="border p-1 w-20" type="number" value={newSize.max_weight_kg} onChange={e => setNewSize({...newSize, max_weight_kg: parseFloat(e.target.value)})} placeholder="Max" />
                </td>
                <td className="px-6 py-4"><input className="border p-1 w-20" type="number" step="0.1" value={newSize.price_multiplier} onChange={e => setNewSize({...newSize, price_multiplier: parseFloat(e.target.value)})} /></td>
                <td className="px-6 py-4"><input className="border p-1 w-24" type="number" step="0.5" value={newSize.estimated_price} onChange={e => setNewSize({...newSize, estimated_price: parseFloat(e.target.value)})} /></td>
                <td className="px-6 py-4"><input className="border p-1 w-24" type="number" step="0.5" value={newSize.estimated_cost} onChange={e => setNewSize({...newSize, estimated_cost: parseFloat(e.target.value)})} /></td>
                <td className="px-6 py-4 text-right">
                  <button onClick={createSize} className="text-blue-600 hover:text-blue-900 mr-2"><Save className="h-5 w-5" /></button>
                  <button onClick={() => setIsCreating(false)} className="text-red-600 hover:text-red-900"><X className="h-5 w-5" /></button>
                </td>
              </tr>
            )}
            {sizes.map((size) => (
              <tr key={size.id}>
                {editingId === size.id ? (
                    <>
                        <td className="px-6 py-4"><input className="border p-1 w-full" value={editForm!.name} onChange={e => setEditForm({...editForm!, name: e.target.value})} /></td>
                        <td className="px-6 py-4 flex gap-2">
                            <input className="border p-1 w-20" type="number" value={editForm!.min_weight_kg} onChange={e => setEditForm({...editForm!, min_weight_kg: parseFloat(e.target.value)})} />
                            -
                            <input className="border p-1 w-20" type="number" value={editForm!.max_weight_kg} onChange={e => setEditForm({...editForm!, max_weight_kg: parseFloat(e.target.value)})} />
                        </td>
                        <td className="px-6 py-4"><input className="border p-1 w-20" type="number" step="0.1" value={editForm!.price_multiplier} onChange={e => setEditForm({...editForm!, price_multiplier: parseFloat(e.target.value)})} /></td>
                        <td className="px-6 py-4"><input className="border p-1 w-24" type="number" step="0.5" value={editForm!.estimated_price} onChange={e => setEditForm({...editForm!, estimated_price: parseFloat(e.target.value)})} /></td>
                        <td className="px-6 py-4"><input className="border p-1 w-24" type="number" step="0.5" value={editForm!.estimated_cost} onChange={e => setEditForm({...editForm!, estimated_cost: parseFloat(e.target.value)})} /></td>
                        <td className="px-6 py-4 text-right">
                        <button onClick={saveEdit} className="text-blue-600 hover:text-blue-900 mr-2"><Save className="h-5 w-5" /></button>
                        <button onClick={cancelEdit} className="text-gray-600 hover:text-gray-900"><X className="h-5 w-5" /></button>
                        </td>
                    </>
                ) : (
                    <>
                        <td className="px-6 py-4 text-sm font-medium text-gray-900">{size.name}</td>
                        <td className="px-6 py-4 text-sm text-gray-500">{size.min_weight_kg} - {size.max_weight_kg}</td>
                        <td className="px-6 py-4 text-sm text-gray-500">x{size.price_multiplier}</td>
                        <td className="px-6 py-4 text-sm text-gray-500">€{size.estimated_price}</td>
                        <td className="px-6 py-4 text-sm text-gray-500">€{size.estimated_cost}</td>
                        <td className="px-6 py-4 text-right text-sm font-medium">
                        <button onClick={() => startEdit(size)} className="p-1 text-blue-600 hover:bg-blue-50 rounded mr-2" aria-label="Modifica taglia"><Edit className="h-4 w-4" /></button>
                        <button onClick={() => handleDelete(size.id!)} className="p-1 text-red-600 hover:bg-red-50 rounded" aria-label="Elimina taglia"><Trash className="h-4 w-4" /></button>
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

export default Sizes;
