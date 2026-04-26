import type { z } from 'zod';
import type {
  CompleteJsonOptions,
  CompleteTextOptions,
  LlmJsonResult,
  LlmProvider,
  LlmTextResult,
} from './provider';

// Deterministic, no-network LLM stand-in. It inspects the user message
// payload (the structured FHIR-extracted "patient brief") and emits
// schema-shaped output that the rest of the pipeline can render.
//
// This is *not* a real model — it's there so the project boots and the
// UI is demoable with zero config. With GROQ_API_KEY set, the GroqProvider
// takes over and produces real LLM-drafted text.

interface PatientBrief {
  patient: {
    displayName: string;
    age?: number | null;
    gender?: string | null;
    preferredLanguage?: string | null;
  };
  encounter: {
    type: string;
    reasonForVisit: string;
    admission?: string | null;
    discharge?: string | null;
  };
  conditions: { display: string; clinicalStatus?: string | null }[];
  medications: { name: string; dosage?: string | null }[];
  procedures: { display: string; date?: string | null }[];
  allergies: { substance: string; reaction?: string | null }[];
  observations: { name: string; value: string; date?: string | null }[];
  diagnosticReports: { name: string; conclusion?: string | null }[];
  clinicianNotes?: string | null;
}

export class MockProvider implements LlmProvider {
  name = 'mock';

  async completeJSON<S extends z.ZodTypeAny>(opts: CompleteJsonOptions<S>): Promise<LlmJsonResult<S>> {
    const start = Date.now();
    const brief = extractBrief(opts.messages.map((m) => m.content).join('\n'));
    const draft = synthesizeBySchemaName(opts.schemaName, brief);

    const validated = opts.schema.safeParse(draft);
    if (!validated.success) {
      throw new Error(
        `[MockProvider] Synthesized output failed schema "${opts.schemaName}". ` +
          `This usually means the schema changed but the mock did not. Error: ${validated.error.message}`,
      );
    }
    return {
      data: validated.data,
      raw: JSON.stringify(draft),
      model: 'mock-deterministic',
      promptTokens: 0,
      completionTokens: 0,
      latencyMs: Date.now() - start,
    };
  }

  async completeText(opts: CompleteTextOptions): Promise<LlmTextResult> {
    const start = Date.now();
    const brief = extractBrief(opts.messages.map((m) => m.content).join('\n'));
    const lang = detectLanguageHint(opts.messages.map((m) => m.content).join('\n'));
    const text = patientFriendlyLetter(brief, lang);
    return {
      text,
      model: 'mock-deterministic',
      promptTokens: 0,
      completionTokens: 0,
      latencyMs: Date.now() - start,
    };
  }
}

function extractBrief(blob: string): PatientBrief {
  // Pipeline always passes the brief as a fenced ```json block.
  const fence = blob.match(/```json\s*([\s\S]*?)```/);
  const candidate = fence ? fence[1] : blob;
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && 'patient' in parsed) {
      return parsed as PatientBrief;
    }
  } catch {
    /* fall through */
  }
  return emptyBrief();
}

function emptyBrief(): PatientBrief {
  return {
    patient: { displayName: 'Patient' },
    encounter: { type: 'encounter', reasonForVisit: 'unspecified' },
    conditions: [],
    medications: [],
    procedures: [],
    allergies: [],
    observations: [],
    diagnosticReports: [],
  };
}

function detectLanguageHint(blob: string): 'en' | 'tr' | 'ar' {
  const m = blob.match(/target_language\s*=\s*"?(en|tr|ar)"?/i);
  if (m) return m[1].toLowerCase() as 'en' | 'tr' | 'ar';
  return 'en';
}

function synthesizeBySchemaName(name: string, brief: PatientBrief): unknown {
  switch (name) {
    case 'ClinicianDischargeSummary':
      return clinicianSummary(brief);
    case 'ReferralDecision':
      return referralDecision(brief);
    case 'FollowUpTasks':
      return followUpTasks(brief);
    default:
      throw new Error(`[MockProvider] No mock for schema "${name}".`);
  }
}

function clinicianSummary(b: PatientBrief) {
  const primaryDx = b.conditions[0]?.display ?? b.encounter.reasonForVisit;
  const secondary = b.conditions.slice(1, 6).map((c) => c.display);
  const baseCourse =
    b.procedures.length > 0
      ? `Patient underwent ${b.procedures.map((p) => p.display).join(', ')}. Course was uncomplicated based on documented observations.`
      : `Patient managed conservatively for ${primaryDx}. No procedures performed during this encounter.`;
  const courseWithNotes = b.clinicianNotes
    ? `${baseCourse} Clinician notes: ${b.clinicianNotes}`
    : baseCourse;
  return {
    chiefComplaint: b.encounter.reasonForVisit,
    hospitalCourse: courseWithNotes,
    primaryDiagnosis: primaryDx,
    secondaryDiagnoses: secondary,
    significantFindings: b.observations
      .slice(0, 8)
      .map((o) => `${o.name}: ${o.value}`)
      .join('; ') || 'No significant abnormal findings documented.',
    proceduresPerformed: b.procedures.map((p) => p.display),
    medicationsOnDischarge: b.medications.map((m) => ({
      name: m.name,
      instructions: m.dosage ?? 'As previously prescribed.',
    })),
    allergies: b.allergies.map((a) => a.substance),
    dischargeCondition: 'Stable. Vital signs within acceptable range. Tolerating oral intake.',
    followUpInstructions: [
      'Resume home medications as listed above unless instructed otherwise.',
      'Return to ED for chest pain, shortness of breath, fever > 38.5°C, or worsening of presenting symptoms.',
      'Adhere to follow-up appointments as scheduled.',
    ],
    redFlags: [
      'New or worsening chest pain',
      'Shortness of breath at rest',
      'Fever > 38.5°C',
      'Confusion or altered mental status',
    ],
  };
}

function referralDecision(b: PatientBrief) {
  const needsCardio = b.conditions.some((c) => /heart|cardio|hyperten|angina|infarct/i.test(c.display));
  const needsEndo = b.conditions.some((c) => /diabet|thyroid|endocrine/i.test(c.display));
  const referrals: { specialty: string; reason: string; urgency: 'routine' | 'urgent' | 'soon' }[] = [];
  if (needsCardio)
    referrals.push({
      specialty: 'Cardiology',
      reason: 'Ongoing management of cardiac comorbidity identified during this encounter.',
      urgency: 'soon',
    });
  if (needsEndo)
    referrals.push({
      specialty: 'Endocrinology',
      reason: 'Optimization of long-term endocrine disease management.',
      urgency: 'routine',
    });
  return {
    referralNeeded: referrals.length > 0,
    referrals,
    gpLetter: {
      addressedTo: 'Primary Care Physician',
      summary: `${b.patient.displayName} was seen for ${b.encounter.reasonForVisit}. Please review the discharge summary and continue ongoing management. Key issues: ${b.conditions
        .slice(0, 3)
        .map((c) => c.display)
        .join(', ') || 'see summary'}.`,
      requestedActions: [
        'Review discharge medications and reconcile with home regimen.',
        'Schedule follow-up within 1–2 weeks.',
        'Repeat relevant labs at next visit.',
      ],
    },
  };
}

function followUpTasks(b: PatientBrief) {
  const tasks: { title: string; dueWithinDays: number; category: string; notes?: string }[] = [
    {
      title: 'Primary care follow-up',
      dueWithinDays: 14,
      category: 'appointment',
      notes: 'Review discharge plan and medication reconciliation.',
    },
  ];
  if (b.medications.some((m) => /warfarin|anticoag|apixaban|rivaroxaban/i.test(m.name))) {
    tasks.push({ title: 'INR / anticoagulation check', dueWithinDays: 7, category: 'lab' });
  }
  if (b.conditions.some((c) => /diabet/i.test(c.display))) {
    tasks.push({ title: 'HbA1c repeat', dueWithinDays: 90, category: 'lab' });
  }
  if (b.procedures.length > 0) {
    tasks.push({
      title: 'Post-procedure wound check',
      dueWithinDays: 10,
      category: 'appointment',
    });
  }
  return { tasks };
}

function patientFriendlyLetter(b: PatientBrief, lang: 'en' | 'tr' | 'ar'): string {
  const conds = b.conditions.map((c) => c.display).join(', ') || 'your reported symptoms';
  const meds = b.medications.map((m) => `• ${m.name}${m.dosage ? ` — ${m.dosage}` : ''}`).join('\n');
  const procs = b.procedures.map((p) => `• ${p.display}`).join('\n');

  if (lang === 'tr') {
    return [
      `Sayın ${b.patient.displayName},`,
      ``,
      `Bu ziyaretiniz sırasında ${conds} nedeniyle değerlendirildiniz.`,
      procs ? `Yapılan işlemler:\n${procs}` : '',
      meds ? `Evde almanız gereken ilaçlar:\n${meds}` : '',
      ``,
      `Ne yapmalısınız:`,
      `• İlaçlarınızı düzenli olarak alın.`,
      `• Aile hekiminizle 1-2 hafta içinde görüşün.`,
      `• Göğüs ağrısı, nefes darlığı veya yüksek ateş gibi belirtiler olursa acil servise başvurun.`,
      ``,
      `Sağlıklı günler dileriz.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'ar') {
    return [
      `عزيزي/عزيزتي ${b.patient.displayName}،`,
      ``,
      `خلال زيارتك، تم تقييم حالتك بسبب: ${conds}.`,
      procs ? `الإجراءات التي أُجريت:\n${procs}` : '',
      meds ? `الأدوية للاستخدام في المنزل:\n${meds}` : '',
      ``,
      `ما يجب عليك فعله:`,
      `• تناول أدويتك بانتظام.`,
      `• حدد موعدًا مع طبيب الرعاية الأولية خلال 1–2 أسبوع.`,
      `• توجه إلى الطوارئ في حالة ألم الصدر أو ضيق التنفس أو الحمى الشديدة.`,
      ``,
      `نتمنى لك الشفاء العاجل.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `Dear ${b.patient.displayName},`,
    ``,
    `During your recent visit, we evaluated and treated you for ${conds}.`,
    procs ? `Procedures performed:\n${procs}` : '',
    meds ? `Medications to take at home:\n${meds}` : '',
    ``,
    `What to do next:`,
    `• Take your medications exactly as listed above.`,
    `• See your primary care doctor within 1–2 weeks.`,
    `• Go to the emergency department if you experience chest pain, shortness of breath, high fever, or worsening symptoms.`,
    ``,
    `We wish you a speedy recovery.`,
  ]
    .filter(Boolean)
    .join('\n');
}
