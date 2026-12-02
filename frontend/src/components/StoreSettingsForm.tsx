import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import api from '../api/axios';
import { Store, Upload, MapPin, Phone, Mail, FileText, Image as ImageIcon } from 'lucide-react';
import { getAssetUrl } from '../lib/utils';

const StoreSettingsForm: React.FC = () => {
  const { user, updateStoreSettings } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [previewLogo, setPreviewLogo] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);

  const [formData, setFormData] = useState({
    store_name: '',
    store_description: '',
    store_address: '',
    store_phone: '',
    store_email: '',
    store_logo_url: '',
    is_whatsapp_enabled: true,
    is_telegram_enabled: true,
    is_sms_enabled: true
  });

  useEffect(() => {
    // Fetch store settings on mount if not available or to refresh
    const fetchSettings = async () => {
      try {
        const response = await api.get('/store-settings');
        const settings = response.data;
        updateStoreSettings(settings);
        setFormData({
          store_name: settings.store_name || '',
          store_description: settings.store_description || '',
          store_address: settings.store_address || '',
          store_phone: settings.store_phone || '',
          store_email: settings.store_email || '',
          store_logo_url: settings.store_logo_url || '',
          is_whatsapp_enabled: settings.is_whatsapp_enabled ?? true,
          is_telegram_enabled: settings.is_telegram_enabled ?? true,
          is_sms_enabled: settings.is_sms_enabled ?? true
        });
        if (settings.store_logo_url) {
            setPreviewLogo(getAssetUrl(settings.store_logo_url));
        }
      } catch (error) {
        console.error("Failed to fetch store settings", error);
      }
    };
    
    fetchSettings();
  }, [updateStoreSettings]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData({ ...formData, [name]: checked });
    } else {
      setFormData({ ...formData, [name]: value });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setMessage({ type: 'error', text: 'Il file è troppo grande (max 5MB)' });
        return;
      }
      if (!['image/jpeg', 'image/png', 'image/svg+xml'].includes(file.type)) {
         setMessage({ type: 'error', text: 'Formato non supportato. Usa JPG, PNG o SVG.' });
         return;
      }

      // Create preview
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewLogo(reader.result as string);
      };
      reader.readAsDataURL(file);
      
      // Store file in state for upload
      setLogoFile(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      const data = new FormData();
    data.append('store_name', formData.store_name);
    data.append('store_description', formData.store_description);
    data.append('store_address', formData.store_address);
    data.append('store_phone', formData.store_phone);
    data.append('store_email', formData.store_email);
    data.append('is_whatsapp_enabled', formData.is_whatsapp_enabled.toString());
    data.append('is_telegram_enabled', formData.is_telegram_enabled.toString());
    data.append('is_sms_enabled', formData.is_sms_enabled.toString());
      
      if (logoFile) {
        data.append('logo', logoFile);
      }

      const response = await api.put('/store-settings', data, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      
      updateStoreSettings(response.data);
      setMessage({ type: 'success', text: 'Impostazioni negozio aggiornate con successo' });
      
      // Update preview immediately
      if (response.data.store_logo_url) {
        setPreviewLogo(getAssetUrl(response.data.store_logo_url));
      }
    } catch (error: any) {
      console.error("Update store settings error:", error);
      const errorMsg = error.response?.data?.msg || 'Errore durante l\'aggiornamento';
      setMessage({ type: 'error', text: errorMsg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <h2 className="text-lg font-semibold flex items-center gap-2 mb-4">
        <Store className="w-5 h-5 text-purple-600" />
        Configurazione Negozio
      </h2>
      
      {message && (
        <div className={`p-3 rounded-lg mb-4 text-sm ${
          message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
        }`}>
          {message.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Logo Upload */}
        <div className="flex items-start gap-6">
            <div className="w-32 h-32 bg-gray-100 rounded-lg border-2 border-dashed border-gray-300 flex items-center justify-center overflow-hidden relative group">
                {previewLogo ? (
                    <img src={previewLogo} alt="Logo Preview" className="w-full h-full object-contain" />
                ) : (
                    <ImageIcon className="w-8 h-8 text-gray-400" />
                )}
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <label htmlFor="logo-upload" className="cursor-pointer text-white text-xs font-medium p-2">
                        Cambia
                    </label>
                </div>
            </div>
            <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">Logo Negozio</label>
                <input 
                    id="logo-upload"
                    type="file" 
                    accept="image/png, image/jpeg, image/svg+xml"
                    className="hidden"
                    onChange={handleFileChange}
                />
                <label 
                    htmlFor="logo-upload"
                    className="inline-block px-4 py-2 bg-purple-50 text-purple-700 rounded-lg cursor-pointer hover:bg-purple-100 font-medium text-sm transition-colors"
                >
                    Carica Logo
                </label>
                <p className="text-xs text-gray-500 mt-2">Max 5MB. Formati supportati: PNG, JPG, SVG.</p>
            </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nome Negozio</label>
              <div className="relative">
                <Store className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" />
                <input
                  type="text"
                  name="store_name"
                  value={formData.store_name}
                  onChange={handleChange}
                  className="pl-10 w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  placeholder="Il mio negozio"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email Contatto</label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" />
                <input
                  type="email"
                  name="store_email"
                  value={formData.store_email}
                  onChange={handleChange}
                  className="pl-10 w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  placeholder="info@negozio.it"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Telefono</label>
              <div className="relative">
                <Phone className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" />
                <input
                  type="text"
                  name="store_phone"
                  value={formData.store_phone}
                  onChange={handleChange}
                  className="pl-10 w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  placeholder="+39 123 456 7890"
                />
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Indirizzo</label>
              <div className="relative">
                <MapPin className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" />
                <input
                  type="text"
                  name="store_address"
                  value={formData.store_address}
                  onChange={handleChange}
                  className="pl-10 w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  placeholder="Via Roma 1, Milano"
                />
              </div>
            </div>
        </div>

        <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Descrizione</label>
            <div className="relative">
                <FileText className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                <textarea
                    name="store_description"
                    value={formData.store_description}
                    onChange={handleChange}
                    rows={4}
                    className="pl-10 w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="Descrivi la tua attività..."
                />
            </div>
        </div>

        <div className="border-t pt-6 mt-6 space-y-4">
          <h3 className="text-md font-semibold text-gray-800 mb-4 flex items-center gap-2">
            Canali di Comunicazione
          </h3>
          
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-100">
            <div>
              <p className="font-medium text-gray-800 flex items-center gap-2">
                <svg className="w-5 h-5 text-green-600" fill="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
                WhatsApp
              </p>
              <p className="text-sm text-gray-500">Abilita le notifiche via WhatsApp per i clienti</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                name="is_whatsapp_enabled"
                className="sr-only peer" 
                checked={formData.is_whatsapp_enabled}
                onChange={handleChange}
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
            </label>
          </div>

          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-100">
            <div>
              <p className="font-medium text-gray-800 flex items-center gap-2">
                <svg className="w-5 h-5 text-blue-500" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.446 1.394c-.14.18-.357.295-.548.295l.189-2.65 4.833-4.36c.212-.188-.046-.293-.327-.098l-5.976 3.76-2.573-.804c-.56-.176-.572-.56.117-.822l10.05-3.876c.465-.184.86.112.735.883z"/>
                </svg>
                Telegram
              </p>
              <p className="text-sm text-gray-500">Abilita le notifiche via Telegram per i clienti</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                name="is_telegram_enabled"
                className="sr-only peer" 
                checked={formData.is_telegram_enabled}
                onChange={handleChange}
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
            </label>
          </div>

          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-100">
            <div>
              <p className="font-medium text-gray-800 flex items-center gap-2">
                <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                SMS
              </p>
              <p className="text-sm text-gray-500">Abilita le notifiche via SMS per i clienti</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                name="is_sms_enabled"
                className="sr-only peer" 
                checked={formData.is_sms_enabled}
                onChange={handleChange}
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
            </label>
          </div>
        </div>

        <div className="flex justify-end pt-4">
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium transition-colors disabled:opacity-50"
          >
            {loading ? 'Salvataggio...' : 'Salva Impostazioni'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default StoreSettingsForm;
