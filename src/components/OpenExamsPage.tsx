import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Clock, RefreshCw } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { fetchPublishedExams } from '../lib/oemService';
import { formatFrenchDate } from '../lib/utils';
import { Exam } from '../types/oem';

export function OpenExamsPage() {
  const { navigate } = useApp();
  const [loading, setLoading] = useState(true);
  const [exams, setExams] = useState<Exam[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const list = await fetchPublishedExams();
        if (active) {
          const nowMs = Date.now();
          setExams(list.filter((e) => !e.endAt || e.endAt.toMillis() >= nowMs));
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filtered = exams.filter((e) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      e.title.toLowerCase().includes(q) ||
      e.code.toLowerCase().includes(q) ||
      e.subject.toLowerCase().includes(q) ||
      e.className.toLowerCase().includes(q)
    );
  });

  return (
    <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-8 w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oem-purple-primary)] hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Retour à l’accueil
          </button>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--oem-purple-deep)]">
            Examens actuellement ouverts
          </h1>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrer par matière, classe ou code..."
          className="w-full sm:w-72 px-3.5 py-2 rounded-lg border border-[var(--oem-border)] bg-white text-sm focus:border-[var(--oem-purple-primary)] focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="bg-white border border-[var(--oem-border)] rounded-xl p-12 text-center">
          <RefreshCw className="w-6 h-6 animate-spin text-[var(--oem-purple-primary)] mx-auto" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[var(--oem-border)] rounded-xl p-10 text-center text-sm text-[var(--oem-text-muted)]">
          Aucun examen ouvert trouvé pour le moment.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((ex) => (
            <div
              key={ex.code}
              className="bg-white border border-[var(--oem-border)] rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-[var(--oem-purple-primary)]">
                    {ex.code}
                  </span>
                  <span className="text-[var(--oem-text-muted)]">
                    {ex.subject} · {ex.className}
                  </span>
                </div>
                <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">{ex.title}</h2>
                <div className="flex items-center gap-1.5 text-xs text-[var(--oem-text-muted)]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {ex.durationMinutes} min · Clôture : {formatFrenchDate(ex.endAt?.toDate())}
                  </span>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => navigate(`/exam/${ex.code}`)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold hover:bg-[var(--oem-purple-deep)]"
                >
                  Participer
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
