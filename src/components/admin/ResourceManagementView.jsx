import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  Plus,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import { RESOURCE_CATEGORIES } from '../../utils/mapHelpers';
import ThreatBadge from '../common/ThreatBadge';
import AddEditResourceModal from './resources/AddEditResourceModal';
import ResourceDetailDrawer from './resources/ResourceDetailDrawer';
import ResourceLocationMap from './resources/ResourceLocationMap';
import ResourceShortagePanel from './resources/ResourceShortagePanel';

const FILTER_PILLS = [
  'All resources',
  'Medical Resources',
  'Fire and Rescue',
  'Police and Security',
  'Disaster Response',
  'Human Resources',
  'Available',
  'Deployed',
  'Reserved',
  'Unavailable',
];

const STATUS_BADGE = {
  Available: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  Deployed: 'border-red-500/50 bg-red-500/20 text-red-300',
  'On Scene': 'border-red-500/50 bg-red-500/20 text-red-300',
  Reserved: 'border-yellow-400/50 bg-yellow-400/15 text-yellow-300',
  Returning: 'border-blue-400/50 bg-blue-500/15 text-blue-300',
  Unavailable: 'border-slate-500/50 bg-slate-700/40 text-slate-300',
};

export default function ResourceManagementView() {
  const {
    resources,
    resourceMetrics,
    isLiteMode,
    adminCreateResource,
    adminUpdateResource,
    adminUpdateAssignment,
  } = useCrisis();

  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('All resources');
  const [modalResource, setModalResource] = useState(undefined); // undefined=closed, null=add, obj=edit
  const [drawerResourceId, setDrawerResourceId] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 5000);
  };

  // Compute live metrics from actual resource records (with server metrics fallback)
  const stats = useMemo(() => {
    if (resourceMetrics) return resourceMetrics;
    const total = resources.length;
    const available = resources.filter((r) => r.status === 'Available').length;
    const deployed = resources.filter((r) => ['Deployed', 'On Scene'].includes(r.status)).length;
    const reserved = resources.filter((r) => r.status === 'Reserved').length;
    const unavailable = resources.filter((r) => r.status === 'Unavailable').length;
    const operational = Math.max(0, total - unavailable);
    return {
      total,
      available,
      deployed,
      reserved,
      unavailable,
      utilisationRate: operational > 0 ? Math.round((deployed / operational) * 100) : 0,
    };
  }, [resources, resourceMetrics]);

  const filteredResources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources
      .filter((r) => {
        if (activeFilter === 'All resources') return true;
        if (['Available', 'Reserved', 'Unavailable'].includes(activeFilter)) {
          return r.status === activeFilter;
        }
        if (activeFilter === 'Deployed') {
          return ['Deployed', 'On Scene', 'Returning'].includes(r.status);
        }
        return r.category === activeFilter;
      })
      .filter((r) => {
        if (!q) return true;
        return (
          r.resourceCode.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.type.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q) ||
          (r.assignedIncidentCode || '').toLowerCase().includes(q)
        );
      });
  }, [resources, activeFilter, search]);

  const currentDeployments = useMemo(
    () =>
      resources.filter((r) =>
        ['Deployed', 'On Scene', 'Returning', 'Reserved'].includes(r.status) ||
        Boolean(r.assignedIncidentId),
      ),
    [resources],
  );

  const categoryAvailability = useMemo(() => {
    const known = new Set([...Object.keys(RESOURCE_CATEGORIES), ...resources.map((r) => r.category)]);
    return Array.from(known).map((cat) => {
      const list = resources.filter((r) => r.category === cat);
      const avail = list.filter((r) => r.status === 'Available').length;
      const dep = list.filter((r) => ['Deployed', 'On Scene'].includes(r.status)).length;
      const resv = list.filter((r) => r.status === 'Reserved').length;
      const unavail = list.filter((r) => r.status === 'Unavailable').length;
      return {
        category: cat,
        total: list.length,
        available: avail,
        deployed: dep,
        reserved: resv,
        unavailable: unavail,
        availPct: list.length > 0 ? Math.round((avail / list.length) * 100) : 0,
      };
    });
  }, [resources]);

  const drawerResource = useMemo(
    () => resources.find((r) => r.id === drawerResourceId) || null,
    [resources, drawerResourceId],
  );

  const handleSaveModal = async (payload) => {
    if (modalResource) {
      await adminUpdateResource(modalResource.id, payload);
      showToast(`Resource ${modalResource.resourceCode} updated successfully.`);
    } else {
      const res = await adminCreateResource(payload);
      showToast(`Resource ${res.resourceCode} registered and persisted.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Title, Search, Add Resource */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-white">Resource Management</h2>
          <p className="text-xs text-slate-400">
            Register, track, deploy, release, and monitor shortages across all Pune emergency resources.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, name, location..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setModalResource(null)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-blue-600/25 hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            <span>Add Resource</span>
          </button>
        </div>
      </section>

      {toast && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-xs font-semibold text-emerald-300">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {toast}
          </span>
          <button type="button" onClick={() => setToast('')} className="text-emerald-400 hover:text-white">
            <XCircle className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Second Row: 6 Live KPI Summary Cards */}
      <section aria-label="Resource summary statistics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-2xl border border-blue-500/30 bg-[#0b1630]/90 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-300">Total Resources</p>
          <p className="mt-1.5 text-3xl font-extrabold text-white">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/25 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">Available</p>
          <p className="mt-1.5 text-3xl font-extrabold text-emerald-400">{stats.available}</p>
        </div>
        <div className="rounded-2xl border border-red-500/35 bg-red-950/25 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-red-300">Deployed</p>
          <p className="mt-1.5 text-3xl font-extrabold text-red-400">{stats.deployed}</p>
        </div>
        <div className="rounded-2xl border border-yellow-400/35 bg-yellow-950/20 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-yellow-300">Reserved</p>
          <p className="mt-1.5 text-3xl font-extrabold text-yellow-300">{stats.reserved}</p>
        </div>
        <div className="rounded-2xl border border-slate-600/50 bg-slate-900/80 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Unavailable</p>
          <p className="mt-1.5 text-3xl font-extrabold text-slate-300">{stats.unavailable}</p>
        </div>
        <div className="rounded-2xl border border-sky-500/35 bg-sky-950/25 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-sky-300">Utilisation Rate</p>
          <p className="mt-1.5 text-3xl font-extrabold text-sky-300">{stats.utilisationRate}%</p>
        </div>
      </section>

      {/* A. Resource Inventory Table + Filters */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
        <div className="flex flex-col gap-3 border-b border-slate-800 pb-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <Truck className="h-4 w-4 text-sky-400" />
            Resource Inventory ({filteredResources.length})
          </h3>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Resource inventory filters">
            {FILTER_PILLS.map((pill) => (
              <button
                key={pill}
                type="button"
                onClick={() => setActiveFilter(pill)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                  activeFilter === pill
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500 hover:text-white'
                }`}
              >
                {pill}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          {filteredResources.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-xs text-slate-400">
              No resources match the selected filter or search query.
            </div>
          ) : (
            <table className="w-full min-w-[960px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-3">Resource ID</th>
                  <th className="py-2.5 pr-3">Resource Name</th>
                  <th className="py-2.5 pr-3">Category</th>
                  <th className="py-2.5 pr-3">Type</th>
                  <th className="py-2.5 pr-3">Location</th>
                  <th className="py-2.5 pr-3">Current Status</th>
                  <th className="py-2.5 pr-3">Assigned Incident</th>
                  <th className="py-2.5 pr-3">Assigned Team</th>
                  <th className="py-2.5 pr-3">Last Updated</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredResources.map((res) => (
                  <tr key={res.id} className="hover:bg-slate-900/40">
                    <td className="py-3 pr-3 font-mono font-bold text-white">
                      {res.resourceCode}
                    </td>
                    <td className="py-3 pr-3 font-semibold text-white">
                      {res.name}
                      {res.isDemo && (
                        <span className="ml-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-normal text-slate-400">
                          Demo
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-slate-300">{res.category}</td>
                    <td className="py-3 pr-3 text-slate-300">{res.type}</td>
                    <td className="py-3 pr-3 text-slate-300">{res.location}</td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                          STATUS_BADGE[res.status] || STATUS_BADGE.Available
                        }`}
                      >
                        {res.status}
                      </span>
                    </td>
                    <td className="py-3 pr-3 font-mono text-sky-300">
                      {res.assignedIncidentCode || '—'}
                    </td>
                    <td className="py-3 pr-3 text-slate-300">
                      {res.assignedTeamCode || '—'}
                    </td>
                    <td className="py-3 pr-3 font-mono text-[11px] text-slate-400">
                      {new Date(res.updatedAt).toLocaleTimeString()}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDrawerResourceId(res.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-semibold text-slate-200 hover:border-blue-500 hover:text-white"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Manage</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalResource(res)}
                          className="rounded-lg border border-blue-500/40 bg-blue-500/15 px-2.5 py-1 font-semibold text-blue-300 hover:bg-blue-500/25"
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* B. Current Deployments & C. Resource Availability */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-7">
          <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-base font-bold text-white">
            <Activity className="h-4 w-4 text-red-400" />
            Current Deployments &amp; Active Reservations ({currentDeployments.length})
          </h3>

          <div className="mt-4 space-y-3 text-xs">
            {currentDeployments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-slate-400">
                No resources currently deployed or reserved.
              </p>
            ) : (
              currentDeployments.map((dep) => (
                <div
                  key={dep.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-sm font-extrabold text-white">
                        {dep.resourceCode}
                      </span>{' '}
                      <span className="font-semibold text-slate-200">— {dep.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {dep.assignedIncidentSeverity && (
                        <ThreatBadge level={dep.assignedIncidentSeverity} />
                      )}
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                          STATUS_BADGE[dep.status] || STATUS_BADGE.Deployed
                        }`}
                      >
                        {dep.assignmentStatus || dep.status}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-[11px] text-slate-400">
                    <span>
                      Incident: <strong className="text-sky-300">{dep.assignedIncidentCode || '—'}</strong>
                    </span>
                    <span>
                      Location: <strong className="text-slate-200">{dep.assignedIncidentLocation || dep.location}</strong>
                    </span>
                    {dep.assignedTeamCode && (
                      <span>
                        Team: <strong className="text-indigo-300">{dep.assignedTeamCode}</strong>
                      </span>
                    )}
                    {dep.assignedAt && (
                      <span>
                        Deployed: {new Date(dep.assignedAt).toLocaleTimeString()}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-2.5">
                    {dep.assignmentId && dep.status !== 'Returning' && dep.status !== 'Reserved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminUpdateAssignment(dep.assignmentId, 'Returning');
                          showToast(`${dep.resourceCode} marked Returning / Completing.`);
                        }}
                        className="rounded-lg border border-blue-500/40 bg-blue-500/15 px-3 py-1 font-bold text-blue-300 hover:bg-blue-500/25"
                      >
                        Mark Returning
                      </button>
                    )}
                    {dep.assignmentId && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminUpdateAssignment(dep.assignmentId, 'Released');
                          showToast(`${dep.resourceCode} confirmed released to Available.`);
                        }}
                        className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white hover:bg-emerald-500"
                      >
                        Confirm Release → Available
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDrawerResourceId(dep.id)}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 font-semibold text-slate-300 hover:text-white"
                    >
                      Details
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-5">
          <h3 className="border-b border-slate-800 pb-3 text-base font-bold text-white">
            Resource Availability by Category
          </h3>
          <div className="mt-4 space-y-4 text-xs">
            {categoryAvailability.map((cat) => (
              <div key={cat.category} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{cat.category}</span>
                  <span className="font-mono text-[11px] text-slate-300">
                    {cat.available}/{cat.total} Avail · {cat.deployed} Dep · {cat.reserved} Resv · {cat.unavailable} Unavail
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${cat.availPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* D. Resource Location Map */}
      <ResourceLocationMap
        resources={filteredResources}
        isLiteMode={isLiteMode}
        onSelectResource={(res) => setDrawerResourceId(res.id)}
      />

      {/* E. Resource Shortage Warnings & Reallocation Foundation */}
      <ResourceShortagePanel onNotify={showToast} />

      {/* Add / Edit Resource Modal */}
      {modalResource !== undefined && (
        <AddEditResourceModal
          initialResource={modalResource}
          onClose={() => setModalResource(undefined)}
          onSave={handleSaveModal}
        />
      )}

      {/* Resource Detail & History Drawer */}
      {drawerResource && (
        <ResourceDetailDrawer
          resource={drawerResource}
          onClose={() => setDrawerResourceId(null)}
          onEdit={(res) => {
            setDrawerResourceId(null);
            setModalResource(res);
          }}
          onNotify={showToast}
        />
      )}
    </div>
  );
}
