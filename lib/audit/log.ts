import path from 'node:path';
import fs from 'node:fs';
import { getConfig } from '@/lib/config';

// Append-only JSONL audit log. One JSON object per line — every
// generation, sign-off, and writeback gets a line. Pure JS so it works
// in serverless deploys (Vercel) without native binaries.
//
// Vercel's runtime filesystem is read-only outside `/tmp`. We detect
// EROFS / EACCES on first write and transparently switch to `/tmp` for
// the rest of the process. This is intentionally lossy across cold
// starts — the demo doesn't need durable audit; production would ship
// to a real audit store (CloudWatch, Datadog, the EHR's own audit log).
//
// Trade-off vs SQLite: no indexed queries. For the demo's "last 100 entries
// for this encounter" path, an O(n) scan over a small file is fine.

export type AuditEvent = 'generated' | 'viewed' | 'edited' | 'signed' | 'writeback' | 'error';

export interface AuditEntry {
  timestamp: string;
  encounterId: string;
  patientId: string | null;
  event: AuditEvent;
  llmProvider: string;
  llmModel: string | null;
  totalLatencyMs: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  user: string | null;
  payload: string;
}

let activePath: string | null = null;

function isReadOnlyError(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException)?.code;
  return code === 'EROFS' || code === 'EACCES' || code === 'EPERM';
}

function tmpFallback(file: string): string {
  return path.join('/tmp', path.basename(file));
}

function resolveLogPath(): string {
  if (activePath) return activePath;
  activePath = path.resolve(getConfig().auditLogPath);
  return activePath;
}

function tryAppend(file: string, line: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, line, 'utf-8');
}

export function appendAudit(entry: Omit<AuditEntry, 'timestamp'> & { timestamp?: string }): AuditEntry {
  const row: AuditEntry = { ...entry, timestamp: entry.timestamp ?? new Date().toISOString() };
  const line = JSON.stringify(row) + '\n';
  let file = resolveLogPath();
  try {
    tryAppend(file, line);
  } catch (err) {
    if (!isReadOnlyError(err)) throw err;
    // Read-only FS (Vercel etc.) — fall back to /tmp for the rest of
    // this lambda's lifetime.
    file = tmpFallback(file);
    activePath = file;
    tryAppend(file, line);
  }
  return row;
}

export function listAudit(encounterId?: string, limit = 200): AuditEntry[] {
  const file = resolveLogPath();
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, 'utf-8').split('\n').filter(Boolean);
  const rows: AuditEntry[] = [];
  for (let i = lines.length - 1; i >= 0 && rows.length < limit; i--) {
    try {
      const row = JSON.parse(lines[i]) as AuditEntry;
      if (encounterId && row.encounterId !== encounterId) continue;
      rows.push(row);
    } catch {
      /* skip corrupt line */
    }
  }
  return rows;
}
