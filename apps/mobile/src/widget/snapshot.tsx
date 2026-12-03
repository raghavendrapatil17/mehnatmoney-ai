// Keeps the home-screen widget in step with the diary: a small saved snapshot plus a redraw request.
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import type { Language } from '@core/format.ts';
import { widgetSnapshot, type WidgetSnapshot } from '@core/widget.ts';
import type { DiaryData } from '@core/demoLedger.ts';
import { lockEnabled } from '@/lib/lock';
import { DiaryWidget } from './diary-widget';

const KEY = 'widget-snapshot';
export const WIDGET_NAME = 'Diary';

export async function readSnapshot(): Promise<WidgetSnapshot | null> {
  try {
    const saved = await AsyncStorage.getItem(KEY);
    return saved ? JSON.parse(saved) as WidgetSnapshot : null;
  } catch {
    return null;
  }
}

async function save(snapshot: WidgetSnapshot | null) {
  if (Platform.OS !== 'android') return;
  const text = JSON.stringify(snapshot);
  if (text === await AsyncStorage.getItem(KEY).catch(() => null)) return;
  if (snapshot) await AsyncStorage.setItem(KEY, text); else await AsyncStorage.removeItem(KEY);
  await requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: () => <DiaryWidget snapshot={snapshot} /> });
}

/** Redraws the widget when the diary or language changes, and when the app goes to the background. */
export function useWidgetSync(data: DiaryData | undefined, language: Language) {
  const latest = useRef({ data, language });
  latest.current = { data, language };
  useEffect(() => {
    const sync = async () => {
      const { data: current, language: lng } = latest.current;
      // Only recent entries are loaded at first; money in hand needs the whole diary, so wait for it.
      if (current?.partial) return;
      await save(current ? widgetSnapshot(current, lng, await lockEnabled()) : null);
    };
    void sync().catch(() => undefined);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') void sync().catch(() => undefined);
    });
    return () => subscription.remove();
  }, [data, language]);
}

/** Runs in the background when Android adds, updates or resizes the widget. */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  if (props.widgetAction === 'WIDGET_DELETED' || props.widgetAction === 'WIDGET_CLICK') return;
  props.renderWidget(<DiaryWidget snapshot={await readSnapshot()} />);
}
