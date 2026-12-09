import { useEffect, useMemo, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  MapPin,
  Search,
  Send,
  Truck,
  XCircle,
} from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import ThreatBadge, { getEffectiveThreat } from '../common/ThreatBadge';
import AssignResourcesModal from './resources/AssignResourcesModal';

const STATUS_OPTIONS = [
  'REPORTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'DISPATCHED',
  'RESPONDING',
  'RESOLVED',
];

export default function IncidentManagementView({ initialSelectedId = '', onOpenDispatch }) {
  const { incidents, adminUpdateIncident, adminReassessIncident } = useCrisis();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState(initialSelectedId);
  const [notesDraft, setNotesDraft] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [resolveReleaseModal, setResolveReleaseModal] = useState(null);
  const [releaseIds, setReleaseIds] = useState([]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incidents
      .filter((i) => (statusFilter === 'ALL' ? true : i.status === statusFilter))
      .filter((i) => {
        if (!q) return true;
        return (
          i.incidentCode.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          i.location.toLowerCase().includes(q)
        );
      });
  }, [incidents, search, statusFilter]);

  const selected = useMemo(
    () => filtered.find((i) => i.id === selectedId) || filtered[0] || null,
    [filtered, selectedId],
  );

  useEffect(() => {
    if (initialSelectedId) setSelectedId(initialSelectedId);
  }, [initialSelectedId]);

  useEffect(() => {
    setNotesDraft(selected?.adminNotes || '');
    setRejectReason('');
    setFeedback('');
  }, [selected?.id, selected?.adminNotes]);

  const handleUpdate = async (updates, msg) => {
    if (!selected) return;
    setBusy(true);
    setFeedback('');
    try {
      await adminUpdateIncident(selected.id, updates);
      setFeedback(msg);
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReassess = async () => {
    if (!selected) return;
    setBusy(true);
    setFeedback('');
    try {
      const res = await adminReassessIncident(selected.id, { force: true });
      setFeedback(
        res.skipped
          ? 'No changes detected; existing AI assessment kept.'
          : `AI Reassessed: ${res.assessment.threatLevel} (${res.assessment.threatScore}/100)`,
      );
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Queue */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-5">
        <div className="flex flex-col gap-3 border-b border-slate-800 pb-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, title, or location..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 py-2 pl-9 pr-3 text-xs text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter incident status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
          >
            <option value="ALL">All Statuses ({incidents.length})</option>
            {[...STATUS_OPTIONS, 'REJECTED'].map((s) => (
              <option key={s} value={s}>
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 space-y-2.5 overflow-y-auto" style={{ maxHeight: 620 }}>
          {filtered.map((inc) => {
            const threat = getEffectiveThreat(inc);
            const active = selected?.id === inc.id;
            return (
              <button
                key={inc.id}
                type="button"
                onClick={() => setSelectedId(inc.id)}
                className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-blue-400 bg-blue-950/50 ring-1 ring-blue-400/50'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-white">
                    {inc.incidentCode} · {inc.category}
                  </span>
                  <ThreatBadge level={threat.level} source={threat.source} />
                </div>
                <p className="mt-1 text-sm font-bold text-white">{inc.title}</p>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{inc.location}</span>
                    <div className="flex items-center gap-1.5">
                      {inc.shortageSummary?.underResourced && (
                        <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                          Under-Resourced
                        </span>
                      )}
                      <span className="font-semibold text-sky-300">{inc.status.replace('_', ' ')}</span>
                    </div>
                  </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Right Full Admin Incident Inspector */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-7">
        {!selected ? (
          <p className="text-sm text-slate-400">Select an incident to inspect and manage.</p>
        ) : (
          <div className="space-y-5">
            <div className="border-b border-slate-800 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm font-extrabold text-blue-300">
                  {selected.incidentCode} · {selected.category}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <ThreatBadge
                    level={getEffectiveThreat(selected).level}
                    source={getEffectiveThreat(selected).source}
                    score={getEffectiveThreat(selected).score}
                  />
                  <span className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
                    {selected.status.replace('_', ' ')}
                  </span>
                </div>
              </div>
              <h2 className="mt-2 text-lg font-extrabold text-white">{selected.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {selected.description || 'No description submitted.'}
              </p>
              <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-amber-400" />
                  {selected.location} ({selected.lat}, {selected.lng})
                </span>
                <span>
                  Injuries: <strong className="text-white">{selected.injuriesCount}</strong> ·
                  Affected: <strong className="text-white">{selected.affectedCount}</strong> ·
                  Trapped: <strong className="text-white">{selected.trappedCount}</strong>
                </span>
              </div>
            </div>

            {selected.shortageSummary?.underResourced && (
              <div className="rounded-xl border border-red-500/50 bg-red-950/35 p-3.5 text-xs text-red-200">
                <p className="font-extrabold uppercase tracking-wide text-red-300">
                  WARNING — INCIDENT UNDER-RESOURCED
                </p>
                <p className="mt-1">
                  Missing:{' '}
                  {selected.shortageSummary.missingCategories
                    .map((m) => `${m.shortageQuantity} ${m.resourceCategory} (Assigned ${m.assignedQuantity}/${m.requiredQuantity})`)
                    .join(', ')}
                </p>
              </div>
            )}

            {selected.photoUrl && (
              <div>
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Citizen Submitted Photograph
                </p>
                <img
                  src={selected.photoUrl}
                  alt={`Evidence for ${selected.incidentCode}`}
                  className="max-h-56 rounded-xl border border-slate-700 object-contain bg-black"
                />
              </div>
            )}

            {/* AI Assessment Box */}
            {selected.latestAssessment && (
              <div className="rounded-xl border border-blue-500/35 bg-blue-950/20 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-blue-300">
                    <Brain className="h-4 w-4" />
                    AI Threat Analysis ({selected.latestAssessment.modelSource})
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleReassess}
                    className="rounded-lg border border-blue-400/50 bg-blue-500/20 px-2.5 py-1 font-semibold text-blue-200 hover:bg-blue-500/30 disabled:opacity-50"
                  >
                    Reassess Threat
                  </button>
                </div>
                <p className="mt-2 text-slate-200">{selected.latestAssessment.reasoning}</p>
                <p className="mt-2 text-[11px] text-slate-400">
                  Risk factors: {selected.latestAssessment.riskFactors.join(' · ')}
                </p>
                {selected.latestAssessment.missingInfo?.length > 0 && (
                  <p className="mt-1 text-[11px] text-amber-300">
                    Missing info: {selected.latestAssessment.missingInfo.join(' · ')}
                  </p>
                )}
              </div>
            )}

            {/* Admin Actions: Status, Verified Severity, Verify/Reject, Dispatch */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Update Incident Status
                </label>
                <select
                  disabled={busy}
                  value={selected.status}
                  onChange={(e) => {
                    const next = e.target.value;
                    const activeAssigned = (selected.assignments || []).filter(
                      (a) => a.assignmentStatus !== 'Released' && a.resourceId,
                    );
                    if (next === 'RESOLVED' && activeAssigned.length > 0) {
                      setReleaseIds(activeAssigned.map((a) => a.resourceId));
                      setResolveReleaseModal(activeAssigned);
                    } else {
                      handleUpdate({ status: next }, `Status updated to ${next}.`);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Admin Verified Severity (Overrides AI Estimate)
                </label>
                <select
                  disabled={busy}
                  value={selected.adminVerifiedSeverity || ''}
                  onChange={(e) =>
                    handleUpdate(
                      { adminVerifiedSeverity: e.target.value || null },
                      'Verified severity updated.',
                    )
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
                >
                  <option value="">Use AI Estimate Only</option>
                  <option value="LOW">LOW (Verified)</option>
                  <option value="MEDIUM">MEDIUM (Verified)</option>
                  <option value="HIGH">HIGH (Verified)</option>
                  <option value="CRITICAL">CRITICAL (Verified)</option>
                </select>
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center gap-2 pt-1">
                {selected.status !== 'VERIFIED' && selected.status !== 'RESOLVED' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleUpdate(
                        {
                          status: 'VERIFIED',
                          adminVerifiedSeverity:
                            selected.adminVerifiedSeverity ||
                            selected.latestAssessment?.threatLevel ||
                            'MEDIUM',
                        },
                        `${selected.incidentCode} verified.`,
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verify Report
                  </button>
                )}

                {['VERIFIED', 'DISPATCHED', 'RESPONDING'].includes(selected.status) && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAssignModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-500"
                    >
                      <Truck className="h-3.5 w-3.5" />
                      Assign Resources
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDispatch(selected.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/15 px-3 py-1.5 text-xs font-bold text-blue-300 hover:bg-blue-500/25"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Dispatch Console
                    </button>
                  </>
                )}

                {selected.status !== 'REJECTED' && selected.status !== 'RESOLVED' && (
                  <div className="flex flex-1 items-center gap-2">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Rejection reason..."
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleUpdate(
                          { status: 'REJECTED', rejectionReason: rejectReason || 'Invalid report' },
                          'Report rejected.',
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/25"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Admin Notes */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                Administrative Notes
              </label>
              <div className="flex gap-2">
                <textarea
                  rows={2}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Add operational notes for command team..."
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    handleUpdate({ adminNotes: notesDraft }, 'Administrative notes saved.')
                  }
                  className="self-end rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:border-blue-500"
                >
                  Save Notes
                </button>
              </div>
              {feedback && <p className="text-xs font-medium text-emerald-300">{feedback}</p>}
            </div>

            {/* Incident History */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Incident History
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs">
                {(selected.updates || []).map((u) => (
                  <li
                    key={u.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
                  >
                    <span>
                      <strong className="text-sky-300">{u.status.replace('_', ' ')}</strong> —{' '}
                      <span className="text-slate-300">{u.note}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
                      {new Date(u.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>

      {assignModalOpen && selected && (
        <AssignResourcesModal
          incident={selected}
          onClose={() => setAssignModalOpen(false)}
          onSuccess={(msg) => setFeedback(msg)}
        />
      )}

      {resolveReleaseModal && selected && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setResolveReleaseModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0b1630] p-6 shadow-2xl text-xs space-y-4"
          >
            <h3 className="text-base font-bold text-white">
              Confirm Resource Release for {selected.incidentCode}
            </h3>
            <p className="text-slate-300">
              Select which deployed resources are ready to return to Available. Unchecked resources will remain in Returning status until confirmed.
            </p>
            <div className="space-y-2">
              {resolveReleaseModal.map((asg) => (
                <label
                  key={asg.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-white"
                >
                  <input
                    type="checkbox"
                    checked={releaseIds.includes(asg.resourceId)}
                    onChange={() =>
                      setReleaseIds((prev) =>
                        prev.includes(asg.resourceId)
                          ? prev.filter((id) => id !== asg.resourceId)
                          : [...prev, asg.resourceId],
                      )
                    }
                  />
                  <span>
                    <strong className="font-mono">{asg.unitCode}</strong> ({asg.assignmentStatus})
                  </span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResolveReleaseModal(null)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleUpdate(
                    { status: 'RESOLVED', releaseResourceIds: releaseIds },
                    `${selected.incidentCode} resolved; selected resources released.`,
                  );
                  setResolveReleaseModal(null);
                }}
                className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-500"
              >
                Confirm Resolution
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
