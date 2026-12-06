import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  Globe,
  Image as ImageIcon,
  Laptop,
  MailCheck,
  Palette,
  Radio,
  RefreshCw,
  Save,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Smartphone,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../../lib/firebase';
import {
  DEFAULT_PLATFORM_SETTINGS,
  fetchActiveClasses,
  fetchActiveSchools,
  fetchActiveSubjects,
  fetchAdminDashboardMetrics,
  fetchAllClassesAdmin,
  fetchAllExamsAdmin,
  fetchAllSchoolsAdmin,
  fetchAllSubjectsAdmin,
  fetchPlatformSettings,
  fetchPublishedExams,
  markContactMessageHandled,
  saveBrandingSettings,
  savePlatformSettings,
  saveSchool,
  saveSchoolClass,
  saveSubject,
  subscribeActivityLogsAdmin,
  subscribeAllAdmins,
  subscribeAllUsersAdmin,
  subscribeContactMessagesAdmin,
  subscribePlatformSummary,
  subscribeTrafficEventsAdmin,
  syncPlatformSummaryExactAdmin,
  toggleAdminRole,
  updateAdminGateCodeHash,
  updateUserStatusAdmin,
} from '../../lib/oemService';
import { compressImageToDataUrl, formatFrenchDate, sanitizeSafeImageSrc, sha256Hex } from '../../lib/utils';
import {
  ActivityLog,
  ContactMessage,
  Exam,
  PlatformSettings,
  PlatformSummary,
  School,
  SchoolClass,
  SchoolType,
  Subject,
  TrafficEvent,
  TrafficEventType,
  UserProfile,
} from '../../types/oem';
import { ExamGradingView } from '../teacher/ExamGradingView';

type AdminTab =
  | 'overview'
  | 'users'
  | 'traffic'
  | 'branding'
  | 'schools'
  | 'catalogs'
  | 'exams'
  | 'settings';

export function AdminDashboard() {
  const {
    firebaseUser,
    profile,
    isAdmin,
    adminCodeHash,
    setAdminCodeHash,
    authReady,
    branding,
    refreshBranding,
    navigate,
    openTeacherAuthModal,
    sendAdminVerificationEmail,
    reloadAndRefreshAdmin,
  } = useApp();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [newDevCode, setNewDevCode] = useState('');
  const [savingDevCode, setSavingDevCode] = useState(false);
  const [devCodeSavedMsg, setDevCodeSavedMsg] = useState(false);

  const [metrics, setMetrics] = useState({
    totalExams: 0,
    totalSubmissions: 0,
    totalSchools: 0,
    totalTeachers: 0,
  });
  const [liveSummary, setLiveSummary] = useState<PlatformSummary | null>(null);
  const [schools, setSchools] = useState<School[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [adminIds, setAdminIds] = useState<string[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [trafficEvents, setTrafficEvents] = useState<TrafficEvent[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [selectedExamForView, setSelectedExamForView] = useState<Exam | null>(null);

  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'teacher' | 'admin'>('all');
  const [trafficFilter, setTrafficFilter] = useState<'all' | 'signup' | 'auth' | 'pages' | 'exams'>('all');
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);
  const [sendingVerify, setSendingVerify] = useState(false);

  // Identité visuelle form
  const [platformName, setPlatformName] = useState(branding.platformName);
  const [tagline, setTagline] = useState(branding.tagline);
  const [logoLight, setLogoLight] = useState(branding.logoLight);
  const [logoDark, setLogoDark] = useState(branding.logoDark);
  const [favicon, setFavicon] = useState(branding.favicon);
  const [mobileLogo, setMobileLogo] = useState(branding.mobileLogo);
  const [savingBranding, setSavingBranding] = useState(false);
  const [brandingSavedMsg, setBrandingSavedMsg] = useState(false);

  // Platform settings form
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(
    DEFAULT_PLATFORM_SETTINGS
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // School form
  const [schoolName, setSchoolName] = useState('');
  const [schoolCity, setSchoolCity] = useState('Bamako');
  const [schoolType, setSchoolType] = useState<SchoolType>('Lycée');

  // Class & Subject forms
  const [className, setClassName] = useState('');
  const [classLevel, setClassLevel] = useState('Lycée');
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');

  useEffect(() => {
    setPlatformName(branding.platformName);
    setTagline(branding.tagline);
    setLogoLight(branding.logoLight);
    setLogoDark(branding.logoDark);
    setFavicon(branding.favicon);
    setMobileLogo(branding.mobileLogo);
  }, [branding]);

  const hasAccess = Boolean(adminCodeHash) || isAdmin;

  const loadAdminData = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    try {
      const [m, sch, cls, sub, exm, plat] = await Promise.all([
        fetchAdminDashboardMetrics().catch(() => ({
          totalExams: 0,
          totalSubmissions: 0,
          totalSchools: 0,
          totalTeachers: 0,
        })),
        isAdmin ? fetchAllSchoolsAdmin().catch(() => []) : fetchActiveSchools().catch(() => []),
        isAdmin ? fetchAllClassesAdmin().catch(() => []) : fetchActiveClasses().catch(() => []),
        isAdmin ? fetchAllSubjectsAdmin().catch(() => []) : fetchActiveSubjects().catch(() => []),
        isAdmin ? fetchAllExamsAdmin().catch(() => []) : fetchPublishedExams().catch(() => []),
        fetchPlatformSettings().catch(() => DEFAULT_PLATFORM_SETTINGS),
      ]);
      setMetrics(m);
      setSchools(sch);
      setClasses(cls);
      setSubjects(sub);
      setExams(exm);
      setPlatformSettings(plat);
    } finally {
      setLoading(false);
    }
  }, [hasAccess, isAdmin]);

  useEffect(() => {
    if (authReady && hasAccess) {
      void loadAdminData();
    } else if (authReady) {
      setLoading(false);
    }
  }, [authReady, hasAccess, loadAdminData]);

  // Real-time Firestore subscriptions (auto-cleaned on unmount)
  useEffect(() => {
    if (!authReady || !hasAccess) return;
    const unsubs: Array<() => void> = [];

    unsubs.push(
      subscribePlatformSummary((summary) => {
        setLiveSummary(summary);
      })
    );

    if (isAdmin) {
      unsubs.push(
        subscribeAllUsersAdmin((liveUsers) => {
          setUsers(liveUsers);
        })
      );
      unsubs.push(
        subscribeAllAdmins((ids) => {
          setAdminIds(ids);
        })
      );
      unsubs.push(
        subscribeTrafficEventsAdmin((events) => {
          setTrafficEvents(events);
        })
      );
      unsubs.push(
        subscribeActivityLogsAdmin((liveLogs) => {
          setLogs(liveLogs);
        })
      );
      unsubs.push(
        subscribeContactMessagesAdmin((liveMsgs) => {
          setMessages(liveMsgs);
        })
      );
    }

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [authReady, hasAccess, isAdmin]);

  // Keep stats/summary synchronized when verified admin has live user list
  useEffect(() => {
    if (!isAdmin || users.length === 0) return;
    const teacherOnlyCount = users.filter((u) => u.role === 'teacher').length;
    void syncPlatformSummaryExactAdmin(
      {
        totalUsers: users.length,
        totalTeachers: teacherOnlyCount,
        totalExamStarts: metrics.totalSubmissions,
        totalSubmissions: metrics.totalSubmissions,
      },
      adminCodeHash
    );
  }, [isAdmin, users, metrics.totalSubmissions, adminCodeHash]);

  // Derived real-time analytics
  const nowMs = Date.now();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const startOfDayMs = startOfDay.getTime();
  const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  const fifteenMinsAgoMs = nowMs - 15 * 60 * 1000;

  const totalRegisteredUsers = isAdmin
    ? Math.max(users.length, liveSummary?.totalUsers || 0)
    : Math.max(liveSummary?.totalUsers || 0, metrics.totalTeachers);
  const totalTeachersCount = isAdmin
    ? users.filter((u) => !adminIds.includes(u.uid) && u.role === 'teacher').length
    : Math.max(liveSummary?.totalTeachers || 0, metrics.totalTeachers);
  const activeUsersCount = users.filter((u) => u.status === 'active').length;
  const newUsersTodayCount = users.filter(
    (u) => (u.createdAt?.toMillis() || 0) >= startOfDayMs
  ).length;
  const newUsersWeekCount = users.filter(
    (u) => (u.createdAt?.toMillis() || 0) >= sevenDaysAgoMs
  ).length;

  const totalVisitsCount = liveSummary?.totalVisits || 0;
  const visitsTodayCount = trafficEvents.filter(
    (e) => e.eventType === 'page_view' && (e.createdAt?.toMillis() || 0) >= startOfDayMs
  ).length;
  const activeSessionsCount = useMemo(() => {
    const set = new Set<string>();
    trafficEvents.forEach((e) => {
      if ((e.createdAt?.toMillis() || 0) >= fifteenMinsAgoMs && e.sessionId) {
        set.add(e.sessionId);
      }
    });
    return set.size;
  }, [trafficEvents, fifteenMinsAgoMs]);

  const deviceBreakdown = useMemo(() => {
    const counts = { mobile: 0, tablet: 0, desktop: 0 };
    trafficEvents.forEach((e) => {
      counts[e.deviceType] = (counts[e.deviceType] || 0) + 1;
    });
    return counts;
  }, [trafficEvents]);

  const pageBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    trafficEvents
      .filter((e) => e.eventType === 'page_view')
      .forEach((e) => {
        map[e.page] = (map[e.page] || 0) + 1;
      });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [trafficEvents]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const targetIsAdmin = adminIds.includes(u.uid);
      if (userRoleFilter === 'teacher' && targetIsAdmin) return false;
      if (userRoleFilter === 'admin' && !targetIsAdmin) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.schoolName || '').toLowerCase().includes(q)
      );
    });
  }, [users, adminIds, userSearch, userRoleFilter]);

  const filteredTrafficEvents = useMemo(() => {
    return trafficEvents.filter((evt) => {
      if (trafficFilter === 'all') return true;
      if (trafficFilter === 'signup') return evt.eventType === 'teacher_register';
      if (trafficFilter === 'auth') return evt.eventType === 'teacher_login';
      if (trafficFilter === 'pages') return evt.eventType === 'page_view';
      if (trafficFilter === 'exams') {
        return (
          evt.eventType === 'exam_start' ||
          evt.eventType === 'exam_submit' ||
          evt.eventType === 'copy_lookup'
        );
      }
      return true;
    });
  }, [trafficEvents, trafficFilter]);

  if (!authReady) {
    return (
      <main className="flex-1 flex items-center justify-center py-20">
        <RefreshCw className="w-7 h-7 animate-spin text-[var(--oem-purple-primary)]" />
      </main>
    );
  }

  if (!hasAccess) {
    return (
      <main className="flex-1 max-w-lg mx-auto px-4 py-16 w-full">
        <div className="bg-white border border-[var(--oem-border)] rounded-xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-lg font-bold text-[var(--oem-purple-deep)]">
            Console Administrateur verrouillée
          </h1>
          <p className="text-sm text-[var(--oem-text-muted)]">
            Cette console est réservée aux développeurs et au créateur de la plateforme. Utilisez
            le raccourci clavier <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border font-mono text-xs">Ctrl + Alt + A</kbd> et saisissez votre code unique d’accès.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-5 py-2.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-semibold"
          >
            Retour à l’accueil
          </button>
        </div>
      </main>
    );
  }

  const actorId = firebaseUser?.uid || 'dev_admin';
  const actorName = profile?.displayName || firebaseUser?.displayName || 'Développeur OEM';

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBranding(true);
    setBrandingSavedMsg(false);
    try {
      await saveBrandingSettings(
        { platformName, tagline, logoLight, logoDark, favicon, mobileLogo },
        actorId,
        actorName,
        adminCodeHash
      );
      await refreshBranding();
      setBrandingSavedMsg(true);
    } finally {
      setSavingBranding(false);
    }
  };

  const handleAddSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolName.trim() || !schoolCity.trim()) return;
    await saveSchool(
      { name: schoolName, city: schoolCity, type: schoolType, active: true },
      actorId,
      actorName,
      undefined,
      undefined,
      adminCodeHash
    );
    setSchoolName('');
    await loadAdminData();
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) return;
    await saveSchoolClass(
      { name: className, level: classLevel, active: true },
      actorId,
      actorName,
      undefined,
      undefined,
      adminCodeHash
    );
    setClassName('');
    await loadAdminData();
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectName.trim() || !subjectCode.trim()) return;
    await saveSubject(
      { name: subjectName, code: subjectCode, active: true },
      actorId,
      actorName,
      undefined,
      undefined,
      adminCodeHash
    );
    setSubjectName('');
    setSubjectCode('');
    await loadAdminData();
  };

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Vue d’ensemble', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'users', label: `Inscrits (${totalRegisteredUsers})`, icon: <Users className="w-4 h-4" /> },
    { id: 'traffic', label: 'Trafic & Traçabilité', icon: <Globe className="w-4 h-4" /> },
    { id: 'branding', label: 'Identité visuelle', icon: <Palette className="w-4 h-4" /> },
    { id: 'schools', label: 'Établissements', icon: <Building2 className="w-4 h-4" /> },
    { id: 'catalogs', label: 'Classes & Matières', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'exams', label: 'Examens & Résultats', icon: <FileText className="w-4 h-4" /> },
    { id: 'settings', label: 'Paramètres & Journaux', icon: <Settings className="w-4 h-4" /> },
  ];

  const eventLabel = (evtType: TrafficEventType) => {
    switch (evtType) {
      case 'teacher_register':
        return { text: 'Inscription', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
      case 'teacher_login':
        return { text: 'Connexion', cls: 'bg-purple-50 text-[var(--oem-purple-deep)] border-purple-200' };
      case 'exam_start':
        return { text: 'Début examen', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
      case 'exam_submit':
        return { text: 'Copie remise', cls: 'bg-blue-50 text-blue-800 border-blue-200' };
      case 'copy_lookup':
        return { text: 'Suivi copie', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
      case 'contact_submit':
        return { text: 'Contact', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
      default:
        return { text: 'Visite page', cls: 'bg-slate-50 text-slate-600 border-slate-200' };
    }
  };

  const renderAdminAuthUnlockCard = () => {
    if (isAdmin) return null;
    const isCreatorUnverified =
      Boolean(firebaseUser) &&
      firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
      !firebaseUser?.emailVerified;

    return (
      <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs text-amber-950">
            <div className="font-bold text-sm">
              {isCreatorUnverified
                ? 'Vérifiez votre e-mail créateur pour débloquer la traçabilité nominative'
                : 'Connectez-vous au compte créateur pour voir le détail nominatif en temps réel'}
            </div>
            <p className="text-amber-900/90 leading-relaxed">
              Les compteurs globaux ci-dessus restent visibles en direct. Pour consulter la liste
              nominative des personnes inscrites (nom, téléphone, e-mail) et le journal détaillé du
              trafic en temps réel, la plateforme exige une session créateur authentifiée (
              <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span>).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 pl-8">
          {isCreatorUnverified ? (
            <>
              <button
                type="button"
                disabled={sendingVerify}
                onClick={async () => {
                  setSendingVerify(true);
                  setVerifyFeedback(null);
                  const res = await sendAdminVerificationEmail();
                  setVerifyFeedback(
                    res.ok
                      ? `Lien envoyé à ${firebaseUser?.email}. Vérifiez votre boîte mail puis cliquez sur « Actualiser l’accès ».`
                      : res.error || 'Impossible d’envoyer l’e-mail de vérification.'
                  );
                  setSendingVerify(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold hover:bg-[var(--oem-purple-deep)] disabled:opacity-50"
              >
                <MailCheck className="w-4 h-4" />
                {sendingVerify ? 'Envoi...' : 'Envoyer le lien de vérification'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await reloadAndRefreshAdmin();
                  setVerifyFeedback(
                    ok
                      ? 'Accès administrateur complet activé.'
                      : 'E-mail pas encore confirmé. Ouvrez le lien reçu puis réessayez.'
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-white border border-amber-300 text-amber-950 text-xs font-bold hover:bg-amber-100"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Actualiser l’accès
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => openTeacherAuthModal('login')}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold hover:bg-[var(--oem-purple-deep)]"
            >
              <Shield className="w-4 h-4" />
              Me connecter en tant qu’administrateur
            </button>
          )}
          {verifyFeedback && (
            <span className="text-xs font-semibold text-amber-950">{verifyFeedback}</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar de navigation */}
        <aside className="w-full lg:w-64 shrink-0">
          <div className="bg-white border border-[var(--oem-border)] rounded-xl p-3 space-y-2">
            <div className="px-2 py-1 text-xs font-bold text-[var(--oem-purple-primary)]">
              Administration Générale
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedExamForView(null);
                    setTab(item.id);
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-2.5 min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold transition-colors text-left ${
                    tab === item.id
                      ? 'bg-[var(--oem-purple-primary)] text-white'
                      : 'text-[var(--oem-text-muted)] hover:bg-[var(--oem-purple-soft)] hover:text-[var(--oem-purple-deep)]'
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Zone principale */}
        <section className="flex-1 min-w-0 space-y-6">
          {loading && tab === 'overview' ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4" aria-label="Chargement des indicateurs">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-2">
                  <div className="h-3.5 w-24 rounded oem-skeleton" />
                  <div className="h-8 w-16 rounded oem-skeleton" />
                </div>
              ))}
            </div>
          ) : null}

          {tab === 'overview' && !loading && (
            <div className="space-y-6">
              {/* Barre d'état temps réel */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[var(--oem-border)] rounded-xl px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--oem-purple-deep)]">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600" />
                  </span>
                  <span>Suivi temps réel — Inscriptions, professeurs &amp; trafic plateforme</span>
                </div>
                <div className="text-[11px] font-mono text-[var(--oem-text-muted)] tabular-nums">
                  {liveSummary?.updatedAt
                    ? `Dernière synchro : ${formatFrenchDate(liveSummary.updatedAt.toDate())}`
                    : 'Synchronisation active'}
                </div>
              </div>

              {/* KPI principaux */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-4">
                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4 sm:p-5 space-y-1">
                  <div className="flex items-center justify-between text-xs text-[var(--oem-text-muted)]">
                    <span>Utilisateurs inscrits</span>
                    <UserPlus className="w-4 h-4 text-[var(--oem-purple-primary)]" />
                  </div>
                  <div className="text-2xl sm:text-3xl font-mono font-extrabold text-[var(--oem-purple-deep)] tabular-nums">
                    {totalRegisteredUsers}
                  </div>
                  <div className="text-[11px] text-emerald-700 font-semibold tabular-nums">
                    {isAdmin ? `+${newUsersTodayCount} aujourd’hui · +${newUsersWeekCount} / 7j` : 'Compteur global temps réel'}
                  </div>
                </div>

                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4 sm:p-5 space-y-1">
                  <div className="flex items-center justify-between text-xs text-[var(--oem-text-muted)]">
                    <span>Professeurs inscrits</span>
                    <Users className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl sm:text-3xl font-mono font-extrabold text-emerald-700 tabular-nums">
                    {totalTeachersCount}
                  </div>
                  <div className="text-[11px] text-[var(--oem-text-muted)] font-medium tabular-nums">
                    {isAdmin ? `${activeUsersCount} compte(s) actif(s)` : 'Corps enseignant'}
                  </div>
                </div>

                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4 sm:p-5 space-y-1">
                  <div className="flex items-center justify-between text-xs text-[var(--oem-text-muted)]">
                    <span>Trafic (visites)</span>
                    <Globe className="w-4 h-4 text-[var(--oem-gold)]" />
                  </div>
                  <div className="text-2xl sm:text-3xl font-mono font-extrabold text-[var(--oem-gold)] tabular-nums">
                    {totalVisitsCount}
                  </div>
                  <div className="text-[11px] text-[var(--oem-text-muted)] font-medium tabular-nums">
                    {isAdmin
                      ? `${activeSessionsCount} session(s) active(s) (15 min) · ${visitsTodayCount} vues ajd`
                      : `${metrics.totalSchools} établissement(s)`}
                  </div>
                </div>

                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4 sm:p-5 space-y-1">
                  <div className="flex items-center justify-between text-xs text-[var(--oem-text-muted)]">
                    <span>Examens &amp; Copies</span>
                    <FileText className="w-4 h-4 text-[var(--oem-purple-secondary)]" />
                  </div>
                  <div className="text-2xl sm:text-3xl font-mono font-extrabold text-[var(--oem-purple-deep)] tabular-nums">
                    {metrics.totalExams}
                  </div>
                  <div className="text-[11px] text-[var(--oem-text-muted)] font-medium tabular-nums">
                    {Math.max(metrics.totalSubmissions, liveSummary?.totalSubmissions || 0)} copie(s) ·{' '}
                    {metrics.totalSchools} lycée(s)
                  </div>
                </div>
              </div>

              {renderAdminAuthUnlockCard()}

              {/* Dernières inscriptions nominatives + Flux trafic en direct */}
              {isAdmin && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[var(--oem-purple-deep)] flex items-center gap-2">
                        <UserPlus className="w-4 h-4 text-emerald-600" />
                        Dernières personnes inscrites ({users.length})
                      </h2>
                      <button
                        type="button"
                        onClick={() => setTab('users')}
                        className="text-xs font-bold text-[var(--oem-purple-primary)] hover:underline"
                      >
                        Tout voir →
                      </button>
                    </div>
                    {users.length === 0 ? (
                      <p className="text-xs text-[var(--oem-text-muted)]">
                        Aucun compte inscrit pour le moment.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--oem-border)] text-xs">
                        {users.slice(0, 6).map((u) => {
                          const isAdm = adminIds.includes(u.uid);
                          return (
                            <div key={u.uid} className="py-2.5 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="font-bold text-[var(--oem-text)] truncate">
                                  {u.displayName}
                                  <span className="ml-2 text-[11px] font-semibold text-[var(--oem-purple-primary)]">
                                    {isAdm ? 'Administrateur' : 'Professeur'}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 truncate">
                                  {u.email} {u.phone ? `· ${u.phone}` : ''}
                                </div>
                              </div>
                              <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                                {formatFrenchDate(u.createdAt?.toDate())}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[var(--oem-purple-deep)] flex items-center gap-2">
                        <Radio className="w-4 h-4 text-[var(--oem-gold)]" />
                        Traçabilité &amp; trafic en temps réel
                      </h2>
                      <button
                        type="button"
                        onClick={() => setTab('traffic')}
                        className="text-xs font-bold text-[var(--oem-purple-primary)] hover:underline"
                      >
                        Détails trafic →
                      </button>
                    </div>
                    {trafficEvents.length === 0 ? (
                      <p className="text-xs text-[var(--oem-text-muted)]">
                        En attente des premiers événements de trafic...
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--oem-border)] text-xs">
                        {trafficEvents.slice(0, 6).map((evt) => {
                          const badge = eventLabel(evt.eventType);
                          return (
                            <div key={evt.id} className="py-2.5 flex items-center justify-between gap-3">
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${badge.cls}`}
                                  >
                                    {badge.text}
                                  </span>
                                  <span className="font-semibold text-slate-800 truncate">
                                    {evt.actorLabel}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {evt.details || evt.page} · {evt.deviceType}
                                </div>
                              </div>
                              <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                                {formatFrenchDate(evt.createdAt?.toDate())}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Messages reçus */}
              <div className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-bold text-[var(--oem-purple-deep)]">
                  Messages et demandes des établissements ({messages.length})
                </h2>
                {messages.length === 0 ? (
                  <p className="text-xs text-[var(--oem-text-muted)]">Aucun message reçu.</p>
                ) : (
                  <div className="divide-y divide-[var(--oem-border)]">
                    {messages.slice(0, 10).map((m) => (
                      <div key={m.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 text-xs">
                          <div className="font-bold text-[var(--oem-text)]">
                            {m.name} {m.school ? `· ${m.school}` : ''} ·{' '}
                            <span className="font-mono text-[var(--oem-purple-primary)]">
                              {m.contact}
                            </span>
                          </div>
                          <p className="text-slate-600">{m.message}</p>
                        </div>
                        {m.status === 'new' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await markContactMessageHandled(m);
                            }}
                            className="px-3 py-1 rounded bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] text-xs font-semibold"
                          >
                            Marquer traité
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-700">Traité</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Dernières activités */}
              <div className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-bold text-[var(--oem-purple-deep)] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[var(--oem-gold)]" />
                  Journal d’audit plateforme
                </h2>
                {logs.length === 0 ? (
                  <p className="text-xs text-[var(--oem-text-muted)]">Aucune activité journalisée.</p>
                ) : (
                  <div className="divide-y divide-[var(--oem-border)] text-xs">
                    {logs.slice(0, 8).map((l) => (
                      <div key={l.id} className="py-2.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <span className="font-bold text-[var(--oem-purple-deep)]">{l.action}</span>
                          {' · '}
                          <span className="text-slate-600">{l.details}</span>
                          {' — '}
                          <span className="text-slate-400">{l.actorName}</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                          {formatFrenchDate(l.createdAt?.toDate())}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section Trafic & Traçabilité temps réel */}
          {tab === 'traffic' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4">
                  <div className="text-xs text-[var(--oem-text-muted)]">Visites totales</div>
                  <div className="text-2xl font-mono font-extrabold text-[var(--oem-purple-deep)] mt-1 tabular-nums">
                    {totalVisitsCount}
                  </div>
                </div>
                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4">
                  <div className="text-xs text-[var(--oem-text-muted)]">Sessions actives (15m)</div>
                  <div className="text-2xl font-mono font-extrabold text-emerald-700 mt-1 tabular-nums">
                    {activeSessionsCount}
                  </div>
                </div>
                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4">
                  <div className="text-xs text-[var(--oem-text-muted)] flex items-center gap-1">
                    <Smartphone className="w-3.5 h-3.5" />
                    Événements Mobile
                  </div>
                  <div className="text-2xl font-mono font-extrabold text-[var(--oem-purple-primary)] mt-1 tabular-nums">
                    {deviceBreakdown.mobile}
                  </div>
                </div>
                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4">
                  <div className="text-xs text-[var(--oem-text-muted)] flex items-center gap-1">
                    <Laptop className="w-3.5 h-3.5" />
                    Desktop / Tablette
                  </div>
                  <div className="text-2xl font-mono font-extrabold text-[var(--oem-gold)] mt-1 tabular-nums">
                    {deviceBreakdown.desktop + deviceBreakdown.tablet}
                  </div>
                </div>
              </div>

              {renderAdminAuthUnlockCard()}

              {isAdmin && (
                <>
                  {pageBreakdown.length > 0 && (
                    <div className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-3">
                      <h2 className="text-sm font-bold text-[var(--oem-purple-deep)]">
                        Pages les plus consultées (derniers 150 événements)
                      </h2>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                        {pageBreakdown.map(([pageKey, count]) => (
                          <div
                            key={pageKey}
                            className="rounded-lg border border-[var(--oem-border)] bg-slate-50 px-3 py-2.5"
                          >
                            <div className="text-[11px] font-semibold text-slate-600 uppercase truncate">
                              {pageKey}
                            </div>
                            <div className="text-lg font-mono font-bold text-[var(--oem-purple-deep)] tabular-nums">
                              {count}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="bg-white border border-[var(--oem-border)] rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[var(--oem-border)] flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-[var(--oem-purple-deep)] flex items-center gap-2">
                          <Clock className="w-4 h-4 text-[var(--oem-gold)]" />
                          Flux complet de traçabilité en temps réel ({filteredTrafficEvents.length})
                        </h2>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        {(
                          [
                            ['all', 'Tout'],
                            ['signup', 'Inscriptions'],
                            ['auth', 'Connexions'],
                            ['pages', 'Trafic pages'],
                            ['exams', 'Examens & Copies'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setTrafficFilter(id)}
                            className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors ${
                              trafficFilter === id
                                ? 'bg-[var(--oem-purple-primary)] text-white border-[var(--oem-purple-primary)]'
                                : 'bg-white text-slate-600 border-[var(--oem-border)] hover:bg-slate-50'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs min-w-[640px]">
                        <thead className="bg-slate-50 border-b border-[var(--oem-border)] text-slate-600">
                          <tr>
                            <th className="py-3 px-4 font-semibold">Date &amp; Heure</th>
                            <th className="py-3 px-4 font-semibold">Type</th>
                            <th className="py-3 px-4 font-semibold">Acteur</th>
                            <th className="py-3 px-4 font-semibold">Détails / Action</th>
                            <th className="py-3 px-4 font-semibold">Appareil</th>
                            <th className="py-3 px-4 font-semibold">Session</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--oem-border)]">
                          {filteredTrafficEvents.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-[var(--oem-text-muted)]">
                                Aucun événement correspondant à ce filtre.
                              </td>
                            </tr>
                          ) : (
                            filteredTrafficEvents.map((evt) => {
                              const badge = eventLabel(evt.eventType);
                              return (
                                <tr key={evt.id} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                                    {formatFrenchDate(evt.createdAt?.toDate())}
                                  </td>
                                  <td className="py-2.5 px-4 whitespace-nowrap">
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${badge.cls}`}
                                    >
                                      {badge.text}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4 font-semibold text-slate-800">
                                    {evt.actorLabel}
                                  </td>
                                  <td className="py-2.5 px-4 text-slate-600">
                                    {evt.details || evt.page}
                                  </td>
                                  <td className="py-2.5 px-4 capitalize text-slate-500">
                                    {evt.deviceType}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400">
                                    {evt.sessionId.slice(0, 12)}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Section Identité visuelle (Logos & Favicon OEM) */}
          {tab === 'branding' && (
            <form
              onSubmit={handleSaveBranding}
              className="bg-white border border-[var(--oem-border)] rounded-xl p-6 space-y-6"
            >
              <div>
                <h2 className="text-lg font-bold text-[var(--oem-purple-deep)]">
                  Identité visuelle officielle OEM
                </h2>
                <p className="text-xs text-[var(--oem-text-muted)]">
                  Importez le véritable logo officiel d’OEM. Il sera automatiquement appliqué dans
                  l’en-tête, le pied de page, les examens, les résultats, les PDF et le favicon.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nom de la plateforme
                  </label>
                  <input
                    type="text"
                    required
                    value={platformName}
                    onChange={(e) => setPlatformName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Slogan / Sous-titre
                  </label>
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Logo fond clair */}
                <div className="border border-[var(--oem-border)] rounded-xl p-4 space-y-3">
                  <div className="text-xs font-bold text-[var(--oem-purple-deep)]">
                    Logo principal (fond clair)
                  </div>
                  <div className="h-28 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center p-3">
                    {logoLight ? (
                      <img
                        src={logoLight}
                        alt="Aperçu logo fond clair"
                        className="max-h-20 object-contain"
                      />
                    ) : (
                      <div className="text-center text-xs text-slate-400">
                        <ImageIcon className="w-6 h-6 mx-auto mb-1" />
                        Emplacement neutre
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Importer
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const url = await compressImageToDataUrl(file, {
                            maxWidth: 480,
                            maxHeight: 480,
                            maxBytes: 150000,
                            preserveTransparency: true,
                          });
                          setLogoLight(url);
                        }}
                      />
                    </label>
                    {logoLight && (
                      <button
                        type="button"
                        onClick={() => setLogoLight('')}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                </div>

                {/* Logo fond sombre */}
                <div className="border border-[var(--oem-border)] rounded-xl p-4 space-y-3">
                  <div className="text-xs font-bold text-[var(--oem-purple-deep)]">
                    Logo version sombre (pied de page)
                  </div>
                  <div className="h-28 rounded-lg bg-[var(--oem-dark)] border border-slate-700 flex items-center justify-center p-3">
                    {logoDark || logoLight ? (
                      <img
                        src={logoDark || logoLight}
                        alt="Aperçu logo fond sombre"
                        className="max-h-20 object-contain"
                      />
                    ) : (
                      <div className="text-center text-xs text-white/50">
                        <ImageIcon className="w-6 h-6 mx-auto mb-1" />
                        Emplacement neutre
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Importer
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const url = await compressImageToDataUrl(file, {
                            maxWidth: 480,
                            maxHeight: 480,
                            maxBytes: 150000,
                            preserveTransparency: true,
                          });
                          setLogoDark(url);
                        }}
                      />
                    </label>
                    {logoDark && (
                      <button
                        type="button"
                        onClick={() => setLogoDark('')}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                </div>

                {/* Favicon */}
                <div className="border border-[var(--oem-border)] rounded-xl p-4 space-y-3">
                  <div className="text-xs font-bold text-[var(--oem-purple-deep)]">
                    Favicon du navigateur
                  </div>
                  <div className="h-28 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center p-3">
                    {favicon ? (
                      <img src={favicon} alt="Aperçu favicon" className="h-12 w-12 object-contain" />
                    ) : (
                      <div className="text-center text-xs text-slate-400">
                        <ImageIcon className="w-6 h-6 mx-auto mb-1" />
                        Aucun favicon
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Importer
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const url = await compressImageToDataUrl(file, {
                            maxWidth: 128,
                            maxHeight: 128,
                            maxBytes: 60000,
                            preserveTransparency: true,
                          });
                          setFavicon(url);
                        }}
                      />
                    </label>
                    {favicon && (
                      <button
                        type="button"
                        onClick={() => setFavicon('')}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Logo Mobile & iPhone Home Screen (PWA) */}
              <div className="border border-[var(--oem-border)] rounded-xl p-4 sm:p-5 space-y-3 mt-4 bg-purple-50/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-5 h-5 text-[var(--oem-purple-primary)]" />
                    <div className="text-xs sm:text-sm font-bold text-[var(--oem-purple-deep)]">
                      Logo d’application mobile Android &amp; iPhone (Écran d’accueil)
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-600">
                  Importez le logo officiel qui apparaîtra lorsque les utilisateurs cliqueront sur
                  « Ajouter à l’écran d’accueil » sur iPhone (Safari) ou Android (Chrome).
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <div className="sm:col-span-2 h-32 rounded-lg bg-white border border-dashed border-[var(--oem-purple-primary)]/40 flex items-center justify-center p-3 shadow-xs">
                    {sanitizeSafeImageSrc(mobileLogo) ? (
                      <img
                        src={sanitizeSafeImageSrc(mobileLogo)}
                        alt="Aperçu logo mobile"
                        className="max-h-24 object-contain rounded-xl"
                      />
                    ) : (
                      <div className="text-center text-xs text-[var(--oem-purple-primary)] font-medium">
                        <Smartphone className="w-6 h-6 mx-auto mb-1 opacity-70" />
                        Utilise le logo principal par défaut (ou importer un logo dédié mobile / iPhone)
                      </div>
                    )}
                  </div>

                  {/* Aperçu réel d'icône écran d'accueil iPhone & Android */}
                  <div className="rounded-xl bg-slate-900 text-white p-4 flex flex-col items-center justify-center gap-2">
                    <span className="text-[10px] uppercase tracking-wider text-white/60 font-semibold">
                      Aperçu écran d’accueil
                    </span>
                    <div className="w-16 h-16 rounded-[18px] bg-white p-1.5 flex items-center justify-center shadow-lg overflow-hidden">
                      {sanitizeSafeImageSrc(mobileLogo || logoLight || favicon) ? (
                        <img
                          src={sanitizeSafeImageSrc(mobileLogo || logoLight || favicon)}
                          alt="Icône application"
                          className="w-full h-full object-contain rounded-lg"
                        />
                      ) : (
                        <img
                          src="./apple-touch-icon.png"
                          alt="Icône par défaut"
                          className="w-full h-full object-contain rounded-lg"
                        />
                      )}
                    </div>
                    <span className="text-[11px] font-semibold text-white truncate max-w-full">
                      {platformName && platformName.trim().length <= 12
                        ? platformName.trim()
                        : 'OEM Mali'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold cursor-pointer shadow-xs hover:bg-[var(--oem-purple-deep)] transition">
                    <Upload className="w-3.5 h-3.5" />
                    Importer le logo mobile / iPhone
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const url = await compressImageToDataUrl(file, {
                          maxWidth: 512,
                          maxHeight: 512,
                          maxBytes: 180000,
                          preserveTransparency: true,
                        });
                        setMobileLogo(url);
                      }}
                    />
                  </label>
                  {mobileLogo && (
                    <button
                      type="button"
                      onClick={() => setMobileLogo('')}
                      className="text-xs text-red-600 hover:underline font-semibold"
                    >
                      Retirer le logo mobile
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                {brandingSavedMsg ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    Identité visuelle enregistrée et appliquée sur toute la plateforme.
                  </span>
                ) : (
                  <span />
                )}

                <button
                  type="submit"
                  disabled={savingBranding}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-bold hover:bg-[var(--oem-purple-deep)] disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingBranding ? 'Enregistrement...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          )}

          {/* Section Établissements */}
          {tab === 'schools' && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddSchool}
                className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-4"
              >
                <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">
                  Ajouter un établissement
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="Nom (ex. : Lycée Askia Mohamed)"
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={schoolCity}
                    onChange={(e) => setSchoolCity(e.target.value)}
                    placeholder="Ville (ex. : Bamako)"
                    className="px-3 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
                  />
                  <select
                    value={schoolType}
                    onChange={(e) => setSchoolType(e.target.value as SchoolType)}
                    className="px-3 py-2 rounded-lg border border-[var(--oem-border)] text-sm bg-white"
                  >
                    <option value="Lycée">Lycée</option>
                    <option value="École Fondamentale">École Fondamentale</option>
                    <option value="Institut">Institut</option>
                    <option value="Complexe Scolaire">Complexe Scolaire</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold"
                >
                  Ajouter l’établissement
                </button>
              </form>

              <div className="bg-white border border-[var(--oem-border)] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[540px]">
                  <thead className="bg-slate-50 border-b border-[var(--oem-border)] text-slate-600">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Établissement</th>
                      <th className="py-3 px-4 font-semibold">Ville</th>
                      <th className="py-3 px-4 font-semibold">Type</th>
                      <th className="py-3 px-4 font-semibold">Statut</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--oem-border)]">
                    {schools.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 px-4 font-semibold">{s.name}</td>
                        <td className="py-3 px-4">{s.city}</td>
                        <td className="py-3 px-4">{s.type}</td>
                        <td className="py-3 px-4">
                          <span className={s.active ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                            {s.active ? 'Actif' : 'Désactivé'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await saveSchool(
                                {
                                  id: s.id,
                                  name: s.name,
                                  city: s.city,
                                  type: s.type,
                                  active: !s.active,
                                },
                                actorId,
                                actorName,
                                s.createdAt,
                                s.createdBy,
                                adminCodeHash
                              );
                              await loadAdminData();
                            }}
                            className="px-3 py-1 rounded border border-[var(--oem-border)] font-semibold hover:bg-slate-50"
                          >
                            {s.active ? 'Désactiver' : 'Activer'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Section Classes & Matières */}
          {tab === 'catalogs' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Classes */}
              <div className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-4">
                <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">Classes</h2>
                <form onSubmit={handleAddClass} className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
                  <input
                    type="text"
                    required
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="Ex. : TSE, 11e Sciences"
                    className="w-full sm:flex-1 sm:min-w-[140px] px-3 py-2 rounded-lg border border-[var(--oem-border)] text-base sm:text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={classLevel}
                    onChange={(e) => setClassLevel(e.target.value)}
                    placeholder="Niveau (ex. : Terminale)"
                    className="w-full sm:w-32 px-3 py-2 rounded-lg border border-[var(--oem-border)] text-base sm:text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 min-h-[40px] rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold"
                  >
                    Ajouter
                  </button>
                </form>

                <div className="divide-y divide-[var(--oem-border)] text-xs">
                  {classes.map((c) => (
                    <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold">{c.name}</span>{' '}
                        <span className="text-slate-500">· {c.level}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await saveSchoolClass(
                            { id: c.id, name: c.name, level: c.level, active: !c.active },
                            actorId,
                            actorName,
                            c.createdAt,
                            c.createdBy,
                            adminCodeHash
                          );
                          await loadAdminData();
                        }}
                        className={`font-semibold ${
                          c.active ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {c.active ? 'Active' : 'Inactive'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Matières */}
              <div className="bg-white border border-[var(--oem-border)] rounded-xl p-5 space-y-4">
                <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">Matières</h2>
                <form onSubmit={handleAddSubject} className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
                  <input
                    type="text"
                    required
                    value={subjectName}
                    onChange={(e) => setSubjectName(e.target.value)}
                    placeholder="Ex. : Mathématiques"
                    className="w-full sm:flex-1 sm:min-w-[140px] px-3 py-2 rounded-lg border border-[var(--oem-border)] text-base sm:text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={subjectCode}
                    onChange={(e) => setSubjectCode(e.target.value.toUpperCase())}
                    placeholder="Code (MATH)"
                    className="w-full sm:w-28 px-3 py-2 rounded-lg border border-[var(--oem-border)] font-mono text-base sm:text-xs uppercase"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 min-h-[40px] rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold"
                  >
                    Ajouter
                  </button>
                </form>

                <div className="divide-y divide-[var(--oem-border)] text-xs">
                  {subjects.map((s) => (
                    <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-[var(--oem-purple-primary)] mr-2">
                          {s.code}
                        </span>
                        <span className="font-semibold">{s.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await saveSubject(
                            { id: s.id, name: s.name, code: s.code, active: !s.active },
                            actorId,
                            actorName,
                            s.createdAt,
                            s.createdBy,
                            adminCodeHash
                          );
                          await loadAdminData();
                        }}
                        className={`font-semibold ${
                          s.active ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {s.active ? 'Active' : 'Inactive'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Section Utilisateurs, Professeurs & Inscriptions en temps réel */}
          {tab === 'users' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4">
                  <div className="text-xs text-[var(--oem-text-muted)]">Total inscrits</div>
                  <div className="text-2xl font-mono font-extrabold text-[var(--oem-purple-deep)] mt-1 tabular-nums">
                    {totalRegisteredUsers}
                  </div>
                </div>
                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4">
                  <div className="text-xs text-[var(--oem-text-muted)]">Professeurs</div>
                  <div className="text-2xl font-mono font-extrabold text-emerald-700 mt-1 tabular-nums">
                    {totalTeachersCount}
                  </div>
                </div>
                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4">
                  <div className="text-xs text-[var(--oem-text-muted)]">Administrateurs</div>
                  <div className="text-2xl font-mono font-extrabold text-[var(--oem-gold)] mt-1 tabular-nums">
                    {adminIds.length}
                  </div>
                </div>
                <div className="bg-white border border-[var(--oem-border)] rounded-xl p-4">
                  <div className="text-xs text-[var(--oem-text-muted)]">Inscrits (7 jours)</div>
                  <div className="text-2xl font-mono font-extrabold text-[var(--oem-purple-primary)] mt-1 tabular-nums">
                    {newUsersWeekCount}
                  </div>
                </div>
              </div>

              {renderAdminAuthUnlockCard()}

              {isAdmin && firebaseUser && (
                <div className="bg-white border border-[var(--oem-border)] rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[var(--oem-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">
                      Registre des utilisateurs &amp; professeurs ({filteredUsers.length} / {users.length})
                    </h2>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="Nom, e-mail, téléphone..."
                          className="w-full sm:w-56 pl-8 pr-3 py-1.5 rounded-lg border border-[var(--oem-border)] text-base sm:text-xs"
                        />
                      </div>
                      <select
                        value={userRoleFilter}
                        onChange={(e) =>
                          setUserRoleFilter(e.target.value as 'all' | 'teacher' | 'admin')
                        }
                        className="px-3 py-1.5 rounded-lg border border-[var(--oem-border)] text-base sm:text-xs bg-white font-semibold"
                      >
                        <option value="all">Tous les rôles</option>
                        <option value="teacher">Professeurs uniquement</option>
                        <option value="admin">Administrateurs</option>
                      </select>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[700px]">
                      <thead className="bg-slate-50 border-b border-[var(--oem-border)] text-slate-600">
                        <tr>
                          <th className="py-3 px-4 font-semibold">Nom complet</th>
                          <th className="py-3 px-4 font-semibold">E-mail</th>
                          <th className="py-3 px-4 font-semibold">Téléphone</th>
                          <th className="py-3 px-4 font-semibold">Inscription</th>
                          <th className="py-3 px-4 font-semibold">Statut</th>
                          <th className="py-3 px-4 font-semibold">Rôle</th>
                          <th className="py-3 px-4 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--oem-border)]">
                        {filteredUsers.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-[var(--oem-text-muted)]">
                              Aucun utilisateur trouvé.
                            </td>
                          </tr>
                        ) : (
                          filteredUsers.map((u) => {
                            const isTargetAdmin = adminIds.includes(u.uid);
                            return (
                              <tr key={u.uid} className="hover:bg-slate-50/70">
                                <td className="py-3 px-4 font-semibold text-[var(--oem-text)]">
                                  {u.displayName}
                                </td>
                                <td className="py-3 px-4 font-mono text-slate-600">{u.email}</td>
                                <td className="py-3 px-4 font-mono text-slate-600">
                                  {u.phone || '—'}
                                </td>
                                <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                                  {formatFrenchDate(u.createdAt?.toDate())}
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={
                                      u.status === 'active'
                                        ? 'text-emerald-700 font-semibold'
                                        : 'text-red-600 font-semibold'
                                    }
                                  >
                                    {u.status === 'active' ? 'Actif' : 'Désactivé'}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  {isTargetAdmin ? (
                                    <span className="inline-flex items-center gap-1 font-bold text-[var(--oem-gold)]">
                                      <Shield className="w-3.5 h-3.5" />
                                      Administrateur
                                    </span>
                                  ) : (
                                    <span className="font-semibold text-[var(--oem-purple-deep)]">
                                      Professeur
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await updateUserStatusAdmin(
                                        u,
                                        u.status === 'active' ? 'disabled' : 'active',
                                        firebaseUser.uid,
                                        actorName
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded border border-[var(--oem-border)] font-semibold hover:bg-slate-50"
                                  >
                                    {u.status === 'active' ? 'Suspendre' : 'Réactiver'}
                                  </button>
                                  {u.uid !== firebaseUser.uid && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await toggleAdminRole(
                                          u,
                                          !isTargetAdmin,
                                          firebaseUser.uid,
                                          actorName
                                        );
                                      }}
                                      className="px-2.5 py-1 rounded bg-[var(--oem-purple-soft)] text-[var(--oem-purple-deep)] font-semibold"
                                    >
                                      {isTargetAdmin ? 'Retirer Admin' : 'Nommer Admin'}
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section Examens & Résultats */}
          {tab === 'exams' && (
            selectedExamForView ? (
              <ExamGradingView
                exam={selectedExamForView}
                onBack={() => setSelectedExamForView(null)}
                onExamUpdated={(updated) => {
                  setSelectedExamForView(updated);
                  setExams((prev) => prev.map((e) => (e.code === updated.code ? updated : e)));
                }}
              />
            ) : (
              <div className="bg-white border border-[var(--oem-border)] rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--oem-border)]">
                  <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">
                    Tous les examens de la plateforme ({exams.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-[var(--oem-border)] text-slate-600">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Code</th>
                        <th className="py-3 px-4 font-semibold">Examen</th>
                        <th className="py-3 px-4 font-semibold">Enseignant</th>
                        <th className="py-3 px-4 font-semibold">Matière / Classe</th>
                        <th className="py-3 px-4 font-semibold">Statut</th>
                        <th className="py-3 px-4 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--oem-border)]">
                      {exams.map((ex) => (
                        <tr key={ex.code}>
                          <td className="py-3 px-4 font-mono font-bold text-[var(--oem-purple-primary)]">
                            {ex.code}
                          </td>
                          <td className="py-3 px-4 font-semibold">{ex.title}</td>
                          <td className="py-3 px-4">{ex.teacherName}</td>
                          <td className="py-3 px-4">
                            {ex.subject} · {ex.className}
                          </td>
                          <td className="py-3 px-4">{ex.status}</td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedExamForView(ex)}
                              className="px-3 py-1 rounded bg-[var(--oem-purple-primary)] text-white font-bold"
                            >
                              Copies & Résultats
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}

          {/* Section Paramètres & Journaux */}
          {tab === 'settings' && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingSettings(true);
                  try {
                    await savePlatformSettings(
                      {
                        allowTeacherRegistration: platformSettings.allowTeacherRegistration,
                        defaultAutoSaveSeconds: platformSettings.defaultAutoSaveSeconds,
                        supportContact: platformSettings.supportContact,
                      },
                      actorId,
                      actorName,
                      adminCodeHash
                    );
                    await loadAdminData();
                  } finally {
                    setSavingSettings(false);
                  }
                }}
                className="bg-white border border-[var(--oem-border)] rounded-xl p-6 space-y-4"
              >
                <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">
                  Paramètres généraux de la plateforme
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Fréquence de sauvegarde automatique (secondes)
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="120"
                      value={platformSettings.defaultAutoSaveSeconds}
                      onChange={(e) =>
                        setPlatformSettings((p) => ({
                          ...p,
                          defaultAutoSaveSeconds: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[var(--oem-border)] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Contact support affiché
                    </label>
                    <input
                      type="text"
                      value={platformSettings.supportContact}
                      onChange={(e) =>
                        setPlatformSettings((p) => ({ ...p, supportContact: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[var(--oem-border)] text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-5 py-2 rounded-lg bg-[var(--oem-purple-primary)] text-white text-xs font-bold"
                >
                  {savingSettings ? 'Enregistrement...' : 'Enregistrer les paramètres'}
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (newDevCode.trim().length < 8) return;
                  setSavingDevCode(true);
                  setDevCodeSavedMsg(false);
                  try {
                    const hash = await sha256Hex(newDevCode.trim());
                    await updateAdminGateCodeHash(hash, actorId, actorName, adminCodeHash);
                    setAdminCodeHash(hash);
                    setNewDevCode('');
                    setDevCodeSavedMsg(true);
                  } finally {
                    setSavingDevCode(false);
                  }
                }}
                className="bg-white border border-[var(--oem-border)] rounded-xl p-6 space-y-4"
              >
                <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">
                  Code unique d’accès développeur (Ctrl + Alt + A)
                </h2>
                <p className="text-xs text-[var(--oem-text-muted)]">
                  Définissez un nouveau code unique (minimum 8 caractères) pour accéder à la console
                  administrateur.
                </p>
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
                  <input
                    type="password"
                    minLength={8}
                    required
                    value={newDevCode}
                    onChange={(e) => setNewDevCode(e.target.value)}
                    placeholder="Nouveau code unique..."
                    className="w-full sm:flex-1 sm:min-w-[220px] px-3.5 py-2.5 rounded-lg border border-[var(--oem-border)] font-mono text-base sm:text-sm"
                  />
                  <button
                    type="submit"
                    disabled={savingDevCode}
                    className="px-5 py-2.5 min-h-[44px] rounded-lg bg-[var(--oem-gold)] text-white text-xs font-bold hover:bg-amber-700 disabled:opacity-50"
                  >
                    {savingDevCode ? 'Mise à jour...' : 'Mettre à jour le code'}
                  </button>
                </div>
                {devCodeSavedMsg && (
                  <p className="text-xs font-semibold text-emerald-700">
                    Le nouveau code unique développeur a bien été enregistré.
                  </p>
                )}
              </form>

              <div className="bg-white border border-[var(--oem-border)] rounded-xl p-6 space-y-3">
                <h2 className="text-base font-bold text-[var(--oem-purple-deep)]">
                  Journaux d’activité complets ({logs.length})
                </h2>
                <div className="divide-y divide-[var(--oem-border)] text-xs max-h-96 overflow-y-auto">
                  {logs.map((l) => (
                    <div key={l.id} className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <span className="font-bold text-[var(--oem-purple-deep)]">{l.action}</span>
                        {' · '}
                        <span className="text-slate-700">{l.details}</span>
                        {' — '}
                        <span className="text-slate-400">{l.actorName}</span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                        {formatFrenchDate(l.createdAt?.toDate())}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
