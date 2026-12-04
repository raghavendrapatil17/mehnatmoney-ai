import { useState } from 'react';
import { HandCoins, Mic, PiggyBank, ShieldCheck, Volume2, type LucideIcon } from 'lucide-react';
import { speak } from '@/lib/speech';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { languageNames, languages, t } from '@/locales/i18n';
import { useLanguage } from '@/app/language';

const slides: { icon: LucideIcon; title: string; text: string; accent?: boolean }[] = [
  { icon: Mic, title: 'intro1Title', text: 'intro1Text', accent: true },
  { icon: HandCoins, title: 'intro2Title', text: 'intro2Text' },
  { icon: PiggyBank, title: 'intro3Title', text: 'intro3Text' },
  { icon: ShieldCheck, title: 'intro4Title', text: 'intro4Text' },
];

export const INTRO_KEY = 'intro-seen';

/** What the app is, in four short screens, before anything else on first launch. */
export function IntroSlides({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const { language, setLanguage } = useLanguage();
  const slide = slides[index];
  const last = index === slides.length - 1;
  const [noVoice, setNoVoice] = useState(false);
  // For people who cannot read: each screen can be heard, and moving on reads the next one aloud.
  const hear = (at: number) => setNoVoice(!speak(t(slides[at].title) + '. ' + t(slides[at].text), language, () => setNoVoice(true)));
  const finish = () => {
    localStorage.setItem(INTRO_KEY, '1');
    onDone();
  };

  return <section aria-roledescription="carousel" aria-label={t('brand')} className="flex min-h-dvh flex-col bg-card px-6 pt-6 pb-8">
    <header className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2.5 font-bold text-primary"><Logo size={36} />{t('brand')}</span>
      <select aria-label={t('language')} value={language} onChange={(event) => setLanguage(event.target.value as typeof language)}
        className="h-10 rounded-full border bg-background px-3 text-sm font-semibold">
        {languages.map((item) => <option key={item} value={item}>{languageNames[item]}</option>)}
      </select>
    </header>

    <div key={index} aria-live="polite" className="toast-in flex flex-1 flex-col items-center justify-center gap-7 py-8 text-center">
      <span aria-hidden="true" className="relative grid size-44 place-items-center rounded-full bg-secondary">
        <span className={cn('grid size-28 place-items-center rounded-full shadow-sm',
          slide.accent ? 'bg-marigold text-foreground' : 'bg-primary text-white')}>
          <slide.icon className="size-14" strokeWidth={1.8} />
        </span>
        <span className="absolute top-5 right-4 size-4 rounded-full bg-marigold" />
        <span className="absolute bottom-6 left-3 size-3 rounded-full bg-brand" />
      </span>
      <div className="flex max-w-sm flex-col gap-3">
        <h1 className="m-0 text-[28px] leading-tight font-bold">{t(slide.title)}</h1>
        <p className="m-0 text-lg leading-relaxed text-muted-foreground">{t(slide.text)}</p>
      </div>
      <Button variant="quick" onClick={() => hear(index)}><Volume2 />{t('read')}</Button>
      {noVoice && <p role="status" className="m-0 text-sm text-muted-foreground">{t('noVoice')}</p>}
    </div>

    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <div className="flex justify-center gap-2" aria-hidden="true">
        {slides.map((item, at) => <span key={item.title} className={cn('h-2 rounded-full transition-all',
          at === index ? 'w-7 bg-primary' : 'w-2 bg-input')} />)}
      </div>
      <Button size="lg" onClick={() => {
        if (last) return finish();
        setIndex(index + 1);
        hear(index + 1);
      }}>{t(last ? 'introStart' : 'introNext')}</Button>
      {!last && <Button variant="ghost" className="text-muted-foreground" onClick={finish}>{t('introSkip')}</Button>}
    </div>
  </section>;
}
