import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Navigation, Send, Sparkles, Truck, Users } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import { estimateTravelMinutes, haversineDistanceKm } from '../../utils/mapHelpers';
import ThreatBadge, { getEffectiveThreat } from '../common/ThreatBadge';

const CATEGORY_UNIT_MATCH = {
  Fire: 'Fire and Rescue',
  Medical: 'Medical Resources',
  Accident: 'Medical Resources',
  Flood: 'Disaster Response',
  Other: 'Police and Security',
};

export default function EmergencyDispatchView({ initialIncidentId = '' }) {
  const {
    incidents,
    resources,
    responseTeams,
    volunteers,
    adminDispatch,
    adminUpdateAssignment,
  } = useCrisis();

  const dispatchableIncidents = useMemo(
    () =>
      incidents.filter((i) =>
        ['VERIFIED', 'DISPATCHED', 'RESPONDING'].includes(i.status),
      ),
    [incidents],
  );

  const [selectedIncidentId, setSelectedIncidentId] = useState(initialIncidentId);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (initialIncidentId) setSelectedIncidentId(initialIncidentId);
  }, [initialIncidentId]);

  const selectedIncident = useMemo(
    () =>
      dispatchableIncidents.find((i) => i.id === selectedIncidentId) ||
      dispatchableIncidents[0] ||
      null,
    [dispatchableIncidents, selectedIncidentId],
  );

  const rankedUnits = useMemo(() => {
    if (!selectedIncident) return [];
    const preferred = CATEGORY_UNIT_MATCH[selectedIncident.category] || 'Medical Resources';
    return resources
      .map((u) => {
        const distKm = haversineDistanceKm(selectedIncident.lat, selectedIncident.lng, u.lat, u.lng);
        const etaMin = estimateTravelMinutes(distKm);
        const typeMatch = u.category === preferred;
        return { ...u, distKm, etaMin, typeMatch };
      })
      .sort((a, b) => {
        const score = (x) =>
          (x.status === 'Available' ? 0 : 10) + (x.typeMatch ? 0 : 2);
        const diff = score(a) - score(b);
        return diff !== 0 ? diff : a.distKm - b.distKm;
      });
  }, [selectedIncident, resources]);

  const recommendedUnit = rankedUnits.find((u) => u.status === 'Available' && u.typeMatch) || rankedUnits.find((u) => u.status === 'Available') || null;

  const handleDispatch = async (payload, label) => {
    if (!selectedIncident) return;
    setBusyId(label);
    setNotice('');
    try {
      const res = await adminDispatch({
        incidentId: selectedIncident.id,
        ...payload,
      });
      setNotice(
        `Authorized dispatch of ${label} to ${selectedIncident.incidentCode} (${res.distanceKm} km, ETA ~${res.etaMinutes} min).`,
      );
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Verified Incident Selector */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-white">
              Human-Authorized Emergency Dispatch
            </h2>
            <p className="text-xs text-slate-400">
              AI ranks suitable units by proximity and specialty. Only verified incidents may be dispatched by an administrator.
            </p>
          </div>
          <select
            aria-label="Select verified incident for dispatch"
            value={selectedIncident?.id || ''}
            onChange={(e) => setSelectedIncidentId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-white"
          >
            {dispatchableIncidents.length === 0 ? (
              <option value="">No verified incidents ready for dispatch</option>
            ) : (
              dispatchableIncidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  {inc.incidentCode} · {inc.category} ({inc.status}) — {inc.location}
                </option>
              ))
            )}
          </select>
        </div>

        {selectedIncident && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs">
            <div>
              <span className="font-mono font-bold text-blue-300">
                {selectedIncident.incidentCode}
              </span>{' '}
              — <strong className="text-white">{selectedIncident.title}</strong>
              <p className="mt-0.5 text-slate-400">
                {selectedIncident.location} ({selectedIncident.lat}, {selectedIncident.lng})
              </p>
            </div>
            <ThreatBadge
              level={getEffectiveThreat(selectedIncident).level}
              source={getEffectiveThreat(selectedIncident).source}
            />
          </div>
        )}

        {notice && (
          <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2 text-xs font-semibold text-emerald-300">
            {notice}
          </div>
        )}
      </section>

      {selectedIncident && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Units Ranked by Suitability + Distance + ETA */}
          <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-7">
            <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
              <Truck className="h-4 w-4 text-sky-400" />
              Suitable Emergency Units
            </h3>

            <div className="mt-4 space-y-2.5">
              {rankedUnits.map((unit) => {
                const isRec = recommendedUnit?.id === unit.id;
                return (
                  <div
                    key={unit.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                      isRec
                        ? 'border-emerald-400/70 bg-emerald-950/20'
                        : 'border-slate-800 bg-slate-950/65'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-white">
                          {unit.unitCode}
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                          {unit.type}
                        </span>
                        {isRec && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            <Sparkles className="h-3 w-3" />
                            AI Recommended
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-slate-400">{unit.stationName}</p>
                      <div className="mt-1 flex items-center gap-3 font-mono text-[11px] text-sky-300">
                        <span className="inline-flex items-center gap-1">
                          <Navigation className="h-3 w-3" />
                          {unit.distKm.toFixed(1)} km
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          ETA ~{unit.etaMin} min
                        </span>
                      </div>
                    </div>

                    {unit.status === 'Available' ||
                    (unit.status === 'Reserved' &&
                      unit.assignedIncidentId === selectedIncident.id) ? (
                      <button
                        type="button"
                        disabled={busyId === unit.unitCode}
                        onClick={() => handleDispatch({ resourceIds: [unit.id] }, unit.unitCode)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>
                          {unit.status === 'Reserved' ? 'Deploy Reserved' : 'Authorize Dispatch'}
                        </span>
                      </button>
                    ) : (
                      <span className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-semibold text-amber-300">
                        {unit.status}
                        {unit.assignedIncidentCode ? ` (${unit.assignedIncidentCode})` : ''}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right: Teams, Volunteers & Active Assignments Control */}
          <div className="space-y-5 lg:col-span-5">
            <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
              <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Active Assignments for {selectedIncident.incidentCode}
              </h3>
              <div className="mt-3 space-y-2 text-xs">
                {(selectedIncident.assignments || []).filter(
                  (a) => a.assignmentStatus !== 'Released',
                ).length === 0 ? (
                  <p className="text-slate-400">No active assignments on this incident yet.</p>
                ) : (
                  selectedIncident.assignments
                    .filter((a) => a.assignmentStatus !== 'Released')
                    .map((asg) => (
                      <div
                        key={asg.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3"
                      >
                        <div>
                          <p className="font-bold text-white">
                            {asg.unitCode || asg.teamCode || asg.volunteerName}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {asg.assignmentStatus}
                            {asg.etaMinutes ? ` · ETA ~${asg.etaMinutes} min` : ''}
                          </p>
                        </div>
                        <div className="flex gap-1.5">
                          {asg.assignmentStatus !== 'On Scene' && (
                            <button
                              type="button"
                              onClick={() => adminUpdateAssignment(asg.id, 'On Scene')}
                              className="rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 font-bold text-amber-300"
                            >
                              On Scene
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => adminUpdateAssignment(asg.id, 'Released')}
                            className="rounded-lg border border-emerald-400/50 bg-emerald-400/15 px-2.5 py-1 font-bold text-emerald-300"
                          >
                            Release
                          </button>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
              <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
                <Users className="h-4 w-4 text-indigo-400" />
                Assign Available Teams &amp; Volunteers
              </h3>
              <div className="mt-3 space-y-2 text-xs">
                {responseTeams
                  .filter((t) => t.status === 'Available')
                  .map((tm) => (
                    <div
                      key={tm.id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
                    >
                      <div>
                        <p className="font-bold text-white">{tm.teamCode} · {tm.name}</p>
                        <p className="text-[11px] text-slate-400">{tm.specialty}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDispatch({ teamId: tm.id }, tm.teamCode)}
                        className="rounded-lg bg-indigo-600 px-3 py-1 font-bold text-white hover:bg-indigo-500"
                      >
                        Assign Team
                      </button>
                    </div>
                  ))}
                {volunteers
                  .filter((v) => v.availability === 'Available')
                  .map((vol) => (
                    <div
                      key={vol.id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
                    >
                      <div>
                        <p className="font-bold text-white">{vol.fullName}</p>
                        <p className="text-[11px] text-slate-400">{vol.skills.join(', ')}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDispatch({ volunteerId: vol.id }, vol.fullName)}
                        className="rounded-lg bg-teal-600 px-3 py-1 font-bold text-white hover:bg-teal-500"
                      >
                        Assign Volunteer
                      </button>
                    </div>
                  ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
