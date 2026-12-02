import { useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { getAssetUrl } from '../lib/utils';

export const useDynamicBranding = () => {
  const { user } = useAuthStore();
  const settings = user?.store_settings;

  useEffect(() => {
    // 1. Update Document Title
    const appName = settings?.store_name || 'GroomMe';
    document.title = appName;

    // 2. Update Favicon
    if (settings?.store_logo_url) {
      const link: HTMLLinkElement | null = document.querySelector("link[rel~='icon']");
      if (link) {
        link.href = getAssetUrl(settings.store_logo_url);
      } else {
        // Create if not exists (though usually it does in index.html)
        const newLink = document.createElement('link');
        newLink.rel = 'icon';
        newLink.href = getAssetUrl(settings.store_logo_url);
        document.head.appendChild(newLink);
      }
    } else {
      // Reset to default if no logo (optional, depends on preference)
      // Assuming /favicon.svg is the default
      const link: HTMLLinkElement | null = document.querySelector("link[rel~='icon']");
      if (link) {
        link.href = '/logo.png';
      }
    }
  }, [settings?.store_name, settings?.store_logo_url]);
};
