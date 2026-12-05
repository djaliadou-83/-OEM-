import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { exportResultsToExcel, exportResultsToPdf } from '../../lib/exportUtils';
import {
  computeAutoGrade,
  fetchExamAnswerKey,
  fetchSubmissionsForExam,
  gradeSubmission,
  resetStudentLock,
  saveExamWithAnswerKey,
} from '../../lib/oemService';
import { formatDuration, formatFrenchDate, sanitizeSafeImageSrc } from '../../lib/utils';
import { Exam, ExamAnswerKey, Submission } from '../../types/oem';

interface ExamGradingViewProps {
  exam: Exam;
  onBack: () => void;
  onExamUpdated: (updated: Exam) => void;
}

const STATUS_LABELS: Record<string, string> = {
  in_progress: 'En cours',
  submitted: 'À corriger',
  graded: 'Corrigée',
};

export function ExamGradingView({ exam, onBack, onExamUpdated }: ExamGradingViewProps) {
  const { firebaseUser, profile, isAdmin, branding } = useApp();
  const [loading, setLoading] = useState(true);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [answerKey, setAnswerKey] = useState<ExamAnswerKey | null>(null);
  const [autoGrading, setAutoGrading] = useState(false);
  const [togglingPublish, setTogglingPublish] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Manual grading drawer state
  const [activeSub, setActiveSub] = useState<Submission | null>(null);
  const [editScores, setEditScores] = useState<Record<string, number>>({});
  const [editComments, setEditComments] = useState<Record<string, string>>({});
  const [editTeacherComment, setEditTeacherComment] = useState('');
  const [savingGrade, setSavingGrade] = useState(false);

  const loadData = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [subs, keyDoc] = await Promise.all([
        fetchSubmissionsForExam(exam.code, firebaseUser.uid, isAdmin),
        fetchExamAnswerKey(exam.code),
      ]);
      setSubmissions(subs);
      setAnswerKey(keyDoc);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [exam.code]);

  const stats = useMemo(() => {
    const graded = submissions.filter((s) => s.status === 'graded');
    const avg =
      graded.length > 0
        ? graded.reduce((sum, s) => sum + s.score, 0) / graded.length
        : null;

    // Calcul des questions les plus difficiles (taux de réussite moyen le plus bas)
    const questionDifficulty = exam.questions.map((q) => {
      const scoredSubs = submissions.filter((s) => s.questionScores?.[q.id] !== undefined);
      if (scoredSubs.length === 0) return { prompt: q.prompt, rate: null as number | null };
      const avgRatio =
        scoredSubs.reduce((sum, s) => sum + (s.questionScores[q.id] || 0) / Math.max(0.5, q.points), 0) /
        scoredSubs.length;
      return { prompt: q.prompt, rate: Math.round(avgRatio * 100) };
    });

    const hardest = questionDifficulty
      .filter((d) => d.rate !== null)
      .sort((a, b) => (a.rate ?? 100) - (b.rate ?? 100))
      .slice(0, 3);

    return {
      total: submissions.length,
      submittedCount: submissions.filter((s) => s.status !== 'in_progress').length,
      gradedCount: graded.length,
      avg,
      hardest,
    };
  }, [submissions, exam.questions]);

  const handleAutoGradeAll = async () => {
    setAutoGrading(true);
    try {
      const targets = submissions.filter((s) => s.status !== 'in_progress');
      for (const sub of targets) {
        const result = computeAutoGrade(exam, sub, answerKey);
        await gradeSubmission({
          trackingCode: sub.trackingCode,
          questionScores: result.questionScores,
          questionComments: sub.questionComments || {},
          score: result.score,
          teacherComment: sub.teacherComment || '',
          status: result.hasManualQuestions ? sub.status === 'graded' ? 'graded' : 'submitted' : 'graded',
        });
      }
      await loadData();
    } finally {
      setAutoGrading(false);
    }
  };

  const handleToggleResultsPublished = async () => {
    if (!firebaseUser) return;
    setTogglingPublish(true);
    try {
      const nextPublished = !exam.resultsPublished;
      await saveExamWithAnswerKey({
        exam: {
          code: exam.code,
          title: exam.title,
          description: exam.description,
          subject: exam.subject,
          className: exam.className,
          schoolName: exam.schoolName,
          coefficient: exam.coefficient,
          durationMinutes: exam.durationMinutes,
          totalPoints: exam.totalPoints,
          teacherId: exam.teacherId,
          teacherName: exam.teacherName,
          status: exam.status,
          resultsPublished: nextPublished,
          allowAutoSubmit: exam.allowAutoSubmit,
          startAt: exam.startAt,
          endAt: exam.endAt,
          questions: exam.questions,
        },
        answers: answerKey?.answers || {},
        isNew: false,
        existingCreatedAt: exam.createdAt,
        actorId: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Enseignant',
      });
      onExamUpdated({
        ...exam,
        resultsPublished: nextPublished,
        updatedAt: Timestamp.now(),
      });
    } finally {
      setTogglingPublish(false);
    }
  };

  const openGradingPanel = (sub: Submission) => {
    setActiveSub(sub);
    const initialScores: Record<string, number> = {};
    exam.questions.forEach((q) => {
      initialScores[q.id] = sub.questionScores?.[q.id] ?? 0;
    });
    setEditScores(initialScores);
    setEditComments({ ...(sub.questionComments || {}) });
    setEditTeacherComment(sub.teacherComment || '');
  };

  const handleSaveManualGrade = async () => {
    if (!activeSub) return;
    setSavingGrade(true);
    try {
      const total = Object.values(editScores).reduce((sum, v) => sum + (Number(v) || 0), 0);
      await gradeSubmission({
        trackingCode: activeSub.trackingCode,
        questionScores: editScores,
        questionComments: editComments,
        score: total,
        teacherComment: editTeacherComment,
        status: 'graded',
      });
      setActiveSub(null);
      await loadData();
    } finally {
      setSavingGrade(false);
    }
  };

  const examUrl = `${window.location.origin}${window.location.pathname}#/exam/${exam.code}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `Bonjour, voici le lien pour passer l'examen « ${exam.title} » (${exam.subject} - ${exam.className}) sur OEM :\nCode : ${exam.code}\nLien : ${examUrl}`
  )}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--oem-purple-primary)] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour à mes examens
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(examUrl);
              setCopiedLink(true);
              window.setTimeout(() => setCopiedLink(false), 2000);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--oem-border)] bg-white text-xs font-semibold hover:bg-slate-50"
          >
            <Copy className="w-3.5 h-3.5" />
            {copiedLink ? 'Lien copié !' : `Code : ${exam.code}`}
          </button>

          <a
            href={whatsappShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
          >
            <Share2 className="w-3.5 h-3.5" />
            Partager WhatsApp
          </a>
        </div>
      </div>

      {/* En-tête examen & statistiques */}
      <div className="bg-white border border-[var(--oem-border)] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[var(--oem-purple-secondary)]">
              {exam.subject} · {exam.className} · Barème {exam.totalPoints} pts
            </div>
            <h2 className="text-xl font-bold text-[var(--oem-purple-deep)]">{exam.title}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={autoGrading || submissions.length === 0}
              onClick={() => void handleAutoGradeAll()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold hover:bg-[var(--oem-purple-deep)] disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {autoGrading ? 'Correction...' : 'Correction auto'}
            </button>

            <button
              type="button"
              disabled={togglingPublish}
              onClick={() => void handleToggleResultsPublished()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold border ${
                exam.resultsPublished
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-800'
              }`}
            >
              {exam.resultsPublished ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {exam.resultsPublished ? 'Résultats publiés' : 'Publier les résultats'}
            </button>

            <button
              type="button"
              disabled={submissions.length === 0}
              onClick={() => exportResultsToExcel(exam, submissions)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--oem-border)] bg-white text-xs font-semibold hover:bg-slate-50 disabled:opacity-40"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Excel
            </button>

            <button
              type="button"
              disabled={submissions.length === 0}
              onClick={() => exportResultsToPdf(exam, submissions, branding)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--oem-border)] bg-white text-xs font-semibold hover:bg-slate-50 disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5 text-[var(--oem-purple-primary)]" />
              PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[var(--oem-border)]">
          <div>
            <div className="text-xs text-[var(--oem-text-muted)]">Participations</div>
            <div className="text-2xl font-mono font-bold text-[var(--oem-purple-deep)] tabular-nums">
              {stats.total}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--oem-text-muted)]">Copies remises</div>
            <div className="text-2xl font-mono font-bold text-[var(--oem-purple-deep)] tabular-nums">
              {stats.submittedCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--oem-text-muted)]">Copies corrigées</div>
            <div className="text-2xl font-mono font-bold text-emerald-700 tabular-nums">
              {stats.gradedCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--oem-text-muted)]">Moyenne générale</div>
            <div className="text-2xl font-mono font-bold text-[var(--oem-gold)] tabular-nums">
              {stats.avg !== null ? `${stats.avg.toFixed(2)} / ${exam.totalPoints}` : '—'}
            </div>
          </div>
        </div>

        {stats.hardest.length > 0 && (
          <div className="pt-3 border-t border-[var(--oem-border)]">
            <div className="text-xs font-bold text-slate-700 mb-2">
              Questions les plus difficiles :
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {stats.hardest.map((item, idx) => (
                <div key={idx} className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
                  <div className="font-mono font-bold text-amber-700 mb-1 tabular-nums">
                    Réussite : {item.rate}%
                  </div>
                  <div className="text-slate-700 line-clamp-2">{item.prompt}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Tableau des copies */}
      <div className="bg-white border border-[var(--oem-border)] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--oem-border)] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--oem-purple-deep)]">
            Copies des élèves ({submissions.length})
          </h3>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--oem-purple-primary)] hover:underline"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Actualiser
          </button>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[var(--oem-text-muted)]">
            Chargement des copies...
          </div>
        ) : submissions.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--oem-text-muted)]">
            Aucune copie n’a encore été enregistrée pour cet examen. Partagez le code{' '}
            <strong className="font-mono">{exam.code}</strong> avec vos élèves.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-[var(--oem-border)] text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Élève</th>
                  <th className="py-3 px-4 font-semibold">Classe / Établissement</th>
                  <th className="py-3 px-4 font-semibold">Code suivi</th>
                  <th className="py-3 px-4 font-semibold">Participation / Remise</th>
                  <th className="py-3 px-4 font-semibold text-right">Temps</th>
                  <th className="py-3 px-4 font-semibold text-right">Note</th>
                  <th className="py-3 px-4 font-semibold">Statut</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--oem-border)]">
                {submissions.map((s) => (
                  <tr key={s.trackingCode} className="hover:bg-purple-50/40">
                    <td className="py-3 px-4 font-semibold text-[var(--oem-text)]">
                      {s.studentLastName} {s.studentFirstName}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div>{s.studentClass}</div>
                      <div className="text-[11px] text-slate-400">{s.studentSchool}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{s.trackingCode}</td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums">
                      <div>Début : {formatFrenchDate(s.startedAt?.toDate())}</div>
                      {s.submittedAt && (
                        <div className="text-[11px] text-slate-400">
                          Remise : {formatFrenchDate(s.submittedAt.toDate())}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatDuration(s.timeSpentSeconds)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[var(--oem-purple-deep)]">
                      {s.status === 'graded' ? `${s.score} / ${s.maxScore}` : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-semibold ${
                          s.status === 'graded'
                            ? 'text-emerald-700'
                            : s.status === 'submitted'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {STATUS_LABELS[s.status] || s.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openGradingPanel(s)}
                        className="px-2.5 py-1 rounded bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] font-bold hover:bg-purple-100"
                      >
                        Corriger
                      </button>
                      <button
                        type="button"
                        title="Supprimer la copie et réinitialiser le verrou élève"
                        onClick={async () => {
                          await resetStudentLock(exam.code, s);
                          await loadData();
                        }}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Panneau de correction manuelle */}
      {activeSub && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="bg-white w-full max-w-2xl h-full overflow-y-auto p-6 shadow-2xl space-y-6">
            <div className="flex items-start justify-between border-b border-[var(--oem-border)] pb-4">
              <div>
                <div className="text-xs font-mono text-[var(--oem-purple-secondary)]">
                  {activeSub.trackingCode}
                </div>
                <h3 className="text-lg font-bold text-[var(--oem-purple-deep)]">
                  {activeSub.studentLastName} {activeSub.studentFirstName}
                </h3>
                <p className="text-xs text-[var(--oem-text-muted)]">
                  {activeSub.studentClass} · {activeSub.studentSchool}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSub(null)}
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {exam.questions.map((q, idx) => {
                const ans = activeSub.answers?.[q.id];
                const expected = answerKey?.answers?.[q.id];
                return (
                  <div
                    key={q.id}
                    className="border border-[var(--oem-border)] rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="text-sm font-bold text-[var(--oem-text)]">
                        {idx + 1}. {q.prompt}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          max={q.points}
                          value={editScores[q.id] ?? 0}
                          onChange={(e) =>
                            setEditScores((prev) => ({
                              ...prev,
                              [q.id]: Math.min(q.points, Math.max(0, Number(e.target.value))),
                            }))
                          }
                          className="w-16 px-2 py-1 rounded border border-[var(--oem-purple-primary)] font-mono text-xs font-bold tabular-nums"
                        />
                        <span className="text-xs text-slate-500">/ {q.points}</span>
                      </div>
                    </div>

                    <div className="bg-slate-50 rounded-lg p-3 text-sm text-slate-800 border border-slate-200">
                      <div className="text-[11px] font-semibold text-slate-500 mb-1">
                        Réponse de l’élève :
                      </div>
                      {!ans ? (
                        <span className="italic text-slate-400">Aucune réponse</span>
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
                              className="max-h-72 rounded border border-slate-200"
                            />
                          )}
                          {ans.textValue && <p>{ans.textValue}</p>}
                        </div>
                      ) : (
                        <p className="whitespace-pre-line">{ans.textValue || '—'}</p>
                      )}
                    </div>

                    {expected && (
                      <div className="text-xs text-emerald-800 bg-emerald-50 rounded-lg px-3 py-1.5">
                        <strong>Corrigé attendu : </strong>
                        {q.type === 'single_choice' || q.type === 'multiple_choice'
                          ? (expected.correctOptionIndices || []).map((i) => q.options[i]).join(', ')
                          : q.type === 'true_false'
                          ? expected.correctBoolean
                            ? 'Vrai'
                            : 'Faux'
                          : expected.acceptedText || '—'}
                      </div>
                    )}

                    <input
                      type="text"
                      value={editComments[q.id] || ''}
                      onChange={(e) =>
                        setEditComments((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Annotation pour cette question (optionnel)..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>
                );
              })}
            </div>

            <div className="space-y-3 border-t border-[var(--oem-border)] pt-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Appréciation générale sur la copie
                </label>
                <textarea
                  rows={2}
                  value={editTeacherComment}
                  onChange={(e) => setEditTeacherComment(e.target.value)}
                  placeholder="Ex. : Bon travail d'ensemble, attention à la rédaction..."
                  className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="text-sm font-bold text-[var(--oem-purple-deep)] font-mono tabular-nums">
                  Total :{' '}
                  {Object.values(editScores)
                    .reduce((s, v) => s + (Number(v) || 0), 0)
                    .toFixed(2)}{' '}
                  / {exam.totalPoints}
                </div>
                <button
                  type="button"
                  disabled={savingGrade}
                  onClick={() => void handleSaveManualGrade()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-bold hover:bg-[var(--oem-purple-deep)] disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {savingGrade ? 'Enregistrement...' : 'Valider la correction'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
