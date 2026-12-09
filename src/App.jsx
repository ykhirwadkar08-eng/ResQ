import { useEffect, useState } from 'react';
import { ArrowLeft, PlayCircle } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CrisisProvider } from './context/CrisisContext';
import AdminLoginView from './components/admin/AdminLoginView';
import AdminShell from './components/admin/AdminShell';
import CitizenShell from './components/citizen/CitizenShell';
import SimulationView from './components/SimulationView';

function isAdminPath() {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname.startsWith('/admin') ||
    window.location.hash.startsWith('#/admin')
  );
}

function DualPortalRouter() {
  const [adminMode, setAdminMode] = useState(isAdminPath);
  const [simulationMode, setSimulationMode] = useState(false);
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

  if (simulationMode) {
    return (
      <div className="tactical-grid-bg min-h-screen bg-[#060d1f] text-slate-100 antialiased">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/85 backdrop-blur-xl">
          <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSimulationMode(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Portal</span>
              </button>
              <span className="hidden text-sm font-bold text-white sm:inline">
                AegisResponse • Live Emergency Simulation
              </span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              <PlayCircle className="h-3.5 w-3.5" />
              <span>Simulation</span>
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                LIVE SIM
              </span>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6">
          <SimulationView />
        </main>
      </div>
    );
  }

  const simulationTabPill = (
    <div className="fixed bottom-4 right-4 z-50 sm:bottom-auto sm:right-5 sm:top-3.5">
      <button
        type="button"
        onClick={() => setSimulationMode(true)}
        className="inline-flex items-center gap-2 rounded-full border border-emerald-400/50 bg-slate-950/90 px-3.5 py-2 text-xs font-bold text-emerald-300 shadow-lg shadow-emerald-500/20 backdrop-blur-md transition hover:border-emerald-300 hover:bg-slate-900"
      >
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
        </span>
        <PlayCircle className="h-4 w-4 text-emerald-400" />
        <span>Simulation</span>
        <span className="rounded-md border border-amber-400/40 bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-amber-300">
          LIVE SIM
        </span>
      </button>
    </div>
  );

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
    return (
      <>
        {simulationTabPill}
        <AdminShell onBackToCitizen={openCitizen} />
      </>
    );
  }

  return (
    <>
      {simulationTabPill}
      <CitizenShell onOpenAdmin={openAdmin} />
    </>
  );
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
