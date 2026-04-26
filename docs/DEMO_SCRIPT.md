# 60-second LinkedIn demo script

Goal: a single take, no edits. The viewer sees the agent do a hospital's worst paperwork in under 10 seconds.

## Setup (do this once before recording)

1. `npm install && npm run dev` — server on `http://localhost:3000`.
2. Optional: drop `GROQ_API_KEY` into `.env.local` so the trace shows `llama-3.3-70b-versatile` instead of `mock-deterministic`. The visual difference matters for the post.
3. Browser at 1280×800. Hide bookmarks bar. Dark mode off (the design is light-mode).
4. Have OBS / QuickTime / your screen recorder ready at 30 fps. Audio from mic only — system audio off.

## Shot list (≈ 60 s total)

| t | Action | What you say (voice-over) |
| --- | --- | --- |
| 0:00 | Open the dashboard at `/`. NSTEMI fixture row is at the top. | "This is the dashboard a clinician sees. They've just finished an inpatient encounter — chest pain, elevated troponin, NSTEMI, Ayşe Demir, 64-year-old female. Now they have to write the discharge summary." |
| 0:08 | Click the **Ayşe Demir** row. Encounter detail loads. | "The page pulls the FHIR Encounter and every connected resource: 4 conditions, 6 medications, the angiography procedure, allergies, vitals, the cath report. This is what would normally take 60 to 90 minutes to turn into prose." |
| 0:18 | Click the 🎙 **Dictate** button. Speak: *"Patient ambulating, family education completed, follow-up with cardiology in two weeks."* Stop recording. | "I dictate one extra sentence in plain English. Whisper-large-v3 transcribes it." |
| 0:30 | Click **Generate discharge**. The trace strip lights up: clinician_summary, referral_decision, follow_up_tasks, patient_letter — all in parallel. | "One click. Four LLM calls in parallel. Llama 3.3 70B on Groq, free tier." |
| 0:38 | Scroll through the generated clinician summary, referral, and follow-up tasks. Pause briefly on **Hospital course** — the dictated sentence is woven in. Pause on the **Cardiology** referral. | "Discharge summary, referral letter to the GP, follow-up tasks with categories and due dates. Everything I dictated is woven into the hospital-course narrative — nothing else hallucinated." |
| 0:48 | Click the patient-language dropdown, switch to **Türkçe**. Scroll down to the patient letter. Show that it's in Turkish. | "Patient's preferred language is Turkish. Same agent, same data, plain-language letter at sixth-grade reading level." |
| 0:55 | Cut. End on the trace strip showing total latency. | "Eight seconds, end to end. SMART on FHIR, plugs into any EHR." |

## Caption draft (LinkedIn post)

> Hospitals lose 1–2 hours per discharge to paperwork.
>
> I built an agent that drafts it in 8 seconds.
>
> SMART on FHIR. Open standards. Plugs into any EHR. Every word is reviewable and editable before the clinician signs — and only on sign-off does the discharge get pushed back to the FHIR server as a DocumentReference + Communication + Tasks.
>
> Stack: Next.js, FHIR R4 ($everything aggregation → typed dossier), Llama 3.3 70B on Groq for drafting (free tier), Whisper-large-v3 for clinician dictation, Zod-validated structured outputs so the model can't drift, JSONL audit log.
>
> Demoable with zero credentials — synthetic Synthea-style fixtures + a deterministic Mock provider so anyone can clone and run it.
>
> Repo: [link]
>
> The interesting part is the seam: the LlmProvider abstraction means a real hospital deployment swaps Groq for Azure OpenAI / on-prem Llama (BAA-covered) without touching the agent code. The same four prompts, the same four Zod schemas.
>
> #healthtech #FHIR #SMARTonFHIR #AI #LLM

## Pitfalls to avoid on camera

- **Don't dictate medication names.** Mock and Whisper both handle them, but if you misspeak "atorvastatin" the viewer will judge the model, not your enunciation. Stick to a one-line course note.
- **Don't show the audit log on screen.** It's a developer-facing artifact. The post is for a clinical / VC audience.
- **Don't say "deployable to a real hospital."** Say "designed to plug into any FHIR R4 EHR via SMART on FHIR." The first claim invites questions about BAA, validation, regulatory pathway. The second is true today.
- **Don't show the live HAPI sandbox encounters.** Some have placeholder names that look unprofessional. Stick to the two fixtures.

## A/B alternative: lead with the Turkish letter

If the post is targeted at the Turkish / MENA hospital audience, swap the order:
1. Generate first.
2. Show patient-friendly Turkish letter immediately.
3. Then scroll up to the structured clinician summary.

The hook becomes "Hastaneler her taburculukta 1-2 saat kaybediyor" / "أفقدُ المستشفياتَ ساعة إلى ساعتين في كل خروج"; the rest of the post follows.
