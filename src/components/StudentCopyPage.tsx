import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Download, FileText } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { exportStudentCopyToPdf } from '../lib/exportUtils';
import { fetchExamByCode, fetchSubmissionByTrackingCode } from '../lib/oemService';
import { formatDuration, formatFrenchDate, sanitizeSafeImageSrc } from '../lib/utils';
import { Exam, Submission } from '../types/oem';
import { OemLogo } from './OemLogo';

interface StudentCopyPageProps {
  trackingCode: string;
}

export function StudentCopyPage({ trackingCode }: StudentCopyPageProps) {
  const { navigate, branding } = useApp();
  const [loading, setLoading] = useState(true);
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [exam, setExam] = useState<Exam | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const sub = await fetchSubmissionByTrackingCode(trackingCode);
        if (!active) return;
        if (!sub) {
          setError(`Aucune copie trouvée avec le code de suivi « ${trackingCode} ».`);
          return;
        }
        setSubmission(sub);
        const examData = await fetchExamByCode(sub.examId);
        if (active) setExam(examData);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Erreur lors du chargement de la copie.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [trackingCode]);

  if (loading) {
    return (
      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 py-8 w-full space-y-5">
        <div className="bg-white border border-[var(--oem-border)] rounded-xl p-6 space-y-4">
          <div className="h-6 w-2/3 rounded oem-skeleton" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3">
            <div className="h-10 rounded oem-skeleton" />
            <div className="h-10 rounded oem-skeleton" />
            <div className="h-10 rounded oem-skeleton" />
            <div className="h-10 rounded oem-skeleton" />
          </div>
        </div>
        <div className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-3">
          <div className="h-5 w-1/2 rounded oem-skeleton" />
          <div className="h-16 rounded-lg oem-skeleton" />
        </div>
      </main>
    );
  }

  if (!submission) {
    return (
      <main className="flex-1 max-w-xl mx-auto px-4 py-16 w-full">
        <div className="bg-white border border-[var(--oem-border)] rounded-xl p-8 text-center">
          <FileText className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-[var(--oem-purple-deep)] mb-2">
            Copie introuvable
          </h1>
          <p className="text-sm text-[var(--oem-text-muted)] mb-6">{error}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à l’accueil
          </button>
        </div>
      </main>
    );
  }

  const resultsVisible = Boolean(exam?.resultsPublished && submission.status === 'graded');

  return (
    <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 py-8 w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--oem-purple-primary)] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Accueil
        </button>

        <div className="flex items-center gap-2">
          {submission.status === 'in_progress' && (
            <button
              type="button"
              onClick={() => navigate(`/exam/${submission.examId}`)}
              className="px-4 py-2 rounded-lg bg-[var(--oem-gold)] text-white text-xs font-bold"
            >
              Reprendre l’examen
            </button>
          )}
          {exam && (
            <button
              type="button"
              onClick={() => exportStudentCopyToPdf(exam, submission, branding)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-semibold hover:bg-[var(--oem-purple-deep)]"
            >
              <Download className="w-4 h-4" />
              Télécharger PDF
            </button>
          )}
        </div>
      </div>

      {/* En-tête de copie */}
      <div className="bg-white border border-[var(--oem-border)] rounded-xl p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[var(--oem-border)]">
          <div className="flex items-center gap-3">
            <OemLogo variant="light" size="md" />
            <div>
              <div className="text-xs font-mono text-[var(--oem-purple-secondary)]">
                Suivi : {submission.trackingCode} · Examen : {submission.examId}
              </div>
              <h1 className="text-xl font-bold text-[var(--oem-purple-deep)]">
                {submission.examTitle}
              </h1>
            </div>
          </div>

          <div className="text-left sm:text-right">
            {resultsVisible ? (
              <div className="bg-[var(--oem-purple-soft)] border border-purple-200 rounded-xl px-4 py-2">
                <div className="text-xs text-[var(--oem-purple-primary)] font-semibold">
                  Note obtenue
                </div>
                <div className="text-2xl font-mono font-extrabold text-[var(--oem-purple-deep)] tabular-nums">
                  {submission.score} / {submission.maxScore}
                </div>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                <Clock className="w-4 h-4" />
                {submission.status === 'in_progress'
                  ? 'Composition en cours'
                  : 'En attente de publication des résultats'}
              </div>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 text-xs">
          <div>
            <dt className="text-[var(--oem-text-muted)]">Élève</dt>
            <dd className="font-semibold text-[var(--oem-text)]">
              {submission.studentLastName} {submission.studentFirstName}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--oem-text-muted)]">Classe</dt>
            <dd className="font-semibold text-[var(--oem-text)]">{submission.studentClass}</dd>
          </div>
          <div>
            <dt className="text-[var(--oem-text-muted)]">Établissement</dt>
            <dd className="font-semibold text-[var(--oem-text)]">{submission.studentSchool}</dd>
          </div>
          <div>
            <dt className="text-[var(--oem-text-muted)]">Temps / Remise</dt>
            <dd className="font-semibold text-[var(--oem-text)] tabular-nums">
              {formatDuration(submission.timeSpentSeconds)} ·{' '}
              {formatFrenchDate(submission.submittedAt?.toDate())}
            </dd>
          </div>
        </dl>

        {resultsVisible && submission.teacherComment && (
          <div className="mt-5 p-4 rounded-lg bg-[var(--oem-purple-soft)] text-sm text-[var(--oem-purple-deep)]">
            <span className="font-bold">Appréciation générale : </span>
            {submission.teacherComment}
          </div>
        )}
      </div>

      {/* Détail des réponses */}
      {exam && (
        <div className="space-y-4">
          {exam.questions.map((q, idx) => {
            const ans = submission.answers[q.id];
            const pts = submission.questionScores?.[q.id];
            const comment = submission.questionComments?.[q.id];

            return (
              <div
                key={q.id}
                className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-2"
              >
                <div className="flex items-start justify-between gap-4">
                  <h2 className="text-sm font-bold text-[var(--oem-text)]">
                    {idx + 1}. {q.prompt}
                  </h2>
                  <span className="text-xs font-mono font-semibold text-[var(--oem-purple-primary)] shrink-0 tabular-nums">
                    {resultsVisible && pts !== undefined ? `${pts} / ${q.points} pts` : `${q.points} pts`}
                  </span>
                </div>

                <div className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3 border border-slate-200">
                  {!ans ? (
                    <span className="italic text-slate-400">Aucune réponse enregistrée</span>
                  ) : q.type === 'single_choice' || q.type === 'multiple_choice' ? (
                    <span>
                      {(ans.selectedIndices || []).map((i) => q.options[i]).join(', ') || '—'}
                    </span>
                  ) : q.type === 'true_false' ? (
                    <span>
                      {ans.booleanValue === undefined ? '—' : ans.booleanValue ? 'Vrai' : 'Faux'}
                    </span>
                  ) : q.type === 'photo_upload' ? (
                    <div className="space-y-2">
                      {sanitizeSafeImageSrc(ans.photoDataUrl) && (
                        <img
                          src={sanitizeSafeImageSrc(ans.photoDataUrl)}
                          alt="Feuille élève"
                          referrerPolicy="no-referrer"
                          className="max-h-64 rounded border border-slate-200"
                        />
                      )}
                      {ans.textValue && <p>{ans.textValue}</p>}
                    </div>
                  ) : (
                    <p className="whitespace-pre-line">{ans.textValue || '—'}</p>
                  )}
                </div>

                {resultsVisible && comment && (
                  <div className="flex items-start gap-2 text-xs text-[var(--oem-purple-deep)] bg-purple-50 rounded-lg p-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[var(--oem-purple-primary)] shrink-0 mt-0.5" />
                    <span>{comment}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
