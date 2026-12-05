import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, googleProvider } from '../lib/firebase';
import {
  DEFAULT_BRANDING,
  ensureUserProfile,
  fetchBrandingSettings,
} from '../lib/oemService';
import { BrandingSettings, UserProfile } from '../types/oem';

export type AppRoute =
  | { page: 'home' }
  | { page: 'open-exams' }
  | { page: 'exam'; code: string }
  | { page: 'copy'; trackingCode: string }
  | { page: 'teacher' }
  | { page: 'admin' };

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
  signInWithGoogle: () => Promise<User | null>;
  logout: () => Promise<void>;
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
  const [branding, setBranding] = useState<BrandingSettings>(DEFAULT_BRANDING);

  const navigate = useCallback((hashPath: string) => {
    const target = hashPath.startsWith('#') ? hashPath : `#${hashPath.startsWith('/') ? '' : '/'}${hashPath}`;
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

  // Apply dynamic favicon & document title whenever branding changes
  useEffect(() => {
    if (branding.platformName) {
      document.title = branding.platformName;
    }
    if (branding.favicon) {
      let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = branding.favicon;
    }
  }, [branding]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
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

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';

      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Domaine non autorisé (${host}). Ajoutez « ${host} » dans Firebase Console → Authentication → Paramètres → Domaines autorisés.`
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError(
          'La fenêtre de connexion a été fermée avant la fin de l’opération. Veuillez réessayer.'
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Le navigateur a bloqué la fenêtre contextuelle. Autorisez les pop-ups pour ce site puis réessayez.'
        );
      } else if (code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Erreur réseau lors de la connexion. Vérifiez votre accès Internet.');
      } else {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Impossible de se connecter. Veuillez autoriser les fenêtres contextuelles.'
        );
      }
      return null;
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setAdminCodeHash(null);
    navigate('/');
  }, [navigate, setAdminCodeHash]);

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
        signInWithGoogle,
        logout,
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
