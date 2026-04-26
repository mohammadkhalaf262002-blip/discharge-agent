import { getLlm } from '@/lib/llm';
import type { LlmProvider } from '@/lib/llm';
import type { EncounterDossier } from '@/lib/fhir/types';
import { buildPatientBrief, type PatientBrief } from './extractors';
import {
  clinicianSummaryPrompt,
  followUpPrompt,
  patientFriendlyPrompt,
  referralPrompt,
  SCHEMA_HINTS,
} from './prompts';
import {
  clinicianDischargeSummarySchema,
  followUpTasksSchema,
  referralDecisionSchema,
  type ClinicianDischargeSummary,
  type FollowUpTasks,
  type ReferralDecision,
} from './schemas';

export type SupportedLanguage = 'en' | 'tr' | 'ar';

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: 'English',
  tr: 'Turkish',
  ar: 'Arabic',
};

export interface PipelineInput {
  dossier: EncounterDossier;
  patientLanguage?: SupportedLanguage;
  // Free-text dictation from the clinician (Whisper transcript or typed).
  // Passed verbatim into the patient brief.
  clinicianNotes?: string | null;
  // Override the provider — used by tests.
  provider?: LlmProvider;
}

export interface StageTrace {
  stage: string;
  model: string;
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
}

export interface PipelineResult {
  brief: PatientBrief;
  clinicianSummary: ClinicianDischargeSummary;
  referral: ReferralDecision;
  followUps: FollowUpTasks;
  patientLetter: { language: SupportedLanguage; text: string };
  trace: StageTrace[];
  totalLatencyMs: number;
}

// The orchestrator. n8n could host this same DAG visually; we run it
// in-process for the demo because it's simpler to deploy and debug.
//
// Steps execute in two phases:
//   Phase 1 (parallel): clinician summary, referral decision, follow-up tasks.
//                       These are independent — they all read the brief.
//   Phase 2 (parallel): patient-friendly letter is produced from the brief
//                       directly (does not depend on phase 1).
// We deliberately don't chain "clinician summary → patient letter" because
// a) it doubles latency, b) the structured brief is the ground truth and
// is what we want the patient letter grounded in, not a paraphrased draft.

export async function runDischargePipeline(input: PipelineInput): Promise<PipelineResult> {
  const provider = input.provider ?? getLlm();
  const language = input.patientLanguage ?? guessPatientLanguage(input.dossier) ?? 'en';
  const brief = buildPatientBrief(input.dossier, input.clinicianNotes);
  const trace: StageTrace[] = [];
  const t0 = Date.now();

  const [clinicianSummary, referral, followUps, patientLetter] = await Promise.all([
    provider
      .completeJSON({
        messages: clinicianSummaryPrompt(brief),
        schema: clinicianDischargeSummarySchema,
        schemaName: 'ClinicianDischargeSummary',
        schemaHint: SCHEMA_HINTS.ClinicianDischargeSummary,
        temperature: 0.2,
      })
      .then((r) => {
        trace.push(stage('clinician_summary', r));
        return r.data;
      }),
    provider
      .completeJSON({
        messages: referralPrompt(brief),
        schema: referralDecisionSchema,
        schemaName: 'ReferralDecision',
        schemaHint: SCHEMA_HINTS.ReferralDecision,
        temperature: 0.2,
      })
      .then((r) => {
        trace.push(stage('referral_decision', r));
        return r.data;
      }),
    provider
      .completeJSON({
        messages: followUpPrompt(brief),
        schema: followUpTasksSchema,
        schemaName: 'FollowUpTasks',
        schemaHint: SCHEMA_HINTS.FollowUpTasks,
        temperature: 0.2,
      })
      .then((r) => {
        trace.push(stage('follow_up_tasks', r));
        return r.data;
      }),
    provider
      .completeText({
        messages: patientFriendlyPrompt(brief, language, LANGUAGE_LABELS[language]),
        temperature: 0.4,
      })
      .then((r) => {
        trace.push({
          stage: 'patient_letter',
          model: r.model,
          latencyMs: r.latencyMs,
          promptTokens: r.promptTokens,
          completionTokens: r.completionTokens,
        });
        return { language, text: r.text };
      }),
  ]);

  return {
    brief,
    clinicianSummary,
    referral,
    followUps,
    patientLetter,
    trace,
    totalLatencyMs: Date.now() - t0,
  };
}

function stage(
  name: string,
  r: { model: string; latencyMs: number; promptTokens?: number; completionTokens?: number },
): StageTrace {
  return {
    stage: name,
    model: r.model,
    latencyMs: r.latencyMs,
    promptTokens: r.promptTokens,
    completionTokens: r.completionTokens,
  };
}

function guessPatientLanguage(d: EncounterDossier): SupportedLanguage | null {
  const langs = d.patient.communication ?? [];
  for (const c of langs) {
    const code = c.language?.coding?.[0]?.code?.toLowerCase() ?? '';
    if (code.startsWith('tr')) return 'tr';
    if (code.startsWith('ar')) return 'ar';
    if (code.startsWith('en')) return 'en';
  }
  return null;
}
