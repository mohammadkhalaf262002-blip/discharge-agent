import Link from 'next/link';
import { listFixtures } from '@/lib/fhir/fixtures';
import { FhirClient, FhirError } from '@/lib/fhir/client';
import type { Bundle, Encounter, Patient } from '@/lib/fhir/types';

export const dynamic = 'force-dynamic';

interface Row {
  encounterId: string;
  patientName: string;
  reason: string;
  start: string | null;
  end: string | null;
  source: 'live' | 'fixture';
}

async function loadEncounters(): Promise<{ rows: Row[]; warnings: string[] }> {
  const warnings: string[] = [];
  const rows: Row[] = [];

  for (const f of listFixtures()) {
    rows.push({
      encounterId: f.encounterId,
      patientName: f.patientName,
      reason: f.reason,
      start: f.start,
      end: f.end,
      source: 'fixture',
    });
  }

  try {
    const client = new FhirClient();
    const bundle = await client.search('Encounter', {
      status: 'finished',
      _count: 10,
      _sort: '-date',
      _include: 'Encounter:patient',
    });
    const resources = (bundle.entry ?? []).map((e) => e.resource).filter(Boolean);
    const patients = new Map<string, Patient>();
    for (const r of resources) {
      if (!r) continue;
      if (r.resourceType === 'Patient' && r.id) patients.set(r.id, r as Patient);
    }
    for (const r of resources) {
      if (!r || r.resourceType !== 'Encounter') continue;
      const enc = r as Encounter;
      const patientId = enc.subject?.reference?.split('/')[1] ?? '';
      const patient = patients.get(patientId);
      rows.push({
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
  } catch (err) {
    warnings.push(
      err instanceof FhirError
        ? `Live FHIR server unreachable (${err.status}). Showing fixtures only.`
        : `Live FHIR fetch failed: ${err instanceof Error ? err.message : 'unknown error'}`,
    );
  }

  return { rows: rows.filter((r) => r.encounterId), warnings };
}

export default async function HomePage() {
  const { rows, warnings } = await loadEncounters();

  return (
    <div className="space-y-6">
      <section className="card space-y-2">
        <h1 className="text-2xl font-semibold">Finished encounters</h1>
        <p className="text-sm text-ink-800/70">
          Pick a finished encounter to draft a discharge summary. Built-in fixtures appear below
          alongside live encounters from your configured FHIR server.
        </p>
      </section>

      {warnings.map((w, i) => (
        <div key={i} className="card border-warn/30 bg-warn/5 text-sm text-warn">
          {w}
        </div>
      ))}

      <ul className="grid gap-3 md:grid-cols-2">
        {rows.length === 0 && (
          <li className="card text-sm text-ink-800/70">
            No encounters found. Add fixtures under <code>data/fixtures/</code> or point{' '}
            <code>FHIR_BASE_URL</code> at a server with finished encounters.
          </li>
        )}
        {rows.map((r) => (
          <li key={`${r.source}-${r.encounterId}`} className="card hover:border-clinical-500">
            <Link href={`/encounters/${encodeURIComponent(r.encounterId)}`} className="block space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-base font-semibold">{r.patientName}</span>
                <span className="pill">{r.source}</span>
              </div>
              <div className="text-sm text-ink-800/80">{r.reason}</div>
              <div className="text-xs text-ink-800/60">
                {r.start && new Date(r.start).toLocaleString()} {r.end ? '→ ' + new Date(r.end).toLocaleString() : ''}
              </div>
              <div className="text-xs font-mono text-ink-800/50">{r.encounterId}</div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
