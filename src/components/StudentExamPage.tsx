import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudOff,
  Copy,
  KeyRound,
  LayoutGrid,
  List,
  RefreshCw,
  Send,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  fetchActiveClasses,
  fetchActiveSchools,
  fetchExamByCode,
  fetchSubmissionByTrackingCode,
  startOrResumeStudentExam,
  syncStudentSubmission,
} from '../lib/oemService';
import {
  clearLocalDraft,
  loadLocalDraft,
  loadLocalSession,
  saveLocalDraft,
  saveLocalSession,
} from '../lib/offlineDraftStore';
import { compressImageToDataUrl, formatDuration, formatFrenchDate, sanitizeSafeImageSrc } from '../lib/utils';
import { Exam, School, SchoolClass, StudentAnswerValue, Submission } from '../types/oem';
import { OemLogo } from './OemLogo';

interface StudentExamPageProps {
  code: string;
}

export function StudentExamPage({ code }: StudentExamPageProps) {
  const { navigate } = useApp();
  const [loading, setLoading] = useState(true);
  const [exam, setExam] = useState<Exam | null>(null);
  const [schools, setSchools] = useState<School[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Identification state
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [customClass, setCustomClass] = useState('');
  const [selectedSchool, setSelectedSchool] = useState('');
  const [customSchool, setCustomSchool] = useState('');
  const [starting, setStarting] = useState(false);

  // Anti-duplicate / unlock flow
  const [lockedPrompt, setLockedPrompt] = useState<{
    trackingCodePrefix: string;
  } | null>(null);
  const [unlockCode, setUnlockCode] = useState('');

  // Active submission state
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [answers, setAnswers] = useState<Record<string, StudentAnswerValue>>({});
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [timeSpent, setTimeSpent] = useState<number>(0);
  const [syncState, setSyncState] = useState<'synced' | 'saving' | 'offline' | 'pending'>('synced');
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState(false);

  const dirtyRef = useRef(false);
  const answersRef = useRef(answers);
  const timeSpentRef = useRef(timeSpent);
  answersRef.current = answers;
  timeSpentRef.current = timeSpent;

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [examData, schoolsData, classesData] = await Promise.all([
          fetchExamByCode(code),
          fetchActiveSchools(),
          fetchActiveClasses(),
        ]);
        if (!active) return;

        if (!examData) {
          setError(`Aucun examen trouvé avec le code « ${code} ». Vérifiez le code auprès de votre enseignant.`);
          setExam(null);
          return;
        }
        setExam(examData);
        setSchools(schoolsData);
        setClasses(classesData);
        setSelectedClass(examData.className || (classesData[0]?.name ?? '__other__'));
        if (examData.schoolName) {
          setSelectedSchool(
            schoolsData.some((s) => s.name === examData.schoolName)
              ? examData.schoolName
              : '__other__'
          );
          if (!schoolsData.some((s) => s.name === examData.schoolName)) {
            setCustomSchool(examData.schoolName);
          }
        } else {
          setSelectedSchool(schoolsData[0]?.name ?? '__other__');
        }

        // Restauration automatique si une session locale existe déjà pour cet examen
        const localSession = loadLocalSession(examData.code);
        if (localSession) {
          const existingSub = await fetchSubmissionByTrackingCode(localSession.trackingCode);
          if (active && existingSub && existingSub.sessionToken === localSession.sessionToken) {
            const draft = await loadLocalDraft(existingSub.trackingCode);
            const mergedAnswers =
              existingSub.status === 'in_progress' && draft
                ? { ...existingSub.answers, ...draft.answers }
                : existingSub.answers;
            setSubmission(existingSub);
            setAnswers(mergedAnswers || {});
            setTimeSpent(
              Math.max(existingSub.timeSpentSeconds || 0, draft?.timeSpentSeconds || 0)
            );
          }
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Erreur lors du chargement de l'examen.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [code]);

  // Compute remaining seconds based on both durationMinutes and server endAt
  useEffect(() => {
    if (!exam || !submission || submission.status !== 'in_progress') return;

    const computeRemaining = () => {
      const nowMs = Date.now();
      const startedMs = submission.startedAt?.toMillis() || nowMs;
      const durationDeadlineMs = startedMs + exam.durationMinutes * 60 * 1000;
      const serverEndMs = exam.endAt?.toMillis() || durationDeadlineMs;
      const effectiveDeadlineMs = Math.min(durationDeadlineMs, serverEndMs);
      return Math.max(0, Math.floor((effectiveDeadlineMs - nowMs) / 1000));
    };

    setSecondsLeft(computeRemaining());
    const interval = window.setInterval(() => {
      const rem = computeRemaining();
      setSecondsLeft(rem);
      setTimeSpent((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(interval);
  }, [exam, submission]);

  const performSync = useCallback(
    async (submitNow = false) => {
      if (!submission || submission.status !== 'in_progress') return;
      if (!submitNow && !dirtyRef.current) return;

      setSyncState('saving');
      try {
        const updated = await syncStudentSubmission({
          trackingCode: submission.trackingCode,
          answers: answersRef.current,
          timeSpentSeconds: timeSpentRef.current,
          submitNow,
        });
        dirtyRef.current = false;
        setSubmission(updated);
        setSyncState('synced');
        setLastSyncTime(
          new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
        if (submitNow) {
          await clearLocalDraft(submission.trackingCode);
        }
      } catch {
        setSyncState(navigator.onLine ? 'pending' : 'offline');
        if (submitNow) {
          throw new Error("Impossible d'envoyer la copie au serveur. Vos réponses sont sauvegardées localement.");
        }
      }
    },
    [submission]
  );

  // Sauvegarde automatique vers Firebase toutes les 10 secondes
  useEffect(() => {
    if (!submission || submission.status !== 'in_progress') return;
    const timer = window.setInterval(() => {
      void performSync(false);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [submission, performSync]);

  // Remise automatique lorsque le temps est écoulé
  useEffect(() => {
    if (!exam || !submission || submission.status !== 'in_progress') return;
    if (secondsLeft === 0 && timeSpent > 2 && exam.allowAutoSubmit && !submitting) {
      setSubmitting(true);
      void performSync(true)
        .catch(() => {
          // Will retry on next interaction or online event
        })
        .finally(() => setSubmitting(false));
    }
  }, [secondsLeft, timeSpent, exam, submission, submitting, performSync]);

  // Synchronisation automatique au retour de la connexion internet
  useEffect(() => {
    const onOnline = () => {
      if (dirtyRef.current) void performSync(false);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [performSync]);

  const updateAnswer = (questionId: string, value: StudentAnswerValue) => {
    if (!submission || submission.status !== 'in_progress') return;
    dirtyRef.current = true;
    setSyncState('pending');
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: value };
      void saveLocalDraft({
        trackingCode: submission.trackingCode,
        examId: submission.examId,
        answers: next,
        timeSpentSeconds: timeSpentRef.current,
        updatedAtMs: Date.now(),
        pendingSync: true,
      });
      return next;
    });
  };

  const handleStartExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exam) return;
    setError(null);
    setLockedPrompt(null);

    const finalClass = selectedClass === '__other__' ? customClass.trim() : selectedClass.trim();
    const finalSchool = selectedSchool === '__other__' ? customSchool.trim() : selectedSchool.trim();

    if (!lastName.trim() || !firstName.trim() || !finalClass || !finalSchool) {
      setError('Veuillez renseigner votre nom, prénom, classe et établissement.');
      return;
    }

    const nowMs = Date.now();
    if (exam.status !== 'published') {
      setError("Cet examen n'est pas encore ouvert aux élèves.");
      return;
    }
    if (nowMs < exam.startAt.toMillis() - 60000) {
      setError(`Cet examen débutera le ${formatFrenchDate(exam.startAt.toDate())}.`);
      return;
    }
    if (nowMs > exam.endAt.toMillis()) {
      setError(`Cet examen est clôturé depuis le ${formatFrenchDate(exam.endAt.toDate())}.`);
      return;
    }

    setStarting(true);
    try {
      const localSession = loadLocalSession(exam.code);
      const res = await startOrResumeStudentExam({
        exam,
        firstName,
        lastName,
        className: finalClass,
        schoolName: finalSchool,
        localTrackingCode: localSession?.trackingCode,
        localSessionToken: localSession?.sessionToken,
      });

      if (res.outcome === 'locked') {
        setLockedPrompt({ trackingCodePrefix: res.trackingCodePrefix });
        return;
      }

      if (res.outcome === 'started') {
        saveLocalSession({
          examId: exam.code,
          trackingCode: res.submission.trackingCode,
          sessionToken: res.sessionToken,
          identityKey: res.submission.identityKey,
          studentFirstName: res.submission.studentFirstName,
          studentLastName: res.submission.studentLastName,
          studentClass: res.submission.studentClass,
          studentSchool: res.submission.studentSchool,
        });
      }

      setSubmission(res.submission);
      setAnswers(res.submission.answers || {});
      setTimeSpent(res.submission.timeSpentSeconds || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de démarrer l'examen.");
    } finally {
      setStarting(false);
    }
  };

  const handleUnlockByTrackingCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exam) return;
    setError(null);
    setStarting(true);
    try {
      const sub = await fetchSubmissionByTrackingCode(unlockCode);
      if (!sub || sub.examId !== exam.code) {
        setError('Code de suivi invalide pour cet examen.');
        return;
      }
      saveLocalSession({
        examId: exam.code,
        trackingCode: sub.trackingCode,
        sessionToken: sub.sessionToken,
        identityKey: sub.identityKey,
        studentFirstName: sub.studentFirstName,
        studentLastName: sub.studentLastName,
        studentClass: sub.studentClass,
        studentSchool: sub.studentSchool,
      });
      setSubmission(sub);
      setAnswers(sub.answers || {});
      setTimeSpent(sub.timeSpentSeconds || 0);
      setLockedPrompt(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la vérification du code.');
    } finally {
      setStarting(false);
    }
  };

  const handleManualSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await performSync(true);
      setConfirmSubmitOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la remise.');
    } finally {
      setSubmitting(false);
    }
  };

  const isQuestionAnswered = useMemo(() => {
    return (qId: string): boolean => {
      const a = answers[qId];
      if (!a) return false;
      if (a.selectedIndices && a.selectedIndices.length > 0) return true;
      if (a.booleanValue !== undefined) return true;
      if (a.textValue && a.textValue.trim().length > 0) return true;
      if (a.photoDataUrl) return true;
      return false;
    };
  }, [answers]);

  if (loading) {
    return (
      <main className="flex-1 max-w-2xl mx-auto px-4 py-10 w-full">
        <div className="bg-white border border-[var(--oem-border)] rounded-xl overflow-hidden shadow-sm">
          <div className="h-24 oem-skeleton" />
          <div className="p-6 sm:p-8 space-y-4">
            <div className="h-4 w-3/4 rounded oem-skeleton" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="h-11 rounded-lg oem-skeleton" />
              <div className="h-11 rounded-lg oem-skeleton" />
            </div>
            <div className="h-11 rounded-lg oem-skeleton" />
            <div className="h-11 rounded-lg oem-skeleton" />
          </div>
        </div>
      </main>
    );
  }

  if (!exam) {
    return (
      <main className="flex-1 max-w-xl mx-auto px-4 py-16 w-full">
        <div className="bg-white border border-[var(--oem-border)] rounded-xl p-8 text-center shadow-sm">
          <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-[var(--oem-purple-deep)] mb-2">
            Examen introuvable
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

  // Copie déjà remise : écran de confirmation définitive avec code de suivi unique
  if (submission && submission.status !== 'in_progress') {
    return (
      <main className="flex-1 max-w-2xl mx-auto px-4 py-12 w-full">
        <div className="bg-white border border-[var(--oem-border)] rounded-xl p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <OemLogo variant="light" size="md" />
            <div>
              <h1 className="text-xl font-bold text-[var(--oem-purple-deep)]">
                Copie reçue et confirmée
              </h1>
              <p className="text-xs text-[var(--oem-text-muted)]">{exam.title}</p>
            </div>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 mb-6 flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
            <div className="text-sm text-emerald-950">
              <p className="font-bold mb-1">Votre copie a bien été enregistrée sur le serveur.</p>
              <p className="text-xs text-emerald-800">
                Conservez précieusement votre code de suivi ci-dessous pour consulter votre note et
                votre copie corrigée dès la publication des résultats.
              </p>
            </div>
          </div>

          <div className="bg-[var(--oem-purple-soft)] border border-purple-200 rounded-xl p-5 mb-6 text-center">
            <div className="text-xs font-semibold text-[var(--oem-purple-primary)] mb-1">
              Code de suivi unique de votre copie
            </div>
            <div className="text-2xl font-mono font-extrabold tracking-widest text-[var(--oem-purple-deep)] mb-3">
              {submission.trackingCode}
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(submission.trackingCode);
                setCopiedTracking(true);
                window.setTimeout(() => setCopiedTracking(false), 2500);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white border border-purple-200 text-xs font-semibold text-[var(--oem-purple-primary)] hover:bg-purple-50"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedTracking ? 'Code copié !' : 'Copier le code de suivi'}
            </button>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border-t border-[var(--oem-border)] pt-5 mb-6">
            <div>
              <dt className="text-[var(--oem-text-muted)]">Élève</dt>
              <dd className="font-semibold text-[var(--oem-text)]">
                {submission.studentLastName} {submission.studentFirstName}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--oem-text-muted)]">Classe & Établissement</dt>
              <dd className="font-semibold text-[var(--oem-text)]">
                {submission.studentClass} · {submission.studentSchool}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--oem-text-muted)]">Heure de remise</dt>
              <dd className="font-semibold text-[var(--oem-text)]">
                {formatFrenchDate(submission.submittedAt?.toDate() || submission.updatedAt?.toDate())}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--oem-text-muted)]">Temps passé</dt>
              <dd className="font-semibold font-mono tabular-nums text-[var(--oem-text)]">
                {formatDuration(submission.timeSpentSeconds)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-4 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm font-semibold text-[var(--oem-text)] hover:bg-slate-50"
            >
              Retour à l’accueil
            </button>
            <button
              type="button"
              onClick={() => navigate(`/copy/${submission.trackingCode}`)}
              className="px-5 py-2.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-semibold hover:bg-[var(--oem-purple-deep)]"
            >
              Consulter ma copie
            </button>
          </div>
        </div>
      </main>
    );
  }

  // Étape d'identification de l'élève (sans compte traditionnel)
  if (!submission) {
    return (
      <main className="flex-1 max-w-2xl mx-auto px-4 py-10 w-full">
        <div className="bg-white border border-[var(--oem-border)] rounded-xl shadow-sm overflow-hidden">
          <div className="bg-[var(--oem-purple-primary)] px-6 py-5 text-white flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-[var(--oem-gold-bright)] mb-1">
                Code : {exam.code} · {exam.subject}
              </div>
              <h1 className="text-lg sm:text-xl font-bold">{exam.title}</h1>
            </div>
            <OemLogo variant="dark" size="md" />
          </div>

          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap gap-4 text-xs text-[var(--oem-text-muted)] pb-5 mb-6 border-b border-[var(--oem-border)]">
              <span>Classe cible : <strong className="text-[var(--oem-text)]">{exam.className}</strong></span>
              <span>·</span>
              <span>Durée : <strong className="text-[var(--oem-text)]">{exam.durationMinutes} min</strong></span>
              <span>·</span>
              <span>Barème : <strong className="text-[var(--oem-text)]">{exam.totalPoints} pts</strong></span>
              <span>·</span>
              <span>Clôture : <strong className="text-[var(--oem-text)]">{formatFrenchDate(exam.endAt?.toDate())}</strong></span>
            </div>

            {exam.description && (
              <p className="text-sm text-[var(--oem-text)] bg-[var(--oem-purple-soft)]/60 rounded-lg p-4 mb-6">
                {exam.description}
              </p>
            )}

            {lockedPrompt ? (
              <form onSubmit={handleUnlockByTrackingCode} className="space-y-4">
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-950">
                  <div className="flex items-center gap-2 font-bold mb-1">
                    <KeyRound className="w-4 h-4 text-amber-700" />
                    Participation déjà enregistrée
                  </div>
                  <p className="text-xs text-amber-900">
                    Une copie existe déjà pour cet élève ({lockedPrompt.trackingCodePrefix}***).
                    Pour éviter les doublons et l’usurpation d’identité, saisissez votre code de
                    suivi personnel pour reprendre votre copie.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Code de suivi de votre copie
                  </label>
                  <input
                    type="text"
                    required
                    value={unlockCode}
                    onChange={(e) => setUnlockCode(e.target.value.toUpperCase())}
                    placeholder="OEM-XXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 font-mono text-sm uppercase"
                  />
                </div>

                {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setLockedPrompt(null);
                      setError(null);
                    }}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium"
                  >
                    Retour
                  </button>
                  <button
                    type="submit"
                    disabled={starting}
                    className="px-5 py-2.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-bold"
                  >
                    {starting ? 'Vérification...' : 'Reprendre ma copie'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleStartExam} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nom *
                    </label>
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Ex. : TRAORÉ"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Prénom *
                    </label>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Ex. : Aminata"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Classe *
                  </label>
                  <select
                    value={selectedClass}
                    onChange={(e) => setSelectedClass(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm bg-white focus:border-[var(--oem-purple-primary)] focus:outline-none"
                  >
                    {exam.className && !classes.some((c) => c.name === exam.className) && (
                      <option value={exam.className}>{exam.className}</option>
                    )}
                    {classes.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} ({c.level})
                      </option>
                    ))}
                    <option value="__other__">Autre classe...</option>
                  </select>
                  {selectedClass === '__other__' && (
                    <input
                      type="text"
                      required
                      value={customClass}
                      onChange={(e) => setCustomClass(e.target.value)}
                      placeholder="Saisissez votre classe (ex. : TSE)"
                      className="mt-2 w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Établissement *
                  </label>
                  <select
                    value={selectedSchool}
                    onChange={(e) => setSelectedSchool(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm bg-white focus:border-[var(--oem-purple-primary)] focus:outline-none"
                  >
                    {schools.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name} — {s.city}
                      </option>
                    ))}
                    <option value="__other__">Autre établissement...</option>
                  </select>
                  {selectedSchool === '__other__' && (
                    <input
                      type="text"
                      required
                      value={customSchool}
                      onChange={(e) => setCustomSchool(e.target.value)}
                      placeholder="Nom de votre établissement"
                      className="mt-2 w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
                    />
                  )}
                </div>

                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 text-xs text-red-700 font-medium">
                    {error}
                  </div>
                )}

                <div className="pt-2 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="px-4 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm font-medium text-[var(--oem-text-muted)]"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={starting}
                    className="px-6 py-2.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-bold hover:bg-[var(--oem-purple-deep)] transition-colors disabled:opacity-50"
                  >
                    {starting ? 'Ouverture...' : 'Commencer'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    );
  }

  // Interface de composition d'examen
  const questions = exam.questions;
  const lowTimeWarning = secondsLeft <= 600; // Dernières 10 minutes
  const answeredCount = questions.filter((q) => isQuestionAnswered(q.id)).length;

  const renderQuestionCard = (qIndex: number) => {
    const q = questions[qIndex];
    if (!q) return null;
    const val = answers[q.id] || {};

    return (
      <div
        key={q.id}
        className="bg-white border border-[var(--oem-border)] rounded-xl p-6 shadow-sm space-y-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-[var(--oem-purple-secondary)]">
              Question {qIndex + 1} sur {questions.length}
            </span>
            <h2 className="text-base sm:text-lg font-bold text-[var(--oem-text)] mt-1 whitespace-pre-line">
              {q.prompt}
            </h2>
          </div>
          <span className="text-xs font-mono font-semibold text-[var(--oem-text-muted)] shrink-0 tabular-nums">
            {q.points} pt{q.points > 1 ? 's' : ''}
          </span>
        </div>

        {sanitizeSafeImageSrc(q.imageUrl) && (
          <div className="rounded-lg border border-[var(--oem-border)] overflow-hidden bg-slate-50 max-w-xl">
            <img
              src={sanitizeSafeImageSrc(q.imageUrl)}
              alt={`Illustration question ${qIndex + 1}`}
              referrerPolicy="no-referrer"
              className="max-h-80 w-auto object-contain mx-auto"
            />
          </div>
        )}

        {q.type === 'single_choice' && (
          <div className="space-y-2.5">
            {q.options.map((opt, optIdx) => {
              const checked = (val.selectedIndices || []).includes(optIdx);
              return (
                <label
                  key={optIdx}
                  className={`flex items-center gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                    checked
                      ? 'border-[var(--oem-purple-primary)] bg-[var(--oem-purple-soft)]'
                      : 'border-[var(--oem-border)] hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name={`q_${q.id}`}
                    checked={checked}
                    onChange={() => updateAnswer(q.id, { selectedIndices: [optIdx] })}
                    className="accent-[var(--oem-purple-primary)] w-4 h-4"
                  />
                  <span className="text-sm text-[var(--oem-text)]">{opt}</span>
                </label>
              );
            })}
          </div>
        )}

        {q.type === 'multiple_choice' && (
          <div className="space-y-2.5">
            <p className="text-xs text-[var(--oem-text-muted)]">
              Plusieurs réponses peuvent être correctes.
            </p>
            {q.options.map((opt, optIdx) => {
              const selected = val.selectedIndices || [];
              const checked = selected.includes(optIdx);
              return (
                <label
                  key={optIdx}
                  className={`flex items-center gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                    checked
                      ? 'border-[var(--oem-purple-primary)] bg-[var(--oem-purple-soft)]'
                      : 'border-[var(--oem-border)] hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = checked
                        ? selected.filter((i) => i !== optIdx)
                        : [...selected, optIdx];
                      updateAnswer(q.id, { selectedIndices: next });
                    }}
                    className="accent-[var(--oem-purple-primary)] w-4 h-4"
                  />
                  <span className="text-sm text-[var(--oem-text)]">{opt}</span>
                </label>
              );
            })}
          </div>
        )}

        {q.type === 'true_false' && (
          <div className="grid grid-cols-2 gap-3 max-w-sm">
            {[
              { label: 'Vrai', value: true },
              { label: 'Faux', value: false },
            ].map((item) => {
              const active = val.booleanValue === item.value;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => updateAnswer(q.id, { booleanValue: item.value })}
                  className={`py-3 px-4 rounded-lg border text-sm font-semibold transition-colors ${
                    active
                      ? 'border-[var(--oem-purple-primary)] bg-[var(--oem-purple-primary)] text-white'
                      : 'border-[var(--oem-border)] bg-white text-[var(--oem-text)] hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}

        {q.type === 'short_text' && (
          <input
            type="text"
            value={val.textValue || ''}
            onChange={(e) => updateAnswer(q.id, { textValue: e.target.value })}
            placeholder="Saisissez votre réponse courte..."
            className="w-full px-4 py-3 rounded-lg border border-[var(--oem-border)] text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none"
          />
        )}

        {q.type === 'long_text' && (
          <textarea
            rows={6}
            value={val.textValue || ''}
            onChange={(e) => updateAnswer(q.id, { textValue: e.target.value })}
            placeholder="Rédigez votre réponse détaillée..."
            className="w-full px-4 py-3 rounded-lg border border-[var(--oem-border)] text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none"
          />
        )}

        {q.type === 'photo_upload' && (
          <div className="space-y-3">
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-dashed border-[var(--oem-purple-primary)] bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] text-xs sm:text-sm font-semibold cursor-pointer hover:bg-purple-100">
              <Camera className="w-4 h-4" />
              {val.photoDataUrl ? 'Remplacer la photo de ma feuille / schéma' : 'Ajouter une photo (feuille ou schéma)'}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const compressed = await compressImageToDataUrl(file, {
                    maxWidth: 1100,
                    maxHeight: 1100,
                    maxBytes: 120000,
                  });
                  updateAnswer(q.id, { ...val, photoDataUrl: compressed });
                }}
              />
            </label>
            {sanitizeSafeImageSrc(val.photoDataUrl) && (
              <div className="border border-[var(--oem-border)] rounded-lg p-2 bg-slate-50 max-w-md">
                <img
                  src={sanitizeSafeImageSrc(val.photoDataUrl)}
                  alt="Copie photographiée"
                  referrerPolicy="no-referrer"
                  className="max-h-72 w-auto mx-auto rounded"
                />
              </div>
            )}
            <textarea
              rows={2}
              value={val.textValue || ''}
              onChange={(e) => updateAnswer(q.id, { ...val, textValue: e.target.value })}
              placeholder="Note ou précision facultative pour le correcteur..."
              className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <main className="flex-1 bg-[var(--oem-canvas)] pb-12">
      {/* Barre de contrôle de l'examen */}
      <div
        className={`sticky top-14 sm:top-16 z-20 border-b transition-colors ${
          lowTimeWarning
            ? 'bg-red-50 border-red-200 text-red-900'
            : 'bg-white border-[var(--oem-border)] text-[var(--oem-text)]'
        }`}
      >
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <div className="text-xs text-[var(--oem-text-muted)] truncate">
              {submission.studentLastName} {submission.studentFirstName} · {submission.studentClass} · Suivi :{' '}
              <span className="font-mono font-semibold text-[var(--oem-purple-primary)]">
                {submission.trackingCode}
              </span>
            </div>
            <h1 className="text-sm sm:text-base font-bold truncate">{exam.title}</h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {/* Indicateur de synchronisation */}
            <div className="hidden sm:flex items-center gap-1.5 text-xs">
              {syncState === 'offline' ? (
                <>
                  <CloudOff className="w-4 h-4 text-amber-600" />
                  <span className="text-amber-700 font-medium">Hors ligne (sauvé localement)</span>
                </>
              ) : syncState === 'saving' ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[var(--oem-purple-secondary)]" />
                  <span>Synchronisation...</span>
                </>
              ) : (
                <>
                  <Cloud className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700 font-medium">
                    {lastSyncTime ? `Sauvé à ${lastSyncTime}` : 'Sauvegarde auto (10s)'}
                  </span>
                </>
              )}
            </div>

            {/* Minuteur */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-sm font-bold tabular-nums border ${
                lowTimeWarning
                  ? 'bg-red-600 text-white border-red-700'
                  : 'bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] border-purple-200'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{formatDuration(secondsLeft)}</span>
              {lowTimeWarning && <span className="text-[11px] font-sans ml-1">Dernières minutes</span>}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Barre d'outils affichage & grille de questions */}
        <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {questions.map((q, idx) => {
              const answered = isQuestionAnswered(q.id);
              const isCurrent = viewMode === 'single' && idx === currentIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setViewMode('single');
                    setCurrentIdx(idx);
                  }}
                  className={`w-9 h-9 rounded-lg text-xs font-mono font-bold transition-colors border ${
                    isCurrent
                      ? 'bg-[var(--oem-purple-primary)] text-white border-[var(--oem-purple-primary)]'
                      : answered
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-white text-slate-600 border-[var(--oem-border)] hover:bg-slate-50'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--oem-text-muted)] mr-2 tabular-nums">
              {answeredCount}/{questions.length} répondues
            </span>
            <div className="flex items-center bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('single')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium ${
                  viewMode === 'single' ? 'bg-white text-[var(--oem-purple-deep)] shadow-sm' : 'text-slate-600'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />1 par 1
              </button>
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium ${
                  viewMode === 'all' ? 'bg-white text-[var(--oem-purple-deep)] shadow-sm' : 'text-slate-600'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Tout afficher
              </button>
            </div>
          </div>
        </div>

        {/* Questions */}
        {viewMode === 'single' ? (
          <div className="space-y-4">
            {renderQuestionCard(currentIdx)}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[var(--oem-border)] bg-white text-sm font-semibold text-[var(--oem-text)] disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
                Précédent
              </button>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-semibold hover:bg-[var(--oem-purple-deep)]"
                >
                  Suivant
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--oem-gold)] text-white text-sm font-bold hover:bg-amber-700"
                >
                  <Send className="w-4 h-4" />
                  Remettre ma copie
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {questions.map((_, idx) => renderQuestionCard(idx))}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[var(--oem-gold)] text-white text-sm font-bold hover:bg-amber-700"
              >
                <Send className="w-4 h-4" />
                Remettre ma copie
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
      </div>

      {/* Modale de confirmation de remise */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3.5 sm:p-4 oem-backdrop-in">
          <div className="bg-white rounded-xl border border-[var(--oem-border)] max-w-md w-full p-5 sm:p-6 shadow-xl oem-modal-in">
            <h2 className="text-lg font-bold text-[var(--oem-purple-deep)] mb-2">
              Confirmer la remise de votre copie ?
            </h2>
            <p className="text-sm text-[var(--oem-text-muted)] mb-4">
              Vous avez répondu à <strong>{answeredCount}</strong> question(s) sur{' '}
              <strong>{questions.length}</strong>. Une fois remise, la copie ne pourra plus être
              modifiée.
            </p>
            {error && <p className="text-xs text-red-600 mb-3">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium"
              >
                Continuer l’examen
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleManualSubmit()}
                className="px-5 py-2 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-bold disabled:opacity-50"
              >
                {submitting ? 'Envoi en cours...' : 'Confirmer la remise'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
