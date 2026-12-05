import { useEffect } from 'react';
import { BrandingSettings } from '../types/oem';

export function usePWAManifestSync(branding: BrandingSettings) {
  useEffect(() => {
    const iconUrl = branding.mobileLogo || branding.logoLight || '/icon.svg';

    // 1. Update apple-touch-icon for iOS Safari home screen installation
    let appleTouchLink = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement;
    if (!appleTouchLink) {
      appleTouchLink = document.createElement('link');
      appleTouchLink.rel = 'apple-touch-icon';
      document.head.appendChild(appleTouchLink);
    }
    appleTouchLink.href = iconUrl;

    // 2. Update favicon / main icon
    let iconLink = document.querySelector('link[rel="icon"]') as HTMLLinkElement;
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.href = iconUrl;

    // 3. Dynamically create and set manifest blob URL so install prompt uses the exact uploaded logo
    const manifest = {
      id: '/',
      name: branding.platformName || 'OEM — Objectif Examens Mali',
      short_name: 'OEM Mali',
      description: branding.tagline || 'Plateforme numérique d’évaluation et de gestion des examens scolaires au Mali.',
      theme_color: '#5b21b6',
      background_color: '#f8fafc',
      display: 'standalone',
      start_url: './',
      scope: './',
      icons: [
        {
          src: iconUrl,
          sizes: '192x192 512x512',
          type: 'image/png',
          purpose: 'any maskable',
        },
      ],
    };

    const stringManifest = JSON.stringify(manifest);
    const blob = new Blob([stringManifest], { type: 'application/manifest+json' });
    const manifestUrl = URL.createObjectURL(blob);

    let manifestLink = document.querySelector('link[rel="manifest"]') as HTMLLinkElement;
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      document.head.appendChild(manifestLink);
    }
    manifestLink.href = manifestUrl;

    return () => {
      URL.revokeObjectURL(manifestUrl);
    };
  }, [branding]);
}
