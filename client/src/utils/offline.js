const SNAPSHOT_PREFIX = 'krikbuzz_offline_match_';

export function saveMatchSnapshot(matchId, data) {
  try {
    localStorage.setItem(
      `${SNAPSHOT_PREFIX}${matchId}`,
      JSON.stringify({
        savedAt: new Date().toISOString(),
        ...data,
      })
    );
  } catch {
    // ignore quota errors
  }
}

export function loadMatchSnapshot(matchId) {
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_PREFIX}${matchId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
