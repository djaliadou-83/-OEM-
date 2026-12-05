import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ClipboardPaste,
  ImagePlus,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import {
  fetchActiveClasses,
  fetchActiveSchools,
  fetchActiveSubjects,
  fetchExamAnswerKey,
  saveExamWithAnswerKey,
} from '../../lib/oemService';
import { compressImageToDataUrl, generateExamCode, parseWordQuestions, sanitizeSafeImageSrc } from '../../lib/utils';
import {
  AnswerKeyEntry,
  Exam,
  ExamQuestion,
  ExamStatus,
  QuestionType,
  School,
  SchoolClass,
  Subject,
} from '../../types/oem';

interface ExamEditorViewProps {
  existingExam: Exam | null;
  onBack: () => void;
  onSaved: () => void;
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: 'QCM (1 bonne réponse)',
  multiple_choice: 'QCM (plusieurs réponses)',
  true_false: 'Vrai / Faux',
  short_text: 'Réponse courte',
  long_text: 'Réponse longue / Rédaction',
  photo_upload: 'Photo d’une feuille / schéma par l’élève',
};

function toDateTimeLocal(ts?: Timestamp): string {
  const date = ts ? ts.toDate() : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function ExamEditorView({ existingExam, onBack, onSaved }: ExamEditorViewProps) {
  const { firebaseUser, profile } = useApp();
  const isNew = !existingExam;

  const [schools, setSchools] = useState<School[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);

  const [code, setCode] = useState(existingExam?.code || generateExamCode(6));
  const [title, setTitle] = useState(existingExam?.title || '');
  const [description, setDescription] = useState(existingExam?.description || '');
  const [subject, setSubject] = useState(existingExam?.subject || '');
  const [className, setClassName] = useState(existingExam?.className || '');
  const [schoolName, setSchoolName] = useState(existingExam?.schoolName || profile?.schoolName || '');
  const [coefficient, setCoefficient] = useState<number>(existingExam?.coefficient ?? 2);
  const [durationMinutes, setDurationMinutes] = useState<number>(existingExam?.durationMinutes ?? 60);
  const [status, setStatus] = useState<ExamStatus>(existingExam?.status || 'published');
  const [allowAutoSubmit, setAllowAutoSubmit] = useState<boolean>(
    existingExam?.allowAutoSubmit ?? true
  );
  const [startAtStr, setStartAtStr] = useState(() =>
    existingExam
      ? toDateTimeLocal(existingExam.startAt)
      : toDateTimeLocal(Timestamp.fromDate(new Date()))
  );
  const [endAtStr, setEndAtStr] = useState(() =>
    existingExam
      ? toDateTimeLocal(existingExam.endAt)
      : toDateTimeLocal(Timestamp.fromDate(new Date(Date.now() + 7 * 24 * 3600 * 1000)))
  );

  const [questions, setQuestions] = useState<ExamQuestion[]>(
    existingExam?.questions || [
      {
        id: `q_${Date.now()}`,
        order: 1,
        type: 'single_choice',
        prompt: '',
        points: 2,
        options: ['Option A', 'Option B'],
      },
    ]
  );
  const [answerKey, setAnswerKey] = useState<Record<string, AnswerKeyEntry>>({});

  // Importateur Word
  const [wordModalOpen, setWordModalOpen] = useState(false);
  const [wordText, setWordText] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadCatalogs = async () => {
      const [sch, cls, sub] = await Promise.all([
        fetchActiveSchools(),
        fetchActiveClasses(),
        fetchActiveSubjects(),
      ]);
      if (!active) return;
      setSchools(sch);
      setClasses(cls);
      setSubjects(sub);
      if (!existingExam) {
        if (!subject && sub[0]) setSubject(sub[0].name);
        if (!className && cls[0]) setClassName(cls[0].name);
      }
      if (existingExam) {
        const keyDoc = await fetchExamAnswerKey(existingExam.code);
        if (active && keyDoc) setAnswerKey(keyDoc.answers || {});
      }
    };
    void loadCatalogs();
    return () => {
      active = false;
    };
  }, [existingExam]);

  const totalPoints = questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);

  const addQuestion = (type: QuestionType = 'single_choice') => {
    const id = `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newQ: ExamQuestion = {
      id,
      order: questions.length + 1,
      type,
      prompt: '',
      points: type === 'long_text' || type === 'photo_upload' ? 4 : 2,
      options:
        type === 'single_choice' || type === 'multiple_choice'
          ? ['Réponse A', 'Réponse B', 'Réponse C']
          : type === 'true_false'
          ? ['Vrai', 'Faux']
          : [],
    };
    setQuestions((prev) => [...prev, newQ]);
    if (type === 'single_choice' || type === 'multiple_choice') {
      setAnswerKey((prev) => ({ ...prev, [id]: { correctOptionIndices: [0] } }));
    } else if (type === 'true_false') {
      setAnswerKey((prev) => ({ ...prev, [id]: { correctBoolean: true } }));
    }
  };

  const updateQuestion = (idx: number, patch: Partial<ExamQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== idx) return q;
        const updated = { ...q, ...patch };
        if (patch.type && patch.type !== q.type) {
          if (patch.type === 'single_choice' || patch.type === 'multiple_choice') {
            updated.options = q.options.length >= 2 ? q.options : ['Option A', 'Option B'];
            setAnswerKey((ak) => ({ ...ak, [q.id]: { correctOptionIndices: [0] } }));
          } else if (patch.type === 'true_false') {
            updated.options = ['Vrai', 'Faux'];
            setAnswerKey((ak) => ({ ...ak, [q.id]: { correctBoolean: true } }));
          } else {
            updated.options = [];
            setAnswerKey((ak) => ({ ...ak, [q.id]: {} }));
          }
        }
        return updated;
      })
    );
  };

  const removeQuestion = (idx: number) => {
    if (questions.length <= 1) return;
    const target = questions[idx];
    setQuestions((prev) => prev.filter((_, i) => i !== idx).map((q, i) => ({ ...q, order: i + 1 })));
    setAnswerKey((prev) => {
      const next = { ...prev };
      delete next[target.id];
      return next;
    });
  };

  const handleImportWord = () => {
    const parsed = parseWordQuestions(wordText);
    if (parsed.questions.length === 0) return;
    setQuestions((prev) => {
      const filteredPrev = prev.filter((q) => q.prompt.trim().length > 0);
      const combined = [...filteredPrev, ...parsed.questions].map((q, i) => ({
        ...q,
        order: i + 1,
      }));
      return combined;
    });
    setAnswerKey((prev) => ({ ...prev, ...parsed.answerKey }));
    setWordText('');
    setWordModalOpen(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);

    const cleanedCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9_\-]{4,16}$/.test(cleanedCode)) {
      setError("Le code de l'examen doit contenir entre 4 et 16 caractères (lettres majuscules ou chiffres).");
      return;
    }
    if (!title.trim() || !subject.trim() || !className.trim()) {
      setError('Veuillez renseigner le titre, la matière et la classe.');
      return;
    }
    if (questions.some((q) => !q.prompt.trim())) {
      setError('Chaque question doit contenir un énoncé.');
      return;
    }

    const startDate = new Date(startAtStr);
    const endDate = new Date(endAtStr);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate < startDate) {
      setError('La date de fin doit être postérieure à la date de début.');
      return;
    }

    setSaving(true);
    try {
      await saveExamWithAnswerKey({
        exam: {
          code: cleanedCode,
          title: title.trim(),
          description: description.trim(),
          subject: subject.trim(),
          className: className.trim(),
          schoolName: schoolName.trim(),
          coefficient: Number(coefficient) || 1,
          durationMinutes: Number(durationMinutes) || 60,
          totalPoints: Math.max(1, totalPoints),
          teacherId: existingExam?.teacherId || firebaseUser.uid,
          teacherName:
            existingExam?.teacherName ||
            profile?.displayName ||
            firebaseUser.displayName ||
            'Enseignant',
          status,
          resultsPublished: existingExam?.resultsPublished ?? false,
          allowAutoSubmit,
          startAt: Timestamp.fromDate(startDate),
          endAt: Timestamp.fromDate(endDate),
          questions: questions.map((q, idx) => ({ ...q, order: idx + 1 })),
        },
        answers: answerKey,
        isNew,
        existingCreatedAt: existingExam?.createdAt,
        actorId: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Enseignant',
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement de l'examen.");
    } finally {
      setSaving(false);
    }
  };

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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWordModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--oem-purple-primary)] text-[var(--oem-purple-primary)] text-xs font-bold hover:bg-[var(--oem-purple-soft)]"
          >
            <ClipboardPaste className="w-4 h-4" />
            Coller depuis Word
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Paramètres généraux de l'examen */}
        <div className="bg-white border border-[var(--oem-border)] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-[var(--oem-border)] pb-3">
            <h2 className="text-lg font-bold text-[var(--oem-purple-deep)]">
              {isNew ? 'Nouvel examen' : `Modifier l’examen : ${existingExam.code}`}
            </h2>
            <span className="text-xs font-mono font-bold text-[var(--oem-purple-primary)] tabular-nums">
              Barème total : {totalPoints} pts
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Titre de l’examen *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. : Devoir Surveillé n°2 — Fonctions numériques"
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Code d’accès unique *
              </label>
              <input
                type="text"
                required
                disabled={!isNew}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] font-mono text-sm uppercase disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Consignes / Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Consignes pour les élèves (calculatrice autorisée, barème, etc.)"
              className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Matière *</label>
              <input
                list="oem-subjects-list"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ex. : Mathématiques"
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
              />
              <datalist id="oem-subjects-list">
                {subjects.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Classe *</label>
              <input
                list="oem-classes-list"
                required
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="Ex. : TSE"
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
              />
              <datalist id="oem-classes-list">
                {classes.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Établissement (optionnel)
              </label>
              <input
                list="oem-schools-list"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="Ex. : Lycée Askia Mohamed"
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
              />
              <datalist id="oem-schools-list">
                {schools.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Coefficient</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="20"
                value={coefficient}
                onChange={(e) => setCoefficient(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Durée (min)</label>
              <input
                type="number"
                min="5"
                max="480"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Début</label>
              <input
                type="datetime-local"
                required
                value={startAtStr}
                onChange={(e) => setStartAtStr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--oem-border)] text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Clôture serveur
              </label>
              <input
                type="datetime-local"
                required
                value={endAtStr}
                onChange={(e) => setEndAtStr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--oem-border)] text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[var(--oem-border)]">
            <div className="flex items-center gap-4">
              <label className="text-xs font-semibold text-slate-700">Statut :</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ExamStatus)}
                className="px-3 py-1.5 rounded-lg border border-[var(--oem-border)] text-xs font-semibold bg-white"
              >
                <option value="draft">Brouillon (caché)</option>
                <option value="published">Publié (ouvert aux élèves)</option>
                <option value="closed">Clôturé</option>
              </select>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allowAutoSubmit}
                onChange={(e) => setAllowAutoSubmit(e.target.checked)}
                className="accent-[var(--oem-purple-primary)] w-4 h-4"
              />
              Remise automatique à l’expiration du minuteur
            </label>
          </div>
        </div>

        {/* Questions */}
        <div className="space-y-4">
          {questions.map((q, idx) => {
            const ak = answerKey[q.id] || {};
            return (
              <div
                key={q.id}
                className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold text-[var(--oem-purple-primary)]">
                    Question {idx + 1}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={q.type}
                      onChange={(e) => updateQuestion(idx, { type: e.target.value as QuestionType })}
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--oem-border)] text-xs font-medium bg-white"
                    >
                      {Object.entries(QUESTION_TYPE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1 text-xs">
                      <span className="text-slate-500">Barème :</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        max="100"
                        value={q.points}
                        onChange={(e) => updateQuestion(idx, { points: Number(e.target.value) })}
                        className="w-16 px-2 py-1 rounded border border-[var(--oem-border)] text-xs font-mono tabular-nums"
                      />
                      <span className="text-slate-500">pts</span>
                    </div>

                    <button
                      type="button"
                      disabled={questions.length <= 1}
                      onClick={() => removeQuestion(idx)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 disabled:opacity-30"
                      title="Supprimer la question"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={2}
                  required
                  value={q.prompt}
                  onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
                  placeholder="Énoncé de la question..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--oem-border)] text-sm"
                />

                {/* Image jointe à la question */}
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--oem-border)] text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[var(--oem-purple-secondary)]" />
                    {q.imageUrl ? 'Changer l’image' : 'Ajouter une image / schéma'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await compressImageToDataUrl(file, {
                          maxWidth: 900,
                          maxHeight: 900,
                          maxBytes: 90000,
                        });
                        updateQuestion(idx, { imageUrl: dataUrl });
                      }}
                    />
                  </label>
                  {sanitizeSafeImageSrc(q.imageUrl) && (
                    <div className="flex items-center gap-2">
                      <img
                        src={sanitizeSafeImageSrc(q.imageUrl)}
                        alt="Aperçu"
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 object-cover rounded border border-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() => updateQuestion(idx, { imageUrl: undefined })}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Retirer
                      </button>
                    </div>
                  )}
                </div>

                {/* Configuration des réponses attendues */}
                {(q.type === 'single_choice' || q.type === 'multiple_choice') && (
                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-semibold text-slate-600">
                      Options (cochez la ou les bonnes réponses) :
                    </div>
                    {q.options.map((opt, optIdx) => {
                      const isCorrect = (ak.correctOptionIndices || []).includes(optIdx);
                      return (
                        <div key={optIdx} className="flex items-center gap-2">
                          <input
                            type={q.type === 'single_choice' ? 'radio' : 'checkbox'}
                            name={`ak_${q.id}`}
                            checked={isCorrect}
                            onChange={() => {
                              if (q.type === 'single_choice') {
                                setAnswerKey((prev) => ({
                                  ...prev,
                                  [q.id]: { correctOptionIndices: [optIdx] },
                                }));
                              } else {
                                const current = ak.correctOptionIndices || [];
                                const next = isCorrect
                                  ? current.filter((i) => i !== optIdx)
                                  : [...current, optIdx];
                                setAnswerKey((prev) => ({
                                  ...prev,
                                  [q.id]: { correctOptionIndices: next },
                                }));
                              }
                            }}
                            className="accent-emerald-600 w-4 h-4 shrink-0"
                          />
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const nextOpts = [...q.options];
                              nextOpts[optIdx] = e.target.value;
                              updateQuestion(idx, { options: nextOpts });
                            }}
                            className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--oem-border)] text-sm"
                          />
                          {q.options.length > 2 && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextOpts = q.options.filter((_, i) => i !== optIdx);
                                updateQuestion(idx, { options: nextOpts });
                              }}
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        updateQuestion(idx, {
                          options: [...q.options, `Option ${q.options.length + 1}`],
                        })
                      }
                      className="text-xs font-semibold text-[var(--oem-purple-primary)] hover:underline"
                    >
                      + Ajouter une option
                    </button>
                  </div>
                )}

                {q.type === 'true_false' && (
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-semibold text-slate-600">Bonne réponse :</span>
                    {[
                      { label: 'Vrai', value: true },
                      { label: 'Faux', value: false },
                    ].map((choice) => (
                      <label key={choice.label} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name={`tf_${q.id}`}
                          checked={ak.correctBoolean === choice.value}
                          onChange={() =>
                            setAnswerKey((prev) => ({
                              ...prev,
                              [q.id]: { correctBoolean: choice.value },
                            }))
                          }
                          className="accent-emerald-600"
                        />
                        <span>{choice.label}</span>
                      </label>
                    ))}
                  </div>
                )}

                {q.type === 'short_text' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Réponse(s) acceptée(s) pour la correction automatique (séparez par | si plusieurs)
                    </label>
                    <input
                      type="text"
                      value={ak.acceptedText || ''}
                      onChange={(e) =>
                        setAnswerKey((prev) => ({
                          ...prev,
                          [q.id]: { acceptedText: e.target.value },
                        }))
                      }
                      placeholder="Ex. : Bamako | bamako"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
                    />
                  </div>
                )}

                {(q.type === 'long_text' || q.type === 'photo_upload') && (
                  <p className="text-xs text-[var(--oem-text-muted)]">
                    Correction manuelle par l’enseignant dans l’espace de correction.
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Boutons d'ajout de question */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-[var(--oem-border)] rounded-xl p-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => addQuestion('single_choice')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] text-xs font-bold hover:bg-purple-100"
            >
              <Plus className="w-3.5 h-3.5" />
              QCM
            </button>
            <button
              type="button"
              onClick={() => addQuestion('true_false')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] text-xs font-bold hover:bg-purple-100"
            >
              <Plus className="w-3.5 h-3.5" />
              Vrai / Faux
            </button>
            <button
              type="button"
              onClick={() => addQuestion('short_text')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] text-xs font-bold hover:bg-purple-100"
            >
              <Plus className="w-3.5 h-3.5" />
              Réponse courte
            </button>
            <button
              type="button"
              onClick={() => addQuestion('long_text')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] text-xs font-bold hover:bg-purple-100"
            >
              <Plus className="w-3.5 h-3.5" />
              Rédaction
            </button>
            <button
              type="button"
              onClick={() => addQuestion('photo_upload')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] text-xs font-bold hover:bg-purple-100"
            >
              <Plus className="w-3.5 h-3.5" />
              Photo de feuille
            </button>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-bold hover:bg-[var(--oem-purple-deep)] disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Enregistrement...' : 'Enregistrer l’examen'}
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700 font-medium">
            {error}
          </div>
        )}
      </form>

      {/* Modale Import Word */}
      {wordModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[var(--oem-border)] max-w-2xl w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[var(--oem-purple-deep)]">
                Importer des questions depuis Word / Texte
              </h3>
              <button
                type="button"
                onClick={() => setWordModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--oem-text-muted)]">
              Séparez chaque question par une ligne vide. Préfixez la bonne réponse par{' '}
              <code className="font-mono bg-slate-100 px-1 rounded">*</code> pour les QCM.
            </p>
            <textarea
              rows={9}
              value={wordText}
              onChange={(e) => setWordText(e.target.value)}
              placeholder={`1. Quelle est la capitale du Mali ?\nA) Ségou\n*B) Bamako\nC) Sikasso\n\n2. Expliquez le théorème de Pythagore.`}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--oem-border)] font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWordModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleImportWord}
                className="px-5 py-2 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-bold"
              >
                Importer les questions
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
