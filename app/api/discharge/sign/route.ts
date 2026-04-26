import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getConfig } from '@/lib/config';
import { appendAudit } from '@/lib/audit/log';
import {
  buildDischargeDocumentReference,
  buildFollowUpTasks,
  buildPatientLetterCommunication,
  postSignedBundle,
  type SignedDocuments,
} from '@/lib/agent/writeback';
import {
  clinicianDischargeSummarySchema,
  followUpTasksSchema,
  referralDecisionSchema,
} from '@/lib/agent/schemas';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  encounterId: z.string().min(1),
  patientId: z.string().min(1),
  signedBy: z.string().min(1),
  clinicianSummary: clinicianDischargeSummarySchema,
  referral: referralDecisionSchema,
  followUps: followUpTasksSchema,
  patientLetter: z.object({ language: z.string(), text: z.string() }),
});

export async function POST(req: Request) {
  const cfg = getConfig();
  const json = await req.json().catch(() => ({}));
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  }

  const signed: SignedDocuments = {
    ...parsed.data,
    signedAt: new Date().toISOString(),
  };

  // Always preview the resources we'd push, even when writeback is off.
  const preview = {
    documentReference: buildDischargeDocumentReference(signed),
    communication: buildPatientLetterCommunication(signed),
    tasks: buildFollowUpTasks(signed),
  };

  let writeResult: unknown = null;
  let writeError: string | null = null;
  if (cfg.writebackEnabled) {
    try {
      writeResult = await postSignedBundle(signed);
    } catch (err) {
      writeError = err instanceof Error ? err.message : String(err);
    }
  }

  appendAudit({
    encounterId: signed.encounterId,
    patientId: signed.patientId,
    event: cfg.writebackEnabled ? 'writeback' : 'signed',
    llmProvider: cfg.llmProvider,
    llmModel: null,
    totalLatencyMs: null,
    promptTokens: null,
    completionTokens: null,
    user: signed.signedBy,
    payload: JSON.stringify({
      writebackEnabled: cfg.writebackEnabled,
      writeError,
      summary: signed.clinicianSummary.primaryDiagnosis,
    }),
  });

  return NextResponse.json({
    ok: true,
    signedAt: signed.signedAt,
    writebackEnabled: cfg.writebackEnabled,
    writeError,
    preview,
    writeResult,
  });
}
