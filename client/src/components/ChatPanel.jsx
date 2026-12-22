import React, { useState, useRef, useEffect } from 'react';
import { Send, AlertCircle } from 'lucide-react';
import { api } from '../api.js';

export function ChatPanel({ matchId, messages, user, onRequireAuth }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth?.();
      return;
    }
    const clean = text.trim();
    if (!clean) return;

    setSending(true);
    setError(null);
    try {
      await api.sendChat(matchId, clean);
      setText('');
    } catch (err) {
      // Friendly fan-facing copy (server still returns exact HTTP 422 / 429)
      let msg = err.message;
      if (err.status === 422) {
        msg = "Message wasn't posted — please keep fan chat respectful.";
      } else if (err.status === 429) {
        msg = "You're sending too fast. Try again in a few seconds.";
      }
      setError({ message: msg, status: err.status });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[400px] flex-col">
      {/* Message feed */}
      <div
        className="flex-1 space-y-2.5 overflow-y-auto rounded-[4px] border border-[#e5e9ee] bg-[#fafbfc] p-3"
        aria-live="polite"
        aria-label="Live fan chat"
      >
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-[#6b7280]">
            No messages yet. Say something about the match.
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="animate-slide-in text-[12.5px] leading-snug">
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`font-semibold ${
                    m.userRole === 'admin' ? 'text-[#b45309]' : 'text-[#005f49]'
                  }`}
                >
                  {m.userName}
                </span>
                {m.userRole === 'admin' && (
                  <span className="rounded-[2px] bg-[#fef3c7] px-1 text-[9px] font-bold uppercase text-[#92400e]">
                    Mod
                  </span>
                )}
                <span className="font-mono text-[10px] text-[#9ca3af]">
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p className="mt-0.5 break-words text-[#1f2937]">{m.text}</p>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div
          role="alert"
          className={`mt-2 flex items-start gap-1.5 rounded-[4px] border px-2.5 py-1.5 text-xs ${
            error.status === 422
              ? 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'
              : 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]'
          }`}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error.message}</span>
        </div>
      )}

      <form onSubmit={handleSend} className="mt-2 flex gap-1.5">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={400}
          placeholder={user ? 'Write a message…' : 'Sign in to chat'}
          aria-label="Chat message"
          className="flex-1 rounded-[4px] border border-[#cbd5e1] bg-white px-2.5 py-2 text-xs text-[#111827] placeholder:text-[#9ca3af] focus:border-[#007a5e] focus:outline-none focus:ring-1 focus:ring-[#007a5e]"
        />
        <button
          type="submit"
          disabled={sending}
          aria-label="Send message"
          className="flex items-center justify-center rounded-[4px] bg-[#007a5e] px-3 text-white transition hover:bg-[#00634c] disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#007a5e]/40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
