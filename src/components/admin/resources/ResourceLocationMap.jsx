import { MapContainer, Marker, Popup } from 'react-leaflet';
import { MapPin } from 'lucide-react';
import { createCategoryResourceIcon, PUNE_CENTER } from '../../../utils/mapHelpers';
import DarkTileLayer from '../../DarkTileLayer';

export default function ResourceLocationMap({ resources, isLiteMode, onSelectResource }) {
  return (
    <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <MapPin className="h-4 w-4 text-sky-400" />
            Resource Location Map (Database Coordinates)
          </h2>
          <p className="text-xs text-slate-400">
            Click any marker to inspect details, location, status, and active incident assignment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Deployed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-yellow-500" /> Reserved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Unavailable
          </span>
        </div>
      </div>

      {isLiteMode ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          {resources.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3">
              <p className="font-mono font-bold text-white">{r.resourceCode} · {r.status}</p>
              <p className="text-slate-300">{r.location} ({r.lat}, {r.lng})</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="h-[360px] w-full overflow-hidden rounded-xl border border-slate-700/60">
          <MapContainer center={PUNE_CENTER} zoom={12} scrollWheelZoom className="h-full w-full">
            <DarkTileLayer />
            {resources.map((res) => (
              <Marker
                key={res.id}
                position={[res.lat, res.lng]}
                icon={createCategoryResourceIcon(res.resourceCode, res.category, res.status)}
              >
                <Popup>
                  <div className="min-w-[195px] space-y-1 text-xs">
                    <p className="font-mono font-extrabold text-slate-900">
                      {res.resourceCode} · {res.status}
                    </p>
                    <p className="font-bold text-slate-800">{res.name}</p>
                    <p className="text-slate-600">{res.category} ({res.type})</p>
                    <p className="text-slate-700">Location: {res.location}</p>
                    {res.assignedIncidentCode && (
                      <p className="font-semibold text-red-600">
                        Assigned: {res.assignedIncidentCode}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectResource?.(res)}
                      className="mt-1 w-full rounded bg-blue-600 px-2 py-1 font-bold text-white hover:bg-blue-500"
                    >
                      Inspect Resource
                    </button>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      )}
    </section>
  );
}
