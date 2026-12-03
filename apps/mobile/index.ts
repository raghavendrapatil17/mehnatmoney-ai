// App entry: registers the home-screen widget's background handler, then starts Expo Router (which must come last).
import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { widgetTaskHandler } from '@/widget/snapshot';

if (Platform.OS === 'android') registerWidgetTaskHandler(widgetTaskHandler);

import 'expo-router/entry';
