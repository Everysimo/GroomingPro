import React, { useState, useEffect } from 'react';
import { format, startOfMonth, endOfMonth, addMonths, subMonths, isToday } from 'date-fns';
import { it } from 'date-fns/locale';
import { 
    ChevronLeft, 
    ChevronRight, 
    Calendar as CalendarIcon, 
    Search, 
    Plus, 
    Filter, 
    Clock, 
    User, 
    Scissors,
    MoreVertical,
    CheckCircle2,
    AlertCircle,
    XCircle,
    HelpCircle
} from 'lucide-react';
import api from '../api/axios';
import { useNotifications } from '../context/NotificationContext';
import BookingDetailsModal from '../components/BookingDetailsModal';
import BookingModal from '../components/BookingModal';

interface Booking {
  id: string;
  customer_name: string;
  customer_phone: string;
  datetime: string; // ISO string
  duration_minutes: number;
  status: string;
  notes: string;
  animals: Array<{
    id: number;
    animal_id: number;
    animal_name: string;
    animal_species: string;
    animal_breed: string;
    duration_minutes: number;
    price: number;
  }>;
  services: Array<{
    id: number;
    service_id: number;
    service_name: string;
    service_color: string;
    price: number;
  }>;
}

const Appointments = () => {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const { socket } = useNotifications();

  // Modal State
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<any | null>(null);
  const [selectedBookingData, setSelectedBookingData] = useState<Booking | null>(null);
  const [initialDate, setInitialDate] = useState<string>('');
  const [initialTime, setInitialTime] = useState<string>('');
  const [now, setNow] = useState(new Date());

  // Debounce logic
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 500);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const handleBookingClick = (booking: Booking) => {
    const start = new Date(booking.datetime);
    const end = new Date(start.getTime() + booking.duration_minutes * 60000);
    
    const animalName = booking.animals?.[0]?.animal_name || 'Pet';
    const breed = booking.animals?.[0]?.animal_breed || '';
    const service = booking.services?.map(s => s.service_name).join(', ') || '';

    const fcEvent = {
        id: booking.id,
        start: start,
        end: end,
        extendedProps: {
            customer: booking.customer_name,
            phone: booking.customer_phone,
            notes: booking.notes,
            status: booking.status,
            animalName: animalName,
            breed: breed,
            service: service,
            customer_name: booking.customer_name,
            customer_phone: booking.customer_phone,
            originalData: booking 
        }
    };
    
    setSelectedBooking(fcEvent);
    setSelectedBookingData(booking);
    setIsDetailsModalOpen(true);
  };

  const handleNewBooking = () => {
    setInitialDate(format(new Date(), 'yyyy-MM-dd'));
    setInitialTime(format(new Date(), 'HH:mm'));
    setSelectedBooking(null); // Clear selection for new booking
    setIsBookingModalOpen(true);
  };

  const handleEditFromDetails = () => {
    if (selectedBookingData) {
        const d = new Date(selectedBookingData.datetime);
        setInitialDate(format(d, 'yyyy-MM-dd'));
        setInitialTime(format(d, 'HH:mm'));
        setIsDetailsModalOpen(false);
        setIsBookingModalOpen(true);
    }
  };

  const handleDeleteFromDetails = async () => {
      // Deletion is disabled
      alert('La cancellazione definitiva è disabilitata. Usa "Annulla Prenotazione" per cambiare lo stato.');
  };

  const fetchBookings = async () => {
    setLoading(true);
    try {
      const params: any = {};
      
      if (debouncedSearchTerm) {
         params.search = debouncedSearchTerm;
      } else {
         const start = startOfMonth(currentMonth);
         const end = endOfMonth(currentMonth);
         params.from = format(start, 'yyyy-MM-dd');
         params.to = format(end, 'yyyy-MM-dd');
      }
      
      const response = await api.get('/admin/bookings', { params });
      setBookings(response.data);
    } catch (error) {
      console.error("Failed to fetch bookings", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, [currentMonth, debouncedSearchTerm]);

  useEffect(() => {
    if (!socket) return;
    socket.on('new_booking', () => {
      fetchBookings();
    });
    return () => {
      socket.off('new_booking');
    };
  }, [socket]);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!loading && bookings.length > 0) {
        const todayKey = format(new Date(), 'yyyy-MM-dd');
        // Simple logic: if today is in current view, scroll to it
        if (isToday(currentMonth)) {
             setTimeout(() => {
                 const todayEl = document.getElementById('today-anchor');
                 if (todayEl) {
                     todayEl.scrollIntoView({ behavior: 'auto', block: 'start' });
                 }
             }, 100);
        }
    }
  }, [loading, currentMonth]);

  const nextMonth = () => setCurrentMonth(addMonths(currentMonth, 1));
  const prevMonth = () => setCurrentMonth(subMonths(currentMonth, 1));
  const goToToday = () => setCurrentMonth(new Date());

  // Filtering Logic
  const filteredBookings = bookings.filter(booking => {
      if (statusFilter === 'all') return true;
      return booking.status === statusFilter;
  });

  const groupedBookings = filteredBookings.reduce((acc, booking) => {
    const dateKey = format(new Date(booking.datetime), 'yyyy-MM-dd');
    if (!acc[dateKey]) acc[dateKey] = [];
    acc[dateKey].push(booking);
    return acc;
  }, {} as Record<string, Booking[]>);

  const sortedDates = Object.keys(groupedBookings).sort();

  // Helper for Status Badge
  const getStatusBadge = (status: string) => {
      switch (status) {
          case 'confirmed':
              return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800"><CheckCircle2 size={12} className="mr-1"/> Confermato</span>;
          case 'pending':
              return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800"><AlertCircle size={12} className="mr-1"/> In Attesa</span>;
          case 'completed':
              return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800"><CheckCircle2 size={12} className="mr-1"/> Completato</span>;
          case 'cancelled':
              return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800"><XCircle size={12} className="mr-1"/> Cancellato</span>;
          default:
              return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800"><HelpCircle size={12} className="mr-1"/> {status}</span>;
      }
  };

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">
      {/* Top Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
          <div>
              <h1 className="text-2xl font-bold text-gray-900">Appuntamenti</h1>
              <p className="text-gray-500 text-sm">Gestisci e monitora le prenotazioni</p>
          </div>
          <button 
              onClick={handleNewBooking}
              className="inline-flex items-center justify-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all"
          >
              <Plus size={20} className="mr-2" />
              Nuovo Appuntamento
          </button>
      </div>

      {/* Filters & Summary Toolbar */}
      <div className="px-6 py-4 bg-white border-b border-gray-200 shadow-sm z-10 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between shrink-0">
          {/* Month Navigation */}
          <div className="flex items-center bg-gray-100 rounded-lg p-1">
              <button onClick={prevMonth} className="p-1.5 hover:bg-white rounded-md text-gray-600 shadow-sm transition-all">
                  <ChevronLeft size={18} />
              </button>
              <span className="px-4 font-semibold text-gray-700 min-w-[140px] text-center capitalize">
                  {format(currentMonth, 'MMMM yyyy', { locale: it })}
              </span>
              <button onClick={nextMonth} className="p-1.5 hover:bg-white rounded-md text-gray-600 shadow-sm transition-all">
                  <ChevronRight size={18} />
              </button>
              <button 
                  onClick={goToToday}
                  className="ml-2 px-3 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded transition-colors"
              >
                  Oggi
              </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
              {/* Status Filter */}
              <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Filter size={16} className="text-gray-400" />
                  </div>
                  <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="pl-9 pr-8 py-2 w-full sm:w-40 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 appearance-none cursor-pointer hover:bg-gray-50 transition-colors"
                  >
                      <option value="all">Tutti gli stati</option>
                      <option value="confirmed">Confermati</option>
                      <option value="pending">In Attesa</option>
                      <option value="completed">Completati</option>
                      <option value="cancelled">Cancellati</option>
                  </select>
              </div>

              {/* Search */}
              <div className="relative flex-1 md:w-64">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Search size={16} className="text-gray-400" />
                  </div>
                  <input 
                      type="text" 
                      placeholder="Cerca cliente, animale..." 
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-9 pr-4 py-2 w-full bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                  />
              </div>
          </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-gray-50">
          {loading ? (
              <div className="flex justify-center items-center h-full text-gray-500 animate-pulse">
                  <div className="flex flex-col items-center">
                      <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mb-4"></div>
                      <p>Caricamento appuntamenti...</p>
                  </div>
              </div>
          ) : sortedDates.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-gray-400">
                  <div className="bg-white p-6 rounded-full shadow-sm mb-4">
                      <CalendarIcon className="h-12 w-12 text-gray-300" />
                  </div>
                  <h3 className="text-lg font-medium text-gray-900">Nessun appuntamento</h3>
                  <p className="text-gray-500 mt-1">
                      {debouncedSearchTerm || statusFilter !== 'all' 
                          ? "Prova a modificare i filtri di ricerca" 
                          : "Non ci sono appuntamenti per questo periodo"}
                  </p>
                  <button 
                      onClick={handleNewBooking}
                      className="mt-6 text-blue-600 hover:text-blue-700 font-medium text-sm flex items-center"
                  >
                      <Plus size={16} className="mr-1" />
                      Aggiungi il primo appuntamento
                  </button>
              </div>
          ) : (
              <div className="max-w-5xl mx-auto space-y-8 pb-12">
                  {sortedDates.map(dateKey => {
                      const dateBookings = groupedBookings[dateKey];
                      dateBookings.sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());
                      
                      const dateObj = new Date(dateKey);
                      const isTodayDate = isToday(dateObj);
                      
                      return (
                          <div key={dateKey} id={isTodayDate ? "today-anchor" : undefined} className="scroll-mt-6">
                              {/* Date Header */}
                              <div className="flex items-center mb-4 sticky top-0 bg-gray-50/95 backdrop-blur-sm py-2 z-10">
                                  <div className={`text-2xl font-bold ${isTodayDate ? 'text-blue-600' : 'text-gray-800'}`}>
                                      {format(dateObj, 'd')}
                                  </div>
                                  <div className="ml-3">
                                      <div className={`text-sm font-semibold uppercase tracking-wide ${isTodayDate ? 'text-blue-600' : 'text-gray-500'}`}>
                                          {format(dateObj, 'EEEE', { locale: it })}
                                      </div>
                                      <div className="text-xs text-gray-400 font-medium">
                                          {format(dateObj, 'MMMM yyyy', { locale: it })}
                                      </div>
                                  </div>
                                  {isTodayDate && (
                                      <span className="ml-3 px-2 py-0.5 bg-blue-100 text-blue-700 text-xs font-bold rounded-full uppercase tracking-wide">
                                          Oggi
                                      </span>
                                  )}
                                  <div className="flex-1 h-px bg-gray-200 ml-4 mt-1"></div>
                              </div>

                              {/* Cards Grid */}
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                  {dateBookings.map(booking => {
                                      const startTime = new Date(booking.datetime);
                                      const endTime = new Date(startTime.getTime() + booking.duration_minutes * 60000);
                                      const serviceColor = booking.services?.[0]?.service_color || '#3B82F6';
                                      
                                      return (
                                          <div 
                                              key={booking.id}
                                              onClick={() => handleBookingClick(booking)}
                                              className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 hover:shadow-md hover:border-blue-200 transition-all cursor-pointer group relative overflow-hidden"
                                          >
                                              {/* Left Color Bar */}
                                              <div 
                                                  className="absolute left-0 top-0 bottom-0 w-1.5" 
                                                  style={{ backgroundColor: serviceColor }}
                                              ></div>

                                              <div className="pl-3">
                                                  {/* Header: Time & Status */}
                                                  <div className="flex justify-between items-start mb-3">
                                                      <div className="flex items-center text-gray-600 bg-gray-50 px-2 py-1 rounded text-xs font-semibold tabular-nums">
                                                          <Clock size={12} className="mr-1.5" />
                                                          {format(startTime, 'HH:mm')} - {format(endTime, 'HH:mm')}
                                                      </div>
                                                      {getStatusBadge(booking.status)}
                                                  </div>

                                                  {/* Body: Customer & Animal */}
                                                  <div className="mb-3">
                                                      <h4 className="font-bold text-gray-900 truncate text-lg">
                                                          {booking.animals?.[0]?.animal_name || 'Pet'}
                                                      </h4>
                                                      <div className="flex items-center text-gray-500 text-sm truncate mt-0.5">
                                                          <User size={14} className="mr-1.5 text-gray-400" />
                                                          <span className="truncate">{booking.customer_name}</span>
                                                      </div>
                                                  </div>

                                                  {/* Footer: Service & Price */}
                                                  <div className="pt-3 border-t border-gray-50 flex justify-between items-center">
                                                      <div className="flex items-center text-gray-600 text-xs font-medium bg-gray-50 px-2 py-1 rounded-md max-w-[70%] truncate">
                                                          <Scissors size={12} className="mr-1.5 text-gray-400" />
                                                          <span className="truncate">{booking.services.map(s => s.service_name).join(', ')}</span>
                                                      </div>
                                                      {/* Price could go here if available */}
                                                  </div>
                                              </div>
                                          </div>
                                      );
                                  })}
                              </div>
                          </div>
                      );
                  })}
              </div>
          )}
      </div>
      
      {/* Modals */}
      <BookingDetailsModal
        isOpen={isDetailsModalOpen}
        onClose={() => setIsDetailsModalOpen(false)}
        booking={selectedBooking}
        onEdit={handleEditFromDetails}
        onDelete={handleDeleteFromDetails}
      />
      
      <BookingModal 
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        onSuccess={() => {
            fetchBookings();
            setIsBookingModalOpen(false);
        }}
        initialDate={initialDate}
        initialTime={initialTime}
        initialBooking={selectedBooking}
      />
    </div>
  );
};

export default Appointments;
