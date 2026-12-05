import { useState } from 'react';
import { HelpCircle, LogOut, Menu, UserCheck, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { OemLogo } from './OemLogo';

export function Header() {
  const {
    route,
    navigate,
    firebaseUser,
    profile,
    openTeacherAuthModal,
    logout,
    authError,
    clearAuthError,
  } = useApp();
  const [helpOpen, setHelpOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleMobileNav = (path: string) => {
    setMobileMenuOpen(false);
    navigate(path);
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[var(--oem-border)] w-full">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-8">
          {/* Zone 1 : Logo OEM + Titre */}
          <button
            type="button"
            onClick={() => handleMobileNav('/')}
            className="flex items-center gap-2 sm:gap-3 text-left min-w-0 shrink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--oem-purple-primary)] rounded-md active:scale-[0.99] transition-transform"
          >
            <OemLogo variant="light" size="md" />
            <span className="text-xs xs:text-sm sm:text-base font-extrabold tracking-tight text-[var(--oem-dark)] truncate">
              Objectif Examens Mali
            </span>
          </button>

          {/* Zone 2 : Navigation épurée desktop */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--oem-text-muted)] shrink-0">
            <button
              type="button"
              onClick={() => navigate('/open-exams')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                route.page === 'open-exams'
                  ? 'border-[var(--oem-purple-primary)] text-[var(--oem-purple-deep)] font-semibold'
                  : 'border-transparent hover:text-[var(--oem-purple-deep)]'
              }`}
            >
              Examens ouverts
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                route.page === 'copy'
                  ? 'border-[var(--oem-purple-primary)] text-[var(--oem-purple-deep)] font-semibold'
                  : 'border-transparent hover:text-[var(--oem-purple-deep)]'
              }`}
            >
              Consulter une copie
            </button>
          </nav>

          {/* Zone 3 : Aide + Action principale + Menu mobile */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Aide"
              title="Aide"
              className="hidden sm:inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-full text-[var(--oem-text-muted)] hover:bg-slate-100 hover:text-[var(--oem-purple-primary)] transition-colors shrink-0"
            >
              <HelpCircle className="w-5 h-5" />
            </button>

            {firebaseUser ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => handleMobileNav('/teacher')}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 min-h-[40px] rounded-lg border border-[var(--oem-purple-primary)] text-[var(--oem-purple-primary)] text-xs font-bold hover:bg-[var(--oem-purple-soft)] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span className="max-w-[78px] sm:max-w-[120px] truncate">
                    {profile?.displayName || firebaseUser.displayName || 'Espace'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void logout();
                  }}
                  title="Se déconnecter"
                  aria-label="Se déconnecter"
                  className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg border border-[var(--oem-border)] text-[var(--oem-text-muted)] hover:text-red-600 active:scale-[0.98] transition-all shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openTeacherAuthModal('login');
                }}
                className="px-3 sm:px-4 py-2 min-h-[40px] rounded-lg border border-[var(--oem-purple-primary)] text-[var(--oem-purple-primary)] text-xs sm:text-sm font-semibold hover:bg-[var(--oem-purple-soft)] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
              >
                Se connecter
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[var(--oem-text-muted)] hover:bg-slate-100 hover:text-[var(--oem-purple-primary)] transition-colors shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Menu mobile compact sous l'en-tête */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[var(--oem-border)] bg-white px-4 py-3 space-y-1.5 oem-fade-up shadow-md">
            <button
              type="button"
              onClick={() => handleMobileNav('/open-exams')}
              className={`w-full text-left px-3 py-2.5 min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                route.page === 'open-exams'
                  ? 'bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)]'
                  : 'text-[var(--oem-text)] hover:bg-slate-50'
              }`}
            >
              Examens ouverts
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('/')}
              className={`w-full text-left px-3 py-2.5 min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                route.page === 'copy'
                  ? 'bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)]'
                  : 'text-[var(--oem-text)] hover:bg-slate-50'
              }`}
            >
              Consulter une copie
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setHelpOpen(true);
              }}
              className="w-full text-left px-3 py-2.5 min-h-[44px] rounded-lg text-sm font-medium text-[var(--oem-text-muted)] hover:bg-slate-50 flex items-center gap-2"
            >
              <HelpCircle className="w-4 h-4" />
              Aide et fonctionnement
            </button>
          </div>
        )}
      </header>

      {authError && route.page !== 'home' && route.page !== 'teacher' && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-2.5">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 text-xs text-red-700">
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              aria-label="Fermer l’alerte"
              className="p-1 rounded hover:bg-red-100 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {helpOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 oem-backdrop-in">
          <div className="bg-white rounded-xl border border-[var(--oem-border)] max-w-md w-full p-5 sm:p-6 shadow-xl space-y-4 oem-modal-in max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">
                Comment utiliser OEM ?
              </h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Fermer l’aide"
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-sm text-slate-600 leading-relaxed">
              <p>
                <strong className="text-[var(--oem-purple-deep)]">Élèves :</strong> saisissez le
                code communiqué par votre enseignant, indiquez votre nom, prénom, classe et
                établissement, puis commencez votre épreuve.
              </p>
              <p>
                <strong className="text-[var(--oem-purple-deep)]">Suivi de copie :</strong> après
                la remise, conservez votre code <code className="font-mono">OEM-...</code> pour
                consulter votre note dès la publication des résultats.
              </p>
              <p>
                <strong className="text-[var(--oem-purple-deep)]">Enseignants :</strong>{' '}
                connectez-vous pour créer des examens, corriger les copies et exporter vos relevés
                en Excel ou PDF.
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="px-5 py-2.5 min-h-[44px] rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs sm:text-sm font-bold active:scale-[0.98] transition-transform"
              >
                Compris
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
