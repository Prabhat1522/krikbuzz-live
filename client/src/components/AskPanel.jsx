import React, { useState, useRef } from 'react';
import { Mic, MicOff, Send } from 'lucide-react';
import { api } from '../api.js';

const SUGGESTED = [
  'Top scorer?',
  'Most wickets?',
  'Highest over?',
  'Current run rate?',
  'How many sixes?',
];

export function AskPanel({ matchId }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [history, setHistory] = useState([]);
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef(null);

  const ask = async (q) => {
    const clean = String(q || '').trim();
    if (!clean || loading) return;

    setLoading(true);
    setQuestion('');
    try {
      const res = await api.askMatch(matchId, clean);
      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          question: clean,
          answer: res.answer,
          grounded: res.grounded,
        },
        ...prev,
      ]);
    } catch (err) {
      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          question: clean,
          answer: err.message || 'Could not fetch answer right now.',
          grounded: false,
        },
        ...prev,
      ]);
    } finally {
      setLoading(false);
    }
  };

  const toggleVoice = () => {
    setVoiceError('');
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceError('Voice input requires Chrome or Edge.');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      setVoiceError('Could not read microphone input.');
    };
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setQuestion(transcript);
        ask(transcript);
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-[#52606d]">
        Ask about scores, batters, bowlers, or overs from this match.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="flex gap-1.5"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask match stats…"
          aria-label="Ask a question about this match"
          className="flex-1 rounded-[4px] border border-[#cbd5e1] bg-white px-2.5 py-2 text-xs text-[#111827] placeholder:text-[#9ca3af] focus:border-[#007a5e] focus:outline-none focus:ring-1 focus:ring-[#007a5e]"
        />
        <button
          type="button"
          onClick={toggleVoice}
          aria-pressed={listening}
          aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
          title="Ask by voice"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border transition focus:outline-none focus:ring-2 focus:ring-[#007a5e]/40 ${
            listening
              ? 'border-[#dc2626] bg-[#fef2f2] text-[#dc2626]'
              : 'border-[#cbd5e1] bg-[#f8f9fb] text-[#374151] hover:bg-[#eef1f4]'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Ask"
          className="flex items-center justify-center rounded-[4px] bg-[#007a5e] px-3 text-white transition hover:bg-[#00634c] disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#007a5e]/40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>

      {voiceError && (
        <p className="text-[11px] text-[#92400e]" role="alert">
          {voiceError}
        </p>
      )}

      <div className="flex flex-wrap gap-1.5">
        {SUGGESTED.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={loading}
            onClick={() => ask(chip)}
            className="rounded-[3px] border border-[#d9dfe6] bg-[#f3f5f8] px-2 py-1 text-[11px] font-medium text-[#374151] transition hover:border-[#007a5e]/50 hover:text-[#005f49] disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      <div className="max-h-[270px] space-y-2 overflow-y-auto" aria-live="polite">
        {loading && (
          <div className="rounded-[4px] border border-[#e5e9ee] bg-[#fafbfc] px-3 py-2 text-xs text-[#52606d]">
            Looking up scorecard…
          </div>
        )}

        {history.length === 0 && !loading ? (
          <div className="rounded-[4px] border border-dashed border-[#d1d5db] px-4 py-6 text-center text-xs text-[#6b7280]">
            Answers are pulled strictly from this match&apos;s live scorecard.
          </div>
        ) : (
          history.map((item) => (
            <div
              key={item.id}
              className="animate-slide-in rounded-[4px] border border-[#e5e9ee] bg-[#fafbfc] p-3 text-xs"
            >
              <p className="font-semibold text-[#111827]">{item.question}</p>
              <p className="mt-1 leading-relaxed text-[#374151]">{item.answer}</p>
              <p className="mt-1.5 text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                {item.grounded ? 'From scorecard' : 'Not in match data'}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
