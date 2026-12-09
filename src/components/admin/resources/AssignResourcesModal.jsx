import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Navigation, Send, Truck, X } from 'lucide-react';
import { useCrisis } from '../../../context/CrisisContext';
import { estimateTravelMinutes, haversineDistanceKm } from '../../../utils/mapHelpers';

const CATEGORY_SUITABILITY = {
  Fire: ['Fire and Rescue', 'Medical Resources', 'Police and Security'],
  Medical: ['Medical Resources', 'Human Resources'],
  Accident: ['Medical Resources', 'Fire and Rescue', 'Police and Security'],
  Flood: ['Disaster Response', 'Medical Resources', 'Human Resources'],
  Other: ['Police and Security', 'Disaster Response', 'Medical Resources'],
};

export default function AssignResourcesModal({ incident, onClose, onSuccess }) {
  const { resources, adminDispatch } = useCrisis();
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmStep, setConfirmStep] = useState(false);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const preferredCategories = CATEGORY_SUITABILITY[incident.category] || [];

  const candidateResources = useMemo(() => {
    return resources
      .filter(
        (r) =>
          r.status === 'Available' ||
          (r.status === 'Reserved' && r.assignedIncidentId === incident.id),
      )
      .map((r) => {
        const distKm = haversineDistanceKm(incident.lat, incident.lng, r.lat, r.lng);
        const etaMin = estimateTravelMinutes(distKm);
        const suitabilityRank = preferredCategories.indexOf(r.category);
        return {
          ...r,
          distKm,
          etaMin,
          isSuitable: suitabilityRank !== -1,
          suitabilityRank: suitabilityRank === -1 ? 99 : suitabilityRank,
        };
      })
      .sort((a, b) => a.suitabilityRank - b.suitabilityRank || a.distKm - b.distKm);
  }, [resources, incident, preferredCategories]);

  const selectedResources = candidateResources.filter((r) => selectedIds.includes(r.id));

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleConfirmDispatch = async () => {
    setBusy(true);
    setError('');
    try {
      await adminDispatch({
        incidentId: incident.id,
        resourceIds: selectedIds,
        notes,
      });
      onSuccess?.(
        `Dispatched ${selectedResources.map((r) => r.resourceCode).join(', ')} to ${incident.incidentCode}.`,
      );
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#0b1630] p-6 shadow-2xl text-xs"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-white">
              Assign Resources — {incident.incidentCode} ({incident.category})
            </h2>
            <p className="text-slate-400">
              {incident.title} · {incident.location}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!confirmStep ? (
          <div className="mt-4 space-y-3">
            {candidateResources.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-slate-400">
                No available or reserved resources are ready for assignment.
              </p>
            ) : (
              candidateResources.map((res) => {
                const checked = selectedIds.includes(res.id);
                return (
                  <label
                    key={res.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 transition-all ${
                      checked
                        ? 'border-blue-400 bg-blue-950/40'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(res.id)}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-white">
                            {res.resourceCode}
                          </span>
                          <span className="font-semibold text-slate-200">{res.name}</span>
                          {res.isSuitable && (
                            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              Suitable
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-slate-400">
                          {res.category} · {res.location} · Status: {res.status}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono text-[11px] text-sky-300">
                      <p className="inline-flex items-center gap-1">
                        <Navigation className="h-3 w-3" />
                        {res.distKm.toFixed(1)} km
                      </p>
                      <p className="flex items-center justify-end gap-1 text-slate-400">
                        <Clock className="h-3 w-3" />
                        ~{res.etaMin} min
                      </p>
                    </div>
                  </label>
                );
              })
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 font-semibold text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => setConfirmStep(true)}
                className="rounded-xl bg-blue-600 px-4 py-2 font-bold text-white hover:bg-blue-500 disabled:opacity-40"
              >
                Review Dispatch ({selectedIds.length})
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-amber-400/40 bg-amber-950/20 p-4 space-y-2">
              <p className="font-bold text-amber-300">Pre-Dispatch Confirmation</p>
              <p className="text-white">
                <strong>Incident:</strong> {incident.incidentCode} — {incident.title} ({incident.location})
              </p>
              <p className="text-slate-300">
                <strong>Current Assignments:</strong>{' '}
                {(incident.assignments || [])
                  .filter((a) => a.assignmentStatus !== 'Released')
                  .map((a) => a.unitCode)
                  .join(', ') || 'None'}
              </p>
              <div>
                <p className="font-semibold text-white">Selected Resources ({selectedResources.length}):</p>
                <ul className="mt-1 space-y-1">
                  {selectedResources.map((r) => (
                    <li key={r.id} className="flex items-center gap-2 text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        <Truck className="mr-1 inline h-3 w-3" />
                        {r.resourceCode} ({r.name}) — {r.status} · {r.distKm.toFixed(1)} km (~{r.etaMin} min)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Dispatch notes (optional)..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />

            {error && <p className="text-red-400">{error}</p>}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmStep(false)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 font-semibold text-slate-300"
              >
                Back
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDispatch}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-5 py-2 font-bold text-white hover:bg-red-500 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{busy ? 'Dispatching...' : 'Confirm & Authorize Dispatch'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
