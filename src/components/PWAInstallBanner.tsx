import { Download, MoreVertical, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { usePWAManifestSync } from '../lib/usePWAManifestSync';
import { sanitizeSafeImageSrc } from '../lib/utils';
import { OemLogo } from './OemLogo';

export function PWAInstallBanner() {
  const { branding } = useApp();
  usePWAManifestSync(branding);

  const {
    isIOS,
    isOnline,
    canShowBanner,
    guideModalOpen,
    setGuideModalOpen,
    dismissBanner,
    triggerInstall,
  } = usePWAInstall();

  const mobileLogoSrc =
    sanitizeSafeImageSrc(branding.mobileLogo) || sanitizeSafeImageSrc(branding.logoLight);
  const appShortName =
    branding.platformName && branding.platformName.trim().length <= 12
      ? branding.platformName.trim()
      : 'OEM Mali';

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-3.5 py-2 text-xs font-medium flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-700" />
          <span>Mode hors ligne actif — l’interface reste accessible avec vos ressources en cache.</span>
        </div>
      )}

      {canShowBanner && (
        <aside
          aria-label="Installation de l'application"
          className="bg-gradient-to-r from-[var(--oem-purple-deep)] via-[var(--oem-purple-primary)] to-[var(--oem-purple-deep)] text-white px-3.5 py-2 text-xs sm:text-sm font-medium border-b border-white/15 flex items-center justify-between gap-2.5 z-25 relative"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
              {mobileLogoSrc ? (
                <img
                  src={mobileLogoSrc}
                  alt="Logo OEM"
                  className="w-full h-full object-contain rounded-lg"
                />
              ) : (
                <OemLogo variant="light" size="sm" />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-bold truncate leading-tight">{appShortName}</div>
              <div className="text-[11px] text-white/80 truncate leading-tight">
                Installer comme application sur l’écran d’accueil
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void triggerInstall()}
              className="px-3 py-1.5 min-h-[38px] rounded-lg bg-white text-[var(--oem-purple-deep)] text-xs font-bold shadow-xs hover:bg-slate-100 transition flex items-center gap-1.5 active:scale-[0.98] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Ajouter sur l’écran</span>
            </button>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Fermer la bannière d’installation"
              className="p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </aside>
      )}

      {guideModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 oem-backdrop-in">
          <div className="bg-white border border-[var(--oem-border)] rounded-2xl max-w-sm w-full p-5 sm:p-6 shadow-2xl space-y-4 text-slate-800 oem-modal-in max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Smartphone className="w-5 h-5 text-[var(--oem-purple-primary)] shrink-0" />
                <h3 className="text-base font-bold text-[var(--oem-purple-deep)] truncate">
                  {isIOS ? 'Installer sur iPhone / iPad' : 'Installer l’application'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                aria-label="Fermer"
                className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Aperçu fidèle de l'icône qui apparaîtra sur l'écran d'accueil */}
            <div className="bg-slate-50 border border-[var(--oem-border)] rounded-xl p-4 flex flex-col items-center gap-2">
              <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 shadow-md p-1.5 flex items-center justify-center overflow-hidden">
                {mobileLogoSrc ? (
                  <img
                    src={mobileLogoSrc}
                    alt={appShortName}
                    className="w-full h-full object-contain rounded-xl"
                  />
                ) : (
                  <img
                    src="./apple-touch-icon.png"
                    alt={appShortName}
                    className="w-full h-full object-contain rounded-xl"
                  />
                )}
              </div>
              <span className="text-xs font-bold text-slate-800">{appShortName}</span>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
                <p>
                  Pour ajouter <strong className="text-[var(--oem-purple-deep)]">{appShortName}</strong> sur
                  votre écran d’accueil iPhone ou iPad :
                </p>
                <ol className="list-decimal pl-5 space-y-2 text-xs sm:text-sm">
                  <li>
                    Touchez le bouton <Share className="inline w-4 h-4 mx-0.5 text-blue-600 align-text-bottom" />{' '}
                    <strong className="text-slate-900">Partager</strong> dans la barre de Safari.
                  </li>
                  <li>
                    Faites défiler vers le bas puis choisissez{' '}
                    <strong className="text-slate-900">Sur l’écran d’accueil</strong>.
                  </li>
                  <li>
                    Touchez <strong className="text-slate-900">Ajouter</strong> en haut à droite :
                    le logo officiel OEM apparaîtra comme une application native.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
                <p>
                  Pour installer <strong className="text-[var(--oem-purple-deep)]">{appShortName}</strong> sur
                  Android ou ordinateur :
                </p>
                <ol className="list-decimal pl-5 space-y-2 text-xs sm:text-sm">
                  <li>
                    Ouvrez le menu du navigateur <MoreVertical className="inline w-4 h-4 mx-0.5 text-slate-700 align-text-bottom" />{' '}
                    (ou l’icône d’installation dans la barre d’adresse).
                  </li>
                  <li>
                    Sélectionnez <strong className="text-slate-900">Installer l’application</strong> ou{' '}
                    <strong className="text-slate-900">Ajouter à l’écran d’accueil</strong>.
                  </li>
                  <li>
                    Confirmez pour lancer la plateforme directement en mode plein écran sans barre de
                    navigation.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setGuideModalOpen(false)}
              className="w-full py-2.5 min-h-[44px] rounded-xl bg-[var(--oem-purple-primary)] text-white font-bold text-sm shadow-sm hover:bg-[var(--oem-purple-deep)] active:scale-[0.98] transition"
            >
              J’ai compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}
