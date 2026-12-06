import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import {
  DEFAULT_BRANDING,
  ensureUserProfile,
  fetchBrandingSettings,
  incrementPlatformSummary,
  logActivity,
  recordTrafficEvent,
} from '../lib/oemService';
import { BrandingSettings, UserProfile } from '../types/oem';

export type AppRoute =
  | { page: 'home' }
  | { page: 'open-exams' }
  | { page: 'exam'; code: string }
  | { page: 'copy'; trackingCode: string }
  | { page: 'teacher' }
  | { page: 'admin' };

export type TeacherAuthTab = 'login' | 'register';

function parseHashRoute(): AppRoute {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const cleaned = raw.startsWith('/') ? raw : `/${raw}`;
  const parts = cleaned.split('/').filter(Boolean);

  if (parts[0] === 'open-exams') {
    return { page: 'open-exams' };
  }
  if (parts[0] === 'exam' && parts[1]) {
    return { page: 'exam', code: decodeURIComponent(parts[1]).toUpperCase() };
  }
  if (parts[0] === 'copy' && parts[1]) {
    return { page: 'copy', trackingCode: decodeURIComponent(parts[1]).toUpperCase() };
  }
  if (parts[0] === 'teacher') {
    return { page: 'teacher' };
  }
  if (parts[0] === 'admin') {
    return { page: 'admin' };
  }
  return { page: 'home' };
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous directement.';
    case 'auth/invalid-email':
      return 'Adresse e-mail invalide.';
    case 'auth/weak-password':
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Adresse e-mail ou mot de passe incorrect.';
    case 'auth/user-disabled':
      return 'Ce compte a été désactivé.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives de connexion. Veuillez patienter quelques instants avant de réessayer.';
    case 'auth/operation-not-allowed':
      return 'L’authentification par e-mail et mot de passe n’est pas encore activée dans Firebase Console (Authentication → Sign-in method → E-mail / Mot de passe).';
    case 'auth/network-request-failed':
      return 'Erreur réseau lors de la connexion. Vérifiez votre accès Internet.';
    default:
      return err instanceof Error
        ? err.message
        : 'Impossible de finaliser l’authentification. Veuillez réessayer.';
  }
}

interface AppContextValue {
  route: AppRoute;
  navigate: (hashPath: string) => void;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  adminCodeHash: string | null;
  setAdminCodeHash: (hash: string | null) => void;
  refreshAdminRole: () => Promise<boolean>;
  authReady: boolean;
  authError: string | null;
  clearAuthError: () => void;
  teacherAuthModalOpen: boolean;
  teacherAuthTab: TeacherAuthTab;
  openTeacherAuthModal: (tab?: TeacherAuthTab) => void;
  closeTeacherAuthModal: () => void;
  registerTeacherWithEmail: (params: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  loginTeacherWithEmail: (params: {
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; user?: User; error?: string }>;
  logout: () => Promise<void>;
  sendAdminVerificationEmail: () => Promise<{ ok: boolean; error?: string }>;
  reloadAndRefreshAdmin: () => Promise<boolean>;
  branding: BrandingSettings;
  refreshBranding: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute());
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCodeHash, setAdminCodeHashState] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem('oem_admin_code_hash');
    } catch {
      return null;
    }
  });
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [teacherAuthModalOpen, setTeacherAuthModalOpen] = useState(false);
  const [teacherAuthTab, setTeacherAuthTab] = useState<TeacherAuthTab>('login');
  const [branding, setBranding] = useState<BrandingSettings>(DEFAULT_BRANDING);

  const isRegisteringRef = useRef(false);

  const navigate = useCallback((hashPath: string) => {
    const target = hashPath.startsWith('#')
      ? hashPath
      : `#${hashPath.startsWith('/') ? '' : '/'}${hashPath}`;
    if (window.location.hash !== target) {
      window.location.hash = target;
    } else {
      setRoute(parseHashRoute());
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const refreshBranding = useCallback(async () => {
    const data = await fetchBrandingSettings();
    setBranding(data);
  }, []);

  useEffect(() => {
    void refreshBranding();
  }, [refreshBranding]);

  useEffect(() => {
    if (branding.platformName) {
      document.title = branding.platformName;
    }
  }, [branding.platformName]);

  useEffect(() => {
    if (!authReady) return;
    const pageKey = route.page;
    try {
      const countKey = 'oem_session_visit_counted';
      const isFirstSessionVisit = !sessionStorage.getItem(countKey);
      const pvCooldownKey = `oem_pv_ts_${pageKey}`;
      const lastTs = Number(sessionStorage.getItem(pvCooldownKey) || '0');
      const now = Date.now();
      const totalEvtCount = Number(sessionStorage.getItem('oem_pv_count') || '0');

      if (!isFirstSessionVisit && (now - lastTs < 60000 || totalEvtCount >= 25)) {
        return;
      }

      if (isFirstSessionVisit) {
        sessionStorage.setItem(countKey, '1');
      }
      sessionStorage.setItem(pvCooldownKey, String(now));
      sessionStorage.setItem('oem_pv_count', String(totalEvtCount + 1));

      const pageLabels: Record<AppRoute['page'], string> = {
        home: 'Accueil',
        'open-exams': 'Examens ouverts',
        exam: 'Salle d’examen',
        copy: 'Suivi de copie',
        teacher: 'Espace enseignant',
        admin: 'Console admin',
      };

      const actorRole = isAdmin
        ? 'admin'
        : firebaseUser
          ? 'teacher'
          : pageKey === 'exam' || pageKey === 'copy'
            ? 'student'
            : 'visitor';
      const actorLabel =
        profile?.displayName ||
        firebaseUser?.displayName ||
        (actorRole === 'student' ? 'Élève' : 'Visiteur');

      void recordTrafficEvent({
        eventType: 'page_view',
        page: pageKey,
        actorRole,
        actorLabel,
        details: `Visite · ${pageLabels[pageKey]}`,
        countSessionVisit: isFirstSessionVisit,
      });
    } catch {
      // Ignore storage failures
    }
  }, [authReady, route.page, isAdmin, firebaseUser, profile?.displayName]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (isRegisteringRef.current) {
        return;
      }
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        setProfile(null);
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      try {
        const isBootstrappedAdmin =
          Boolean(user.emailVerified) &&
          user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

        const res = await ensureUserProfile({
          uid: user.uid,
          displayName: user.displayName || user.email?.split('@')[0] || 'Enseignant',
          email: user.email || '',
          isBootstrappedAdmin,
        });
        setProfile(res.profile);
        setIsAdmin(res.isAdmin);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Erreur de connexion au profil.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  const setAdminCodeHash = useCallback((hash: string | null) => {
    setAdminCodeHashState(hash);
    try {
      if (hash) {
        sessionStorage.setItem('oem_admin_code_hash', hash);
      } else {
        sessionStorage.removeItem('oem_admin_code_hash');
      }
    } catch {
      // Ignore storage failures
    }
  }, []);

  const refreshAdminRole = useCallback(async (): Promise<boolean> => {
    const user = auth.currentUser;
    if (!user) return false;
    const isBootstrappedAdmin =
      Boolean(user.emailVerified) &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
    const res = await ensureUserProfile({
      uid: user.uid,
      displayName: user.displayName || user.email?.split('@')[0] || 'Enseignant',
      email: user.email || '',
      isBootstrappedAdmin,
    });
    setProfile(res.profile);
    setIsAdmin(res.isAdmin);
    return res.isAdmin;
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const openTeacherAuthModal = useCallback((tab: TeacherAuthTab = 'login') => {
    setAuthError(null);
    setTeacherAuthTab(tab);
    setTeacherAuthModalOpen(true);
  }, []);

  const closeTeacherAuthModal = useCallback(() => {
    setTeacherAuthModalOpen(false);
    setAuthError(null);
  }, []);

  const registerTeacherWithEmail = useCallback(
    async (params: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      setAuthError(null);
      isRegisteringRef.current = true;
      try {
        const cleanName = params.fullName.trim();
        const cleanEmail = params.email.trim().toLowerCase();
        const cleanPhone = params.phone.trim();

        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
        await updateProfile(cred.user, { displayName: cleanName });
        const res = await ensureUserProfile({
          uid: cred.user.uid,
          displayName: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          isBootstrappedAdmin: false,
        });
        if (res.isNewProfile) {
          await incrementPlatformSummary('teacher_signup');
        }
        await Promise.allSettled([
          recordTrafficEvent({
            eventType: 'teacher_register',
            page: 'teacher',
            actorRole: 'teacher',
            actorLabel: cleanName,
            details: cleanPhone ? `Inscription enseignant · ${cleanPhone}` : 'Nouvelle inscription enseignant',
          }),
          logActivity(cred.user.uid, cleanName, 'Inscription enseignant', cleanName),
        ]);
        // Déconnexion immédiate pour rediriger vers l'écran « Se connecter » pré-rempli
        await signOut(auth);
        setFirebaseUser(null);
        setProfile(null);
        setIsAdmin(false);
        return { ok: true };
      } catch (err) {
        if (auth.currentUser) {
          await signOut(auth).catch(() => undefined);
        }
        const message = mapFirebaseAuthError(err);
        setAuthError(message);
        return { ok: false, error: message };
      } finally {
        isRegisteringRef.current = false;
      }
    },
    []
  );

  const loginTeacherWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
    }): Promise<{ ok: boolean; user?: User; error?: string }> => {
      setAuthError(null);
      try {
        const cred = await signInWithEmailAndPassword(
          auth,
          params.email.trim().toLowerCase(),
          params.password
        );
        const label = cred.user.displayName || params.email.trim().toLowerCase();
        void recordTrafficEvent({
          eventType: 'teacher_login',
          page: 'teacher',
          actorRole: 'teacher',
          actorLabel: label,
          details: 'Connexion espace enseignant',
        });
        void logActivity(cred.user.uid, label, 'Connexion enseignant', 'Connexion réussie');
        return { ok: true, user: cred.user };
      } catch (err) {
        const message = mapFirebaseAuthError(err);
        setAuthError(message);
        return { ok: false, error: message };
      }
    },
    []
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setAdminCodeHash(null);
    navigate('/');
  }, [navigate, setAdminCodeHash]);

  const sendAdminVerificationEmail = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    const user = auth.currentUser;
    if (!user) {
      return { ok: false, error: 'Aucun compte connecté.' };
    }
    try {
      await sendEmailVerification(user);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  }, []);

  const reloadAndRefreshAdmin = useCallback(async (): Promise<boolean> => {
    const user = auth.currentUser;
    if (!user) return false;
    await user.reload();
    await user.getIdToken(true);
    setFirebaseUser(auth.currentUser);
    return refreshAdminRole();
  }, [refreshAdminRole]);

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        firebaseUser,
        profile,
        isAdmin,
        adminCodeHash,
        setAdminCodeHash,
        refreshAdminRole,
        authReady,
        authError,
        clearAuthError,
        teacherAuthModalOpen,
        teacherAuthTab,
        openTeacherAuthModal,
        closeTeacherAuthModal,
        registerTeacherWithEmail,
        loginTeacherWithEmail,
        logout,
        sendAdminVerificationEmail,
        reloadAndRefreshAdmin,
        branding,
        refreshBranding,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp doit être utilisé dans AppProvider');
  return ctx;
}
