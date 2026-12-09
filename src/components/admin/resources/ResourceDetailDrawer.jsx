import { useEffect, useState } from 'react';
import { AlertTriangle, Clock, History, MapPin, Trash2, X } from 'lucide-react';
import { useCrisis } from '../../../context/CrisisContext';

export default function ResourceDetailDrawer({
  resource,
  onClose,
  onEdit,
  onNotify,
}) {
  const {
    incidents,
    adminGetResourceHistory,
    adminUpdateResource,
    adminDeleteResource,
    adminReserveResource,
    adminDispatch,
  } = useCrisis();

  const [history, setHistory] = useState({ statusHistory: [], assignmentHistory: [] });
  const [loadingHist, setLoadingHist] = useState(true);
  const [reserveIncidentId, setReserveIncidentId] = useState('');
  const [unavailablePrompt, setUnavailablePrompt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const activeIncidents = incidents.filter((i) => !['RESOLVED', 'REJECTED'].includes(i.status));
  const verifiedIncidents = incidents.filter((i) => ['VERIFIED', 'DISPATCHED', 'RESPONDING'].includes(i.status));

  useEffect(() => {
    let mounted = true;
    setLoadingHist(true);
    adminGetResourceHistory(resource.id)
      .then((res) => {
        if (mounted) setHistory(res);
      })
      .finally(() => {
        if (mounted) setLoadingHist(false);
      });
    return () => {
      mounted = false;
    };
  }, [resource.id, resource.status, adminGetResourceHistory]);

  const handleStatusChange = async (nextStatus, extra = {}) => {
    setBusy(true);
    setError('');
    try {
      await adminUpdateResource(resource.id, { status: nextStatus, ...extra });
      setUnavailablePrompt(null);
      onNotify?.(`${resource.resourceCode} status updated to ${nextStatus}.`);
    } catch (err) {
      if (err.payload?.requiresResolution) {
        setUnavailablePrompt(err.payload);
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    setError('');
    try {
      await adminDeleteResource(resource.id);
      onNotify?.(`${resource.resourceCode} removed from inventory.`);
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
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="h-full w-full max-w-lg overflow-y-auto border-l border-slate-700/70 bg-[#0b1630] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <span className="font-mono text-xs font-bold text-blue-300">
              {resource.resourceCode} · {resource.category}
            </span>
            <h2 className="mt-0.5 text-lg font-extrabold text-white">{resource.name}</h2>
            <p className="text-xs text-slate-400">
              {resource.type} · Qty: {resource.quantity}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-5 text-xs">
          {/* Location & Assignment Summary */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 text-slate-200">
              <MapPin className="h-3.5 w-3.5 text-amber-400" />
              <strong>{resource.location}</strong> ({resource.lat}, {resource.lng})
            </p>
            {resource.description && <p className="text-slate-400">{resource.description}</p>}
            {resource.assignedIncidentCode ? (
              <p className="pt-1 font-semibold text-red-300">
                Active Assignment: {resource.assignedIncidentCode} — {resource.assignedIncidentTitle}
              </p>
            ) : (
              <p className="pt-1 font-semibold text-emerald-300">No active incident assignment</p>
            )}
          </div>

          {/* Workflow Controls */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 space-y-3">
            <p className="font-bold uppercase tracking-wider text-slate-400">
              Resource Status Workflow (Current: {resource.status})
            </p>
            <div className="flex flex-wrap gap-2">
              {resource.status === 'Available' && activeIncidents.length > 0 && (
                <div className="flex w-full gap-2">
                  <select
                    value={reserveIncidentId || activeIncidents[0].id}
                    onChange={(e) => setReserveIncidentId(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                  >
                    {activeIncidents.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.incidentCode} — {i.location}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setError('');
                      try {
                        await adminReserveResource(resource.id, {
                          incidentId: reserveIncidentId || activeIncidents[0].id,
                        });
                        onNotify?.(`${resource.resourceCode} reserved.`);
                      } catch (err) {
                        setError(err.message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="rounded-lg bg-yellow-600 px-3 py-1.5 font-bold text-white hover:bg-yellow-500"
                  >
                    Reserve
                  </button>
                </div>
              )}

              {resource.status === 'Reserved' && resource.assignedIncidentId && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await adminDispatch({
                        incidentId: resource.assignedIncidentId,
                        resourceIds: [resource.id],
                      });
                      onNotify?.(`${resource.resourceCode} deployed.`);
                    } catch (err) {
                      setError(err.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white hover:bg-red-500"
                >
                  Deploy Reserved Resource
                </button>
              )}

              {['Deployed', 'On Scene'].includes(resource.status) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange('Returning', { reason: 'Returning from incident' })}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 font-bold text-white hover:bg-blue-500"
                >
                  Mark Returning / Completing
                </button>
              )}

              {['Reserved', 'Deployed', 'On Scene', 'Returning', 'Unavailable'].includes(resource.status) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange('Available', { reason: 'Confirmed ready for assignment' })}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
                >
                  Confirm Release → Available
                </button>
              )}

              {resource.status !== 'Unavailable' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange('Unavailable', { reason: 'Marked unavailable by admin' })}
                  className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 font-bold text-slate-200 hover:bg-slate-700"
                >
                  Mark Unavailable
                </button>
              )}
            </div>

            {unavailablePrompt && (
              <div className="rounded-xl border border-red-500/50 bg-red-950/35 p-3 text-red-200 space-y-2">
                <p className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="h-4 w-4 text-red-400" />
                  Deployed Resource Warning ({unavailablePrompt.activeIncidentCode})
                </p>
                <p>
                  This resource is actively assigned to {unavailablePrompt.activeIncidentCode}. Confirm releasing it from the incident before marking Unavailable.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleStatusChange('Unavailable', {
                        reason: 'Admin resolved deployment and marked unavailable',
                        resolutionAction: 'release_and_mark_unavailable',
                      })
                    }
                    className="rounded-lg bg-red-600 px-3 py-1 font-bold text-white"
                  >
                    Confirm Release &amp; Mark Unavailable
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnavailablePrompt(null)}
                    className="rounded-lg border border-slate-600 px-3 py-1 text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {error && <p className="font-semibold text-red-400">{error}</p>}
          </div>

          {/* Actions: Edit / Delete */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onEdit(resource)}
              className="rounded-xl border border-blue-500/50 bg-blue-500/15 px-4 py-2 font-bold text-blue-300 hover:bg-blue-500/25"
            >
              Edit Resource Info
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 font-bold text-red-300 hover:bg-red-500/20 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remove Resource</span>
            </button>
          </div>

          {/* Assignment & Status History */}
          <div className="space-y-3">
            <h3 className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-400">
              <History className="h-3.5 w-3.5" />
              Assignment History ({history.assignmentHistory.length})
            </h3>
            {loadingHist ? (
              <p className="text-slate-400">Loading history...</p>
            ) : history.assignmentHistory.length === 0 ? (
              <p className="text-slate-500">No assignments recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {history.assignmentHistory.map((a) => (
                  <div key={a.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                    <div className="flex justify-between font-bold text-white">
                      <span>{a.incidentCode} · {a.assignmentStatus}</span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {new Date(a.assignedAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-400">{a.incidentTitle}</p>
                  </div>
                ))}
              </div>
            )}

            <h3 className="flex items-center gap-1.5 pt-2 font-bold uppercase tracking-wider text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              Status History ({history.statusHistory.length})
            </h3>
            <div className="space-y-1.5">
              {history.statusHistory.map((h) => (
                <div key={h.id} className="flex justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
                  <span>
                    <strong className="text-sky-300">{h.previousStatus || 'NEW'} → {h.newStatus}</strong>{' '}
                    <span className="text-slate-400">({h.reason})</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(h.changedAt).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {verifiedIncidents.length > 0 && resource.status === 'Available' && (
            <p className="text-[11px] text-slate-500">
              Tip: Use Emergency Dispatch or Incident Management to assign multiple resources simultaneously.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
