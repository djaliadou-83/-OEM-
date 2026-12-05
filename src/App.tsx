import { AdminAccessModal } from './components/AdminAccessModal';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { OpenExamsPage } from './components/OpenExamsPage';
import { StudentCopyPage } from './components/StudentCopyPage';
import { StudentExamPage } from './components/StudentExamPage';
import { TeacherAuthModal } from './components/TeacherAuthModal';
import { TeacherDashboard } from './components/teacher/TeacherDashboard';
import { AppProvider, useApp } from './contexts/AppContext';

function AppRouter() {
  const { route } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[var(--oem-canvas)] overflow-x-hidden">
      <Header />
      {route.page === 'home' && <HomePage />}
      {route.page === 'open-exams' && <OpenExamsPage />}
      {route.page === 'exam' && <StudentExamPage code={route.code} />}
      {route.page === 'copy' && <StudentCopyPage trackingCode={route.trackingCode} />}
      {route.page === 'teacher' && <TeacherDashboard />}
      {route.page === 'admin' && <AdminDashboard />}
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
