import React, { useState } from 'react';
import { useApp } from '../contexts/AppContext';

export function HomePage() {
  const { navigate, firebaseUser, signInWithGoogle, authError, branding } = useApp();
  const [examCode, setExamCode] = useState('');
  const [examCodeError, setExamCodeError] = useState<string | null>(null);
  const [showCopyInput, setShowCopyInput] = useState(false);
  const [copyCode, setCopyCode] = useState('');
  const [copyCodeError, setCopyCodeError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const handleOpenExam = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = examCode.trim().toUpperCase();
    if (!/^[A-Z0-9_\-]{4,16}$/.test(cleaned)) {
      setExamCodeError("Saisissez un code d'examen valide (ex. : OEM-A4F2B1).");
      return;
    }
    setExamCodeError(null);
    navigate(`/exam/${cleaned}`);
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
    navigate(`/copy/${cleaned}`);
  };

  const handleTeacherConnect = async () => {
    if (firebaseUser) {
      navigate('/teacher');
      return;
    }
    setSigningIn(true);
    try {
      const user = await signInWithGoogle();
      if (user) navigate('/teacher');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <main className="flex-1 flex flex-col justify-center bg-[var(--oem-canvas)] px-4 sm:px-6 py-8 sm:py-12">
      <div className="max-w-5xl mx-auto w-full">
        {/* Titre centré épuré */}
        <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-10">
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--oem-purple-deep)] leading-tight mb-2.5 text-balance">
            Créez et organisez vos examens scolaires en ligne avec OEM.
          </h1>
          <p className="text-sm sm:text-base text-[var(--oem-text-muted)]">
            {branding.tagline || "L’évaluation scolaire numérique au service du Mali"}
          </p>
        </div>

        {/* Deux cartes symétriques Élèves / Enseignants */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 items-stretch">
          {/* Carte Élèves */}
          <div className="bg-white rounded-xl border border-[var(--oem-border)] shadow-sm overflow-hidden flex flex-col">
            <div className="bg-[var(--oem-purple-deep)] px-6 py-3.5 text-center">
              <h2 className="text-base font-bold text-white">Élèves</h2>
            </div>

            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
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
                    className="w-full px-4 py-3 rounded-lg border border-[var(--oem-purple-primary)]/45 focus:border-[var(--oem-purple-primary)] focus:outline-none font-mono text-base tracking-wider uppercase text-[var(--oem-text)] bg-white"
                  />
                  {examCodeError && (
                    <p className="mt-1.5 text-xs text-red-600 font-medium">{examCodeError}</p>
                  )}
                </div>

                <div className="flex flex-col items-end gap-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-[var(--oem-purple-deep)] text-white text-xs sm:text-sm font-bold tracking-wide hover:bg-[var(--oem-purple-primary)] transition-colors whitespace-nowrap"
                  >
                    ACCÉDER À L’EXAMEN
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/open-exams')}
                    className="text-xs font-medium text-[var(--oem-purple-primary)] underline hover:text-[var(--oem-purple-deep)]"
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
                  <div>
                    <input
                      type="text"
                      autoFocus
                      value={copyCode}
                      onChange={(e) => {
                        setCopyCode(e.target.value.toUpperCase());
                        if (copyCodeError) setCopyCodeError(null);
                      }}
                      placeholder="Code de suivi (Ex. : OEM-A1B2C3D4)"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--oem-purple-primary)]/45 focus:border-[var(--oem-purple-primary)] focus:outline-none font-mono text-sm uppercase"
                    />
                    {copyCodeError && (
                      <p className="mt-1 text-xs text-red-600 font-medium">{copyCodeError}</p>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg border border-[var(--oem-border)] text-[var(--oem-text)] text-xs font-bold tracking-wide hover:border-[var(--oem-purple-primary)] hover:text-[var(--oem-purple-primary)] transition-colors whitespace-nowrap"
                  >
                    ACCÉDER À MA COPIE
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Carte Enseignants */}
          <div className="bg-white rounded-xl border border-[var(--oem-border)] shadow-sm overflow-hidden flex flex-col">
            <div className="bg-[var(--oem-purple-secondary)] px-6 py-3.5 text-center">
              <h2 className="text-base font-bold text-white">Enseignants</h2>
            </div>

            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
              <ul className="space-y-3.5 text-sm sm:text-[15px] text-[var(--oem-text)] leading-relaxed">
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

                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => void handleTeacherConnect()}
                    className="px-4 py-2.5 rounded-lg border border-[var(--oem-border)] text-[var(--oem-purple-primary)] text-xs sm:text-sm font-bold tracking-wide hover:bg-[var(--oem-purple-soft)] transition-colors whitespace-nowrap disabled:opacity-60"
                  >
                    {firebaseUser ? 'MON ESPACE' : 'CRÉER UN COMPTE'}
                  </button>
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => void handleTeacherConnect()}
                    className="px-5 py-2.5 rounded-lg bg-[var(--oem-purple-secondary)] text-white text-xs sm:text-sm font-bold tracking-wide hover:bg-[var(--oem-purple-primary)] transition-colors whitespace-nowrap disabled:opacity-60"
                  >
                    {firebaseUser
                      ? 'ACCÉDER AUX EXAMENS'
                      : signingIn
                      ? 'CONNEXION...'
                      : 'SE CONNECTER'}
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
