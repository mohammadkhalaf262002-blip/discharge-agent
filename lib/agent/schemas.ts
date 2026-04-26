import { z } from 'zod';

// One source of truth for the agent's structured outputs. The Mock provider
// and Groq provider both validate against these.

export const clinicianDischargeSummarySchema = z.object({
  chiefComplaint: z.string().min(1),
  hospitalCourse: z.string().min(1),
  primaryDiagnosis: z.string().min(1),
  secondaryDiagnoses: z.array(z.string()).default([]),
  significantFindings: z.string().default(''),
  proceduresPerformed: z.array(z.string()).default([]),
  medicationsOnDischarge: z
    .array(
      z.object({
        name: z.string().min(1),
        instructions: z.string().min(1),
      }),
    )
    .default([]),
  allergies: z.array(z.string()).default([]),
  dischargeCondition: z.string().min(1),
  followUpInstructions: z.array(z.string()).default([]),
  redFlags: z.array(z.string()).default([]),
});
export type ClinicianDischargeSummary = z.infer<typeof clinicianDischargeSummarySchema>;

export const referralDecisionSchema = z.object({
  referralNeeded: z.boolean(),
  referrals: z
    .array(
      z.object({
        specialty: z.string().min(1),
        reason: z.string().min(1),
        urgency: z.enum(['routine', 'soon', 'urgent']),
      }),
    )
    .default([]),
  gpLetter: z
    .object({
      addressedTo: z.string().default('Primary Care Physician'),
      summary: z.string().min(1),
      requestedActions: z.array(z.string()).default([]),
    })
    .nullable()
    .default(null),
});
export type ReferralDecision = z.infer<typeof referralDecisionSchema>;

export const followUpTasksSchema = z.object({
  tasks: z
    .array(
      z.object({
        title: z.string().min(1),
        dueWithinDays: z.number().int().nonnegative(),
        category: z.enum(['appointment', 'lab', 'imaging', 'medication', 'education', 'other']),
        notes: z.string().optional(),
      }),
    )
    .default([]),
});
export type FollowUpTasks = z.infer<typeof followUpTasksSchema>;
