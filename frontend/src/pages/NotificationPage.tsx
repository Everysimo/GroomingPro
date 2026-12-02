import React, { useEffect, useState } from 'react';
import { useNotifications, Notification } from '../context/NotificationContext';
import { format } from 'date-fns';
import { it } from 'date-fns/locale';
import { CheckCheck, Trash2, Filter, Search, Bell, Calendar, Info, AlertTriangle } from 'lucide-react';

const NotificationPage = () => {
  const { 
    notifications, 
    unreadCount, 
    markAsRead, 
    markAllAsRead, 
    archiveNotification, 
    fetchNotifications,
    loading 
  } = useNotifications();

  const [filterType, setFilterType] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  
  useEffect(() => {
      fetchNotifications(1, filterType === 'all' ? '' : filterType);
  }, [filterType]);

  const filteredNotifications = notifications.filter(n => {
      if (filterType !== 'all' && n.type !== filterType) return false;
      if (searchTerm) {
          const term = searchTerm.toLowerCase();
          return n.title.toLowerCase().includes(term) || n.message.toLowerCase().includes(term);
      }
      return true;
  });

  const getIcon = (type: string) => {
      switch (type) {
          case 'new_booking': return <Calendar className="text-blue-500" />;
          case 'confirmation': return <CheckCheck className="text-green-500" />;
          case 'cancellation': return <Trash2 className="text-red-500" />;
          case 'modification': return <Calendar className="text-yellow-500" />;
          case 'reminder': return <Bell className="text-purple-500" />;
          case 'error': return <AlertTriangle className="text-red-600" />;
          default: return <Info className="text-gray-500" />;
      }
  };

  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Centro Notifiche</h1>
        <div className="flex space-x-2">
            <button 
                onClick={() => markAllAsRead()}
                className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors flex items-center"
            >
                <CheckCheck className="w-4 h-4 mr-2" /> Segna tutte come lette
            </button>
        </div>
      </div>

      {/* Stats / Dashboard */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <div className="text-gray-500 text-sm">Non lette</div>
            <div className="text-2xl font-bold text-blue-600">{unreadCount}</div>
        </div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <div className="text-gray-500 text-sm">Totali</div>
            <div className="text-2xl font-bold text-gray-800">{notifications.length}</div>
        </div>
        {/* More stats could go here */}
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 mb-6 flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="flex items-center space-x-2 w-full md:w-auto">
            <Filter className="text-gray-400 w-5 h-5" />
            <select 
                value={filterType} 
                onChange={(e) => setFilterType(e.target.value)}
                className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
                <option value="all">Tutte le categorie</option>
                <option value="new_booking">Nuove Prenotazioni</option>
                <option value="confirmation">Conferme</option>
                <option value="cancellation">Cancellazioni</option>
                <option value="modification">Modifiche</option>
                <option value="reminder">Promemoria</option>
            </select>
        </div>

        <div className="relative w-full md:w-64">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input 
                type="text" 
                placeholder="Cerca notifiche..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
        </div>
      </div>

      {/* List */}
      <div className="space-y-3">
        {loading && <div className="text-center py-4 text-gray-500">Caricamento...</div>}
        
        {!loading && filteredNotifications.length === 0 && (
            <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-200">
                <Bell className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <h3 className="text-lg font-medium text-gray-900">Nessuna notifica</h3>
                <p className="text-gray-500">Non hai nuove notifiche da leggere.</p>
            </div>
        )}

        {filteredNotifications.map((notif) => (
            <div 
                key={notif.id} 
                className={`bg-white p-4 rounded-xl shadow-sm border-l-4 transition-all hover:shadow-md ${
                    notif.is_read ? 'border-gray-200 opacity-75' : 'border-blue-500'
                }`}
            >
                <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-4">
                        <div className={`p-2 rounded-full ${notif.is_read ? 'bg-gray-100' : 'bg-blue-50'}`}>
                            {getIcon(notif.type)}
                        </div>
                        <div>
                            <div className="flex items-center space-x-2">
                                <h4 className={`text-sm font-semibold ${notif.is_read ? 'text-gray-700' : 'text-gray-900'}`}>
                                    {notif.title}
                                </h4>
                                {!notif.is_read && (
                                    <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-full">
                                        Nuova
                                    </span>
                                )}
                            </div>
                            <p className="text-sm text-gray-600 mt-1">{notif.message}</p>
                            <div className="text-xs text-gray-400 mt-2 flex items-center">
                                {format(new Date(notif.created_at), 'd MMMM yyyy HH:mm', { locale: it })}
                                {notif.link && (
                                    <a href={notif.link} className="ml-3 text-blue-500 hover:underline">
                                        Vedi dettagli
                                    </a>
                                )}
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center space-x-2">
                        {!notif.is_read && (
                            <button 
                                onClick={() => markAsRead(notif.id)}
                                className="p-2 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-full transition-colors"
                                title="Segna come letta"
                            >
                                <CheckCheck className="w-4 h-4" />
                            </button>
                        )}
                        <button 
                            onClick={() => archiveNotification(notif.id)}
                            className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                            title="Archivia"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>
        ))}
      </div>
    </div>
  );
};

export default NotificationPage;
