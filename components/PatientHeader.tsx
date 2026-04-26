import type { EncounterDossier } from '@/lib/fhir/types';

export function PatientHeader({ dossier }: { dossier: EncounterDossier }) {
  const name = dossier.patient.name?.[0];
  const display =
    name?.text ?? (`${(name?.given ?? []).join(' ')} ${name?.family ?? ''}`.trim() || 'Patient');
  const birth = dossier.patient.birthDate;
  const age = birth ? computeAge(birth) : null;
  const reason = dossier.encounter.reasonCode?.[0]?.text ?? dossier.encounter.type?.[0]?.text;
  const start = dossier.encounter.period?.start;
  const end = dossier.encounter.period?.end;

  return (
    <section className="card space-y-2">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">{display}</h1>
          <div className="text-sm text-ink-800/70">
            {age !== null && <span className="mr-2">{age}y</span>}
            {dossier.patient.gender && <span className="mr-2">{dossier.patient.gender}</span>}
            {birth && <span className="text-ink-800/60">DOB {birth}</span>}
          </div>
        </div>
        <div className="text-right text-sm">
          <div className="font-medium">{reason ?? 'Encounter'}</div>
          <div className="text-xs text-ink-800/60">
            {start && new Date(start).toLocaleString()}
            {end ? ' → ' + new Date(end).toLocaleString() : ''}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <span className="pill">{dossier.conditions.length} conditions</span>
        <span className="pill">{dossier.medicationRequests.length} medications</span>
        <span className="pill">{dossier.procedures.length} procedures</span>
        <span className="pill">{dossier.allergies.length} allergies</span>
        <span className="pill">{dossier.observations.length} observations</span>
        <span className="pill">{dossier.diagnosticReports.length} reports</span>
      </div>
    </section>
  );
}

function computeAge(birthDate: string): number | null {
  const dob = new Date(birthDate);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return age;
}
