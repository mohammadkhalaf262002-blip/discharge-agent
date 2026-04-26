import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buildEncounterDossier } from '@/lib/fhir/bundle';
import { getFixtureDossier } from '@/lib/fhir/fixtures';
import { PatientHeader } from '@/components/PatientHeader';
import { BundleViewer } from '@/components/BundleViewer';
import { DischargeAgent } from '@/components/DischargeAgent';

export const dynamic = 'force-dynamic';

export default async function EncounterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let dossier = getFixtureDossier(id);
  if (!dossier) {
    try {
      dossier = await buildEncounterDossier(id);
    } catch {
      /* fall through to notFound */
    }
  }
  if (!dossier) return notFound();

  const lang = guessLanguage(dossier.patient.communication);
  const dictationPrompt = buildDictationPrompt(dossier);

  return (
    <div className="space-y-5">
      <Link href="/" className="inline-block text-sm text-clinical-500 hover:underline">
        ← All encounters
      </Link>
      <PatientHeader dossier={dossier} />
      <DischargeAgent
        encounterId={id}
        patientId={dossier.patient.id ?? ''}
        defaultLanguage={lang}
        dictationPrompt={dictationPrompt}
      />
      <BundleViewer dossier={dossier} />
    </div>
  );
}

// Whisper accepts a free-text prompt that biases recognition toward
// specific terminology. Feeding the patient's diagnoses + medications
// dramatically improves accuracy on drug names like "Apixaban" and
// "Atorvastatin" that consumer ASR mangles.
function buildDictationPrompt(dossier: import('@/lib/fhir/types').EncounterDossier): string {
  const dx = dossier.conditions
    .map((c) => c.code?.text ?? c.code?.coding?.[0]?.display)
    .filter(Boolean)
    .slice(0, 8);
  const meds = dossier.medicationRequests
    .map((m) => m.medicationCodeableConcept?.text ?? m.medicationReference?.display)
    .filter(Boolean)
    .slice(0, 12);
  return `Discharge summary dictation. Diagnoses: ${dx.join('; ') || 'unspecified'}. Medications: ${meds.join('; ') || 'none documented'}.`;
}

function guessLanguage(comm: { language?: { coding?: { code?: string }[] }; preferred?: boolean }[] | undefined): 'en' | 'tr' | 'ar' {
  const pref = comm?.find((c) => c.preferred) ?? comm?.[0];
  const code = pref?.language?.coding?.[0]?.code?.toLowerCase() ?? '';
  if (code.startsWith('tr')) return 'tr';
  if (code.startsWith('ar')) return 'ar';
  return 'en';
}
