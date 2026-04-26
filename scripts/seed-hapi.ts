/* eslint-disable no-console */
// Optional: push the local fixtures up to a HAPI FHIR server so you can
// drive the demo end-to-end against a real REST server.
//
// Usage:
//   FHIR_BASE_URL=https://hapi.fhir.org/baseR4 npm run seed:hapi

import { listFixtures, getFixtureBundle } from '../lib/fhir/fixtures';
import { FhirClient } from '../lib/fhir/client';
import type { Bundle, FhirResource } from '../lib/fhir/types';

async function main() {
  const client = new FhirClient();
  const fixtures = listFixtures();
  for (const f of fixtures) {
    const bundle = getFixtureBundle(f.encounterId);
    if (!bundle) continue;
    console.log(`\n=== seeding ${f.fixtureFile} ===`);
    for (const entry of bundle.entry ?? []) {
      const r = entry.resource as FhirResource | undefined;
      if (!r?.resourceType) continue;
      try {
        const created = await client.create(r);
        console.log(` + ${r.resourceType}/${(created as { id?: string }).id ?? '?'}`);
      } catch (err) {
        console.error(` ! ${r.resourceType} failed:`, err instanceof Error ? err.message : err);
      }
    }
    void (bundle satisfies Bundle);
  }
}

main().catch((err) => {
  console.error('seed failed', err);
  process.exit(1);
});
