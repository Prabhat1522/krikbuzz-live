export function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission() {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function sendWicketNotification(ball) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  try {
    const title = `WICKET • ${ball.battingTeam} ${ball.score?.runs ?? ''}/${ball.score?.wickets ?? ''}`;
    const body = `${ball.dismissedPlayer || ball.batter} (${ball.wicketType || 'out'}) b ${ball.bowler} — ${ball.overDisplay} ov`;
    new Notification(title, {
      body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag: `wicket-${ball.matchId}-${ball.seq}`,
      renotify: true,
    });
  } catch {
    // ignore notification errors on restricted browsers
  }
}

export function formatBallBadge(ball) {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return ball.totalRuns > 1 ? `${ball.totalRuns}wd` : 'wd';
  if (ball.extraType === 'noball') return ball.runs > 0 ? `${ball.totalRuns}nb` : 'nb';
  if (ball.extraType === 'bye') return `${ball.extras}b`;
  if (ball.extraType === 'legbye') return `${ball.extras}lb`;
  if (ball.runs === 0) return '0';
  return String(ball.runs);
}

/**
 * Disciplined broadcast colors:
 *   W = crimson, 6 = teal-green, 4 = royal blue, extras = warm amber tint, dot = muted grey.
 */
export function ballBadgeClass(badge) {
  const b = String(badge).toUpperCase();
  if (b === 'W') {
    return 'bg-[#c81e1e] text-white border-[#a81818]';
  }
  if (b === '6') {
    return 'bg-[#007a5e] text-white border-[#00634c]';
  }
  if (b === '4') {
    return 'bg-[#1d4ed8] text-white border-[#1e40af]';
  }
  if (b.includes('WD') || b.includes('NB')) {
    return 'bg-[#fef3c7] text-[#92400e] border-[#f59e0b]/50';
  }
  if (b.includes('B') || b.includes('LB')) {
    return 'bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]';
  }
  if (b === '0' || b === '•') {
    return 'bg-[#f3f4f6] text-[#6b7280] border-[#d1d5db]';
  }
  return 'bg-[#e5e7eb] text-[#111827] border-[#cbd5e1]';
}
