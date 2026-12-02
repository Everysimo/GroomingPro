import React, { useEffect, useState } from 'react';
import { useServiceStore } from '../store/serviceStore';
import { Info, Clock, CheckCircle, XCircle, CheckCheck } from 'lucide-react';

const CalendarLegend: React.FC = () => {
  const { services, fetchServices } = useServiceStore();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    fetchServices();
  }, [fetchServices]);

  const activeServices = services.filter(s => s.is_active);

  if (activeServices.length === 0) return null;

  return (
    <div 
      className="fixed bottom-6 right-6 z-[60] flex flex-col items-end"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      {isOpen && (
        <div className="mb-3 bg-white rounded-lg shadow-xl border border-gray-100 p-4 w-72 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
            Legenda Servizi & Stato
          </h3>
          
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {activeServices.map(service => (
                <div key={service.id} className="flex items-center bg-gray-50 rounded-full px-2 py-1 border border-gray-100">
                  <span 
                    className="w-2.5 h-2.5 rounded-full mr-2 shadow-sm" 
                    style={{ backgroundColor: service.color }}
                  />
                  <span className="text-xs text-gray-600 font-medium">{service.name}</span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-gray-100 flex flex-col gap-2">
              <div className="flex items-center">
                <div className="w-5 h-5 rounded border-l-4 border-l-blue-500 border-gray-200 bg-blue-50 mr-2 flex items-center justify-center">
                   <Clock className="w-3 h-3 text-yellow-600" />
                </div>
                <span className="text-xs text-gray-600">In Attesa (Bordo tratteggiato)</span>
              </div>
              <div className="flex items-center">
                <div className="w-5 h-5 rounded border-l-4 border-l-blue-500 border-gray-200 bg-blue-50 mr-2 flex items-center justify-center">
                   <CheckCircle className="w-3 h-3 text-green-600" />
                </div>
                <span className="text-xs text-gray-600">Confermata</span>
              </div>
              <div className="flex items-center">
                <div className="w-5 h-5 rounded border-l-4 border-l-blue-500 border-gray-200 bg-blue-50 mr-2 flex items-center justify-center">
                   <XCircle className="w-3 h-3 text-red-600" />
                </div>
                <span className="text-xs text-gray-600">Annullata</span>
              </div>
              <div className="flex items-center">
                <div className="w-5 h-5 rounded border-l-4 border-l-blue-500 border-gray-200 bg-blue-50 mr-2 flex items-center justify-center">
                   <CheckCheck className="w-3 h-3 text-blue-600" />
                </div>
                <span className="text-xs text-gray-600">Completata</span>
              </div>
            </div>
          </div>
        </div>
      )}
      
      <button 
        className={`w-10 h-10 rounded-full shadow-lg border flex items-center justify-center transition-all duration-200 ${
          isOpen 
            ? 'bg-blue-600 border-blue-600 text-white rotate-12' 
            : 'bg-white border-gray-200 text-gray-600 hover:text-blue-600 hover:border-blue-300'
        }`}
      >
        <Info size={20} />
      </button>
    </div>
  );
};

export default CalendarLegend;
