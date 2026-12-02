import React, { useState } from 'react';
import { 
    CheckCircle, 
    Clock, 
    XCircle, 
    CheckCheck, 
    MoreHorizontal,
    Loader2,
    Calendar,
    X
} from 'lucide-react';

interface BookingCardProps {
    eventInfo: any;
    onClick: (e: React.MouseEvent) => void;
    onStatusChange?: (id: string, newStatus: string) => Promise<void>;
}

export const BookingCard: React.FC<BookingCardProps> = ({ eventInfo, onClick, onStatusChange }) => {
    const { extendedProps } = eventInfo.event;
    const [isLoading, setIsLoading] = useState(false);
    const [showActions, setShowActions] = useState(false);

    // Handle Closure Events
    if (extendedProps.type === 'closure') {
        return (
            <div className="h-full w-full flex flex-col items-center justify-center text-gray-500 font-medium uppercase tracking-wider text-center p-2 bg-gray-100 rounded-lg border border-gray-200">
                <div className="font-bold text-xs">CHIUSO</div>
                {extendedProps.notes && <div className="text-[10px] mt-0.5 leading-tight">{extendedProps.notes}</div>}
            </div>
        );
    }
    
    // Handle Closure Gap Events
    if (extendedProps.type === 'closure_gap') {
        return (
            <div className="h-full w-full flex items-center justify-center text-gray-500 text-[10px] font-medium uppercase tracking-wider opacity-75">
                {eventInfo.event.title}
            </div>
        );
    }

    const status = extendedProps.status || 'pending';
    const serviceColor = extendedProps.serviceColor || '#3B82F6';

    // Status Configuration
    const statusConfig: Record<string, {
        icon: React.ElementType,
        color: string,
        bgOpacity: string,
        borderStyle: string,
        opacity: number,
        label: string
    }> = {
        pending: {
            icon: Clock,
            color: 'text-yellow-600',
            bgOpacity: '20', // ~12%
            borderStyle: 'dashed',
            opacity: 0.9,
            label: 'In Attesa'
        },
        confirmed: {
            icon: CheckCircle,
            color: 'text-green-600',
            bgOpacity: '30', // ~18%
            borderStyle: 'solid',
            opacity: 1,
            label: 'Confermata'
        },
        cancelled: {
            icon: XCircle,
            color: 'text-red-600',
            bgOpacity: '10', // ~6%
            borderStyle: 'solid', // Maybe dotted?
            opacity: 0.7,
            label: 'Annullata'
        },
        completed: {
            icon: CheckCheck,
            color: 'text-blue-600',
            bgOpacity: '10',
            borderStyle: 'solid',
            opacity: 0.8,
            label: 'Completata'
        }
    };

    const config = statusConfig[status] || statusConfig.pending;
    const StatusIcon = config.icon;
    
    // Background Color Logic
    // If completed/cancelled, use gray scale to reduce dominance? 
    // User requested: "Mantieni i colori già esistenti per identificare il tipo di servizio, ma riduci la loro dominanza"
    // So we use serviceColor with low opacity as background.
    const bgColor = serviceColor.length === 7 ? `${serviceColor}${config.bgOpacity}` : '#eff6ff';

    const handleAction = async (e: React.MouseEvent, action: string) => {
        e.stopPropagation();
        if (!onStatusChange) return;
        
        setIsLoading(true);
        setShowActions(false);
        try {
            await onStatusChange(eventInfo.event.id, action);
        } catch (error) {
            console.error("Failed to update status", error);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div 
            onClick={(e) => {
                // Remove stopPropagation here to let FullCalendar handle selection state if needed
                // But we need to ensure our parent's onClick (handleEventClick) is fired.
                // Since our parent wrapper in Dashboard passes onClick which CALLS handleEventClick,
                // we should just execute it.
                
                // If showActions is true (hovering), we might want to prioritize actions, 
                // but usually clicking the card body should open details regardless of hover state
                // unless clicking specifically on an action button.
                
                // Action buttons have their own stopPropagation.
                onClick(e);
            }}
            onMouseEnter={() => setShowActions(true)}
            onMouseLeave={() => setShowActions(false)}
            style={{ 
                borderLeftColor: serviceColor, 
                backgroundColor: bgColor,
                borderLeftWidth: '4px',
                borderLeftStyle: config.borderStyle as any,
                opacity: config.opacity
            }}
            className={`h-full w-full p-1.5 rounded-lg shadow-sm overflow-hidden flex flex-col justify-start cursor-pointer hover:shadow-md transition-all relative group`}
            role="button"
            aria-label={`Prenotazione per ${extendedProps.customer}, stato ${config.label}`}
        >
            {/* Header: Customer + Status */}
            <div className="flex justify-between items-start mb-0.5 pointer-events-none">
                <span className="font-bold text-gray-900 text-xs leading-tight break-words pr-1 truncate">
                    {extendedProps.customer}
                </span>
                <div className="flex items-center space-x-1 flex-shrink-0">
                    {isLoading ? (
                        <Loader2 className="h-3 w-3 animate-spin text-gray-500" />
                    ) : (
                        <StatusIcon className={`h-3 w-3 ${config.color}`} />
                    )}
                </div>
            </div>
            
            {/* Body: Animal & Breed */}
            <div className="text-[10px] text-gray-700 leading-tight pointer-events-none truncate mb-0.5">
                <span className="font-medium">{extendedProps.animalName}</span>
                {extendedProps.breed && <span className="text-gray-500 ml-1">({extendedProps.breed})</span>}
            </div>
            
            {/* Body: Service */}
            <div className="text-[10px] text-gray-600 leading-tight pointer-events-none truncate">
                {extendedProps.service}
            </div>
            
            {/* Footer: Time & Quick Actions */}
            <div className="mt-auto flex items-center justify-between pt-1">
                <span className="text-[10px] text-gray-500 font-medium pointer-events-none">
                    {eventInfo.timeText}
                </span>

                {/* Quick Actions (Hover Only) */}
                {showActions && !isLoading && onStatusChange && (
                    <div className="flex space-x-1 animate-in fade-in zoom-in duration-200">
                        {status === 'pending' && (
                            <button 
                                onClick={(e) => handleAction(e, 'confirmed')}
                                className="p-0.5 bg-green-100 hover:bg-green-200 rounded text-green-700 transition-colors"
                                title="Conferma"
                            >
                                <CheckCircle size={12} />
                            </button>
                        )}
                        {status === 'confirmed' && (
                            <button 
                                onClick={(e) => handleAction(e, 'completed')}
                                className="p-0.5 bg-blue-100 hover:bg-blue-200 rounded text-blue-700 transition-colors"
                                title="Completa"
                            >
                                <CheckCheck size={12} />
                            </button>
                        )}
                        {(status === 'pending' || status === 'confirmed') && (
                            <button 
                                onClick={(e) => handleAction(e, 'cancelled')}
                                className="p-0.5 bg-red-100 hover:bg-red-200 rounded text-red-700 transition-colors"
                                title="Annulla"
                            >
                                <X size={12} />
                            </button>
                        )}
                        {/* Add more actions if needed */}
                    </div>
                )}
            </div>
        </div>
    );
};
