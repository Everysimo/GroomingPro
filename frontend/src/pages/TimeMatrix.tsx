import React, { useState, useEffect } from 'react';
import api from '../api/axios';

interface AnimalType { id: number; name: string; }
interface Size { id: number; name: string; }
interface CoatType { id: number; name: string; }
interface TimeMatrixEntry {
  id?: number;
  animal_type_id: number;
  size_id: number;
  coat_type_id: number;
  service_id: number;
  duration_minutes: number;
}

const TimeMatrixPage = () => {
  const [types, setTypes] = useState<AnimalType[]>([]);
  const [sizes, setSizes] = useState<Size[]>([]);
  const [coats, setCoats] = useState<CoatType[]>([]);
  const [matrix, setMatrix] = useState<TimeMatrixEntry[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Selection state
  const [selectedAnimalType, setSelectedAnimalType] = useState<number | null>(null);
  const [selectedService, setSelectedService] = useState<number>(1); // Default to 1

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [settingsRes, matrixRes] = await Promise.all([
        api.get('/admin/settings/animals'),
        api.get('/admin/settings/time-matrix')
      ]);
      
      setTypes(settingsRes.data.types);
      setSizes(settingsRes.data.sizes);
      setCoats(settingsRes.data.coats);
      setMatrix(matrixRes.data);

      if (settingsRes.data.types.length > 0) {
        setSelectedAnimalType(settingsRes.data.types[0].id);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getDuration = (sizeId: number, coatId: number) => {
    const entry = matrix.find(m => 
      m.animal_type_id === selectedAnimalType &&
      m.size_id === sizeId &&
      m.coat_type_id === coatId &&
      m.service_id === selectedService
    );
    return entry ? entry.duration_minutes : 0;
  };

  const handleDurationChange = (sizeId: number, coatId: number, value: string) => {
    const newVal = parseInt(value) || 0;
    
    // Optimistic update
    const existingIndex = matrix.findIndex(m => 
      m.animal_type_id === selectedAnimalType &&
      m.size_id === sizeId &&
      m.coat_type_id === coatId &&
      m.service_id === selectedService
    );

    const newMatrix = [...matrix];
    if (existingIndex >= 0) {
      newMatrix[existingIndex] = { ...newMatrix[existingIndex], duration_minutes: newVal };
    } else {
      newMatrix.push({
        animal_type_id: selectedAnimalType!,
        size_id: sizeId,
        coat_type_id: coatId,
        service_id: selectedService,
        duration_minutes: newVal
      });
    }
    setMatrix(newMatrix);
  };

  const saveMatrix = async () => {
    const entriesToSend = matrix.filter(m => 
        m.animal_type_id === selectedAnimalType &&
        m.service_id === selectedService
    );

    try {
      await api.post('/admin/settings/time-matrix', entriesToSend);
      alert('Salvataggio riuscito');
    } catch (error) {
      console.error('Errore durante il salvataggio della matrice:', error);
      alert('Impossibile salvare');
    }
  };

  if (loading) return <div className="p-8">Caricamento...</div>;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Matrice Tempi Servizi</h1>
        <button 
          onClick={saveMatrix}
          className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          Salva modifiche
        </button>
      </div>

      <div className="mb-6 flex gap-4">
        <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tipo Animale</label>
            <select 
                className="border rounded-md p-2 w-48"
                value={selectedAnimalType || ''}
                onChange={e => setSelectedAnimalType(Number(e.target.value))}
            >
                {types.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
        </div>
        <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Servizio</label>
            <select 
                className="border rounded-md p-2 w-48"
                value={selectedService}
                onChange={e => setSelectedService(Number(e.target.value))}
            >
                <option value={1}>Lavaggio Base</option>
                <option value={2}>Taglio</option>
            </select>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Taglia \ Tipo Pelo</th>
              {coats.map(coat => (
                <th key={coat.id} className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    {coat.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {sizes.map(size => (
              <tr key={size.id}>
                <td className="px-6 py-4 text-sm font-medium text-gray-900 bg-gray-50">{size.name}</td>
                {coats.map(coat => (
                  <td key={coat.id} className="px-6 py-4 text-center">
                    <input 
                        type="number" 
                        className="border rounded p-1 w-20 text-center"
                        value={getDuration(size.id!, coat.id!)}
                        onChange={(e) => handleDurationChange(size.id!, coat.id!, e.target.value)}
                    />
                    <span className="text-xs text-gray-400 ml-1">min</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-gray-500">
        I valori rappresentano la durata in minuti per il Tipo Animale e il Servizio selezionati.
      </p>
    </div>
  );
};

export default TimeMatrixPage;
