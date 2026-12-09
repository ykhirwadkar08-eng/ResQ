import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  ClipboardList,
  FileText,
  HeartHandshake,
  Lock,
  LogIn,
  LogOut,
  Map as MapIcon,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCrisis } from '../../context/CrisisContext';
import CitizenAlertsView from './CitizenAlertsView';
import CitizenCrisisMap from './CitizenCrisisMap';
import EmergencyResourcesView from './EmergencyResourcesView';
import IncidentTrackerView from './IncidentTrackerView';
import MyReportsView from './MyReportsView';
import NearestShelterView from './NearestShelterView';
import ReportIncidentView from './ReportIncidentView';

const CITIZEN_NAV = [
  { id: 'report', label: 'Report Incident', icon: AlertTriangle },
  { id: 'map', label: 'Live Crisis Map', icon: MapIcon },
  { id: 'tracker', label: 'Live Incident Tracker', icon: ClipboardList },
  { id: 'shelters', label: 'Nearest Safe Shelter', icon: Building2 },
  { id: 'resources', label: 'Emergency Resources', icon: HeartHandshake },
  { id: 'alerts', label: 'Alerts & Updates', icon: Bell },
  { id: 'my-reports', label: 'My Reports', icon: FileText },
];

export default function CitizenShell({ onOpenAdmin }) {
  const [activeTab, setActiveTab] = useState('report');
  const [trackedIncidentId, setTrackedIncidentId] = useState('');
  const [userLocation, setUserLocation] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ email: '', password: '', fullName: '', phone: '' });
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const { user, isAuthenticated, isAdmin, login, register, logout } = useAuth();
  const { alerts, myReports, isLiteMode, toggleLiteMode, loading, error } = useCrisis();

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      if (authMode === 'login') {
        await login({ email: authForm.email, password: authForm.password });
      } else {
        await register(authForm);
      }
      setAuthModalOpen(false);
      setAuthForm({ email: '', password: '', fullName: '', phone: '' });
    } catch (err) {
      setAuthError(err.message || 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleReportCreated = (incident) => {
    setTrackedIncidentId(incident.id);
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top_right,_#11224d_0%,_#060d1f_55%,_#040814_100%)] text-slate-100 antialiased">
      {/* Sticky Citizen Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070f24]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-500/40 bg-red-500/15 text-red-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight text-white">
                  RESQ Citizen Portal
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live
                </span>
              </div>
              <p className="hidden text-xs text-slate-400 sm:block">
                Fast Emergency Reporting, Safe Shelters &amp; Real-Time Incident Updates
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleLiteMode}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                isLiteMode
                  ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                  : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:text-white'
              }`}
            >
              Lite Mode: {isLiteMode ? 'ON' : 'OFF'}
            </button>

            {isAuthenticated ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-xs">
                <User className="h-3.5 w-3.5 text-sky-400" />
                <span className="max-w-[120px] truncate font-medium text-white">
                  {user.fullName}
                </span>
                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  className="text-slate-400 hover:text-red-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-300 hover:bg-blue-500/25"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Citizen Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-blue-500/60 hover:text-white"
            >
              <Lock className="h-3.5 w-3.5 text-blue-400" />
              <span>{isAdmin ? 'Admin Command' : 'Admin Login'}</span>
            </button>
          </div>
        </div>

        {/* Citizen 7-Item Horizontal Mobile-First Nav */}
        <div className="border-t border-slate-800/70 bg-[#08122b]/90">
          <nav
            aria-label="Citizen portal navigation"
            className="mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-4 py-2 sm:px-6"
          >
            {CITIZEN_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const badge =
                item.id === 'alerts' && alerts.length > 0
                  ? alerts.length
                  : item.id === 'my-reports' && myReports.length > 0
                    ? myReports.length
                    : null;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                  {badge !== null && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {error && (
          <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}

        {loading && (
          <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs text-slate-300">
            Loading live emergency operations feed...
          </div>
        )}

        {activeTab === 'report' && (
          <ReportIncidentView
            userLocation={userLocation}
            onLocationChange={setUserLocation}
            onSubmitted={handleReportCreated}
            onViewTracker={() => setActiveTab('tracker')}
            onViewMyReports={() => setActiveTab('my-reports')}
          />
        )}
        {activeTab === 'map' && (
          <CitizenCrisisMap
            userLocation={userLocation}
            onUserLocation={setUserLocation}
            onTrackIncident={(id) => {
              setTrackedIncidentId(id);
              setActiveTab('tracker');
            }}
          />
        )}
        {activeTab === 'tracker' && (
          <IncidentTrackerView
            initialIncidentId={trackedIncidentId}
            onSelectIncident={setTrackedIncidentId}
          />
        )}
        {activeTab === 'shelters' && (
          <NearestShelterView
            userLocation={userLocation}
            onUserLocation={setUserLocation}
          />
        )}
        {activeTab === 'resources' && <EmergencyResourcesView />}
        {activeTab === 'alerts' && <CitizenAlertsView userLocation={userLocation} />}
        {activeTab === 'my-reports' && (
          <MyReportsView
            onReportNow={() => setActiveTab('report')}
            onTrack={(id) => {
              setTrackedIncidentId(id);
              setActiveTab('tracker');
            }}
          />
        )}
      </main>

      {/* Citizen Sign-In / Registration Modal */}
      {authModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setAuthModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-700/60 bg-[#0b1630] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-base font-bold text-white">
                {authMode === 'login' ? 'Citizen Sign In' : 'Create Citizen Account'}
              </h2>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
              {authMode === 'register' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={authForm.fullName}
                      onChange={(e) => setAuthForm((f) => ({ ...f, fullName: e.target.value }))}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Phone (Optional)
                    </label>
                    <input
                      type="tel"
                      value={authForm.phone}
                      onChange={(e) => setAuthForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Email</label>
                <input
                  type="email"
                  required
                  value={authForm.email}
                  onChange={(e) => setAuthForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="citizen@resq.in"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Password</label>
                <input
                  type="password"
                  required
                  value={authForm.password}
                  onChange={(e) => setAuthForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              {authMode === 'login' && (
                <p className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-400">
                  Demo Citizen: <span className="font-mono text-slate-200">citizen@resq.in</span> /{' '}
                  <span className="font-mono text-slate-200">Citizen@ResQ2026</span>
                </p>
              )}

              {authError && <p className="text-xs font-medium text-red-400">{authError}</p>}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {authSubmitting
                  ? 'Please wait...'
                  : authMode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
              </button>
            </form>

            <div className="mt-4 text-center text-xs text-slate-400">
              {authMode === 'login' ? (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError('');
                  }}
                  className="font-semibold text-blue-400 hover:text-blue-300"
                >
                  New citizen? Register an account
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                  }}
                  className="font-semibold text-blue-400 hover:text-blue-300"
                >
                  Already have an account? Sign in
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
