import { lazy, Suspense, useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setLocale, type Language } from '@/locales/i18n';
import { HomePage } from '@/features/home/HomePage';
import { DiaryProvider } from './diary';
import { SnackbarProvider } from '@/components/Snackbar';
import { LanguageContext } from './language';
import { Layout } from './Layout';

// Screens load when first opened; Home is in the first download. Speak and Enter are fetched quietly after start.
const ComparePage = lazy(() => import('@/features/compare/ComparePage').then((module) => ({ default: module.ComparePage })));
const EmployerDetailPage = lazy(() => import('@/features/employers/EmployerDetailPage').then((module) => ({ default: module.EmployerDetailPage })));
const EmployersPage = lazy(() => import('@/features/employers/EmployersPage').then((module) => ({ default: module.EmployersPage })));
const EntryPage = lazy(() => import('@/features/entries/EntryPage').then((module) => ({ default: module.EntryPage })));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const SummaryPage = lazy(() => import('@/features/summary/SummaryPage').then((module) => ({ default: module.SummaryPage })));
const VoicePage = lazy(() => import('@/features/voice/VoicePage').then((module) => ({ default: module.VoicePage })));
const LoanPage = lazy(() => import('@/features/loans/LoanPage').then((module) => ({ default: module.LoanPage })));
const SpendPage = lazy(() => import('@/features/spend/SpendPage').then((module) => ({ default: module.SpendPage })));
const CalendarPage = lazy(() => import('@/features/calendar/CalendarPage').then((module) => ({ default: module.CalendarPage })));
const ProfilePage = lazy(() => import('@/features/profile/ProfilePage').then((module) => ({ default: module.ProfilePage })));
const BatchPage = lazy(() => import('@/features/entries/BatchPage').then((module) => ({ default: module.BatchPage })));
const SchemesPage = lazy(() => import('@/features/schemes/SchemesPage').then((module) => ({ default: module.SchemesPage })));
const PrivacyPage = lazy(() => import('@/features/privacy/PrivacyPage').then((module) => ({ default: module.PrivacyPage })));
const MoneyPage = lazy(() => import('@/features/money/MoneyPage').then((module) => ({ default: module.MoneyPage })));
const GuidePage = lazy(() => import('@/features/guide/GuidePage').then((module) => ({ default: module.GuidePage })));
const TeamPage = lazy(() => import('@/features/team/TeamPage').then((module) => ({ default: module.TeamPage })));
const HistoryPage = lazy(() => import('@/features/history/HistoryPage').then((module) => ({ default: module.HistoryPage })));
const BackupPage = lazy(() => import('@/features/backup/BackupPage').then((module) => ({ default: module.BackupPage })));
const RightsPage = lazy(() => import('@/features/rights/RightsPage').then((module) => ({ default: module.RightsPage })));
const ScanPage = lazy(() => import('@/features/scan/ScanPage').then((module) => ({ default: module.ScanPage })));
const FamilyPage = lazy(() => import('@/features/family/FamilyPage').then((module) => ({ default: module.FamilyPage })));
const ConfirmPage = lazy(() => import('@/features/confirm/ConfirmPage').then((module) => ({ default: module.ConfirmPage })));
void import('@/features/voice/VoicePage');
void import('@/features/entries/EntryPage');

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
            {/* The employer's confirmation page: no login, no consent screen, no app chrome. */}
            <Route path="confirm/:token" element={<Suspense fallback={null}><ConfirmPage /></Suspense>} />
            <Route path="family/:token" element={<Suspense fallback={null}><FamilyPage /></Suspense>} />
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="voice" element={<VoicePage />} />
              <Route path="entries/new" element={<EntryPage />} />
              <Route path="employers" element={<EmployersPage />} />
              <Route path="employers/:id" element={<EmployerDetailPage />} />
              <Route path="compare" element={<ComparePage />} />
              <Route path="summary" element={<SummaryPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="settings/:section" element={<SettingsPage />} />
              <Route path="spend" element={<SpendPage />} />
              <Route path="loans" element={<LoanPage />} />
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
