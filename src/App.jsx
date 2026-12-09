import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CrisisProvider } from './context/CrisisContext';
import AdminLoginView from './components/admin/AdminLoginView';
import AdminShell from './components/admin/AdminShell';
import CitizenShell from './components/citizen/CitizenShell';

function isAdminPath() {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname.startsWith('/admin') ||
    window.location.hash.startsWith('#/admin')
  );
}

function DualPortalRouter() {
  const [adminMode, setAdminMode] = useState(isAdminPath);
  const { isAdmin, loading } = useAuth();

  useEffect(() => {
    const onPop = () => setAdminMode(isAdminPath());
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
    };
  }, []);

  const openAdmin = () => {
    if (window.location.pathname !== '/admin') {
      window.history.pushState({}, '', '/admin');
    }
    setAdminMode(true);
  };

  const openCitizen = () => {
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setAdminMode(false);
  };

  if (adminMode) {
    if (loading) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#060d1f] text-sm text-slate-300">
          Verifying Command Centre session...
        </div>
      );
    }
    if (!isAdmin) {
      return <AdminLoginView onBackToCitizen={openCitizen} />;
    }
    return <AdminShell onBackToCitizen={openCitizen} />;
  }

  return <CitizenShell onOpenAdmin={openAdmin} />;
}

export default function App() {
  return (
    <AuthProvider>
      <CrisisProvider>
        <DualPortalRouter />
      </CrisisProvider>
    </AuthProvider>
  );
}
