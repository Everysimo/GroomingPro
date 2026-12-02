import React, { useState } from 'react';
import { X, Edit2, Trash2, Calendar, Clock, User, Phone, FileText, Scissors, CheckCircle, XCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import { it } from 'date-fns/locale';
import api from '../api/axios';

interface BookingDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: any; // FullCalendar event object
  onEdit: () => void;
  onDelete: () => void;
  onStatusChange?: (id: string, newStatus: string) => Promise<void>;
}

export default function BookingDetailsModal({
  isOpen,
  onClose,
  booking,
  onEdit,
  onDelete,
  onStatusChange
}: BookingDetailsModalProps) {
  const [isUpdating, setIsUpdating] = useState(false);
  const isProcessingRef = React.useRef(false);

  if (!isOpen || !booking) return null;

  const { extendedProps } = booking;
  const start = booking.start;
  const end = booking.end;

  // Format date and time
  const dateStr = start ? format(start, 'EEEE d MMMM yyyy', { locale: it }) : '';
  const timeStr = start && end 
    ? `${format(start, 'HH:mm')} - ${format(end, 'HH:mm')}`
    : '';

  // Calculate duration
  const duration = start && end 
    ? Math.round((end.getTime() - start.getTime()) / 60000)
    : 0;

  const handleStatusUpdate = async (newStatus: string) => {
    if (!onStatusChange) return;
    setIsUpdating(true);
    try {
        await onStatusChange(booking.id, newStatus);
        onClose(); // Close modal after update or keep open? User preference usually close or refresh
    } catch (e) {
        console.error(e);
    } finally {
        setIsUpdating(false);
    }
  };

  const handleResendConfirmation = async () => {
    // 1. Validation
    if (!booking || !booking.id) {
        alert("Errore: Impossibile identificare la prenotazione.");
        return;
    }

    // 2. User Confirmation
    if (!window.confirm(`Inviare nuovamente il messaggio di conferma WhatsApp a ${extendedProps.customer || 'questo cliente'}?`)) {
        return;
    }

    setIsUpdating(true);
    try {
        // 3. API Call
        const flowToken = `booking_${booking.id}`;
        await api.post(`/admin/bookings/${booking.id}/resend-confirmation`, {
            flow_token: flowToken
        });
        
        // 4. Success Feedback
        alert('✅ Conferma reinviata con successo!');
    } catch (e: any) {
        // 5. Error Handling
        console.error("[Resend Confirmation] Error:", e);
        const errorMessage = e.response?.data?.error || e.message || "Errore sconosciuto";
        alert(`❌ Errore invio conferma: ${errorMessage}`);
    } finally {
        setIsUpdating(false);
    }
  };


  const handleSendReminder = async () => {
    // 1. Data Validation
    if (!booking || !booking.id) {
        console.error("[Reminder] Validation Failed: Booking or ID missing", booking);
        alert("Errore: Impossibile identificare la prenotazione.");
        return;
    }

    // 2. User Confirmation
    if (!window.confirm(`Inviare promemoria WhatsApp al cliente ${extendedProps.customer || ''}?`)) {
        return;
    }

    // 3. Prevent Double Submission (Ref + State)
    if (isUpdating || isProcessingRef.current) return;
    isProcessingRef.current = true;
    setIsUpdating(true);
    
    console.log(`[Reminder] Initiating send for Booking ID: ${booking.id}`);

    try {
        // 4. API Call
        const flowToken = `booking_${booking.id}`;
        const response = await api.post(`/admin/bookings/${booking.id}/send-reminder`, {
            template_name: 'booking_reminder_flow',
            flow_token: flowToken
        });
        
        // 5. Success Feedback
        console.log("[Reminder] Success Response:", response.data);
        alert('✅ Promemoria inviato con successo!');
    } catch (e: any) {
        // 6. Robust Error Handling
        console.error("[Reminder] API Error:", e);
        
        let errorMessage = 'Errore sconosciuto';
        if (e.response) {
            // Server responded with a status code outside 2xx
            console.error("[Reminder] Response Data:", e.response.data);
            console.error("[Reminder] Response Status:", e.response.status);
            errorMessage = e.response.data?.error || `Errore Server (${e.response.status})`;
        } else if (e.request) {
            // Request was made but no response received
            console.error("[Reminder] No Response:", e.request);
            errorMessage = "Nessuna risposta dal server. Verifica la connessione.";
        } else {
            // Something happened in setting up the request
            errorMessage = e.message;
        }
        
        alert(`❌ Errore invio promemoria: ${errorMessage}`);
    } finally {
        setIsUpdating(false);
        // Add a small delay before releasing the ref to ensure all events are cleared
        setTimeout(() => {
            isProcessingRef.current = false;
        }, 500);
    }
  };

  const statusConfig = {
      pending: { color: 'bg-yellow-500', text: 'text-yellow-600', label: 'In Attesa', icon: Clock },
      confirmed: { color: 'bg-green-500', text: 'text-green-600', label: 'Confermata', icon: CheckCircle },
      cancelled: { color: 'bg-red-500', text: 'text-red-600', label: 'Annullata', icon: XCircle },
      completed: { color: 'bg-blue-500', text: 'text-blue-600', label: 'Completata', icon: CheckCircle },
  };
  
  const currentStatus = extendedProps.status || 'pending';
  const statusInfo = statusConfig[currentStatus as keyof typeof statusConfig] || statusConfig.pending;
  const StatusIcon = statusInfo.icon;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" style={{ zIndex: 100 }}>
       {/* Backdrop */}
       <div 
         className="absolute inset-0 bg-black bg-opacity-40 backdrop-blur-sm transition-opacity"
         onClick={onClose}
       ></div>

       {/* Modal Card */}
       <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden relative z-10 animate-in fade-in zoom-in duration-200 border border-gray-100">
          
          {/* Header Image / Pattern */}
          <div className={`h-24 w-full ${statusInfo.color} relative overflow-hidden`}>
             <div className="absolute inset-0 bg-white opacity-10" style={{ backgroundImage: 'radial-gradient(circle, #000 1px, transparent 1px)', backgroundSize: '10px 10px' }}></div>
             <div className="absolute -bottom-6 left-6">
                <div className="bg-white p-2 rounded-xl shadow-lg">
                    <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${statusInfo.color} bg-opacity-20`}>
                        <StatusIcon className={`w-8 h-8 ${statusInfo.text}`} />
                    </div>
                </div>
             </div>
             <button 
                  onClick={onClose}
                  className="absolute top-4 right-4 bg-white/20 hover:bg-white/40 text-white p-2 rounded-full backdrop-blur-sm transition-colors"
             >
                  <X size={20} />
             </button>
          </div>

          <div className="pt-12 px-8 pb-8">
             <div className="flex justify-between items-start mb-6">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900 leading-tight">
                    {extendedProps.animalName}
                    </h2>
                    <p className="text-gray-500 text-sm font-medium mt-1">{extendedProps.breed}</p>
                    <p className="text-gray-300 text-[10px] mt-0.5 font-mono select-all">ID: {booking.id}</p>
                </div>
                <div className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${statusInfo.color} bg-opacity-10 ${statusInfo.text} border border-current border-opacity-20`}>
                    {statusInfo.label}
                </div>
             </div>

             <div className="grid grid-cols-2 gap-6 mb-8">
                {/* Date & Time */}
                <div className="col-span-2 sm:col-span-1 space-y-1">
                   <p className="text-xs text-gray-400 uppercase font-semibold tracking-wider">Quando</p>
                   <div className="flex items-center gap-2 text-gray-700 font-medium">
                      <Calendar size={18} className="text-gray-400" />
                      <span className="capitalize">{dateStr}</span>
                   </div>
                   <div className="flex items-center gap-2 text-gray-700 font-medium pl-6">
                      <span className="text-sm bg-gray-100 px-2 py-0.5 rounded text-gray-600">{timeStr}</span>
                      <span className="text-xs text-gray-400">({duration} min)</span>
                   </div>
                </div>

                {/* Service */}
                <div className="col-span-2 sm:col-span-1 space-y-1">
                   <p className="text-xs text-gray-400 uppercase font-semibold tracking-wider">Servizio</p>
                   <div className="flex items-center gap-2 text-gray-700 font-medium">
                      <Scissors size={18} className="text-gray-400" />
                      <span>{extendedProps.service}</span>
                   </div>
                </div>

                {/* Customer */}
                <div className="col-span-2 space-y-1 pt-4 border-t border-gray-100">
                   <p className="text-xs text-gray-400 uppercase font-semibold tracking-wider">Cliente</p>
                   <div className="flex items-center justify-between">
                       <div className="flex items-center gap-3">
                           <div className="bg-gray-100 p-2 rounded-full">
                               <User size={20} className="text-gray-500" />
                           </div>
                           <div>
                               <p className="font-semibold text-gray-900">{extendedProps.customer}</p>
                               <p className="text-sm text-gray-500">{extendedProps.phone}</p>
                           </div>
                       </div>
                       <button className="text-blue-600 hover:text-blue-700 p-2 hover:bg-blue-50 rounded-lg transition-colors" title="Chiama">
                           <Phone size={20} />
                       </button>
                   </div>
                </div>
                
                {/* Notes */}
                {extendedProps.notes && (
                  <div className="col-span-2 mt-2 bg-yellow-50 border border-yellow-100 rounded-lg p-4">
                     <div className="flex items-start gap-2">
                        <FileText size={16} className="text-yellow-600 mt-0.5" />
                        <div>
                            <p className="text-xs font-bold text-yellow-700 uppercase mb-1">Note</p>
                            <p className="text-sm text-yellow-800 italic leading-relaxed">"{extendedProps.notes}"</p>
                        </div>
                     </div>
                  </div>
                )}
             </div>

             {/* Action Bar */}
             <div className="flex flex-col gap-3 pt-6 border-t border-gray-100">
                {/* Status Actions */}
                <div className="flex gap-2 w-full flex-wrap">
                    {currentStatus === 'pending' && (
                        <button 
                            onClick={() => handleStatusUpdate('confirmed')}
                            disabled={isUpdating}
                            className="flex-1 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium shadow-sm transition-all flex items-center justify-center gap-2"
                        >
                            {isUpdating ? <RefreshCw className="animate-spin" size={18}/> : <CheckCircle size={18} />}
                            Conferma
                        </button>
                    )}
                    
                    {currentStatus === 'confirmed' && (
                        <button 
                            onClick={() => handleStatusUpdate('completed')}
                            disabled={isUpdating}
                            className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-sm transition-all flex items-center justify-center gap-2"
                        >
                            {isUpdating ? <RefreshCw className="animate-spin" size={18}/> : <CheckCircle size={18} />}
                            Completa
                        </button>
                    )}

                    {(currentStatus === 'confirmed' || currentStatus === 'cancelled' || currentStatus === 'completed') && (
                         <button 
                            onClick={() => handleStatusUpdate('pending')}
                            disabled={isUpdating}
                            className="flex-1 py-2.5 bg-yellow-500 hover:bg-yellow-600 text-white rounded-lg font-medium shadow-sm transition-all flex items-center justify-center gap-2"
                        >
                            {isUpdating ? <RefreshCw className="animate-spin" size={18}/> : <Clock size={18} />}
                            Metti in Attesa
                        </button>
                    )}

                    {(currentStatus === 'cancelled' || currentStatus === 'completed') && (
                         <button 
                            onClick={() => handleStatusUpdate('confirmed')}
                            disabled={isUpdating}
                            className="flex-1 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium shadow-sm transition-all flex items-center justify-center gap-2"
                        >
                            {isUpdating ? <RefreshCw className="animate-spin" size={18}/> : <CheckCircle size={18} />}
                            Ripristina
                        </button>
                    )}

                    {(currentStatus === 'pending' || currentStatus === 'confirmed') && (
                        <button 
                            onClick={() => handleStatusUpdate('cancelled')}
                            disabled={isUpdating}
                            className="flex-1 py-2.5 bg-white border border-gray-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200 text-gray-700 rounded-lg font-medium transition-all flex items-center justify-center gap-2"
                        >
                            {isUpdating ? <RefreshCw className="animate-spin" size={18}/> : <XCircle size={18} />}
                            Annulla
                        </button>
                    )}
                </div>

                {/* Edit/Delete Actions */}
                <div className="flex justify-between items-center mt-2 pt-2">
                    <button
                        onClick={onDelete}
                        className="text-red-500 hover:text-red-700 text-sm font-medium flex items-center gap-1 px-2 py-1 rounded hover:bg-red-50 transition-colors"
                    >
                        <Trash2 size={14} />
                        Elimina Prenotazione
                    </button>
                    
                    <button
                        onClick={onEdit}
                        className="text-gray-500 hover:text-blue-600 text-sm font-medium flex items-center gap-1 px-2 py-1 rounded hover:bg-gray-100 transition-colors"
                    >
                        <Edit2 size={14} />
                        Modifica Dettagli
                    </button>
                </div>
                
                {/* Manual Resend */}
                <div className="flex justify-center mt-4 gap-4">
                    <button 
                        onClick={handleResendConfirmation}
                        disabled={isUpdating}
                        className="text-xs text-blue-600 hover:text-blue-800 underline disabled:opacity-50"
                    >
                        Reinvia Conferma
                    </button>
                    <button 
                        onClick={handleSendReminder}
                        disabled={isUpdating}
                        className="text-xs text-purple-600 hover:text-purple-800 underline disabled:opacity-50"
                    >
                        Invia Promemoria
                    </button>
                </div>
             </div>
          </div>
       </div>
    </div>
  );
}
