import { useState } from 'react';
import { Plus, Truck } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';

const RESOURCE_TYPES = ['Ambulance', 'Fire Truck', 'Rescue Squad', 'Medical Supply', 'Police Unit'];
const RESOURCE_STATUSES = ['Available', 'Deployed', 'On Scene', 'Unavailable'];

export default function ResourceManagementView() {
  const { resources, adminCreateResource, adminUpdateResource } = useCrisis();
  const [form, setForm] = useState({
    unitCode: '',
    type: 'Ambulance',
    stationName: '',
    lat: '18.5204',
    lng: '73.8567',
    contact: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await adminCreateResource({
        ...form,
        lat: Number(form.lat),
        lng: Number(form.lng),
      });
      setForm({ unitCode: '', type: 'Ambulance', stationName: '', lat: '18.5204', lng: '73.8567', contact: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Add Resource Form */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-4">
        <h2 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-base font-bold text-white">
          <Plus className="h-4 w-4 text-blue-400" />
          Register Emergency Resource
        </h2>

        <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-300">Unit Code *</label>
            <input
              type="text"
              required
              value={form.unitCode}
              onChange={(e) => setForm((f) => ({ ...f, unitCode: e.target.value }))}
              placeholder="e.g., AMB-04"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-300">Resource Type *</label>
            <select
              value={form.type}
              onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            >
              {RESOURCE_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-300">Base / Station Name *</label>
            <input
              type="text"
              required
              value={form.stationName}
              onChange={(e) => setForm((f) => ({ ...f, stationName: e.target.value }))}
              placeholder="Shivajinagar EMS Depot"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Lat</label>
              <input
                type="number"
                step="0.0001"
                required
                value={form.lat}
                onChange={(e) => setForm((f) => ({ ...f, lat: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Lng</label>
              <input
                type="number"
                step="0.0001"
                required
                value={form.lng}
                onChange={(e) => setForm((f) => ({ ...f, lng: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-300">Contact</label>
            <input
              type="text"
              value={form.contact}
              onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))}
              placeholder="108 / +91..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </div>

          {error && <p className="text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-blue-600 py-2.5 font-bold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {saving ? 'Adding...' : 'Add Resource Unit'}
          </button>
        </form>
      </section>

      {/* Resource Fleet Table */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-8">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Truck className="h-4 w-4 text-sky-400" />
            Emergency Resource Inventory ({resources.length})
          </h2>
        </div>

        <div className="mt-4 space-y-2.5">
          {resources.map((res) => (
            <div
              key={res.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-extrabold text-white">{res.unitCode}</span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">{res.type}</span>
                  {res.isDemo && (
                    <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-400">
                      Demo
                    </span>
                  )}
                </div>
                <p className="mt-1 text-slate-300">{res.stationName}</p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                  Coords: {res.lat}, {res.lng}
                  {res.assignedIncidentCode ? ` · Assigned to ${res.assignedIncidentCode}` : ''}
                </p>
              </div>

              <select
                aria-label={`Status for ${res.unitCode}`}
                value={res.status}
                onChange={(e) => adminUpdateResource(res.id, { status: e.target.value })}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
              >
                {RESOURCE_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
