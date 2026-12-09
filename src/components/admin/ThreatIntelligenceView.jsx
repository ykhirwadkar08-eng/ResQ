import { useState } from 'react';
import { Brain, RefreshCw } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import ThreatBadge from '../common/ThreatBadge';

export default function ThreatIntelligenceView({ onOpenIncident }) {
  const { incidents, adminReassessIncident } = useCrisis();
  const [selectedId, setSelectedId] = useState(incidents[0]?.id || '');
  const [newDesc, setNewDesc] = useState('');
  const [injuries, setInjuries] = useState('');
  const [trapped, setTrapped] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const target = incidents.find((i) => i.id === selectedId) || incidents[0] || null;

  const handleReassess = async (e) => {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const payload = {};
      if (newDesc.trim()) payload.description = newDesc.trim();
      if (injuries !== '') payload.injuriesCount = Number(injuries);
      if (trapped !== '') payload.trappedCount = Number(trapped);

      const res = await adminReassessIncident(target.id, payload);
      setStatusMsg(
        res.skipped
          ? 'Skipped redundant AI call: no meaningful input changes detected.'
          : `New assessment stored: ${res.assessment.threatLevel} (${res.assessment.threatScore}/100) via ${res.assessment.modelSource}.`,
      );
      setNewDesc('');
      setInjuries('');
      setTrapped('');
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* AI Reassessment Workbench */}
      <section className="rounded-2xl border border-blue-500/35 bg-[#0b1630]/95 p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Brain className="h-5 w-5 text-blue-400" />
            <div>
              <h2 className="text-base font-bold text-white">
                AI Automatic Threat Intelligence (Gemini + Safety Rules)
              </h2>
              <p className="text-xs text-slate-400">
                Explainable threat classification stored in assessment history. AI never auto-dispatches units.
              </p>
            </div>
          </div>
          <select
            aria-label="Select incident for AI reassessment"
            value={target?.id || ''}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-white"
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.incidentCode} — {inc.title}
              </option>
            ))}
          </select>
        </div>

        {target && (
          <form onSubmit={handleReassess} className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-4">
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Updated situation details (optional)"
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white sm:col-span-2"
            />
            <input
              type="number"
              min="0"
              value={injuries}
              onChange={(e) => setInjuries(e.target.value)}
              placeholder={`Injuries (curr: ${target.injuriesCount})`}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                value={trapped}
                onChange={(e) => setTrapped(e.target.value)}
                placeholder={`Trapped (${target.trappedCount})`}
                className="w-24 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 font-bold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                <span>Reassess</span>
              </button>
            </div>
          </form>
        )}

        {statusMsg && <p className="mt-2.5 text-xs font-semibold text-sky-300">{statusMsg}</p>}
      </section>

      {/* All Stored Assessments */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {incidents.map((inc) => {
          const asmt = inc.latestAssessment;
          return (
            <article
              key={inc.id}
              className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-lg text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <button
                  type="button"
                  onClick={() => onOpenIncident(inc.id)}
                  className="font-mono text-sm font-extrabold text-blue-300 hover:underline"
                >
                  {inc.incidentCode} · {inc.category}
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  {asmt && (
                    <ThreatBadge
                      level={asmt.threatLevel}
                      score={asmt.threatScore}
                      source="AI Est."
                    />
                  )}
                  {inc.adminVerifiedSeverity && (
                    <ThreatBadge level={inc.adminVerifiedSeverity} source="Admin Verified" />
                  )}
                </div>
              </div>

              <h3 className="mt-2.5 text-sm font-bold text-white">{inc.title}</h3>
              {asmt ? (
                <div className="mt-2 space-y-2">
                  <p className="text-slate-300">{asmt.reasoning}</p>
                  <p className="text-[11px] text-slate-400">
                    Confidence: <strong className="text-white">{Math.round(asmt.confidence * 100)}%</strong> ·
                    Source: <span className="font-mono">{asmt.modelSource}</span> · Assessments:{' '}
                    {inc.assessmentCount}
                  </p>
                  {asmt.riskFactors.length > 0 && (
                    <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                      <span className="font-bold text-slate-300">Risk Factors:</span>
                      <ul className="mt-1 list-disc pl-4 text-slate-400">
                        {asmt.riskFactors.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {asmt.missingInfo?.length > 0 && (
                    <p className="text-[11px] text-amber-300">
                      Missing info: {asmt.missingInfo.join(', ')}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-slate-400">No assessment recorded.</p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
