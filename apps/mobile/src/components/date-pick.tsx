import { useState } from 'react';
import { Platform } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { CalendarDays } from 'lucide-react-native';
import { t } from '@core/i18n.ts';
import { Button } from '@/components/ui';

const pad = (value: number) => String(value).padStart(2, '0');
/** The phone's own calendar day (the phone is set to India time), as YYYY-MM-DD. */
const asDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const fromDay = (day: string) => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
};

/** "Pick a date": opens the phone's calendar; future days cannot be chosen. */
export function DatePickButton({ value, onChange, today }: { value: string; onChange: (day: string) => void; today: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button label={t('pickDate')} icon={CalendarDays} variant="secondary" onPress={() => setOpen(true)} />
    {open && <DateTimePicker mode="date" value={fromDay(value || today)} maximumDate={fromDay(today)}
      display={Platform.OS === 'ios' ? 'inline' : 'default'}
      onChange={(event: DateTimePickerEvent, date?: Date) => {
        setOpen(Platform.OS === 'ios');
        if (event.type === 'set' && date) onChange(asDay(date));
      }} />}
  </>;
}
