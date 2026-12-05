import { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  Edit3,
  FileCheck2,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { deleteExam, fetchTeacherExams } from '../../lib/oemService';
import { formatFrenchDate } from '../../lib/utils';
import { Exam } from '../../types/oem';
import { TeacherAuthPanel } from '../TeacherAuthModal';
import { ExamEditorView } from './ExamEditorView';
import { ExamGradingView } from './ExamGradingView';

export function TeacherDashboard() {
  const { firebaseUser, profile, authReady } = useApp();
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'list' | 'edit' | 'grade'>('list');
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadExams = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const list = await fetchTeacherExams(firebaseUser.uid);
      setExams(list);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      void loadExams();
    } else if (authReady) {
      setLoading(false);
    }
  }, [authReady, firebaseUser, loadExams]);

  if (!authReady) {
    return (
      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 py-8 w-full space-y-6">
        <div className="h-8 w-64 rounded oem-skeleton" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[0, 1].map((idx) => (
            <div key={idx} className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-3">
              <div className="h-4 w-32 rounded oem-skeleton" />
              <div className="h-5 w-3/4 rounded oem-skeleton" />
              <div className="h-10 rounded-lg oem-skeleton" />
            </div>
          ))}
        </div>
      </main>
    );
  }

  if (!firebaseUser) {
    return (
      <main className="flex-1 max-w-md mx-auto px-4 py-10 sm:py-14 w-full flex items-center">
        <TeacherAuthPanel initialTab="login" />
      </main>
    );
  }

  if (profile?.status === 'disabled') {
    return (
      <main className="flex-1 max-w-lg mx-auto px-4 py-16 w-full">
        <div className="bg-white border border-red-200 rounded-xl p-8 text-center space-y-3">
          <h1 className="text-lg font-bold text-red-700">Compte désactivé</h1>
          <p className="text-sm text-slate-600">
            Votre compte enseignant a été suspendu par l’administration générale d’OEM.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 py-8 w-full">
      {mode === 'edit' ? (
        <ExamEditorView
          existingExam={selectedExam}
          onBack={() => {
            setSelectedExam(null);
            setMode('list');
          }}
          onSaved={() => {
            setSelectedExam(null);
            setMode('list');
            void loadExams();
          }}
        />
      ) : mode === 'grade' && selectedExam ? (
        <ExamGradingView
          exam={selectedExam}
          onBack={() => {
            setSelectedExam(null);
            setMode('list');
            void loadExams();
          }}
          onExamUpdated={(updated) => {
            setSelectedExam(updated);
            setExams((prev) => prev.map((e) => (e.code === updated.code ? updated : e)));
          }}
        />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-[var(--oem-purple-deep)]">
                Mes examens et évaluations
              </h1>
              <p className="text-xs sm:text-sm text-[var(--oem-text-muted)]">
                Connecté en tant que {profile?.displayName || firebaseUser.displayName}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedExam(null);
                setMode('edit');
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-bold hover:bg-[var(--oem-purple-deep)] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Créer un examen
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5" aria-label="Chargement des examens">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-4 w-24 rounded oem-skeleton" />
                    <div className="h-4 w-16 rounded oem-skeleton" />
                  </div>
                  <div className="h-5 w-3/4 rounded oem-skeleton" />
                  <div className="h-4 w-2/3 rounded oem-skeleton" />
                  <div className="h-9 rounded-lg oem-skeleton mt-2" />
                </div>
              ))}
            </div>
          ) : exams.length === 0 ? (
            <div className="bg-white border border-[var(--oem-border)] rounded-xl p-10 sm:p-12 text-center space-y-4 oem-fade-up">
              <p className="text-sm text-[var(--oem-text-muted)]">
                Vous n’avez encore créé aucun examen. Cliquez sur « Créer un examen » pour démarrer.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedExam(null);
                  setMode('edit');
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-[var(--oem-gold)] text-white text-sm font-bold active:scale-[0.98] transition-transform"
              >
                <Plus className="w-4 h-4" />
                Créer mon premier examen
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 oem-fade-up">
              {exams.map((exam) => {
                const examUrl = `${window.location.origin}${window.location.pathname}#/exam/${exam.code}`;
                const waUrl = `https://wa.me/?text=${encodeURIComponent(
                  `Examen OEM : ${exam.title} (${exam.subject} - ${exam.className})\nCode : ${exam.code}\nLien : ${examUrl}`
                )}`;
                return (
                  <div
                    key={exam.code}
                    className="bg-white border border-[var(--oem-border)] rounded-xl p-5 flex flex-col justify-between gap-4 hover:shadow-md hover:border-[var(--oem-purple-secondary)]/50 transition-all duration-200 min-w-0"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold text-[var(--oem-purple-primary)]">
                          Code : {exam.code}
                        </span>
                        <span
                          className={`font-semibold ${
                            exam.status === 'published'
                              ? 'text-emerald-700'
                              : exam.status === 'closed'
                              ? 'text-slate-500'
                              : 'text-amber-700'
                          }`}
                        >
                          {exam.status === 'published'
                            ? 'Publié'
                            : exam.status === 'closed'
                            ? 'Clôturé'
                            : 'Brouillon'}
                        </span>
                      </div>

                      <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">
                        {exam.title}
                      </h2>

                      <div className="text-xs text-[var(--oem-text-muted)]">
                        {exam.subject} · {exam.className} · {exam.questions.length} question(s) ·{' '}
                        {exam.totalPoints} pts · {exam.durationMinutes} min
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Clôture : {formatFrenchDate(exam.endAt?.toDate())}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--oem-border)]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(examUrl);
                            setCopiedId(exam.code);
                            window.setTimeout(() => setCopiedId(null), 2000);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--oem-border)] text-xs font-medium hover:bg-slate-50"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          {copiedId === exam.code ? 'Copié' : 'Lien'}
                        </button>

                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedExam(exam);
                            setMode('edit');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--oem-border)] text-xs font-semibold hover:bg-slate-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Modifier
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedExam(exam);
                            setMode('grade');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold hover:bg-[var(--oem-purple-deep)]"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          Copies
                        </button>
                        <button
                          type="button"
                          title="Supprimer l'examen"
                          onClick={async () => {
                            await deleteExam(
                              exam.code,
                              firebaseUser.uid,
                              profile?.displayName || firebaseUser.displayName || 'Enseignant'
                            );
                            await loadExams();
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
