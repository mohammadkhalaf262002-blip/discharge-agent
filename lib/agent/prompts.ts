import type { PatientBrief } from './extractors';

export const CLINICAL_GUARDRAIL = [
  'You are a clinical drafting assistant. A licensed clinician will review and sign off on every output.',
  'Never invent diagnoses, medication doses, lab values, or procedures that are not present in the supplied patient brief.',
  'If a field is unknown, write "Not documented" rather than guessing.',
  'Use neutral, factual clinical tone. Avoid speculation and prognosis unless explicitly supported by the data.',
  'Do not include the patient\'s identifying details beyond what is necessary for the document.',
  'When the brief includes "clinicianNotes" (free-text dictation), treat it as ground truth and weave it into the relevant sections of the output — but do not contradict the structured FHIR data.',
].join(' ');

export function buildBriefBlock(brief: PatientBrief): string {
  return ['```json', JSON.stringify(brief, null, 2), '```'].join('\n');
}

export function clinicianSummaryPrompt(brief: PatientBrief) {
  return [
    {
      role: 'system' as const,
      content: [
        CLINICAL_GUARDRAIL,
        'You are drafting a discharge summary for the responsible inpatient or attending clinician.',
        'Follow standard hospital structure: chief complaint, hospital course, diagnoses, findings, procedures, discharge medications, allergies, condition at discharge, follow-up instructions, red flags.',
        'Keep prose concise — 2-4 short sentences per narrative field.',
      ].join(' '),
    },
    {
      role: 'user' as const,
      content: [
        'Draft a structured discharge summary from the following patient brief. Output JSON only.',
        '',
        buildBriefBlock(brief),
      ].join('\n'),
    },
  ];
}

export function referralPrompt(brief: PatientBrief) {
  return [
    {
      role: 'system' as const,
      content: [
        CLINICAL_GUARDRAIL,
        'Decide whether one or more specialist referrals are warranted, and if so draft a brief letter to the primary care physician (GP).',
        'Only recommend referrals justified by the documented conditions or findings — no fishing expeditions.',
      ].join(' '),
    },
    {
      role: 'user' as const,
      content: [
        'Decide on referrals and draft a GP letter from the following patient brief. Output JSON only.',
        '',
        buildBriefBlock(brief),
      ].join('\n'),
    },
  ];
}

export function followUpPrompt(brief: PatientBrief) {
  return [
    {
      role: 'system' as const,
      content: [
        CLINICAL_GUARDRAIL,
        'Generate concrete follow-up tasks the clinic should schedule. Each task has a title, a due window in days, and a category.',
        'Tie each task to something documented in the brief — meds requiring monitoring, post-procedure checks, condition-specific labs, etc.',
      ].join(' '),
    },
    {
      role: 'user' as const,
      content: [
        'Generate follow-up tasks from the following patient brief. Output JSON only.',
        '',
        buildBriefBlock(brief),
      ].join('\n'),
    },
  ];
}

export function patientFriendlyPrompt(brief: PatientBrief, languageCode: 'en' | 'tr' | 'ar', languageName: string) {
  return [
    {
      role: 'system' as const,
      content: [
        CLINICAL_GUARDRAIL,
        `Write the discharge letter for the patient — not the clinician. Plain ${languageName}, sixth-grade reading level, warm but factual.`,
        'Cover: what was treated, what medications to take and how, what to watch for (red flags), and when to follow up.',
        'Do not include diagnoses or medications that are not in the supplied patient brief.',
        `Output the letter as plain text in ${languageName}. (target_language="${languageCode}")`,
      ].join(' '),
    },
    {
      role: 'user' as const,
      content: [
        `Write a ${languageName} patient-friendly discharge letter from the following patient brief.`,
        '',
        buildBriefBlock(brief),
      ].join('\n'),
    },
  ];
}

export const SCHEMA_HINTS = {
  ClinicianDischargeSummary: `{
  "chiefComplaint": string,
  "hospitalCourse": string,
  "primaryDiagnosis": string,
  "secondaryDiagnoses": string[],
  "significantFindings": string,
  "proceduresPerformed": string[],
  "medicationsOnDischarge": [{ "name": string, "instructions": string }],
  "allergies": string[],
  "dischargeCondition": string,
  "followUpInstructions": string[],
  "redFlags": string[]
}`,
  ReferralDecision: `{
  "referralNeeded": boolean,
  "referrals": [{ "specialty": string, "reason": string, "urgency": "routine"|"soon"|"urgent" }],
  "gpLetter": null | { "addressedTo": string, "summary": string, "requestedActions": string[] }
}`,
  FollowUpTasks: `{
  "tasks": [{ "title": string, "dueWithinDays": number, "category": "appointment"|"lab"|"imaging"|"medication"|"education"|"other", "notes": string? }]
}`,
};
