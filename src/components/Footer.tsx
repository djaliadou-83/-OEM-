import React, { useState } from 'react';
import { Loader2, Mail, Smartphone, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { requestPWAInstallModal, usePWAInstall } from '../hooks/usePWAInstall';
import { submitContactMessage } from '../lib/oemService';
import { OemLogo } from './OemLogo';

export function Footer() {
  const { branding } = useApp();
  const { isInstalled } = usePWAInstall();
  const [contactOpen, setContactOpen] = useState(false);
  const [name, setName] = useState('');
  const [school, setSchool] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2 || contact.trim().length < 3 || message.trim().length < 5) {
      setError('Veuillez renseigner votre nom, un contact et votre message.');
      return;
    }
    setSubmitting(true);
    try {
      await submitContactMessage({ name, school, contact, message });
      setSent(true);
      setName('');
      setSchool('');
      setContact('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'envoi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <footer className="bg-[var(--oem-dark)] text-white/85 border-t border-white/10 mt-auto pb-safe">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 text-center sm:text-left">
          <div className="flex items-center gap-3 min-w-0">
            <OemLogo variant="dark" size="sm" />
            <div className="text-xs sm:text-sm truncate">
              <span className="font-semibold text-white">
                {branding.platformName || 'OEM — Objectif Examens Mali'}
              </span>
              <span className="hidden sm:inline text-white/60">
                {' '}
                · Plateforme d’évaluation scolaire du Mali
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-xs text-white/75">
            {!isInstalled && (
              <button
                type="button"
                onClick={requestPWAInstallModal}
                className="inline-flex items-center gap-1.5 py-1.5 hover:text-[var(--oem-gold-bright)] transition-colors whitespace-nowrap"
              >
                <Smartphone className="w-3.5 h-3.5" />
                Installer l’application
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSent(false);
                setError(null);
                setContactOpen(true);
              }}
              className="inline-flex items-center gap-1.5 py-1.5 hover:text-[var(--oem-gold-bright)] transition-colors whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5" />
              Contacter l’équipe OEM
            </button>
            <span>© {new Date().getFullYear()} OEM Mali</span>
          </div>
        </div>
      </footer>

      {contactOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3.5 sm:p-4 oem-backdrop-in">
          <div className="bg-white rounded-xl border border-[var(--oem-border)] max-w-md w-full p-5 sm:p-6 shadow-xl oem-modal-in max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[var(--oem-purple-deep)]">
                Contacter l’équipe OEM
              </h2>
              <button
                type="button"
                onClick={() => setContactOpen(false)}
                aria-label="Fermer"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sent ? (
              <div className="py-4 text-center oem-fade-up">
                <p className="text-sm font-medium text-emerald-700 mb-4">
                  Votre message a bien été enregistré. L’administration OEM vous répondra rapidement.
                </p>
                <button
                  type="button"
                  onClick={() => setContactOpen(false)}
                  className="px-5 py-2.5 min-h-[44px] rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-semibold active:scale-[0.98] transition-transform"
                >
                  Fermer
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nom complet *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex. : Moussa Diarra"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--oem-purple-secondary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Établissement
                  </label>
                  <input
                    type="text"
                    value={school}
                    onChange={(e) => setSchool(e.target.value)}
                    placeholder="Ex. : Lycée Askia Mohamed"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--oem-purple-secondary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Téléphone ou e-mail *
                  </label>
                  <input
                    type="text"
                    required
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="Ex. : +223 70 00 00 00"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--oem-purple-secondary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Message *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Demande de compte établissement, assistance..."
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--oem-purple-secondary)]"
                  />
                </div>
                {error && <p className="text-xs text-red-600">{error}</p>}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setContactOpen(false)}
                    className="px-4 py-2.5 min-h-[44px] rounded-lg border border-slate-200 text-sm font-medium text-slate-700"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-semibold hover:bg-[var(--oem-purple-deep)] active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {submitting ? 'Envoi...' : 'Envoyer'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
