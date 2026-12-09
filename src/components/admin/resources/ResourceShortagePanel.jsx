import { useState } from 'react';
import { AlertTriangle, ArrowRightLeft, Sliders, X } from 'lucide-react';
import { useCrisis } from '../../../context/CrisisContext';
import { RESOURCE_CATEGORIES } from '../../../utils/mapHelpers';
import ThreatBadge from '../../common/ThreatBadge';

const CATEGORY_LIST = Object.keys(RESOURCE_CATEGORIES);

export default function ResourceShortagePanel({ onNotify }) {
  const {
    incidents,
    shortageWarnings,
    resourceRequirements,
    adminSetResourceRequirement,
    adminGetReallocationCandidates,
    adminReallocateResource,
  } = useCrisis();

  const activeIncidents = incidents.filter((i) => !['RESOLVED', 'REJECTED'].includes(i.status));
  const [reqIncidentId, setReqIncidentId] = useState(activeIncidents[0]?.id || '');
  const [reqCategory, setReqCategory] = useState(CATEGORY_LIST[1]);
  const [reqQty, setReqQty] = useState('2');
  const [savingReq, setSavingReq] = useState(false);

  // Reallocation modal state (Phase 2 foundation)
  const [reallocModal, setReallocModal] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [loadingCand, setLoadingCand] = useState(false);
  const [reallocReason, setReallocReason] = useState('');
  const [reallocError, setReallocError] = useState('');

  const handleSaveRequirement = async (e) => {
    e.preventDefault();
    const targetId = reqIncidentId || activeIncidents[0]?.id;
    if (!targetId) return;
    setSavingReq(true);
    try {
      await adminSetResourceRequirement(targetId, {
        resourceCategory: reqCategory,
        requiredQuantity: Number(reqQty),
      });
      onNotify?.(`Updated ${reqCategory} requirement to ${reqQty}.`);
    } finally {
      setSavingReq(false);
    }
  };

  const openReallocation = async (warning, gap) => {
    setReallocModal({ warning, gap });
    setLoadingCand(true);
    setReallocError('');
    try {
      const res = await adminGetReallocationCandidates(warning.incidentId, gap.category);
      setCandidates(res.candidates || []);
    } catch (err) {
      setReallocError(err.message);
    } finally {
      setLoadingCand(false);
    }
  };

  const handleConfirmReallocate = async (cand) => {
    setReallocError('');
    try {
      await adminReallocateResource({
        resourceId: cand.resourceId,
        fromIncidentId: cand.sourceIncidentId,
        toIncidentId: reallocModal.warning.incidentId,
        reason: reallocReason || `Reallocated for ${reallocModal.warning.incidentCode}`,
      });
      onNotify?.(
        `Reallocated ${cand.unitCode} from ${cand.sourceIncidentCode} to ${reallocModal.warning.incidentCode}.`,
      );
      setReallocModal(null);
    } catch (err) {
      setReallocError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      {/* Shortage Warnings */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              Resource Shortage Warnings ({shortageWarnings.length})
            </h2>
            <p className="text-xs text-slate-400">
              Compares configurable incident resource requirements against available units. Unsuitable units are never silently dispatched.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {shortageWarnings.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4 text-xs font-semibold text-emerald-300">
              All configured incident resource requirements are currently satisfied by available or assigned units.
            </div>
          ) : (
            shortageWarnings.map((w) => (
              <div
                key={w.incidentId}
                className="rounded-xl border border-red-500/40 bg-red-950/20 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-extrabold text-red-300">
                      SHORTAGE WARNING · {w.incidentCode}
                    </span>
                    <h3 className="mt-0.5 text-sm font-bold text-white">
                      {w.title} ({w.location})
                    </h3>
                  </div>
                  <ThreatBadge level={w.severity} />
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {w.gaps.map((g) => (
                    <div
                      key={g.category}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/80 p-3"
                    >
                      <div>
                        <p className="font-bold text-white">{g.category}</p>
                        <p className="text-slate-400">
                          Required: <strong>{g.required}</strong> · Assigned:{' '}
                          <strong>{g.assigned}</strong> · Available: <strong>{g.available}</strong>
                        </p>
                        <p className="font-bold text-red-400">Shortage: {g.shortage}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openReallocation(w, g)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1.5 font-bold text-amber-300 hover:bg-amber-400/25"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        <span>Check Reallocation</span>
                      </button>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-slate-300">{w.recommendedAction}</p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Configurable Resource Requirements Editor */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
        <h3 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
          <Sliders className="h-4 w-4 text-blue-400" />
          Configure Incident Resource Requirements
        </h3>
        <form onSubmit={handleSaveRequirement} className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-4">
          <select
            value={reqIncidentId || activeIncidents[0]?.id || ''}
            onChange={(e) => setReqIncidentId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white sm:col-span-2"
          >
            {activeIncidents.map((i) => (
              <option key={i.id} value={i.id}>
                {i.incidentCode} — {i.title}
              </option>
            ))}
          </select>
          <select
            value={reqCategory}
            onChange={(e) => setReqCategory(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
          >
            {CATEGORY_LIST.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              min="0"
              value={reqQty}
              onChange={(e) => setReqQty(e.target.value)}
              className="w-20 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
            />
            <button
              type="submit"
              disabled={savingReq || activeIncidents.length === 0}
              className="flex-1 rounded-xl bg-blue-600 px-3 py-2 font-bold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              Set Qty
            </button>
          </div>
        </form>

        {resourceRequirements.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
            {resourceRequirements.map((rr) => (
              <span
                key={rr.id}
                className={`rounded-lg border px-2.5 py-1 ${
                  rr.shortageQuantity > 0
                    ? 'border-red-500/40 bg-red-500/15 text-red-300'
                    : 'border-slate-800 bg-slate-950 text-slate-300'
                }`}
              >
                {rr.incidentCode}: {rr.resourceCategory} ({rr.assignedQuantity}/{rr.requiredQuantity})
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Reallocation Confirmation Modal */}
      {reallocModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setReallocModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-slate-700 bg-[#0b1630] p-6 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">
                Reallocation Candidates for {reallocModal.warning.incidentCode} ({reallocModal.gap.category})
              </h3>
              <button
                type="button"
                onClick={() => setReallocModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3">
              <input
                type="text"
                value={reallocReason}
                onChange={(e) => setReallocReason(e.target.value)}
                placeholder="Reason for reallocation (audit log)..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>

            <div className="mt-4 space-y-2.5">
              {loadingCand ? (
                <p className="text-slate-400">Checking active deployments...</p>
              ) : candidates.length === 0 ? (
                <p className="text-slate-400">
                  No active {reallocModal.gap.category} units are assigned to other incidents for reallocation.
                </p>
              ) : (
                candidates.map((cand) => (
                  <div
                    key={cand.assignmentId}
                    className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-white">
                        {cand.unitCode} · {cand.resourceName}
                      </span>
                      <span className="text-sky-300">
                        {cand.distanceToTargetKm} km (~{cand.etaMinutes} min)
                      </span>
                    </div>
                    <p className="text-slate-400">
                      Currently at: <strong>{cand.sourceIncidentCode}</strong> ({cand.sourceSeverity})
                    </p>
                    <p className={cand.sourceBecomesUnderResourced ? 'font-bold text-amber-300' : 'text-slate-300'}>
                      Impact: {cand.impactWarning}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleConfirmReallocate(cand)}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white hover:bg-amber-500"
                    >
                      Confirm Transfer to {reallocModal.warning.incidentCode}
                    </button>
                  </div>
                ))
              )}
              {reallocError && <p className="text-red-400">{reallocError}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
