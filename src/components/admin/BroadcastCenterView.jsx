import { useState } from 'react';
import { Radio, Send } from 'lucide-react';
import { useCrisis } from '../../context/CrisisContext';
import ThreatBadge from '../common/ThreatBadge';

const AREAS = [
  { label: 'All Pune Metro', lat: 18.5204, lng: 73.8567 },
  { label: 'Kothrud, Pune', lat: 18.5074, lng: 73.8077 },
  { label: 'Hinjewadi IT Park, Pune', lat: 18.5913, lng: 73.7389 },
  { label: 'Koregaon Park, Pune', lat: 18.5362, lng: 73.894 },
  { label: 'Hadapsar, Pune', lat: 18.5089, lng: 73.9259 },
  { label: 'Swargate, Pune', lat: 18.5018, lng: 73.8636 },
];

export default function BroadcastCenterView() {
  const { alerts, adminSendBroadcast } = useCrisis();
  const [areaIdx, setAreaIdx] = useState(0);
  const [severity, setSeverity] = useState('HIGH');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [radiusKm, setRadiusKm] = useState('5');
  const [sendSms, setSendSms] = useState(false);
  const [smsRecipients, setSmsRecipients] = useState('');
  const [sending, setSending] = useState(false);
  const [resultMsg, setResultMsg] = useState('');

  const selectedArea = AREAS[areaIdx] || AREAS[0];

  const handleSend = async (e) => {
    e.preventDefault();
    setSending(true);
    setResultMsg('');
    try {
      const res = await adminSendBroadcast({
        title,
        message,
        severity,
        targetArea: selectedArea.label,
        centerLat: selectedArea.lat,
        centerLng: selectedArea.lng,
        radiusKm: Number(radiusKm),
        sendSms,
        smsRecipients: smsRecipients.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setTitle('');
      setMessage('');
      setResultMsg(
        `Broadcast published (in-app: ${res.deliveryStatus.in_app}${
          res.deliveryStatus.sms ? `, SMS: ${res.deliveryStatus.sms}` : ''
        }).`,
      );
    } catch (err) {
      setResultMsg(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Compose Broadcast */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-6">
        <h2 className="flex items-center gap-2 border-b border-slate-800 pb-3 text-base font-bold text-white">
          <Radio className="h-4 w-4 text-red-400" />
          Create Emergency Broadcast
        </h2>

        <form onSubmit={handleSend} className="mt-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-300">Target Area</label>
              <select
                value={areaIdx}
                onChange={(e) => setAreaIdx(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                {AREAS.map((a, idx) => (
                  <option key={a.label} value={idx}>{a.label}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">Severity</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">Radius (km)</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-300">Alert Headline *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Evacuation Advisory — Riverside Low-Lying Sectors"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-300">Message *</label>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Clear public safety instruction and nearest safe route..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2">
            <label className="flex items-center gap-2 font-semibold text-slate-200">
              <input
                type="checkbox"
                checked={sendSms}
                onChange={(e) => setSendSms(e.target.checked)}
              />
              <span>Also send via configured SMS provider (Twilio)</span>
            </label>
            {sendSms && (
              <input
                type="text"
                value={smsRecipients}
                onChange={(e) => setSmsRecipients(e.target.value)}
                placeholder="Comma-separated E.164 phone numbers (e.g., +919822011223)"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-white"
              />
            )}
          </div>

          {/* Live Preview */}
          {(title || message) && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-950/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase text-amber-300">Alert Preview</span>
                <ThreatBadge level={severity} />
              </div>
              <p className="mt-1 font-bold text-white">{title || 'Headline'}</p>
              <p className="mt-0.5 text-slate-300">{message || 'Message body'}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                Area: {selectedArea.label} ({radiusKm} km radius)
              </p>
            </div>
          )}

          {resultMsg && <p className="font-semibold text-emerald-300">{resultMsg}</p>}

          <button
            type="submit"
            disabled={sending}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 font-bold text-white hover:bg-red-500 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span>{sending ? 'Publishing Broadcast...' : 'Publish Emergency Broadcast'}</span>
          </button>
        </form>
      </section>

      {/* Delivery Log */}
      <section className="rounded-2xl border border-slate-700/50 bg-[#0b1630]/90 p-5 shadow-xl lg:col-span-6">
        <h2 className="border-b border-slate-800 pb-3 text-base font-bold text-white">
          Broadcast Delivery Status ({alerts.length})
        </h2>
        <div className="mt-4 space-y-3 overflow-y-auto" style={{ maxHeight: 520 }}>
          {alerts.map((a) => (
            <div
              key={a.id}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">{a.title}</span>
                <ThreatBadge level={a.severity} />
              </div>
              <p className="mt-1 text-slate-300">{a.message}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>
                  {a.targetArea} · In-App:{' '}
                  <strong className="text-emerald-300">{a.deliveryStatus?.in_app || 'delivered'}</strong>
                  {a.deliveryStatus?.sms && (
                    <>
                      {' '}
                      · SMS: <strong className="text-amber-300">{a.deliveryStatus.sms}</strong>
                    </>
                  )}
                </span>
                <span>{new Date(a.createdAt).toLocaleString()}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
