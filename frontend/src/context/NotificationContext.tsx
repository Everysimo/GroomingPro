import React, { createContext, useContext, useEffect, useState, ReactNode, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import axios from 'axios';

// Backend Notification Model
export interface Notification {
  id: number;
  recipient_id: number | null;
  booking_id: number | null;
  type: string; // new_booking, confirmation, etc.
  title: string;
  message: string;
  is_read: boolean;
  is_archived: boolean;
  created_at: string;
  link: string | null;
  metadata: any;
}

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  
  // Actions
  markAsRead: (id: number) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  archiveNotification: (id: number) => Promise<void>;
  fetchNotifications: (page?: number, type?: string) => Promise<void>;
  
  // Socket
  socket: Socket | null;
  isConnected: boolean;
  
  // Settings (Legacy/Enhanced)
  customSound: string;
  setCustomSound: (url: string) => void;
  customIcon: string;
  setCustomIcon: (url: string) => void;
  
  // Local Toasts (Legacy compatibility)
  addNotification: (notification: { message: string, type?: 'success' | 'error' | 'info' | 'warning' }) => void;
  
  // Permissions
  requestNotificationPermission: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};

export const NotificationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  
  const [customSound, setCustomSoundState] = useState(localStorage.getItem('notificationSound') || '/notification.mp3');
  const [customIcon, setCustomIconState] = useState(localStorage.getItem('notificationIcon') || '/logo.png');

  const setCustomSound = (url: string) => {
    setCustomSoundState(url);
    localStorage.setItem('notificationSound', url);
  };

  const setCustomIcon = (url: string) => {
    setCustomIconState(url);
    localStorage.setItem('notificationIcon', url);
  };

  const requestNotificationPermission = async () => {
    if ('Notification' in window && Notification.permission !== 'granted') {
      await Notification.requestPermission();
    }
  };

  // Audio Ref
  const audioRef = useRef<HTMLAudioElement | null>(null);
  
  useEffect(() => {
      audioRef.current = new Audio(customSound);
  }, [customSound]);

  const playSound = () => {
      if (audioRef.current) {
          audioRef.current.play().catch(e => console.warn("Audio play failed", e));
      }
  };

  // Socket Connection
  useEffect(() => {
    const apiUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000';
    // Clean URL for socket.io (remove /api if present)
    let socketUrl = apiUrl.replace(/\/api\/?$/, ''); 
    
    // Force local socket if running on localhost to avoid mix-ups
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        socketUrl = 'http://127.0.0.1:5000';
    }
    
    console.log('[Socket] Connecting to:', socketUrl);
    
    const newSocket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });
    setSocket(newSocket);

    // Initial Fetch
    fetchNotifications();
    fetchUnreadCount();

    newSocket.on('connect', () => {
      console.log('✅ Socket connected');
      setIsConnected(true);
    });

    newSocket.on('disconnect', () => {
      console.log('❌ Socket disconnected');
      setIsConnected(false);
    });

    // Listen for new_notification
    newSocket.on('new_notification', (data: Notification) => {
      console.log('🔔 New notification:', data);
      
      setNotifications(prev => [data, ...prev]);
      setUnreadCount(prev => prev + 1);
      playSound();
      
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(data.title, {
            body: data.message,
            icon: customIcon
        });
      }
    });
    
    // Legacy support: if backend still emits 'new_booking' (it shouldn't, but just in case)
    newSocket.on('new_booking', (data: any) => {
         // Transform to new format locally if needed, or ignore if we replaced all backend emits
         console.log('Received legacy new_booking event', data);
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  const fetchNotifications = async (page = 1, type = '') => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      if (!token) return;

      const res = await axios.get(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'}/api/notifications/`, {
        params: { page, type, is_archived: false },
        headers: { Authorization: `Bearer ${token}` }
      });
      
      if (page === 1) {
        setNotifications(res.data.notifications);
      } else {
        setNotifications(prev => [...prev, ...res.data.notifications]);
      }
    } catch (error) {
      console.error("Failed to fetch notifications", error);
    } finally {
        setLoading(false);
    }
  };

  const fetchUnreadCount = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) return;
        const res = await axios.get(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'}/api/notifications/unread-count`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        setUnreadCount(res.data.count);
      } catch (e) {
          console.error(e);
      }
  };

  const markAsRead = async (id: number) => {
    try {
        const token = localStorage.getItem('token');
        await axios.post(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'}/api/notifications/${id}/read`, {}, {
            headers: { Authorization: `Bearer ${token}` }
        });
        
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (e) {
        console.error(e);
    }
  };

  const markAllAsRead = async () => {
      try {
        const token = localStorage.getItem('token');
        await axios.post(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'}/api/notifications/read-all`, {}, {
            headers: { Authorization: `Bearer ${token}` }
        });
        
        setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
        setUnreadCount(0);
    } catch (e) {
        console.error(e);
    }
  };

  const archiveNotification = async (id: number) => {
      try {
        const token = localStorage.getItem('token');
        await axios.post(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'}/api/notifications/${id}/archive`, {}, {
            headers: { Authorization: `Bearer ${token}` }
        });
        
        setNotifications(prev => prev.filter(n => n.id !== id));
    } catch (e) {
        console.error(e);
    }
  };
  
  const addNotification = (notification: { message: string, type?: 'success' | 'error' | 'info' | 'warning' }) => {
      // Implement a toast system or just log for now if no UI component exists
      console.log(`[Toast ${notification.type}]: ${notification.message}`);
      // Ideally, we push to a separate 'toasts' state if we want to show ephemeral alerts
      // For now, we can create a local notification so it appears in the list (as user requested system-wide notifications)
      // But toasts are usually ephemeral.
      // Let's create a local notification for the list to be consistent with old behavior?
      // Old behavior: setNotifications((prev) => [newNotification, ...prev]);
      // Let's do that for now.
      
      const newNotification: Notification = {
        id: Date.now(), // Temp ID
        recipient_id: null,
        booking_id: null,
        type: notification.type || 'info',
        title: notification.type === 'error' ? 'Errore' : 'Avviso',
        message: notification.message,
        is_read: false,
        is_archived: false,
        created_at: new Date().toISOString(),
        link: null,
        metadata: {}
      };
      setNotifications(prev => [newNotification, ...prev]);
  };

  return (
    <NotificationContext.Provider value={{
      notifications,
      unreadCount,
      loading,
      markAsRead,
      markAllAsRead,
      archiveNotification,
      fetchNotifications,
      socket,
      isConnected,
      customSound,
      setCustomSound,
      customIcon,
      setCustomIcon,
      addNotification,
      requestNotificationPermission
    }}>
      {children}
    </NotificationContext.Provider>
  );
};
