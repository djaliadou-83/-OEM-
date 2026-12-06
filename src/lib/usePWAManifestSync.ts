import { useEffect } from 'react';
import { BrandingSettings } from '../types/oem';
import { sanitizeSafeImageSrc } from './utils';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Impossible de charger le logo PWA.'));
    img.src = src;
  });
}

function renderIconPngDataUrl(
  img: HTMLImageElement,
  size: number,
  options: { background?: string; paddingRatio?: number } = {}
): string {
  const { background, paddingRatio = 0.08 } = options;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size, size);
  } else {
    ctx.clearRect(0, 0, size, size);
  }

  const natW = img.naturalWidth || img.width || size;
  const natH = img.naturalHeight || img.height || size;
  const maxDim = size * (1 - paddingRatio * 2);
  const scale = Math.min(maxDim / natW, maxDim / natH);
  const drawW = Math.max(1, Math.round(natW * scale));
  const drawH = Math.max(1, Math.round(natH * scale));
  const dx = Math.round((size - drawW) / 2);
  const dy = Math.round((size - drawH) / 2);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, drawW, drawH);

  return canvas.toDataURL('image/png');
}

function upsertHeadLink(
  selector: string,
  rel: string,
  href: string,
  attrs: Record<string, string> = {}
): void {
  let el = document.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  el.href = href;
  Object.entries(attrs).forEach(([k, v]) => {
    el?.setAttribute(k, v);
  });
}

function resolveAppBaseUrl(): string {
  try {
    return new URL('./', window.location.href).href;
  } catch {
    return './';
  }
}

export function usePWAManifestSync(branding: BrandingSettings) {
  useEffect(() => {
    let cancelled = false;
    let createdManifestBlobUrl: string | null = null;
    const originalManifestHref =
      document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.getAttribute('href') ||
      './manifest.webmanifest';

    const rawLogo =
      sanitizeSafeImageSrc(branding.mobileLogo) ||
      sanitizeSafeImageSrc(branding.logoLight) ||
      sanitizeSafeImageSrc(branding.favicon);
    const rawFavicon = sanitizeSafeImageSrc(branding.favicon) || rawLogo;

    const appName = (branding.platformName || 'OEM — Objectif Examens Mali').trim();
    const shortName = appName.length <= 12 ? appName : 'OEM Mali';
    const appleTitleMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]'
    );
    if (appleTitleMeta) {
      appleTitleMeta.content = shortName;
    }

    async function syncIconsAndManifest() {
      const baseUrl = resolveAppBaseUrl();
      let appleTouchPng = new URL('./apple-touch-icon.png', baseUrl).href;
      let icon192Png = new URL('./pwa-192x192.png', baseUrl).href;
      let icon512Png = new URL('./pwa-512x512.png', baseUrl).href;
      let maskable512Png = new URL('./pwa-maskable-512x512.png', baseUrl).href;
      let faviconPng = icon192Png;

      if (rawLogo) {
        try {
          const logoImg = await loadImage(rawLogo);
          if (cancelled) return;

          // iOS Safari renders transparency as black: fill crisp white card background with safe margin
          const iosIcon = renderIconPngDataUrl(logoImg, 180, {
            background: '#ffffff',
            paddingRatio: 0.1,
          });
          const pwa192 = renderIconPngDataUrl(logoImg, 192, {
            background: '#ffffff',
            paddingRatio: 0.08,
          });
          const pwa512 = renderIconPngDataUrl(logoImg, 512, {
            background: '#ffffff',
            paddingRatio: 0.08,
          });
          // Maskable icon requires ~14% safe-zone padding inside circular/squircle launcher masks
          const pwaMaskable = renderIconPngDataUrl(logoImg, 512, {
            background: '#ffffff',
            paddingRatio: 0.15,
          });

          if (iosIcon) appleTouchPng = iosIcon;
          if (pwa192) icon192Png = pwa192;
          if (pwa512) icon512Png = pwa512;
          if (pwaMaskable) maskable512Png = pwaMaskable;
        } catch {
          // Fall back cleanly to static PNG icons if uploaded image fails canvas decode
        }
      }

      if (rawFavicon) {
        try {
          const favImg = rawFavicon === rawLogo ? await loadImage(rawLogo) : await loadImage(rawFavicon);
          if (cancelled) return;
          const fav64 = renderIconPngDataUrl(favImg, 64, { paddingRatio: 0.04 });
          if (fav64) faviconPng = fav64;
        } catch {
          // Keep fallback favicon
        }
      }

      if (cancelled) return;

      // Update iPhone / iPad home screen icons (180x180 opaque PNG)
      upsertHeadLink('link[rel="apple-touch-icon"]', 'apple-touch-icon', appleTouchPng, {
        sizes: '180x180',
      });
      upsertHeadLink('link[rel="icon"]', 'icon', faviconPng, {
        type: 'image/png',
      });

      // Only swap manifest to dynamic Blob if user uploaded a custom logo or customized platform branding
      const hasCustomBranding =
        Boolean(rawLogo) ||
        Boolean(branding.tagline && branding.tagline.trim().length > 0 && branding.updatedBy);

      if (hasCustomBranding) {
        const dynamicManifest = {
          id: baseUrl,
          name: appName,
          short_name: shortName,
          description:
            branding.tagline ||
            'Plateforme numérique d’évaluation et de gestion des examens scolaires au Mali.',
          theme_color: '#3b0764',
          background_color: '#f8f7fb',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: baseUrl,
          scope: baseUrl,
          lang: 'fr',
          icons: [
            {
              src: icon192Png,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: icon512Png,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: maskable512Png,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        };

        const blob = new Blob([JSON.stringify(dynamicManifest)], {
          type: 'application/manifest+json',
        });
        createdManifestBlobUrl = URL.createObjectURL(blob);
        upsertHeadLink('link[rel="manifest"]', 'manifest', createdManifestBlobUrl);
      }
    }

    void syncIconsAndManifest();

    return () => {
      cancelled = true;
      if (createdManifestBlobUrl) {
        URL.revokeObjectURL(createdManifestBlobUrl);
        const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
        if (manifestLink && manifestLink.href === createdManifestBlobUrl) {
          manifestLink.href = originalManifestHref;
        }
      }
    };
  }, [branding]);
}
