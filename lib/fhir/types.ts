// Minimal subset of FHIR R4 types we touch. We deliberately do NOT depend
// on @types/fhir to keep the surface tight and reviewable. Anything we
// don't read is left as `unknown`.

export interface Coding {
  system?: string;
  code?: string;
  display?: string;
}

export interface CodeableConcept {
  text?: string;
  coding?: Coding[];
}

export interface Reference {
  reference?: string; // e.g. "Patient/123"
  display?: string;
}

export interface Period {
  start?: string;
  end?: string;
}

export interface HumanName {
  use?: string;
  family?: string;
  given?: string[];
  text?: string;
}

export interface Patient {
  resourceType: 'Patient';
  id?: string;
  name?: HumanName[];
  gender?: 'male' | 'female' | 'other' | 'unknown';
  birthDate?: string;
  communication?: { language?: CodeableConcept; preferred?: boolean }[];
}

export interface Encounter {
  resourceType: 'Encounter';
  id?: string;
  status?: string;
  class?: Coding;
  type?: CodeableConcept[];
  subject?: Reference;
  participant?: { individual?: Reference; type?: CodeableConcept[] }[];
  period?: Period;
  reasonCode?: CodeableConcept[];
  hospitalization?: {
    dischargeDisposition?: CodeableConcept;
  };
  serviceProvider?: Reference;
}

export interface Condition {
  resourceType: 'Condition';
  id?: string;
  clinicalStatus?: CodeableConcept;
  verificationStatus?: CodeableConcept;
  code?: CodeableConcept;
  subject?: Reference;
  encounter?: Reference;
  onsetDateTime?: string;
  recordedDate?: string;
}

export interface Observation {
  resourceType: 'Observation';
  id?: string;
  status?: string;
  category?: CodeableConcept[];
  code?: CodeableConcept;
  subject?: Reference;
  encounter?: Reference;
  effectiveDateTime?: string;
  valueQuantity?: { value?: number; unit?: string };
  valueString?: string;
  valueCodeableConcept?: CodeableConcept;
  component?: {
    code?: CodeableConcept;
    valueQuantity?: { value?: number; unit?: string };
  }[];
}

export interface MedicationRequest {
  resourceType: 'MedicationRequest';
  id?: string;
  status?: string;
  intent?: string;
  medicationCodeableConcept?: CodeableConcept;
  medicationReference?: Reference;
  subject?: Reference;
  encounter?: Reference;
  authoredOn?: string;
  dosageInstruction?: {
    text?: string;
    timing?: { code?: CodeableConcept };
    route?: CodeableConcept;
    doseAndRate?: {
      doseQuantity?: { value?: number; unit?: string };
    }[];
  }[];
}

export interface Procedure {
  resourceType: 'Procedure';
  id?: string;
  status?: string;
  code?: CodeableConcept;
  subject?: Reference;
  encounter?: Reference;
  performedDateTime?: string;
  performedPeriod?: Period;
}

export interface AllergyIntolerance {
  resourceType: 'AllergyIntolerance';
  id?: string;
  clinicalStatus?: CodeableConcept;
  code?: CodeableConcept;
  patient?: Reference;
  reaction?: { manifestation?: CodeableConcept[]; severity?: string }[];
}

export interface DiagnosticReport {
  resourceType: 'DiagnosticReport';
  id?: string;
  status?: string;
  category?: CodeableConcept[];
  code?: CodeableConcept;
  subject?: Reference;
  encounter?: Reference;
  effectiveDateTime?: string;
  conclusion?: string;
  result?: Reference[];
}

export interface Practitioner {
  resourceType: 'Practitioner';
  id?: string;
  name?: HumanName[];
}

export type FhirResource =
  | Patient
  | Encounter
  | Condition
  | Observation
  | MedicationRequest
  | Procedure
  | AllergyIntolerance
  | DiagnosticReport
  | Practitioner
  | { resourceType: string; id?: string; [k: string]: unknown };

export interface BundleEntry<T = FhirResource> {
  fullUrl?: string;
  resource?: T;
  search?: { mode?: string };
}

export interface Bundle<T = FhirResource> {
  resourceType: 'Bundle';
  type?: string;
  total?: number;
  entry?: BundleEntry<T>[];
  link?: { relation: string; url: string }[];
}

export interface EncounterDossier {
  encounter: Encounter;
  patient: Patient;
  conditions: Condition[];
  observations: Observation[];
  medicationRequests: MedicationRequest[];
  procedures: Procedure[];
  allergies: AllergyIntolerance[];
  diagnosticReports: DiagnosticReport[];
  practitioners: Practitioner[];
}
