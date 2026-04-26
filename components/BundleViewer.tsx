'use client';

import { useState } from 'react';
import type { EncounterDossier } from '@/lib/fhir/types';

export function BundleViewer({ dossier }: { dossier: EncounterDossier }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="card space-y-3">
      <header className="flex items-center justify-between">
        <h2 className="text-base font-semibold">FHIR resources</h2>
        <button className="btn-ghost" onClick={() => setOpen((v) => !v)}>
          {open ? 'Hide' : 'Show raw'}
        </button>
      </header>
      <div className="grid gap-3 md:grid-cols-2">
        <ResourceList title="Conditions" items={dossier.conditions.map((c) => c.code?.text ?? c.code?.coding?.[0]?.display ?? c.id ?? '?')} />
        <ResourceList title="Medications" items={dossier.medicationRequests.map((m) => m.medicationCodeableConcept?.text ?? m.medicationReference?.display ?? '?')} />
        <ResourceList title="Procedures" items={dossier.procedures.map((p) => p.code?.text ?? p.code?.coding?.[0]?.display ?? '?')} />
        <ResourceList title="Allergies" items={dossier.allergies.map((a) => a.code?.text ?? '?')} />
        <ResourceList title="Observations" items={dossier.observations.slice(0, 8).map((o) => o.code?.text ?? o.code?.coding?.[0]?.display ?? '?')} />
        <ResourceList title="Diagnostic reports" items={dossier.diagnosticReports.map((r) => r.code?.text ?? '?')} />
      </div>
      {open && (
        <pre className="max-h-72 overflow-auto rounded bg-ink-900 p-3 text-[11px] leading-tight text-ink-50">
          {JSON.stringify(dossier, null, 2)}
        </pre>
      )}
    </section>
  );
}

function ResourceList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <div className="label mb-1">{title}</div>
      {items.length === 0 ? (
        <div className="text-sm text-ink-800/50">None.</div>
      ) : (
        <ul className="space-y-0.5 text-sm">
          {items.map((it, i) => (
            <li key={i} className="truncate">
              • {it}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
