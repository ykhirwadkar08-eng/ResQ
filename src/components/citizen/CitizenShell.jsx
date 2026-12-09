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
  Menu,
  Map as MapIcon,
  Radio,
  Search,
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
  { id: 'report', label: 'Report Incident', title: 'Emergency Incident Reporting', icon: AlertTriangle },
  { id: 'map', label: 'Live Crisis Map', title: 'Live Crisis Map', icon: MapIcon },
  { id: 'tracker', label: 'Live Incident Tracker', title: 'Live Incident Tracker', icon: ClipboardList },
  { id: 'shelters', label: 'Nearest Safe Shelter', title: 'Nearest Safe Shelter Finder', icon: Building2 },
  { id: 'resources', label: 'Emergency Resources', title: 'Emergency Assistance & Resources', icon: HeartHandshake },
  { id: 'alerts', label: 'Alerts & Updates', title: 'Emergency Alerts & Updates', icon: Bell },
  { id: 'my-reports', label: 'My Reports', title: 'My Submitted Reports', icon: FileText },
];

export default function CitizenShell({ onOpenAdmin }) {
  const [activeTab, setActiveTab] = useState('report');
  const [trackedIncidentId, setTrackedIncidentId] = useState('');
  const [userLocation, setUserLocation] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ email: '', password: '', fullName: '', phone: '' });
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const { user, isAuthenticated, isAdmin, login, register, logout } = useAuth();
  const { alerts, myReports, isLiteMode, toggleLiteMode, loading, error } = useCrisis();

  const currentNav = CITIZEN_NAV.find((n) => n.id === activeTab) || CITIZEN_NAV[0];

  const handleNavigate = (tabId) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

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

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* Brand Header */}
        <div className="flex items-center justify-between px-4 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-400/50 bg-gradient-to-br from-blue-600/40 to-sky-500/20 text-sky-300 shadow-lg shadow-blue-500/20">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-wide text-white">
                RESQ-AI
              </span>
              <span className="block text-[10px] font-medium text-slate-400">
                Citizen Safety Portal
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 7 Citizen Sidebar Links */}
        <nav aria-label="Citizen portal navigation" className="mt-2 space-y-1 px-3">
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
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-600/25'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {badge !== null && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      item.id === 'alerts'
                        ? 'bg-red-500 text-white'
                        : isActive
                          ? 'bg-white/25 text-white'
                          : 'bg-slate-800 text-slate-300'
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

      {/* Bottom Controls: Lite Mode & Admin Command Switch */}
      <div className="space-y-2.5 border-t border-slate-800/80 p-4">
        <div className="flex items-center justify-between rounded-xl border border-slate-700/50 bg-slate-900/75 px-3 py-2.5">
          <span className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Radio className={`h-4 w-4 ${isLiteMode ? 'text-amber-400' : 'text-sky-400'}`} />
            <span>Lite Mode</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={isLiteMode}
            aria-label="Toggle Lite Mode"
            onClick={toggleLiteMode}
            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
              isLiteMode ? 'bg-amber-500' : 'bg-blue-600'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                isLiteMode ? 'translate-x-5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenAdmin}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-blue-500/60 hover:text-white"
        >
          <Lock className="h-3.5 w-3.5 text-blue-400" />
          <span>{isAdmin ? 'Admin Command' : 'Admin Login'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top_right,_#11224d_0%,_#060d1f_55%,_#040814_100%)] text-slate-100 antialiased">
      <div className="flex min-h-screen">
        {/* Desktop Fixed Sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-slate-800/80 bg-[#070f24]/95 backdrop-blur-xl lg:block">
          <div className="sticky top-0 h-screen">{sidebarContent}</div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
            <div
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            />
            <aside className="relative z-10 h-full w-64 border-r border-slate-800 bg-[#070f24]">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Command Header */}
          <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#071026]/85 backdrop-blur-md">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  className="rounded-lg border border-slate-700/80 bg-slate-900/80 p-2 text-slate-300 hover:text-white lg:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-base font-bold tracking-tight text-white sm:text-xl">
                    {currentNav.title}
                  </h1>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    Live Monitoring
                  </span>
                </div>
              </div>

              <div className="flex flex-1 items-center justify-end gap-2.5 sm:flex-initial">
                <div className="relative hidden w-56 md:block lg:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (e.target.value.trim() && activeTab === 'report') {
                        setActiveTab('tracker');
                      }
                    }}
                    placeholder="Search incidents, shelters..."
                    className="w-full rounded-xl border border-slate-700/60 bg-slate-900/75 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleNavigate('alerts')}
                  aria-label="Open Alerts and Updates"
                  className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700/60 bg-slate-900/80 text-slate-300 transition-colors hover:border-blue-500/50 hover:text-white"
                >
                  <Bell className="h-4 w-4" />
                  {alerts.length > 0 && (
                    <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500" />
                  )}
                </button>

                {isAuthenticated ? (
                  <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 text-xs">
                    <User className="h-3.5 w-3.5 text-sky-400" />
                    <span className="max-w-[110px] truncate font-medium text-white">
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
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-600/20 px-3 py-2 text-xs font-semibold text-blue-300 hover:bg-blue-600/30"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Sign In</span>
                  </button>
                )}
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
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
                onSubmitted={(inc) => setTrackedIncidentId(inc.id)}
                onViewTracker={() => handleNavigate('tracker')}
                onViewMyReports={() => handleNavigate('my-reports')}
              />
            )}
            {activeTab === 'map' && (
              <CitizenCrisisMap
                userLocation={userLocation}
                onUserLocation={setUserLocation}
                onTrackIncident={(id) => {
                  setTrackedIncidentId(id);
                  handleNavigate('tracker');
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
                onReportNow={() => handleNavigate('report')}
                onTrack={(id) => {
                  setTrackedIncidentId(id);
                  handleNavigate('tracker');
                }}
              />
            )}
          </main>
        </div>
      </div>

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
