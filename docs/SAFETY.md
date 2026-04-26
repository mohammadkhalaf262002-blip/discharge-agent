# Safety & scope

This is a **portfolio / pilot demo on synthetic data**. Read this before showing it to a hospital.

## What this prototype is

- An end-to-end SMART-on-FHIR-style agent that drafts discharge documents, validated by Zod schemas, with a human-in-the-loop sign-off step.
- A demo runnable with **zero credentials** (Mock LLM + offline Synthea-style fixtures).
- An architectural seam (`LlmProvider`) that lets a real deployment swap the inference backend without touching the agent code.

## What this prototype is *not*

- It is **not** validated for real patient data. The fixtures in `data/fixtures/` are synthetic and clinically simplified.
- It is **not** a regulated medical device. Discharge content sits adjacent to "clinical decision support" and in many jurisdictions (FDA, EU MDR, UK MHRA, Turkey MoH) becomes a regulated device when it influences clinical decisions without a clinician fully reviewing every word. We mitigate this with a hard "drafts; clinician signs" workflow — every output is editable, no resource is written back without an explicit sign-off click — but a real deployment would still need formal regulatory review.
- It is **not** safe to use with the default `LLM_PROVIDER=groq`. Groq does not currently sign BAAs and inference happens on US infrastructure, which is incompatible with KVKK + GDPR + HIPAA for real PHI. The Groq path is for portfolio demos on synthetic data only.
- It is **not** safe to deploy against a public FHIR sandbox containing real patients. The default `FHIR_BASE_URL` (`https://hapi.fhir.org/baseR4`) is a public, multi-tenant test server.

## Guardrails that *are* in place

| Guardrail | Where |
| --- | --- |
| Clinician guardrail in every prompt — "do not invent data, write 'Not documented' if unknown, never speculate" | `lib/agent/prompts.ts` |
| Zod-validated structured outputs; LLM drift fails closed | `lib/agent/schemas.ts`, `lib/llm/groq.ts` |
| `ENABLE_FHIR_WRITEBACK=false` by default; the demo never writes to a server unless explicitly enabled | `lib/config.ts`, `app/api/discharge/sign/route.ts` |
| Audit log captures `generated`, `signed`, `writeback`, `error` for every encounter | `lib/audit/log.ts` |
| `SignedBy` is required on the sign endpoint and persisted in the audit row | `app/api/discharge/sign/route.ts` |
| Generated documents include the disclosure "AI-drafted ... reviewed and signed by clinician" in `DocumentReference.description` | `lib/agent/writeback.ts` |
| The clinician summary, referral, follow-ups, and patient letter are all editable in the dashboard before sign-off | `components/DischargeAgent.tsx` |

## What a real deployment needs that this demo does not have

1. **A BAA-covered LLM provider** (Azure OpenAI, AWS Bedrock with HIPAA-eligible setup, on-prem Llama, etc.).
2. **A signed Provenance resource** for each generated document, capturing model name, model version, prompt hash, and signer.
3. **A formal validation set** of N real (or de-identified) discharges with clinician-graded outputs, measuring hallucination rate, omission rate, and medication-reconciliation accuracy. Without this you cannot quantify safety.
4. **Medication reconciliation cross-check** against the patient's pre-admission med list — drug-drug interaction screening, dose-range warnings. The current pipeline copies whatever the FHIR `MedicationRequest` resources say; it does not verify them.
5. **PHI handling review** — DPIA (GDPR), KVKK assessment (Turkey), HIPAA risk analysis (US). The brief sent to the model is plain English and contains the patient's name and diagnoses.
6. **OAuth / SMART on FHIR app launch** — the current FHIR client uses a static bearer token. Production needs the SMART standalone or EHR launch flow with refresh tokens and per-encounter scope.
7. **A regulatory pathway**: FDA 510(k) or De Novo (US), CE-mark MDR (EU), UKCA (UK), etc., depending on classification.

## Failure modes the demo deliberately exposes

- **LLM hallucinates a medication or dose** → Zod validation passes (the field is a string) but the human reviewer has to catch it. This is why the dashboard renders the FHIR dossier next to the draft.
- **`$everything` not supported by FHIR server** → falls back to per-type search; some servers will still 404 on individual searches, in which case the dossier is incomplete. The dashboard shows the actual resource counts so a reviewer can spot when a resource type is missing.
- **Patient's preferred language not in {en, tr, ar}** → falls back to English. Adding more languages is a one-line change in `LANGUAGE_LABELS`, but every new language needs clinical-translation review.

## "Drafts; clinician signs" — what this means in practice

The phrase is doing real work. It means:

- The agent **never** marks a document as final without a `signedBy` value.
- The `DocumentReference.docStatus` is set to `final` only on sign-off, with `author.display = signedBy`.
- The dashboard renders all four artifacts as editable forms, not as static text.
- The audit row written on `signed` captures who signed, what they signed, and the LLM provider/model used to draft it.

If a deployment removed the clinician review step (e.g., auto-signed to "ship faster"), this demo's safety story collapses entirely. The whole architecture assumes the human is in the loop.
