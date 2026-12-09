import { useState } from 'react';
import {
  Activity,
  BriefcaseMedical,
  Building2,
  CheckCircle2,
  Flame,
  HeartPulse,
  Hospital,
  PhoneCall,
  Truck,
  Users,
  Waves,
} from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';

const PUNE_HOSPITALS = [
  { name: 'Sassoon General Hospital', area: 'Station Rd, Pune', phone: '+91 20 2612 8000', trauma: 'Level 1 Trauma & Burn Center' },
  { name: 'Deenanath Mangeshkar Hospital', area: 'Erandwane, Pune', phone: '+91 20 4015 1000', trauma: '24x7 Cardiac & Emergency ICU' },
  { name: 'Ruby Hall Clinic', area: 'Sassoon Rd, Pune', phone: '+91 20 6645 5100', trauma: 'Emergency & Neuro Trauma' },
  { name: 'Jehangir Hospital', area: 'Bund Garden Rd, Pune', phone: '+91 20 6681 9999', trauma: '24x7 Ambulance & Critical Care' },
];

const FIRST_AID_GUIDES = [
  {
    id: 'medical',
    title: 'Cardiac & Bleeding First Aid',
    icon: HeartPulse,
    steps: [
      'Call 108 or 112 immediately and state exact landmark.',
      'For severe bleeding, apply firm direct pressure using a clean cloth.',
      'If unresponsive and not breathing normally, begin hands-only CPR (100–120 compressions/min).',
      'Do not give food or water to an unconscious patient.',
    ],
  },
  {
    id: 'fire',
    title: 'Fire & Smoke Escape',
    icon: Flame,
    steps: [
      'Use stairs only; never take elevators during a fire.',
      'Crawl low beneath smoke where air is cooler.',
      'Check closed doors with the back of your hand before opening.',
      'If clothing catches fire: Stop, Drop, and Roll.',
    ],
  },
  {
    id: 'flood',
    title: 'Flood & Waterlogging Safety',
    icon: Waves,
    steps: [
      'Move to higher floors away from riverbanks and underpasses.',
      'Turn off main electrical breakers if water enters ground level.',
      'Never walk or drive through moving floodwater.',
      'Boil tap water until municipal water safety is confirmed.',
    ],
  },
];

export default function EmergencyResourcesView() {
  const { resources, shelters, volunteers } = useCrisis();
  const [guideTab, setGuideTab] = useState('medical');
  const activeGuide = FIRST_AID_GUIDES.find((g) => g.id === guideTab) || FIRST_AID_GUIDES[0];

  const medicalUnits = resources.filter((r) => r.type === 'Ambulance' || r.type === 'Medical Supply');
  const availableVolunteers = volunteers.filter((v) => v.availability === 'Available');

  return (
    <div className="space-y-6">
      {/* Verified vs Demo Data Notice */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 px-5 py-3.5 text-xs">
        <div>
          <h1 className="text-base font-extrabold text-white">Emergency Assistance &amp; Resources</h1>
          <p className="text-slate-400">
            Live medical units, hospitals, shelters, volunteer support, and rapid first-aid protocols.
          </p>
        </div>
        <span className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
          Entries labeled &ldquo;Demo Data&rdquo; are demonstration records
        </span>
      </div>

      {/* Emergency Helplines */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'National Emergency', num: '112' },
          { label: 'Fire Brigade', num: '101' },
          { label: 'Ambulance / EMS', num: '108' },
          { label: 'NDRF Disaster', num: '1078' },
        ].map((line) => (
          <a
            key={line.num}
            href={`tel:${line.num}`}
            className="flex items-center justify-between rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-4 hover:border-blue-500/60"
          >
            <span className="text-xs font-bold text-white">{line.label}</span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-blue-600/20 px-2.5 py-1 font-mono text-sm font-extrabold text-blue-300">
              <PhoneCall className="h-3.5 w-3.5" />
              {line.num}
            </span>
          </a>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Nearby Hospitals */}
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Hospital className="h-4 w-4 text-emerald-400" />
              Nearby Emergency Hospitals
            </h2>
            <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
              Reference Directory
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            {PUNE_HOSPITALS.map((h) => (
              <div
                key={h.name}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
              >
                <div>
                  <p className="font-bold text-white">{h.name}</p>
                  <p className="text-slate-400">
                    {h.area} · {h.trauma}
                  </p>
                </div>
                <a
                  href={`tel:${h.phone}`}
                  className="shrink-0 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono font-bold text-emerald-300"
                >
                  {h.phone}
                </a>
              </div>
            ))}
          </div>
        </section>

        {/* Medical & Response Units */}
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Truck className="h-4 w-4 text-sky-400" />
              Medical &amp; Emergency Units ({resources.length})
            </h2>
            <span className="text-xs text-slate-400">
              {medicalUnits.filter((u) => u.status === 'Available').length} EMS Ready
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            {resources.map((res) => (
              <div
                key={res.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-white">{res.unitCode}</span>
                    <span className="text-slate-400">{res.type}</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {res.isDemo ? 'Demo Data' : 'Verified Unit'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-400">{res.stationName}</p>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                    res.status === 'Available'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {res.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Shelters Summary + Registered Volunteers + First Aid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
            <Building2 className="h-4 w-4 text-emerald-400" />
            Relief Shelters ({shelters.length})
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {shelters.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{s.name}</span>
                  <span className="text-[10px] text-slate-400">
                    {s.isDemo ? 'Demo Data' : 'Verified'}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-400">
                  {s.availableBeds} beds open · Status: {s.availabilityStatus.toUpperCase()}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
            <Users className="h-4 w-4 text-teal-400" />
            Registered Volunteers ({availableVolunteers.length} Available)
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {volunteers.map((v) => (
              <div key={v.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{v.fullName}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                    {v.isDemo ? 'Demo Data' : 'Verified'}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-400">
                  {v.approxLocation} · Skills: {v.skills.join(', ')}
                </p>
                <p className="mt-0.5 font-semibold text-teal-300">Status: {v.availability}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold text-white">
            <BriefcaseMedical className="h-4 w-4 text-amber-400" />
            First-Aid Assistance
          </h2>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {FIRST_AID_GUIDES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGuideTab(g.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                  guideTab === g.id
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-700 bg-slate-950 text-slate-300'
                }`}
              >
                {g.title.split(' ')[0]}
              </button>
            ))}
          </div>
          <ul className="mt-3 space-y-2 text-xs text-slate-200">
            {activeGuide.steps.map((step) => (
              <li key={step} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>{step}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex items-center gap-1 text-[11px] text-slate-400">
            <Activity className="h-3.5 w-3.5 text-sky-400" />
            Guidance for immediate bystander safety while EMS is en route.
          </p>
        </section>
      </div>
    </div>
  );
}
