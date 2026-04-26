import { FhirClient, FhirError } from './client';
import type {
  AllergyIntolerance,
  Bundle,
  Condition,
  DiagnosticReport,
  Encounter,
  EncounterDossier,
  FhirResource,
  MedicationRequest,
  Observation,
  Patient,
  Practitioner,
  Procedure,
} from './types';

// Pull every resource tied to one Encounter into a typed dossier.
// Strategy: try $everything first (one round-trip, server-side join), fall
// back to per-type search if the server doesn't implement it.
export async function buildEncounterDossier(
  encounterId: string,
  client: FhirClient = new FhirClient(),
): Promise<EncounterDossier> {
  let entries: FhirResource[] = [];
  try {
    const bundle = await client.encounterEverything(encounterId);
    entries = unwrapBundle(bundle);
  } catch (err) {
    if (err instanceof FhirError && (err.status === 404 || err.status === 501)) {
      entries = await fallbackPerTypeFetch(encounterId, client);
    } else {
      throw err;
    }
  }

  return assembleDossier(encounterId, entries);
}

// Build a dossier from a pre-loaded Bundle (offline mode / fixture replay).
export function dossierFromBundle(encounterId: string, bundle: Bundle): EncounterDossier {
  return assembleDossier(encounterId, unwrapBundle(bundle));
}

function unwrapBundle(bundle: Bundle): FhirResource[] {
  return (bundle.entry ?? [])
    .map((e) => e.resource)
    .filter((r): r is FhirResource => Boolean(r));
}

function assembleDossier(encounterId: string, resources: FhirResource[]): EncounterDossier {
  const byType = groupByType(resources);

  const encounter = (byType.Encounter ?? []).find((e) => e.id === encounterId) as
    | Encounter
    | undefined;
  if (!encounter) {
    throw new Error(`Encounter ${encounterId} not present in supplied resources.`);
  }

  const patientRef = encounter.subject?.reference ?? '';
  const patientId = patientRef.split('/')[1];
  const patients = (byType.Patient ?? []) as Patient[];
  const patient = patients.find((p) => p.id === patientId) ?? patients[0];
  if (!patient) {
    throw new Error(`Patient referenced by Encounter ${encounterId} not found.`);
  }

  const filterForEncounter = <T extends { encounter?: { reference?: string } }>(arr: T[]) =>
    arr.filter((r) => {
      const ref = r.encounter?.reference;
      return !ref || ref === `Encounter/${encounterId}`;
    });

  return {
    encounter,
    patient,
    conditions: filterForEncounter((byType.Condition ?? []) as Condition[]),
    observations: filterForEncounter((byType.Observation ?? []) as Observation[]),
    medicationRequests: filterForEncounter(
      (byType.MedicationRequest ?? []) as MedicationRequest[],
    ),
    procedures: filterForEncounter((byType.Procedure ?? []) as Procedure[]),
    allergies: (byType.AllergyIntolerance ?? []) as AllergyIntolerance[],
    diagnosticReports: filterForEncounter(
      (byType.DiagnosticReport ?? []) as DiagnosticReport[],
    ),
    practitioners: (byType.Practitioner ?? []) as Practitioner[],
  };
}

function groupByType(resources: FhirResource[]): Record<string, FhirResource[]> {
  const out: Record<string, FhirResource[]> = {};
  for (const r of resources) {
    const t = r.resourceType;
    (out[t] ??= []).push(r);
  }
  return out;
}

async function fallbackPerTypeFetch(
  encounterId: string,
  client: FhirClient,
): Promise<FhirResource[]> {
  const encounter = await client.read<Encounter>('Encounter', encounterId);
  const patientRef = encounter.subject?.reference ?? '';
  const patientId = patientRef.split('/')[1];
  if (!patientId) throw new Error(`Encounter ${encounterId} has no subject reference.`);

  const patient = await client.read<Patient>('Patient', patientId);

  const encounterParam = `Encounter/${encounterId}`;
  const typesByEncounter = [
    'Condition',
    'Observation',
    'MedicationRequest',
    'Procedure',
    'DiagnosticReport',
  ] as const;

  const perType = await Promise.all(
    typesByEncounter.map((t) =>
      client
        .search(t, { encounter: encounterParam, _count: 200 })
        .then(unwrapBundle)
        .catch(() => [] as FhirResource[]),
    ),
  );

  const allergies = await client
    .search('AllergyIntolerance', { patient: patientId, _count: 100 })
    .then(unwrapBundle)
    .catch(() => [] as FhirResource[]);

  return [encounter as FhirResource, patient as FhirResource, ...perType.flat(), ...allergies];
}
