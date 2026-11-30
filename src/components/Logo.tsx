import { cn } from '@/lib/utils';

/** The MehnatMoney mark: a white rupee on red, the same as the app icon. */
export function Logo({ size = 40, className }: { size?: number; className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 512 512" width={size} height={size} className={cn('shrink-0', className)}>
    <rect width="512" height="512" rx="112" fill="#C62828" />
    <path d="M170 140h180M170 200h180M170 140c96 0 120 30 120 60s-40 70-120 70l140 120" fill="none" stroke="#fff"
      strokeWidth="38" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}
