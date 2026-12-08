// Udhaar: money the worker borrowed (from a shop, a moneylender, a relative or a friend) and paid back.
// Loans are not wages and not spending: they never change what an employer owes, the spending summary or savings.
// They do change the cash in hand. All amounts are integer paise (rule 1).
import { diaryDate } from '../../../supabase/functions/_shared/diaryDates.ts';
import type { EntryDraft } from './diaryApi.ts';
import { parsePaise, validName, type Entry } from './demoLedger.ts';

/** `goods`: udhaar taken as goods on credit (groceries on khata), not cash. Only for udhaar taken. */
export type LoanFields = { party: string; amount: string; day: string; repay: boolean; goods?: boolean };

/** One spelling for a name, so "Ramu Seth" and "ramu  seth" are the same lender. */
export const partyKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/** Turns the loan form into a draft for the confirm screen. One new id per draft (rule 4). */
export function buildLoan(input: LoanFields & { today: string; voice: boolean; newId: () => string }): EntryDraft | 'invalid' | 'name' {
  const party = input.party.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!validName(party)) return 'name';
  const amount = parsePaise(input.amount);
  if (!amount || amount > 1_000_000_000 || !diaryDate(input.day, input.today)) return 'invalid';
  return {
    id: input.newId(), employerId: '', kind: input.repay ? 'repay' : 'borrow', day: input.day, amount, party,
    ...(input.goods && !input.repay ? { goods: true } : {}), source: input.voice ? 'voice' : 'tap',
  };
}

export type LoanBalance = { party: string; borrowed: number; repaid: number; owed: number; last: string };

/**
 * What is still owed to each lender: borrowed minus paid back, largest first. A negative `owed` means more was paid
 * back than recorded as borrowed. Cancelled and sample entries do not count.
 */
export function loanBalances(entries: Entry[]): LoanBalance[] {
  const byParty = new Map<string, LoanBalance>();
  for (const entry of entries) {
    if (entry.voided || entry.sample || (entry.kind !== 'borrow' && entry.kind !== 'repay') || !entry.party) continue;
    const key = partyKey(entry.party);
    const line = byParty.get(key) ?? { party: entry.party.trim(), borrowed: 0, repaid: 0, owed: 0, last: entry.day };
    if (entry.kind === 'borrow') line.borrowed += entry.amount;
    else line.repaid += entry.amount;
    line.owed = line.borrowed - line.repaid;
    if (entry.day > line.last) line.last = entry.day;
    byParty.set(key, line);
  }
  return [...byParty.values()].sort((a, b) => b.owed - a.owed || a.party.localeCompare(b.party));
}

/** Everything still owed, over all lenders (lenders paid back in full or more count as nothing). */
export function totalOwed(entries: Entry[]) {
  return loanBalances(entries).reduce((sum, line) => sum + Math.max(line.owed, 0), 0);
}

/** The lender the voice named, matched to one already in the diary when the spelling is the same. */
export function knownParty(name: string | null, entries: Entry[]) {
  if (!name) return '';
  const match = loanBalances(entries).find((line) => partyKey(line.party) === partyKey(name));
  return match?.party ?? name.trim();
}
