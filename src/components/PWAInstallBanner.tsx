import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { usePWAManifestSync } from '../lib/usePWAManifestSync';
import { OemLogo } from './OemLogo';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function PWAInstallBanner() {
  const { branding } = useApp();
  usePWAManifestSync(branding);

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSModal, setShowIOSModal] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(ua);
    setIsIOS(isIOSDevice);

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const appInstalledHandler = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', appInstalledHandler);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', appInstalledHandler);
    };
  }, []);

  if (isInstalled || dismissed) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    } else if (isIOS) {
      setShowIOSModal(true);
    }
  };

  const showBanner = deferredPrompt !== null || isIOS;
  if (!showBanner) return null;

  const mobileLogoSrc = branding.mobileLogo || branding.logoLight;

  return (
    <>
      <aside aria-label="Installation de l'application" className="bg-gradient-to-r from-[var(--oem-purple-primary)] to-[var(--oem-purple-deep)] text-white px-3.5 py-2.5 text-xs sm:text-sm font-medium shadow-md flex items-center justify-between gap-3 z-25 relative">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white/10 p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
            {mobileLogoSrc ? (
              <img src={mobileLogoSrc} alt="Logo mobile" className="w-full h-full object-contain" />
            ) : (
              <OemLogo variant="dark" size="sm" />
            )}
          </div>
          <div className="truncate">
            <span className="font-bold">Installer OEM Mali</span> sur votre écran d'accueil pour y accéder comme une vraie application.
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleInstallClick}
            className="px-3.5 py-1.5 rounded-lg bg-white text-[var(--oem-purple-deep)] font-bold shadow-xs hover:bg-slate-100 transition flex items-center gap-1.5 active:scale-[0.98]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ajouter sur l'écran</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Fermer"
            className="p-1 rounded text-white/70 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {showIOSModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 text-slate-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-6 h-6 text-[var(--oem-purple-primary)]" />
                <h3 className="text-base font-bold text-[var(--oem-purple-deep)]">
                  Installer sur iPhone / iPad
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
              <p>Pour installer <strong className="text-[var(--oem-purple-deep)]">OEM Mali</strong> comme une application native sur votre appareil iOS :</p>
              <ol className="list-decimal pl-5 space-y-2">
                <li>
                  Ouvrez le menu de partage de Safari en bas de l'écran en touchant l'icône <Share className="inline w-4 h-4 mx-1 text-blue-600 align-text-bottom" /> (Partager).
                </li>
                <li>
                  Faites défiler les options et touchez <strong className="text-slate-900">Sur l'écran d'accueil</strong>.
                </li>
                <li>
                  Touchez <strong className="text-slate-900">Ajouter</strong> en haut à droite pour confirmer.
                </li>
              </ol>
            </div>
            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="w-full py-2.5 rounded-xl bg-[var(--oem-purple-primary)] text-white font-bold text-sm shadow-md hover:bg-[var(--oem-purple-deep)] transition"
            >
              J'ai compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}
