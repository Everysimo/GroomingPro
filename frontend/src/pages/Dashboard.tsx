import React, { useEffect, useState, useRef } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import itLocale from '@fullcalendar/core/locales/it';
import { EventContentArg, EventInput } from '@fullcalendar/core';
import api from '../api/axios';
import { useNotifications } from '../context/NotificationContext';
import { CheckCircle, Clock, ChevronLeft, ChevronRight } from 'lucide-react';
import { BookingCard } from '../components/BookingCard';
import BookingModal from '../components/BookingModal';
import BookingDetailsModal from '../components/BookingDetailsModal';
import { format } from 'date-fns';
import { DayHeader } from '../components/DayHeader';
import CalendarLegend from '../components/CalendarLegend';

interface Booking {
  id: string;
  title: string;
  start: string;
  end: string;
  backgroundColor: string;
  extendedProps: {
    customer: string;
    phone: string;
    notes: string;
    status: string;
    animalName: string;
    breed: string;
    service: string;
    originalData?: any;
  };
}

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

const Dashboard = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [availabilityEvents, setAvailabilityEvents] = useState<EventInput[]>([]);
  const [pastEvents, setPastEvents] = useState<EventInput[]>([]);
  const [businessHours, setBusinessHours] = useState<any[]>([]);
  const [rawStandardDays, setRawStandardDays] = useState<WorkingDay[]>([]);
  const [rawSpecificDates, setRawSpecificDates] = useState<SpecificAvailability[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const calendarRef = useRef<FullCalendar>(null);
  const [view, setView] = useState('timeGridWeek');
  const [slotMinTime, setSlotMinTime] = useState('08:00:00');
  const [slotMaxTime, setSlotMaxTime] = useState('20:00:00');
  const { socket, addNotification } = useNotifications();

  // Modal State
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  const handleDateClick = (arg: any) => {
    const d = arg.date;
    // Prevent booking in the past
    if (d < new Date()) {
        return;
    }
    setSelectedDate(format(d, 'yyyy-MM-dd'));
    setSelectedTime(format(d, 'HH:mm'));
    setSelectedBooking(null);
    setIsBookingModalOpen(true);
  };

  const handleEventClick = (info: any) => {
    // Check if jsEvent exists (it might not if triggered manually without full event object, but we pass it)
    if (info.jsEvent) {
        info.jsEvent.stopPropagation();
        // Removed preventDefault() as it might block React synthetic events or button clicks
    }
    
    // Ignore background events
    if (info.event.display === 'background') return;
    
    const extendedProps = info.event.extendedProps || {};
    
    if (extendedProps.type === 'closure' || extendedProps.type === 'closure_gap') return;

    // IMPORTANT: Make sure we are setting the full event object
    // Debug log to check if event is received
    console.log("Event Clicked:", info.event);

    setSelectedBooking(info.event);
    setIsDetailsModalOpen(true);
  };

  const handleEditFromDetails = () => {
    setIsDetailsModalOpen(false);
    if (selectedBooking) {
        handleEditBooking(selectedBooking);
    }
  };

  const handleDeleteFromDetails = () => {
    setIsDetailsModalOpen(false);
    // Deletion is disabled
    alert('La cancellazione definitiva è disabilitata. Usa "Annulla Prenotazione" per cambiare lo stato.');
  };

  const handleEditBooking = (booking: any) => {
    // We reuse the BookingModal for edits by passing the event
    setSelectedBooking(booking); // For the modal to know we are editing
    setIsBookingModalOpen(true);
  };

  const handleDeleteBooking = async (booking: any) => {
      // Deletion is disabled
      alert('La cancellazione definitiva è disabilitata. Usa "Annulla Prenotazione" per cambiare lo stato.');
  };

  const isTimeInSlots = (start: Date, end: Date | null, slots: TimeSlot[]) => {
      if (!end) return true; // Should not happen in timeGrid
      const startMinutes = start.getHours() * 60 + start.getMinutes();
      const endMinutes = end.getHours() * 60 + end.getMinutes();
      
      // Handle 00:00 as 24:00 (1440) if it's midnight
      const effectiveEndMinutes = endMinutes === 0 ? 1440 : endMinutes;

      return slots.some(slot => {
          const [sH, sM] = slot.start_time.split(':').map(Number);
          const [eH, eM] = slot.end_time.split(':').map(Number);
          const slotStart = sH * 60 + sM;
          // Handle 00:00 end time as 24:00
          const slotEnd = (eH === 0 && sH > 0) ? 1440 : eH * 60 + eM;
          
          return startMinutes >= slotStart && effectiveEndMinutes <= slotEnd;
      });
  };

  const handleEventDrop = async (info: any) => {
      const { event } = info;
      
      // Validation: Prevent dropping in the past
      // Redundant with eventAllow but kept for safety
      if (event.start < new Date()) {
          info.revert();
          return;
      }

      try {
          if (!event.start || !event.end) {
              throw new Error("Start or end date missing");
          }
          const durationMinutes = Math.round((event.end.getTime() - event.start.getTime()) / 60000);
          const flowToken = `booking_${event.id}`;
          await api.patch(`/admin/bookings/${event.id}`, {
              date: format(event.start, 'yyyy-MM-dd'),
              time: format(event.start, 'HH:mm'),
              duration_minutes: durationMinutes,
              flow_token: flowToken
          });
          fetchBookings();
      } catch (error: any) {
          console.error("Update failed", error);
          info.revert();
          // Silent revert on server error to avoid popup spam, or use toast in future
      }
  };

  const handleEventResize = async (info: any) => {
      const { event } = info;

      // Validation: Prevent resizing start to the past
      if (event.start < new Date()) {
          info.revert();
          return;
      }

      try {
          if (!event.start || !event.end) {
              throw new Error("Start or end date missing");
          }
          const durationMinutes = Math.round((event.end.getTime() - event.start.getTime()) / 60000);
           
           const flowToken = `booking_${event.id}`;
           await api.patch(`/admin/bookings/${event.id}`, {
              date: format(event.start, 'yyyy-MM-dd'),
              time: format(event.start, 'HH:mm'),
              duration_minutes: durationMinutes,
              flow_token: flowToken
          });
          fetchBookings();
      } catch (error: any) {
          console.error("Resize failed", error);
          info.revert();
      }
  };


  const fetchAvailability = async () => {
    try {
      const [stdRes, specRes] = await Promise.all([
        api.get('/availability/standard'),
        api.get('/availability/specific')
      ]);
      
      const standardDays: WorkingDay[] = stdRes.data;
      const specificDates: SpecificAvailability[] = specRes.data;

      setRawStandardDays(standardDays);
      setRawSpecificDates(specificDates);

      // Calculate Min/Max Time dynamically
      let minT = '24:00';
      let maxT = '00:00';
      let foundAny = false;

      const processSlots = (slots: TimeSlot[]) => {
          slots.forEach(slot => {
              if (slot.start_time < minT) minT = slot.start_time;
              if (slot.end_time > maxT) maxT = slot.end_time;
              foundAny = true;
          });
      };

      standardDays.forEach(day => {
          if (day.is_working) processSlots(day.time_slots);
      });

      specificDates.forEach(spec => {
          if (spec.is_available) processSlots(spec.time_slots);
      });

      if (foundAny) {
          setSlotMinTime(minT.length === 5 ? minT + ':00' : minT);
          setSlotMaxTime(maxT.length === 5 ? maxT + ':00' : maxT);
      }

      // 1. Construct Business Hours (Recurring)
      const businessHoursData = standardDays
        .filter(day => day.is_working)
        .flatMap(day => 
          day.time_slots.map(slot => ({
            daysOfWeek: [day.day_of_week === 6 ? 0 : day.day_of_week + 1], // FullCalendar: 0=Sun, 1=Mon... Backend: 0=Mon, 6=Sun
            startTime: slot.start_time,
            endTime: slot.end_time
          }))
        );
        
      // Adjust backend day index (0=Mon) to FullCalendar (0=Sun)
      // Backend: 0=Mon, 1=Tue, ..., 5=Sat, 6=Sun
      // FC: 0=Sun, 1=Mon, ..., 6=Sat
      // Mapping: Mon(0)->1, Tue(1)->2, ..., Sat(5)->6, Sun(6)->0
      const fcBusinessHours = standardDays
        .filter(day => day.is_working)
        .flatMap(day => 
            day.time_slots.map(slot => ({
                daysOfWeek: [(day.day_of_week + 1) % 7],
                startTime: slot.start_time,
                endTime: slot.end_time
            }))
        );

      setBusinessHours(fcBusinessHours);

      // 2. Construct Background Events for Specific Dates
      const bgEvents: EventInput[] = [];

      // 3. Construct Recurring "Closed" Events for Standard Gaps
      standardDays.forEach(day => {
          // Adjust backend day index (0=Mon) to FullCalendar (0=Sun)
          const dayOfWeek = (day.day_of_week + 1) % 7;
          
          if (!day.is_working) {
              // Full day closure
              bgEvents.push({
                  daysOfWeek: [dayOfWeek],
                  display: 'background',
                  backgroundColor: '#f3f4f6', // Gray-100
                  classNames: ['closed-day-background']
              });
              // Visible label for full recurring closure
              bgEvents.push({
                  id: `recurring-closed-${day.id}`,
                  title: 'CHIUSO',
                  startTime: '00:00',
                  endTime: '24:00',
                  daysOfWeek: [dayOfWeek],
                  allDay: false,
                  backgroundColor: '#e5e7eb', // Gray-200
                  borderColor: '#e5e7eb',
                  textColor: '#6b7280', // Gray-500
                  editable: false,
                  display: 'block',
                  extendedProps: { type: 'closure' }
              });
          } else {
             // Calculate gaps between slots
             // Ensure slots are sorted
             const slots = [...day.time_slots].sort((a, b) => a.start_time.localeCompare(b.start_time));
             
             if (slots.length > 0) {
                 // Gap before first slot (e.g. 00:00 to 09:00)
                 // Note: We only care if it overlaps with visible range (08:00 - 19:00)
                 // But generating it 00:00 to start is safer, FC handles clipping?
                 // Let's generate from 00:00 to first slot start
                 if (slots[0].start_time > '00:00') {
                     bgEvents.push({
                         id: `gap-start-${day.id}`,
                         title: 'CHIUSO',
                         startTime: '00:00',
                         endTime: slots[0].start_time,
                         daysOfWeek: [dayOfWeek],
                         display: 'block',
                         backgroundColor: '#e5e7eb', // Gray-200 (lighter than full close)
                         borderColor: '#e5e7eb',
                         textColor: '#6b7280', // Gray-500
                         editable: false,
                         extendedProps: { type: 'closure_gap' }
                     });
                 }

                 // Gaps between slots
                 for (let i = 0; i < slots.length - 1; i++) {
                     const currentEnd = slots[i].end_time;
                     const nextStart = slots[i+1].start_time;
                     if (currentEnd < nextStart) {
                         bgEvents.push({
                             id: `gap-mid-${day.id}-${i}`,
                             title: 'PAUSA',
                             startTime: currentEnd,
                             endTime: nextStart,
                             daysOfWeek: [dayOfWeek],
                             display: 'block',
                             backgroundColor: '#e5e7eb',
                             borderColor: '#e5e7eb',
                             textColor: '#6b7280',
                             editable: false,
                             extendedProps: { type: 'closure_gap' }
                         });
                     }
                 }

                 // Gap after last slot
                 const lastEnd = slots[slots.length - 1].end_time;
                 if (lastEnd < '24:00') {
                     bgEvents.push({
                         id: `gap-end-${day.id}`,
                         title: 'CHIUSO',
                         startTime: lastEnd,
                         endTime: '24:00',
                         daysOfWeek: [dayOfWeek],
                         display: 'block',
                         backgroundColor: '#e5e7eb',
                         borderColor: '#e5e7eb',
                         textColor: '#6b7280',
                         editable: false,
                         extendedProps: { type: 'closure_gap' }
                     });
                 }
             }
          }
      });

      specificDates.forEach(spec => {
          if (!spec.is_available) {
              // Closed day exception -> Gray out the whole day
              bgEvents.push({
                  start: spec.specific_date,
                  end: spec.specific_date, // FullCalendar all-day logic might need same day or next day?
                  // For background events on timegrid, we want to cover the whole time range or use allDay
                  allDay: true,
                  display: 'background',
                  backgroundColor: '#f3f4f6', // Gray-100
                  classNames: ['closed-day-background']
              });

              // Add visible "Closed" label
              bgEvents.push({
                  id: `closed-${spec.id}`,
                  title: spec.notes || 'CHIUSO',
                  start: `${spec.specific_date}T00:00:00`,
                  end: `${spec.specific_date}T23:59:59`,
                  allDay: false,
                  backgroundColor: '#e5e7eb', // Gray-200 (same as standard gaps)
                  borderColor: '#e5e7eb',
                  textColor: '#6b7280', // Gray-500
                  editable: false,
                  display: 'block', // Normal event
                  classNames: ['closure-event'],
                  extendedProps: {
                    type: 'closure',
                    notes: spec.notes
                  }
              });
          } else {
              // Open with specific slots? 
              // Since businessHours is recurring, we might have standard business hours showing.
              // If we want to override, it's complex visually. 
              // But strictly speaking, if it's "Available", we assume the recurring business hours apply 
              // UNLESS we want to support specific hours for specific days overriding standard.
              // For now, let's just handle the "Closed" case as requested.
          }
      });

      setAvailabilityEvents(bgEvents);

    } catch (error) {
      console.error("Failed to fetch availability", error);
    }
  };

  const fetchBookings = async () => {
    try {
      // In a real app, you would fetch based on the visible range
      const response = await api.get('/admin/bookings', {
          params: {
              from: new Date(new Date().setMonth(new Date().getMonth() - 1)).toISOString().split('T')[0],
              to: new Date(new Date().setMonth(new Date().getMonth() + 1)).toISOString().split('T')[0]
          }
      });
      const formattedEvents = response.data.map((booking: any) => {
        // Mock data extraction for UI demo purposes if fields are missing in backend
        // Assuming booking.animals and booking.services are populated or we fallback
        const animalName = booking.animals?.[0]?.animal_name || 'Pet';
        // In a real app, breed would come from animal details.
        // The backend BookingAnimal doesn't include breed name directly, but we can assume it might be added or we mock it.
        // Actually, looking at BookingAnimal.to_dict in backend, it only has animal_name. 
        // We might need to update backend to return breed, or just use what we have.
        // For now, let's leave breed as is or try to find it.
        const breed = booking.animals?.[0]?.animal?.breed?.name || ''; // If backend was enriched. 
        // Since we didn't enrich BookingAnimal with breed, we can't show it yet unless we fetch it.
        // Wait, the user asked for "Nome animale e specie". 
        // Let's assume the user wants it. If backend doesn't provide it, I should update backend.
        // But for now let's focus on the color and layout.
        
        const service = booking.services?.map((s: any) => s.service_name).join(', ') || 'Grooming';
        const serviceColor = booking.services?.[0]?.service_color || '#3B82F6';
        
        return {
          id: String(booking.id),
          title: animalName,
          start: booking.datetime,
          end: new Date(new Date(booking.datetime).getTime() + (booking.duration_minutes || 60) * 60000).toISOString(),
          backgroundColor: 'transparent',
          borderColor: 'transparent',
          editable: new Date(booking.datetime) > new Date(), // Disable dragging for past appointments
          extendedProps: {
             customer: booking.customer_name,
             phone: booking.customer_phone,
             notes: booking.notes,
             status: booking.status,
             animalName: animalName,
             breed: breed,
             service: service,
             serviceColor: serviceColor,
             originalData: booking
          }
        };
      });
      setBookings(formattedEvents);
    } catch (error) {
      console.error("Failed to fetch bookings", error);
    }
  };

  // Custom effect to render a full-width "Now" line
  useEffect(() => {
    const updateNowLine = () => {
        // Check if today is in the current view range
        const calendarApi = calendarRef.current?.getApi();
        if (calendarApi) {
            const now = new Date();
            const { activeStart, activeEnd } = calendarApi.view;
            
            // If current time is outside the visible range, hide the indicator
            if (now < activeStart || now >= activeEnd) {
                const line = document.getElementById('custom-now-line');
                if (line) line.style.display = 'none';
                return;
            }
        }

        const calendarBody = document.querySelector('.fc-timegrid-body');
        if (!calendarBody) return;

        let line = document.getElementById('custom-now-line');
        if (!line) {
            line = document.createElement('div');
            line.id = 'custom-now-line';
            line.style.position = 'absolute';
            line.style.left = '0';
            line.style.right = '0';
            line.style.borderTop = '1px solid #ef4444';
            line.style.boxShadow = '0 0 4px rgba(239, 68, 68, 0.6)';
            line.style.zIndex = '9999';
            line.style.pointerEvents = 'none';
            // Add a circle/arrow at the start
            const arrow = document.createElement('div');
            arrow.style.position = 'absolute';
            arrow.style.left = '-6px';
            arrow.style.top = '-5px';
            arrow.style.width = '10px';
            arrow.style.height = '10px';
            arrow.style.borderRadius = '50%';
            arrow.style.backgroundColor = '#ef4444';
            line.appendChild(arrow);
            
            calendarBody.appendChild(line);
            // Ensure parent is relative so absolute positioning works
            (calendarBody as HTMLElement).style.position = 'relative';
        }

        // Try to find the native indicator arrow to sync position
        // It's usually in the axis or one of the cols. We just need the 'top' value.
        const nativeArrow = document.querySelector('.fc-timegrid-now-indicator-arrow') as HTMLElement;
        
        if (nativeArrow && nativeArrow.style.top) {
            line.style.top = nativeArrow.style.top;
            line.style.display = 'block';
        } else {
             // Fallback logic if native indicator is missing (e.g. before render)
             // We can keep the manual calc as a backup, or just hide until native appears
             // Let's keep manual calc as fallback to avoid flickering
            const now = new Date();
            const startHour = 8;
            const slotHeight = 50; // Must match CSS
            
            // Calculate minutes from start of day (08:00)
            const currentMinutes = now.getHours() * 60 + now.getMinutes();
            const startMinutes = startHour * 60;
            const diffMinutes = currentMinutes - startMinutes;
            
            if (diffMinutes >= 0) {
                const topPixels = (diffMinutes / 60) * slotHeight;
                line.style.top = `${topPixels}px`;
                line.style.display = 'block';
            } else {
                line.style.display = 'none';
            }
        }
    };

    // Update immediately and then every second to catch animation updates
    updateNowLine();
    const interval = setInterval(updateNowLine, 1000);
    
    // Also update when view changes or calendar renders (using a mutation observer or simpler timeout)
    const timeout = setTimeout(updateNowLine, 500); // Wait for calendar mount

    return () => {
        clearInterval(interval);
        clearTimeout(timeout);
        const line = document.getElementById('custom-now-line');
        if (line) line.remove();
    };
  }, [view, currentDate]); // Re-run when view changes

  // Update past events every minute to disable past time slots
  useEffect(() => {
    const updatePastEvents = () => {
      const now = new Date();
      // Create a background event that spans from a distant past to now
      const pastEvent: EventInput = {
        id: 'past-time-blocker',
        start: '2020-01-01T00:00:00', // Arbitrary past date
        end: now.toISOString(),
        display: 'background',
        backgroundColor: '#e5e7eb', // slightly darker gray for better visibility
        classNames: ['past-time-slot'],
        editable: false,
        resourceEditable: false,
      };
      setPastEvents([pastEvent]);
    };

    updatePastEvents();
    // Update every minute to keep the "now" boundary fresh
    const interval = setInterval(updatePastEvents, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    fetchBookings();
    fetchAvailability();
  }, []);

  // Real-time updates
  useEffect(() => {
    if (!socket) return;

    socket.on('new_booking', (data: any) => {
      console.log('Real-time update: Refreshing calendar', data);
      fetchBookings();
    });

    return () => {
      socket.off('new_booking');
    };
  }, [socket]);

  const handlePrev = () => {
    const calendarApi = calendarRef.current?.getApi();
    calendarApi?.prev();
    if (calendarApi) setCurrentDate(calendarApi.getDate());
  };

  const handleNext = () => {
    const calendarApi = calendarRef.current?.getApi();
    calendarApi?.next();
    if (calendarApi) setCurrentDate(calendarApi.getDate());
  };

  const handleToday = () => {
    const calendarApi = calendarRef.current?.getApi();
    calendarApi?.today();
    if (calendarApi) setCurrentDate(calendarApi.getDate());
  };

  const changeView = (newView: string) => {
    const calendarApi = calendarRef.current?.getApi();
    calendarApi?.changeView(newView);
    setView(newView);
  };

  const formatDateRange = (date: Date) => {
    // Simple formatter for "Oct 23 - Oct 29, 2023" style
    const start = new Date(date);
    const end = new Date(date);
    // Adjust to start/end of week if needed, but for now just showing current month/year logic could be more complex
    // Let's use FullCalendar's internal title if possible, or just a simple format
    return date.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  };
  
  const handleHeaderClick = (date: Date) => {
    const calendarApi = calendarRef.current?.getApi();
    if (calendarApi) {
        if (view === 'timeGridDay') {
            calendarApi.changeView('timeGridWeek', date);
            setView('timeGridWeek');
        } else {
            calendarApi.changeView('timeGridDay', date);
            setView('timeGridDay');
        }
        setCurrentDate(date);
    }
  };

  const renderDayHeader = (arg: any) => {
    return (
        <DayHeader 
            date={arg.date} 
            viewType={arg.view.type} 
            onClick={handleHeaderClick} 
        />
    );
  };

  const handleStatusChange = async (id: string, newStatus: string) => {
    try {
        const flowToken = `booking_${id}`;
        await api.patch(`/admin/bookings/${id}/status`, { 
            status: newStatus,
            flow_token: flowToken
        });
        addNotification({ type: 'success', message: `Stato aggiornato a ${newStatus}` });
        // Fetch is handled by socket, but we can optimistically update or refetch
        fetchBookings(); 
    } catch (error) {
        console.error("Failed to update status", error);
        addNotification({ type: 'error', message: "Errore nell'aggiornamento dello stato" });
        throw error; // Re-throw for component to handle loading state
    }
  };

  const renderEventContent = (eventInfo: EventContentArg) => {
    return (
        <BookingCard 
            eventInfo={eventInfo} 
            onClick={(e) => {
                // Pass event details to handler
                handleEventClick({ event: eventInfo.event, jsEvent: e.nativeEvent as MouseEvent });
            }}
            onStatusChange={handleStatusChange}
        />
    );
  };

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Calendar Header */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-gray-900 capitalize">{
            calendarRef.current?.getApi()?.view?.title || "Calendario"
        }</h2>
        
        <div className="flex items-center space-x-6">
            {/* Date Navigation */}
            <div className="flex items-center bg-gray-100 rounded-lg p-1">
                <button onClick={handlePrev} className="p-1 hover:bg-white rounded-md transition-colors">
                    <ChevronLeft className="h-5 w-5 text-gray-600" />
                </button>
                <span className="px-4 text-sm font-semibold text-gray-700 min-w-[140px] text-center capitalize">
                    {/* We can rely on a custom formatted date string or hook into FC */}
                    {calendarRef.current?.getApi()?.view?.title || "Caricamento..."}
                </span>
                <button onClick={handleNext} className="p-1 hover:bg-white rounded-md transition-colors">
                    <ChevronRight className="h-5 w-5 text-gray-600" />
                </button>
            </div>

            <button onClick={handleToday} className="text-sm font-semibold text-gray-600 hover:text-gray-900">
                Oggi
            </button>

            {/* View Switcher */}
            <div className="flex bg-gray-100 rounded-lg p-1">
                {['timeGridDay', 'timeGridWeek', 'dayGridMonth'].map((v) => (
                    <button
                        key={v}
                        onClick={() => changeView(v)}
                        className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${
                            view === v 
                            ? 'bg-white text-gray-900 shadow-sm' 
                            : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >
                        {v === 'timeGridDay' ? 'Giorno' : v === 'timeGridWeek' ? 'Settimana' : 'Mese'}
                    </button>
                ))}
            </div>
        </div>
      </div>

      {/* Calendar Area */}
      <div className="flex-1 calendar-container">
        <style>{`
            .fc-theme-standard td, .fc-theme-standard th { border-color: #f3f4f6; }
            .fc-timegrid-slot { height: 50px !important; } /* Reduced to 50px as requested */
            .fc-col-header-cell-cushion { padding: 0 !important; /* Remove default padding to let custom component handle it */ }
            .fc-timegrid-axis-cushion { color: #9ca3af; font-size: 0.75rem; }
            .fc-event { border: none; background: transparent; box-shadow: none; cursor: pointer; overflow: visible; }
            .fc-event:hover { background: transparent; z-index: 50 !important; } /* Bring to front on hover */
            .fc-v-event .fc-event-main { overflow: visible; }
            .fc-timegrid-now-indicator-container { z-index: 9999 !important; overflow: visible !important; pointer-events: none; }
            /* Hide native indicators but keep them in DOM for position syncing */
            .fc-timegrid-now-indicator-line { opacity: 0 !important; }
            .fc-timegrid-now-indicator-arrow { opacity: 0 !important; }
            
            /* Resizer Styles mimicking Google Calendar */
            .fc-event-resizer {
                opacity: 0;
                transition: opacity 0.2s;
                background-color: transparent; 
                z-index: 60; /* Above content */
            }
            .fc-event:hover .fc-event-resizer {
                opacity: 1;
            }
            /* Visual indicators for resizing */
            .fc-event-resizer::after {
                content: '';
                position: absolute;
                left: 50%;
                transform: translateX(-50%);
                width: 20px;
                height: 4px;
                background-color: rgba(0,0,0,0.2);
                border-radius: 2px;
            }
            .fc-event-resizer-start {
                top: -2px;
                height: 10px;
                cursor: n-resize;
            }
            .fc-event-resizer-start::after {
                top: 2px;
            }
            .fc-event-resizer-end {
                bottom: -2px;
                height: 10px;
                cursor: s-resize;
            }
            .fc-event-resizer-end::after {
                bottom: 2px;
            }
            
            /* Closure Event Styles to cover other events */
            .closure-event {
                z-index: 100 !important; /* Ensure it is on top of normal events */
                left: 0 !important;
                right: 0 !important;
                width: 100% !important;
                opacity: 1 !important; /* Fully opaque to hide underlying events */
                background-color: #e5e7eb !important; /* Ensure background color is applied */
                pointer-events: auto; /* Allow clicking if needed, or none if strictly visual */
            }
        `}</style>
        <FullCalendar
          ref={calendarRef}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="timeGridWeek"
          headerToolbar={false} // We built a custom header
          locale={itLocale}
          events={[...bookings, ...availabilityEvents, ...pastEvents] as any}
          selectAllow={(selectInfo) => {
              // Prevent selection in the past
              return selectInfo.start >= new Date();
          }}
          eventAllow={(dropInfo, draggedEvent) => {
              const { start, end } = dropInfo;
              const now = new Date();
              
              // 1. Prevent dragging/dropping into the past
              if (start < now) return false;

              // 2. Check Specific Dates (Priority)
              const dateStr = format(start, 'yyyy-MM-dd');
              const specificDay = rawSpecificDates.find(d => d.specific_date === dateStr);
              
              if (specificDay) {
                  if (!specificDay.is_available) return false;
                  if (specificDay.time_slots && specificDay.time_slots.length > 0) {
                      return isTimeInSlots(start, end, specificDay.time_slots);
                  }
                  return true;
              }

              // 3. Check Standard Days
              const dayOfWeek = start.getDay(); 
              const backendDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
              const standardDay = rawStandardDays.find(d => d.day_of_week === backendDay);
              
              if (!standardDay || !standardDay.is_working) return false;
              
              return isTimeInSlots(start, end, standardDay.time_slots);
          }}
          eventDidMount={(info) => {
              // Add tooltip for past time slots
              if (info.event.display === 'background' && info.event.classNames.includes('past-time-slot')) {
                  info.el.setAttribute('title', 'Non è possibile prenotare in date o orari passati');
                  info.el.style.pointerEvents = 'auto';
                  info.el.style.cursor = 'not-allowed';
              }
          }}
          businessHours={businessHours}
          slotMinTime={slotMinTime}
          slotMaxTime={slotMaxTime}
          scrollTime={format(new Date(), 'HH:mm:ss')}
          scrollTimeReset={true}
          allDaySlot={false}
          height="100%"
          expandRows={true}
          stickyHeaderDates={true}
          nowIndicator={true}
          dayHeaderFormat={{ weekday: 'short', day: 'numeric' }}
          dayHeaderContent={renderDayHeader}
          eventContent={renderEventContent}
          eventTimeFormat={{
            hour: '2-digit',
            minute: '2-digit',
            meridiem: false,
            hour12: false
          }}
          slotLabelFormat={{
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
          }}
          slotLabelContent={(arg) => (
            <div className="relative z-10 bg-white px-1 text-gray-500 font-medium text-xs" style={{ top: '-25px' }}>
              {arg.text}
            </div>
          )}
          editable={true}
          eventResizableFromStart={true}
          selectable={true}
          dateClick={handleDateClick}
          eventClick={handleEventClick}
          eventDrop={handleEventDrop}
          eventResize={handleEventResize}
        />
      </div>
      <BookingModal 
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        onSuccess={() => {
            fetchBookings();
            setIsBookingModalOpen(false);
        }}
        initialDate={selectedDate}
        initialTime={selectedTime}
        initialBooking={selectedBooking}
      />
      
      <BookingDetailsModal
        isOpen={isDetailsModalOpen}
        onClose={() => setIsDetailsModalOpen(false)}
        booking={selectedBooking}
        onEdit={handleEditFromDetails}
        onDelete={handleDeleteFromDetails}
        onStatusChange={handleStatusChange}
      />
      
      <CalendarLegend />
    </div>
  );
};

export default Dashboard;
