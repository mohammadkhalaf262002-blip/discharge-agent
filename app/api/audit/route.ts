import { NextResponse } from 'next/server';
import { listAudit } from '@/lib/audit/log';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const encounterId = url.searchParams.get('encounterId') ?? undefined;
  const entries = listAudit(encounterId, 100);
  return NextResponse.json({ entries });
}
