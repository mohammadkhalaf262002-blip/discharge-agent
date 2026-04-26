# LinkedIn — copy-paste-ready

Three things below: the **post** (timeline), the **Projects section** entry (profile), and a few **caption variants** for the demo screenshots / video.

---

## 1. Timeline post

> Hospitals lose 1–2 hours per discharge to paperwork.
>
> I built an AI agent that drafts it in 8 seconds.
>
> A clinician finishes a patient encounter, clicks one button, and the agent pulls every connected FHIR resource — Conditions, Medications, Procedures, Observations, Allergies, Reports — and produces:
>
> ▸ A structured discharge summary
> ▸ A draft referral letter to the GP
> ▸ A follow-up task list (with due dates)
> ▸ A patient-friendly letter in English, Turkish, or Arabic
>
> The clinician dictates one extra sentence with the 🎙 button — Whisper-large-v3 transcribes it and weaves it into the discharge narrative without overriding the FHIR data.
>
> Every output is fully editable. Nothing is finalized until the clinician signs. Only on sign-off does the app push a DocumentReference + Communication + Tasks back to the FHIR server.
>
> Built on **SMART-on-FHIR-style** open standards — the same model Epic, Cerner, dr.chrono, OpenMRS already speak. Stack: Next.js 15 + React 19, FHIR R4 ($everything aggregation → typed dossier), Llama 3.3 70B on Groq for drafting, Whisper-large-v3 for dictation, Zod-validated structured outputs so the model can't drift, JSONL audit log.
>
> Demoable with **zero credentials** — synthetic Synthea-style fixtures + a deterministic Mock provider so anyone can clone and run it.
>
> 🔗 Live: https://discharge-agent-ten.vercel.app
> 📦 Code: https://github.com/mohammadkhalaf262002-blip/discharge-agent
>
> The interesting engineering is the seam: the LlmProvider abstraction means a real hospital deployment swaps Groq for Azure OpenAI / on-prem Llama (BAA-covered) without touching the agent code. Same four prompts, same four Zod schemas. That's the difference between a portfolio toy and a deployable architecture.
>
> #healthtech #FHIR #SMARTonFHIR #AI #LLM #Llama #Whisper #BiomedicalEngineering

**How to post:**
- Lead screenshot or 60-s screen-record (see [`DEMO_SCRIPT.md`](./DEMO_SCRIPT.md)).
- Don't put the live URL in the very first line — LinkedIn de-prioritizes posts with leading external links. The 4th line down (`🔗 Live:`) is fine.
- After publishing: **edit** the post within 60 seconds to add the URLs as clean text — also avoids the link-in-comments LinkedIn-jail trick people complain about.

---

## 2. Profile → Projects section (LinkedIn "Add Project" form)

| Field | Value |
| --- | --- |
| **Project name** | AI Discharge Summary & Referral Agent |
| **Associated with** | Işık University · B.Sc. Biomedical Engineering |
| **Currently working on this** | No (toggle off) |
| **Start date** | April 2026 |
| **End date** | April 2026 |
| **Project URL** | https://discharge-agent-ten.vercel.app |

**Description** (paste verbatim):

> Agentic AI workflow built on SMART-on-FHIR open standards. From a finished FHIR Encounter, the agent drafts a structured discharge summary, a referral letter to the GP, a categorized follow-up task list, and a patient-friendly letter in English, Turkish, or Arabic — all in one parallel pipeline that finishes in seconds. A clinician reviews and edits in the dashboard; only on sign-off are the resulting DocumentReference, Communication, and Task resources pushed back to the FHIR server. Optional Whisper-large-v3 voice dictation is woven into the patient brief without overriding the structured FHIR data.
>
> Stack: Next.js 15 + React 19 + TypeScript, FHIR R4 ($everything aggregation), Llama 3.3 70B on Groq, Whisper-large-v3, Zod-validated structured outputs, JSONL audit log. Deployed on Vercel with zero-config demo mode (Mock LLM + Synthea-style fixtures), so the live link is fully interactive without any API keys.
>
> Repository includes architecture, safety, prompt, and demo-script docs.

**Skills tags to attach** (LinkedIn lets you tag up to ~5):
`HL7 FHIR · Large Language Models (LLM) · Next.js · TypeScript · Healthcare Interoperability`

---

## 3. Caption variants for individual screenshots

If posting screenshots one at a time (carousel), here's a single-line caption for each.

| Screenshot | Caption |
| --- | --- |
| 01 — Encounter list | "Every finished FHIR Encounter, ready to discharge. Two synthetic fixtures + 10 live encounters from the public HAPI sandbox." |
| 02 — Encounter detail | "All the connected FHIR resources surfaced in one view. The 🎙 button lets the clinician dictate one extra sentence before generating." |
| 03 — Trace strip | "Four LLM calls in parallel. ~8 seconds end-to-end with Llama 3.3 70B. Sub-100 ms with the deterministic mock provider." |
| 04 — Clinician summary | "The discharge summary the doctor would have written by hand. Schema-validated, fully editable, never finalized without sign-off." |
| 05 — Turkish letter | "Same encounter, sixth-grade Turkish for the patient. The agent reads the patient's preferred language off the FHIR resource." |
| 06 — Arabic letter | "RTL rendering, Arabic patient letter. Multilingual is a per-encounter choice, not a translate-button afterthought." |

---

## 4. Counter-arguments to expect in comments (and short replies)

| Comment | Reply |
| --- | --- |
| "Hallucination risk on medication dosing." | "All meds come from the FHIR `MedicationRequest` resources verbatim. The LLM never invents a dose. Output is Zod-validated; clinician reviews every line before sign-off. See [`docs/SAFETY.md`](https://github.com/mohammadkhalaf262002-blip/discharge-agent/blob/main/docs/SAFETY.md)." |
| "Groq won't sign a BAA, this can't touch real PHI." | "Correct, and the safety doc says so explicitly. The LlmProvider abstraction is the seam — real deployment swaps Groq for Azure OpenAI / on-prem Llama. The agent code doesn't change." |
| "Just another LLM wrapper." | "The wrapper is one file. The work is the FHIR aggregation, the typed brief, the parallel pipeline, the structured-output validation, the writeback resources, and the audit log. Half the lines of code are the FHIR layer." |
| "How is this different from Abridge / DAX / Nuance?" | "Those products do *ambient documentation* — listening to the encounter and drafting notes. This drafts the *discharge document* from the structured EHR data after the encounter is closed. Different workflow, complementary." |
