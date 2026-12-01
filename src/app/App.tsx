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
import { SpendPage } from '@/features/spend/SpendPage';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { BatchPage } from '@/features/entries/BatchPage';
import { SchemesPage } from '@/features/schemes/SchemesPage';
import { PrivacyPage } from '@/features/privacy/PrivacyPage';
import { MoneyPage } from '@/features/money/MoneyPage';
import { GuidePage } from '@/features/guide/GuidePage';
import { TeamPage } from '@/features/team/TeamPage';
import { HistoryPage } from '@/features/history/HistoryPage';
import { BackupPage } from '@/features/backup/BackupPage';
import { RightsPage } from '@/features/rights/RightsPage';
import { ScanPage } from '@/features/scan/ScanPage';
import { DiaryProvider } from './diary';
import { SnackbarProvider } from '@/components/Snackbar';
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
      <SnackbarProvider>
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
              <Route path="spend" element={<SpendPage />} />
              <Route path="calendar" element={<CalendarPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="entries/batch" element={<BatchPage />} />
              <Route path="schemes" element={<SchemesPage />} />
              <Route path="privacy" element={<PrivacyPage />} />
              <Route path="money" element={<MoneyPage />} />
              <Route path="guide" element={<GuidePage />} />
              <Route path="team" element={<TeamPage />} />
              <Route path="history" element={<HistoryPage />} />
              <Route path="backup" element={<BackupPage />} />
              <Route path="rights" element={<RightsPage />} />
              <Route path="scan" element={<ScanPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </DiaryProvider>
      </BrowserRouter>
      </SnackbarProvider>
    </LanguageContext.Provider>
  </QueryClientProvider>;
}
