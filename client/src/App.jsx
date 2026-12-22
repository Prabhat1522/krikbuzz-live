import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity,
  BarChart3,
  MessageSquare,
  Search,
  Target,
  Trophy,
  WifiOff,
  AlertCircle,
} from 'lucide-react';
import { api } from './api.js';
import { useAuth } from './hooks/useAuth.jsx';
import { useMatchSocket } from './hooks/useMatchSocket.js';
import { loadMatchSnapshot, saveMatchSnapshot } from './utils/offline.js';
import {
  requestNotificationPermission,
  sendWicketNotification,
} from './utils/notifications.js';
import { Header } from './components/Header.jsx';
import { MatchSelector } from './components/MatchSelector.jsx';
import { Scoreboard } from './components/Scoreboard.jsx';
import { BallFeed } from './components/BallFeed.jsx';
import { ScorecardPanel } from './components/ScorecardPanel.jsx';
import { PredictionsPanel } from './components/PredictionsPanel.jsx';
import { Leaderboard } from './components/Leaderboard.jsx';
import { ChatPanel } from './components/ChatPanel.jsx';
import { AskPanel } from './components/AskPanel.jsx';
import { AdminControls } from './components/AdminControls.jsx';
import { AuthModal } from './components/AuthModal.jsx';

export default function App() {
  const { user, logout } = useAuth();

  const [matches, setMatches] = useState([]);
  const [selectedMatchId, setSelectedMatchId] = useState('demo');
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [myPredictions, setMyPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [offlineBanner, setOfflineBanner] = useState(false);

  const [authOpen, setAuthOpen] = useState(false);
  const [wicketAlerts, setWicketAlerts] = useState(false);
  const [highlight, setHighlight] = useState(null);
  const [toast, setToast] = useState(null);

  const [mobileTab, setMobileTab] = useState('feed');
  const [leftTab, setLeftTab] = useState('feed');
  const [rightTab, setRightTab] = useState('chat');

  const initialSeqRef = useRef(0);

  const showToast = useCallback((text, tone = 'info') => {
    setToast({ text, tone, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3900 ? null : prev));
    }, 4000);
  }, []);

  const refreshMatchView = useCallback(async (id) => {
    try {
      const [mRes, allRes] = await Promise.all([api.getMatch(id), api.getMatches()]);
      setMatch(mRes.match);
      setMatches(allRes.matches);
      saveMatchSnapshot(id, { match: mRes.match });
    } catch {
      // keep live WS view intact
    }
  }, []);

  const refreshMyPredictions = useCallback(
    async (id) => {
      if (!user) {
        setMyPredictions([]);
        return;
      }
      try {
        const res = await api.getMyPredictions(id);
        setMyPredictions(res.predictions || []);
      } catch {
        // ignore
      }
    },
    [user]
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');

    async function hydrate() {
      try {
        const [matchesRes, matchRes, ballsRes, chatRes, lbRes] = await Promise.all([
          api.getMatches(),
          api.getMatch(selectedMatchId),
          api.getBalls(selectedMatchId, 0),
          api.getChat(selectedMatchId),
          api.getLeaderboard(selectedMatchId),
        ]);
        if (cancelled) return;

        setMatches(matchesRes.matches || []);
        setMatch(matchRes.match);

        const ordered = (ballsRes.balls || []).sort((a, b) => b.seq - a.seq);
        setBalls(ordered.slice(0, 60));
        initialSeqRef.current = ballsRes.lastSeq || matchRes.match?.lastSeq || 0;

        setChatMessages(chatRes.messages || []);
        setLeaderboard(lbRes.leaderboard || []);
        setOfflineBanner(false);

        saveMatchSnapshot(selectedMatchId, {
          match: matchRes.match,
          balls: ordered.slice(0, 30),
        });
      } catch (err) {
        if (cancelled) return;
        const cached = loadMatchSnapshot(selectedMatchId);
        if (cached?.match) {
          setMatch(cached.match);
          setBalls(cached.balls || []);
          setOfflineBanner(true);
        } else {
          setLoadError(err.message || 'Unable to load match.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [selectedMatchId]);

  useEffect(() => {
    refreshMyPredictions(selectedMatchId);
  }, [selectedMatchId, user, refreshMyPredictions]);

  const { status: wsStatus, replayedInfo } = useMatchSocket(
    selectedMatchId,
    match?.lastSeq ?? initialSeqRef.current,
    {
      onBall: (ball) => {
        setBalls((prev) => {
          if (prev.some((b) => b.seq === ball.seq)) return prev;
          return [ball, ...prev].sort((a, b) => b.seq - a.seq).slice(0, 80);
        });

        setMatch((prev) => {
          if (!prev) return prev;
          const patched = {
            ...prev,
            lastSeq: Math.max(prev.lastSeq || 0, ball.seq),
            score: { ...prev.score, ...ball.score },
          };
          saveMatchSnapshot(selectedMatchId, { match: patched });
          return patched;
        });

        if (ball.isWicket) {
          setHighlight({ label: 'WICKET!', key: ball.seq });
          if (wicketAlerts) sendWicketNotification(ball);
          showToast(`OUT: ${ball.dismissedPlayer || ball.batter} (${ball.overDisplay})`, 'wicket');
          setTimeout(() => setHighlight(null), 2600);
        } else if (ball.runs === 6 && !ball.extraType) {
          setHighlight({ label: 'SIX!', key: ball.seq });
          setTimeout(() => setHighlight(null), 2200);
        } else if (ball.runs === 4 && !ball.extraType) {
          setHighlight({ label: 'FOUR!', key: ball.seq });
          setTimeout(() => setHighlight(null), 1800);
        }

        refreshMatchView(selectedMatchId);
      },
      onCommentary: ({ seq, commentary, source }) => {
        setBalls((prev) =>
          prev.map((b) =>
            b.seq === seq
              ? { ...b, commentary, commentarySource: source, commentaryStatus: 'ready' }
              : b
          )
        );
      },
      onChat: (message) => {
        if (!message) return;
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, message].slice(-80);
        });
      },
      onPredictionScored: (evt) => {
        if (Array.isArray(evt.leaderboard)) setLeaderboard(evt.leaderboard);
        refreshMyPredictions(selectedMatchId);
        showToast(`Over ${evt.over}: ${evt.actualRuns} runs (${evt.actualBucket})`, 'info');
      },
      onInningsSummary: (summary) => {
        setMatch((prev) => {
          if (!prev) return prev;
          const existing = prev.inningsSummaries || [];
          const filtered = existing.filter(
            (s) => !(s.cycle === summary.cycle && s.innings === summary.innings)
          );
          return { ...prev, inningsSummaries: [...filtered, summary] };
        });
        showToast(`Innings ${summary.innings} summary posted`, 'info');
      },
      onInningsStart: () => {
        refreshMatchView(selectedMatchId);
        showToast('Second innings started', 'info');
      },
      onMatchReset: () => {
        refreshMatchView(selectedMatchId);
        refreshMyPredictions(selectedMatchId);
        showToast('New match started', 'info');
      },
    }
  );

  const handleToggleAlerts = async () => {
    if (wicketAlerts) {
      setWicketAlerts(false);
      showToast('Wicket alerts off', 'info');
      return;
    }
    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      setWicketAlerts(true);
      showToast('Wicket alerts enabled', 'ok');
    } else if (perm === 'unsupported') {
      setWicketAlerts(true);
      showToast('In-app wicket alerts enabled', 'info');
    } else {
      showToast('Browser blocked notifications', 'info');
    }
  };

  return (
    <div id="top" className="min-h-screen bg-[#eceff2] text-[#111827] pb-16 lg:pb-8">
      <Header
        user={user}
        wsStatus={wsStatus}
        wicketAlerts={wicketAlerts}
        onToggleAlerts={handleToggleAlerts}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={() => {
          logout();
          setMyPredictions([]);
          showToast('Signed out', 'info');
        }}
      />

      <MatchSelector
        matches={matches}
        selectedId={selectedMatchId}
        onSelect={(id) => {
          setSelectedMatchId(id);
          setMobileTab('feed');
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`animate-slide-in fixed bottom-18 left-1/2 z-50 -translate-x-1/2 rounded-[4px] px-3.5 py-2 text-xs font-semibold text-white shadow-lg lg:bottom-5 ${
            toast.tone === 'wicket'
              ? 'bg-[#c81e1e]'
              : toast.tone === 'ok'
              ? 'bg-[#007a5e]'
              : 'bg-[#1f2937]'
          }`}
        >
          {toast.text}
        </div>
      )}

      <main className="mx-auto max-w-[1200px] space-y-3 px-2.5 pt-3 sm:px-4">
        {(offlineBanner || wsStatus === 'offline') && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-[4px] border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2 text-xs font-medium text-[#92400e]"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            Offline — showing the last saved scorecard. Live updates resume when you reconnect.
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            <div className="h-48 animate-pulse rounded-[6px] border border-[#d9dfe6] bg-white" />
            <div className="grid gap-3 lg:grid-cols-12">
              <div className="h-80 animate-pulse rounded-[6px] border border-[#d9dfe6] bg-white lg:col-span-8" />
              <div className="h-80 animate-pulse rounded-[6px] border border-[#d9dfe6] bg-white lg:col-span-4" />
            </div>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-[6px] border border-[#fecaca] bg-white p-8 text-center"
          >
            <AlertCircle className="mx-auto h-7 w-7 text-[#c81e1e]" />
            <p className="mt-2 text-sm font-semibold text-[#111827]">{loadError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-3 rounded-[4px] bg-[#007a5e] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#00634c]"
            >
              Reload
            </button>
          </div>
        ) : (
          <>
            <Scoreboard match={match} lastEventHighlight={highlight} />

            {user?.role === 'admin' && (
              <AdminControls
                match={match}
                onRefresh={() => refreshMatchView(selectedMatchId)}
              />
            )}

            {/* Desktop 8/4 Broadcast Split */}
            <div className="hidden gap-3 lg:grid lg:grid-cols-12 lg:items-start">
              <div className="space-y-2.5 lg:col-span-8">
                <div
                  className="flex rounded-[6px] border border-[#d9dfe6] bg-white px-2"
                  role="tablist"
                >
                  {[
                    { id: 'feed', label: 'Commentary', icon: Activity },
                    { id: 'card', label: 'Scorecard', icon: BarChart3 },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = leftTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setLeftTab(tab.id)}
                        className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                          active
                            ? 'border-[#007a5e] text-[#007a5e]'
                            : 'border-transparent text-[#52606d] hover:text-[#111827]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div>
                  {leftTab === 'feed' ? (
                    <BallFeed balls={balls} replayedInfo={replayedInfo} match={match} />
                  ) : (
                    <ScorecardPanel match={match} />
                  )}
                </div>
              </div>

              <aside className="sticky top-[68px] overflow-hidden rounded-[6px] border border-[#d9dfe6] bg-white lg:col-span-4">
                <div
                  className="grid grid-cols-4 border-b border-[#e5e9ee] bg-[#f8f9fb]"
                  role="tablist"
                >
                  {[
                    { id: 'chat', label: 'Chat' },
                    { id: 'predict', label: 'Predict' },
                    { id: 'ranks', label: 'Ranks' },
                    { id: 'ask', label: 'Stats' },
                  ].map((tab) => {
                    const active = rightTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setRightTab(tab.id)}
                        className={`border-b-2 py-2.5 text-xs font-semibold transition ${
                          active
                            ? 'border-[#007a5e] bg-white text-[#007a5e]'
                            : 'border-transparent text-[#52606d] hover:text-[#111827]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="p-3">
                  {rightTab === 'chat' && (
                    <ChatPanel
                      matchId={selectedMatchId}
                      messages={chatMessages}
                      user={user}
                      onRequireAuth={() => setAuthOpen(true)}
                    />
                  )}
                  {rightTab === 'predict' && (
                    <PredictionsPanel
                      match={match}
                      user={user}
                      myPredictions={myPredictions}
                      onPredictionCreated={(pred) =>
                        setMyPredictions((prev) => [pred, ...prev])
                      }
                      onRequireAuth={() => setAuthOpen(true)}
                    />
                  )}
                  {rightTab === 'ranks' && (
                    <Leaderboard entries={leaderboard} currentUserId={user?.id} />
                  )}
                  {rightTab === 'ask' && <AskPanel matchId={selectedMatchId} />}
                </div>
              </aside>
            </div>

            {/* Mobile Active Tab */}
            <div className="lg:hidden">
              {mobileTab === 'feed' && (
                <BallFeed balls={balls} replayedInfo={replayedInfo} match={match} />
              )}
              {mobileTab === 'card' && <ScorecardPanel match={match} />}
              {mobileTab === 'predict' && (
                <div className="rounded-[6px] border border-[#d9dfe6] bg-white p-3">
                  <PredictionsPanel
                    match={match}
                    user={user}
                    myPredictions={myPredictions}
                    onPredictionCreated={(pred) =>
                      setMyPredictions((prev) => [pred, ...prev])
                    }
                    onRequireAuth={() => setAuthOpen(true)}
                  />
                </div>
              )}
              {mobileTab === 'chat' && (
                <div className="rounded-[6px] border border-[#d9dfe6] bg-white p-3">
                  <ChatPanel
                    matchId={selectedMatchId}
                    messages={chatMessages}
                    user={user}
                    onRequireAuth={() => setAuthOpen(true)}
                  />
                </div>
              )}
              {mobileTab === 'ranks' && (
                <Leaderboard entries={leaderboard} currentUserId={user?.id} />
              )}
              {mobileTab === 'ask' && (
                <div className="rounded-[6px] border border-[#d9dfe6] bg-white p-3">
                  <AskPanel matchId={selectedMatchId} />
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {/* Mobile bottom bar */}
      <nav
        aria-label="Match sections"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-[#d9dfe6] bg-white lg:hidden"
      >
        <div className="grid grid-cols-6">
          {[
            { id: 'feed', label: 'Live', icon: Activity },
            { id: 'card', label: 'Card', icon: BarChart3 },
            { id: 'predict', label: 'Pick', icon: Target },
            { id: 'chat', label: 'Chat', icon: MessageSquare },
            { id: 'ranks', label: 'Ranks', icon: Trophy },
            { id: 'ask', label: 'Stats', icon: Search },
          ].map((item) => {
            const Icon = item.icon;
            const active = mobileTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMobileTab(item.id)}
                className={`flex flex-col items-center justify-center border-t-2 py-2 text-[10px] font-semibold transition ${
                  active
                    ? 'border-[#007a5e] text-[#007a5e]'
                    : 'border-transparent text-[#6b7280]'
                }`}
              >
                <Icon className="mb-0.5 h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}
