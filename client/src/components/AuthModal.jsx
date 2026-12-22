import React, { useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';

export function AuthModal({ open, onClose }) {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await signup(name, email, password);
      }
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="animate-pop-in relative w-full max-w-sm rounded-[6px] border border-[#d9dfe6] bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3.5 top-3.5 rounded-[4px] p-1 text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 id="auth-modal-title" className="text-lg font-bold text-[#111827]">
          {mode === 'login' ? 'Sign in to Krikbuzz' : 'Create account'}
        </h2>
        <p className="mt-1 text-xs text-[#52606d]">
          {mode === 'login'
            ? 'Join fan chat and submit over predictions.'
            : 'Sign up with email to play along live.'}
        </p>

        <div className="mt-4 flex border-b border-[#e5e9ee] text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex-1 border-b-2 pb-2 transition ${
              mode === 'login'
                ? 'border-[#007a5e] text-[#007a5e]'
                : 'border-transparent text-[#6b7280] hover:text-[#111827]'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError('');
            }}
            className={`flex-1 border-b-2 pb-2 transition ${
              mode === 'signup'
                ? 'border-[#007a5e] text-[#007a5e]'
                : 'border-transparent text-[#6b7280] hover:text-[#111827]'
            }`}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#374151]" htmlFor="auth-name">
                Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-[4px] border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#007a5e] focus:outline-none focus:ring-1 focus:ring-[#007a5e]"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[#374151]" htmlFor="auth-email">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-[4px] border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#007a5e] focus:outline-none focus:ring-1 focus:ring-[#007a5e]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#374151]" htmlFor="auth-password">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'signup' ? 6 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full rounded-[4px] border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#007a5e] focus:outline-none focus:ring-1 focus:ring-[#007a5e]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-1.5 rounded-[4px] border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-xs text-[#991b1b]"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-[4px] bg-[#007a5e] py-2.5 text-sm font-semibold text-white transition hover:bg-[#00634c] disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#007a5e]/40"
          >
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
}
