import React from 'react';
import { Bell, BellOff, LogOut, User } from 'lucide-react';

export function Header({
  user,
  wsStatus,
  wicketAlerts,
  onToggleAlerts,
  onOpenAuth,
  onLogout,
}) {
  const statusDot =
    wsStatus === 'live'
      ? { color: 'bg-[#86efac]', label: 'Live' }
      : wsStatus === 'offline'
      ? { color: 'bg-[#fca5a5]', label: 'Offline' }
      : { color: 'bg-[#fde68a]', label: 'Syncing' };

  return (
    <header className="sticky top-0 z-40 bg-[#007a5e] text-white">
      <div className="mx-auto flex h-13 max-w-[1200px] items-center justify-between gap-3 px-3 sm:px-4">
        {/* Wordmark */}
        <div className="flex items-center gap-3 min-w-0">
          <a
            href="#top"
            className="flex items-baseline gap-1 text-[21px] font-bold tracking-[-0.04em] text-white leading-none"
          >
            krikbuzz
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#fca5a5]" aria-hidden="true" />
          </a>

          <span
            className="hidden items-center gap-1.5 rounded-[3px] bg-black/15 px-2 py-0.5 text-[11px] font-medium text-white/95 sm:inline-flex"
            role="status"
            aria-live="polite"
            title={`Connection status: ${wsStatus}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusDot.color}`} />
            {statusDot.label}
          </span>
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span
            className="inline-flex items-center gap-1 rounded-[3px] bg-black/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide sm:hidden"
            role="status"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusDot.color}`} />
            {statusDot.label}
          </span>

          <button
            type="button"
            onClick={onToggleAlerts}
            aria-pressed={wicketAlerts}
            aria-label={wicketAlerts ? 'Mute wicket notifications' : 'Enable wicket notifications'}
            title={wicketAlerts ? 'Wicket alerts on' : 'Wicket alerts off'}
            className={`flex h-8 items-center gap-1.5 rounded-[4px] px-2 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-white/60 ${
              wicketAlerts
                ? 'bg-white/20 text-white'
                : 'text-white/85 hover:bg-white/10 hover:text-white'
            }`}
          >
            {wicketAlerts ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            <span className="hidden md:inline">{wicketAlerts ? 'Alerts on' : 'Wicket alerts'}</span>
          </button>

          {user ? (
            <div className="flex items-center gap-1 rounded-[4px] bg-black/15 pl-2.5 pr-1 py-0.5">
              <User className="h-3.5 w-3.5 text-white/80" />
              <span className="hidden max-w-[110px] truncate text-xs font-medium sm:inline">
                {user.name}
              </span>
              {user.role === 'admin' && (
                <span className="hidden rounded-[2px] bg-[#f59e0b] px-1 py-px text-[9px] font-bold uppercase text-[#111827] md:inline">
                  Admin
                </span>
              )}
              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign out"
                title="Sign out"
                className="flex h-7 w-7 items-center justify-center rounded-[3px] text-white/80 transition hover:bg-white/15 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/60"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-[4px] bg-white px-3 py-1.5 text-xs font-semibold text-[#005f49] transition hover:bg-[#f0fdf9] focus:outline-none focus:ring-2 focus:ring-white/60"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
