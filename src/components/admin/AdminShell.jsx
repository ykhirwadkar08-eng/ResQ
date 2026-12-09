import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Brain,
  Building2,
  ClipboardCheck,
  ExternalLink,
  History,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Radio,
  Send,
  ShieldAlert,
  Truck,
  Users,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCrisis } from '../../context/CrisisContext';
import ActivityLogView from './ActivityLogView';
import AdminAnalyticsView from './AdminAnalyticsView';
import AdminCrisisMapView from './AdminCrisisMapView';
import BroadcastCenterView from './BroadcastCenterView';
import CommandDashboardView from './CommandDashboardView';
import EmergencyDispatchView from './EmergencyDispatchView';
import IncidentManagementView from './IncidentManagementView';
import ResourceManagementView from './ResourceManagementView';
import ShelterManagementView from './ShelterManagementView';
import ShieldCommandView from './ShieldCommandView';
import TeamManagementView from './TeamManagementView';
import ThreatIntelligenceView from './ThreatIntelligenceView';
import VolunteerManagementView from './VolunteerManagementView';

const ADMIN_NAV = [
  { id: 'shield', label: 'S.H.I.E.L.D. Command Centre', icon: ShieldAlert },
  { id: 'dashboard', label: 'Command Dashboard', icon: LayoutDashboard },
  { id: 'incidents', label: 'Incident Management', icon: ClipboardCheck },
  { id: 'map', label: 'Live Crisis Map', icon: MapIcon },
  { id: 'resources', label: 'Resource Management', icon: Truck },
  { id: 'dispatch', label: 'Emergency Dispatch', icon: Send },
  { id: 'shelters', label: 'Shelter Management', icon: Building2 },
  { id: 'teams', label: 'Response Teams', icon: Users },
  { id: 'volunteers', label: 'Volunteer Management', icon: UserCheck },
  { id: 'ai', label: 'AI Threat Intelligence', icon: Brain },
  { id: 'alerts', label: 'Alerts & Broadcasts', icon: Radio },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'logs', label: 'Activity Log', icon: History },
];

export default function AdminShell({ onBackToCitizen }) {
  const [activeView, setActiveView] = useState('dashboard');
  const [selectedIncidentId, setSelectedIncidentId] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const { user, logout } = useAuth();
  const { metrics, isLiteMode, toggleLiteMode, loading, error } = useCrisis();

  const currentItem = ADMIN_NAV.find((n) => n.id === activeView) || ADMIN_NAV[0];

  const handleOpenDispatchFor = (incidentId) => {
    setSelectedIncidentId(incidentId);
    setActiveView('dispatch');
  };

  const handleOpenIncidentDetails = (incidentId) => {
    setSelectedIncidentId(incidentId);
    setActiveView('incidents');
  };

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between">
      <div className="overflow-y-auto">
        <div className="flex items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-400/50 bg-blue-600/25 text-blue-300">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div>
              <span className="block text-sm font-extrabold tracking-wide text-white">
                RESQ COMMAND
              </span>
              <span className="block text-[10px] text-slate-400">EOC Operations Centre</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Admin Command Centre navigation" className="mt-1 space-y-0.5 px-2.5">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            const badge =
              item.id === 'incidents' && metrics?.awaitingVerification > 0
                ? metrics.awaitingVerification
                : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25'
                    : 'text-slate-300 hover:bg-slate-800/65 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {badge !== null && (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-black">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-slate-800 p-3">
        <button
          type="button"
          onClick={toggleLiteMode}
          className={`flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-[11px] font-semibold ${
            isLiteMode
              ? 'border-amber-400 bg-amber-400/15 text-amber-300'
              : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-white'
          }`}
        >
          <span>Lite Map Mode</span>
          <span>{isLiteMode ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          onClick={onBackToCitizen}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-blue-500"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Citizen Portal</span>
        </button>

        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out ({user?.email})</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top_right,_#11224d_0%,_#060d1f_55%,_#040814_100%)] text-slate-100 antialiased">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-slate-800/80 bg-[#070f24]/95 lg:block">
          <div className="sticky top-0 h-screen">{sidebarBody}</div>
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
            <div onClick={() => setMobileOpen(false)} className="fixed inset-0 bg-black/70" />
            <aside className="relative z-10 h-full w-64 border-r border-slate-800 bg-[#070f24]">
              {sidebarBody}
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#071026]/90 backdrop-blur-md">
            <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 lg:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-base font-extrabold text-white sm:text-xl">
                    {currentItem.label}
                  </h1>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <Activity className="h-3 w-3 animate-pulse" />
                    Real-Time Sync
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-300">
                {metrics?.criticalIncidents > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveView('incidents')}
                    className="inline-flex items-center gap-1 rounded-full border border-red-500/50 bg-red-500/15 px-2.5 py-1 font-bold text-red-300"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {metrics.criticalIncidents} Critical
                  </button>
                )}
                <span className="hidden rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-[11px] sm:inline">
                  Role: {user?.role?.toUpperCase()}
                </span>
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-5 sm:px-6">
            {error && (
              <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200">
                {error}
              </div>
            )}
            {loading && (
              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs text-slate-300">
                Syncing Command Centre state...
              </div>
            )}

            {activeView === 'shield' && (
              <ShieldCommandView onOpenIncident={handleOpenIncidentDetails} />
            )}
            {activeView === 'dashboard' && (
              <CommandDashboardView
                onOpenIncident={handleOpenIncidentDetails}
                onNavigate={setActiveView}
              />
            )}
            {activeView === 'incidents' && (
              <IncidentManagementView
                initialSelectedId={selectedIncidentId}
                onOpenDispatch={handleOpenDispatchFor}
              />
            )}
            {activeView === 'map' && (
              <AdminCrisisMapView onSelectIncident={handleOpenIncidentDetails} />
            )}
            {activeView === 'resources' && <ResourceManagementView />}
            {activeView === 'dispatch' && (
              <EmergencyDispatchView initialIncidentId={selectedIncidentId} />
            )}
            {activeView === 'shelters' && <ShelterManagementView />}
            {activeView === 'teams' && <TeamManagementView />}
            {activeView === 'volunteers' && <VolunteerManagementView />}
            {activeView === 'ai' && (
              <ThreatIntelligenceView onOpenIncident={handleOpenIncidentDetails} />
            )}
            {activeView === 'alerts' && <BroadcastCenterView />}
            {activeView === 'analytics' && <AdminAnalyticsView />}
            {activeView === 'logs' && <ActivityLogView />}
          </main>
        </div>
      </div>
    </div>
  );
}
