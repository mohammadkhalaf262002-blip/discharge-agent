# Screenshots — LinkedIn shot list

Six screenshots cover the full story for a portfolio post. Take them on the live deploy: **https://discharge-agent-ten.vercel.app**

Browser at 1280×800 (or larger), zoom 100%, light mode. Use **Win + Shift + S** on Windows or **⇧⌘4** on macOS for region capture. Save to `docs/screenshots/` so they ship with the repo.

| # | Filename | URL | What to capture |
| --- | --- | --- | --- |
| 1 | `01-encounter-list.png` | `/` | The full encounter list. Both fixtures (NSTEMI + pneumonia) at the top, live HAPI sandbox encounters below. Captures the breadth: "this can read any FHIR server." |
| 2 | `02-encounter-detail.png` | `/encounters/demo-encounter-001` | The Ayşe Demir patient header (4 conditions / 6 meds / 1 procedure / 1 allergy / 6 obs / 1 report) with the dictation block visible above the Generate button. Captures the input. |
| 3 | `03-trace-strip.png` | same page, after clicking Generate | Tight crop on the latency strip: `Generated in 3 ms · clinician_summary · referral_decision · follow_up_tasks · patient_letter`. This is the visual proof of "8 seconds end-to-end" with the model swapped in. |
| 4 | `04-clinician-summary.png` | same page, scroll down | The structured clinician summary: chief complaint, hospital course (with the dictated sentence woven in), primary + secondary diagnoses, the 6-line discharge medication list. The "real work" shot. |
| 5 | `05-patient-letter-tr.png` | same page, scroll to letter | The Turkish patient-friendly letter. RTL is the wrong term for Turkish but the visual contrast with the English clinician summary above sells the multilingual story. |
| 6 | `06-patient-letter-ar.png` | `/encounters/demo-encounter-002` | The Arabic letter for the pneumonia case. RTL text rendering shows the i18n is real, not just Google-translated. |

## Optional 7th shot — for the technical/recruiter audience

| # | Filename | URL | What to capture |
| --- | --- | --- | --- |
| 7 | `07-bundle-viewer.png` | any encounter page, click *Show raw* | The dossier viewer expanded. The grid of resource counts above + the raw FHIR JSON below proves you actually parse and use the underlying data, not just feed an LLM a free-text scratchpad. |

## Cropping hints

- **Crop out the URL bar** unless you want the `vercel.app` domain in frame.
- For the trace strip (#3), crop tight to a 16:9 banner — that's the LinkedIn-friendly shape.
- The clinician summary (#4) is the one to scroll deep on; capture top of section + first two diagnoses + first three meds.
- For Arabic (#6), make sure the textarea has visible RTL content. If the letter is empty, click *Generate discharge* on that page first.

## Recording a 60-second video instead

See [`DEMO_SCRIPT.md`](./DEMO_SCRIPT.md) for the shot-by-shot voiceover script.
