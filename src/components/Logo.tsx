import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * The MehnatMoney mark, the same as the app icon: a wage diary page with ₹ and a small marigold microphone.
 * At 40 px and below the fine detail is left out so it stays sharp. Source: scripts/make-icons.mjs.
 */
export function Logo({ size = 40, className }: { size?: number; className?: string }) {
  const id = useId();
  const small = size <= 40;
  return <svg aria-hidden="true" viewBox="0 0 512 512" width={size} height={size} className={cn('shrink-0', className)}>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#11704A" /><stop offset="1" stopColor="#0B3D29" /></linearGradient></defs>
    <rect width="512" height="512" rx="112" fill={small ? '#0E5A3A' : `url(#${id})`} />
    <rect x="140" y="92" width="250" height="318" rx="28" fill="#CFE6D9" transform="rotate(7 265 251)" />
    {!small && <rect x="128" y="104" width="260" height="330" rx="28" fill="#0A3322" opacity=".45" />}
    <rect x="118" y="92" width="260" height="330" rx="28" fill="#fff" />
    <rect x="118" y="92" width="44" height="330" rx="22" fill="#E3F1E8" />
    {!small && [150, 257, 364].map((y) => <circle key={y} cx="140" cy={y} r="7" fill="#9CC9B0" />)}
    <path d="M200 160h108M200 205h108M200 160c70 0 88 22 88 45s-30 52-88 52l100 86" fill="none" stroke="#0E5A3A"
      strokeWidth={small ? 36 : 30} strokeLinecap="round" strokeLinejoin="round" />
    {!small && <path d="M190 378h105M190 404h70" fill="none" stroke="#CFE6D9" strokeWidth="10" strokeLinecap="round" />}
    <circle cx="372" cy="392" r="64" fill="#0E5A3A" />
    <circle cx="372" cy="392" r="54" fill="#F2A516" />
    <rect x="360" y="360" width="24" height="42" rx="12" fill="#0B3D29" />
    <path d="M348 392a24 24 0 0 0 48 0M372 416v12" fill="none" stroke="#0B3D29" strokeWidth="8" strokeLinecap="round" />
  </svg>;
}
