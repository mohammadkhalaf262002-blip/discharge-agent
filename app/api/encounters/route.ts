import { NextResponse } from 'next/server';
import { FhirClient, FhirError } from '@/lib/fhir/client';
import type { Bundle, Encounter, Patient } from '@/lib/fhir/types';
import { listFixtures } from '@/lib/fhir/fixtures';

export const dynamic = 'force-dynamic';

interface EncounterRow {
  encounterId: string;
  patientName: string;
  reason: string;
  start: string | null;
  end: string | null;
  source: 'live' | 'fixture';
  fixtureFile?: string;
}

// Returns finished encounters from the configured FHIR server, plus any
// built-in fixtures so the demo always has something to click on even if
// the server is empty / offline.
export async function GET() {
  const rows: EncounterRow[] = [];

  const live = await fetchLiveFinishedEncounters().catch((err) => {
    console.warn('[encounters] live fetch failed:', err instanceof Error ? err.message : err);
    return [] as EncounterRow[];
  });
  rows.push(...live);

  for (const f of listFixtures()) {
    rows.push({ ...f });
  }

  return NextResponse.json({ encounters: rows });
}

async function fetchLiveFinishedEncounters(): Promise<EncounterRow[]> {
  const client = new FhirClient();
  let bundle: Bundle;
  try {
    bundle = await client.search('Encounter', {
      status: 'finished',
      _count: 10,
      _sort: '-date',
      _include: 'Encounter:patient',
    });
  } catch (err) {
    if (err instanceof FhirError) return [];
    throw err;
  }

  const resources = (bundle.entry ?? []).map((e) => e.resource).filter(Boolean);
  const patients = new Map<string, Patient>();
  for (const r of resources) {
    if (!r) continue;
    if (r.resourceType === 'Patient' && r.id) patients.set(r.id, r as Patient);
  }
  const out: EncounterRow[] = [];
  for (const r of resources) {
    if (!r || r.resourceType !== 'Encounter') continue;
    const enc = r as Encounter;
    const patientId = enc.subject?.reference?.split('/')[1] ?? '';
    const patient = patients.get(patientId);
    out.push({
      encounterId: enc.id ?? '',
      patientName:
        patient?.name?.[0]?.text ??
        (`${patient?.name?.[0]?.given?.join(' ') ?? ''} ${patient?.name?.[0]?.family ?? ''}`.trim() ||
          enc.subject?.display ||
          'Unknown'),
      reason: enc.reasonCode?.[0]?.text ?? enc.type?.[0]?.text ?? 'Encounter',
      start: enc.period?.start ?? null,
      end: enc.period?.end ?? null,
      source: 'live',
    });
  }
  return out.filter((e) => e.encounterId);
}
