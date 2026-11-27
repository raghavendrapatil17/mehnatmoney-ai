import { useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setLocale, type Language } from '@/locales/i18n';
import { ComparePage } from '@/features/compare/ComparePage';
import { EmployerDetailPage } from '@/features/employers/EmployerDetailPage';
import { EmployersPage } from '@/features/employers/EmployersPage';
import { EntryPage } from '@/features/entries/EntryPage';
import { HomePage } from '@/features/home/HomePage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { SummaryPage } from '@/features/summary/SummaryPage';
import { VoicePage } from '@/features/voice/VoicePage';
import { DiaryProvider } from './diary';
import { LanguageContext } from './language';
import { Layout } from './Layout';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

export function App({ initialLanguage }: { initialLanguage: Language }) {
  const [language, setLanguageState] = useState(initialLanguage);
  const languageValue = useMemo(() => ({
    language,
    setLanguage: (next: Language) => {
      void setLocale(next).then(() => setLanguageState(next));
    },
  }), [language]);

  return <QueryClientProvider client={queryClient}>
    <LanguageContext.Provider value={languageValue}>
      <BrowserRouter>
        <DiaryProvider>
          {/* key re-renders every screen in the new language */}
          <Routes key={language}>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="voice" element={<VoicePage />} />
              <Route path="entries/new" element={<EntryPage />} />
              <Route path="employers" element={<EmployersPage />} />
              <Route path="employers/:id" element={<EmployerDetailPage />} />
              <Route path="compare" element={<ComparePage />} />
              <Route path="summary" element={<SummaryPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </DiaryProvider>
      </BrowserRouter>
    </LanguageContext.Provider>
  </QueryClientProvider>;
}
