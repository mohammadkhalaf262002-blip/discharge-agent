# Discharge Agent

AI-drafted discharge summaries, referral letters, follow-up tasks, and patient-friendly letters — built on **SMART on FHIR**, demoable with **zero API keys**.

🔗 **Live demo:** [discharge-agent-ten.vercel.app](https://discharge-agent-ten.vercel.app) — pick the NSTEMI fixture and click *Generate discharge*.

> **Drafts; clinician signs.** Synthetic data only in this demo. The agent never finalizes a document — a clinician reviews and signs everything.

## What it does

A clinician finishes an encounter, opens the dashboard, and clicks **Generate discharge**. In one round-trip the agent produces:

1. A **structured clinician discharge summary** (diagnoses, hospital course, meds, condition at discharge, follow-up, red flags).
2. A **referral decision** with one or more specialist referrals and a draft GP letter.
3. **Follow-up tasks** with categories and due-dates.
4. A **patient-friendly letter** in English, Turkish, or Arabic.

Optional: the clinician dictates additional context with the 🎙 **Dictate** button before generating. Audio is transcribed by **Whisper-large-v3 on Groq** and woven into the discharge summary alongside the FHIR data — without overriding it.

The clinician edits anything they want, then signs. On sign-off the app builds the matching FHIR resources (`DocumentReference`, `Communication`, `Task`) and — when writeback is enabled — pushes them back to the FHIR server. Everything lands in a JSONL audit log.

## Quick start

```bash
npm install
npm run dev
# open http://localhost:3000
```

The app boots with **Mock LLM** + offline Synthea-style fixtures. No credentials required for the demo.

To use a real LLM:

```bash
cp .env.example .env.local
# Add GROQ_API_KEY=... (free tier from https://console.groq.com)
npm run dev
```

To point at a real FHIR server:

```bash
# .env.local
FHIR_BASE_URL=https://hapi.fhir.org/baseR4
ENABLE_FHIR_WRITEBACK=true   # off by default; on writes documents back
```

## Smoke test

```bash
npm run smoke
```

Runs the full pipeline against every fixture and prints the discharge summary, referral decision, follow-ups, and the patient letter's first line. Validates the FHIR writeback resource shape.

## Architecture

```
Encounter "finished"
        │
        ▼
  buildEncounterDossier()
   (FHIR $everything →
    typed dossier:
    Patient + Encounter +
    Conditions, Meds,
    Procedures, Obs,
    Allergies, Reports)
        │
        ▼
  buildPatientBrief()
   (FHIR → flat plain-English brief
    that the LLM can read in <2k tokens)
        │
        ▼
  runDischargePipeline()  ── parallel ──┬──▶ ClinicianDischargeSummary (JSON)
                                        ├──▶ ReferralDecision         (JSON)
                                        ├──▶ FollowUpTasks            (JSON)
                                        └──▶ PatientLetter            (text, en|tr|ar)
        │
        ▼
  Clinician reviews + edits in dashboard
        │
        ▼
  Sign → buildDischargeDocumentReference + buildPatientLetterCommunication + buildFollowUpTasks
        │
        ▼
  FHIR client.create() each resource    (gated by ENABLE_FHIR_WRITEBACK)
  Audit log row appended (SQLite)
```

See [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) for the longer version, [`docs/SAFETY.md`](./docs/SAFETY.md) for what this prototype is and isn't, and [`docs/DEMO_SCRIPT.md`](./docs/DEMO_SCRIPT.md) for the 60-second LinkedIn demo shot list.

## Why this design

| Decision | Why |
| --- | --- |
| **Mock LLM provider as default** | The demo runs in zero-config mode for portfolio review. Swap to Groq with an API key. |
| **`LlmProvider` abstraction** | Real hospital deployment can't legally use Groq (no BAA, PHI on US inference). The abstraction lets you swap to Azure OpenAI / on-prem Llama without touching the agent code. |
| **Structured outputs validated by Zod** | LLMs drift. We never trust raw output — every JSON response is schema-validated before it touches the UI or FHIR writeback. |
| **Pipeline runs four LLM calls in parallel** | Latency. The four outputs are all functions of the same patient brief, so there is no reason to chain them. |
| **Patient brief, not raw FHIR, into the LLM** | Tokens, and code-system noise. SNOMED/LOINC/RxNorm codes burn tokens and rarely help the model write better prose. |
| **`ENABLE_FHIR_WRITEBACK` defaults off** | Writing to a public sandbox shouldn't be an accident. Demos that don't need writeback shouldn't pay for it. |
| **Direct in-process orchestration, not n8n** | Same DAG, simpler deploy. The pipeline is short enough that a workflow engine is overhead, not benefit. The four steps could be lifted into n8n nodes 1:1 if a hospital prefers. |

## Safety / scope

This is a **portfolio demo on synthetic data**. See [`docs/SAFETY.md`](./docs/SAFETY.md) for the boundaries — including why this prototype is not deployable to real PHI without a different LLM provider, BAA/DPA, formal validation, and (in most jurisdictions) regulatory review.

## Project layout

```
app/                    Next.js App Router routes + API
components/             React components for the dashboard
lib/
  config.ts             Env → typed config
  fhir/                 FHIR R4 client, types, dossier builder, fixtures
  llm/                  Provider abstraction (Mock + Groq)
  agent/                Prompts, schemas, extractors, pipeline, writeback
  audit/                SQLite audit log
data/fixtures/          Sample encounter bundles (NSTEMI + pneumonia)
scripts/                Smoke test, seed-hapi
docs/                   Architecture, prompts, safety notes
```
