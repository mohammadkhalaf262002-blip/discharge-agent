import { NextResponse } from 'next/server';
import { transcribe } from '@/lib/llm/transcribe';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Accepts an audio Blob via multipart/form-data and returns a transcript.
// Hard cap at 8 MB so a leaked or runaway recorder cannot DoS the route.
const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: 'Expected multipart/form-data' }, { status: 400 });
  }
  const file = form.get('audio');
  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: 'Missing "audio" file field' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: `Audio too large (${file.size} > ${MAX_BYTES})` }, { status: 413 });
  }
  const language = (form.get('language') as string | null) || undefined;
  const prompt = (form.get('prompt') as string | null) || undefined;

  try {
    const result = await transcribe({
      audio: file,
      mimeType: file.type || undefined,
      filename: (file as File).name || 'dictation.webm',
      language,
      prompt,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Transcription failed' },
      { status: 500 },
    );
  }
}
