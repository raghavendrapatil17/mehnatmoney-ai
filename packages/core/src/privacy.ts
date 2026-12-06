// Privacy helpers: keep ID and bank numbers out of free text, and give the worker all of their data
// as a file (the right to access under India's Digital Personal Data Protection Act, 2023).
import type { DiaryData, Entry } from './demoLedger.ts';
import { formatMonth, type Language } from './format.ts';
import { t } from './i18n.ts';

/**
 * True when text looks like an ID, bank or card number (6 or more digits in a row, spaces and dashes ignored).
 * Names never need these, and a diary that never holds them cannot leak them.
 */
export function looksLikeId(text: string) {
  return /\d{6,}/.test(text.replace(/[\s-]/g, '').replace(/[०-९]/g, '0').replace(/[೦-೯]/g, '0'));
}

/** Paise as a plain rupee amount for a spreadsheet: 150050 → "1500.50". No floating point. */
export function rupeesText(paise: number) {
  const sign = paise < 0 ? '-' : '';
  const value = Math.abs(paise);
  return `${sign}${Math.floor(value / 100)}.${String(value % 100).padStart(2, '0')}`;
}

/** One spreadsheet cell: quoted, and never starting with = + - @ so a spreadsheet cannot run it as a formula. */
function cell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

/** Every entry, employer and profile detail the diary holds, as CSV text (UTF-8, comma separated). */
export function exportCsv(data: DiaryData, language: Language) {
  const employer = (entry: Entry) => data.employers.find((item) => item.id === entry.employerId)?.name ?? '';
  const detail = (entry: Entry) => entry.party ? entry.party : entry.kind === 'expense' ? t('cat_' + (entry.category ?? 'other'))
    : entry.kind === 'statement' ? formatMonth(entry.day.slice(0, 7), language)
    : entry.work ? t(entry.work.attendance) : '';
  const rows = [
    [t('date'), t('type'), t('employer'), t('entryTotal') + ' (₹)', t('details'), t('cancelled')],
    ...[...data.entries].filter((entry) => !entry.sample).sort((a, b) => a.day.localeCompare(b.day)).map((entry) => [
      entry.day, t(entry.kind), employer(entry), rupeesText(entry.amount), detail(entry), entry.voided ? t('cancelled') : '',
    ]),
    [],
    [t('employers'), t('rate') + ' (₹)', t('opening') + ' (₹)', t('wagePeriod')],
    ...data.employers.map((item) => [item.name, rupeesText(item.rate), rupeesText(item.opening), t('period_' + (item.period ?? 'day'))]),
    [],
    [t('yourName'), t('phoneNumber'), t('workType')],
    [data.profile.name, data.profile.phone, data.profile.occupation ? t('job_' + data.profile.occupation) : ''],
  ];
  return '﻿' + rows.map((row) => row.map((value) => cell(String(value))).join(',')).join('\r\n');
}

/** Where privacy questions and complaints go (DPDP Act grievance contact). Replace with the team's email when there is one. */
/** Where workers send privacy questions and complaints. */
export const GRIEVANCE_CONTACT = 'mehnatmoneysupport@gmail.com';

/** The privacy notice, in order: what, why, who, outside services, how long, never kept, rights, withdrawal, complaints, breaches. */
export const privacySections = [
  { icon: 'user', title: 'privacyStoreTitle', text: 'privacyStore' },
  { icon: 'target', title: 'privacyWhyTitle', text: 'privacyWhy' },
  { icon: 'shield', title: 'privacyWhoTitle', text: 'privacyWho' },
  { icon: 'server', title: 'privacyServicesTitle', text: 'privacyServices' },
  { icon: 'clock', title: 'privacyKeepTitle', text: 'privacyKeep' },
  { icon: 'eyeoff', title: 'privacyNeverTitle', text: 'privacyNever' },
  { icon: 'chart', title: 'privacyUsageTitle', text: 'privacyUsage' },
  { icon: 'scale', title: 'privacyRightsTitle', text: 'privacyRights' },
  { icon: 'undo', title: 'privacyWithdrawTitle', text: 'privacyWithdraw' },
  { icon: 'mail', title: 'privacyComplainTitle', text: 'privacyComplain' },
  { icon: 'alert', title: 'privacyBreachTitle', text: 'privacyBreach' },
] as const;
