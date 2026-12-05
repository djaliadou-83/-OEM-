import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export function HomePage() {
  const { navigate, firebaseUser, openTeacherAuthModal, authError, branding } = useApp();
  const [examCode, setExamCode] = useState('');
  const [examCodeError, setExamCodeError] = useState<string | null>(null);
  const [openingExam, setOpeningExam] = useState(false);
  const [showCopyInput, setShowCopyInput] = useState(false);
  const [copyCode, setCopyCode] = useState('');
  const [copyCodeError, setCopyCodeError] = useState<string | null>(null);
  const [openingCopy, setOpeningCopy] = useState(false);

  const handleOpenExam = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = examCode.trim().toUpperCase();
    if (!/^[A-Z0-9_\-]{4,16}$/.test(cleaned)) {
      setExamCodeError("Saisissez un code d'examen valide (ex. : OEM-A4F2B1).");
      return;
    }
    setExamCodeError(null);
    setOpeningExam(true);
    window.setTimeout(() => {
      navigate(`/exam/${cleaned}`);
      setOpeningExam(false);
    }, 160);
  };

  const handleOpenCopy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!showCopyInput) {
      setShowCopyInput(true);
      return;
    }
    const cleaned = copyCode.trim().toUpperCase();
    if (!/^OEM-[A-Z0-9]{6,20}$/.test(cleaned)) {
      setCopyCodeError('Format attendu : OEM-XXXXXXXX');
      return;
    }
    setCopyCodeError(null);
    setOpeningCopy(true);
    window.setTimeout(() => {
      navigate(`/copy/${cleaned}`);
      setOpeningCopy(false);
    }, 160);
  };

  const handleTeacherAction = (tab: 'login' | 'register') => {
    if (firebaseUser) {
      navigate('/teacher');
      return;
    }
    openTeacherAuthModal(tab);
  };

  return (
    <main className="flex-1 flex flex-col justify-center bg-[var(--oem-canvas)] px-3.5 sm:px-6 py-6 sm:py-12 w-full">
      <div className="max-w-5xl mx-auto w-full min-w-0">
        {/* Titre centré épuré */}
        <div className="text-center max-w-3xl mx-auto mb-6 sm:mb-10 oem-fade-up">
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--oem-purple-deep)] leading-tight mb-2.5 text-balance">
            Créez et organisez vos examens scolaires en ligne avec OEM.
          </h1>
          <p className="text-sm sm:text-base text-[var(--oem-text-muted)]">
            {branding.tagline || "L’évaluation scolaire numérique au service du Mali"}
          </p>
        </div>

        {/* Deux cartes symétriques Élèves / Enseignants */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 lg:gap-8 items-stretch">
          {/* Carte Élèves */}
          <div className="bg-white rounded-xl border border-[var(--oem-border)] shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden flex flex-col min-w-0 oem-fade-up-1">
            <div className="bg-[var(--oem-purple-deep)] px-5 sm:px-6 py-3.5 text-center">
              <h2 className="text-base font-bold text-white">Élèves</h2>
            </div>

            <div className="p-5 sm:p-8 flex-1 flex flex-col justify-between gap-5 sm:gap-6">
              <form onSubmit={handleOpenExam} className="space-y-4">
                <div>
                  <label
                    htmlFor="exam-code-input"
                    className="block text-sm font-semibold text-[var(--oem-purple-primary)] mb-2"
                  >
                    Entrez le code de l’examen
                  </label>
                  <input
                    id="exam-code-input"
                    type="text"
                    value={examCode}
                    onChange={(e) => {
                      setExamCode(e.target.value.toUpperCase());
                      if (examCodeError) setExamCodeError(null);
                    }}
                    placeholder="Ex. : OEM-A4F2B1"
                    className="w-full px-4 py-3 rounded-lg border border-[var(--oem-purple-primary)]/45 focus:border-[var(--oem-purple-primary)] focus:ring-2 focus:ring-[var(--oem-purple-primary)]/15 focus:outline-none font-mono text-base tracking-wider uppercase text-[var(--oem-text)] bg-white transition-all"
                  />
                  {examCodeError && (
                    <p className="mt-1.5 text-xs text-red-600 font-medium">{examCodeError}</p>
                  )}
                </div>

                <div className="flex flex-col items-stretch sm:items-end gap-2.5">
                  <button
                    type="submit"
                    disabled={openingExam}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-lg bg-[var(--oem-purple-deep)] text-white text-xs sm:text-sm font-bold tracking-wide hover:bg-[var(--oem-purple-primary)] active:scale-[0.98] transition-all whitespace-nowrap disabled:opacity-70"
                  >
                    {openingExam && <Loader2 className="w-4 h-4 animate-spin" />}
                    {openingExam ? 'CHARGEMENT...' : 'ACCÉDER À L’EXAMEN'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/open-exams')}
                    className="text-xs font-medium text-[var(--oem-purple-primary)] underline hover:text-[var(--oem-purple-deep)] py-1 text-center sm:text-right"
                  >
                    Code oublié ? Voir les examens ouverts
                  </button>
                </div>
              </form>

              <hr className="border-[var(--oem-border)]" />

              <form onSubmit={handleOpenCopy} className="space-y-3">
                <p className="text-sm text-[var(--oem-text)]">
                  Accéder à une copie corrigée ou enregistrée
                </p>

                {showCopyInput && (
                  <div className="oem-fade-up">
                    <input
                      type="text"
                      autoFocus
                      value={copyCode}
                      onChange={(e) => {
                        setCopyCode(e.target.value.toUpperCase());
                        if (copyCodeError) setCopyCodeError(null);
                      }}
                      placeholder="Code de suivi (Ex. : OEM-A1B2C3D4)"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--oem-purple-primary)]/45 focus:border-[var(--oem-purple-primary)] focus:ring-2 focus:ring-[var(--oem-purple-primary)]/15 focus:outline-none font-mono text-base sm:text-sm uppercase transition-all"
                    />
                    {copyCodeError && (
                      <p className="mt-1 text-xs text-red-600 font-medium">{copyCodeError}</p>
                    )}
                  </div>
                )}

                <div className="flex justify-stretch sm:justify-end">
                  <button
                    type="submit"
                    disabled={openingCopy}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg border border-[var(--oem-border)] text-[var(--oem-text)] text-xs font-bold tracking-wide hover:border-[var(--oem-purple-primary)] hover:text-[var(--oem-purple-primary)] active:scale-[0.98] transition-all whitespace-nowrap disabled:opacity-70"
                  >
                    {openingCopy && <Loader2 className="w-4 h-4 animate-spin" />}
                    {openingCopy ? 'OUVERTURE...' : 'ACCÉDER À MA COPIE'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Carte Enseignants */}
          <div className="bg-white rounded-xl border border-[var(--oem-border)] shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden flex flex-col min-w-0 oem-fade-up-2">
            <div className="bg-[var(--oem-purple-secondary)] px-5 sm:px-6 py-3.5 text-center">
              <h2 className="text-base font-bold text-white">Enseignants</h2>
            </div>

            <div className="p-5 sm:p-8 flex-1 flex flex-col justify-between gap-5 sm:gap-6">
              <ul className="space-y-3 sm:space-y-3.5 text-sm sm:text-[15px] text-[var(--oem-text)] leading-relaxed">
                <li>- Créez vos examens et devoirs en quelques clics.</li>
                <li>- Visualisez les notions non comprises par épreuve et par élève.</li>
                <li>- Corrigez automatiquement les QCM, annotez et notez les rédactions.</li>
                <li>- Partagez vos liens par classe et exportez en Excel et PDF.</li>
              </ul>

              <div className="space-y-3 pt-2">
                {authError && (
                  <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {authError}
                  </p>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-end gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => handleTeacherAction('register')}
                    className="px-4 py-2.5 min-h-[44px] rounded-lg border border-[var(--oem-border)] text-[var(--oem-purple-primary)] text-xs sm:text-sm font-bold tracking-wide hover:bg-[var(--oem-purple-soft)] active:scale-[0.98] transition-all whitespace-nowrap text-center"
                  >
                    {firebaseUser ? 'MON ESPACE' : 'CRÉER UN COMPTE'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTeacherAction('login')}
                    className="px-5 py-2.5 min-h-[44px] rounded-lg bg-[var(--oem-purple-secondary)] text-white text-xs sm:text-sm font-bold tracking-wide hover:bg-[var(--oem-purple-primary)] active:scale-[0.98] transition-all whitespace-nowrap text-center"
                  >
                    {firebaseUser ? 'ACCÉDER AUX EXAMENS' : 'SE CONNECTER'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
