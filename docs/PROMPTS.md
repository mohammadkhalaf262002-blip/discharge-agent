# Prompts reference

The agent runs four LLM calls in parallel from the same `PatientBrief`. Every call carries the same clinical guardrail and a schema hint. Source of truth: [`lib/agent/prompts.ts`](../lib/agent/prompts.ts).

## Clinical guardrail (prepended to every system prompt)

> You are a clinical drafting assistant. A licensed clinician will review and sign off on every output. Never invent diagnoses, medication doses, lab values, or procedures that are not present in the supplied patient brief. If a field is unknown, write "Not documented" rather than guessing. Use neutral, factual clinical tone. Avoid speculation and prognosis unless explicitly supported by the data. Do not include the patient's identifying details beyond what is necessary for the document.

## 1. Clinician discharge summary

System role: drafting for the responsible inpatient or attending clinician.
Schema: `ClinicianDischargeSummary` ([schemas.ts](../lib/agent/schemas.ts))
Temperature: 0.2

Output shape:
```json
{
  "chiefComplaint": "...",
  "hospitalCourse": "...",
  "primaryDiagnosis": "...",
  "secondaryDiagnoses": ["..."],
  "significantFindings": "...",
  "proceduresPerformed": ["..."],
  "medicationsOnDischarge": [{ "name": "...", "instructions": "..." }],
  "allergies": ["..."],
  "dischargeCondition": "...",
  "followUpInstructions": ["..."],
  "redFlags": ["..."]
}
```

## 2. Referral decision

System role: decide whether one or more specialist referrals are warranted; if so, draft a brief letter to the GP.
Schema: `ReferralDecision`
Temperature: 0.2

Output shape:
```json
{
  "referralNeeded": true,
  "referrals": [{ "specialty": "Cardiology", "reason": "...", "urgency": "soon" }],
  "gpLetter": { "addressedTo": "...", "summary": "...", "requestedActions": ["..."] }
}
```

## 3. Follow-up tasks

System role: generate concrete tasks the clinic should schedule, each tied to something in the brief.
Schema: `FollowUpTasks`
Temperature: 0.2

Output shape:
```json
{
  "tasks": [
    { "title": "Primary care follow-up", "dueWithinDays": 14, "category": "appointment", "notes": "..." }
  ]
}
```

Categories: `appointment | lab | imaging | medication | education | other`.

## 4. Patient-friendly letter

System role: write the discharge letter for the patient, plain language, sixth-grade reading level, in the target language (en / tr / ar).
Output: free text. No JSON.
Temperature: 0.4

The model is told the target language explicitly: `target_language="tr"` etc. The Mock provider parses this hint and emits a deterministic letter; the Groq provider relies on the model's multilingual capability.

## Why temperature 0.2 / 0.4

- 0.2 for the structured outputs because we want the model to extract facts, not invent prose.
- 0.4 for the patient letter because some prose variation is desirable (the same letter shouldn't read identically to every patient with the same diagnosis), but not enough to start hallucinating.
