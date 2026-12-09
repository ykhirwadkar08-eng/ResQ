import { useState } from 'react';
import { Building2, Minus, Plus } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';

const FACILITY_OPTIONS = ['Medical', 'Food & Water', 'Power Backup', 'Wheelchair Access'];
const STATUS_OPTIONS = ['open', 'full', 'unsafe', 'unavailable'];

export default function ShelterManagementView() {
  const { shelters, adminCreateShelter, adminUpdateShelter } = useCrisis();
  const [form, setForm] = useState({
    name: '',
    address: '',
    lat: '18.5204',
    lng: '73.8567',
    totalCapacity: '200',
    currentOccupancy: '0',
    contact: '',
    facilities: ['Food & Water', 'Power Backup'],
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleFacility = (fac) => {
    setForm((f) => ({
      ...f,
      facilities: f.facilities.includes(fac)
        ? f.facilities.filter((x) => x !== fac)
        : [...f.facilities, fac],
    }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await adminCreateShelter({
        ...form,
        lat: Number(form.lat),
        lng: Number(form.lng),
        totalCapacity: Number(form.totalCapacity),
        currentOccupancy: Number(form.currentOccupancy),
      });
      setForm({
        name: '',
        address: '',
        lat: '18.5204',
        lng: '73.8567',
        totalCapacity: '200',
        currentOccupancy: '0',
        contact: '',
        facilities: ['Food & Water', 'Power Backup'],
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Register New Shelter */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-4">
        <h2 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-base font-bold text-white">
          <Plus className="h-4 w-4 text-emerald-400" />
          Register New Shelter
        </h2>

        <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-300">Shelter Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Aundh Municipal Relief Center"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-300">Address *</label>
            <input
              type="text"
              required
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              placeholder="Aundh Rd, Pune"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Latitude</label>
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
              <label className="mb-1 block font-semibold text-slate-300">Longitude</label>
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
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Total Capacity</label>
              <input
                type="number"
                min="1"
                required
                value={form.totalCapacity}
                onChange={(e) => setForm((f) => ({ ...f, totalCapacity: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Occupied</label>
              <input
                type="number"
                min="0"
                required
                value={form.currentOccupancy}
                onChange={(e) => setForm((f) => ({ ...f, currentOccupancy: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-300">Contact Number</label>
            <input
              type="text"
              value={form.contact}
              onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))}
              placeholder="+91 20..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </div>
          <div>
            <span className="mb-1 block font-semibold text-slate-300">Facilities</span>
            <div className="flex flex-wrap gap-1.5">
              {FACILITY_OPTIONS.map((fac) => (
                <button
                  key={fac}
                  type="button"
                  onClick={() => toggleFacility(fac)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                    form.facilities.includes(fac)
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {fac}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-emerald-600 py-2.5 font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {saving ? 'Registering...' : 'Register Shelter'}
          </button>
        </form>
      </section>

      {/* Shelters Capacity & Status Manager */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-8">
        <h2 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-base font-bold text-white">
          <Building2 className="h-4 w-4 text-emerald-400" />
          Shelter Capacity &amp; Safety Status ({shelters.length})
        </h2>

        <div className="mt-4 space-y-3">
          {shelters.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-emerald-300">{s.shelterCode}</span>
                    <h3 className="text-sm font-bold text-white">{s.name}</h3>
                  </div>
                  <p className="mt-0.5 text-slate-400">{s.address} ({s.lat}, {s.lng})</p>
                </div>

                <select
                  aria-label={`Availability status for ${s.name}`}
                  value={s.availabilityStatus}
                  onChange={(e) =>
                    adminUpdateShelter(s.id, { availabilityStatus: e.target.value })
                  }
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold uppercase ${
                    s.availabilityStatus === 'unsafe'
                      ? 'border-red-500/50 bg-red-500/20 text-red-300'
                      : s.availabilityStatus === 'open'
                        ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                        : 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                  }`}
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st} className="bg-slate-900 text-white">
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-slate-200">
                    Occupied: <strong>{s.currentOccupancy}</strong> / {s.totalCapacity} ({s.availableBeds} open)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={s.currentOccupancy <= 0}
                    onClick={() =>
                      adminUpdateShelter(s.id, {
                        currentOccupancy: Math.max(0, s.currentOccupancy - 10),
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-semibold text-slate-200 disabled:opacity-40"
                  >
                    <Minus className="h-3 w-3" /> 10
                  </button>
                  <button
                    type="button"
                    disabled={s.currentOccupancy >= s.totalCapacity}
                    onClick={() =>
                      adminUpdateShelter(s.id, {
                        currentOccupancy: Math.min(s.totalCapacity, s.currentOccupancy + 10),
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 font-semibold text-amber-300 disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3" /> 10
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      adminUpdateShelter(s.id, { totalCapacity: s.totalCapacity + 50 })
                    }
                    className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-300"
                  >
                    +50 Cap
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
