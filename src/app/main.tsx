import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { initializeLocale } from '@/locales/i18n';
import { App } from './App';
import { loadSpeakingLanguage } from '@/components/SpeakingLanguage';

loadSpeakingLanguage();
import './style.css';

registerSW({ immediate: true });

void initializeLocale().then((language) => {
  createRoot(document.getElementById('root')!).render(<App initialLanguage={language} />);
});
