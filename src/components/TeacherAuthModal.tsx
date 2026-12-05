import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Phone,
  User,
  X,
} from 'lucide-react';
import { TeacherAuthTab, useApp } from '../contexts/AppContext';
import { OemLogo } from './OemLogo';

function normalizeMaliPhone(raw: string): { valid: boolean; formatted: string } {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00223')) {
    digits = digits.slice(5);
  } else if (digits.startsWith('223') && digits.length > 8) {
    digits = digits.slice(3);
  }
  if (digits.length !== 8) {
    return { valid: false, formatted: '' };
  }
  const formatted = `+223 ${digits.slice(0, 2)} ${digits.slice(2, 4)} ${digits.slice(4, 6)} ${digits.slice(6, 8)}`;
  return { valid: true, formatted };
}

interface TeacherAuthPanelProps {
  initialTab?: TeacherAuthTab;
  onAuthenticated?: () => void;
  onClose?: () => void;
}

export function TeacherAuthPanel({
  initialTab = 'login',
  onAuthenticated,
  onClose,
}: TeacherAuthPanelProps) {
  const {
    registerTeacherWithEmail,
    loginTeacherWithEmail,
    clearAuthError,
  } = useApp();

  const [tab, setTab] = useState<TeacherAuthTab>(initialTab);

  // Champs Connexion
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);

  // Champs Inscription
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [phoneLocal, setPhoneLocal] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPwd, setShowRegPwd] = useState(false);
  const [showRegConfirmPwd, setShowRegConfirmPwd] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setLocalError(null);
    setLoginNotice(null);
  }, [initialTab]);

  const handleSwitchTab = (next: TeacherAuthTab) => {
    setTab(next);
    setLocalError(null);
    if (next === 'register') {
      setLoginNotice(null);
    }
    clearAuthError();
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    const cleanName = fullName.trim();
    const cleanEmail = regEmail.trim().toLowerCase();

    if (cleanName.length < 2) {
      setLocalError('Veuillez saisir votre nom et prénom.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError('Veuillez saisir une adresse e-mail valide.');
      return;
    }

    const phoneResult = normalizeMaliPhone(phoneLocal);
    if (!phoneResult.valid) {
      setLocalError(
        'Entrez un numéro de téléphone malien valide à 8 chiffres (ex. : 70 12 34 56).'
      );
      return;
    }

    if (regPassword.length < 6) {
      setLocalError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setLocalError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerTeacherWithEmail({
        fullName: cleanName,
        email: cleanEmail,
        phone: phoneResult.formatted,
        password: regPassword,
      });

      if (!res.ok) {
        setLocalError(res.error || 'Impossible de créer le compte.');
        return;
      }

      // Envoi automatique dans « Se connecter » avec e-mail et mot de passe déjà remplis
      setLoginEmail(cleanEmail);
      setLoginPassword(regPassword);
      setFullName('');
      setRegEmail('');
      setPhoneLocal('');
      setRegPassword('');
      setRegConfirmPassword('');
      setLoginNotice(
        'Compte créé avec succès ! Vos identifiants sont déjà remplis : appuyez sur « Se connecter » pour accéder à votre espace.'
      );
      setTab('login');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    const cleanEmail = loginEmail.trim().toLowerCase();
    if (!cleanEmail || !loginPassword) {
      setLocalError('Veuillez saisir votre adresse e-mail et votre mot de passe.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginTeacherWithEmail({
        email: cleanEmail,
        password: loginPassword,
      });
      if (!res.ok) {
        setLocalError(res.error || 'Connexion impossible.');
        return;
      }
      onAuthenticated?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-[var(--oem-border)] rounded-xl shadow-xl overflow-hidden w-full">
      {/* En-tête violet OEM */}
      <div className="bg-[var(--oem-purple-deep)] px-5 py-4 flex items-center justify-between text-white">
        <div className="flex items-center gap-3 min-w-0">
          <OemLogo variant="dark" size="sm" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold truncate">
              Espace Enseignant OEM
            </h2>
            <p className="text-[11px] text-white/75 truncate">
              Connexion par e-mail et mot de passe
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Onglets Se connecter / Créer un compte */}
      <div className="grid grid-cols-2 border-b border-[var(--oem-border)] bg-slate-50">
        <button
          type="button"
          onClick={() => handleSwitchTab('login')}
          className={`py-3 text-xs sm:text-sm font-bold transition-colors border-b-2 ${
            tab === 'login'
              ? 'border-[var(--oem-purple-primary)] text-[var(--oem-purple-deep)] bg-white'
              : 'border-transparent text-[var(--oem-text-muted)] hover:text-[var(--oem-purple-deep)]'
          }`}
        >
          Se connecter
        </button>
        <button
          type="button"
          onClick={() => handleSwitchTab('register')}
          className={`py-3 text-xs sm:text-sm font-bold transition-colors border-b-2 ${
            tab === 'register'
              ? 'border-[var(--oem-purple-primary)] text-[var(--oem-purple-deep)] bg-white'
              : 'border-transparent text-[var(--oem-text-muted)] hover:text-[var(--oem-purple-deep)]'
          }`}
        >
          Créer un compte
        </button>
      </div>

      <div className="p-5 sm:p-6">
        {tab === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            {loginNotice && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{loginNotice}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="enseignant@etablissement.ml"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showLoginPwd ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Votre mot de passe"
                  className="w-full pl-9 pr-10 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPwd((v) => !v)}
                  aria-label="Afficher ou masquer le mot de passe"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                >
                  {showLoginPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {localError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 font-medium">
                {localError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 min-h-[44px] rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-bold hover:bg-[var(--oem-purple-deep)] active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Connexion...' : 'Se connecter'}
            </button>

            <p className="text-center text-xs text-[var(--oem-text-muted)]">
              Pas encore de compte ?{' '}
              <button
                type="button"
                onClick={() => handleSwitchTab('register')}
                className="font-bold text-[var(--oem-purple-primary)] hover:underline"
              >
                Créer un compte enseignant
              </button>
            </p>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nom et prénom
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex. : Amadou Diallo"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="enseignant@etablissement.ml"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Numéro de téléphone (Mali)
              </label>
              <div className="flex items-stretch rounded-lg border border-[var(--oem-border)] focus-within:border-[var(--oem-purple-primary)] overflow-hidden bg-white">
                <div
                  className="flex items-center gap-1.5 px-3 bg-slate-50 border-r border-[var(--oem-border)] text-xs font-bold text-[var(--oem-purple-deep)] shrink-0 select-none"
                  title="Indicatif téléphonique du Mali"
                >
                  <span aria-hidden="true">🇲🇱</span>
                  <span className="font-mono">+223</span>
                </div>
                <div className="relative flex-1">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    inputMode="tel"
                    autoComplete="tel-national"
                    value={phoneLocal}
                    onChange={(e) => setPhoneLocal(e.target.value)}
                    placeholder="70 12 34 56"
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showRegPwd ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimum 6 caractères"
                  className="w-full pl-9 pr-10 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowRegPwd((v) => !v)}
                  aria-label="Afficher ou masquer le mot de passe"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                >
                  {showRegPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Confirmer le mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showRegConfirmPwd ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={regConfirmPassword}
                  onChange={(e) => setRegConfirmPassword(e.target.value)}
                  placeholder="Saisissez le même mot de passe"
                  className="w-full pl-9 pr-10 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowRegConfirmPwd((v) => !v)}
                  aria-label="Afficher ou masquer la confirmation"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                >
                  {showRegConfirmPwd ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {localError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 font-medium">
                {localError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 min-h-[44px] rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-bold hover:bg-[var(--oem-purple-deep)] active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Création du compte...' : 'Créer le compte'}
            </button>

            <p className="text-center text-xs text-[var(--oem-text-muted)]">
              Déjà inscrit ?{' '}
              <button
                type="button"
                onClick={() => handleSwitchTab('login')}
                className="font-bold text-[var(--oem-purple-primary)] hover:underline"
              >
                Se connecter
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

export function TeacherAuthModal() {
  const {
    teacherAuthModalOpen,
    teacherAuthTab,
    closeTeacherAuthModal,
    navigate,
  } = useApp();

  if (!teacherAuthModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3.5 sm:p-4 overflow-y-auto overscroll-contain oem-backdrop-in">
      <div className="max-w-md w-full my-auto max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-xl oem-modal-in">
        <TeacherAuthPanel
          initialTab={teacherAuthTab}
          onClose={closeTeacherAuthModal}
          onAuthenticated={() => {
            closeTeacherAuthModal();
            navigate('/teacher');
          }}
        />
      </div>
    </div>
  );
}
