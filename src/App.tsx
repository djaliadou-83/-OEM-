import { AdminAccessModal } from './components/AdminAccessModal';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { OpenExamsPage } from './components/OpenExamsPage';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { StudentCopyPage } from './components/StudentCopyPage';
import { StudentExamPage } from './components/StudentExamPage';
import { TeacherAuthModal } from './components/TeacherAuthModal';
import { TeacherDashboard } from './components/teacher/TeacherDashboard';
import { AppProvider, useApp } from './contexts/AppContext';

function AppRouter() {
  const { route, authReady } = useApp();

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--oem-canvas)] w-full max-w-full overflow-x-clip pt-[env(safe-area-inset-top,0px)]">
      {!authReady && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 h-0.5 z-50 bg-purple-100 overflow-hidden"
        >
          <div className="h-full w-2/5 bg-gradient-to-r from-[var(--oem-purple-secondary)] via-[var(--oem-gold)] to-[var(--oem-purple-primary)] oem-top-progress" />
        </div>
      )}
      <PWAInstallBanner />
      <Header />
      <div key={route.page} className="flex-1 flex flex-col w-full min-w-0 oem-fade-up">
        {route.page === 'home' && <HomePage />}
        {route.page === 'open-exams' && <OpenExamsPage />}
        {route.page === 'exam' && <StudentExamPage code={route.code} />}
        {route.page === 'copy' && <StudentCopyPage trackingCode={route.trackingCode} />}
        {route.page === 'teacher' && <TeacherDashboard />}
        {route.page === 'admin' && <AdminDashboard />}
      </div>
      <Footer />
      <TeacherAuthModal />
      <AdminAccessModal />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
