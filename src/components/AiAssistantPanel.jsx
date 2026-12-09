import { useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Navigation,
  Send,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useCrisis } from '../context/CrisisContext';
import { haversineDistanceKm } from '../utils/mapHelpers';

const UNIT_MATCH = {
  Fire: 'Fire Truck',
  Medical: 'Ambulance',
  Accident: 'Ambulance',
  Flood: 'Rescue Squad',
};

const QUICK_PROMPTS = [
  'Summarize active critical incidents',
  'Which unassigned incident needs dispatch first?',
  'Show shelters with the most open beds',
  'Assess current fleet readiness',
];

/** RESQ-AI Tactical Copilot driven by live CrisisContext state. */
export default function AiAssistantPanel({ onNavigate }) {
  const {
    incidents,
    resources,
    shelters,
    assignResourceToIncident,
  } = useCrisis();

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'init-1',
      role: 'assistant',
      text: 'RESQ-AI Command Copilot online. I am monitoring live Pune incidents, fleet positions, and shelter capacity. Ask a question or apply a tactical dispatch recommendation below.',
    },
  ]);

  const recommendations = useMemo(() => {
    const activeUnassigned = incidents.filter(
      (inc) => inc.status !== 'Resolved' && inc.assignedUnitIds.length === 0,
    );
    const available = resources.filter((r) => r.status === 'Available');

    return activeUnassigned.map((inc) => {
      const preferred = UNIT_MATCH[inc.type] || 'Ambulance';
      const sorted = available
        .map((u) => ({
          unit: u,
          distKm: haversineDistanceKm(inc.lat, inc.lng, u.lat, u.lng),
          typeMatch: u.type === preferred,
        }))
        .sort((a, b) => {
          if (a.typeMatch !== b.typeMatch) return a.typeMatch ? -1 : 1;
          return a.distKm - b.distKm;
        });

      return {
        incident: inc,
        best: sorted[0] || null,
      };
    });
  }, [incidents, resources]);

  const buildReply = (question) => {
    const q = question.toLowerCase();
    const active = incidents.filter((i) => i.status !== 'Resolved');
    const critical = active.filter((i) => i.priority === 'Critical');
    const availUnits = resources.filter((r) => r.status === 'Available');

    if (q.includes('shelter') || q.includes('bed')) {
      const top = [...shelters]
        .map((s) => ({
          ...s,
          free: Math.max(0, s.totalCapacity - s.currentOccupancy),
        }))
        .sort((a, b) => b.free - a.free)
        .slice(0, 3);
      return `Top shelters with open capacity: ${top
        .map((s) => `${s.name} (${s.free} beds free)`)
        .join('; ')}.`;
    }

    if (q.includes('fleet') || q.includes('unit') || q.includes('team')) {
      return `Fleet status: ${availUnits.length}/${resources.length} units available (${resources.length - availUnits.length} currently deployed). Available units: ${
        availUnits.map((u) => `${u.unitCode} (${u.type})`).join(', ') || 'None'
      }.`;
    }

    if (q.includes('unassigned') || q.includes('dispatch')) {
      if (recommendations.length === 0) {
        return 'All active incidents currently have response units assigned.';
      }
      return recommendations
        .map((rec) =>
          rec.best
            ? `${rec.incident.id} (${rec.incident.location}) → Recommend ${rec.best.unit.unitCode} (${rec.best.distKm.toFixed(1)} km away).`
            : `${rec.incident.id} (${rec.incident.location}) → No available units on standby.`,
        )
        .join(' ');
    }

    return `Live situation: ${active.length} active incident(s) (${critical.length} Critical), ${availUnits.length}/${resources.length} response units available, and ${shelters.reduce((s, sh) => s + Math.max(0, sh.totalCapacity - sh.currentOccupancy), 0)} open shelter beds across ${shelters.length} Pune hubs.`;
  };

  const handleSend = (textToSend) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed) return;
    const reply = buildReply(trimmed);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
      { id: `a-${Date.now() + 1}`, role: 'assistant', text: reply },
    ]);
    if (textToSend === undefined) {
      setInput('');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: AI Chat Console */}
      <section className="flex flex-col rounded-2xl border border-slate-700/45 bg-[#0b1630]/90 p-5 shadow-xl shadow-black/30 lg:col-span-7">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-400/40 bg-blue-500/20 text-blue-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">RESQ-AI Tactical Copilot</h2>
              <p className="text-xs text-slate-400">
                Real-time dispatch intelligence grounded in live Pune telemetry
              </p>
            </div>
          </div>
          <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            Live Sync
          </span>
        </div>

        <div className="my-4 flex-1 space-y-3 overflow-y-auto pr-1" style={{ maxHeight: 360 }}>
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-blue-500/30 bg-blue-600/20 text-blue-300">
                  <Bot className="h-4 w-4" />
                </span>
              )}
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed sm:text-sm ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-700/60 bg-slate-900/80 text-slate-200'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}
        </div>

        {/* Quick Prompts */}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => handleSend(prompt)}
              className="rounded-full border border-slate-700 bg-slate-900/75 px-3 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-blue-500/50 hover:text-white"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask RESQ-AI about incidents, nearest teams, or shelters..."
            className="flex-1 rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-blue-500"
          >
            <Send className="h-4 w-4" />
            <span>Ask</span>
          </button>
        </form>
      </section>

      {/* Right: Automated Dispatch Recommendations */}
      <section className="rounded-2xl border border-slate-700/45 bg-[#0b1630]/90 p-5 shadow-xl shadow-black/30 lg:col-span-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-bold text-white">AI Dispatch Suggestions</h2>
            <p className="text-xs text-slate-400">
              Proximity-ranked matches for unassigned active incidents
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('teams')}
            className="text-xs font-semibold text-blue-400 hover:text-blue-300"
          >
            Open Teams →
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {recommendations.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-5 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-400" />
              <p className="mt-2 text-sm font-bold text-white">All Active Incidents Covered</p>
              <p className="mt-1 text-xs text-slate-400">
                Every active incident has at least one response team assigned.
              </p>
            </div>
          ) : (
            recommendations.map(({ incident, best }) => (
              <div
                key={incident.id}
                className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-amber-300">
                    {incident.id} · {incident.priority} {incident.type}
                  </span>
                  <span className="text-[11px] text-slate-400">{incident.location}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-white">{incident.title}</p>

                {best ? (
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800 pt-3">
                    <div className="text-xs">
                      <p className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                        <Truck className="h-3.5 w-3.5" />
                        {best.unit.unitCode} ({best.unit.type})
                      </p>
                      <p className="inline-flex items-center gap-1 pl-2 font-mono text-[11px] text-slate-400">
                        <Navigation className="h-3 w-3" />
                        {best.distKm.toFixed(1)} km
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => assignResourceToIncident(best.unit.id, incident.id)}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-blue-500"
                    >
                      Dispatch Now
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-red-400">
                    No available units currently on standby.
                  </p>
                )}
              </div>
            ))
          )}
        </div>

        <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs text-slate-400">
          <p className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Cross-Tab Sync Enabled
          </p>
          <p className="mt-1">
            Dispatches triggered here update the Live Incident Map, Response Teams, and Citizen Tracker immediately.
          </p>
        </div>
      </section>
    </div>
  );
}
