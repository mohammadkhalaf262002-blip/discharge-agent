# Architecture

## Boundaries

```
+------------------------+         +-----------------------+
|  FHIR R4 server        |◀────────│  buildEncounterDossier|
|  (HAPI / Epic / Cerner)|         │  (lib/fhir/bundle.ts) |
+------------------------+         +----------┬------------+
                                              │
                                              ▼
                                   +-----------------------+
                                   │  PatientBrief         │
                                   │  (lib/agent/extractors│
                                   │   .ts) — flat, plain  │
                                   │   English, ~1.5k tok  │
                                   +----------┬------------+
                                              │
                                              ▼
                          +-------------------+-------------------+
                          │  runDischargePipeline (parallel)      │
                          │                                       │
                          │  ┌──────────────┐  ┌────────────────┐ │
                          │  │ Clinician    │  │ Referral       │ │
                          │  │ summary JSON │  │ decision JSON  │ │
                          │  └──────────────┘  └────────────────┘ │
                          │  ┌──────────────┐  ┌────────────────┐ │
                          │  │ Follow-up    │  │ Patient letter │ │
                          │  │ tasks JSON   │  │ (text, en|tr|ar│ │
                          │  └──────────────┘  └────────────────┘ │
                          │                                       │
                          │  Each JSON output → Zod-validated     │
                          +-------------------┬-------------------+
                                              │
                                              ▼
                                   +-----------------------+
                                   │  Clinician reviews +  │
                                   │  edits in dashboard   │
                                   +----------┬------------+
                                              │ Sign
                                              ▼
                          +-------------------+-------------------+
                          │  buildDischargeDocumentReference      │
                          │  buildPatientLetterCommunication      │
                          │  buildFollowUpTasks                   │
                          +-------------------┬-------------------+
                                              │ FhirClient.create() each
                                              │ (gated: ENABLE_FHIR_WRITEBACK)
                                              ▼
                          +-----------------------+   +-----------+
                          │  FHIR server          │   │ Audit log │
                          │  (DocumentReference,  │   │ (SQLite)  │
                          │   Communication, Task)│   │           │
                          +-----------------------+   +-----------+
```

## File map

| Path | Role |
| --- | --- |
| `lib/config.ts` | Reads env once. `getLlm()` and `FhirClient` both go through it. |
| `lib/fhir/client.ts` | Thin REST + JSON FHIR client. No SDK. |
| `lib/fhir/bundle.ts` | `Encounter/$everything` → typed `EncounterDossier`. Falls back to per-type search if `$everything` returns 404. |
| `lib/fhir/fixtures.ts` | Loads `data/fixtures/*.json` into in-memory dossiers. Used by the demo when no live server is reachable. |
| `lib/llm/provider.ts` | The single interface every provider implements. |
| `lib/llm/groq.ts` | Groq OpenAI-compatible provider. JSON mode + Zod validation. |
| `lib/llm/mock.ts` | Deterministic stand-in. Reads the structured brief out of the prompt and emits schema-shaped output, plus EN / TR / AR patient letters. |
| `lib/agent/extractors.ts` | FHIR resources → `PatientBrief`. Picks key vitals + labs, drops resolved conditions, formats med dosage strings. |
| `lib/agent/prompts.ts` | The four prompts + schema hints. Clinical guardrails live here. |
| `lib/agent/schemas.ts` | Zod schemas for the three structured outputs. |
| `lib/agent/pipeline.ts` | Runs the four LLM calls in parallel, traces latency + tokens. |
| `lib/agent/writeback.ts` | Builds the FHIR resources we'd push on sign-off. Pure builders + a thin `postSignedBundle()`. |
| `lib/audit/log.ts` | SQLite append-only audit log (`generated`, `signed`, `writeback`, `error`). |
| `app/api/encounters/route.ts` | List finished encounters (live + fixtures). |
| `app/api/encounters/[id]/dossier/route.ts` | Return one dossier as JSON. |
| `app/api/discharge/generate/route.ts` | POST → run pipeline. |
| `app/api/discharge/sign/route.ts` | POST → build resources, optionally writeback. |
| `app/api/audit/route.ts` | List audit entries. |
| `app/page.tsx` | Encounter list UI. |
| `app/encounters/[id]/page.tsx` | Patient header + bundle viewer + agent panel. |
| `components/DischargeAgent.tsx` | Generate / edit / sign UI for the four agent outputs. |
| `scripts/smoke-test.ts` | Run pipeline against every fixture. CI-friendly. |
| `scripts/seed-hapi.ts` | Push fixtures to a HAPI server so live mode has data. |

## Why parallel, not chained

The original spec described a chain (clinician summary → patient-friendly version of that summary → referral letter from same). We don't do that. Reasons:

1. **Latency.** Chaining four 8-second calls is 32 seconds. Running them in parallel is 8.
2. **Provenance.** The patient letter should be grounded in the *patient brief* — the same structured data the clinician summary is grounded in — not in a paraphrase of the clinician summary. Otherwise hallucinations compound.
3. **Editability.** If the clinician edits the clinician summary, the patient letter doesn't have to be regenerated. They're independent artifacts.

## Why a `PatientBrief` instead of raw FHIR

Raw FHIR is verbose. A typical inpatient encounter Bundle is 60-150 KB; most of that is code system metadata (`http://snomed.info/sct`, `http://loinc.org`, `urn:oid:...`) that an LLM never benefits from. The brief is ~2 KB and reads like a chart summary.

We deliberately don't lose data here — the brief is for the LLM, but the dashboard always renders the dossier + brief side-by-side, so a clinician can verify the brief faithfully reflects the underlying FHIR.

## Provider swap path (production)

`LlmProvider` is the seam. To deploy to real PHI:

1. Add `lib/llm/azure-openai.ts` (or `vertex.ts`, `bedrock.ts`, on-prem Llama) implementing the same interface.
2. Sign a BAA / DPA with that provider.
3. Switch `LLM_PROVIDER` env, redeploy.
4. The agent code (`pipeline.ts`, `prompts.ts`) does not change.

## n8n parity

The pipeline is four independent LLM calls reading the same brief. Each call is a single n8n node. The orchestration is a fan-out (no chaining), so the n8n graph is one trigger → four parallel nodes → one merge. We chose in-process orchestration for the demo because:

- It is testable in `npm run smoke` without standing up an n8n instance.
- Latency is the same.
- Deployment is one app, not two.

If a buyer wants the n8n version, the four prompts in `lib/agent/prompts.ts` and the four Zod schemas in `lib/agent/schemas.ts` port over directly.
