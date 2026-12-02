import React, { useState, useEffect, useMemo, useRef } from 'react';
import api from '../api/axios';
import { Tab, Dialog } from '@headlessui/react';
import { format, parseISO } from 'date-fns';
import { it } from 'date-fns/locale';
import clsx from 'clsx';
import { Plus, Trash, Check, Clock } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';

interface TimeSlot {
  start_time: string;
  end_time: string;
}

interface WorkingDay {
  id: number;
  day_of_week: number;
  time_slots: TimeSlot[];
  is_working: boolean;
}

interface SpecificAvailability {
  id: number;
  specific_date: string;
  is_available: boolean;
  time_slots: TimeSlot[];
  notes: string;
}

const DAYS_OF_WEEK = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];

export default function Availability() {
  const [standardDays, setStandardDays] = useState<WorkingDay[]>([]);
  const [specificDates, setSpecificDates] = useState<SpecificAvailability[]>([]);
  const [loading, setLoading] = useState(true);
  const initialSnapshotRef = useRef<string>('');
  const isDirtyRef = useRef<boolean>(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  
  // New specific date form
  const [newDate, setNewDate] = useState('');
  const [newIsAvailable, setNewIsAvailable] = useState(false); // Default to closed (holiday)
  const [newSlots, setNewSlots] = useState<TimeSlot[]>([{ start_time: '09:00', end_time: '13:00' }]);
  const [newNotes, setNewNotes] = useState('');

  const normalize = (days: WorkingDay[]) =>
    days
      .map(d => ({
        day_of_week: d.day_of_week,
        is_working: d.is_working,
        time_slots: d.time_slots.map(s => ({ start_time: s.start_time, end_time: s.end_time }))
      }))
      .sort((a, b) => a.day_of_week - b.day_of_week);

  const currentSnapshot = useMemo(() => JSON.stringify(normalize(standardDays)), [standardDays]);
  const isDirty = useMemo(
    () => initialSnapshotRef.current !== '' && currentSnapshot !== initialSnapshotRef.current,
    [currentSnapshot]
  );

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [stdRes, specRes] = await Promise.all([
        api.get('/availability/standard'),
        api.get('/availability/specific')
      ]);
      setStandardDays(stdRes.data);
      initialSnapshotRef.current = JSON.stringify(normalize(stdRes.data));
      setSpecificDates(specRes.data);
    } catch (error) {
      console.error("Error fetching availability:", error);
      // alert('Errore nel caricamento dei dati.'); // Optional: don't annoy user on load
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    if (isDirty) {
      window.addEventListener('beforeunload', handler);
    }
    return () => {
      window.removeEventListener('beforeunload', handler);
    };
  }, [isDirty]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!isDirtyRef.current) return;
      const target = e.target as Element | null;
      if (!target) return;
      const anchor = (target.closest && target.closest('a[href]')) as HTMLAnchorElement | null;
      if (!anchor) return;
      if ((anchor.dataset && (anchor.dataset.bypassUnsavedCheck === 'true')) as boolean) return;
      if (anchor.target === '_blank') return;
      if (anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash === window.location.hash) return;
      e.preventDefault();
      setPendingHref(url.pathname + url.search + url.hash);
      setShowLeaveConfirm(true);
    };
    document.addEventListener('click', handler, true);
    return () => {
      document.removeEventListener('click', handler, true);
    };
  }, []);

  const confirmLeave = () => {
    setShowLeaveConfirm(false);
    if (pendingHref) navigate(pendingHref);
    setPendingHref(null);
  };

  const cancelLeave = () => {
    setShowLeaveConfirm(false);
    setPendingHref(null);
  };

  const initializeWeek = async () => {
    try {
      // Trigger a GET which auto-creates, or we could have a specific POST endpoint
      // Re-fetching should trigger the backend logic
      await fetchData();
    } catch (error) {
      alert('Errore inizializzazione settimana.');
    }
  };

  const handleStandardUpdate = async () => {
    try {
      await api.put('/availability/standard', standardDays);
      alert('Orari standard aggiornati con successo!');
      initialSnapshotRef.current = currentSnapshot;
      isDirtyRef.current = false;
      setShowLeaveConfirm(false);
      setPendingHref(null);
    } catch (error) {
      console.error("Error updating standard days:", error);
      alert('Errore durante l\'aggiornamento.');
    }
  };

  const handleStandardChange = (index: number, field: keyof WorkingDay, value: any) => {
    const newDays = [...standardDays];
    newDays[index] = { ...newDays[index], [field]: value };
    setStandardDays(newDays);
  };

  const handleStandardSlotChange = (dayIndex: number, slotIndex: number, field: keyof TimeSlot, value: string) => {
    const newDays = [...standardDays];
    const newSlots = [...newDays[dayIndex].time_slots];
    newSlots[slotIndex] = { ...newSlots[slotIndex], [field]: value };
    newDays[dayIndex] = { ...newDays[dayIndex], time_slots: newSlots };
    setStandardDays(newDays);
  };

  const addStandardSlot = (dayIndex: number) => {
    const newDays = [...standardDays];
    newDays[dayIndex].time_slots.push({ start_time: '09:00', end_time: '13:00' });
    setStandardDays(newDays);
  };

  const removeStandardSlot = (dayIndex: number, slotIndex: number) => {
    const newDays = [...standardDays];
    newDays[dayIndex].time_slots.splice(slotIndex, 1);
    setStandardDays(newDays);
  };

  const handleAddSpecific = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/availability/specific', {
        specific_date: newDate,
        is_available: newIsAvailable,
        time_slots: newIsAvailable ? newSlots : [],
        notes: newNotes
      });
      setNewDate('');
      setNewNotes('');
      setNewSlots([{ start_time: '09:00', end_time: '13:00' }]);
      fetchData(); // Refresh list
    } catch (error) {
      console.error("Error adding specific date:", error);
      alert('Errore durante l\'aggiunta della data.');
    }
  };

  const handleDeleteSpecific = async (dateStr: string) => {
    if (!confirm('Sei sicuro di voler rimuovere questa eccezione?')) return;
    try {
      await api.delete(`/availability/specific/${dateStr}`);
      setSpecificDates(specificDates.filter(d => d.specific_date !== dateStr));
    } catch (error) {
      console.error("Error deleting specific date:", error);
    }
  };

  const handleNewSlotChange = (index: number, field: keyof TimeSlot, value: string) => {
    const slots = [...newSlots];
    slots[index] = { ...slots[index], [field]: value };
    setNewSlots(slots);
  };

  const addNewSlot = () => {
    setNewSlots([...newSlots, { start_time: '09:00', end_time: '13:00' }]);
  };

  const removeNewSlot = (index: number) => {
    setNewSlots(newSlots.filter((_, i) => i !== index));
  };

  if (loading) return <div className="p-8">Caricamento...</div>;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-6">
      <h1 className="text-2xl font-semibold text-gray-900 mb-6">Disponibilità & Turni</h1>
      
      <Dialog open={showLeaveConfirm} onClose={cancelLeave} className="relative z-50">
        <div className="fixed inset-0 bg-black/30" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <Dialog.Panel className="mx-auto max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-gray-900">
              Attenzione!
            </Dialog.Title>
            <div className="mt-2 text-sm text-gray-700">
              Hai modificato la disponibilità ma non hai salvato le modifiche. Se continui, tutte le modifiche andranno perse. Sei sicuro di voler abbandonare la pagina?
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={cancelLeave}
                className="inline-flex items-center h-10 px-4 rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50 text-sm"
              >
                Annulla
              </button>
              <button
                onClick={confirmLeave}
                className="inline-flex items-center h-10 px-4 rounded-md text-white bg-red-600 hover:bg-red-700 text-sm"
              >
                Abbandona
              </button>
            </div>
          </Dialog.Panel>
        </div>
      </Dialog>

      <Tab.Group>
        <Tab.List className="flex space-x-1 rounded-xl bg-blue-900/20 p-1 mb-6">
          <Tab className={({ selected }) =>
            clsx(
              'w-full rounded-lg py-2.5 text-sm font-medium leading-5',
              'ring-white ring-opacity-60 ring-offset-2 ring-offset-blue-400 focus:outline-none focus:ring-2',
              selected
                ? 'bg-white text-blue-700 shadow'
                : 'text-blue-100 hover:bg-white/[0.12] hover:text-white'
            )
          }>
            Settimana Standard
          </Tab>
          <Tab className={({ selected }) =>
            clsx(
              'w-full rounded-lg py-2.5 text-sm font-medium leading-5',
              'ring-white ring-opacity-60 ring-offset-2 ring-offset-blue-400 focus:outline-none focus:ring-2',
              selected
                ? 'bg-white text-blue-700 shadow'
                : 'text-gray-600 hover:bg-white/[0.12] hover:text-gray-800'
            )
          }>
            Date Specifiche (Ferie/Festivi)
          </Tab>
        </Tab.List>
        <Tab.Panels>
          <Tab.Panel className="rounded-xl bg-white px-6 pt-0 pb-6 shadow-sm ring-1 ring-gray-200">
            <div className="space-y-4">
              <div className="grid grid-cols-12 gap-4 items-center font-medium text-gray-500 border-b py-6">
                <div className="col-span-2 flex items-center leading-none">Giorno</div>
                <div className="col-span-1 flex items-center justify-center leading-none">Aperto?</div>
                <div className="col-span-9 flex items-center justify-between gap-3">
                  <span>Fasce Orarie</span>
                  {standardDays.length > 0 && (
                    <button
                      onClick={handleStandardUpdate}
                      className="inline-flex items-center h-10 px-4 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                    >
                      <Check className="h-4 w-4 mr-2" />
                      Salva Modifiche
                    </button>
                  )}
                </div>
              </div>
              
              {standardDays.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-gray-500 mb-4">Nessuna configurazione trovata.</p>
                  <button 
                    onClick={initializeWeek}
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-blue-700 bg-blue-100 hover:bg-blue-200"
                  >
                    Inizializza Settimana Standard
                  </button>
                </div>
              ) : (
                standardDays.map((day, dayIndex) => (
                <div key={day.id} className="grid grid-cols-12 gap-4 items-center py-4 border-b last:border-0">
                  <div className="col-span-2 font-medium text-gray-900">{DAYS_OF_WEEK[day.day_of_week]}</div>
                  <div className="col-span-1 text-center">
                    <input
                      type="checkbox"
                      checked={day.is_working}
                      onChange={(e) => handleStandardChange(dayIndex, 'is_working', e.target.checked)}
                      className="h-5 w-5 text-blue-600 rounded focus:ring-blue-500"
                    />
                  </div>
                  <div className="col-span-9">
                    {day.is_working && (
                      <div className="space-y-2">
                        {day.time_slots.map((slot, slotIndex) => (
                          <div key={slotIndex} className="flex items-center space-x-2">
                            <input
                              type="time"
                              value={slot.start_time}
                              onChange={(e) => handleStandardSlotChange(dayIndex, slotIndex, 'start_time', e.target.value)}
                              className="rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                            />
                            <span className="text-gray-500">-</span>
                            <input
                              type="time"
                              value={slot.end_time}
                              onChange={(e) => handleStandardSlotChange(dayIndex, slotIndex, 'end_time', e.target.value)}
                              className="rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                            />
                            <button
                              onClick={() => removeStandardSlot(dayIndex, slotIndex)}
                              className="text-red-500 hover:text-red-700 p-1"
                            >
                              <Trash className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                        <button
                          onClick={() => addStandardSlot(dayIndex)}
                          className="text-sm text-blue-600 hover:text-blue-800 flex items-center mt-2"
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Aggiungi fascia oraria
                        </button>
                      </div>
                    )}
                    {!day.is_working && <span className="text-gray-400 italic block">Chiuso</span>}
                  </div>
                </div>
              ))
              )}
              
            </div>
          </Tab.Panel>
          
          <Tab.Panel className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-gray-200">
            <div className="mb-8 bg-gray-50 p-4 rounded-lg border border-gray-200">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Aggiungi Eccezione</h3>
              <form onSubmit={handleAddSpecific} className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Data</label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                  />
                </div>
                
                <div className="flex items-center h-10 pb-2 mt-6">
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newIsAvailable}
                      onChange={(e) => setNewIsAvailable(e.target.checked)}
                      className="h-4 w-4 text-blue-600 rounded focus:ring-blue-500"
                    />
                    <span className="text-sm font-medium text-gray-700">È un giorno lavorativo straordinario?</span>
                  </label>
                </div>

                {newIsAvailable && (
                  <div className="col-span-2 space-y-2">
                    <label className="block text-sm font-medium text-gray-700">Fasce Orarie</label>
                    {newSlots.map((slot, index) => (
                      <div key={index} className="flex items-center space-x-2">
                        <input
                          type="time"
                          value={slot.start_time}
                          onChange={(e) => handleNewSlotChange(index, 'start_time', e.target.value)}
                          className="rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                        />
                        <span className="text-gray-500">-</span>
                        <input
                          type="time"
                          value={slot.end_time}
                          onChange={(e) => handleNewSlotChange(index, 'end_time', e.target.value)}
                          className="rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => removeNewSlot(index)}
                          className="text-red-500 hover:text-red-700 p-1"
                        >
                          <Trash className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={addNewSlot}
                      className="text-sm text-blue-600 hover:text-blue-800 flex items-center"
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Aggiungi fascia
                    </button>
                  </div>
                )}
                
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700">Note (es. Natale, Pasqua)</label>
                  <input
                    type="text"
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="Descrizione..."
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                  />
                </div>

                <div className="md:col-span-2 flex justify-end mt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Aggiungi
                  </button>
                </div>
              </form>
            </div>

            <div className="space-y-2">
              <h3 className="text-lg font-medium text-gray-900 mb-2">Eccezioni Programmate</h3>
              {specificDates.length === 0 && <p className="text-gray-500 italic">Nessuna eccezione programmata.</p>}
              
              <div className="grid gap-4">
                {specificDates.map((avail) => (
                  <div key={avail.id} className="flex items-center justify-between p-4 bg-white border border-gray-200 rounded-lg shadow-sm">
                    <div className="flex items-center space-x-4">
                      <div className={clsx(
                        "p-2 rounded-full",
                        avail.is_available ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
                      )}>
                        <Clock className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">
                          {format(parseISO(avail.specific_date), 'd MMMM yyyy', { locale: it })}
                        </p>
                        <div className="text-sm text-gray-500">
                          {avail.is_available ? (
                            <div>
                                {avail.time_slots && avail.time_slots.length > 0 ? (
                                    avail.time_slots.map((s, i) => (
                                        <span key={i} className="mr-3 bg-gray-100 px-2 py-1 rounded">
                                            {s.start_time} - {s.end_time}
                                        </span>
                                    ))
                                ) : (
                                    <span>Aperto (Orari standard)</span>
                                )}
                            </div>
                          ) : (
                            'CHIUSO'
                          )}
                          {avail.notes && <div className="mt-1 text-gray-400 italic">{avail.notes}</div>}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteSpecific(avail.specific_date)}
                      className="p-2 text-gray-400 hover:text-red-600 transition-colors"
                    >
                      <Trash className="h-5 w-5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </Tab.Panel>
        </Tab.Panels>
      </Tab.Group>
    </div>
  );
}
