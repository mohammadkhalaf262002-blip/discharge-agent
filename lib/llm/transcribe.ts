import Groq from 'groq-sdk';
import { getConfig } from '@/lib/config';

// Voice dictation. Whisper-large-v3 on Groq is free and fast (~5x real
// time at the time of writing). When no Groq key is set we fall back to
// a deterministic "mock transcript" so the UI flow demos end-to-end
// without credentials — but unlike the chat mock, this one is honest:
// it returns a clearly-labeled placeholder, not faked clinical content.

export interface TranscribeOptions {
  audio: Blob | Uint8Array | ArrayBuffer;
  filename?: string;
  mimeType?: string;
  // ISO 639-1 (en, tr, ar). Whisper auto-detects when omitted.
  language?: string;
  // Hint string passed to Whisper as `prompt` to bias spelling /
  // medical terminology recognition.
  prompt?: string;
}

export interface TranscribeResult {
  provider: 'groq' | 'mock';
  model: string;
  language: string | null;
  text: string;
  durationMs: number;
}

export async function transcribe(opts: TranscribeOptions): Promise<TranscribeResult> {
  const cfg = getConfig();
  if (!cfg.groqApiKey) {
    return mockTranscribe();
  }
  const start = Date.now();
  const client = new Groq({ apiKey: cfg.groqApiKey });
  const file = await toFile(opts);
  const res = await client.audio.transcriptions.create({
    file,
    model: 'whisper-large-v3',
    language: opts.language,
    prompt: opts.prompt,
    response_format: 'verbose_json',
  });
  const data = res as unknown as { text: string; language?: string };
  return {
    provider: 'groq',
    model: 'whisper-large-v3',
    language: data.language ?? opts.language ?? null,
    text: data.text ?? '',
    durationMs: Date.now() - start,
  };
}

async function toFile(opts: TranscribeOptions): Promise<File> {
  const filename = opts.filename ?? 'dictation.webm';
  const mime = opts.mimeType ?? 'audio/webm';
  if (opts.audio instanceof Blob) {
    if (opts.audio instanceof File) return opts.audio;
    return new File([opts.audio], filename, { type: mime });
  }
  const buf = opts.audio instanceof Uint8Array ? opts.audio : new Uint8Array(opts.audio);
  // Slice into a fresh ArrayBuffer so the File constructor's BlobPart
  // typing accepts it across Node and browser DOM lib versions.
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
  return new File([ab], filename, { type: mime });
}

function mockTranscribe(): TranscribeResult {
  return {
    provider: 'mock',
    model: 'mock-transcribe',
    language: 'en',
    text:
      '[Mock transcript — set GROQ_API_KEY to enable Whisper-large-v3.] ' +
      'Patient tolerated the procedure well. No bleeding at the access site. ' +
      'Discussed dual antiplatelet therapy and importance of adherence. ' +
      'Family present and acknowledged understanding.',
    durationMs: 1,
  };
}
