import { FhirClient } from '@/lib/fhir/client';
import type {
  ClinicianDischargeSummary,
  FollowUpTasks,
  ReferralDecision,
} from './schemas';

// Build the FHIR resources we'd push back after a clinician signs.
// Two resources per signed encounter:
//   - DocumentReference  → the discharge summary as a stored document
//   - Communication      → the patient-friendly letter (record of comms)
// Plus one Task per follow-up item.
//
// We keep these as pure builders so they can be unit-tested without a
// FHIR server. The client.create() step is gated behind a config flag.

export interface SignedDocuments {
  encounterId: string;
  patientId: string;
  signedBy: string;
  signedAt: string;
  clinicianSummary: ClinicianDischargeSummary;
  referral: ReferralDecision;
  followUps: FollowUpTasks;
  patientLetter: { language: string; text: string };
}

export function buildDischargeDocumentReference(s: SignedDocuments) {
  const summaryText = renderClinicianSummaryText(s.clinicianSummary);
  return {
    resourceType: 'DocumentReference',
    status: 'current',
    docStatus: 'final',
    type: {
      coding: [
        { system: 'http://loinc.org', code: '18842-5', display: 'Discharge summary' },
      ],
    },
    subject: { reference: `Patient/${s.patientId}` },
    context: { encounter: [{ reference: `Encounter/${s.encounterId}` }] },
    date: s.signedAt,
    author: [{ display: s.signedBy }],
    description: 'AI-drafted discharge summary; reviewed and signed by clinician.',
    content: [
      {
        attachment: {
          contentType: 'text/plain',
          language: 'en',
          data: Buffer.from(summaryText, 'utf-8').toString('base64'),
          title: 'Discharge Summary',
        },
      },
    ],
  } as const;
}

export function buildPatientLetterCommunication(s: SignedDocuments) {
  return {
    resourceType: 'Communication',
    status: 'completed',
    category: [
      {
        coding: [
          { system: 'http://terminology.hl7.org/CodeSystem/communication-category', code: 'instruction' },
        ],
      },
    ],
    subject: { reference: `Patient/${s.patientId}` },
    encounter: { reference: `Encounter/${s.encounterId}` },
    sent: s.signedAt,
    sender: { display: s.signedBy },
    payload: [
      {
        contentString: s.patientLetter.text,
      },
    ],
    note: [{ text: `Patient-friendly discharge letter (${s.patientLetter.language}).` }],
  } as const;
}

export function buildFollowUpTasks(s: SignedDocuments) {
  return s.followUps.tasks.map((t) => ({
    resourceType: 'Task',
    status: 'requested',
    intent: 'order',
    description: t.title,
    for: { reference: `Patient/${s.patientId}` },
    encounter: { reference: `Encounter/${s.encounterId}` },
    authoredOn: s.signedAt,
    requester: { display: s.signedBy },
    restriction: {
      period: {
        end: addDaysIso(s.signedAt, t.dueWithinDays),
      },
    },
    note: t.notes ? [{ text: t.notes }] : undefined,
    code: {
      text: `${t.category}: ${t.title}`,
    },
  }));
}

export async function postSignedBundle(s: SignedDocuments, client: FhirClient = new FhirClient()) {
  const docRef = await client.create(buildDischargeDocumentReference(s));
  const comm = await client.create(buildPatientLetterCommunication(s));
  const tasks = await Promise.all(
    buildFollowUpTasks(s).map((t) =>
      client.create(t).catch((err: Error) => ({ error: err.message, resource: t })),
    ),
  );
  return { docRef, comm, tasks };
}

function renderClinicianSummaryText(c: ClinicianDischargeSummary): string {
  const lines = [
    'DISCHARGE SUMMARY',
    '',
    `Chief Complaint: ${c.chiefComplaint}`,
    '',
    'Hospital Course:',
    c.hospitalCourse,
    '',
    `Primary Diagnosis: ${c.primaryDiagnosis}`,
    c.secondaryDiagnoses.length ? `Secondary Diagnoses: ${c.secondaryDiagnoses.join('; ')}` : '',
    '',
    `Significant Findings: ${c.significantFindings || 'None documented.'}`,
    '',
    c.proceduresPerformed.length
      ? `Procedures Performed: ${c.proceduresPerformed.join('; ')}`
      : 'Procedures Performed: None.',
    '',
    'Discharge Medications:',
    ...(c.medicationsOnDischarge.length
      ? c.medicationsOnDischarge.map((m) => `  • ${m.name} — ${m.instructions}`)
      : ['  None.']),
    '',
    `Allergies: ${c.allergies.length ? c.allergies.join('; ') : 'NKDA'}`,
    '',
    `Discharge Condition: ${c.dischargeCondition}`,
    '',
    'Follow-Up Instructions:',
    ...c.followUpInstructions.map((f) => `  • ${f}`),
    '',
    'Red Flags / Return Precautions:',
    ...c.redFlags.map((r) => `  • ${r}`),
  ];
  return lines.filter((l) => l !== undefined).join('\n');
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}
