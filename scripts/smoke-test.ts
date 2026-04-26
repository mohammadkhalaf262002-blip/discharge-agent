/* eslint-disable no-console */
// End-to-end smoke test: load each fixture, run the pipeline, print key
// fields. Uses the Mock provider unless GROQ_API_KEY is set.
//
// Run: npm run smoke

import { listFixtures, getFixtureDossier } from '../lib/fhir/fixtures';
import { runDischargePipeline } from '../lib/agent/pipeline';
import { buildDischargeDocumentReference, buildFollowUpTasks } from '../lib/agent/writeback';
import { getConfig } from '../lib/config';

async function main() {
  const cfg = getConfig();
  console.log(`[smoke] LLM provider: ${cfg.llmProvider}`);
  const fixtures = listFixtures();
  if (fixtures.length === 0) {
    console.error('[smoke] No fixtures found.');
    process.exit(1);
  }
  for (const f of fixtures) {
    console.log(`\n=== ${f.fixtureFile} :: ${f.patientName} ===`);
    const dossier = getFixtureDossier(f.encounterId);
    if (!dossier) throw new Error(`Failed to load dossier for ${f.encounterId}`);
    const t0 = Date.now();
    const result = await runDischargePipeline({ dossier });
    const ms = Date.now() - t0;
    console.log(`[smoke] generated in ${ms} ms`);
    console.log(`Primary diagnosis: ${result.clinicianSummary.primaryDiagnosis}`);
    console.log(`Discharge meds:    ${result.clinicianSummary.medicationsOnDischarge.length}`);
    console.log(`Referral needed:   ${result.referral.referralNeeded}`);
    console.log(`Follow-up tasks:   ${result.followUps.tasks.length}`);
    console.log(`Patient letter:    ${result.patientLetter.text.split('\n')[0]} …`);

    const doc = buildDischargeDocumentReference({
      encounterId: f.encounterId,
      patientId: dossier.patient.id ?? 'unknown',
      signedBy: 'Smoke Tester',
      signedAt: new Date().toISOString(),
      clinicianSummary: result.clinicianSummary,
      referral: result.referral,
      followUps: result.followUps,
      patientLetter: result.patientLetter,
    });
    if (doc.resourceType !== 'DocumentReference') throw new Error('writeback shape broken');
    const tasks = buildFollowUpTasks({
      encounterId: f.encounterId,
      patientId: dossier.patient.id ?? 'unknown',
      signedBy: 'Smoke Tester',
      signedAt: new Date().toISOString(),
      clinicianSummary: result.clinicianSummary,
      referral: result.referral,
      followUps: result.followUps,
      patientLetter: result.patientLetter,
    });
    console.log(`[smoke] would push ${1 + tasks.length} resources (DocumentReference + ${tasks.length} Tasks)`);
  }
  console.log('\n[smoke] OK');
}

main().catch((err) => {
  console.error('[smoke] FAILED', err);
  process.exit(1);
});
