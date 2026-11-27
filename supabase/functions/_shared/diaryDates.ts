export function todayInKolkata(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return [part('year'), part('month'), part('day')].join('-');
}

export function diaryDate(ref: string | null, today: string): string | null {
  if (!ref || ref === 'today') return today;
  if (ref === 'yesterday') {
    const date = new Date(today + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() - 1);
    return date.toISOString().slice(0, 10);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ref) || ref < '0001-01-01' || ref > today) return null;
  const date = new Date(ref + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === ref ? ref : null;
}

export function diaryMonth(ref: 'this_month' | 'last_month', today: string): string {
  if (ref === 'this_month') return today.slice(0, 7);
  const date = new Date(today.slice(0, 7) + '-01T00:00:00Z');
  date.setUTCDate(0);
  return date.toISOString().slice(0, 7);
}
