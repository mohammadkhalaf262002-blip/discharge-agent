import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildEncounterDossier } from '@/lib/fhir/bundle';
import { getFixtureDossier } from '@/lib/fhir/fixtures';
import { runDischargePipeline, type SupportedLanguage } from '@/lib/agent/pipeline';
import { appendAudit } from '@/lib/audit/log';
import { getConfig } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const bodySchema = z.object({
  encounterId: z.string().min(1),
  patientLanguage: z.enum(['en', 'tr', 'ar']).optional(),
  clinicianNotes: z.string().max(8000).optional(),
});

export async function POST(req: Request) {
  const json = await req.json().catch(() => ({}));
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  }
  const { encounterId, patientLanguage, clinicianNotes } = parsed.data;
  const cfg = getConfig();

  try {
    const dossier = getFixtureDossier(encounterId) ?? (await buildEncounterDossier(encounterId));
    const result = await runDischargePipeline({
      dossier,
      patientLanguage: patientLanguage as SupportedLanguage | undefined,
      clinicianNotes,
    });

    appendAudit({
      encounterId,
      patientId: dossier.patient.id ?? null,
      event: 'generated',
      llmProvider: cfg.llmProvider,
      llmModel: result.trace[0]?.model ?? null,
      totalLatencyMs: result.totalLatencyMs,
      promptTokens: sum(result.trace.map((t) => t.promptTokens ?? 0)) || null,
      completionTokens: sum(result.trace.map((t) => t.completionTokens ?? 0)) || null,
      user: null,
      payload: JSON.stringify({ trace: result.trace }),
    });

    return NextResponse.json({
      encounterId,
      patient: {
        id: dossier.patient.id ?? null,
        displayName: result.brief.patient.displayName,
        preferredLanguage: result.brief.patient.preferredLanguage,
      },
      brief: result.brief,
      clinicianSummary: result.clinicianSummary,
      referral: result.referral,
      followUps: result.followUps,
      patientLetter: result.patientLetter,
      trace: result.trace,
      totalLatencyMs: result.totalLatencyMs,
    });
  } catch (err) {
    appendAudit({
      encounterId,
      patientId: null,
      event: 'error',
      llmProvider: cfg.llmProvider,
      llmModel: null,
      totalLatencyMs: null,
      promptTokens: null,
      completionTokens: null,
      user: null,
      payload: JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Pipeline failed' },
      { status: 500 },
    );
  }
}

function sum(arr: number[]): number {
  return arr.reduce((a, b) => a + b, 0);
}
