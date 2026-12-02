import React, { Fragment, useEffect, useState } from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useNotifications } from '../context/NotificationContext';
import { Menu, Transition } from '@headlessui/react';
import { 
  LayoutDashboard, 
  Calendar as CalendarIcon, 
  Users, 
  Dog, 
  Clock, 
  Ruler, 
  Scissors, 
  Settings, 
  Bell, 
  Plus,
  LogOut,
  Check,
  Sparkles,
  Store
} from 'lucide-react';
import clsx from 'clsx';
import { formatDistanceToNow } from 'date-fns';
import { it } from 'date-fns/locale';
import api from '../api/axios';
import { getAssetUrl } from '../lib/utils';
import { useDynamicBranding } from '../hooks/useDynamicBranding';
import BookingModal from '../components/BookingModal';

const NotificationDropdown = () => {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();

  return (
    <Menu as="div" className="relative ml-3">
      <div>
        <Menu.Button className="p-2 text-gray-400 hover:text-gray-500 relative focus:outline-none">
          <span className="sr-only">View notifications</span>
          <Bell className="h-6 w-6" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-2 block h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
          )}
        </Menu.Button>
      </div>
      <Transition
        as={Fragment}
        enter="transition ease-out duration-100"
        enterFrom="transform opacity-0 scale-95"
        enterTo="transform opacity-100 scale-100"
        leave="transition ease-in duration-75"
        leaveFrom="transform opacity-100 scale-100"
        leaveTo="transform opacity-0 scale-95"
      >
        <Menu.Items className="origin-top-right absolute right-0 mt-2 w-80 rounded-md shadow-lg py-1 bg-white ring-1 ring-black ring-opacity-5 focus:outline-none z-50">
          <div className="px-4 py-2 border-b border-gray-100 flex justify-between items-center">
            <h3 className="text-sm font-semibold text-gray-900">Notifiche</h3>
            {unreadCount > 0 && (
              <button
                onClick={() => markAllAsRead()}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium"
              >
                Segna tutte come lette
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-6 text-center text-gray-500 text-sm">
                Nessuna notifica
              </div>
            ) : (
              notifications.map((notification) => (
                <Menu.Item key={notification.id}>
                  {({ active }) => (
                    <div
                      className={clsx(
                        active ? 'bg-gray-50' : '',
                        !notification.is_read ? 'bg-blue-50/50' : '',
                        'px-4 py-3 border-b border-gray-100 last:border-0 cursor-pointer'
                      )}
                      onClick={() => markAsRead(notification.id)}
                    >
                      <div className="flex justify-between items-start">
                        <p className={clsx("text-sm font-medium", !notification.is_read ? "text-gray-900" : "text-gray-600")}>
                          {notification.title || notification.message}
                        </p>
                        {!notification.is_read && (
                          <span className="h-2 w-2 bg-blue-600 rounded-full mt-1.5"></span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-1 truncate">
                        {notification.message}
                      </p>
                      <p className="text-xs text-gray-400 mt-1">
                        {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true, locale: it })}
                      </p>
                    </div>
                  )}
                </Menu.Item>
              ))
            )}
            <div className="px-4 py-2 bg-gray-50 text-center border-t border-gray-100">
                <Link to="/notifications" className="text-sm text-blue-600 hover:text-blue-800 font-medium block">
                    Vedi tutte le notifiche
                </Link>
            </div>
          </div>
        </Menu.Items>
      </Transition>
    </Menu>
  );
};

const DashboardLayout = () => {
  const { user, logout, updateStoreSettings } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  
  // Enable dynamic branding
  useDynamicBranding();

  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);

  useEffect(() => {
    // Fetch store settings on mount to ensure we have the latest
    const fetchSettings = async () => {
      try {
        const response = await api.get('/store-settings');
        updateStoreSettings(response.data);
      } catch (error) {
        console.error("Failed to fetch store settings in layout", error);
      }
    };
    if (user && !user.store_settings) {
        fetchSettings();
    }
  }, [user, updateStoreSettings]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const mainNavigation = user?.role === 'system_admin' ? [
    { name: 'Tolettatori', href: '/system/groomers', icon: Users },
  ] : [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Nuova Prenotazione', href: '/booking/new', icon: Plus },
    { name: 'Appuntamenti', href: '/appointments', icon: CalendarIcon },
    { name: 'Clienti', href: '/customers', icon: Users },
    { name: 'Notifiche', href: '/notifications', icon: Bell },
  ];

  const configNavigation = user?.role === 'system_admin' ? [] : [
    { name: 'Disponibilità', href: '/availability', icon: Clock },
    { name: 'Servizi', href: '/services', icon: Sparkles },
    { name: 'Tipi Animali', href: '/animals', icon: Dog },
    { name: 'Taglie', href: '/sizes', icon: Ruler },
    { name: 'Tipi Pelo', href: '/fur-types', icon: Scissors },
    { name: 'Matrice Tempi', href: '/service-matrix', icon: Settings },
  ];

  const NavItem = ({ item }: { item: any }) => {
    // Basic matching: if path starts with item.href (except for root/dashboard edge cases if needed)
    // For now strict equality or startsWith for sub-routes
    const isActive = location.pathname === item.href || (item.href !== '/dashboard' && location.pathname.startsWith(item.href));
    
    return (
      <Link
        to={item.href}
        className={clsx(
          isActive
            ? 'bg-blue-50 text-blue-600'
            : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900',
          'group flex items-center px-3 py-2 text-sm font-medium rounded-md mx-2 transition-colors'
        )}
      >
        <item.icon
          className={clsx(
            isActive ? 'text-blue-600' : 'text-gray-400 group-hover:text-gray-500',
            'mr-3 flex-shrink-0 h-5 w-5'
          )}
          aria-hidden="true"
        />
        {item.name}
      </Link>
    );
  };

  const storeName = user?.store_settings?.store_name || "GroomMe";
  const storeLogo = user?.store_settings?.store_logo_url;

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <div className="hidden md:flex md:w-64 md:flex-col bg-white border-r border-gray-200">
        <div className="flex flex-col flex-grow pt-5 overflow-y-auto">
          {/* Logo */}
          <div className="flex items-center flex-shrink-0 px-6 mb-8">
            <div className="mr-3 h-10 w-10 flex items-center justify-center rounded-lg overflow-hidden bg-blue-600">
               {storeLogo ? (
                   <img src={getAssetUrl(storeLogo)} alt="Logo" className="h-full w-full object-cover" />
               ) : (
                   <img src="/logo.png" alt="GroomMe" className="h-full w-full object-cover" />
               )}
            </div>
            <div className="overflow-hidden">
                <h1 className="text-lg font-bold text-gray-900 leading-none truncate" title={storeName}>{storeName}</h1>
                <span className="text-xs text-gray-500 font-medium">Admin Console</span>
            </div>
          </div>

          {/* Navigation */}
          <div className="flex-1 flex flex-col space-y-8">
            <nav className="space-y-1">
              {mainNavigation.map((item) => (
                <NavItem key={item.name} item={item} />
              ))}
            </nav>

            {configNavigation.length > 0 && (
              <div className="space-y-1">
                <h3 className="px-5 text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  Configurazione
                </h3>
                {configNavigation.map((item) => (
                  <NavItem key={item.name} item={item} />
                ))}
              </div>
            )}
          </div>

          {/* Bottom Section: Settings & Profile */}
          <div className="flex-shrink-0 border-t border-gray-200 p-4 space-y-4">
             <Link
                to="/settings"
                className={clsx(
                  location.pathname === '/settings' ? 'text-blue-600' : 'text-gray-600 hover:text-gray-900',
                  'group flex items-center px-3 text-sm font-medium'
                )}
              >
                <Settings className="mr-3 h-5 w-5 text-gray-400" />
                Impostazioni
              </Link>
            
            <div className="flex items-center pt-4">
              <div className="flex-shrink-0">
                <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold uppercase">
                  {user?.username ? user.username.substring(0, 2) : 'AD'}
                </div>
              </div>
              <div className="ml-3 overflow-hidden">
                <p className="text-sm font-medium text-gray-900 truncate">{user?.username || 'Admin'}</p>
                <button 
                    className="flex items-center text-xs text-gray-500 cursor-pointer hover:text-red-500 mt-0.5" 
                    onClick={handleLogout}
                >
                   <LogOut className="h-3 w-3 mr-1" />
                   Sign out
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Wrapper */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Top Header */}
        <header className="bg-white border-b border-gray-200 h-16 flex items-center justify-end px-8 shadow-sm z-10">
            {/* Right Actions */}
            <div className="flex items-center space-x-4 ml-4">
                <NotificationDropdown />
                {user?.role !== 'system_admin' && (
                    <button 
                        onClick={() => setIsBookingModalOpen(true)}
                        className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-lg shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                    >
                        <Plus className="h-5 w-5 mr-2" />
                        Nuova Prenotazione
                    </button>
                )}
            </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto bg-white p-8">
            <Outlet />
        </main>
      </div>

      <BookingModal 
        isOpen={isBookingModalOpen} 
        onClose={() => setIsBookingModalOpen(false)} 
        onSuccess={() => {
            setIsBookingModalOpen(false);
            // Optional: refresh data if needed, but components should handle their own refresh via context/query invalidation
            window.location.reload(); // Simple brute force refresh for now, or we can use a better way if context is available
        }} 
      />
    </div>
  );
};

export default DashboardLayout;
