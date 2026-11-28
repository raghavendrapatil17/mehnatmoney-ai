// Web-only language handling: page title, html lang and remembering the choice in this browser.
import i18next from 'i18next';
import { setupI18n, type Language } from '@core/i18n';
import { asLanguage } from '@core/format';

export * from '@core/i18n';

function updateDocument(language: Language) {
  document.documentElement.lang = language;
  document.title = i18next.t('brand');
}

const storageKey = 'mehnatmoney.language';

function remember(language: Language) {
  try {
    localStorage.setItem(storageKey, language);
  } catch {
    // Private browsing can block storage; the choice still applies to this visit.
  }
}

function remembered() {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

/**
 * ?lang=en|hi wins (handy for shared links and tests) and is remembered, so a reload keeps it.
 * Otherwise the last choice on this device, then Hindi.
 */
export async function initializeLocale(): Promise<Language> {
  const fromLink = new URLSearchParams(location.search).get('lang');
  const language = asLanguage(fromLink ?? remembered());
  if (fromLink === 'en' || fromLink === 'hi' || fromLink === 'kn') remember(language);
  await setupI18n(language);
  updateDocument(language);
  return language;
}

export async function setLocale(language: Language) {
  await i18next.changeLanguage(language);
  updateDocument(language);
  remember(language);
}

