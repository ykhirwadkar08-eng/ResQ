import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Siren,
  TrendingUp,
  Truck,
  UserCheck,
} from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import ThreatBadge, { getEffectiveThreat } from '../common/ThreatBadge';
import AdminCrisisMapView from './AdminCrisisMapView';

export default function CommandDashboardView({ onOpenIncident, onNavigate }) {
  const { incidents, resources, metrics } = useCrisis();
  const [renderNow] = useState(() => Date.now());

  const validIncidents = useMemo(
    () => incidents.filter((i) => i.status !== 'REJECTED'),
    [incidents],
  );

  // Charts derived 100% from actual database records
  const categoryBreakdown = useMemo(() => {
    const total = validIncidents.length || 1;
    return ['Fire', 'Flood', 'Medical', 'Accident', 'Other'].map((cat) => {
      const count = validIncidents.filter((i) => i.category === cat).length;
      return { label: cat, count, pct: Math.round((count / total) * 100) };
    });
  }, [validIncidents]);

  const threatBreakdown = useMemo(() => {
    const total = validIncidents.length || 1;
    return [
      { level: 'CRITICAL', color: 'bg-red-500' },
      { level: 'HIGH', color: 'bg-orange-500' },
      { level: 'MEDIUM', color: 'bg-yellow-400' },
      { level: 'LOW', color: 'bg-emerald-400' },
    ].map((row) => {
      const count = validIncidents.filter(
        (i) => getEffectiveThreat(i).level === row.level,
      ).length;
      return { ...row, count, pct: Math.round((count / total) * 100) };
    });
  }, [validIncidents]);

  // Incident trends grouped by real incident createdAt hour windows
  const timelineBuckets = useMemo(() => {
    const now = renderNow;
    const buckets = [
      { label: '>2h ago', minMs: 2 * 3600_000, maxMs: Infinity, count: 0 },
      { label: '1–2h ago', minMs: 3600_000, maxMs: 2 * 3600_000, count: 0 },
      { label: '30–60m', minMs: 1800_000, maxMs: 3600_000, count: 0 },
      { label: 'Last 30m', minMs: 0, maxMs: 1800_000, count: 0 },
    ];
    for (const inc of validIncidents) {
      const ageMs = Math.max(0, now - Date.parse(inc.createdAt));
      for (const b of buckets) {
        if (ageMs >= b.minMs && ageMs < b.maxMs) {
          b.count += 1;
          break;
        }
      }
    }
    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    return buckets.map((b) => ({ ...b, pct: Math.round((b.count / maxCount) * 100) }));
  }, [validIncidents, renderNow]);

  const resourceUtilisation = useMemo(() => {
    const total = resources.length || 1;
    const avail = resources.filter((r) => r.status === 'Available').length;
    const deployed = resources.filter((r) => ['Deployed', 'On Scene'].includes(r.status)).length;
    const unavail = resources.filter((r) => r.status === 'Unavailable').length;
    return {
      avail,
      deployed,
      unavail,
      availPct: Math.round((avail / total) * 100),
      deployedPct: Math.round((deployed / total) * 100),
      unavailPct: Math.round((unavail / total) * 100),
    };
  }, [resources]);

  const m = metrics || {
    totalReported: validIncidents.length,
    activeIncidents: validIncidents.filter((i) => i.status !== 'RESOLVED').length,
    criticalIncidents: 0,
    awaitingVerification: 0,
    unitsAvailable: 0,
    unitsDeployed: 0,
    availableShelterCapacity: 0,
    activeVolunteers: 0,
    incidentsResolved: 0,
    avgResponseMinutes: null,
  };

  const kpis = [
    { label: 'Total Reported', value: m.totalReported, icon: Activity, color: 'text-sky-400' },
    { label: 'Active Incidents', value: m.activeIncidents, icon: Siren, color: 'text-amber-400' },
    { label: 'Critical Incidents', value: m.criticalIncidents, icon: AlertTriangle, color: 'text-red-400' },
    { label: 'Awaiting Verification', value: m.awaitingVerification, icon: Clock, color: 'text-yellow-300' },
    { label: 'Units Available', value: m.unitsAvailable, icon: Truck, color: 'text-emerald-400' },
    { label: 'Units Deployed', value: m.unitsDeployed, icon: Truck, color: 'text-blue-400' },
    { label: 'Open Shelter Capacity', value: m.availableShelterCapacity, icon: ShieldCheck, color: 'text-emerald-300' },
    { label: 'Active Volunteers', value: m.activeVolunteers, icon: UserCheck, color: 'text-teal-300' },
    { label: 'Incidents Resolved', value: m.incidentsResolved, icon: CheckCircle2, color: 'text-emerald-400' },
    {
      label: 'Avg. Response Time',
      value: m.avgResponseMinutes !== null ? `${m.avgResponseMinutes} min` : 'No dispatch data',
      icon: Clock,
      color: 'text-violet-300',
    },
  ];

  return (
    <div className="space-y-6">
      {/* 10 Database-Derived KPI Cards */}
      <section aria-label="Command telemetry metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-3.5 shadow-lg"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <span className="truncate">{item.label}</span>
                <Icon className={`h-4 w-4 shrink-0 ${item.color}`} />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{item.value}</p>
            </div>
          );
        })}
      </section>

      {/* Live Map + Verification Queue */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <AdminCrisisMapView compact onSelectIncident={onOpenIncident} />
        </div>

        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-4 shadow-xl lg:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white">Live Incident Feed</h2>
            <button
              type="button"
              onClick={() => onNavigate('incidents')}
              className="text-xs font-semibold text-blue-400 hover:text-blue-300"
            >
              Manage All →
            </button>
          </div>
          <div className="mt-3 space-y-2.5 overflow-y-auto" style={{ maxHeight: 350 }}>
            {validIncidents.map((inc) => {
              const threat = getEffectiveThreat(inc);
              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => onOpenIncident(inc.id)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition-colors hover:border-blue-500/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-white">
                      {inc.incidentCode} · {inc.category}
                    </span>
                    <ThreatBadge level={threat.level} source={threat.source} />
                  </div>
                  <p className="mt-1 truncate text-xs font-semibold text-slate-200">{inc.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {inc.location} · {inc.status.replace('_', ' ')}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Database-Backed Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-4">
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-4 shadow-lg">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-2.5 text-sm font-bold text-white">
            <BarChart3 className="h-4 w-4 text-sky-400" />
            Incidents by Category
          </h3>
          <div className="mt-3 space-y-2.5">
            {categoryBreakdown.map((c) => (
              <div key={c.label} className="text-xs">
                <div className="mb-1 flex justify-between">
                  <span className="text-slate-300">{c.label}</span>
                  <span className="font-mono font-bold text-white">{c.count}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800">
                  <div className="h-full rounded-full bg-sky-500" style={{ width: `${c.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-4 shadow-lg">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-2.5 text-sm font-bold text-white">
            <AlertTriangle className="h-4 w-4 text-red-400" />
            By Threat Level
          </h3>
          <div className="mt-3 space-y-2.5">
            {threatBreakdown.map((t) => (
              <div key={t.level} className="text-xs">
                <div className="mb-1 flex justify-between">
                  <span className="text-slate-300">{t.level}</span>
                  <span className="font-mono font-bold text-white">{t.count}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800">
                  <div className={`h-full rounded-full ${t.color}`} style={{ width: `${t.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-4 shadow-lg">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-2.5 text-sm font-bold text-white">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            Incident Recency Trend
          </h3>
          <div className="mt-4 flex h-32 items-end gap-3">
            {timelineBuckets.map((b) => (
              <div key={b.label} className="flex flex-1 flex-col items-center gap-1">
                <span className="font-mono text-[11px] font-bold text-white">{b.count}</span>
                <div className="flex h-20 w-full items-end rounded-md bg-slate-900 p-1">
                  <div
                    className="w-full rounded bg-gradient-to-t from-blue-600 to-cyan-400"
                    style={{ height: `${Math.max(8, b.pct)}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-400">{b.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-4 shadow-lg">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-2.5 text-sm font-bold text-white">
            <Truck className="h-4 w-4 text-blue-400" />
            Resource &amp; Response Performance
          </h3>
          <div className="mt-3 space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>Available ({resourceUtilisation.avail})</span>
                <span>Deployed ({resourceUtilisation.deployed})</span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="bg-emerald-400" style={{ width: `${resourceUtilisation.availPct}%` }} />
                <div className="bg-blue-500" style={{ width: `${resourceUtilisation.deployedPct}%` }} />
                <div className="bg-slate-500" style={{ width: `${resourceUtilisation.unavailPct}%` }} />
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Resolution Rate</span>
                <span className="font-mono font-bold text-emerald-300">
                  {m.totalReported > 0 ? Math.round((m.incidentsResolved / m.totalReported) * 100) : 0}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Mean Time to Dispatch</span>
                <span className="font-mono font-bold text-white">
                  {m.avgResponseMinutes !== null ? `${m.avgResponseMinutes} min` : '—'}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
