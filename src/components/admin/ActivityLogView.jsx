import { History } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';

export default function ActivityLogView() {
  const { activityLogs } = useCrisis();

  return (
    <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <History className="h-4 w-4 text-sky-400" />
            Administrative Audit Trail ({activityLogs.length})
          </h2>
          <p className="text-xs text-slate-400">
            Immutable log of incident verifications, dispatches, shelter updates, and emergency broadcasts.
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-2 text-xs">
        {activityLogs.length === 0 ? (
          <p className="text-slate-400">No administrative actions recorded yet.</p>
        ) : (
          activityLogs.map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-blue-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-300">
                    {log.action}
                  </span>
                  <span className="font-semibold text-white">
                    {log.entityType} ({log.entityId})
                  </span>
                  <span className="text-slate-400">by {log.actorEmail}</span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                  {JSON.stringify(log.details)}
                </p>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-slate-400">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
