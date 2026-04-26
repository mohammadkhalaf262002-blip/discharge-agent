'use client';

import { useState } from 'react';
import type {
  ClinicianDischargeSummary,
  FollowUpTasks,
  ReferralDecision,
} from '@/lib/agent/schemas';
import { Dictate } from './Dictate';

export interface PipelineResponse {
  encounterId: string;
  patient: { id: string | null; displayName: string; preferredLanguage: string | null };
  brief: unknown;
  clinicianSummary: ClinicianDischargeSummary;
  referral: ReferralDecision;
  followUps: FollowUpTasks;
  patientLetter: { language: 'en' | 'tr' | 'ar'; text: string };
  trace: { stage: string; model: string; latencyMs: number; promptTokens?: number; completionTokens?: number }[];
  totalLatencyMs: number;
}

interface Props {
  encounterId: string;
  patientId: string;
  defaultLanguage: 'en' | 'tr' | 'ar';
  // Free-form hint to bias Whisper spelling toward this patient's
  // diagnoses / medications. Computed from the dossier on the server.
  dictationPrompt?: string;
}

export function DischargeAgent({ encounterId, patientId, defaultLanguage, dictationPrompt }: Props) {
  const [language, setLanguage] = useState<'en' | 'tr' | 'ar'>(defaultLanguage);
  const [clinicianNotes, setClinicianNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PipelineResponse | null>(null);
  const [editing, setEditing] = useState<{
    clinicianSummary?: ClinicianDischargeSummary;
    referral?: ReferralDecision;
    followUps?: FollowUpTasks;
    letter?: string;
  }>({});
  const [signed, setSigned] = useState<{
    signedAt: string;
    writebackEnabled: boolean;
    writeError: string | null;
  } | null>(null);
  const [signedBy, setSignedBy] = useState('Dr. Reviewer');

  async function generate() {
    setLoading(true);
    setError(null);
    setSigned(null);
    setResult(null);
    setEditing({});
    try {
      const res = await fetch('/api/discharge/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          encounterId,
          patientLanguage: language,
          clinicianNotes: clinicianNotes.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Pipeline failed: ${res.status}`);
      }
      const data = (await res.json()) as PipelineResponse;
      setResult(data);
      setEditing({
        clinicianSummary: data.clinicianSummary,
        referral: data.referral,
        followUps: data.followUps,
        letter: data.patientLetter.text,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pipeline failed');
    } finally {
      setLoading(false);
    }
  }

  async function sign() {
    if (!result || !editing.clinicianSummary || !editing.referral || !editing.followUps) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/discharge/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          encounterId,
          patientId,
          signedBy,
          clinicianSummary: editing.clinicianSummary,
          referral: editing.referral,
          followUps: editing.followUps,
          patientLetter: { language: result.patientLetter.language, text: editing.letter ?? '' },
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Sign failed: ${res.status}`);
      }
      const data = await res.json();
      setSigned({ signedAt: data.signedAt, writebackEnabled: data.writebackEnabled, writeError: data.writeError });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Discharge agent</h2>
          <p className="text-xs text-ink-800/60">
            Drafts; clinician signs. Synthetic data only.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="label">Patient language</label>
          <select
            className="rounded border border-ink-100 bg-white px-2 py-1 text-sm"
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'tr' | 'ar')}
            disabled={loading}
          >
            <option value="en">English</option>
            <option value="tr">Türkçe</option>
            <option value="ar">العربية</option>
          </select>
          <button className="btn-primary" onClick={generate} disabled={loading}>
            {loading ? 'Working…' : result ? 'Regenerate' : 'Generate discharge'}
          </button>
        </div>
      </header>

      <div className="rounded border border-ink-100 bg-ink-50 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="label">Clinician dictation (optional)</span>
          <span className="text-xs text-ink-800/60">Ground truth alongside FHIR — woven into the discharge summary.</span>
        </div>
        <Dictate
          value={clinicianNotes}
          onChange={setClinicianNotes}
          prompt={dictationPrompt}
          language={language}
        />
      </div>

      {error && <div className="rounded border border-bad/30 bg-bad/5 p-3 text-sm text-bad">{error}</div>}

      {result && editing.clinicianSummary && editing.referral && editing.followUps && (
        <div className="space-y-4">
          <TraceStrip total={result.totalLatencyMs} trace={result.trace} />
          <ClinicianSummaryEditor
            value={editing.clinicianSummary}
            onChange={(v) => setEditing((e) => ({ ...e, clinicianSummary: v }))}
          />
          <ReferralEditor
            value={editing.referral}
            onChange={(v) => setEditing((e) => ({ ...e, referral: v }))}
          />
          <FollowUpEditor
            value={editing.followUps}
            onChange={(v) => setEditing((e) => ({ ...e, followUps: v }))}
          />
          <PatientLetterEditor
            language={result.patientLetter.language}
            value={editing.letter ?? ''}
            onChange={(v) => setEditing((e) => ({ ...e, letter: v }))}
          />
          <SignBar
            signedBy={signedBy}
            onSignedByChange={setSignedBy}
            onSign={sign}
            disabled={loading}
            signed={signed}
          />
        </div>
      )}
    </section>
  );
}

function TraceStrip({ total, trace }: { total: number; trace: PipelineResponse['trace'] }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded border border-ink-100 bg-ink-50 px-3 py-2 text-xs">
      <span className="font-semibold">Generated in {total} ms</span>
      <span className="text-ink-800/50">·</span>
      {trace.map((t, i) => (
        <span key={i} className="pill">
          {t.stage}: {t.latencyMs}ms · {t.model}
        </span>
      ))}
    </div>
  );
}

function ClinicianSummaryEditor({
  value,
  onChange,
}: {
  value: ClinicianDischargeSummary;
  onChange: (v: ClinicianDischargeSummary) => void;
}) {
  return (
    <div className="space-y-3 rounded border border-ink-100 p-4">
      <h3 className="font-semibold">Clinician discharge summary</h3>
      <Field label="Chief complaint" value={value.chiefComplaint} onChange={(v) => onChange({ ...value, chiefComplaint: v })} />
      <FieldArea label="Hospital course" value={value.hospitalCourse} onChange={(v) => onChange({ ...value, hospitalCourse: v })} />
      <Field label="Primary diagnosis" value={value.primaryDiagnosis} onChange={(v) => onChange({ ...value, primaryDiagnosis: v })} />
      <FieldList label="Secondary diagnoses" value={value.secondaryDiagnoses} onChange={(v) => onChange({ ...value, secondaryDiagnoses: v })} />
      <FieldArea label="Significant findings" value={value.significantFindings} onChange={(v) => onChange({ ...value, significantFindings: v })} />
      <FieldList label="Procedures performed" value={value.proceduresPerformed} onChange={(v) => onChange({ ...value, proceduresPerformed: v })} />
      <div>
        <div className="label mb-1">Medications on discharge</div>
        <div className="space-y-2">
          {value.medicationsOnDischarge.map((m, i) => (
            <div key={i} className="flex gap-2">
              <input
                className="flex-1 rounded border border-ink-100 px-2 py-1 text-sm"
                value={m.name}
                onChange={(e) => {
                  const next = [...value.medicationsOnDischarge];
                  next[i] = { ...next[i], name: e.target.value };
                  onChange({ ...value, medicationsOnDischarge: next });
                }}
              />
              <input
                className="flex-[2] rounded border border-ink-100 px-2 py-1 text-sm"
                value={m.instructions}
                onChange={(e) => {
                  const next = [...value.medicationsOnDischarge];
                  next[i] = { ...next[i], instructions: e.target.value };
                  onChange({ ...value, medicationsOnDischarge: next });
                }}
              />
              <button
                className="btn-ghost"
                onClick={() => {
                  const next = value.medicationsOnDischarge.filter((_, j) => j !== i);
                  onChange({ ...value, medicationsOnDischarge: next });
                }}
              >
                ×
              </button>
            </div>
          ))}
          <button
            className="btn-ghost"
            onClick={() =>
              onChange({
                ...value,
                medicationsOnDischarge: [...value.medicationsOnDischarge, { name: '', instructions: '' }],
              })
            }
          >
            + Add medication
          </button>
        </div>
      </div>
      <FieldList label="Allergies" value={value.allergies} onChange={(v) => onChange({ ...value, allergies: v })} />
      <Field label="Discharge condition" value={value.dischargeCondition} onChange={(v) => onChange({ ...value, dischargeCondition: v })} />
      <FieldList label="Follow-up instructions" value={value.followUpInstructions} onChange={(v) => onChange({ ...value, followUpInstructions: v })} />
      <FieldList label="Red flags" value={value.redFlags} onChange={(v) => onChange({ ...value, redFlags: v })} />
    </div>
  );
}

function ReferralEditor({ value, onChange }: { value: ReferralDecision; onChange: (v: ReferralDecision) => void }) {
  return (
    <div className="space-y-3 rounded border border-ink-100 p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Referrals</h3>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.referralNeeded}
            onChange={(e) => onChange({ ...value, referralNeeded: e.target.checked })}
          />
          Referral needed
        </label>
      </div>
      <div className="space-y-2">
        {value.referrals.map((r, i) => (
          <div key={i} className="grid gap-2 md:grid-cols-[1fr_2fr_auto_auto]">
            <input
              className="rounded border border-ink-100 px-2 py-1 text-sm"
              value={r.specialty}
              onChange={(e) => {
                const next = [...value.referrals];
                next[i] = { ...next[i], specialty: e.target.value };
                onChange({ ...value, referrals: next });
              }}
            />
            <input
              className="rounded border border-ink-100 px-2 py-1 text-sm"
              value={r.reason}
              onChange={(e) => {
                const next = [...value.referrals];
                next[i] = { ...next[i], reason: e.target.value };
                onChange({ ...value, referrals: next });
              }}
            />
            <select
              className="rounded border border-ink-100 px-2 py-1 text-sm"
              value={r.urgency}
              onChange={(e) => {
                const next = [...value.referrals];
                next[i] = { ...next[i], urgency: e.target.value as ReferralDecision['referrals'][number]['urgency'] };
                onChange({ ...value, referrals: next });
              }}
            >
              <option value="routine">routine</option>
              <option value="soon">soon</option>
              <option value="urgent">urgent</option>
            </select>
            <button
              className="btn-ghost"
              onClick={() => onChange({ ...value, referrals: value.referrals.filter((_, j) => j !== i) })}
            >
              ×
            </button>
          </div>
        ))}
        <button
          className="btn-ghost"
          onClick={() =>
            onChange({
              ...value,
              referrals: [...value.referrals, { specialty: '', reason: '', urgency: 'routine' }],
            })
          }
        >
          + Add referral
        </button>
      </div>
      {value.gpLetter && (
        <div className="space-y-2 rounded bg-ink-50 p-3">
          <div className="label">GP letter</div>
          <Field
            label="Addressed to"
            value={value.gpLetter.addressedTo}
            onChange={(v) =>
              onChange({ ...value, gpLetter: { ...value.gpLetter!, addressedTo: v } })
            }
          />
          <FieldArea
            label="Summary"
            value={value.gpLetter.summary}
            onChange={(v) => onChange({ ...value, gpLetter: { ...value.gpLetter!, summary: v } })}
          />
          <FieldList
            label="Requested actions"
            value={value.gpLetter.requestedActions}
            onChange={(v) =>
              onChange({ ...value, gpLetter: { ...value.gpLetter!, requestedActions: v } })
            }
          />
        </div>
      )}
    </div>
  );
}

function FollowUpEditor({ value, onChange }: { value: FollowUpTasks; onChange: (v: FollowUpTasks) => void }) {
  return (
    <div className="space-y-3 rounded border border-ink-100 p-4">
      <h3 className="font-semibold">Follow-up tasks</h3>
      <div className="space-y-2">
        {value.tasks.map((t, i) => (
          <div key={i} className="grid gap-2 md:grid-cols-[2fr_auto_auto_2fr_auto]">
            <input
              className="rounded border border-ink-100 px-2 py-1 text-sm"
              value={t.title}
              onChange={(e) => {
                const next = [...value.tasks];
                next[i] = { ...next[i], title: e.target.value };
                onChange({ tasks: next });
              }}
            />
            <input
              type="number"
              min={0}
              className="w-24 rounded border border-ink-100 px-2 py-1 text-sm"
              value={t.dueWithinDays}
              onChange={(e) => {
                const next = [...value.tasks];
                next[i] = { ...next[i], dueWithinDays: Number(e.target.value) };
                onChange({ tasks: next });
              }}
            />
            <select
              className="rounded border border-ink-100 px-2 py-1 text-sm"
              value={t.category}
              onChange={(e) => {
                const next = [...value.tasks];
                next[i] = { ...next[i], category: e.target.value as FollowUpTasks['tasks'][number]['category'] };
                onChange({ tasks: next });
              }}
            >
              {['appointment', 'lab', 'imaging', 'medication', 'education', 'other'].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              className="rounded border border-ink-100 px-2 py-1 text-sm"
              placeholder="notes"
              value={t.notes ?? ''}
              onChange={(e) => {
                const next = [...value.tasks];
                next[i] = { ...next[i], notes: e.target.value };
                onChange({ tasks: next });
              }}
            />
            <button
              className="btn-ghost"
              onClick={() => onChange({ tasks: value.tasks.filter((_, j) => j !== i) })}
            >
              ×
            </button>
          </div>
        ))}
        <button
          className="btn-ghost"
          onClick={() =>
            onChange({
              tasks: [...value.tasks, { title: '', dueWithinDays: 7, category: 'appointment' }],
            })
          }
        >
          + Add task
        </button>
      </div>
    </div>
  );
}

function PatientLetterEditor({
  language,
  value,
  onChange,
}: {
  language: 'en' | 'tr' | 'ar';
  value: string;
  onChange: (v: string) => void;
}) {
  const dir = language === 'ar' ? 'rtl' : 'ltr';
  return (
    <div className="space-y-2 rounded border border-ink-100 p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Patient-friendly letter ({language})</h3>
      </div>
      <textarea
        dir={dir}
        rows={14}
        className="w-full rounded border border-ink-100 px-3 py-2 font-sans text-sm leading-relaxed"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function SignBar({
  signedBy,
  onSignedByChange,
  onSign,
  disabled,
  signed,
}: {
  signedBy: string;
  onSignedByChange: (v: string) => void;
  onSign: () => void;
  disabled: boolean;
  signed: { signedAt: string; writebackEnabled: boolean; writeError: string | null } | null;
}) {
  return (
    <div className="rounded border border-clinical-500/40 bg-clinical-500/5 p-4">
      {signed ? (
        <div className="text-sm">
          <div className="font-semibold text-ok">Signed at {new Date(signed.signedAt).toLocaleString()}</div>
          <div className="text-ink-800/70">
            FHIR writeback: {signed.writebackEnabled ? (signed.writeError ? `failed (${signed.writeError})` : 'pushed') : 'disabled in config'}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <label className="label">Signing as</label>
          <input
            className="flex-1 rounded border border-ink-100 px-2 py-1 text-sm"
            value={signedBy}
            onChange={(e) => onSignedByChange(e.target.value)}
          />
          <button className="btn-primary" onClick={onSign} disabled={disabled}>
            Sign &amp; finalize
          </button>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div className="label mb-1">{label}</div>
      <input
        className="w-full rounded border border-ink-100 px-2 py-1 text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function FieldArea({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div className="label mb-1">{label}</div>
      <textarea
        rows={3}
        className="w-full rounded border border-ink-100 px-2 py-1 text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function FieldList({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <div>
      <div className="label mb-1">{label}</div>
      <div className="space-y-1">
        {value.map((item, i) => (
          <div key={i} className="flex gap-2">
            <input
              className="flex-1 rounded border border-ink-100 px-2 py-1 text-sm"
              value={item}
              onChange={(e) => {
                const next = [...value];
                next[i] = e.target.value;
                onChange(next);
              }}
            />
            <button
              className="btn-ghost"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </div>
        ))}
        <button className="btn-ghost" onClick={() => onChange([...value, ''])}>
          + Add
        </button>
      </div>
    </div>
  );
}
