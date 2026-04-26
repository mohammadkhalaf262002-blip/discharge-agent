import path from 'node:path';
import fs from 'node:fs';
import type { Bundle, Encounter, Patient } from './types';
import { dossierFromBundle } from './bundle';
import type { EncounterDossier } from './types';

// Built-in fixtures used when offline or when the configured FHIR server
// has nothing useful. Each fixture is a self-contained Bundle.

const FIXTURE_DIR = path.join(process.cwd(), 'data', 'fixtures');

export interface FixtureSummary {
  encounterId: string;
  patientName: string;
  reason: string;
  start: string | null;
  end: string | null;
  source: 'fixture';
  fixtureFile: string;
}

let cache: { summaries: FixtureSummary[]; bundles: Map<string, Bundle> } | null = null;

function loadAll() {
  if (cache) return cache;
  const summaries: FixtureSummary[] = [];
  const bundles = new Map<string, Bundle>();
  if (!fs.existsSync(FIXTURE_DIR)) {
    cache = { summaries, bundles };
    return cache;
  }
  for (const file of fs.readdirSync(FIXTURE_DIR)) {
    if (!file.endsWith('.json')) continue;
    const full = path.join(FIXTURE_DIR, file);
    let bundle: Bundle;
    try {
      bundle = JSON.parse(fs.readFileSync(full, 'utf-8'));
    } catch (err) {
      console.warn(`[fixtures] skipping ${file}: ${(err as Error).message}`);
      continue;
    }
    const enc = (bundle.entry ?? [])
      .map((e) => e.resource)
      .find((r): r is Encounter => r?.resourceType === 'Encounter');
    if (!enc?.id) continue;
    const patientRef = enc.subject?.reference?.split('/')[1];
    const patient = (bundle.entry ?? [])
      .map((e) => e.resource)
      .find((r): r is Patient => r?.resourceType === 'Patient' && (!patientRef || r.id === patientRef));
    summaries.push({
      encounterId: enc.id,
      patientName:
        patient?.name?.[0]?.text ??
        (`${patient?.name?.[0]?.given?.join(' ') ?? ''} ${patient?.name?.[0]?.family ?? ''}`.trim() || 'Unknown'),
      reason: enc.reasonCode?.[0]?.text ?? enc.type?.[0]?.text ?? 'Encounter',
      start: enc.period?.start ?? null,
      end: enc.period?.end ?? null,
      source: 'fixture',
      fixtureFile: file,
    });
    bundles.set(enc.id, bundle);
  }
  cache = { summaries, bundles };
  return cache;
}

export function listFixtures(): FixtureSummary[] {
  return loadAll().summaries;
}

export function getFixtureBundle(encounterId: string): Bundle | null {
  return loadAll().bundles.get(encounterId) ?? null;
}

export function getFixtureDossier(encounterId: string): EncounterDossier | null {
  const bundle = getFixtureBundle(encounterId);
  if (!bundle) return null;
  return dossierFromBundle(encounterId, bundle);
}
