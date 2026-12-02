import { z } from 'zod';

const intents = [
  'ADD_EMPLOYER', 'RECORD_WORK', 'RECORD_PAYMENT', 'RECORD_ADVANCE', 'RECORD_WORK_AND_PAYMENT',
  'RECORD_DEDUCTION', 'RECORD_STATEMENT', 'GET_PENDING', 'GET_EARNINGS', 'CHECK_DISCREPANCY',
  'UNDO_LAST', 'CANCEL', 'CLARIFY', 'UNKNOWN',
  // The worker's own spending, and "how much money do I have?" (answered by the app from saved records).
  'RECORD_EXPENSE', 'GET_CASH', 'RECORD_INCOME',
  // "How was my week?": answered by the app from saved records.
  'GET_WEEK',
  // A question about wage rights, answered from checked law text (never written by the AI).
  'GET_RIGHTS',
] as const;

export const spendCategories = ['food', 'groceries', 'travel', 'rent', 'family', 'phone', 'health', 'other'] as const;

export const voiceCommand = z.strictObject({
  intent: z.enum(intents),
  employer_name: z.string().nullable(),
  attendance: z.enum(['full', 'half', 'absent']).nullable(),
  wage_rupees: z.number().nullable(),
  overtime_rupees: z.number().nullable(),
  paid_rupees: z.number().nullable(),
  deduction_rupees: z.number().nullable(),
  stated_rupees: z.number().nullable(),
  spent_rupees: z.number().nullable(),
  category: z.enum(spendCategories).nullable(),
  topic: z.enum(['overtime', 'deadline', 'deductions', 'minimum', 'equal', 'complaint']).nullable(),
  date_ref: z.string().nullable(),
  period_ref: z.enum(['this_month', 'last_month']).nullable(),
});

export type VoiceCommand = z.infer<typeof voiceCommand>;

export const unknownCommand: VoiceCommand = {
  intent: 'UNKNOWN', employer_name: null, attendance: null, wage_rupees: null, overtime_rupees: null,
  paid_rupees: null, deduction_rupees: null, stated_rupees: null, spent_rupees: null, category: null, topic: null,
  date_ref: null, period_ref: null,
};

export const MAX_TRANSCRIPT_BYTES = 4096;
