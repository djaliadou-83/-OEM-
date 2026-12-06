import React, { useEffect, useState } from 'react';
import { KeyRound, Loader2, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { verifyDevAdminCodeOnly } from '../lib/oemService';
import { sha256Hex } from '../lib/utils';

const MAX_ATTEMPTS = 3;
const COOLDOWN_SECONDS = 30;

export function AdminAccessModal() {
  const { setAdminCodeHash, navigate } = useApp();

  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedCount, setFailedCount] = useState(0);
  const [lockedUntilMs, setLockedUntilMs] = useState<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Raccourci clavier développeur : Ctrl + Alt + A ou Alt + Shift + A (Cmd + Alt + A sur Mac)
      const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
      const isKeyA = key === 'a' || e.code === 'KeyA';
      const isCtrlAltA = (e.ctrlKey || e.metaKey) && e.altKey && isKeyA;
      const isAltShiftA = e.altKey && e.shiftKey && isKeyA;
      if (isCtrlAltA || isAltShiftA) {
        e.preventDefault();
        setError(null);
        setCode('');
        setOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!lockedUntilMs) return;
    const updateRemaining = () => {
      const rem = Math.max(0, Math.ceil((lockedUntilMs - Date.now()) / 1000));
      setRemainingSeconds(rem);
      if (rem === 0) {
        setLockedUntilMs(0);
        setFailedCount(0);
      }
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 500);
    return () => window.clearInterval(timer);
  }, [lockedUntilMs]);

  if (!open) return null;

  const isLocked = remainingSeconds > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;

    const trimmed = code.trim();
    if (!trimmed) {
      setError('Veuillez saisir le code unique.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const codeHash = await sha256Hex(trimmed);
      const result = await verifyDevAdminCodeOnly(codeHash);

      if (!result.ok) {
        const nextFailed = failedCount + 1;
        setFailedCount(nextFailed);
        if (nextFailed >= MAX_ATTEMPTS) {
          setLockedUntilMs(Date.now() + COOLDOWN_SECONDS * 1000);
          setError(`Trop de tentatives. Réessayez dans ${COOLDOWN_SECONDS} secondes.`);
        } else {
          setError(result.error || 'Code unique invalide.');
        }
        return;
      }

      setFailedCount(0);
      setLockedUntilMs(0);
      setAdminCodeHash(codeHash);
      setOpen(false);
      setCode('');
      navigate('/admin');
    } catch {
      setError('Erreur lors de la vérification du code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3.5 sm:p-4 oem-backdrop-in">
      <div className="bg-white border border-[var(--oem-border)] rounded-xl max-w-sm w-full p-5 sm:p-6 shadow-2xl space-y-4 oem-modal-in max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[var(--oem-purple-deep)] font-bold text-base">
            <ShieldCheck className="w-5 h-5 text-[var(--oem-gold)]" />
            Console Administrateur
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--oem-text-muted)]">
          Accès direct réservé aux développeurs et au créateur. Entrez uniquement votre code
          unique pour ouvrir la console.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Code unique d’accès
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                autoFocus
                required
                disabled={isLocked}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Saisissez le code unique..."
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[var(--oem-border)] font-mono text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none disabled:bg-slate-100"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 font-medium">
              {isLocked ? `Accès temporairement bloqué (${remainingSeconds}s).` : error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2.5 min-h-[44px] rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading || isLocked}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold hover:bg-[var(--oem-purple-deep)] active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loading ? 'Vérification...' : isLocked ? `Patientez (${remainingSeconds}s)` : 'Accéder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
