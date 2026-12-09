import { useState } from 'react';
import { Plus, UserCheck } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';

export default function VolunteerManagementView() {
  const { volunteers, incidents, adminCreateVolunteer, adminUpdateVolunteer, adminDispatch } = useCrisis();
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    skillsText: '',
    certsText: '',
    approxLocation: '',
  });
  const [targetIncidentId, setTargetIncidentId] = useState('');
  const [notice, setNotice] = useState('');

  const verifiedIncidents = incidents.filter((i) =>
    ['VERIFIED', 'DISPATCHED', 'RESPONDING'].includes(i.status),
  );
  const incId = targetIncidentId || verifiedIncidents[0]?.id || '';

  const handleCreate = async (e) => {
    e.preventDefault();
    setNotice('');
    try {
      await adminCreateVolunteer({
        fullName: form.fullName,
        phone: form.phone,
        skills: form.skillsText.split(',').map((s) => s.trim()).filter(Boolean),
        certifications: form.certsText.split(',').map((s) => s.trim()).filter(Boolean),
        approxLocation: form.approxLocation,
      });
      setForm({ fullName: '', phone: '', skillsText: '', certsText: '', approxLocation: '' });
      setNotice('Volunteer registered.');
    } catch (err) {
      setNotice(err.message);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-4">
        <h2 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-base font-bold text-white">
          <Plus className="h-4 w-4 text-teal-400" />
          Register Volunteer
        </h2>
        <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
          <input
            type="text"
            required
            placeholder="Full Name *"
            value={form.fullName}
            onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
          />
          <input
            type="tel"
            placeholder="Phone"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
          />
          <input
            type="text"
            placeholder="Skills (comma separated: First Aid, CPR)"
            value={form.skillsText}
            onChange={(e) => setForm((f) => ({ ...f, skillsText: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
          />
          <input
            type="text"
            placeholder="Certifications (comma separated)"
            value={form.certsText}
            onChange={(e) => setForm((f) => ({ ...f, certsText: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
          />
          <input
            type="text"
            required
            placeholder="Approximate Location (e.g., Baner) *"
            value={form.approxLocation}
            onChange={(e) => setForm((f) => ({ ...f, approxLocation: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-teal-600 py-2.5 font-bold text-white hover:bg-teal-500"
          >
            Add Volunteer
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <UserCheck className="h-4 w-4 text-teal-400" />
            Volunteer Directory ({volunteers.length})
          </h2>
          <select
            aria-label="Target incident for volunteer assignment"
            value={incId}
            onChange={(e) => setTargetIncidentId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
          >
            {verifiedIncidents.length === 0 ? (
              <option value="">No verified incidents</option>
            ) : (
              verifiedIncidents.map((i) => (
                <option key={i.id} value={i.id}>
                  Target: {i.incidentCode} ({i.location})
                </option>
              ))
            )}
          </select>
        </div>

        {notice && <p className="mt-3 text-xs font-semibold text-emerald-300">{notice}</p>}

        <div className="mt-4 space-y-3">
          {volunteers.map((v) => (
            <div
              key={v.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs"
            >
              <div>
                <p className="text-sm font-bold text-white">{v.fullName}</p>
                <p className="mt-0.5 text-slate-400">
                  Location: {v.approxLocation} {v.phone ? `· ${v.phone}` : ''}
                </p>
                <p className="mt-0.5 text-slate-300">
                  Skills: {v.skills.join(', ') || 'General Support'} · Certs:{' '}
                  {v.certifications.join(', ') || 'Standard'}
                </p>
                {v.assignedIncidentCode && (
                  <p className="mt-0.5 font-semibold text-teal-300">
                    Assigned to {v.assignedIncidentCode}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                {v.availability === 'Available' && incId && (
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDispatch({ incidentId: incId, volunteerId: v.id });
                      setNotice(`Assigned ${v.fullName}.`);
                    }}
                    className="rounded-lg bg-teal-600 px-3 py-1.5 font-bold text-white hover:bg-teal-500"
                  >
                    Assign
                  </button>
                )}
                <select
                  aria-label={`Availability for ${v.fullName}`}
                  value={v.availability}
                  onChange={(e) => adminUpdateVolunteer(v.id, { availability: e.target.value })}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-bold text-white"
                >
                  {['Available', 'Assigned', 'Unavailable'].map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
