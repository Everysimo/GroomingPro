import React from 'react';

interface DayHeaderProps {
    date: Date;
    viewType: string;
    onClick: (date: Date) => void;
}

export const DayHeader: React.FC<DayHeaderProps> = ({ date, viewType, onClick }) => {
    // Custom header specifically for TimeGrid views (Week/Day) as requested
    // This implements the Google Calendar style with large date numbers and colored "today" circle
    if (viewType === 'timeGridWeek' || viewType === 'timeGridDay') {
        const isToday = date.toDateString() === new Date().toDateString();
        
        return (
            <div 
                className="flex flex-col items-center justify-center py-2 cursor-pointer group w-full focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 rounded-md"
                role="button"
                tabIndex={0}
                aria-label={`Vai alla vista giornaliera per ${date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}`}
                onClick={(e) => {
                    e.stopPropagation(); // Prevent bubbling to default handlers
                    onClick(date);
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        onClick(date);
                    }
                }}
            >
                {/* Weekday Name (e.g., LUN, MAR) */}
                <span className={`text-xs font-semibold mb-1 uppercase tracking-wide ${isToday ? 'text-blue-600' : 'text-gray-500 group-hover:text-gray-700'}`}>
                    {date.toLocaleDateString('it-IT', { weekday: 'short' }).replace('.', '')}
                </span>
                
                {/* Day Number with Circle for Today */}
                <div className={`
                    flex items-center justify-center w-10 h-10 rounded-full transition-all duration-200
                    ${isToday 
                        ? 'bg-blue-600 text-white shadow-lg scale-110 font-bold text-2xl' 
                        : 'text-gray-700 hover:bg-gray-100 font-medium text-xl'}
                `}>
                    {date.getDate()}
                </div>
            </div>
        );
    }
    
    // Fallback for Month view (just show weekday name)
    // We capitalize it to match the style
    return (
        <span className="capitalize text-sm font-semibold text-gray-600">
            {date.toLocaleDateString('it-IT', { weekday: 'short' }).replace('.', '')}
        </span>
    );
};
