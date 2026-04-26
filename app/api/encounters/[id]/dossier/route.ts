import { NextResponse } from 'next/server';
import { buildEncounterDossier } from '@/lib/fhir/bundle';
import { getFixtureDossier } from '@/lib/fhir/fixtures';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const fixture = getFixtureDossier(id);
  if (fixture) return NextResponse.json({ dossier: fixture, source: 'fixture' });

  try {
    const dossier = await buildEncounterDossier(id);
    return NextResponse.json({ dossier, source: 'live' });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to build dossier' },
      { status: 500 },
    );
  }
}
