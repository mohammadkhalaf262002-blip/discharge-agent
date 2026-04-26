'use client';

import { useEffect, useRef, useState } from 'react';

interface Props {
  // Hint passed to Whisper to bias spelling toward this patient's
  // diagnoses / medications. Recommended.
  prompt?: string;
  language?: string;
  value: string;
  onChange: (text: string) => void;
}

type RecorderState = 'idle' | 'recording' | 'transcribing' | 'error';

// Browser dictation that posts captured audio to /api/transcribe.
// Falls back gracefully when MediaRecorder or getUserMedia isn't
// available (older Safari without user gesture, blocked permissions).
export function Dictate({ prompt, language, value, onChange }: Props) {
  const [state, setState] = useState<RecorderState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [provider, setProvider] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
      recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function start() {
    setError(null);
    setProvider(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setState('error');
      setError('Microphone capture not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: pickMime() });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => uploadAndTranscribe();
      recorder.start();
      recorderRef.current = recorder;
      setState('recording');
      setElapsed(0);
      const startedAt = Date.now();
      tickRef.current = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 250);
    } catch (err) {
      setState('error');
      setError(err instanceof Error ? err.message : 'Could not start microphone.');
    }
  }

  function stop() {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
    const r = recorderRef.current;
    if (!r) return;
    try {
      r.stop();
    } catch {
      /* ignore */
    }
    r.stream.getTracks().forEach((t) => t.stop());
    setState('transcribing');
  }

  async function uploadAndTranscribe() {
    try {
      const blob = new Blob(chunksRef.current, { type: chunksRef.current[0]?.type ?? 'audio/webm' });
      if (blob.size < 1000) {
        setState('idle');
        setError('Recording was too short.');
        return;
      }
      const form = new FormData();
      form.append('audio', blob, 'dictation.webm');
      if (language) form.append('language', language);
      if (prompt) form.append('prompt', prompt);
      const res = await fetch('/api/transcribe', { method: 'POST', body: form });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Transcribe failed (${res.status})`);
      }
      const data = (await res.json()) as { text: string; provider: string };
      setProvider(data.provider);
      onChange(value ? `${value.trim()}\n${data.text.trim()}` : data.text.trim());
      setState('idle');
    } catch (err) {
      setState('error');
      setError(err instanceof Error ? err.message : 'Transcribe failed.');
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {state !== 'recording' ? (
          <button type="button" className="btn-ghost" onClick={start} disabled={state === 'transcribing'}>
            {state === 'transcribing' ? 'Transcribing…' : '🎙 Dictate'}
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={stop}>
            ■ Stop ({elapsed}s)
          </button>
        )}
        {value && (
          <button type="button" className="btn-ghost" onClick={() => onChange('')}>
            Clear
          </button>
        )}
        {provider && <span className="pill">whisper: {provider}</span>}
      </div>
      <textarea
        rows={3}
        className="w-full rounded border border-ink-100 px-3 py-2 text-sm leading-relaxed"
        placeholder="Optional clinician dictation. Add free-text context Whisper or you should incorporate into the discharge summary."
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <div className="text-xs text-bad">{error}</div>}
    </div>
  );
}

function pickMime(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return 'audio/webm';
}
