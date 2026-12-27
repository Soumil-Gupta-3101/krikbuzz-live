import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

const EXAMPLE_QUESTIONS = [
  'Who is the top scorer?',
  'Who is the best bowler?',
  'What is the current run rate?',
];

const SILENCE_DEBOUNCE_MS = 1500;

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/**
 * Ask the match Q&A panel with Web Speech API voice input
 * (interim live preview + 1.5 s silence debounce, single submit).
 * @param {{
 *   isSignedIn: boolean,
 *   onAsk: (question: string) => Promise<{ answer: string }>,
 * }} props
 */
export function Ask({ isSignedIn, onAsk }) {
  const [question, setQuestion] = useState('');
  const [qaList, setQaList] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [listening, setListening] = useState(false);

  const recognitionRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const latestTranscriptRef = useRef('');
  const submittedRef = useRef(false);

  const SpeechRecognitionCtor = getSpeechRecognitionCtor();
  const errorId = 'ask-input-error';

  function clearSilenceTimer() {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      clearSilenceTimer();
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore abort error
      }
    };
  }, []);

  async function submitQuestion(text) {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await onAsk(trimmed);
      setQaList((prev) => [{ id: Date.now(), question: trimmed, answer: res.answer }, ...prev].slice(0, 10));
      setQuestion('');
    } catch (err) {
      setError(err?.message || 'Unable to answer right now');
    } finally {
      setSubmitting(false);
    }
  }

  function finalizeVoice() {
    clearSilenceTimer();
    setListening(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    const text = latestTranscriptRef.current.trim();
    if (text && !submittedRef.current) {
      submittedRef.current = true;
      latestTranscriptRef.current = '';
      submitQuestion(text);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitQuestion(question);
  }

  function handleVoiceClick() {
    if (!SpeechRecognitionCtor || submitting) return;

    if (listening) {
      finalizeVoice();
      return;
    }

    setError('');
    latestTranscriptRef.current = '';
    submittedRef.current = false;

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'en-IN';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;

      recognition.onstart = () => setListening(true);

      recognition.onresult = (event) => {
        let finalPart = '';
        let interimPart = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const piece = event.results[i][0]?.transcript ?? '';
          if (event.results[i].isFinal) {
            finalPart += `${piece} `;
          } else {
            interimPart += piece;
          }
        }
        const combined = `${finalPart}${interimPart}`.trim();
        if (combined) {
          latestTranscriptRef.current = combined;
          setQuestion(combined);
        }

        clearSilenceTimer();
        silenceTimerRef.current = setTimeout(() => {
          finalizeVoice();
        }, SILENCE_DEBOUNCE_MS);
      };

      recognition.onerror = (event) => {
        clearSilenceTimer();
        setListening(false);
        if (event?.error === 'aborted') return;
        if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
          setError('Microphone permission denied. You can still type your question.');
        } else if (event?.error === 'no-speech') {
          setError('No speech detected. Try again or type your question.');
        } else if (event?.error === 'audio-capture') {
          setError('No microphone found. Please type your question.');
        } else {
          setError('Voice input unavailable. Please type your question.');
        }
      };

      recognition.onend = () => {
        clearSilenceTimer();
        setListening(false);
        const text = latestTranscriptRef.current.trim();
        if (text && !submittedRef.current) {
          submittedRef.current = true;
          latestTranscriptRef.current = '';
          submitQuestion(text);
        }
      };

      recognition.start();
    } catch {
      clearSilenceTimer();
      setListening(false);
      setError('Voice input unavailable. Please type your question.');
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div>
        <h3 className="text-base font-bold text-[var(--text)]">Ask the Match</h3>
        <p className="mt-0.5 text-xs text-[var(--muted)]">
          Factual answers computed from recorded ball-by-ball data.
        </p>
      </div>

      {!isSignedIn ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm text-[var(--muted)]">
          <Link to="/login" className="font-bold text-[var(--primary)] hover:underline">
            Log in to take part
          </Link>{' '}
          in Ask the Match.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {EXAMPLE_QUESTIONS.map((ex) => (
              <button
                key={ex}
                type="button"
                disabled={submitting}
                onClick={() => submitQuestion(ex)}
                className="min-h-[36px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-semibold text-[var(--primary)] hover:border-[var(--primary)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                {ex}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-2" noValidate>
            <div className="flex items-center justify-between text-xs text-[var(--muted)]">
              <label htmlFor="ask-input" className="font-bold text-[var(--text)]">
                Your question
              </label>
              <span className="tabular-nums">{question.length}/200</span>
            </div>

            <div className="flex gap-2">
              <input
                id="ask-input"
                type="text"
                maxLength={200}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={listening ? 'Listening… speak your question' : 'Ask about score, batters, bowlers…'}
                aria-describedby={error ? errorId : undefined}
                className={`min-w-0 flex-1 rounded-xl border bg-[var(--surface-2)] px-3 py-2 text-base text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
                  error ? 'border-[var(--wicket)]' : 'border-[var(--border)]'
                }`}
              />
              {SpeechRecognitionCtor && (
                <button
                  type="button"
                  onClick={handleVoiceClick}
                  disabled={submitting}
                  aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
                  title={listening ? 'Listening… click to submit now' : 'Ask by voice'}
                  className={`min-h-[44px] shrink-0 rounded-xl border px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
                    listening
                      ? 'border-[var(--wicket)] bg-[var(--wicket)] text-white'
                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--primary)]'
                  }`}
                >
                  {listening ? 'Listening…' : 'Mic'}
                </button>
              )}
              <button
                type="submit"
                disabled={submitting || question.trim().length === 0}
                className="min-h-[44px] shrink-0 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                {submitting ? 'Asking…' : 'Ask'}
              </button>
            </div>

            {error && (
              <p id={errorId} role="alert" className="text-sm font-medium text-[var(--wicket)]">
                {error}
              </p>
            )}
          </form>
        </>
      )}

      {qaList.length > 0 && (
        <div className="space-y-2">
          {qaList.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm"
            >
              <p className="text-xs font-bold text-[var(--muted)]">{item.question}</p>
              <p className="mt-1 text-[var(--text)]">{item.answer}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
