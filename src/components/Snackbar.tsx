import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

type Action = { label: string; onClick: () => void };
type Snack = { id: number; text: string; action?: Action };
type SnackbarValue = { show: (text: string, action?: Action) => void };

const SnackbarContext = createContext<SnackbarValue>({ show: () => undefined });
export const useSnackbar = () => useContext(SnackbarContext);

/**
 * A short line at the bottom of the screen for small changes ("Language: தமிழ்", "Entry saved · Undo").
 * It leaves by itself after a few seconds; results and spoken replies still use the pop-up at the top.
 */
export function SnackbarProvider({ children }: { children: ReactNode }) {
  const [snack, setSnack] = useState<Snack | null>(null);
  const show = useCallback((text: string, action?: Action) => setSnack({ id: Date.now(), text, action }), []);
  useEffect(() => {
    if (!snack) return;
    const timer = window.setTimeout(() => setSnack(null), snack.action ? 12000 : 6000);
    return () => window.clearTimeout(timer);
  }, [snack]);
  const value = useMemo(() => ({ show }), [show]);

  return <SnackbarContext.Provider value={value}>
    {children}
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-30 flex justify-center px-4">
      {snack && <div key={snack.id} className="snack-in pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl bg-foreground px-4 py-3 text-background shadow-lg">
        <span className="min-w-0 flex-1 text-[15px] font-semibold [overflow-wrap:anywhere]">{snack.text}</span>
        {snack.action && <button type="button" className="min-h-11 max-w-[45%] shrink-0 rounded-lg px-2 py-1 text-center font-bold leading-tight text-marigold"
          onClick={() => { snack.action!.onClick(); setSnack(null); }}>{snack.action.label}</button>}
      </div>}
    </div>
  </SnackbarContext.Provider>;
}
