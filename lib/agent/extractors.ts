import type {
  AllergyIntolerance,
  CodeableConcept,
  Condition,
  DiagnosticReport,
  EncounterDossier,
  MedicationRequest,
  Observation,
  Patient,
  Procedure,
} from '@/lib/fhir/types';

// FHIR -> "patient brief": a flat, plain-English structure the LLM can
// reason about without knowing FHIR. Two reasons we don't shove raw FHIR
// at the model:
//   1. FHIR is verbose; you waste tokens.
//   2. Coded fields (SNOMED/LOINC/RxNorm) are hard to read; the display
//      strings are what a human cares about.

export interface PatientBrief {
  patient: {
    displayName: string;
    age: number | null;
    gender: string | null;
    preferredLanguage: string | null;
  };
  encounter: {
    type: string;
    reasonForVisit: string;
    admission: string | null;
    discharge: string | null;
    dischargeDisposition: string | null;
  };
  conditions: { display: string; clinicalStatus: string | null; onset: string | null }[];
  medications: { name: string; dosage: string | null; status: string | null }[];
  procedures: { display: string; date: string | null }[];
  allergies: { substance: string; reaction: string | null; severity: string | null }[];
  observations: { name: string; value: string; date: string | null }[];
  diagnosticReports: { name: string; conclusion: string | null }[];
  // Verbatim free-text dictation from the clinician — Whisper transcript
  // or typed-in notes. Treated as ground truth alongside FHIR data.
  clinicianNotes?: string | null;
}

export function buildPatientBrief(d: EncounterDossier, clinicianNotes?: string | null): PatientBrief {
  return {
    clinicianNotes: clinicianNotes?.trim() || undefined,
    patient: {
      displayName: nameOf(d.patient),
      age: ageInYears(d.patient.birthDate),
      gender: d.patient.gender ?? null,
      preferredLanguage: preferredLanguage(d.patient),
    },
    encounter: {
      type: codeText(d.encounter.type?.[0]) ?? d.encounter.class?.code ?? 'encounter',
      reasonForVisit:
        d.encounter.reasonCode?.map((c) => codeText(c)).filter(Boolean).join('; ') ||
        'Not documented',
      admission: d.encounter.period?.start ?? null,
      discharge: d.encounter.period?.end ?? null,
      dischargeDisposition: codeText(d.encounter.hospitalization?.dischargeDisposition) ?? null,
    },
    conditions: d.conditions
      .filter((c) => activeOrUnknown(c.clinicalStatus))
      .slice(0, 25)
      .map((c) => ({
        display: codeText(c.code) ?? 'Unspecified condition',
        clinicalStatus: codeText(c.clinicalStatus) ?? null,
        onset: c.onsetDateTime ?? c.recordedDate ?? null,
      })),
    medications: d.medicationRequests.slice(0, 30).map((m) => ({
      name: codeText(m.medicationCodeableConcept) ?? m.medicationReference?.display ?? 'Medication',
      dosage: medDosage(m),
      status: m.status ?? null,
    })),
    procedures: d.procedures.slice(0, 20).map((p) => ({
      display: codeText(p.code) ?? 'Procedure',
      date: p.performedDateTime ?? p.performedPeriod?.start ?? null,
    })),
    allergies: d.allergies.slice(0, 20).map((a) => ({
      substance: codeText(a.code) ?? 'Unknown allergen',
      reaction:
        a.reaction
          ?.flatMap((r) => r.manifestation ?? [])
          .map((m) => codeText(m))
          .filter(Boolean)
          .join(', ') || null,
      severity: a.reaction?.[0]?.severity ?? null,
    })),
    observations: pickKeyObservations(d.observations),
    diagnosticReports: d.diagnosticReports.slice(0, 10).map((r) => ({
      name: codeText(r.code) ?? 'Report',
      conclusion: r.conclusion ?? null,
    })),
  };
}

function activeOrUnknown(status: CodeableConcept | undefined): boolean {
  if (!status) return true;
  const text = codeText(status)?.toLowerCase() ?? '';
  return !/(resolved|inactive|remission|entered-in-error)/.test(text);
}

function nameOf(p: Patient): string {
  const n = p.name?.find((x) => x.use === 'official') ?? p.name?.[0];
  if (!n) return p.id ?? 'Unknown patient';
  return n.text ?? (`${(n.given ?? []).join(' ')} ${n.family ?? ''}`.trim() || 'Unknown patient');
}

function ageInYears(birthDate?: string): number | null {
  if (!birthDate) return null;
  const dob = new Date(birthDate);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return age;
}

function preferredLanguage(p: Patient): string | null {
  const pref = p.communication?.find((c) => c.preferred) ?? p.communication?.[0];
  return codeText(pref?.language) ?? null;
}

function codeText(c?: CodeableConcept): string | null {
  if (!c) return null;
  if (c.text) return c.text;
  const display = c.coding?.find((x) => x.display)?.display;
  return display ?? c.coding?.[0]?.code ?? null;
}

function medDosage(m: MedicationRequest): string | null {
  const di = m.dosageInstruction?.[0];
  if (!di) return null;
  if (di.text) return di.text;
  const dose = di.doseAndRate?.[0]?.doseQuantity;
  const route = codeText(di.route);
  const timing = codeText(di.timing?.code);
  const parts = [
    dose ? `${dose.value ?? ''}${dose.unit ? ' ' + dose.unit : ''}`.trim() : null,
    route,
    timing,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

function pickKeyObservations(obs: Observation[]) {
  const keyCodes = new Set([
    '8867-4', // heart rate
    '8480-6', // systolic BP
    '8462-4', // diastolic BP
    '85354-9', // BP panel
    '2708-6', // O2 sat
    '8310-5', // body temp
    '9279-1', // respiratory rate
    '4548-4', // HbA1c
    '2160-0', // creatinine
    '789-8', // RBC
    '6690-2', // WBC
    '718-7', // hemoglobin
  ]);
  const sorted = [...obs].sort((a, b) => {
    const da = a.effectiveDateTime ?? '';
    const db = b.effectiveDateTime ?? '';
    return db.localeCompare(da);
  });
  const picked: Observation[] = [];
  for (const o of sorted) {
    const code = o.code?.coding?.[0]?.code;
    if (code && keyCodes.has(code)) picked.push(o);
    if (picked.length >= 12) break;
  }
  if (picked.length < 6) {
    for (const o of sorted) {
      if (picked.length >= 8) break;
      if (!picked.includes(o)) picked.push(o);
    }
  }
  return picked.map((o) => ({
    name: codeText(o.code) ?? 'Observation',
    value: observationValue(o),
    date: o.effectiveDateTime ?? null,
  }));
}

function observationValue(o: Observation): string {
  if (o.valueQuantity)
    return `${o.valueQuantity.value ?? ''}${o.valueQuantity.unit ? ' ' + o.valueQuantity.unit : ''}`.trim();
  if (o.valueString) return o.valueString;
  if (o.valueCodeableConcept) return codeText(o.valueCodeableConcept) ?? '';
  if (o.component && o.component.length > 0) {
    return o.component
      .map((c) => `${codeText(c.code)}: ${c.valueQuantity?.value ?? ''} ${c.valueQuantity?.unit ?? ''}`.trim())
      .join('; ');
  }
  return '';
}
