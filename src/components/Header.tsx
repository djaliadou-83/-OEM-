import { useState } from 'react';
import { HelpCircle, LogOut, UserCheck, X } from 'lucide-react';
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

  return (
    <>
      <header className="sticky top-0 z-30 bg-white border-b border-[var(--oem-border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1 : Logo OEM + Titre */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-3 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--oem-purple-primary)] rounded-md"
          >
            <OemLogo variant="light" size="md" />
            <span className="text-sm sm:text-base font-extrabold tracking-tight text-[var(--oem-dark)] whitespace-nowrap shrink-0">
              Objectif Examens Mali
            </span>
          </button>

          {/* Zone 2 : Navigation épurée */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--oem-text-muted)]">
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

          {/* Zone 3 : Aide + Action principale */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Aide"
              title="Aide"
              className="p-2 rounded-full text-[var(--oem-text-muted)] hover:bg-slate-100 hover:text-[var(--oem-purple-primary)] transition-colors shrink-0"
            >
              <HelpCircle className="w-5 h-5" />
            </button>

            {firebaseUser ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/teacher')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--oem-purple-primary)] text-[var(--oem-purple-primary)] text-xs font-bold hover:bg-[var(--oem-purple-soft)] transition-colors whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-4 h-4" />
                  <span className="max-w-[120px] truncate">
                    {profile?.displayName || firebaseUser.displayName || 'Espace'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  title="Se déconnecter"
                  aria-label="Se déconnecter"
                  className="p-2 rounded-lg border border-[var(--oem-border)] text-[var(--oem-text-muted)] hover:text-red-600 transition-colors shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openTeacherAuthModal('login')}
                className="px-4 py-2 rounded-lg border border-[var(--oem-purple-primary)] text-[var(--oem-purple-primary)] text-xs sm:text-sm font-semibold hover:bg-[var(--oem-purple-soft)] transition-colors whitespace-nowrap shrink-0"
              >
                Se connecter
              </button>
            )}
          </div>
        </div>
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
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[var(--oem-border)] max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">
                Comment utiliser OEM ?
              </h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs sm:text-sm text-slate-600">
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
                className="px-4 py-2 rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold"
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
