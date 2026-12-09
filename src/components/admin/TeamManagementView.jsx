import { useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';

export default function TeamManagementView() {
  const { responseTeams, incidents, adminCreateTeam, adminUpdateTeam, adminDispatch } = useCrisis();
  const [form, setForm] = useState({
    teamCode: '',
    name: '',
    specialty: '',
    leadName: '',
    memberCount: '5',
  });
  const [assignIncidentId, setAssignIncidentId] = useState('');
  const [notice, setNotice] = useState('');

  const verifiedIncidents = incidents.filter((i) =>
    ['VERIFIED', 'DISPATCHED', 'RESPONDING'].includes(i.status),
  );
  const targetIncId = assignIncidentId || verifiedIncidents[0]?.id || '';

  const handleCreate = async (e) => {
    e.preventDefault();
    setNotice('');
    try {
      await adminCreateTeam({ ...form, memberCount: Number(form.memberCount) });
      setForm({ teamCode: '', name: '', specialty: '', leadName: '', memberCount: '5' });
      setNotice('Response team registered.');
    } catch (err) {
      setNotice(err.message);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-4">
        <h2 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-base font-bold text-white">
          <Plus className="h-4 w-4 text-indigo-400" />
          Register Response Team
        </h2>
        <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
          <input
            type="text"
            required
            placeholder="Team Code (e.g., ECHO-MED)"
            value={form.teamCode}
            onChange={(e) => setForm((f) => ({ ...f, teamCode: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
          />
          <input
            type="text"
            required
            placeholder="Team Name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
          />
          <input
            type="text"
            required
            placeholder="Specialty (e.g., Urban Search & Rescue)"
            value={form.specialty}
            onChange={(e) => setForm((f) => ({ ...f, specialty: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
          />
          <input
            type="text"
            required
            placeholder="Team Lead Name"
            value={form.leadName}
            onChange={(e) => setForm((f) => ({ ...f, leadName: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
          />
          <input
            type="number"
            min="1"
            value={form.memberCount}
            onChange={(e) => setForm((f) => ({ ...f, memberCount: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500"
          >
            Add Response Team
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Users className="h-4 w-4 text-indigo-400" />
            Response Teams ({responseTeams.length})
          </h2>
          <select
            aria-label="Target incident for team assignment"
            value={targetIncId}
            onChange={(e) => setAssignIncidentId(e.target.value)}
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
          {responseTeams.map((tm) => (
            <div
              key={tm.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-extrabold text-indigo-300">
                    {tm.teamCode}
                  </span>
                  <span className="font-bold text-white">{tm.name}</span>
                </div>
                <p className="mt-1 text-slate-400">
                  Specialty: {tm.specialty} · Lead: {tm.leadName} · {tm.memberCount} members
                </p>
                {tm.assignedIncidentCode && (
                  <p className="mt-0.5 font-semibold text-sky-300">
                    Assigned to {tm.assignedIncidentCode}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                {tm.status === 'Available' && targetIncId && (
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDispatch({ incidentId: targetIncId, teamId: tm.id });
                      setNotice(`Assigned ${tm.teamCode}.`);
                    }}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-500"
                  >
                    Assign to Incident
                  </button>
                )}
                <select
                  aria-label={`Status for ${tm.teamCode}`}
                  value={tm.status}
                  onChange={(e) => adminUpdateTeam(tm.id, { status: e.target.value })}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-bold text-white"
                >
                  {['Available', 'Assigned', 'Responding', 'Off Duty'].map((st) => (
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
