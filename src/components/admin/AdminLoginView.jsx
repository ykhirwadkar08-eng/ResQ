import { useState } from 'react';
import { ArrowLeft, Lock, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function AdminLoginView({ onBackToCitizen }) {
  const { login, user, isAuthenticated, isAdmin, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ email, password, expectedRole: 'admin' });
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_#122554_0%,_#060d1f_60%,_#040814_100%)] p-4 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-700/60 bg-[#0b1630]/95 p-7 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-blue-400/40 bg-blue-600/20 text-blue-300">
            <ShieldAlert className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-lg font-extrabold text-white">RESQ Command Centre</h1>
            <p className="text-xs text-slate-400">Authorized Administrator &amp; Dispatcher Access</p>
          </div>
        </div>

        {isAuthenticated && !isAdmin && (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200">
            Signed in as <span className="font-bold">{user.email}</span> ({user.role}). Command Centre requires an administrator account.{' '}
            <button type="button" onClick={logout} className="font-bold underline">
              Sign out
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="admin-email" className="mb-1 block text-xs font-semibold text-slate-300">
              Official Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@resq.gov.in"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-pass" className="mb-1 block text-xs font-semibold text-slate-300">
              Password
            </label>
            <input
              id="admin-pass"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-400">
            <p className="font-semibold text-slate-300">Demo EOC Admin Credentials</p>
            <p className="mt-0.5 font-mono">admin@resq.gov.in / Admin@ResQ2026</p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            <span>{submitting ? 'Verifying Credentials...' : 'Sign In to Command Centre'}</span>
          </button>
        </form>

        <button
          type="button"
          onClick={onBackToCitizen}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/70 py-2 text-xs font-semibold text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Return to Citizen Portal</span>
        </button>
      </div>
    </div>
  );
}
